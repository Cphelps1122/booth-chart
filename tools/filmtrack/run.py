"""
Tracks whole games of Hudl film (Wide + Tight, and End Zone when there is one) uploaded on the Play Tracking page.

Reads:   schools/<school>/gametape/<game>                a finished upload: {name, plays: {p001: {n, wide, tight, endzone?}}, ready}
Writes:  schools/<school>/gametape/<game>/run            who is working on it and when it finished
         schools/<school>/tracking/<game>/<play>         waiting -> working -> done, or error with a plain reason (the play is left blank)
         schools/<school>/trackdata/<game>/<play>        the tracked play, as one text value
         schools/<school>/trackdata/<game>/_players      what every player with a number did on each play, as one text value
         film with the players marked, in the school's own storage
It never touches games/, so the chart and today's clip tracking (tools/track) carry on as they are.

The tracker itself isn't in this repo, which is public. It is a file in the school's own storage (gametape/_engine), and it only
runs if it is exactly one of the files named by ENGINES below: anything else in its place is refused.
When a newer tracker file is added, games that were tracked with an older one are tracked again.

The job's log is public too: it only ever prints counts, never games, plays, links or keys.

  run.py --check    is there a game to track? (writes work=yes/no for the workflow)
  run.py --watch 330    the same, but keeps looking every 30 seconds for up to 330 minutes and stops at the first game
  run.py            track every game that is waiting
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import uuid
import zipfile
from urllib.parse import quote

import requests

import whole
from chains import chains
from people import men

ENGINES = ["af336ece146daba35ba06f9ace6b42c43a05d33352b7081f063193069d3c3d7c",      # tracker 13: fast runners stay in their ring, numbers read while the men walk up, what one upload told helps the next ones
           "ac4a04e934033eb587fa268c1f3292f709fb20788cb09f0a5b333d68b9f875c2",      # tracker 12, until everyone has added 13
           "4e6536d9d7f34d5f002a1b46c039b7abe197d8132b489e88366a40f9b243588e",      # tracker 11, until everyone has added 12
           "a99d54d29d66900a33627b77fb826155afe337bae5f9cc6a4bef2248eab8a2d1",      # tracker 10, until everyone has added 11
           "c36292ef9f0fad0a9d433f44fea572d9cd681c9497fbc8ee7dc3a13957c79db6",      # tracker 9, until everyone has added 10
           "c2c0f250a2874b8758adaf5f2781e36ee8d7636b26c6f8f94bef6ff15a97182e",      # tracker 8, until everyone has added 9
           "948c18760408dc3e1012693ee171c4689f510a247a3b39273f9eb0ce3d38a50b",      # tracker 7, until everyone has added 8
           "7e3ddd5e6ebbe32913f212d9650e0eb21b7ed21587ad2586a5aad47267aca9e4",      # tracker 6, until everyone has added 7
           "00a8622f769cf760231091233f42219e8faccefb02f94b4a42e558a1a3aa0a44",      # tracker 5, until everyone has added 6
           "24e81242b860c7764b6787dfe05f2ee57104417e3e446813c4008dc23f552da7",      # tracker 4, until everyone has added 5
           "f651b0f6fd58d50e95a7570f3917047e645dc25ac1914458bca0b66df229a200",      # tracker 3, until everyone has added 4
           "929bf56112f9734a2425dac9ae31806c31aa93575d6c85a06e5f9006b4254730",      # the first copy of 3: everything but gain and down
           "2734e9c224fbadb6c9f346638b9600aaa8de4ce5b6fa17a19a5cac0882bccfd6"]      # tracker 2
DB_URL = os.environ.get("FIREBASE_DB_URL", "https://cardinal-booth-default-rtdb.firebaseio.com")
BUCKET = os.environ.get("FIREBASE_BUCKET", "cardinal-booth.firebasestorage.app")
SCHOOLS = [s.strip() for s in os.environ.get("FILM_SCHOOLS", "melissa").split(",") if s.strip()]
MAX_TRIES = 2
STALE = 20 * 60              # a run that hasn't said anything for this long has died
ADDING = 2 * 3600            # more plays for a game that is through: the page says when it starts sending them and takes it back at the end. If it never does, what did come is tracked after this long
FEW = 3
HOURS = float(os.environ.get("FILM_HOURS", "5.3"))
FIT = int(os.environ.get("FILM_FIT", "24"))      # a game with more plays than this is tracked in parts (whole.py): a play takes 5 to 8 minutes, and one run has to be enough
PARTS = {e[:12] for e in ENGINES[:[e[:12] for e in ENGINES].index("c36292ef9f0f")]}      # the trackers that can work in parts: everything newer than 9


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def now():
    return int(time.time() * 1000)


class NoEngine(RuntimeError):
    """The tracker file is missing or not the expected one. Fixing that is up to the coach, so it doesn't use up a try."""


class Cloud:
    """The school's database and storage, through the service account."""

    def __init__(self):
        import firebase_admin
        from firebase_admin import credentials, db, storage
        try:
            cred = credentials.Certificate(json.loads(os.environ["FIREBASE_SERVICE_ACCOUNT"]))
        except Exception:
            log("FIREBASE_SERVICE_ACCOUNT isn't the whole Firebase key file. Paste every line of the downloaded .json file.")
            sys.exit(1)
        firebase_admin.initialize_app(cred, {"databaseURL": DB_URL, "storageBucket": BUCKET})
        self.db, self.bucket = db, storage.bucket()

    def get(self, path):
        return self.db.reference(path).get()

    def set(self, path, val):
        self.db.reference(path).set(val)

    def upload(self, name, path, kind):
        """Same kind of link the page makes when it stores a file itself."""
        token, b = str(uuid.uuid4()), self.bucket.blob(name)
        b.metadata = {"firebaseStorageDownloadTokens": token}
        b.upload_from_filename(path, content_type=kind)
        return "https://firebasestorage.googleapis.com/v0/b/%s/o/%s?alt=media&token=%s" % (BUCKET, quote(name, safe=""), token)

    # what the job keeps for itself between two runs (whole.py). These files have no link, so nobody else can open them.
    def keep(self, name, path):
        self.bucket.blob(name).upload_from_filename(path, content_type="application/octet-stream")

    def kept(self, prefix):
        return {b.name[len(prefix):] for b in self.bucket.list_blobs(prefix=prefix)}

    def bring(self, name, path):
        self.bucket.blob(name).download_to_filename(path)

    def drop(self, prefix):
        for b in list(self.bucket.list_blobs(prefix=prefix)):
            b.delete()


def fetch(url, path):
    try:
        with requests.get(url, stream=True, timeout=120) as r:
            if r.status_code != 200:
                raise RuntimeError("HTTP %d" % r.status_code)
            with open(path, "wb") as f:
                for chunk in r.iter_content(1 << 18):
                    f.write(chunk)
    except requests.RequestException as e:      # the message would hold the clip's private link
        raise RuntimeError(type(e).__name__) from None


def more(g):
    """Were plays added to this game after its last run was over?"""
    run = g.get("run") or {}
    return bool(set(g["plays"]) - set(run["saw"].split(","))) if run.get("saw") else run.get("state") == "done" and g["ready"] > (run.get("at") or 0)


def waiting(cloud):
    """Finished uploads nobody has tracked yet, oldest first."""
    out = []
    for school in SCHOOLS:
        tape = cloud.get("schools/%s/gametape" % school) or {}
        for game, g in tape.items():
            if game.startswith("_") or not isinstance(g, dict) or not g.get("ready") or not isinstance(g.get("plays"), dict):
                continue
            run, added = g.get("run") or {}, (tape.get("_engine") or {}).get("at") or 0
            if run.get("state") != "working" and now() - (g.get("adding") or 0) < ADDING * 1000:
                continue                    # more plays are on their way to this game
            if run.get("state") in ("done", "error") and not run.get("engine") and more(g):
                out.append((g["ready"], school, game, dict(g, run=dict(run, tries=0))))
                continue
            if run.get("state") in ("done", "error") and not run.get("engine") and added > (run.get("at") or 0):
                out.append((g["ready"], school, game, dict(g, run=dict(run, tries=0))))      # tracked before this tracker file was added
                continue
            if run.get("state") == "done" or (run.get("state") == "error" and (run.get("tries") or 0) >= MAX_TRIES):
                continue
            if run.get("engine") and now() - (run.get("at") or 0) < 3600 * 1000 and added <= (run.get("at") or 0):
                continue                    # needs another tracker file: no use trying again until one is added
            if run.get("state") == "working" and now() - (run.get("at") or 0) < STALE * 1000:
                continue
            if run.get("state") == "working" and (run.get("tries") or 0) >= MAX_TRIES:
                cloud.set("schools/%s/gametape/%s/run" % (school, game), dict(run, state="error", at=now()))
                continue
            out.append((g["ready"], school, game, g))
    return sorted(out, key=lambda x: x[0])


def arrived(cloud):
    """What has reached the database and storage, as counts only, so an upload that never finished shows up in the log."""
    for school in SCHOOLS:
        tape = cloud.get("schools/%s/gametape" % school) or {}
        games = {k: g for k, g in tape.items() if not k.startswith("_") and isinstance(g, dict)}
        plays = [p for g in games.values() for p in (g.get("plays") or {}).values()]
        log("tracker file added: %s" % ("yes" if (tape.get("_engine") or {}).get("url") else "no"))
        log("uploads: %d finished, %d not finished; %d play(s), %d with End Zone" % (
            sum(1 for g in games.values() if g.get("ready")), sum(1 for g in games.values() if not g.get("ready")), len(plays), sum(1 for p in plays if p.get("endzone"))))
        if hasattr(cloud, "bucket"):
            age = lambda b: (time.time() - b.time_created.timestamp()) / 3600
            new = [b.name.split("/clips/", 1)[1] for b in cloud.bucket.list_blobs(prefix="schools/%s/clips/" % school) if age(b) < 24]
            film = [n for n in new if n.startswith("film")]
            log("files stored in the last day: %d wide, %d tight, %d end zone, %d test clip(s), %d tracker file(s)" % (
                tuple(sum(1 for n in film if ("_%s." % c) in n) for c in ("Wide", "Tight", "EndZone")) + (sum(1 for n in new if n.startswith("hudltest")), sum(1 for n in new if n.startswith("_engine")))))


def reasons(cloud):
    """Why each uploaded play came out the way it did: clip number, result, reason and clip sizes. No names, links or film."""
    for school in SCHOOLS:
        tape = cloud.get("schools/%s/gametape" % school) or {}
        games = sorted((g.get("ready") or 0, k, g) for k, g in tape.items() if not k.startswith("_") and isinstance(g, dict))
        for i, (_, game, g) in enumerate(games, 1):
            st = cloud.get("schools/%s/tracking/%s" % (school, game)) or {}
            for play, p in sorted((g.get("plays") or {}).items()):
                s, size = st.get(play) or {}, []
                for cam in ("wide", "tight", "endzone"):
                    try:
                        size.append(requests.head(p[cam], timeout=30).headers.get("Content-Length", "?") if p.get(cam) else "-")
                    except requests.RequestException:
                        size.append("?")
                log("upload %d, clip %s: %s %s, bytes %s" % (i, p.get("n"), s.get("status") or "waiting", s.get("err") or "", "/".join(size)))


def engine(cloud, school, folder):
    """The tracker's own files, only if they are exactly the ones this job was written for."""
    rec = cloud.get("schools/%s/gametape/_engine" % school) or {}
    if not rec.get("url"):
        raise NoEngine("The tracker file hasn't been added on the Play Tracking page yet.")
    path = folder + "/engine.zip"
    fetch(rec["url"], path)
    sha = hashlib.sha256(open(path, "rb").read()).hexdigest()
    if sha not in ENGINES:
        raise NoEngine("The tracker file isn't the one this job expects. Add the current one on the Play Tracking page.")
    zipfile.ZipFile(path).extractall(folder + "/engine")
    return folder + "/engine", sha[:12]


def name(full, known):
    """Numbers for the linemen and the quarterback of a play that was tracked before, now that more plays of its game are (known: LT, LG, C, RG, RT, QB -> number, "~" when it wasn't read on that play).
    Only for men whose own number wasn't read on that play. "!" in front: the other plays are so sure that the one that was read there gives way too. Returns how many got one."""
    off, want = [p for p in (full.get("players") or {}).values() if p.get("off")], {}
    say = lambda p: ("~" if p["label"][0] == "~" else "") + "No. %s (%s)" % (p["label"].lstrip("~"), p["name"]) if p["label"].lstrip("~").isdigit() else p["name"]
    for i, p in enumerate(off):
        new, old = known.get("QB" if p.get("pos") == "QB" else p.get("name") if p.get("pos") == "OL" else None) or "", p.get("label") or "?"
        sure, new = new.startswith("!"), new.lstrip("!")
        if new and new != old and (not old.isdigit() or sure and new.lstrip("~") != old):
            want[i] = (sure, new)
    taken = lambda i, gone=(): any(j != i and j not in gone and str(q.get("label")).lstrip("~") == want[i][1].lstrip("~") for j, q in enumerate(off))
    sure = {i for i in want if want[i][0]}          # they give back the number they had, so two men can trade theirs
    while any(taken(i, sure) for i in sure):
        sure = {i for i in sure if not taken(i, sure)}
    todo = sorted(sure) + [i for i in want if not want[i][0]]
    for i in todo[:]:
        if i not in sure and taken(i):
            todo.remove(i)
            continue
        p, was = off[i], say(off[i])
        p["label"] = want[i][1]
        for t in full.get("groups") or []:
            if t.get("title") == "Offensive line":
                t["rows"] = [[say(p)] + r[1:] if r and r[0] == was else r for r in t["rows"]]
    return len(todo)


def spots(cloud, school, game, plays, names=None):
    """Once a game is through: gain, down and distance, from where each play starts (chains.py), and whether the play was a success. names: numbers for plays from before (name). Returns how many gains."""
    st, data = cloud.get("schools/%s/tracking/%s" % (school, game)) or {}, {}
    row, L = lambda p: int(plays[p].get("n") or 0), []
    for play in plays:
        s = st.get(play) or {}
        if s.get("status") == "done":
            rec = cloud.get("schools/%s/trackdata/%s/%s" % (school, game, play))
            data[play] = json.loads(rec) if rec else {}
        full, err = (data.get(play) or {}).get("full") or {}, s.get("err") or ""
        L.append(dict(n=row(play), togo=full.get("los") if full.get("side") else None, team=(full.get("side") or {}).get("dark"), kick="punt" if "a punt" in err else "kick" if "a kickoff" in err or "a field goal" in err else False,
                      ran=(full.get("ran") or {}).get("yards"), side=full.get("by", (s.get("kick") or {}).get("by")), spot=(s.get("kick") or {}).get("los"), to=bool(full.get("to")), scr=bool(full.get("scramble")), still="Nobody on the line moved" in err,
                      type=next((r[1] for r in full.get("rows") or [] if r[0] == "Run or pass"), None)))
    got, gains, more_names = chains(L), 0, 0
    for play, rec in data.items():
        full, o = rec.get("full") or {}, got[row(play)]
        if not full.get("side"):
            continue
        named = name(full, (names or {}).get(play) or {})
        more_names += named
        about = "~" if o["guess"] else ""
        dd = o["down"] and "%s%s and %s" % (about, ("1st", "2nd", "3rd", "4th")[o["down"] - 1], "goal" if o["goal"] else max(int(round(o["dist"])), 1))
        gain, good, pts = None if o["gain"] is None else int(round(o["gain"])), o["success"], None if o["points"] is None else round(o["points"], 1) + 0.0
        new = {"Gain": None if gain is None else ("~" if o["ran"] else "") + str(gain) + (", touchdown" if o["td"] else ""), "Down and distance": dd or None,
               "Successful play": None if good is None else about + ("Yes" if good else "No"), "Points added": None if pts is None else about + ("%+.1f" % pts if pts else "0.0")}
        if o["pass"]:                       # caught or not, from where the next play starts. "~": it isn't seen, only worked out. A scramble is seen
            new["Pass result"] = ("" if o["pass"] == "Scramble" else "~") + o["pass"]
        gains += gain is not None
        rows = [r for r in full["rows"] if r[0] != "Pass result" or r[0] in new]
        rows += [[k, "", "\u2013", None] for k in new if k not in [r[0] for r in rows]]
        rows = [[r[0], new[r[0]] or "Not filled in yet"] + r[2:] if r[0] in new else r for r in rows]
        if rows != full["rows"] or named:
            full["rows"] = rows
            cloud.set("schools/%s/trackdata/%s/%s" % (school, game, play), json.dumps(rec, separators=(",", ":")))
        # the same in short, for the list of plays, the success rate and the play log of the game
        say, act = {r[0]: r[1] for r in rows}, dict(x[:2] for t in (full.get("facts") or [])[:1] for x in t[1])
        who = act.get("Ran with it") or act.get("Thrown to") or act.get("Likely thrown to") and "~" + act["Likely thrown to"] or None
        short = {k: v for k, v in dict(dd=dd or None, gain=gain, res="td" if o["td"] else {"Incomplete": "inc", "Complete": "comp", "Sack": "sack"}.get(o["pass"]), ok=good, pts=pts, dark=bool(full["side"].get("dark")), color=(full.get("colors") or {}).get("off"),
                                       yl=say.get("Yard line"), hash=say.get("Hash"), type=say.get("Run or pass"), who=who, pat=o.get("try"), scr=full.get("scramble") or None).items() if v is not None}
        if short != (st.get(play) or {}).get("sum"):
            cloud.set("schools/%s/tracking/%s/%s/sum" % (school, game, play), short)
    did = {play: m for play, rec in data.items() for m in [men(rec.get("full") or {})] if m}      # every player with a number, play by play, for the table of the whole game
    at, did = "schools/%s/trackdata/%s/_players" % (school, game), did and json.dumps(dict(v=1, plays=did), separators=(",", ":"))
    if did and did != cloud.get(at):
        cloud.set(at, did)
    if more_names:
        log("%d more number(s) on plays from before" % more_names)
    return gains


def clips(rec, play, folder):
    """Downloads a play's clips. Wide and Tight have to be there; End Zone helps with the linemen, but the play is tracked without it too."""
    files = {}
    for cam in ("wide", "tight"):
        files[cam] = "%s/%s_%s.mp4" % (folder, play, cam)
        fetch(rec[cam], files[cam])
    if rec.get("endzone"):
        try:
            fetch(rec["endzone"], "%s/%s_endzone.mp4" % (folder, play))
            files["endzone"] = "%s/%s_endzone.mp4" % (folder, play)
        except RuntimeError:
            pass
    return dict(files, name="Play %s" % rec.get("n"))


def drive(eng, conf, stop, beat, event):
    """Runs the tracker and hands over what it says about each play as soon as it says it. False when the time was up first."""
    root = conf["root"]
    json.dump(conf, open(root + ".json", "w"))
    proc = subprocess.Popen([sys.executable, eng + "/game.py", root + ".json"], cwd=eng, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                            env=dict({k: v for k, v in os.environ.items() if k != "FIREBASE_SERVICE_ACCOUNT"}, OPENVINO_TELEMETRY_OPTOUT="1"))      # no usage counts to Intel
    events, seen, last = root + "/events.jsonl", 0, time.time()
    while True:
        over = proc.poll() is not None      # looked at first, so the last events are never missed
        lines = open(events).read().split("\n")[:-1] if os.path.exists(events) else []
        for x in map(json.loads, lines[seen:]):
            event(x)
        seen = len(lines)
        if over:
            return True
        if time.time() > stop:
            proc.kill()
            proc.wait()
            return False
        if time.time() - last > 60:
            last = time.time()
            beat()
        time.sleep(2)


def save(cloud, school, game, play, d):
    """Puts a tracked play where the page finds it. Returns how many players it has."""
    full, at = json.load(open(d + "play.json")), "schools/%s/clips/%s/%s_" % (school, game, play)
    film = dict(wide=cloud.upload(at + "wide_tracked.mp4", d + "wide.mp4", "video/mp4"), poster=cloud.upload(at + "poster.jpg", d + "poster.jpg", "image/jpeg"))
    if not full.get("alone"):         # alone: Tight didn't match Wide, so there is no tracked Tight film
        film["tight"] = cloud.upload(at + "tight_tracked.mp4", d + "tight.mp4", "video/mp4")
    if os.path.exists(d + "routes.json") and os.path.exists(d + "routes.mp4"):      # the play drawn up on Wide; a play is fine without it
        film["routes"] = cloud.upload(at + "routes.mp4", d + "routes.mp4", "video/mp4")
    cloud.set("schools/%s/trackdata/%s/%s" % (school, game, play), json.dumps(dict(v=3, film=film, full=full), separators=(",", ":")))
    if os.path.exists(d + "said.json"):         # who wears which number and who plays where on the line, for the plays of this game that come later
        cloud.set("schools/%s/trackdata/%s/_learned/%s" % (school, game, play), open(d + "said.json").read())
    return len(full["players"])


def num(play):
    return int(re.sub(r"\D", "", play) or 0)


def learned(cloud, school, game, plays, path):
    """What the plays of this game that are through told about it, in a file for the tracker. None when there is nothing yet."""
    try:
        have = (cloud.get("schools/%s/trackdata/%s/_learned" % (school, game)) or {}) if plays else {}
        have = {p: json.loads(have[p]) for p in plays if have.get(p)}
    except Exception as e:              # the plays are tracked without it
        log("couldn't read what the earlier plays told (%s)" % type(e).__name__)
        have = {}
    if not have:
        return None
    json.dump(have, open(path, "w"))
    log("the tracker is told about %d earlier play(s) of this game" % len(have))
    return path


def track(cloud, school, game, g, stop):
    st = "schools/%s/tracking/%s/" % (school, game)
    run = "schools/%s/gametape/%s/run" % (school, game)
    tries = [((g.get("run") or {}).get("tries") or 0) + 1]
    have = cloud.get("schools/%s/tracking/%s" % (school, game)) or {}
    was = g.get("run") or {}
    by, had = [was.get("by")], set(was["had"].split(",")) if was.get("had") else {p for p, v in have.items() if v.get("status") in ("done", "error")} if was.get("state") == "done" else set()      # had: the plays this game had when it was through the last time
    names = lambda k, plays: {k: ",".join(sorted(plays))} if plays else {}
    beat = lambda state="working", **k: cloud.set(run, dict(k, state=state, at=now(), tries=tries[0], by=by[0], **names("had", had), **names("saw", g["plays"] if state in ("done", "error") else ())))
    beat()

    def mark(play, status, **k):
        cloud.set(st + play, dict(k, status=status, at=now(), clipAt=g["plays"][play].get("at") or 0, tries=tries[0], by=by[0]))

    with tempfile.TemporaryDirectory() as tmp:
        eng, by[0] = engine(cloud, school, tmp)
        if was.get("by") != by[0]:
            had.clear()         # another tracker: the whole game again
        # A game often comes in a few plays at a time. What came since it was through is tracked, and the tracker is told what the plays before it said about the two teams.
        came = {p: x for p, x in g["plays"].items() if p not in had}
        known = learned(cloud, school, game, had & set(g["plays"]), tmp + "/known.json")
        through = lambda: had.update(g["plays"])
        if len(came) > FIT and by[0] in PARTS:
            return whole.track(sys.modules[__name__], cloud, school, game, dict(g, plays=came), stop, eng, by[0], tries, beat, mark, known, g, through)
        done = {k for k, v in have.items() if isinstance(v, dict) and v.get("status") == "done" and v.get("by") == by[0]}      # with this same tracker
        plays, told, n = {}, set(done), dict(done=0, blank=0)
        os.makedirs(tmp + "/film")
        near = sorted(had & done & set(g["plays"]), key=lambda p: min([abs(num(p) - num(q)) for q in came] or [0]))      # one or two plays alone say little about the field and the shirts: some of the others come along
        for play in sorted([*came, *(near[:max(0, FEW - len(came))] if came else [])]):         # plays already done are still loaded: they help place the others
            try:
                plays[play] = clips(g["plays"][play], play, tmp + "/film")
            except (RuntimeError, KeyError):
                if play not in done:
                    mark(play, "error", err="The clip wouldn't download.")
                told.add(play)
                continue
            if play not in done:
                mark(play, "working")
            beat()
        log("tracking %d play(s)" % len(plays))

        def event(x):
            play = x["play"]
            if play in told:
                return
            told.add(play)
            if x["state"] == "done":
                mark(play, "done", players=save(cloud, school, game, play, "%s/out/%s/" % (tmp, play)))
                n["done"] += 1
            else:
                mark(play, "error", err=x.get("why") or "The tracker wasn't sure of this play.", **({"kick": x["at"]} if x.get("at") else {}))
                n["blank"] += 1

        if came:
            drive(eng, dict(root=tmp + "/out", plays=plays, **({"known": known} if known else {})), stop, beat, event)
        left = [p for p in plays if p not in told]
        for play in left:
            mark(play, "error", err="Tracking stopped before it got to this play.")
        if not left:
            gains(cloud, school, game, g, tmp + "/out/names.json")
            through()
        beat("error" if left else "done", tracked=len(done) + n["done"], blank=n["blank"])
        log("%d play(s) tracked, %d left blank, %d not reached" % (n["done"], n["blank"], len(left)))


def gains(cloud, school, game, g, names=None):
    """names: a file from the tracker with numbers for plays from before"""
    try:
        names = json.load(open(names)) if names and os.path.exists(names) else None
        log("gain filled in on %d play(s)" % spots(cloud, school, game, g["plays"], names))
    except Exception as e:              # the tracking stands without it
        log("couldn't fill in gains (%s)" % type(e).__name__)


def watch(cloud, minutes, every=30):
    """Looks for a finished upload until there is one or the time is up."""
    end, misses = time.time() + minutes * 60, 0
    while True:
        try:
            work, misses = waiting(cloud), 0
        except Exception as e:              # a short outage shouldn't end the watch
            work, misses = [], misses + 1
            log("couldn't look (%s)" % type(e).__name__)
            if misses >= 10:
                raise
        if work or time.time() + every > end:
            return work
        time.sleep(every)


def main(cloud=None):
    if cloud is None:
        if not os.environ.get("FIREBASE_SERVICE_ACCOUNT", "").strip():
            log("Not set up yet: add FIREBASE_SERVICE_ACCOUNT in GitHub (Settings > Secrets and variables > Actions).")
            work = []
            cloud = False
        else:
            cloud = Cloud()
    minutes = float(sys.argv[sys.argv.index("--watch") + 1]) if "--watch" in sys.argv else 0
    work = (watch(cloud, minutes) if minutes else waiting(cloud)) if cloud else []
    if "--check" in sys.argv or minutes:
        log("%d game(s) waiting" % len(work))
        if cloud:
            arrived(cloud)
            if not minutes:
                reasons(cloud)
        if os.environ.get("GITHUB_OUTPUT"):
            open(os.environ["GITHUB_OUTPUT"], "a").write("work=%s\n" % ("yes" if work else "no"))
        return
    stop = time.time() + HOURS * 3600
    for i, (_, school, game, g) in enumerate(work, 1):
        if time.time() > stop - 1200:
            log("Out of time for this run; the rest go next run.")
            break
        log("game %d of %d" % (i, len(work)))
        try:
            track(cloud, school, game, g, stop)
        except Exception as e:
            why = str(e) if isinstance(e, RuntimeError) else "Something went wrong while tracking."
            tries = ((g.get("run") or {}).get("tries") or 0) + (0 if isinstance(e, NoEngine) else 1)
            old = g.get("run") or {}
            cloud.set("schools/%s/gametape/%s/run" % (school, game), dict(state="error", at=now(), tries=tries, err=why, engine=isinstance(e, NoEngine), saw=",".join(sorted(g["plays"])), **({"had": old["had"], "by": old.get("by")} if old.get("had") else {})))
            for play in g["plays"]:
                cur = cloud.get("schools/%s/tracking/%s/%s" % (school, game, play)) or {}
                if cur.get("status") not in ("done", "error"):
                    cloud.set("schools/%s/tracking/%s/%s" % (school, game, play), dict(status="error", at=now(), clipAt=g["plays"][play].get("at") or 0, tries=tries, err=why))
            log("couldn't track this game (%s)" % (why if isinstance(e, RuntimeError) else type(e).__name__))


if __name__ == "__main__":
    main()
