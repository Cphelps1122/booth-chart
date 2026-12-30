"""Down and distance of every play in a film, from where the plays start and what comes between them.

One play alone seldom says its down. A whole drive does: a punt means the play before it was 3rd down, 10 yards are a first down,
a loss of exactly 5 is more often a flag with the down played again than a real loss, and nobody goes for it four times in a row. So
every down and every marker a play could have is followed through the whole drive, forward and back, and each is weighed by how often
that happens (counted in 11 charted games).

downs(plays) -> {n: (down, togo of the marker, how sure)}     plays as chains.py has them
"""
from math import erf, exp, sqrt

ERR = .5            # yards: how well the gain and the marker are known together
FLAG = {-5: .018, -10: .012, -15: .002, 5: .008, 10: .002, 0: .008}      # the down is played again
FREE = .008         # a first down by a flag, whatever the gain
LOST = .003         # another drive though nothing else was seen in between
GO = {1: .55, 2: .5, 3: .3}         # goes for it on 4th down, by the yards to the marker (less from further away)
FIRST = {1: .48, 2: .31, 3: .18, 4: .03}        # nothing known before it


def bell(x, s):
    return exp(-.5 * (x / s) ** 2) / (s * 2.507)


def gained(g):
    """How often a play gains that much, per yard."""
    if g < -16 or g > 99:
        return 1e-5
    return .1 * bell(g, .45) + (.075 * exp(-abs(g - 3) / 6.5) if g >= -1 else .03 * exp((g + 1) / 4)) + .0012


def over(x):
    """How sure a spot x yards past the marker is a first down."""
    return .5 * (1 + erf(x / ERR / sqrt(2)))


def goes(need, togo):
    return GO.get(max(1, round(need)), .2 if need < 7 else .1) * (1 if togo < 60 else .6)


def step(H, togo, to, alone, ran=None):
    """From one play to the very next one of the same team: [(from, down, marker, weight)]. ran: where the tracker saw the runner stopped."""
    out, g = [], togo - to
    f = gained(g)
    flag = sum(w * bell(g - y, .45) for y, w in FLAG.items())
    if ran is not None:                 # the ball lies where he was stopped, or it was moved by a flag
        f *= .9 * bell(g - ran, 1.2) + .1 / 30
        flag /= 25
    for i, (d, m) in enumerate(H):
        made = 0. if m <= 0 else over(m - to)
        new = max(to - 10, 0)
        end = .1 if alone else LOST                 # alone: only this team's plays are in the film, so drives follow each other unseen
        out.append((i, 1, new, (1 - end) * f * made))
        if d < 4:
            w = (1 - end) * f * (1 - made)
            if d == 3:
                w *= goes(to - m, to)
            out.append((i, d + 1, m, w))
        out.append((i, d, m, flag * (1 - made)))
        out.append((i, 1, new, (FREE * .02 if ran is None else FREE * .001) + (end + (.7 if alone and d >= 3 else 0) * (1 - made)) / 90))
    return out


def unseen(H, togo):
    """A play of theirs that was not seen, from every state: where it may have ended. The markers fall on whole yards there."""
    out = {}
    for i, (d, m) in enumerate(H):
        for g in range(-12, 45):
            to = togo - g
            if to < 1 or to > 99:
                continue
            f = gained(g)
            if m > 0 and to <= m:
                k = (i, 1, max(to - 10, 0), to)
            elif d < 4:
                k = (i, d + 1, m, to)
                f *= goes(to - m, to) if d == 3 else 1
            else:
                continue
            out[k] = out.get(k, 0) + f
    return out


def fresh(togo, first):
    """Nothing known of what came before."""
    H = {}
    for d, w in FIRST.items():
        w = first if d == 1 else w * (1 - first) / (1 - FIRST[1])
        if d == 1:
            H[(1, max(togo - 10, 0))] = w
        else:
            for x in range(1, 21):
                if togo - x > -1:
                    k = (d, max(togo - x, 0))
                    H[k] = H.get(k, 0) + w * (.07 if x < 11 else .03)
    return H


def downs(plays, whole=False):
    P = sorted(plays, key=lambda p: p["n"])
    real = [p for p in P if p.get("togo") is not None and not p.get("kick")]
    alone = len(real) >= 8 and len({p["team"] for p in real}) == 1 and not any(p.get("kick") for p in P)
    known = {p["n"]: p for p in P if p.get("kick") or p.get("togo") is not None}
    still = {p["n"] for p in P if p.get("still")}
    runs, cur = [], []
    order = sorted(known)
    for n in order:                     # drives: plays of one team with no kick in between and no more than one clip missing
        p = known[n]
        if p.get("kick"):
            if cur:
                runs.append(cur)
            cur = []
        elif cur and (known[cur[-1]]["team"] != p["team"] or n - cur[-1] > 2):
            runs.append(cur)
            cur = [n]
        else:
            cur = cur + [n]
    if cur:
        runs.append(cur)
    out = {}
    for r in runs:
        a, z = known[r[0]], known[r[-1]]
        i = order.index(r[0])
        before = known[order[i - 1]] if i else None
        near = before is not None and before["n"] == a["n"] - 1 and (before.get("kick") or before["team"] != a["team"])
        # the first play: right after a kick or the other team it is 1st and 10
        if near:
            S = {}
            for x, w in ((10, .97), (15, .02), (5, .01)):
                k = (1, max(a["togo"] - x, 0))
                S[k] = S.get(k, 0) + w
        else:
            gap = 9 if before is None else a["n"] - before["n"]
            if gap == 2 and before.get("kick") not in (None, False, True, "punt") and before.get("spot") is not None:
                one = .93               # a field goal or an extra point, and the kickoff after it wasn't seen
            elif gap == 2 and not before.get("kick") and before["team"] != a["team"]:
                one = .75               # the other team had it, then most likely their punt
            else:
                one = .62 if whole and before is not None and gap > 2 else FIRST[1]
            S = fresh(a["togo"], one)
        layers, links = [(list(S), list(S.values()))], []
        for u, v in zip(r, r[1:]):
            H, W = layers[-1]
            p, q = known[u], known[v]
            if v - u == 1:
                E = step(H, p["togo"], q["togo"], alone, p.get("ran"))
            else:                       # one clip in between that was left blank
                E = []
                U = unseen(H, p["togo"])
                by = {}
                for (i0, d, m, to), w in U.items():
                    by.setdefault(to, []).append((i0, d, m, w))
                for to, L in by.items():
                    for k, d, m, w in step([(d, m) for _, d, m, _ in L], to, q["togo"], alone):
                        E.append((L[k][0], d, m, L[k][3] * w))
                no = 1. if u + 1 in still else .06          # nobody moved in it: a time-out or a flag before the snap, so the down stays
                g = p["togo"] - q["togo"]
                for i0 in range(len(H)):
                    E.append((i0, H[i0][0], H[i0][1], no * (.6 * bell(g, .4) + .3 * bell(g + 5, .45) + .1 * bell(g - 5, .45))))
                    E.append((i0, 1, max(q["togo"] - 10, 0), .0004))
            N, L = {}, {}
            for i0, d, m, w in E:
                if w <= 0:
                    continue
                k = (d, round(m, 1))
                L[(i0, k)] = L.get((i0, k), 0) + w
                N[k] = N.get(k, 0) + W[i0] * w
            top = sum(N.values()) or 1
            keep = [k for k in N if N[k] / top > 1e-6]
            pos = {k: j for j, k in enumerate(keep)}
            links.append([(i0, pos[k], w) for (i0, k), w in L.items() if k in pos])
            layers.append((keep, [N[k] / top for k in keep]))
        # what came after the last play
        H, _ = layers[-1]
        i = order.index(r[-1])
        q = known[order[i + 1]] if i + 1 < len(order) else None
        B = [1.] * len(H)
        if q is not None and q["n"] == z["n"] + 1:
            for j, (d, m) in enumerate(H):
                to = q.get("spot") if q.get("kick") else None
                made = 0. if m <= 0 or to is None else over(m - to)
                if q.get("kick") == "punt" or q.get("kick") is True:
                    B[j] = (1. if d == 3 else .01) * (1 - made) + .004
                elif q.get("kick") and to is not None and not 2.3 <= to <= 3.7:         # a field goal
                    B[j] = (1. if d == 3 else .06) * (1 - made) + .01
                elif not q.get("kick"):                                                 # the other team has it
                    B[j] = .5 if d == 4 else .06
        for t in range(len(r) - 1, -1, -1):
            H, F = layers[t]
            G = [f * b for f, b in zip(F, B)]
            s = sum(G) or 1
            by = {}
            for (d, m), g in zip(H, G):
                by.setdefault(d, []).append((g / s, m))
            best = (0, None, None)
            for d, L in by.items():             # the marker with the most weight within a yard of it
                for _, m in L:
                    w = sum(g for g, x in L if abs(x - m) <= 1)
                    if w > best[0] + 1e-9:
                        best = (w, d, m)
            w, d, m = best
            if d:
                near_m = [(g, x) for g, x in by[d] if abs(x - m) <= 1]
                m = max(near_m)[1]
                out[r[t]] = (d, m, w)
            if t:
                C = [0.] * len(layers[t - 1][0])
                for i0, j, wt in links[t - 1]:
                    C[i0] += wt * B[j]
                s = max(C) or 1
                B = [c / s for c in C]
    return out
