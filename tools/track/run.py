"""
Finds game clips that haven't been tracked yet and tracks them.

Reads:   schools/<school>/games/<game>/clips/<play>     (written by the chart's film device)
Writes:  schools/<school>/tracking/<game>/<play>       status: waiting -> working -> done / error
         schools/<school>/trackdata/<game>/<play>      the trails, as one text value
It never writes anywhere the charting app reads or writes.

This repo is public, so the job's log is public too: it only ever prints
counts, never game codes, play ids, links or keys.
"""
import calendar
import json
import os
import sys
import tempfile
import time
import traceback

import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from track import HASH_MODEL, KeyProblem, process, roboflow_detect  # noqa: E402

DB_URL = os.environ.get("FIREBASE_DB_URL", "https://cardinal-booth-default-rtdb.firebaseio.com")
SKIP_GAMES = {"practice", "local"}
MAX_TRIES = 2


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def download(url, kind):
    ext = ".mp4" if "mp4" in (kind or "") else ".webm"
    fd, path = tempfile.mkstemp(suffix=ext)
    try:
        with requests.get(url, stream=True, timeout=120) as r:
            if r.status_code != 200:
                raise RuntimeError("couldn't download the clip (HTTP %d)" % r.status_code)
            with os.fdopen(fd, "wb") as f:
                for chunk in r.iter_content(1 << 16):
                    f.write(chunk)
    except requests.RequestException as e:          # the message would hold the clip's private link
        raise RuntimeError("couldn't download the clip (%s)" % type(e).__name__) from None
    return path


def jersey_colors(db, school, game, cache):
    """The two jersey colors a school typed in on the Tracking page (optional).
    schools/<school>/tracksettings/jerseys/<game> wins for that game, else .../jerseys/default."""
    if school not in cache:
        try:
            cache[school] = db.reference("schools/%s/tracksettings/jerseys" % school).get() or {}
        except Exception:
            cache[school] = {}
    js = cache[school]
    pick = js.get(game) or js.get("default") if isinstance(js, dict) else None
    if isinstance(pick, dict) and pick.get("a") and pick.get("b"):
        return [pick["a"], pick["b"]]
    return None


def find_jobs(db, since_ms):
    jobs = []
    allow = {s.strip() for s in os.environ.get("TRACK_SCHOOLS", "").split(",") if s.strip()}
    for school in (db.reference("schools").get(shallow=True) or {}):
        if allow and school not in allow:
            continue
        games = db.reference("schools/%s/games" % school).get(shallow=True) or {}
        for game in games:
            if game in SKIP_GAMES:
                continue
            clips = db.reference("schools/%s/games/%s/clips" % (school, game)).get()
            if not isinstance(clips, dict):
                continue
            seen = db.reference("schools/%s/tracking/%s" % (school, game)).get() or {}
            for play, rec in clips.items():
                if not isinstance(rec, dict) or not rec.get("url") or (rec.get("at") or 0) < since_ms:
                    continue
                st = seen.get(play) if isinstance(seen, dict) else None
                if isinstance(st, dict):
                    if st.get("status") == "done" and (st.get("clipAt") or 0) >= (rec.get("at") or 0):
                        continue
                    if st.get("status") == "error" and (st.get("tries") or 0) >= MAX_TRIES and (st.get("clipAt") or 0) >= (rec.get("at") or 0):
                        continue
                    if st.get("status") == "working" and time.time() * 1000 - (st.get("at") or 0) < 30 * 60e3:
                        continue
                jobs.append((rec.get("at") or 0, school, game, play, rec, st if isinstance(st, dict) else {}))
    jobs.sort(key=lambda j: j[0])
    return jobs


def main():
    sa, key = os.environ.get("FIREBASE_SERVICE_ACCOUNT", ""), os.environ.get("ROBOFLOW_API_KEY", "")
    if not sa.strip() or not key.strip():
        log("Not set up yet: add ROBOFLOW_API_KEY and FIREBASE_SERVICE_ACCOUNT in GitHub (Settings > Secrets and variables > Actions).")
        return
    import firebase_admin
    from firebase_admin import credentials, db
    try:
        cred = credentials.Certificate(json.loads(sa))
    except Exception:
        log("FIREBASE_SERVICE_ACCOUNT isn't the whole Firebase key file. Paste every line of the downloaded .json file.")
        sys.exit(1)
    firebase_admin.initialize_app(cred, {"databaseURL": DB_URL})

    detect = roboflow_detect(key.strip())
    hash_detect = roboflow_detect(key.strip(), model=HASH_MODEL, confidence=30)      # yard-line/hash crossings, for the field ruler
    start = time.time()
    # Watch mode: keep checking for new clips every minute until the watch ends (a run can last up to 6 hours).
    stop = start + float(os.environ.get("TRACK_LOOP_MINUTES", "0")) * 60
    until = os.environ.get("TRACK_UNTIL", "")
    if until:
        try:
            stop = min(stop, calendar.timegm(time.strptime(until, "%Y-%m-%dT%H:%M:%SZ")))
        except ValueError:
            pass
    total = bad = passes = 0
    while True:
        passes += 1
        try:
            d, f, key_bad = one_pass(db, detect, max(stop, time.time() + 22 * 60), hash_detect)
            total, bad = total + d, bad + f
            if key_bad and stop <= time.time():
                sys.exit(1)
            if key_bad:
                time.sleep(300)                 # bad key: don't hammer Roboflow, check again in 5 minutes
        except SystemExit:
            raise
        except Exception as e:                  # a network hiccup shouldn't end the watch
            log("Check failed (%s); trying again in a minute." % type(e).__name__)
        if time.time() + 60 >= stop:
            break
        time.sleep(60)
    log("Watch over after %d check(s): %d tracked, %d couldn't be tracked." % (passes, total, bad))


def one_pass(db, detect, deadline, hash_detect=None):
    since = time.time() * 1000 - float(os.environ.get("TRACK_DAYS", "3")) * 86400e3
    jobs = find_jobs(db, since)
    if jobs:
        log("%d clip(s) to track" % len(jobs))
    done = failed = 0
    cache = {}
    for i, (at, school, game, play, rec, st) in enumerate(jobs, 1):
        if time.time() > deadline:
            log("Out of time for this run; the rest go next run.")
            break
        status = db.reference("schools/%s/tracking/%s/%s" % (school, game, play))
        tries = (st.get("tries") or 0) + 1 if st.get("clipAt") == at else 1
        status.set({"status": "working", "at": int(time.time() * 1000), "clipAt": at, "tries": tries})
        path = None
        try:
            path = download(rec["url"], rec.get("type"))
            out = process(path, detect, a=rec.get("a"), b=rec.get("b"), snap=rec.get("snap"), hash_detect=hash_detect,
                          jerseys=jersey_colors(db, school, game, cache))
            db.reference("schools/%s/trackdata/%s/%s" % (school, game, play)).set(json.dumps(out, separators=(",", ":")))
            status.set({"status": "done", "at": int(time.time() * 1000), "clipAt": at, "tries": tries,
                        "players": len(out["tracks"]), "snap": out["snap"]})
            done += 1
            log("clip %d of %d: %d players, %d frames, %.0fs%s" % (i, len(jobs), len(out["tracks"]), out["calls"], out["secs"],
                                                               "" if out["field"].get("ok") else ", no yards (" + out["field"].get("why", "") + ")"))
        except KeyProblem as e:
            status.set({"status": "error", "at": int(time.time() * 1000), "clipAt": at, "tries": 0, "err": str(e)})
            log(str(e) + " Check ROBOFLOW_API_KEY in GitHub settings, or your Roboflow plan.")
            return done, failed, True
        except Exception as e:
            failed += 1
            msg = str(e)[:200] if isinstance(e, RuntimeError) else type(e).__name__
            status.set({"status": "error", "at": int(time.time() * 1000), "clipAt": at, "tries": tries, "err": msg})
            log("clip %d of %d: couldn't track (%s)" % (i, len(jobs), msg))
            if os.environ.get("TRACK_DEBUG"):
                traceback.print_exc()
        finally:
            if path and os.path.exists(path):
                os.remove(path)
    return done, failed, False


if __name__ == "__main__":
    main()
