"""The game film job (tools/filmtrack/run.py) against a made-up database, storage and tracker.
Run: python tests/filmtrack.py      (needs only requests)"""
import copy
import hashlib
import http.server
import io
import json
import os
import sys
import tempfile
import threading
import time
import zipfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools", "filmtrack"))
import run as job  # noqa: E402

good = bad = 0


def ok(c, m):
    global good, bad
    print(("  PASS " if c else "  FAIL ") + m)
    good, bad = good + bool(c), bad + (not c)


# a stand-in tracker: p001 is tracked, p002 is left blank, and it writes down whether it could see the key
TRACKER = '''
import json, os, sys
G = json.load(open(sys.argv[1])); R = G["root"]; os.makedirs(R)
for p, x in G["plays"].items():
    assert open(x["wide"]).read() == "film" and open(x["tight"]).read() == "film"
    assert "endzone" not in x or open(x["endzone"]).read() == "film"
    os.makedirs(R + "/" + p); why = None
    if p == "p002": why = "Couldn't find the snap."
    elif p == "p009": sys.exit(1)
    else:
        json.dump({"auto": True, "players": {str(i): {} for i in range(22)}, "key": "FIREBASE_SERVICE_ACCOUNT" in os.environ, "cams": sorted(set(x) - {"name"})}, open(R + "/" + p + "/play.json", "w"))
        for f in ("wide.mp4", "tight.mp4", "poster.jpg"): open(R + "/" + p + "/" + f, "w").write("x")
    open(R + "/events.jsonl", "a").write(json.dumps({"play": p, "state": "blank" if why else "done", "why": why}) + "\\n")
'''
b = io.BytesIO()
with zipfile.ZipFile(b, "w") as z:
    z.writestr("game.py", TRACKER)
FILES = {"/engine": b.getvalue(), "/film": b"film", "/other": b"PK not the tracker"}


class Web(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        x = FILES.get(self.path)
        self.send_response(200 if x is not None else 404)
        self.end_headers()
        self.wfile.write(x or b"")

    def log_message(self, *a):
        pass


web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Web)
threading.Thread(target=web.serve_forever, daemon=True).start()
U = "http://127.0.0.1:%d" % web.server_port


class Fake:
    def __init__(self, db):
        self.d, self.files, self.wrote = db, {}, []

    def get(self, path):
        o = self.d
        for k in path.split("/"):
            o = o.get(k) if isinstance(o, dict) else None
        return copy.deepcopy(o)

    def set(self, path, val):
        self.wrote.append(path)
        ks = path.split("/")
        o = self.d
        for k in ks[:-1]:
            o = o.setdefault(k, {})
        o[ks[-1]] = copy.deepcopy(val)

    def upload(self, name, path, kind):
        self.files[name] = kind
        return "link:" + name


def play(n, film="/film"):
    return {"n": n, "wide": U + "/film", "tight": U + film, "at": n}


def school(plays, engine="/engine", **g):
    game = dict({"name": "Test", "at": 1, "ready": 5, "plays": plays}, **g)
    return {"schools": {"melissa": {"gametape": {"_engine": {"url": U + engine}, "filmabc": game}, "games": {"real": {"clips": {"a": 1}}}}, "anna": {"gametape": {"filmxyz": game}}}}


def go(db):
    c = Fake(db)
    job.main(c)
    return c, c.d["schools"]["melissa"]


FILES["/newer"] = FILES["/engine"] + b" "
job.ENGINES = [hashlib.sha256(FILES[f]).hexdigest() for f in ("/engine", "/newer")]

print("1. A game")
c, m = go(school({"p001": play(1), "p002": play(2), "p003": play(3, "/gone")}))
t = m["tracking"]["filmabc"]
ok(t["p001"]["status"] == "done" and t["p001"]["players"] == 22, "a tracked play is marked done")
d = json.loads(m["trackdata"]["filmabc"]["p001"])
ok(d["v"] == 3 and set(d["film"]) == {"wide", "tight", "poster"} and d["full"]["auto"], "its tracking and film are saved for the page")
ok(d["full"]["key"] is False, "the tracker never sees the Firebase key")
ok(t["p002"]["status"] == "error" and t["p002"]["err"] == "Couldn't find the snap.", "a blank play says why")
ok(t["p003"]["status"] == "error" and "download" in t["p003"]["err"], "a clip that won't download doesn't stop the others")
ok(m["gametape"]["filmabc"]["run"]["state"] == "done", "the game is finished")
ok(all(not w.startswith("schools/melissa/games") and w.startswith("schools/melissa/") for w in c.wrote), "nothing under games/ or in another school was written")
n = len(c.wrote)
job.main(c)
ok(len(c.wrote) == n, "a finished game isn't tracked again")

c, m = go(school({"p001": dict(play(1), endzone=U + "/film"), "p003": dict(play(3), endzone=U + "/gone"), "p004": play(4)}))
cams = {k: json.loads(v)["full"]["cams"] for k, v in m["trackdata"]["filmabc"].items()}
ok(cams["p001"] == ["endzone", "tight", "wide"], "an End Zone clip goes to the tracker with its play")
ok(cams["p003"] == cams["p004"] == ["tight", "wide"], "a play without one, or whose End Zone clip won't download, is tracked from Wide and Tight")

print("2. Not ready, or someone else has it")
ok(not job.waiting(Fake(school({"p001": play(1)}, ready=None))), "an upload that hasn't finished waits")
ok(not job.waiting(Fake(school({"p001": play(1)}, run={"state": "working", "at": job.now(), "tries": 1}))), "a game being tracked is left alone")
ok(len(job.waiting(Fake(school({"p001": play(1)}, run={"state": "working", "at": job.now() - 30 * 60000, "tries": 1})))) == 1, "a run that died is picked up again")

c, naps = Fake(school({"p001": play(1)}, ready=None)), []
sleep, job.time.sleep = job.time.sleep, lambda s: (naps.append(s), len(naps) == 3 and c.set("schools/melissa/gametape/filmabc/ready", 5))
ok(len(job.watch(c, 300)) == 1 and naps == [30] * 3, "the watch sees an upload within a minute of it finishing")
c, real, tries = Fake(school({"p001": play(1)})), Fake.get, []
c.get = lambda path: real(c, path) if len(tries) > 2 else (tries.append(1), 1 / 0)
ok(len(job.watch(c, 300)) == 1, "a short outage doesn't end the watch")
t0, clock, job.time.sleep = [0], job.time.time, lambda s: t0.__setitem__(0, t0[0] + s)
job.time.time = lambda: clock() + t0[0]
ok(job.watch(Fake(school({"p001": play(1)}, ready=None)), 300) == [] and 290 * 60 < t0[0] <= 300 * 60, "with nothing to track it stops when its time is up")
job.time.sleep, job.time.time = sleep, clock

print("3. The tracker file")
c, m = go(school({"p001": play(1)}, engine="/other"))
ok("isn't the one" in m["tracking"]["filmabc"]["p001"]["err"] and not c.files, "a different file is refused and never run")
ok(not job.waiting(c), "it isn't tried over and over with the same file")
m["gametape"]["_engine"].update(url=U + "/engine", at=job.now() + 1)
job.main(c)
ok(m["tracking"]["filmabc"]["p001"]["status"] == "done", "putting the right one in place gets the game tracked")

c, m = go(school({"p001": play(1), "p002": play(2)}))
m["gametape"]["_engine"].update(url=U + "/newer", at=job.now() + 1)
time.sleep(.01)
ok(len(job.waiting(c)) == 1, "a newer tracker file puts a finished game back in line")
old, job.now = job.now, lambda: int(time.time() * 1000) + 5
c.wrote.clear()
job.main(c)
job.now = old
t = m["tracking"]["filmabc"]
ok(t["p001"]["status"] == "done" and t["p001"]["by"] == job.ENGINES[1][:12] and any("trackdata" in w for w in c.wrote), "its plays are tracked again with it")
ok(not job.waiting(c), "and only once")

print("4. The tracker breaks")
c, m = go(school({"p001": play(1), "p009": play(9)}))
ok(m["tracking"]["filmabc"]["p001"]["status"] == "done" and m["tracking"]["filmabc"]["p009"]["status"] == "error", "plays finished before it broke are kept")
job.main(c)
job.main(c)
r = m["gametape"]["filmabc"]["run"]
ok(r["state"] == "error" and r["tries"] == 2, "it stops after two tries")

print("\n%d passed, %d failed" % (good, bad))
sys.exit(1 if bad else 0)
