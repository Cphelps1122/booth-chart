"""
Field ruler: turns pixels into yards from the white paint on the field.

Finds the yard lines (every 5 yards) and the two rows of hash marks in one
frame, then fits a mapping from that frame's pixels to field yards:
  X = yards along the field (yard lines are X = 0, 5, 10, ... from the
      first line found; only distances matter, not which yard line it is)
  Y = yards across the field (far hash row = 0, near hash row = HASH_YARDS)
Texas (UIL) plays NCAA rules, so hash rows are 40 ft (13.33 yd) apart by
default. Set HASH_YARDS=17.78 for fields marked with NFHS hashes.
"""
import math
import os

import cv2
import numpy as np

HASH_YARDS = float(os.environ.get("HASH_YARDS", str(40 / 3)))


def white_mask(img):
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    grass = ((h >= 30) & (h <= 95) & (s >= 50) & (v >= 40)).astype(np.uint8) * 255
    field = cv2.morphologyEx(grass, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    field = cv2.dilate(field, np.ones((9, 9), np.uint8))
    white = ((v >= 165) & (s <= 70)).astype(np.uint8) * 255
    return cv2.bitwise_and(white, field), field


def _line_x_at(l, y):
    (x1, y1, x2, y2) = l
    if y2 == y1:
        return None
    return x1 + (x2 - x1) * (y - y1) / (y2 - y1)


def yard_lines(wm, players=()):
    """Long, steep white lines, merged into one entry per painted yard line: [(vx, vy, x0, y0), ...]."""
    H, W = wm.shape
    m = wm.copy()
    for d in players:   # jerseys and pants are white too
        cv2.rectangle(m, (int(d["x"] - d["w"] * .6), int(d["y"] - d["h"] * .6)), (int(d["x"] + d["w"] * .6), int(d["y"] + d["h"] * .6)), 0, -1)
    segs = cv2.HoughLinesP(m, 1, np.pi / 360, threshold=40, minLineLength=int(H * 0.12), maxLineGap=int(H * 0.04))
    if segs is None:
        return []
    ym = H * 0.6
    cand = []
    for x1, y1, x2, y2 in segs.reshape(-1, 4):
        ang = math.degrees(math.atan2(abs(y2 - y1), abs(x2 - x1) + 1e-6))
        if ang < 24:          # sidelines, hash rows and numbers are flat: yard lines are steeper, even on diagonal film
            continue
        xm = _line_x_at((x1, y1, x2, y2), ym)
        if xm is None:
            continue
        cand.append((xm, (x1, y1, x2, y2), math.hypot(x2 - x1, y2 - y1)))
    cand.sort()
    groups = []
    for xm, l, ln in cand:
        if groups and abs(xm - groups[-1]["xm"]) < max(8, W * 0.012):
            g = groups[-1]
            g["pts"] += [(l[0], l[1]), (l[2], l[3])]
            g["len"] += ln
            g["xm"] = (g["xm"] + xm) / 2
        else:
            groups.append({"xm": xm, "pts": [(l[0], l[1]), (l[2], l[3])], "len": ln})
    out = []
    for g in groups:
        ys = [p[1] for p in g["pts"]]
        if g["len"] < H * 0.25 or max(ys) - min(ys) < H * 0.2:
            continue
        vx, vy, x0, y0 = cv2.fitLine(np.float32(g["pts"]), cv2.DIST_L2, 0, 0.01, 0.01).flatten()
        out.append((float(vx), float(vy), float(x0), float(y0)))
    return out


def _dist_to_line(p, L):
    vx, vy, x0, y0 = L
    return abs((p[0] - x0) * vy - (p[1] - y0) * vx)


def hash_rows(wm, lines, players=(), top=2):
    """The two rows of short hash ticks between the yard lines, as lines: [(vx, vy, x0, y0), ...] far first."""
    H, W = wm.shape
    m = wm.copy()
    for L in lines:            # take the yard lines and players out, keep the small marks
        vx, vy, x0, y0 = L
        cv2.line(m, (int(x0 - vx * 3000), int(y0 - vy * 3000)), (int(x0 + vx * 3000), int(y0 + vy * 3000)), 0, 7)
    for d in players:
        cv2.rectangle(m, (int(d["x"] - d["w"] * .6), int(d["y"] - d["h"] * .6)), (int(d["x"] + d["w"] * .6), int(d["y"] + d["h"] * .6)), 0, -1)
    n, lab, st, cen = cv2.connectedComponentsWithStats(m, 8)
    pts = []
    for i in range(1, n):
        a, w, h = st[i, cv2.CC_STAT_AREA], st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]
        if 2 <= a <= max(60, W * W / 6000) and w <= W * 0.03 and h <= H * 0.03:
            pts.append(cen[i])
    pts = np.float32(pts)
    rows = []
    rng = np.random.default_rng(7)
    left = pts.copy()
    for _ in range(4):
        if len(left) < 8:
            break
        best, bi = None, None
        for _ in range(600):
            a, b = left[rng.choice(len(left), 2, replace=False)]
            d = b - a
            if np.hypot(*d) < W * 0.05 or abs(d[1]) > abs(d[0]) * 0.45:   # hash rows run across the screen
                continue
            u = d / np.hypot(*d)
            dist = np.abs((left[:, 0] - a[0]) * u[1] - (left[:, 1] - a[1]) * u[0])
            inl = dist < max(2.5, H * 0.005)
            if best is None or inl.sum() > best:
                best, bi = inl.sum(), inl
        if best is None or best < 8:
            break
        P = left[bi]
        vx, vy, x0, y0 = cv2.fitLine(P, cv2.DIST_L2, 0, 0.01, 0.01).flatten()
        span = P[:, 0].max() - P[:, 0].min()
        rows.append({"L": (float(vx), float(vy), float(x0), float(y0)), "n": int(best), "span": float(span), "pts": P})
        left = left[~bi]
    # real hash rows: crossed by most of the yard lines, with ticks between them
    good = []
    for r in rows:
        crossed = sum(1 for L in lines if _cross(L, r["L"]) is not None and 0 <= _cross(L, r["L"])[0] <= W)
        if r["span"] > W * 0.25 and crossed >= 2:
            good.append(r)
    good.sort(key=lambda r: -r["n"])
    good = good[:top]
    good.sort(key=lambda r: r["L"][3] + (W / 2 - r["L"][2]) * r["L"][1] / (r["L"][0] or 1e-6))
    return good


def _cross(A, B):
    ax, ay, ax0, ay0 = A
    bx, by, bx0, by0 = B
    den = ax * by - ay * bx
    if abs(den) < 1e-9:
        return None
    t = ((bx0 - ax0) * by - (by0 - ay0) * bx) / den
    return (ax0 + ax * t, ay0 + ay * t)


def real_lines(lines, rows, wm):
    """Keep lines that follow white paint from one hash row to the other; one per painted line."""
    H, W = wm.shape
    fat = cv2.dilate(wm, np.ones((5, 5), np.uint8))
    keep = []
    for L in lines:
        p0, p1 = _cross(L, rows[0]["L"]), _cross(L, rows[1]["L"])
        if p0 is None or p1 is None:
            continue
        if not (-5 <= p0[0] <= W + 5 and -5 <= p1[0] <= W + 5 and 0 <= p0[1] <= H and 0 <= p1[1] <= H):
            continue
        n, on = 0, 0
        for s in np.linspace(0, 1, 50):
            x, y = int(p0[0] + (p1[0] - p0[0]) * s), int(p0[1] + (p1[1] - p0[1]) * s)
            if 0 <= x < W and 0 <= y < H:
                n += 1
                on += fat[y, x] > 0
        if n >= 20 and on / n >= 0.55:
            keep.append(((float(p1[0] - p0[0]), float(p1[1] - p0[1]), float(p0[0]), float(p0[1])), on / n, p0[0]))
    keep.sort(key=lambda k: k[2])
    out = []
    for k in keep:                         # the same painted line found twice: keep the better one
        if out and abs(k[2] - out[-1][2]) < max(6, W * 0.01):
            if k[1] > out[-1][1]:
                out[-1] = k
            continue
        out.append(k)
    while len(out) >= 3:                   # a gap far smaller than the rest means one line isn't real
        gaps = np.diff([k[2] for k in out])
        unit = float(np.median(gaps))
        i = int(np.argmin(gaps))
        if gaps[i] >= unit * 0.6:
            break
        out.pop(i if out[i][1] < out[i + 1][1] else i + 1)
    return [(k[0], k[1]) for k in out]


def fit(img, players=()):
    """Mapping from this frame's pixels to field yards, or None with a reason.
    Players standing on the near hash row (the line of scrimmage is usually right there) hide its marks, and then
    another row of marks (the sideline / team-area marks) can look stronger. So every pair of mark rows found is
    tried, innermost pair first: the hash rows are the two rows closest together that give a clean fit."""
    wm, _ = white_mask(img)
    lines = yard_lines(wm, players)
    if len(lines) < 2:
        return None, "fewer than 2 yard lines found"
    rows = hash_rows(wm, lines, players, top=4)
    if len(rows) < 2:
        return None, "hash marks not found"
    H, W = wm.shape
    ymid = lambda r: r["L"][3] + (W / 2 - r["L"][2]) * r["L"][1] / (r["L"][0] or 1e-6)
    pairs = sorted(((a, b) for i, a in enumerate(rows) for b in rows[i + 1:]), key=lambda p: abs(ymid(p[0]) - ymid(p[1])))
    why = "field fit failed"
    for a, b in pairs:
        if abs(ymid(a) - ymid(b)) < H * 0.08:          # two pieces of the same row
            continue
        res, why = _fit_rows(wm, lines, sorted([a, b], key=ymid))
        if res and (res["tick"] is None or 0.85 <= res["tick"] <= 1.15):
            if players:                                 # the players have to land on the field (sideline to sideline)
                feet = np.float32([[d["x"], d["y"] + d["h"] / 2] for d in players]).reshape(-1, 1, 2)
                fy = cv2.perspectiveTransform(feet, res["F"]).reshape(-1, 2)[:, 1]
                if np.mean((fy > -HASH_YARDS * 1.75) & (fy < HASH_YARDS * 2.75)) < 0.8:
                    why = "players don't fit on the field"
                    continue
            return res, None
    return None, why


def _fit_rows(wm, lines, rows):
    H, W = wm.shape
    lines = real_lines(lines, rows, wm)
    if len(lines) < 2:
        return None, "fewer than 2 yard lines cross the hash marks"
    # order yard lines left to right along the far hash row, number them by the gaps between them
    xs = []
    for L, _ in lines:
        p = _cross(L, rows[0]["L"])
        if p is not None:
            xs.append((p[0], L))
    xs.sort(key=lambda z: z[0])
    gaps = np.diff([x for x, _ in xs])
    if len(gaps) and gaps.min() < 5:
        return None, "yard lines too close together"
    unit = float(np.median(gaps)) if len(gaps) else None
    idx, k = [0], 0
    for g in gaps:
        k += max(1, int(round(g / unit)))
        idx.append(k)
    src, dst = [], []
    for (x, L), i in zip(xs, idx):
        for r, yy in ((rows[0], 0.0), (rows[1], HASH_YARDS)):
            p = _cross(L, r["L"])
            if p is not None and -W * 0.5 <= p[0] <= W * 1.5 and -H * 0.5 <= p[1] <= H * 1.5:
                src.append(p)
                dst.append((5.0 * i, yy))
    if len(src) < 4:
        return None, "not enough line crossings"
    F, inl = cv2.findHomography(np.float32(src), np.float32(dst), cv2.RANSAC, 0.75)
    if F is None or int(inl.sum()) < 4:
        return None, "field fit failed"
    err = np.abs(cv2.perspectiveTransform(np.float32(src).reshape(-1, 1, 2), F).reshape(-1, 2) - np.float32(dst))
    rms = float(np.sqrt((err[inl.ravel() == 1] ** 2).mean()))
    if rms > 0.8:
        return None, "field fit too loose"
    # check the ticks: hash marks are 1 yard apart along the row
    tick = []
    for r in rows:
        f = cv2.perspectiveTransform(r["pts"].reshape(-1, 1, 2), F).reshape(-1, 2)[:, 0]
        f.sort()
        d = np.diff(f)
        d = d[(d > 0.7) & (d < 1.3)]
        if len(d):
            tick.append(float(np.median(d)))
    return {"F": F, "lines": len(lines), "rows": [r["n"] for r in rows], "rms": round(rms, 2),
            "tick": round(float(np.median(tick)), 2) if tick else None, "xs": [float(x) for x, _ in xs], "idx": idx}, None


def _paint(gray, G, idx):
    """How much brighter the picture is along the predicted yard lines than just beside them."""
    h, w = gray.shape
    tot, n = 0.0, 0
    for i in idx:
        ends = cv2.perspectiveTransform(np.float32([[[5.0 * i, 0.0]], [[5.0 * i, HASH_YARDS]]]), G).reshape(-1, 2)
        d = ends[1] - ends[0]
        L = float(np.hypot(*d))
        if L < 20:
            continue
        nrm = np.array([-d[1], d[0]]) / L
        t = np.linspace(0.12, 0.88, 24)[:, None]
        on = ends[0] + t * d

        def val(p):
            x, y = np.clip(p[:, 0], 0, w - 1).astype(int), np.clip(p[:, 1], 0, h - 1).astype(int)
            return gray[y, x].astype(float)
        tot += float(np.median(val(on) - (val(on + 5 * nrm) + val(on - 5 * nrm)) / 2))
        n += 1
    return tot / n if n else 0.0


def fit_hash(points, width, height, gray=None):
    """Field ruler from yard-line/hash-row crossings alone, for film where the paint is too faint to read.

    points: image (x, y) of the crossings. Returns image -> field (same axes as fit(): yard lines every
    5 along X counted from the leftmost one seen, far hash row Y=0, near row Y=HASH_YARDS), or None.
    Which crossing on one row pairs with which on the other is settled by asking that the result
    be something a real camera could see: yard lines square to the hash rows, yards the same both ways.
    """
    pts = np.float32(points)
    if len(pts) < 8:
        return None
    c = pts.mean(axis=0)
    u = np.linalg.svd(pts - c)[2][0]                     # along the rows
    if u[0] < 0:
        u = -u
    nrm = np.float32([-u[1], u[0]])
    off = (pts - c) @ nrm
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.1)
    _, lab, cen = cv2.kmeans(np.float32(off).reshape(-1, 1), 2, None, crit, 5, cv2.KMEANS_PP_CENTERS)
    lab = lab.flatten()
    rows = [pts[lab == j] for j in (0, 1)]
    if min(len(r) for r in rows) < 3 or abs(float(cen[0][0] - cen[1][0])) < 3 * max(np.std(off[lab == 0]), np.std(off[lab == 1]), 1.0):
        return None
    rows.sort(key=lambda r: r[:, 1].mean())              # far row first (higher in the picture)

    def index(r):
        r = r[np.argsort(r @ u)]
        gaps = np.hypot(*np.diff(r, axis=0).T)
        idx = [0]
        for j, g in enumerate(gaps):
            near = [gaps[k] for k in (j - 1, j + 1) if 0 <= k < len(gaps)]
            step = int(round(g / np.mean(near))) if near and g / np.mean(near) > 1.6 else 1     # a missed crossing leaves a double gap
            idx.append(idx[-1] + max(1, min(3, step)))
        return r, np.array(idx)
    (ra, ia), (rb, ib) = index(rows[0]), index(rows[1])
    img = np.vstack([ra, rb])
    cands = []
    for m in range(-int(ib[-1]) - 1, int(ia[-1]) + 2):
        fld = np.float32(np.vstack([np.stack([5.0 * ia, np.zeros(len(ia))], 1), np.stack([5.0 * (ib + m), np.full(len(ib), HASH_YARDS)], 1)]))
        M, _ = cv2.findHomography(img, fld, 0)
        if M is None or abs(np.linalg.det(M)) < 1e-12:
            continue
        err = float(np.hypot(*(cv2.perspectiveTransform(img.reshape(-1, 1, 2), M).reshape(-1, 2) - fld).T).mean())
        G0 = np.linalg.inv(M)
        G = np.array([[1, 0, -width / 2], [0, 1, -height / 2], [0, 0, 1.0]]) @ G0
        g1, g2 = G[:, 0], G[:, 1]
        score = 1e9
        for f in np.geomspace(0.4 * width, 12 * width, 60):
            w = np.array([1 / f ** 2, 1 / f ** 2, 1.0])
            n1, n2 = math.sqrt(g1 @ (w * g1)), math.sqrt(g2 @ (w * g2))
            score = min(score, abs(g1 @ (w * g2)) / (n1 * n2) + abs(math.log(n1 / n2)))
        if err < 1.0:
            cands.append((score, M, _paint(gray, G0, ia) if gray is not None else 0.0))
    if not cands:
        return None
    best = min(cands, key=lambda x: x[0])
    if gray is not None:                        # the pairing whose yard lines actually lie on painted lines wins when it's clear
        seen = sorted(cands, key=lambda x: -x[2])
        if seen[0][2] > 2.0 and (len(seen) == 1 or seen[0][2] > 1.4 * max(seen[1][2], 0.5)) and seen[0][0] < 0.8:
            best = seen[0]
    if best[0] > (0.8 if gray is not None and best[2] > 2.0 else 0.35):
        return None
    M = best[1]
    x0 = float(cv2.perspectiveTransform(img.reshape(-1, 1, 2), M).reshape(-1, 2)[:, 0].min())
    return np.array([[1, 0, -5.0 * round(x0 / 5.0)], [0, 1, 0], [0, 0, 1.0]]) @ M
