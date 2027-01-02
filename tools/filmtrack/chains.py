"""Gain, down and distance for a whole game, from nothing but where each play starts.

chains([{n, togo, team, kick}, ...]) -> {n: {"gain", "down", "dist", "goal", "guess", "success", "points", "pass", "td"}}
  n     clip number        togo  yards to the goal the offense is going to (None: the play was left blank)
  team  which side has the ball (light or dark shirts)        kick  the clip is a kick: "punt", or "kick" for any other        spot  where that kick started, as togo (side counts for it too)
  ran   yards the runner made until he was stopped, when the tracker could tell (None: it couldn't, or the play is a pass)
  type  "Run" or "Pass" (None: not sure)        side  where the ball lies between the sidelines, in yards
  to    the pass was thrown to somebody (False: nobody was seen to be the target)        scr  a pass play the quarterback ran himself
Gain is how far the next play's line of scrimmage moved, so a penalty in between counts in it. It needs the very next
clip, with the same team on offense. Without that a run counts how far the tracker saw the runner get (ran), and says so. Down and distance
come from the whole drive, read forward and back (downs.py), and guess says they are only likely.
success: 40% of the yards on 1st down, 60% on 2nd, all of them on 3rd and 4th, the way coaches count it. points: how much
the play changed what the drive is worth (points.py). Points need the down, the gain and what came next. Without a down
only 10 yards or more (yes) and no gain at all (no) are called. A 3rd down right before a punt was no success.
A punt and a field goal start where the play before them ended, so they say its gain like any next play does.
td: the runner got to the goal line, and the next clip isn't a normal play of the same team. The try after it starts at the 3, so that
start says nothing about the gain, and the try has no down. An extra point right after a play says it too, but for a 3rd down that
started inside the 10: that can also be a short field goal.
pass: "Incomplete", "Complete", "Sack" or "Scramble". After an incomplete pass the ball goes back to the very same place, also from side to
side. In 11 charted games 52 of the 61 passes with no gain and the same team on offense were incomplete, 5 were caught for nothing.
"""
from downs import downs
from points import value, worth

NEED = {1: 0.4, 2: 0.6, 3: 1.0, 4: 1.0}         # share of the yards that makes a play a success
WHOLE = 20          # clips. In a smaller upload a missing clip says nothing about who had the ball
NEAR = 0.6          # yards. Starts of plays are good to about this much
SAME, SIDE = 0.8, 1.2       # yards along and across the field: the ball lies where it lay before
SURE, MAYBE = .9, .7        # a down is given as sure, or with a ~ in front, or not at all
TD = 6.97           # points, with the try after it
TRY = (2.3, 3.7)    # yards to the goal: where the two points or the kick after a touchdown start


def chains(plays):
    P, out, last = stay(sorted(plays, key=lambda p: p["n"])), {}, None
    there = lambda p: p.get("ran") is not None and p.get("togo") is not None and p["ran"] >= p["togo"] - 1      # the runner got to the goal line
    tries = {q["n"] for p, q in zip(P, P[1:]) if q["n"] == p["n"] + 1 and not p.get("kick") and not q.get("kick") and there(p)
             and q.get("togo") is not None and q["team"] == p["team"] and TRY[0] <= q["togo"] <= TRY[1]}        # the try after his touchdown
    D = downs([dict(p, kick="kick", togo=None, spot=p["togo"]) if p["n"] in tries else p for p in P], len(P) >= WHOLE)
    for p in P:
        r = out[p["n"]] = dict(gain=None, down=None, dist=None, goal=False, guess=False, success=None, points=None, ran=False, td=False, type=p.get("type"))
        r["pass"] = "Scramble" if p.get("scr") else None
        near = last is not None and last["n"] == p["n"] - 1
        b = out[last["n"]] if near else {}
        if near and p.get("kick") in (True, "punt") and b["down"] == 3:
            b["success"] = False                    # 3rd down, and they punted right after it
        if p.get("togo") is None or p.get("kick"):
            if p.get("spot") is not None and near and last.get("togo") is not None and not last.get("kick"):
                gain = last["togo"] - p["spot"]
                if p["kick"] != "punt" and TRY[0] <= p["spot"] <= TRY[1]:
                    if b["down"] != 3 or last["togo"] >= 10 or there(last):
                        score(b, last["togo"])
                elif -25 <= gain <= 60:
                    b["pass"] = caught(last, p, gain)
                    b.update(gain=0. if b["pass"] == "Incomplete" else gain, success=False if b["down"] == 3 else b["success"])
            last = p
            continue
        togo = p["togo"]
        d, marker, how = D.get(p["n"], (None, None, 0))
        if p["n"] in tries:
            r["try"] = True
        elif d and how >= MAYBE:
            r.update(down=d, dist=togo - marker, goal=marker < .05, guess=how < SURE, togo=togo)
        if near and not last.get("kick") and last.get("togo") is not None and last["team"] == p["team"]:
            gain = last["togo"] - togo
            if -25 <= gain <= 99 and not (p["n"] in tries):
                b["gain"], b["pass"] = gain, caught(last, p, gain)
                if b["down"]:                       # the play before, now that it is known what came of it
                    if r["down"]:
                        b["points"], _ = worth((b["down"], b["togo"], b["dist"]), (d, togo, r["dist"]))
                        b["success"] = d == 1 or (b["down"] < 3 and round(gain) >= NEED[b["down"]] * round(b["dist"]) - 1e-6)
                    elif b["down"] < 3 or abs(gain - b["dist"]) > NEAR:
                        b["success"] = round(gain) >= NEED[b["down"]] * round(b["dist"]) - 1e-6
        last = p
    team = {p["n"]: p["team"] for p in plays if p.get("togo") is not None and not out[p["n"]].get("try")}
    for p in plays:                             # the next play's start doesn't say it: then how far the runner got before he was stopped, when the tracker measured that
        r = out[p["n"]]
        if r["td"]:
            continue
        if there(p) and r["gain"] is None and team.get(p["n"] + 1, "nobody") != p["team"]:
            score(r, p["togo"])
            r["ran"] = True
        elif r["gain"] is None and p.get("ran") is not None and p.get("togo") is not None:
            r.update(gain=min(p["ran"], p["togo"]), ran=True)
            if r["down"] and r["success"] is None:
                r["success"] = bool(round(r["gain"]) >= NEED[r["down"]] * round(r["dist"]) - 1e-6 or r["gain"] >= p["togo"])
    for r in out.values():                      # down not known: 10 yards or more is a success on any normal down, no gain on none
        if r["success"] is None and r["down"] is None and r["gain"] is not None and not PENALTY(r["gain"]):
            r["success"] = True if round(r["gain"]) >= 10 else False if round(r["gain"]) <= 0 else None
    return out


def stay(P):
    """An incomplete pass brings the ball back to the very same place, so both plays are put where they start on average. Otherwise 2nd and 10 can turn into 3rd and 11."""
    P, runs = [dict(p) for p in P], []
    for p, q in zip(P, P[1:]):
        if q["n"] == p["n"] + 1 and not p.get("kick") and not q.get("kick") and None not in (p.get("togo"), q.get("togo")) and p["team"] == q["team"] and caught(p, q, p["togo"] - q["togo"]) == "Incomplete":
            if runs and runs[-1][-1] is p:
                runs[-1].append(q)
            else:
                runs.append([p, q])
    for r in runs:
        at = sum(p["togo"] for p in r) / len(r)
        for p in r:
            p["togo"] = at
    return P


def score(r, togo):
    """He is in the end zone: the yards that were left are the gain."""
    r.update(td=True, gain=togo, success=True)
    if r["type"] == "Pass":
        r["pass"] = r["pass"] if r["pass"] == "Scramble" else "Complete"
    if r["down"]:
        r["points"] = TD - value(r["down"], togo, r["dist"])


def caught(p, after, gain):
    """What came of a pass, from where the next play starts. The quarterback who ran it himself was seen doing it."""
    if p.get("scr"):
        return "Scramble"
    if p.get("type") != "Pass" or p.get("side") is None or after.get("side") is None:
        return None
    if abs(gain) < SAME and abs(after["side"] - p["side"]) < SIDE:
        return "Incomplete"
    if gain <= -SAME and not p.get("to"):
        return "Sack" if gain <= -2.5 else None
    return "Complete" if gain > -5 else None


def PENALTY(gain):
    """A loss of 5, 10 or 15 on the dot may be a flag with the down played again."""
    return any(abs(gain + y) < NEAR for y in (5, 10, 15))
