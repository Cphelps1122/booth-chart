"""Runs the tracker again on the uploaded games and logs which step failed and its error. Saves nothing: no film, names or results
leave the machine, only step names, error text and a few scores. For finding out why a play was left blank.

python tools/filmtrack/why.py [sizes]   (needs FIREBASE_SERVICE_ACCOUNT, like run.py)
"sizes" only logs how long each angle of each play is, and doesn't run the tracker.
"""
import json
import os
import re
import subprocess
import sys
import tempfile

import run

cloud = run.Cloud()
for school in run.SCHOOLS:
    tape = cloud.get("schools/%s/gametape" % school) or {}
    games = sorted((g.get("ready") or 0, k, g) for k, g in tape.items() if not k.startswith("_") and isinstance(g, dict) and g.get("ready"))
    for i, (_, _, g) in enumerate(games, 1):
        with tempfile.TemporaryDirectory() as tmp:
            eng, by = run.engine(cloud, school, tmp)
            os.makedirs(tmp + "/film")
            plays = {}
            for play, rec in sorted(g["plays"].items()):
                plays[play] = {}
                for cam in ("wide", "tight", "endzone"):
                    if rec.get(cam):
                        plays[play][cam] = "%s/film/%s_%s.mp4" % (tmp, play, cam)
                        run.fetch(rec[cam], plays[play][cam])
            if sys.argv[1:] == ["sizes"]:
                import cv2
                run.log("upload %d: frames, frames a second and picture size of Wide, Tight, End Zone" % i)
                for play, cams in plays.items():
                    c = {k: cv2.VideoCapture(v) for k, v in cams.items()}
                    run.log("  %s %s" % (play, {k: [int(v.get(7)), round(v.get(5), 2), int(v.get(3)), int(v.get(4))] for k, v in c.items()}))
                continue
            json.dump(dict(root=tmp + "/out", plays=plays), open(tmp + "/game.json", "w"))
            env = {k: v for k, v in os.environ.items() if k != "FIREBASE_SERVICE_ACCOUNT"}
            subprocess.run([sys.executable, eng + "/game.py", tmp + "/game.json"], cwd=eng, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env)
            run.log("upload %d, tracker %s" % (i, by))
            for line in open(tmp + "/out/game.log"):
                if re.search(r"FAILED|blank|done|trusted|End Zone|Error", line):
                    run.log("  " + line.strip().replace(tmp, "")[:200])
                m = re.search(r"(p\d+) (\w+) FAILED", line)
                if m and os.path.exists("%s/out/%s/%s.log" % (tmp, m[1], m[2])):
                    for x in open("%s/out/%s/%s.log" % (tmp, m[1], m[2])).read().strip().splitlines()[-9:]:
                        run.log("      " + x.replace(tmp, "")[:220])
            for play in plays:
                for name in ("snap", "width", "pick", "pick2"):
                    try:
                        o = json.load(open("%s/out/%s/%s.json" % (tmp, play, name)))
                    except (OSError, ValueError):
                        continue
                    o = {k: v for k, v in o.items() if not isinstance(v, (list, dict))} if isinstance(o, dict) else o
                    run.log("  %s %s %s" % (play, name, str(o)[:200]))
