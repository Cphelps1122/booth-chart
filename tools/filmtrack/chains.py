"""Gain, down and distance for a whole game, from nothing but where each play starts.

chains([{n, togo, team, kick}, ...]) -> {n: {"gain", "down", "dist", "goal", "guess", "success", "points"}}
  n     clip number        togo  yards to the goal the offense is going to (None: the play was left blank)
  team  which side has the ball (light or dark shirts)        kick  the play is a punt
Gain is how far the next play's line of scrimmage moved, so a penalty in between counts in it. It needs the very next
clip, with the same team on offense. Down and distance start at a play that must be a first down: the first one after
a kick or after the other team had the ball, or one that starts 10 yards or more past the last one. From there they are
counted, and stop being filled in once a clip is missing or the spot is too close to the marker to say. In a whole
game a play after two or more unseen clips is taken as 1st and 10, and guess says so until a first down is really seen.
success: 40% of the yards on 1st down, 60% on 2nd, all of them on 3rd and 4th, the way coaches count it. points: how much
the play changed what the drive is worth (points.py). Points need the down, the gain and what came next. Without a down
only 10 yards or more (yes) and no gain at all (no) are called. A 3rd down right before a punt was no success.
"""
from points import worth

NEED = {1: 0.4, 2: 0.6, 3: 1.0, 4: 1.0}         # share of the yards that makes a play a success
WHOLE = 20          # clips. In a smaller upload a missing clip says nothing about who had the ball
NEAR = 0.6          # yards. Starts of plays are good to about this much


def chains(plays):
    out, last, count, seen, guess = {}, None, None, -9, False       # count = (down, togo where the next first down is)
    for p in sorted(plays, key=lambda p: p["n"]):
        r = out[p["n"]] = dict(gain=None, down=None, dist=None, goal=False, guess=False, success=None, points=None)
        if p.get("kick") and last is not None and last["n"] == p["n"] - 1 and out[last["n"]]["down"] == 3:
            out[last["n"]]["success"] = False       # 3rd down, and they punted right after it
        if p.get("togo") is None or p.get("kick"):
            last, count = p, None
            continue
        togo, before = p["togo"], count
        near = last is not None and last["n"] == p["n"] - 1
        if near and (last.get("kick") or (last.get("togo") is not None and last["team"] != p["team"])):
            count = (1, max(togo - 10, 0))
        elif near and last.get("togo") is not None:
            gain = last["togo"] - togo
            if -25 <= gain <= 99:
                out[last["n"]]["gain"] = gain
            if gain < -25:
                count = None                # scored, or gave the ball back, on film we don't have
            elif count and count[1] > 0 and abs(togo - count[1]) < NEAR:
                count = None                # too close to the marker to call
            elif gain >= 10 or (count and count[1] > 0 and togo < count[1]):
                count = (1, max(togo - 10, 0))
            elif count:
                count = (count[0] + 1, count[1]) if count[0] < 4 and not PENALTY(gain) else None
        else:                               # nothing seen of the clip before. After two or more unseen clips it is most often a new series
            guess = len(plays) >= WHOLE and p["n"] - seen > 2
            count = (1, max(togo - 10, 0)) if guess else None
        if near and count and count[0] == 1 and count is not before:
            guess = False                   # a first down that was really seen
        if count:
            r.update(down=count[0], dist=togo - count[1], goal=count[1] == 0, guess=guess)
            r["togo"] = togo
            b = out.get(p["n"] - 1) or {}
            if b.get("down") and b["gain"] is not None:         # the play before, now that it is known what came of it
                b["points"], _ = worth((b["down"], b["togo"], b["dist"]), (count[0], togo, r["dist"]))
                b["success"] = count[0] == 1 or (b["down"] < 3 and round(b["gain"]) >= NEED[b["down"]] * round(b["dist"]) - 1e-6)
        last, seen = p, p["n"]
    for r in out.values():                      # down not known: 10 yards or more is a success on any normal down, no gain on none
        if r["success"] is None and r["down"] is None and r["gain"] is not None and not PENALTY(r["gain"]):
            r["success"] = True if round(r["gain"]) >= 10 else False if round(r["gain"]) <= 0 else None
    return out


def PENALTY(gain):
    """A loss of 5, 10 or 15 on the dot may be a flag with the down played again."""
    return any(abs(gain + y) < NEAR for y in (5, 10, 15))
