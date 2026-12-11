"""
Second camera angle: find the ball carrier with the Tight angle and put him on the Wide angle's trails.

Hudl gives 3 angles per play that start and stop together. The Tight camera stays on the ball, so after the
throw the player it follows is the catcher. Wide and Tight are filmed from the press box, so at the same moment
one picture lines up with the other through the field paint (a homography from matched features). That lets us:
  1. find the ball carrier on the Tight frame (the model's football class, else the player the camera follows),
  2. place him on the Wide frame, then on the field,
  3. hand that to the Wide trail that's already following him, or start a trail for him if none is.

Everything here is an estimate; when the angles can't be lined up, the play keeps its Wide-only tracking.
"""
import math

import cv2
import numpy as np

PROC_W = 960
_SIFT = None
_OCR = {"r": None, "tried": False}


def _reader():
    """Free text reader for jersey numbers (EasyOCR). None if it isn't installed: numbers are then skipped."""
    if not _OCR["tried"]:
        _OCR["tried"] = True
        try:
            import easyocr
            _OCR["r"] = easyocr.Reader(["en"], gpu=False, verbose=False)
        except Exception:
            _OCR["r"] = None
    return _OCR["r"]


def read_number(full, d, sc):
    """Jersey number on one player (box d in PROC_W pixels, full = the full-size Tight frame, sc = full/PROC_W).
    Returns (number string, confidence) or None. Dark numbers on white jerseys and light numbers on dark ones
    are both tried."""
    R = _reader()
    if R is None or d["h"] * sc < 110:                  # too small to read
        return None
    x0, x1 = int((d["x"] - d["w"] * 0.5) * sc), int((d["x"] + d["w"] * 0.5) * sc)
    y0, y1 = int((d["y"] - d["h"] * 0.4) * sc), int((d["y"] + d["h"] * 0.05) * sc)
    c = full[max(0, y0):max(0, y1), max(0, x0):max(0, x1)]
    if c.size == 0 or c.shape[0] < 20 or c.shape[1] < 10:
        return None
    big = cv2.resize(c, None, fx=96.0 / c.shape[0], fy=96.0 / c.shape[0], interpolation=cv2.INTER_CUBIC)
    g = cv2.cvtColor(big, cv2.COLOR_BGR2GRAY)
    best = None
    for im in (g, 255 - g):
        try:
            for _, txt, p in R.recognize(im, allowlist="0123456789", detail=1):
                txt = txt.strip()
                if 1 <= len(txt) <= 2 and not (len(txt) == 2 and txt[0] == "0") and (best is None or p > best[1]):
                    best = (txt, float(p))
        except Exception:
            return None
    return best if best and best[1] >= 0.5 else None


def _sift():
    global _SIFT
    if _SIFT is None:
        _SIFT = cv2.SIFT_create(3000)
    return _SIFT


def _frame(cap, t, width=PROC_W):
    cap.set(cv2.CAP_PROP_POS_MSEC, max(0.0, t) * 1000.0)
    ok, f = cap.read()
    if not ok:
        return None
    if f.shape[1] != width:
        f = cv2.resize(f, (width, int(round(f.shape[0] * width / f.shape[1]))), interpolation=cv2.INTER_AREA)
    return f


def tight_to_wide(tight, wide, boxes=()):
    """Homography from a Tight frame to the Wide frame at the same moment (both PROC_W wide), or None.
    Players move, the paint doesn't: features inside player boxes are left out on the Tight side."""
    gt, gw = cv2.cvtColor(tight, cv2.COLOR_BGR2GRAY), cv2.cvtColor(wide, cv2.COLOR_BGR2GRAY)
    mt = np.full(gt.shape, 255, np.uint8)
    for d in boxes:
        cv2.rectangle(mt, (int(d["x"] - d["w"] * .6), int(d["y"] - d["h"] * .6)), (int(d["x"] + d["w"] * .6), int(d["y"] + d["h"] * .6)), 0, -1)
    s = _sift()
    kt, dt = s.detectAndCompute(gt, mt)
    # Wide at double size: Tight is zoomed in about 2-4x, so the paint looks more alike
    gw2 = cv2.resize(gw, None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR)
    kw, dw = s.detectAndCompute(gw2, None)
    if dt is None or dw is None or len(kt) < 10 or len(kw) < 10:
        return None, 0
    m = cv2.BFMatcher().knnMatch(dt, dw, k=2)
    good = [a for a, b in (p for p in m if len(p) == 2) if a.distance < 0.75 * b.distance]
    if len(good) < 12:
        return None, len(good)
    src = np.float32([kt[a.queryIdx].pt for a in good])
    dst = np.float32([kw[a.trainIdx].pt for a in good]) / 2.0
    H, inl = cv2.findHomography(src, dst, cv2.RANSAC, 3.0)
    if H is None:
        return None, 0
    n = int(inl.sum())
    # sanity: the Tight picture must land inside the Wide one, smaller than it (it's zoomed in)
    h, w = gt.shape
    c = cv2.perspectiveTransform(np.float32([[[0, 0]], [[w, 0]], [[w, h]], [[0, h]]]), H).reshape(-1, 2)
    area = abs(cv2.contourArea(c))
    if n < 20 or not (0.01 * w * h < area < 0.8 * w * h):
        return None, n
    return H, n


def _torso(img, d):
    h, w = img.shape[:2]
    x0, x1 = int(max(0, d["x"] - d["w"] * 0.25)), int(min(w, d["x"] + d["w"] * 0.25))
    y0, y1 = int(max(0, d["y"] - d["h"] * 0.35)), int(min(h, d["y"] - d["h"] * 0.02))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return None
    return np.median(cv2.cvtColor(img[y0:y1, x0:x1], cv2.COLOR_BGR2LAB).reshape(-1, 3), axis=0)


def _players(preds):
    out, balls = [], []
    for p in preds or []:
        c = str(p.get("class", "")).lower()
        try:
            d = {"x": float(p["x"]), "y": float(p["y"]), "w": float(p["width"]), "h": float(p["height"]), "c": c, "p": float(p.get("confidence", 0))}
        except (KeyError, TypeError, ValueError):
            continue
        if c in ("football", "ball"):
            balls.append(d)
        elif c != "ref":
            out.append(d)
    return out, balls


def carrier(path_wide, path_tight, times, detect, Hs, offset=0.0, log=None, on_field=None, wide_dets=None, start=0, numbers=True):
    """The ball carrier on the Tight angle, placed in the Wide trails' reference picture, for each kept frame.
    Returns {i: (rx, ry, how)} (i = index into times) and the catch index.

    The model's football class can't be trusted here (orange socks and shoes come up as footballs), so the catch is
    read from the Tight camera itself: while the ball is in the air the camera swings fast to follow it; when the swing
    settles, the ball has been caught, and from then on the player the camera keeps in the middle is the carrier.
    A football box only counts when the model is very sure of it."""
    cw, ct = cv2.VideoCapture(path_wide), cv2.VideoCapture(path_tight)
    cf = cv2.VideoCapture(path_tight) if numbers and _reader() is not None else None
    rows = []
    lastH = None
    for i, t in enumerate(times):
        tf, wf = _frame(ct, t + offset), _frame(cw, t)
        if tf is None or wf is None:
            break
        pl, balls = _players(detect(tf, t))
        H, n = tight_to_wide(tf, wf, pl)
        if H is None:
            H = lastH                                   # a blurry frame: the cameras barely move in 1/6 s
            if H is None:
                continue
        else:
            lastH = H
        h, w = tf.shape[:2]
        if wide_dets is not None and i < len(wide_dets) and pl and wide_dets[i]:
            # fine-tune: while the camera swings the paint match can be a couple of yards off; the same players
            # are on both pictures, so slide the match until the Tight players sit on the Wide players' feet
            m = cv2.perspectiveTransform(np.float32([[[d["x"], d["y"] + d["h"] / 2]] for d in pl]), H).reshape(-1, 2)
            wf_ = np.float32([[d["x"], d["y"] + d["h"] / 2] for d in wide_dets[i]])
            for rad in (110, 45, 25):                   # coarse to fine
                off = []
                for p in m:
                    dd = np.linalg.norm(wf_ - p, axis=1)
                    j = int(np.argmin(dd))
                    if dd[j] < rad:
                        off.append(wf_[j] - p)
                if len(off) >= 2:
                    dx, dy = np.median(off, axis=0)
                    H = np.array([[1, 0, dx], [0, 1, dy], [0, 0, 1]]) @ H
                    m = m + [dx, dy]
        G = np.linalg.inv(Hs[i])
        to_ref = lambda x, y: (lambda v: (float(v[0] / v[2]), float(v[1] / v[2])))(G @ np.append(cv2.perspectiveTransform(np.float32([[[x, y]]]), H)[0, 0], 1.0))
        center = cv2.perspectiveTransform(np.float32([[[w / 2, h / 2]]]), H)[0, 0]
        allp = [(d["x"], d["y"] + d["h"] / 2, d["h"]) + to_ref(d["x"], d["y"] + d["h"] / 2) + (_torso(tf, d),) for d in pl]
        who, how = None, None
        sure = [b for b in balls if b["p"] >= 0.6]
        if sure:
            ball = max(sure, key=lambda b: b["p"])
            near = [d for d in pl if math.hypot(d["x"] - ball["x"], d["y"] - ball["y"]) < 0.8 * d["h"]]
            if near:
                who, how = min(near, key=lambda d: math.hypot(d["x"] - ball["x"], d["y"] - ball["y"])), "ball"
        if who is None and pl:                          # the camera keeps the ball near the middle of the picture
            c = min(pl, key=lambda d: math.hypot(d["x"] - w / 2, d["y"] - h / 2))
            if math.hypot(c["x"] - w / 2, c["y"] - h / 2) < 0.3 * w:
                who, how = c, "center"
        nums = []
        if cf is not None and i % 2 == 0:               # jersey numbers from the full-size Tight frame, every other look
            cf.set(cv2.CAP_PROP_POS_MSEC, max(0.0, t + offset) * 1000.0)
            ok_, full = cf.read()
            if ok_:
                sc = full.shape[1] / float(w)
                for d in pl:
                    r_ = read_number(full, d, sc)
                    if r_:
                        nums.append(to_ref(d["x"], d["y"] + d["h"] / 2) + r_)
        rows.append({"i": i, "t": t, "c": center, "who": to_ref(who["x"], who["y"] + who["h"] / 2) if who else None, "how": how, "all": allp, "nums": nums})
    cw.release()
    ct.release()
    if cf is not None:
        cf.release()
    NUMS.clear()
    NUMS.extend((r["i"],) + q for r in rows for q in r["nums"])
    rows = [r for r in rows if r["i"] >= start]           # before that the Tight camera is on the quarterback
    if len(rows) < 4:
        return {}, None
    # camera swing speed: how fast the Tight picture's middle moves across the Wide picture (Wide pixels a second)
    sp = [0.0] + [math.hypot(*(rows[j]["c"] - rows[j - 1]["c"])) / max(1e-3, rows[j]["t"] - rows[j - 1]["t"]) for j in range(1, len(rows))]
    sm = [float(np.median(sp[max(0, j - 1):j + 2])) for j in range(len(sp))]
    # the ball in the air is the camera's longest swing: split the play into stretches where the camera is moving
    # and take the one that covers the most ground (a quarterback's drop or the camera after the whistle is short)
    catch, peak = None, None
    segs, cur = [], None
    for j in range(len(sm)):
        if sm[j] > 60:
            cur = [j, j] if cur is None else [cur[0], j]
        elif cur is not None:
            segs.append(cur)
            cur = None
    if cur is not None:
        segs.append(cur)
    if segs:
        travel = lambda g: sum(sp[j] * (rows[j]["t"] - rows[j - 1]["t"]) for j in range(max(1, g[0]), g[1] + 1))
        g = max(segs, key=travel)
        if travel(g) > 60:
            peak = max(range(g[0], g[1] + 1), key=lambda j: sm[j])
            catch = rows[min(len(rows) - 1, g[1] + 1)]["i"]
    peak = peak if peak is not None else int(np.argmax(sm))
    if on_field is not None:                            # people on the sideline / bench never carry the ball
        for r in rows:
            r["all"] = [q for q in r["all"] if on_field(q[3], q[4])]
    # the offense: at the snap the Tight camera is on the quarterback and his line, so the jerseys in the middle of
    # its picture are the offense's. Only players in that color can be the ball carrier.
    snap_rows = rows[:3]
    mid = []
    for r in snap_rows:
        for q in r["all"]:
            if q[5] is not None:
                mid.append((q, r))
    off_col = None
    if mid:
        h_ = 540.0
        near = sorted(mid, key=lambda qr: math.hypot(qr[0][0] - 480, qr[0][1] - h_ / 2))[:6]
        off_col = np.median([qr[0][5] for qr in near], axis=0)
    if off_col is not None:
        for r in rows:
            r["all"] = [q for q in r["all"] if q[5] is None or np.linalg.norm(q[5] - off_col) < 28]
    late = [r for r in rows if r["i"] >= start + 6]          # receivers are out on their routes 1.5 s after the snap
    picks = followed(late if len(late) >= 4 else rows, None)
    if picks:
        catch = min(picks)
    if not picks:
        picks = {r["i"]: (r["who"][0], r["who"][1], r["how"]) for r in rows if r["who"] is not None}
    if log:
        log("tight angle: %d frames lined up, swing peak %.0f px/s, catch at %s" % (len(rows), sm[peak], catch))
    return picks, catch


NUMS = []      # (i, rx, ry, number, confidence) read on the Tight angle, for numbers()


def numbers(tracks, idx, unit):
    """Jersey number for each Wide trail: every number read near the trail's spot at that moment is a vote.
    A number needs 2+ reads and most of the trail's votes. Sets t["num"]."""
    votes = {}
    for i, rx, ry, txt, p in NUMS:
        k = idx[i] if idx is not None else i
        for t in tracks:
            at = next((q for q in t["p"] if q[0] == k), None)
            if at and math.hypot(at[1] - rx, at[2] - ry) < 0.7 * unit:
                votes.setdefault(id(t), {}).setdefault(txt, []).append(p)
    named = 0
    for t in tracks:
        v = votes.get(id(t))
        if not v:
            continue
        txt, ps = max(v.items(), key=lambda kv: sum(kv[1]))
        tot = sum(sum(x) for x in v.values())
        if len(ps) >= 2 and sum(ps) >= 0.6 * tot:
            t["num"] = txt
            named += 1
    return named


def followed(rows, catch, unit_px=None):
    """The player the Tight camera is following: link the players it sees from frame to frame, then pick the one
    who covers the most field while staying put in the picture (the camera operator keeps the ball carrier framed,
    not necessarily in the middle). Only frames from the catch on count."""
    R = [r for r in rows if catch is None or r["i"] >= catch]
    if len(R) < 4:
        return {}
    from scipy.optimize import linear_sum_assignment
    tracks = []
    for r in R:
        live = [t for t in tracks if r["i"] - t["pts"][-1][0] <= 3]
        P = r["all"]
        if live and P:
            C = np.full((len(live), len(P)), 1e6)
            for a_, t in enumerate(live):
                _, ix, iy, ih = t["pts"][-1][:4]
                for b_, q in enumerate(P):
                    x, y = q[0], q[1]
                    d = math.hypot(x - ix, y - iy) / max(ih, 1.0)        # in the Tight picture, in body heights
                    if d < 1.5:
                        C[a_, b_] = d
            ra, cb = linear_sum_assignment(C)
            used = set()
            for a_, b_ in zip(ra, cb):
                if C[a_, b_] < 1e5:
                    live[a_]["pts"].append((r["i"],) + P[b_])
                    used.add(b_)
        else:
            used = set()
        for b_, q in enumerate(P):
            if b_ not in used:
                tracks.append({"pts": [(r["i"],) + q]})
    best, bs = None, None
    span = R[-1]["i"] - R[0]["i"] + 1
    for t in tracks:
        p = t["pts"]
        if len(p) < max(4, 0.35 * span):
            continue
        img = sum(math.hypot(p[j][1] - p[j - 1][1], p[j][2] - p[j - 1][2]) / max(p[j][3], 1.0) for j in range(1, len(p)))
        fld = sum(math.hypot(p[j][4] - p[j - 1][4], p[j][5] - p[j - 1][5]) / max(p[j][3], 1.0) for j in range(1, len(p)))
        # the carrier covers ground on the field while the camera keeps him framed (little motion in the picture);
        # people standing on the sideline barely move on the field, so they never qualify
        if fld < 3.0:
            continue
        sc = (img + 1.0) / (fld + 1.0) / math.sqrt(len(p))
        if best is None or sc < bs:
            best, bs = t, sc
    if best is None:
        return {}
    return {q[0]: (q[4], q[5], "followed") for q in best["pts"]}


def clean(path, unit, dets=None, Hs=None):
    """Tidy the carrier path: a frame where the middle-of-the-picture pick grabbed someone else is dropped, and
    each spot is moved onto the Wide angle's own box for him when there is one (sharper than going through Tight)."""
    ks = sorted(path)
    keep = {}
    for j, k in enumerate(ks):
        nb = [path[x] for x in ks[max(0, j - 2):j] + ks[j + 1:j + 3]]
        if len(nb) >= 2:
            mx, my = float(np.median([p[0] for p in nb])), float(np.median([p[1] for p in nb]))
            if math.hypot(path[k][0] - mx, path[k][1] - my) > 1.2 * unit:
                continue
        keep[k] = path[k]
    if dets is not None and Hs is not None:
        for k, (rx, ry, how) in list(keep.items()):
            if k >= len(dets):
                continue
            G = np.linalg.inv(Hs[k])
            best = None
            for d in dets[k]:
                v = G @ np.array([d["x"], d["y"] + d["h"] / 2, 1.0])
                fx, fy = v[0] / v[2], v[1] / v[2]
                dd = math.hypot(fx - rx, fy - ry)
                if dd < 0.8 * unit and (best is None or dd < best[0]):
                    best = (dd, fx, fy)
            if best:
                keep[k] = (float(best[1]), float(best[2]), how + "+wide")
    return keep


def attach(tracks, picks, catch, unit, n, k_snap=None, dets=None, Hs=None):
    """Hand the carrier to the Wide trail that follows him, or start a trail for him.
    Only the part of the play from the catch (or from 1.5 s after the snap) counts: before that the Tight camera
    is on the quarterback. Returns the catcher's trail (marked t["catcher"] = True) or None."""
    start = catch if catch is not None else ((k_snap or 0) + 9)
    path = clean({k: v for k, v in picks.items() if k >= start}, unit, dets, Hs)
    if len(path) < 4:
        return None
    # the carrier path is noisy (center picks can grab a defender for a frame): keep points near the path's own median line
    ks = sorted(path)
    # the Wide trail that stays closest to him (going through the Tight angle is off by a yard or two)
    best, bmed = None, None
    for t in tracks:
        at = {q[0]: q for q in t["p"]}
        both = [k for k in ks if k in at]
        if len(both) < max(3, 0.4 * len(ks)):
            continue
        med = float(np.median([math.hypot(at[k][1] - path[k][0], at[k][2] - path[k][1]) for k in both])) / unit
        if med < 1.6 and (bmed is None or med < bmed):
            best, bmed = t, med
    if best is not None:
        t = best
        at = {q[0] for q in t["p"]}
        last = max(q[0] for q in t["p"])
        for k in ks:                                    # carry on past where the Wide trail lost him, from the Tight angle
            if k not in at and k > last:
                t["p"].append([k, path[k][0], path[k][1]])
                t.setdefault("fromTight", set()).add(k)
        t["p"].sort(key=lambda q: q[0])
        t["catcher"], t["side"] = True, "o"
        return t
    # nobody was following him on the Wide angle: start his trail from the Tight angle
    nid = max([t["id"] for t in tracks] + [0]) + 1
    from collections import Counter
    t = {"id": nid, "p": [[k, path[k][0], path[k][1]] for k in ks], "last": ks[-1], "vx": 0.0, "vy": 0.0,
         "cls": Counter(["player"]), "sides": Counter(["o"]), "side": "o", "catcher": True, "fromTight": set(ks)}
    tracks.append(t)
    return t
