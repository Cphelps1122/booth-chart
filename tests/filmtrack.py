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

tempfile.tempdir = tempfile.mkdtemp(prefix="filmtrack-test-")      # a folder of its own: a real job on this computer keeps its parts in the usual one

good = bad = 0


def ok(c, m):
    global good, bad
    print(("  PASS " if c else "  FAIL ") + m)
    good, bad = good + bool(c), bad + (not c)


# a stand-in tracker: p001 is tracked, p002 is left blank, and it writes down whether it could see the key
TRACKER = '''
import json, os, sys
G = json.load(open(sys.argv[1])); R = G["root"]; os.makedirs(R); K = json.load(open(G["known"])) if "known" in G else {}
if os.environ.get("TRACKER_LOG"): open(os.environ["TRACKER_LOG"], "a").write("%s | %s\\n" % (" ".join(G["plays"]), " ".join(sorted(K))))
for p, x in G["plays"].items():
    assert open(x["wide"]).read() == "film" and open(x["tight"]).read() == "film"
    assert "endzone" not in x or open(x["endzone"]).read() == "film"
    os.makedirs(R + "/" + p); why = None
    if p == "p002": why = "Couldn't find the snap."
    elif p == "p009": sys.exit(1)
    else:
        json.dump({"auto": True, "players": {str(i): {} for i in range(22)}, "key": "FIREBASE_SERVICE_ACCOUNT" in os.environ, "cams": sorted(set(x) - {"name"})}, open(R + "/" + p + "/play.json", "w"))
        for f in ("wide.mp4", "tight.mp4", "poster.jpg"): open(R + "/" + p + "/" + f, "w").write("x")
        json.dump({"play": p, "knew": len(K)}, open(R + "/" + p + "/said.json", "w"))
        if p == sorted(G["plays"])[0]: open(R + "/" + p + "/routes.mp4", "w").write("x"); open(R + "/" + p + "/routes.json", "w").write("{}")      # drawn up on one play only
    open(R + "/events.jsonl", "a").write(json.dumps({"play": p, "state": "blank" if why else "done", "why": why}) + "\\n")
'''
b = io.BytesIO()
with zipfile.ZipFile(b, "w") as z:
    z.writestr("game.py", TRACKER)
# one that can work in parts, like tracker 10: p002 is blank by itself, p004 when the game is looked at as a whole, and it stops on p005 without a word
STAGED = '''
import json, os, sys
G = json.load(open(sys.argv[1])); R, S = G["root"], G.get("stage"); os.makedirs(R, exist_ok=True); go = []
open(os.environ["PARTS_LOG"], "a").write("%s %s%s\\n" % (S, " ".join(G["plays"]), " knows:" + ",".join(sorted(json.load(open(G["known"])))) if "known" in G else ""))
assert not os.path.exists(R + "/events.jsonl") and not os.path.exists(R + "/go.json")
if os.path.exists(os.environ["PARTS_LOG"] + ".break"): sys.exit(1)
def tell(p, why=None): open(R + "/events.jsonl", "a").write(json.dumps({"play": p, "state": "blank" if why else "done", "why": why}) + "\\n")
for p, x in G["plays"].items():
    d, there = R + "/" + p, lambda f: os.path.exists(R + "/" + p + "/" + f)
    assert open(x["wide"]).read() == "film" and open(x["tight"]).read() == "film"
    if S in (None, "first"):
        assert not os.path.exists(d); os.makedirs(d + "/W/out0"); os.makedirs(d + "/W/out")
        for f in ("one", "cut.mp4", "a.log", "W/out0/x", "W/out/map"): open(d + "/" + f, "w").write(x["wide"])
        if p == "p002": tell(p, "Couldn't find the snap."); continue
    if S == "middle":
        assert there("one") and there("W/out/map") and open(d + "/one").read() == x["wide"]        # the same place on every computer
        assert not there("cut.mp4") and not there("a.log") and not there("W/out0")
    if S in (None, "middle"):
        open(d + "/all", "w").write(str(len(G["plays"])))
        if p == "p004": tell(p, "Couldn't line up the two cameras."); continue
    if S in (None, "last"):
        if p == "p005": continue
        json.dump({"auto": True, "players": {str(i): {} for i in range(22)}, "all": open(d + "/all").read()}, open(d + "/play.json", "w"))
        for f in ("wide.mp4", "tight.mp4", "poster.jpg"): open(d + "/" + f, "w").write("x")
        json.dump({"play": p}, open(d + "/said.json", "w"))
        tell(p)
    go.append(p)
if S in ("first", "middle"): json.dump(go, open(R + "/go.json", "w"))
'''
b2 = io.BytesIO()
with zipfile.ZipFile(b2, "w") as z:
    z.writestr("game.py", STAGED)
FILES = {"/engine": b.getvalue(), "/staged": b2.getvalue(), "/film": b"film", "/other": b"PK not the tracker"}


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
        self.d, self.files, self.wrote, self.box = db, {}, [], {}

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

    def keep(self, name, path):
        self.box[name] = open(path, "rb").read()

    def kept(self, prefix):
        return {k[len(prefix):] for k in self.box if k.startswith(prefix)}

    def bring(self, name, path):
        open(path, "wb").write(self.box[name])

    def drop(self, prefix):
        self.box = {k: v for k, v in self.box.items() if not k.startswith(prefix)}


def play(n, film="/film"):
    return {"n": n, "wide": U + "/film", "tight": U + film, "at": n}


def school(plays, engine="/engine", **g):
    game = dict({"name": "Test", "at": 1, "ready": 5, "plays": plays}, **g)
    return {"schools": {"melissa": {"gametape": {"_engine": {"url": U + engine}, "filmabc": game}, "games": {"real": {"clips": {"a": 1}}}}, "anna": {"gametape": {"filmxyz": game}}}}


def go(db):
    c = Fake(db)
    job.main(c)
    return c, c.d["schools"]["melissa"]


nap = time.sleep
time.sleep = lambda s: nap(min(s, .05))       # the job looks every 2 seconds; a stand-in tracker is through at once
FILES["/newer"] = FILES["/engine"] + b" "
job.ENGINES = [hashlib.sha256(FILES[f]).hexdigest() for f in ("/engine", "/newer")]

print("1. A game")
c, m = go(school({"p001": play(1), "p002": play(2), "p003": play(3, "/gone")}))
t = m["tracking"]["filmabc"]
ok(t["p001"]["status"] == "done" and t["p001"]["players"] == 22, "a tracked play is marked done")
d = json.loads(m["trackdata"]["filmabc"]["p001"])
ok(d["v"] == 3 and set(d["film"]) == {"wide", "tight", "poster", "routes"} and d["full"]["auto"], "its tracking and film are saved for the page")
_, two = go(school({"p001": play(1), "p004": play(4)}))
ok(set(json.loads(two["trackdata"]["filmabc"]["p004"])["film"]) == {"wide", "tight", "poster"}, "a play that couldn't be drawn up is still saved")
ok(d["full"]["key"] is False, "the tracker never sees the Firebase key")
ok(t["p002"]["status"] == "error" and t["p002"]["err"] == "Couldn't find the snap.", "a blank play says why")
ok(t["p003"]["status"] == "error" and "download" in t["p003"]["err"], "a clip that won't download doesn't stop the others")
ok(m["gametape"]["filmabc"]["run"]["state"] == "done", "the game is finished")
ok(all(not w.startswith("schools/melissa/games") and w.startswith("schools/melissa/") for w in c.wrote), "nothing under games/ or in another school was written")
n = len(c.wrote)
job.main(c)
ok(len(c.wrote) == n, "a finished game isn't tracked again")

c, m = go(school({"p001": dict(play(1), endzone=U + "/film"), "p003": dict(play(3), endzone=U + "/gone"), "p004": play(4)}))
cams = {k: json.loads(v)["full"]["cams"] for k, v in m["trackdata"]["filmabc"].items() if k[0] != "_"}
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

print("2b. More plays for a game that is through")
LOG = os.path.join(tempfile.mkdtemp(), "log")
os.environ["TRACKER_LOG"] = LOG
ran = lambda: [[x.split() for x in l.split("|")] for l in open(LOG).read().split("\n")[:-1]] if os.path.exists(LOG) else []
add = lambda m, *n: (m["gametape"]["filmabc"]["plays"].update({"p%03d" % i: play(i) for i in n}), m["gametape"]["filmabc"].update(ready=job.now()))
c, m = go(school({"p001": play(1), "p003": play(3), "p004": play(4), "p005": play(5)}))
before, said = dict(m["trackdata"]["filmabc"]), m["trackdata"]["filmabc"]["_learned"]
ok(sorted(said) == ["p001", "p003", "p004", "p005"] and json.loads(said["p003"]) == {"play": "p003", "knew": 0}, "what every play says about its game is kept")
ok(ran() == [[["p001", "p003", "p004", "p005"], []]] and not job.waiting(c), "nothing is known before the first plays")
m["gametape"]["filmabc"]["adding"] = job.now()
m["gametape"]["filmabc"]["plays"]["p006"] = play(6)
ok(not job.waiting(c), "while more plays are being sent the game waits")
add(m, 7, 8)
m["gametape"]["filmabc"].pop("adding")
time.sleep(.01)
job.main(c)
t, run = m["tracking"]["filmabc"], m["gametape"]["filmabc"]["run"]
ok(ran()[1:] == [[["p006", "p007", "p008"], ["p001", "p003", "p004", "p005"]]], "only the new plays are tracked, and the tracker is told about the four before them")
ok(all(t[p]["status"] == "done" for p in ("p001", "p006", "p007", "p008")) and run["state"] == "done" and run["tracked"] == 7, "then the game is through again, with all its plays")
ok(all(m["trackdata"]["filmabc"][p] == before[p] for p in ("p001", "p003", "p004", "p005")) and not job.waiting(c), "the plays from before stay as they were, and nothing is tracked twice")
add(m, 9 + 1)
job.main(c)
ok(ran()[-1] == [["p007", "p008", "p010"], ["p001", "p003", "p004", "p005", "p006", "p007", "p008"]], "one new play alone takes the two before it along")
add(m, 9)           # the stand-in breaks on this one
for _ in range(6):
    job.main(c)
ok(len(ran()) == 5 and not job.waiting(c) and m["tracking"]["filmabc"]["p009"]["status"] == "error" and m["tracking"]["filmabc"]["p010"]["status"] == "done", "added plays that don't work are tried twice and not forever")
add(m, 11, 12, 13)
job.main(c)
ok(ran()[-1][0] == ["p009", "p011", "p012", "p013"] and len(ran()) == 6, "and when more plays come, they are tried along with those")
m["gametape"]["filmabc"]["adding"] = job.now() - 3 * 3600000
m["gametape"]["filmabc"]["plays"].pop("p009")
m["gametape"]["filmabc"]["plays"]["p014"] = play(14)
ok(len(job.waiting(c)) == 1, "sending that broke off hours ago doesn't hold the game up")
c, m = go(school({"p001": play(1), "p003": play(3), "p004": play(4)}))
[m["gametape"]["filmabc"]["run"].pop(k) for k in ("had", "saw")]; m["trackdata"]["filmabc"].pop("_learned")      # a game from before this was there
time.sleep(.01)
ok(not job.waiting(c), "a game that was through before all this stays as it is")
add(m, 5, 6, 7)
job.main(c)
ok(ran()[-1] == [["p005", "p006", "p007"], []] and m["gametape"]["filmabc"]["run"]["state"] == "done", "and takes more plays too")
m["gametape"]["_engine"].update(url=U + "/newer", at=job.now() + 1)
old, job.now = job.now, lambda: int(time.time() * 1000) + 5
job.main(c)
job.now = old
ok(ran()[-1] == [["p001", "p003", "p004", "p005", "p006", "p007"], []], "a newer tracker takes the whole game again")
os.environ.pop("TRACKER_LOG")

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

print("4. Gain, down and distance")
P = lambda n, togo, team=False, kick=False: dict(n=n, togo=togo, team=team, kick=kick)
got = lambda *L: [(o["gain"] if o["gain"] is None else round(o["gain"]), o["down"], o["down"] and round(o["dist"])) for _, o in sorted(job.chains(list(L)).items())]
ok(got(P(1, 60, True), P(2, 75), P(3, 71), P(4, 60), P(5, 63), P(6, 58)) == [(None, None, None), (4, 1, 10), (11, 2, 6), (-3, 1, 10), (5, 2, 13), (None, 3, 8)], "a drive is counted from the first play after the other team had the ball")
ok(got(P(1, 60, kick=True), P(2, 8), P(3, 5)) == [(None, None, None), (3, 1, 8), (None, 2, 5)], "inside the 10 it is to the goal")
ok(got(P(4, 70), P(5, 66), P(7, 60)) == [(4, None, None), (None, None, None), (None, None, None)], "without knowing where the drive started there is a gain but no down, and a missing clip means no gain")
ok(got(P(1, 60, True), P(2, 75), P(3, 65.3)) == [(None, None, None), (10, 1, 10), (None, None, None)], "too close to the marker to say is left blank")
ok(got(P(1, 60, True), P(2, 75), P(3, 85), P(4, 80))[2:] == [(5, None, None), (None, None, None)], "a loss of exactly 10 may be a flag, so the count stops")
ok(got(P(1, 20), P(2, 75))[0][0] is None, "a big move back is a score or a turnover, not a loss")
c = Fake(school({"p%03d" % n: play(n) for n in (1, 2, 3)}))
rows = [["Yard line", "Own 25", "-", None], ["Down and distance", "Not filled in yet", "-", None], ["Gain", "Not filled in yet", "-", None], ["Hash", "L", "-", None], ["Run or pass", "Pass", "-", None]]
for n, togo, dark in ((1, 50, True), (2, 75, False), (3, 71, False)):
    c.set("schools/melissa/trackdata/filmabc/p%03d" % n, json.dumps(dict(full=dict(los=togo, side=dict(dark=dark), rows=rows, facts=[["On this play", [["Run or pass", "Pass"], ["Likely thrown to", "WR left"]]]]))))
    c.set("schools/melissa/tracking/filmabc/p%03d" % n, dict(status="done"))
job.spots(c, "melissa", "filmabc", c.get("schools/melissa/gametape/filmabc/plays"))
R = [[r[1] for r in json.loads(c.get("schools/melissa/trackdata/filmabc/p%03d" % n))["full"]["rows"][1:] if r[0] not in ("Hash", "Run or pass")] for n in (1, 2, 3)]
ok(R == [["Not filled in yet"] * 4, ["1st and 10", "4", "Yes", "-0.1"], ["2nd and 6"] + ["Not filled in yet"] * 3], "they are written into the plays: %s" % R)
S = c.get("schools/melissa/tracking/filmabc/p002")
ok(S["status"] == "done" and S["sum"] == dict(dd="1st and 10", gain=4, ok=True, pts=-0.1, dark=False, yl="Own 25", hash="L", type="Pass", who="~WR left"), "and in short next to the status, for the list of plays and the play log: %s" % S)
c.wrote.clear()
job.spots(c, "melissa", "filmabc", c.get("schools/melissa/gametape/filmabc/plays"))
ok(not c.wrote, "a second look writes nothing new")
k_ = "schools/melissa/trackdata/filmabc/p002"
was = c.get(k_)
c.set(k_, json.dumps(dict(full=dict(json.loads(was)["full"], scramble=True, ran=dict(who="QB", yards=3.8), facts=[["On this play", [["Run or pass", "Pass"], ["Ran with it", "No. 2 (QB)"]]]]))))
job.spots(c, "melissa", "filmabc", c.get("schools/melissa/gametape/filmabc/plays"))
S = c.get("schools/melissa/tracking/filmabc/p002")["sum"]
ok((S["type"], S["scr"], S["who"], S["gain"], "res" in S) == ("Pass", True, "No. 2 (QB)", 4, False) and ["Pass result", "Scramble"] in [r[:2] for r in json.loads(c.get(k_))["full"]["rows"]], "a scramble goes into the play log as a pass play the quarterback ran himself: %s" % S)
c.set(k_, was)
job.spots(c, "melissa", "filmabc", c.get("schools/melissa/gametape/filmabc/plays"))
ok(c.get("schools/melissa/trackdata/filmabc/_players") is None, "no numbers on any play, so no table of players")
who = lambda n, *r: [n] + list(r)
full = lambda dark, qb, *T: dict(los=75, side=dict(dark=dark), rows=rows, players=dict(QB=dict(pos="QB", label=qb), L1=dict(pos="OL", label="57")), groups=[dict(title=t, cols=[], rows=R) for t, R in T])
one = full(False, "~2", ("Offensive line", [who("~No. 57 (LT)", "+1.4", "~+2.0"), who("LG", "+1.0", "+1.0"), who("No. 70 (RG)", None, "-0.3")]), ("Linebackers", [who("No. 7 (LB left 1)", "3.5", "0.9 s", "6 mph", None, "12")]), ("Something new", [who("No. 9 (X)", "1")]))
two = full(True, "QB", ("Receivers and backs", [who("No. 7 (WR left 2)", "15", "22", "4.8", "3.1", None, "4.1")]), ("Defensive backs", [who("No. 20 (DB left)", "6.9", "9", "10"), who("No. 20 (DB right)", "5.0", "11", "12")]))
for n, f in ((1, one), (2, two)):
    c.set("schools/melissa/trackdata/filmabc/p%03d" % n, json.dumps(dict(full=f)))
job.spots(c, "melissa", "filmabc", c.get("schools/melissa/gametape/filmabc/plays"))
W = json.loads(c.get("schools/melissa/trackdata/filmabc/_players"))["plays"]
ok(W["p001"] == [dict(n="57", t=0, g="OL", p="LT", m1=1.4), dict(n="70", t=0, g="OL", p="RG", m2=-0.3), dict(n="7", t=1, g="LB", p="LB left 1", o=3.5, f=0.9, h=6.0, v=12.0), dict(n="2", t=0, g="QB", p="QB")], "every player with a number is written down for the whole game, without guesses and without men nobody could name: %s" % W["p001"])
ok(W["p002"] == [dict(n="7", t=1, g="REC", p="WR left 2", v=15.0, r=22.0, s1=4.8, s2=3.1, d2=4.1)] and "p003" not in W, "the same number twice in one team is misread and left out, and number 7 is the same man on offense and defense: %s" % W["p002"])
c.wrote.clear()
job.spots(c, "melissa", "filmabc", c.get("schools/melissa/gametape/filmabc/plays"))
ok(not any("_players" in w for w in c.wrote), "and it is only written again when something changed")
line = {"L%d" % i: dict(off=True, pos="OL", name=n, label=x) for i, (n, x) in enumerate([("LT", "LT"), ("LG", "~56"), ("C", "72"), ("RG", "RG"), ("RT", "RT")], 1)}
three = dict(full(False, "QB", ("Offensive line", [who("LT", "+1.4"), who("~No. 56 (LG)", "+1.0"), who("No. 72 (C)", None), who("RG", "1"), who("RT", "2")])), players=dict(line, QB=dict(off=True, pos="QB", name="QB", label="QB"), X1=dict(off=False, pos="LB", name="LB left 1", label="65")))
c.set("schools/melissa/trackdata/filmabc/p003", json.dumps(dict(full=three, film={"wide": "x"})))
later = os.path.join(tempfile.mkdtemp(), "names.json")
json.dump({"p003": {"LT": "~57", "LG": "~66", "C": "~70", "RG": "~72", "RT": "65", "QB": "~2"}, "p099": {"LT": "~1"}}, open(later, "w"))
c.wrote.clear()
job.gains(c, "melissa", "filmabc", dict(plays=c.get("schools/melissa/gametape/filmabc/plays")), later)
r = json.loads(c.get("schools/melissa/trackdata/filmabc/p003"))
ok([r["full"]["players"][k]["label"] for k in ("L1", "L2", "L3", "L4", "L5", "QB", "X1")] == ["~57", "~66", "72", "RG", "65", "~2", "65"] and r["film"] == {"wide": "x"}, "a play from before gets the numbers that are known now; one that was read stays, and no number goes to two men of a team")
ok([x[0] for x in r["full"]["groups"][0]["rows"]] == ["~No. 57 (LT)", "~No. 66 (LG)", "No. 72 (C)", "RG", "No. 65 (RT)"] and [x["n"] for x in json.loads(c.get("schools/melissa/trackdata/filmabc/_players"))["plays"]["p003"]] == ["57", "66", "72", "65", "2"], "in its table and in the one of the whole game too")
ok(not any(w.endswith(("/p001", "/p002")) for w in c.wrote), "the other plays stay as they are")
c.wrote.clear()
job.gains(c, "melissa", "filmabc", dict(plays=c.get("schools/melissa/gametape/filmabc/plays")), later)
ok(not c.wrote, "and once is enough")
was = json.loads(c.get("schools/melissa/trackdata/filmabc/p003"))
def again(labels, **known):
    for k, x in zip(("L1", "L2", "L3", "L4", "L5", "QB"), labels):
        was["full"]["players"][k]["label"] = x
    return job.name(was["full"], known), [was["full"]["players"][k]["label"] for k in ("L1", "L2", "L3", "L4", "L5", "QB")]
ok(again(["65", "68", "50", "RG", "RT", "2"], LT="!~72", LG="!68", C="!~50", RG="!~65", RT="~77", QB="!~1") == (4, ["~72", "68", "50", "~65", "~77", "~1"]), "a number that was read wrong on one play gives way when the other plays are sure, and then it is free for the man who wears it")
ok(again(["65", "68", "50", "72", "RT", "2"], LT="!72", RG="!~65") == (2, ["72", "68", "50", "~65", "RT", "2"]), "two men who had each other's number trade them")
was["full"]["players"]["R1"] = dict(off=True, pos="TE", name="TE", label="65")
ok(again(["65", "68", "50", "72", "RT", "2"], LT="!72", RG="!~65") == (0, ["65", "68", "50", "72", "RT", "2"]), "but not when a third man has one of the two")
inc = lambda n, togo, side=20.: dict(P(n, togo), type="Pass", side=side)
ok([(o["down"], o["down"] and round(o["dist"]), o["pass"], o["gain"]) for _, o in sorted(job.chains([P(1, 60, True), inc(2, 75.), inc(3, 75.6), inc(4, 76.1), P(5, 60, True)]).items())][1:4] == [(1, 10, "Incomplete", 0), (2, 10, "Incomplete", 0), (3, 10, None, None)], "after two incomplete passes it is 3rd and 10, though the two starts were read half a yard apart")
suc = lambda *L: [(o["success"], o["points"] is not None) for _, o in sorted(job.chains(list(L)).items())]
ok(suc(P(1, 60, True), P(2, 75), P(3, 72), P(4, 68), P(5, 64), P(6, 60)) == [(None, False), (False, True), (False, True), (True, True), (True, True), (None, False)], "3 on 1st and 10 and 4 on 2nd and 7 are not a success, a first down always is")
ok(suc(P(1, 60, True), P(2, 75), P(3, 65.3), P(4, 60))[1:] == [(True, False), (None, False), (None, False)], "9.7 yards on 1st and 10 are a success, but no call after it when the spot is too close to the marker")
dn = lambda *L: [(o["down"], o["down"] and round(o["dist"]), o["guess"]) for _, o in sorted(job.chains(list(L)).items())]
ok(dn(P(1, 60, True), P(2, 75), P(3, 65.3), P(4, 62), P(5, 59.5), P(6, None, kick="punt"))[2:5] == [(1, 10, False), (2, 7, False), (3, 4, False)], "a close first down is settled by the punt three plays later")
ok(dn(P(1, 60, True), P(2, 75), P(3, 65.3), P(4, 62), P(5, 59.5), P(6, 57), P(7, None, kick="punt"))[2:6] == [(2, 0, False), (1, 10, False), (2, 8, False), (3, 5, False)], "and with one more play before the punt it wasn't one")
ok(dn(P(1, 60, True), P(2, 75), dict(P(3, None), still=True), P(4, 80), P(5, 71))[3:] == [(1, 15, False), (2, 6, False)], "a clip where nobody moves and 5 yards back: a flag before the snap, still 1st down")
ok(dn(P(1, 60, True), P(2, 75), P(3, None), P(4, 68), P(5, 61))[3:] == [(3, 3, False), (1, 10, False)] and dn(P(1, 60, True), P(2, 75), P(3, None), P(4, 68), P(5, 64), P(6, None, kick="punt"))[3][0] is None, "one clip that was left blank in a drive: the down is known only when the rest of the drive fits")
ok([x[0] for x in dn(P(1, 60, True), dict(P(2, 75), ran=-4.6), P(3, 80), P(4, 76), P(5, 71))] [2] in (None, 2) and dn(P(1, 60, True), dict(P(2, 75), ran=3.), P(3, 80), P(4, 76), P(5, 71))[2] == (1, 15, True), "5 yards back though the runner got 3: a flag")
ok(suc(P(4, 70), P(5, 58), P(7, 60), P(8, 60.2), P(9, 65.3), P(10, 61)) == [(True, False), (None, False), (False, False), (None, False), (None, False), (None, False)], "without a down only 10 yards or more and no gain are called, and a loss of 5 may be a flag")
ok(suc(P(1, 60, True), P(2, 75), P(3, 72), P(4, 70), P(5, None, kick=True), P(6, 80, True))[3] == (False, False) and suc(P(1, 60), P(2, 57), P(3, None, kick=True))[1] == (None, False), "a 3rd down right before a punt was no success")
run_ = lambda *L: [(o["gain"], o["ran"], o["success"]) for _, o in sorted(job.chains([dict(P(n, togo), team=n == 1, ran=ran) for n, togo, ran in L]).items())]
ok(run_((1, 60, None), (2, 75, 20), (3, 71, 7.6))[1:] == [(4, False, True), (7.6, True, True)], "no next play: the gain is where the runner was stopped, but the next play's start always comes first")
ok(run_((1, 60, None), (2, 4, 6.2))[1:] == [(4, True, True)] and run_((1, 60, None), (2, 75, 2.2))[1:] == [(2.2, True, False)], "into the end zone is a success and no more than the yards that were left, 2 yards on 1st and 10 isn't")
res_ = lambda after, side, to=True, kind="Pass", team=True: job.chains([dict(P(1, 60), team=True, type=kind, side=20., to=to), dict(P(2, after), team=team, type="Run", side=side)])[1]["pass"]
ok([res_(60.3, 20.6), res_(52, 20.4), res_(60.1, 33.), res_(61.4, 20.)] == ["Incomplete", "Complete", "Complete", "Complete"], "a pass is incomplete when the ball goes back to the very same place, along and across the field")
ok([res_(66, 21, to=False), res_(66, 21), res_(62, 21, to=False), res_(60, 20, kind="Run"), res_(60, 20, kind=None), res_(60, None), res_(60, 20, team=False)] == ["Sack", None, None, None, None, None, None], "a big loss with nobody to throw to is a sack, and nothing is said about a run, an unclear play or a new team")
scr_ = lambda after, side=20.3, team=True, ran=None, togo=60: [job.chains([dict(P(1, togo), team=True, type="Pass", side=20., to=False, scr=True, ran=ran), dict(P(2, after), team=team, type="Run", side=side)])[1][k] for k in ("pass", "gain", "td")]
ok([scr_(53), scr_(64), scr_(60, 20.1), scr_(None, ran=6.2), scr_(75, team=False, ran=11.6, togo=12)] == [["Scramble", 7, False], ["Scramble", -4, False], ["Scramble", 0, False], ["Scramble", 6.2, False], ["Scramble", 12, True]], "a scramble stays a scramble, whatever it gained, also with no next play and for a touchdown")
td_ = lambda *L: [(o["gain"], o["td"], o["success"], o["down"]) for _, o in sorted(job.chains([dict(P(n, togo, team, kick), ran=ran) for n, togo, team, kick, ran in L]).items())]
ok(td_((1, None, False, "kick", None), (2, 60, True, False, 54), (3, 6, True, False, 5.3), (4, 3.1, True, False, None), (5, None, False, "kick", None), (6, 70, False, False, 2))[1:] == [(54, False, True, 1), (6, True, True, 1), (None, False, None, None), (None, False, None, None), (2, False, False, 1)], "a runner who gets to the goal line scores, the try after it from the 3 is no down and hides nothing, and after a kickoff it is 1st and 10")
ok(td_((1, 60, False, False, None), (2, 9, True, False, 6.1), (3, 3, True, False, None))[1:] == [(6, False, True, 1), (None, False, None, 2)] and td_((1, 60, False, False, None), (2, 4, True, False, 3.4), (3, 1, True, False, None))[1:] == [(3, False, True, 1), (None, False, None, 2)], "stopped at the 3 or at the 1 he didn't score")
ok(td_((1, 60, False, False, None), (2, 4, True, False, 3.4), (3, None, False, "kick", None))[1][:3] == (4, True, True) and suc(P(1, 60, True), P(2, 75), P(3, 72), P(4, 70), P(5, None, kick="kick"))[3][0] is None, "an extra point after it says the same, and a field goal on 4th down leaves the 3rd down open")
kick_ = lambda *L: [(o["gain"] if o["gain"] is None else round(o["gain"], 1), o["td"], o["success"], o["pass"]) for _, o in sorted(job.chains([dict(P(n, None if k else togo, n > 1, k), type="Pass", to=True, side=side, spot=togo if k else None) for n, togo, side, k in L]).items())]
ok(kick_((1, None, None, "kick"), (2, 75, 33, False), (3, 75.2, 33.2, False), (4, 72.9, 33, False), (5, 69.3, 20.3, "punt"))[1:4] == [(0, False, False, "Incomplete"), (2.2, False, False, "Complete"), (3.6, False, False, "Complete")], "where a punt starts says what the play before it gained")
ok(kick_((1, None, None, "kick"), (2, 30, 33, False), (3, 3.1, 26, "kick"))[1] == (30, True, True, "Complete") and kick_((1, 60, 20, False), (2, 15.2, 33.3, False), (3, 15.5, 33.5, "kick"))[1] == (0, False, None, "Incomplete"), "an extra point after a pass is a touchdown, a field goal is not")
ok(kick_((1, None, None, "kick"), (2, 8, 26, False), (3, 7, 26, False), (4, 6, 26, False), (5, 3, 26, "kick"))[3][:3] == (None, False, None), "3rd down inside the 10 and then a kick from the 3: it could be either, so nothing is said")
from points import value, worth
ok(value(1, 75, 10) < value(1, 40, 10) < value(1, 5, 5) and value(3, 50, 10) < value(2, 50, 10) < value(1, 50, 10), "a spot is worth more closer to the goal and on an earlier down")
ok(worth((3, 50, 4), (1, 45, 10))[1] and not worth((1, 75, 10), (2, 75, 10))[1], "a first down adds points, no gain takes them away")

print("5. The tracker breaks")
c, m = go(school({"p001": play(1), "p009": play(9)}))
ok(m["tracking"]["filmabc"]["p001"]["status"] == "done" and m["tracking"]["filmabc"]["p009"]["status"] == "error", "plays finished before it broke are kept")
job.main(c)
job.main(c)
r = m["gametape"]["filmabc"]["run"]
ok(r["state"] == "error" and r["tries"] == 2, "it stops after two tries")

print("6. A game too long for one run")
job.ENGINES.append(hashlib.sha256(FILES["/staged"]).hexdigest())
job.PARTS, job.FIT, job.whole.BATCH = {job.ENGINES[-1][:12]}, 3, 2
notes = os.environ["PARTS_LOG"] = os.path.join(tempfile.mkdtemp(), "log")
late, clock, drive, sleep = [0], time.time, job.drive, time.sleep


def slow(*a):       # every part takes an hour and a half
    r = drive(*a)
    late[0] += 5400
    return r


def through(c, most=9):
    """Runs the job until nothing is waiting. Returns the state after each run."""
    out = []
    while job.waiting(c) and len(out) < most:
        job.main(c)
        out.append(copy.deepcopy(c.d["schools"]["melissa"]["gametape"]["filmabc"]["run"]))
    return out


def parts():
    x = [ln.split() for ln in open(notes)] if os.path.exists(notes) else []
    if x:
        os.remove(notes)
    return x


job.time.time, job.drive = lambda: clock() + late[0], slow
long = lambda n=7: school({"p%03d" % i: play(i) for i in range(1, n + 1)}, engine="/staged")
c = Fake(long())
m, runs = c.d["schools"]["melissa"], through(c)
t, x = m["tracking"]["filmabc"], parts()
ok(runs[-1]["state"] == "done" and len(runs) > 1 and all(r["state"] == "paused" and r["tries"] == 0 for r in runs[:-1]), "it carries on in the next run until it is through: %s" % [r["state"] for r in runs])
ok([y[0] for y in x] == ["first"] * 4 + ["middle"] + ["last"] * 3 and sorted(sum((y[1:] for y in x if y[0] == "first"), [])) == sorted(m["gametape"]["filmabc"]["plays"]), "nothing is done twice: %s" % [" ".join(y) for y in x])
ok({p for p in t if t[p]["status"] == "done"} == {"p001", "p003", "p006", "p007"} and all(json.loads(m["trackdata"]["filmabc"][p])["full"]["all"] == "6" for p in ("p001", "p007")), "every play was looked at together with all the others")
ok((t["p002"]["err"], t["p004"]["err"], t["p005"]["err"]) == ("Couldn't find the snap.", "Couldn't line up the two cameras.", "The tracker stopped on this play."), "a blank play says why, wherever it happened")
ok((runs[-1]["tracked"], runs[-1]["blank"]) == (4, 3) and not c.box and not os.path.exists(os.path.join(tempfile.gettempdir(), "filmtrack-parts")), "what was kept between the runs is gone when the game is through")

c = Fake(long())
m = c.d["schools"]["melissa"]
job.main(c)
t = m["tracking"]["filmabc"]
ok(t["p001"]["status"] == "working" and "waits for the other plays" in t["p001"]["note"] and t["p007"]["status"] == "waiting" and "p007" not in m.get("trackdata", {}).get("filmabc", {}), "in between, the page can say how far each play is")
ok(c.box and all(k.startswith("schools/melissa/work/filmabc/") for k in c.box) and not any("work/" in k for k in c.files), "what is kept has no link and stays in the school's own storage")
x = parts()
m["gametape"]["filmabc"]["plays"]["p001"]["at"] = 99
through(c)
y = [y for y in parts() if y[0] != "last"]
ok(m["gametape"]["filmabc"]["run"]["state"] == "done" and m["tracking"]["filmabc"]["p001"]["clipAt"] == 99 and y == [["first", "p001", "p007"], ["middle", "p001", "p003", "p004", "p005", "p006", "p007"]], "a clip replaced in between is looked at again, the others aren't: %s" % y)

m["gametape"]["filmabc"]["plays"].update({"p%03d" % i: play(i) for i in (8, 9, 10, 11)})
m["gametape"]["filmabc"]["ready"] = job.now()
before = dict(m["trackdata"]["filmabc"])
runs, y = through(c), parts()
ok([x for x in y if x[0] == "middle"] == [["middle", "p008", "p009", "p010", "p011", "knows:p001,p003,p006,p007"]] and not any("p001" in x[1:] for x in y), "more plays than one run can take, added to a game that is through: only they are tracked, with what the others told: %s" % y)
ok(runs[-1]["state"] == "done" and (runs[-1]["tracked"], runs[-1]["blank"]) == (8, 3) and m["trackdata"]["filmabc"]["p001"] == before["p001"] and not c.box and not job.waiting(c), "and the game is through with all its plays")

c = Fake(long())
m = c.d["schools"]["melissa"]
job.main(c)
open(notes + ".break", "w").close()
runs = through(c)
ok([(r["state"], r["tries"]) for r in runs] == [("error", 1), ("error", 2)] and m["tracking"]["filmabc"]["p001"]["err"] == "The tracker stopped before it was through.", "a tracker that keeps breaking is given up after two tries: %s" % [(r["state"], r["tries"]) for r in runs])
os.remove(notes + ".break")
parts()
m["gametape"]["filmabc"]["run"].update(state="error", tries=1)
runs, x = through(c), parts()
ok(runs[-1]["state"] == "done" and "p001" not in sum((y for y in x if y[0] == "first"), []), "and when it works again, what was done before it broke isn't done twice")

db = long(4)
db["schools"]["melissa"]["tracking"] = {"filmabc": {"p001": {"status": "done", "by": "an older one"}, "p003": {"status": "error", "by": "an older one", "err": "x"}}}
c = Fake(db)
m, seen = c.d["schools"]["melissa"], []
job.drive = lambda *a: (seen.append(copy.deepcopy(m["tracking"]["filmabc"])), slow(*a))[1]
through(c)
ok(all(s["p001"]["status"] == "done" for s in seen) and seen[0]["p003"]["status"] != "error" and m["tracking"]["filmabc"]["p001"]["by"] == job.ENGINES[-1][:12], "a play tracked before keeps its result until the new one is there")
job.drive = slow
parts()

go(long(3))
ok([y[0] for y in parts()] == ["None"], "a game that fits is tracked in one go, as before")
job.PARTS = set()
go(long(5))
ok([y[0] for y in parts()] == ["None"], "and so is every game with a tracker that can't work in parts")
job.time.time, job.drive = clock, drive

print("\n%d passed, %d failed" % (good, bad))
sys.exit(1 if bad else 0)
