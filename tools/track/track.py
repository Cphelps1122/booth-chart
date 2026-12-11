"""
Solutions play tracking: one game clip in, player trails out.

Runs on GitHub's computers (see .github/workflows/track.yml), never in the
charting app. For each clip:
  1. reads the video and keeps ~6 frames a second inside the clip's trim
  2. sends each kept frame to the Roboflow "Football Players" model
     (center, qb, skill, lb, db)
  3. follows the camera as it pans and zooms, so trails stay on the field
  4. links each player's boxes from frame to frame into a trail
  5. finds the snap and makes a pre-snap read from the frame before it
Everything it outputs is an estimate. Players can swap in piles and
crossings; there's no hand checking here.
"""
import base64
import math
import os
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import requests
from scipy.optimize import linear_sum_assignment

import angles as anglesmod
import field as fieldmod
import presnap as presnapmod
import oline as olinemod
import card as cardmod

MODEL = os.environ.get("ROBOFLOW_MODEL", "softballtracker-sy17i/full-field-read-2-rfdetr-small-t1")     # Full Field Read v2: player, ref, football
NOT_PLAYERS = {"ref", "football", "ball"}
ROLE_OF = {"ol": "OL", "oline": "OL", "center": "OL", "c": "OL", "qb": "QB", "rb": "RB", "wr": "WR", "te": "TE", "dl": "DEF", "lb": "DEF", "db": "DEF"}
PROC_W = 960            # frames are shrunk to this width before anything else
SAMPLE_FPS = float(os.environ.get("TRACK_FPS", "6"))
MAX_SAMPLES = int(os.environ.get("TRACK_MAX_FRAMES", "90"))   # caps Roboflow calls per clip
FLOW_W = 640            # every frame of the clip is kept this size (grey) to follow players between model looks
TILE_SECS = float(os.environ.get("TRACK_TILE_SECS", "2.5"))    # zoomed-tile looks from the snap on (0 = off)
TILE_MIN = int(os.environ.get("TRACK_TILE_MIN", "20"))          # only frames where the whole-frame look found fewer players
MAX_TILE_FRAMES = int(os.environ.get("TRACK_MAX_TILE_FRAMES", "16"))   # x4 Roboflow calls each
OFF = {"center", "qb", "skill", "c", "oline", "ol", "rb", "wr", "te"}
DEF = {"lb", "db", "defense", "s", "cb", "dl"}


class KeyProblem(Exception):
    """Roboflow turned the key down: stop the whole run instead of failing every clip."""


# ---------------------------------------------------------------- video
def read_samples(path, a=None, b=None):
    """Keep about SAMPLE_FPS frames a second between a and b (seconds)."""
    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        raise RuntimeError("couldn't open the video")
    fps = cap.get(cv2.CAP_PROP_FPS)
    if not fps or fps < 5 or fps > 120:
        fps = 30.0
    a = float(a or 0)
    b = float(b) if b not in (None, "") else None
    span = (b - a) if b else None
    rate = SAMPLE_FPS
    if span and span * rate > MAX_SAMPLES:
        rate = MAX_SAMPLES / span
    frames, times, last_t, i, nxt = [], [], -1.0, 0, a
    FLOW["g"], FLOW["t"], FLOW["idx"], FLOW["src_w"], FLOW["path"] = [], [], [], None, path
    while len(frames) < MAX_SAMPLES:
        ok, f = cap.read()
        if not ok:
            break
        t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0
        if not t or t <= last_t:            # some recordings don't carry frame times
            t = last_t + 1.0 / fps if last_t >= 0 else i / fps
        last_t, i = t, i + 1
        if b is not None and t > b + 1e-3:
            break
        if t + 1e-3 >= a - 1e-3:
            FLOW["src_w"] = f.shape[1]
            g = cv2.cvtColor(cv2.resize(f, (FLOW_W, int(round(f.shape[0] * FLOW_W / f.shape[1]))), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
            FLOW["g"].append(g)
            FLOW["t"].append(t)
        if t + 1e-3 < nxt:
            continue
        FLOW["idx"].append(len(FLOW["g"]) - 1)
        h, w = f.shape[:2]
        if w != PROC_W:
            f = cv2.resize(f, (PROC_W, int(round(h * PROC_W / w))), interpolation=cv2.INTER_AREA)
        frames.append(f)
        times.append(round(t, 3))
        nxt = t + 1.0 / rate
    cap.release()
    if len(frames) < 3:
        raise RuntimeError("clip too short to track")
    return frames, times


# ---------------------------------------------------------------- detection
def roboflow_detect(key, model=None, confidence=25):
    url = "https://serverless.roboflow.com/" + (model or MODEL)
    sess = requests.Session()

    def detect(img, t=None):
        ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])
        body = base64.b64encode(buf.tobytes()).decode("ascii")
        err = "no answer"
        for attempt in range(4):
            try:
                r = sess.post(url, params={"api_key": key, "confidence": confidence, "overlap": 40}, data=body,
                              headers={"Content-Type": "application/x-www-form-urlencoded"}, timeout=60)
            except requests.RequestException as e:      # never echo the request (it holds the key)
                err = type(e).__name__
                time.sleep(2 * (attempt + 1))
                continue
            if r.status_code == 200:
                return r.json().get("predictions", [])
            if r.status_code in (401, 403):
                raise KeyProblem("Roboflow turned down the API key (HTTP %d)" % r.status_code)
            if r.status_code == 402:
                raise KeyProblem("Roboflow says the account is out of credits (HTTP 402)")
            err = "HTTP %d" % r.status_code
            time.sleep(2 * (attempt + 1))
        raise RuntimeError("Roboflow didn't answer: " + err)
    return detect


def detect_all(frames, times, detect, workers=6):
    with ThreadPoolExecutor(workers) as ex:
        out = list(ex.map(lambda ft: detect(ft[0], ft[1]), zip(frames, times)))
    clean = []
    for preds in out:
        dets = []
        for p in preds or []:
            if str(p.get("class", "")).lower() in NOT_PLAYERS:     # officials and the ball aren't player trails
                continue
            try:
                dets.append({"x": float(p["x"]), "y": float(p["y"]), "w": float(p["width"]), "h": float(p["height"]),
                             "c": str(p.get("class", "")).lower(), "p": float(p.get("confidence", 0))})
            except (KeyError, TypeError, ValueError):
                pass
        dets.sort(key=lambda d: -d["p"])           # the model can box one player twice under two positions: keep the surer box
        kept = []
        for d in dets:
            if all(_overlap(d, e) < 0.7 for e in kept):         # nearly the same box; a receiver and his press corner stay two players
                kept.append(d)
        clean.append(kept)
    return clean


def detect_tiles(path, times, ks, detect, dets, workers=6):
    """Zoomed looks: the full-size frame cut into 4 overlapping pieces, each sent to the model on its own.
    Players are only ~30 px tall on wide film; zoomed in, the model finds the ones it missed (mostly in the pile).
    New boxes are added to dets[k] where they aren't already there."""
    if not ks:
        return 0
    cap = cv2.VideoCapture(path)
    jobs = []
    for k in ks:
        cap.set(cv2.CAP_PROP_POS_MSEC, times[k] * 1000.0)
        ok, f = cap.read()
        if not ok:
            continue
        H, W = f.shape[:2]
        tw, th = int(W * 0.58), int(H * 0.62)
        for x0 in (0, W - tw):
            for y0 in (0, H - th):
                jobs.append((k, x0, y0, W, f[y0:y0 + th, x0:x0 + tw].copy(), H))
    cap.release()
    with ThreadPoolExecutor(workers) as ex:
        res = list(ex.map(lambda j: detect(j[4], times[j[0]]), jobs))
    added = 0
    for (k, x0, y0, W, crop, H), preds in zip(jobs, res):
        sc = PROC_W / float(W)
        th, tw = crop.shape[:2]
        for p in preds or []:
            if str(p.get("class", "")).lower() in NOT_PLAYERS:
                continue
            try:                                    # a box cut by the tile's edge (inside the frame) is half a player: the other tile has him whole
                bx0, bx1 = float(p["x"]) - float(p["width"]) / 2, float(p["x"]) + float(p["width"]) / 2
                by0, by1 = float(p["y"]) - float(p["height"]) / 2, float(p["y"]) + float(p["height"]) / 2
            except (KeyError, TypeError, ValueError):
                continue
            if (bx0 < 3 and x0 > 0) or (bx1 > tw - 3 and x0 + tw < W) or (by0 < 3 and y0 > 0) or (by1 > th - 3 and y0 + th < H):
                continue
            try:
                d = {"x": (float(p["x"]) + x0) * sc, "y": (float(p["y"]) + y0) * sc, "w": float(p["width"]) * sc, "h": float(p["height"]) * sc,
                     "c": str(p.get("class", "")).lower(), "p": float(p.get("confidence", 0)), "tile": 1}
            except (KeyError, TypeError, ValueError):
                continue
            # same player as a box we already have (boxes shift a little between looks): keep the one we have
            if all(_overlap(d, e) < 0.2 and math.hypot(d["x"] - e["x"], (d["y"] + d["h"] / 2) - (e["y"] + e["h"] / 2)) > 0.5 * max(d["h"], e["h"]) for e in dets[k]):
                dets[k].append(d)
                added += 1
    return added


# ---------------------------------------------------------------- following players between model looks
FLOW = {"g": [], "t": [], "idx": [], "src_w": None, "path": None}
LK = dict(winSize=(13, 13), maxLevel=3, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 20, 0.03))


def flow_boxes(k, boxes):
    """Where each box (x, y, w, h at kept frame k, PROC_W pixels) is at kept frame k+1, following the player's own
    pixels through every frame in between (optical flow). None for a box that couldn't be followed."""
    g, idx = FLOW["g"], FLOW["idx"]
    if not boxes or k + 1 >= len(idx) or not g:
        return [None] * len(boxes)
    s = FLOW_W / float(PROC_W)
    i0, i1 = idx[k], idx[k + 1]
    H, W = g[i0].shape[:2]
    pts, owner = [], []
    for b, (x, y, w, h) in enumerate(boxes):
        x0, x1 = int(max(0, (x - w * 0.35) * s)), int(min(W - 1, (x + w * 0.35) * s))
        y0, y1 = int(max(0, (y - h * 0.45) * s)), int(min(H - 1, (y + h * 0.3) * s))      # body, not the grass at his feet
        if x1 - x0 < 3 or y1 - y0 < 3:
            continue
        c = cv2.goodFeaturesToTrack(g[i0][y0:y1, x0:x1], maxCorners=12, qualityLevel=0.01, minDistance=2)
        cand = [(px + x0, py + y0) for px, py in c.reshape(-1, 2)] if c is not None else []
        if len(cand) < 4:                                    # flat jersey: use a small grid instead
            cand += [(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v) for u in (0.3, 0.7) for v in (0.25, 0.5, 0.75)]
        pts += cand
        owner += [b] * len(cand)
    if not pts:
        return [None] * len(boxes)
    P0 = np.float32(pts).reshape(-1, 1, 2)
    P, ok = P0.copy(), np.ones(len(pts), bool)
    for i in range(i0, i1):
        nxt, st, _ = cv2.calcOpticalFlowPyrLK(g[i], g[i + 1], P, None, **LK)
        ok &= st.reshape(-1).astype(bool)
        P = nxt
    back, st, _ = cv2.calcOpticalFlowPyrLK(g[i1], g[i0], P, None, **LK)       # forward-backward check
    fb = np.linalg.norm(back.reshape(-1, 2) - P0.reshape(-1, 2), axis=1)
    ok &= st.reshape(-1).astype(bool) & (fb < 1.5 + 0.05 * (i1 - i0))
    d = (P - P0).reshape(-1, 2)
    owner = np.array(owner)
    out = []
    for b, (x, y, w, h) in enumerate(boxes):
        m = ok & (owner == b)
        if m.sum() < 3:
            out.append(None)
            continue
        dx, dy = np.median(d[m], axis=0) / s
        spread = np.median(np.linalg.norm(d[m] - np.median(d[m], axis=0), axis=1)) / s
        if spread > 0.35 * h:                                # the points went different ways: he's in a crowd, don't trust it
            out.append(None)
            continue
        out.append((x + float(dx), y + float(dy), w, h))
    return out


def _overlap(a, b):
    ix = max(0.0, min(a["x"] + a["w"] / 2, b["x"] + b["w"] / 2) - max(a["x"] - a["w"] / 2, b["x"] - b["w"] / 2))
    iy = max(0.0, min(a["y"] + a["h"] / 2, b["y"] + b["h"] / 2) - max(a["y"] - a["h"] / 2, b["y"] - b["h"] / 2))
    return ix * iy / max(1e-6, a["w"] * a["h"] + b["w"] * b["h"] - ix * iy)


# ---------------------------------------------------------------- camera motion
_orb = None


def _mask(shape, dets):
    m = np.full(shape[:2], 255, np.uint8)
    for d in dets:   # players move on their own: only the field and stands tell us how the camera moved
        x0, y0 = int(d["x"] - d["w"] * 0.7), int(d["y"] - d["h"] * 0.6)
        x1, y1 = int(d["x"] + d["w"] * 0.7), int(d["y"] + d["h"] * 0.6)
        cv2.rectangle(m, (x0, y0), (x1, y1), 0, -1)
    return m


def pair_motion(f0, f1, d0, d1):
    """Homography taking frame f0's pixels to frame f1's, or None."""
    global _orb
    if _orb is None:
        _orb = cv2.ORB_create(2000)
    g0, g1 = cv2.cvtColor(f0, cv2.COLOR_BGR2GRAY), cv2.cvtColor(f1, cv2.COLOR_BGR2GRAY)
    k0, e0 = _orb.detectAndCompute(g0, _mask(f0.shape, d0))
    k1, e1 = _orb.detectAndCompute(g1, _mask(f1.shape, d1))
    if e0 is None or e1 is None or len(k0) < 15 or len(k1) < 15:
        return None
    m = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(e0, e1)
    m = sorted(m, key=lambda x: x.distance)[:600]
    if len(m) < 15:
        return None
    src = np.float32([k0[x.queryIdx].pt for x in m]).reshape(-1, 1, 2)
    dst = np.float32([k1[x.trainIdx].pt for x in m]).reshape(-1, 1, 2)
    H, inl = cv2.findHomography(src, dst, cv2.RANSAC, 3.0)
    if H is None or inl is None or int(inl.sum()) < 12:
        return None
    # a camera move between two frames 1/6 s apart is small: reject wild fits
    c = np.float32([[[0, 0]], [[f0.shape[1], 0]], [[0, f0.shape[0]]], [[f0.shape[1], f0.shape[0]]]])
    if np.abs(cv2.perspectiveTransform(c, H) - c).max() > f0.shape[1] * 0.35:
        return None
    return H


def camera_path(frames, dets):
    """Hs[k] takes the first kept frame's pixels to frame k's pixels."""
    Hs, fails = [np.eye(3)], 0
    for k in range(1, len(frames)):
        P = pair_motion(frames[k - 1], frames[k], dets[k - 1], dets[k])
        if P is None:
            fails += 1
            P = np.eye(3)
        H = P @ Hs[-1]
        Hs.append(H / H[2, 2])
    return Hs, fails


def to_ref(G, x, y):
    v = G @ np.array([x, y, 1.0])
    return v[0] / v[2], v[1] / v[2]


# ---------------------------------------------------------------- teams
# The field's own color is learned from each frame (the grass or turf around the players), so it can be left
# out of a player's colors. Learning it per frame keeps a green jersey from being thrown out on brown grass.
FIELD = {}          # id(frame) -> (hue, sat) of the field in that frame


def field_hs(img, dets=()):
    key = id(img)
    if key in FIELD:
        return FIELD[key]
    h, w = img.shape[:2]
    small = cv2.resize(img, (max(1, w // 4), max(1, h // 4)), interpolation=cv2.INTER_AREA)
    m = np.ones(small.shape[:2], np.uint8)
    for d in dets:                                  # leave the players out: what's left is mostly field
        x0, y0 = int((d["x"] - d["w"] / 2) / 4), int((d["y"] - d["h"] / 2) / 4)
        x1, y1 = int((d["x"] + d["w"] / 2) / 4) + 1, int((d["y"] + d["h"] / 2) / 4) + 1
        m[max(0, y0):max(0, y1), max(0, x0):max(0, x1)] = 0
    hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
    px = hsv[m > 0]
    px = px[px[:, 1] >= 40] if len(px) else px         # stands, sky and paint are grey: the field has color
    FIELD[key] = (float(np.median(px[:, 0])), float(np.median(px[:, 1]))) if len(px) >= 50 else None
    return FIELD[key]


def _body(img, d, top, bot, half):
    """Pixels of one part of a player's box (top/bot: fractions of his height from the top of the box)."""
    h, w = img.shape[:2]
    y_top = d["y"] - d["h"] / 2
    x0, x1 = int(max(0, d["x"] - d["w"] * half)), int(min(w, d["x"] + d["w"] * half))
    y0, y1 = int(max(0, y_top + d["h"] * top)), int(min(h, y_top + d["h"] * bot))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return None
    return img[y0:y1, x0:x1]


def _off_field(crop, fhs):
    """The crop's pixels that don't look like the field behind him (falls back to all of them)."""
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV).reshape(-1, 3)
    if fhs is None:
        return hsv, np.ones(len(hsv), bool)
    dh = np.abs(hsv[:, 0].astype(np.int16) - int(fhs[0]))
    dh = np.minimum(dh, 180 - dh)
    keep = ~((dh <= 12) & (hsv[:, 1] >= max(30, fhs[1] * 0.45)))
    if keep.sum() < 0.25 * len(keep):               # he's dressed like the field: use everything
        keep[:] = True
    return hsv, keep


def torso_lab(img, d, fhs=None):
    """His jersey color (Lab), with the field showing between arms and body left out."""
    crop = _body(img, d, 0.15, 0.48, 0.25)
    if crop is None:
        return None
    _, keep = _off_field(crop, fhs if fhs is not None else FIELD.get(id(img)))
    lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB).reshape(-1, 3)
    return np.median(lab[keep], axis=0)


A_BINS = (12, 4)    # hue x saturation bins for each body part


def look(img, d, fhs=None):
    """Appearance signature for re-finding the same player: jersey and pants colors, field left out.
    Unit length, so the distance between two signatures runs from 0 (same) to 1 (nothing alike)."""
    fhs = fhs if fhs is not None else FIELD.get(id(img))
    parts = []
    for top, bot in ((0.12, 0.5), (0.5, 0.85)):     # jersey, then pants/socks
        crop = _body(img, d, top, bot, 0.3)
        if crop is None:
            return None
        hsv, keep = _off_field(crop, fhs)
        hsv = hsv[keep]
        dark = hsv[:, 2] < 40                       # near-black: hue means nothing, put it in its own bin
        grey = (hsv[:, 1] < 35) & ~dark             # white/grey: same
        col = ~dark & ~grey
        hb = np.minimum((hsv[col, 0].astype(np.int32) * A_BINS[0]) // 180, A_BINS[0] - 1)
        sb = np.minimum(((hsv[col, 1].astype(np.int32) - 35) * A_BINS[1]) // 221, A_BINS[1] - 1)
        hist = np.bincount(hb * A_BINS[1] + sb, minlength=A_BINS[0] * A_BINS[1]).astype(np.float32)
        vg = np.bincount(np.minimum(hsv[grey, 2].astype(np.int32) * 3 // 256, 2), minlength=3).astype(np.float32)
        part = np.concatenate([hist, vg, [float(dark.sum())]])
        s = part.sum()
        if s <= 0:
            return None
        parts.append(np.sqrt(part / s) * (0.7 if top < 0.4 else 0.5))   # the jersey counts more than the pants
    v = np.concatenate(parts)
    return v / (np.linalg.norm(v) + 1e-9)


def look_dist(a, b):
    if a is None or b is None:
        return 0.35                                  # unknown: neither helps nor blocks
    return float(np.clip(np.linalg.norm(a - b) / math.sqrt(2), 0.0, 1.0))


def hex_lab(hx):
    """'#C8102E' -> Lab, the way OpenCV measures colors."""
    try:
        hx = str(hx).strip().lstrip("#")
        r, g, b = int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16)
    except (ValueError, IndexError):
        return None
    return cv2.cvtColor(np.uint8([[[b, g, r]]]), cv2.COLOR_BGR2LAB).reshape(3).astype(np.float32)


MODE = {"unsup": False, "player_only": False, "team_from": None}


def side_model(frames, dets, upto, jerseys=None):
    """Jersey colors for each side, learned from what the model labeled offense and defense before the snap.
    jerseys: the two jersey colors a school typed in (Tracking > Jersey colors). When given, those win:
    every player is put with the nearer one, and each color is then re-learned from how the camera saw it."""
    for k in range(len(frames)):
        field_hs(frames[k], dets[k])
    if jerseys:
        given = [c for c in (hex_lab(j) for j in jerseys[:2]) if c is not None]
        if len(given) == 2 and np.linalg.norm(given[0] - given[1]) >= 12:
            cols = [c for k in range(0, max(1, upto)) for x in dets[k] for c in [torso_lab(frames[k], x)] if c is not None]
            if len(cols) >= 8:
                cols = np.float32(cols)
                cen = np.float32(given)
                for _ in range(4):                  # nudge each color toward how it really shows on film
                    lab = np.argmin(np.linalg.norm(cols[:, None, :] - cen[None, :, :], axis=2), axis=1)
                    for i in (0, 1):
                        if (lab == i).sum() >= 3:
                            cen[i] = 0.5 * given[i] + 0.5 * np.median(cols[lab == i], axis=0)
                MODE["unsup"], MODE["team_from"] = True, "settings"   # which one has the ball is read from the alignment
                return cen[0], cen[1]
    MODE["team_from"] = None
    model = _side_model(frames, dets, upto)
    if model is not None:
        MODE["team_from"] = "colors" if MODE["unsup"] else "labels"
    return model


def _side_model(frames, dets, upto):
    o, d = [], []
    for k in range(0, max(1, upto)):
        for x in dets[k]:
            c = torso_lab(frames[k], x)
            if c is None:
                continue
            if x["c"] in OFF:
                o.append(c)
            elif x["c"] in DEF:
                d.append(c)
    MODE["unsup"] = False
    if not o and not d:                   # a model that only says "player": split the two jersey colors ourselves
        cols = [c for k in range(0, max(1, upto)) for x in dets[k] for c in [torso_lab(frames[k], x)] if c is not None]
        if len(cols) < 12:
            return None
        crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.5)
        _, lab, cen = cv2.kmeans(np.float32(cols), 2, None, crit, 6, cv2.KMEANS_PP_CENTERS)
        if np.linalg.norm(cen[0] - cen[1]) < 12 or min(np.bincount(lab.flatten(), minlength=2)) < 4:
            return None
        MODE["unsup"] = True              # which color is the offense gets settled from the alignment, in measure()
        return cen[0], cen[1]
    if len(o) < 4 or len(d) < 4:
        return None
    mo, md = np.median(o, axis=0), np.median(d, axis=0)
    if np.linalg.norm(mo - md) < 12:      # both teams look the same to the camera: fall back to labels
        return None
    return mo, md


def side_of(det, col, model):
    if model is not None and col is not None:
        do, dd = np.linalg.norm(col - model[0]), np.linalg.norm(col - model[1])
        if min(do, dd) > 60:
            return "x"
        return "o" if do <= dd else "d"
    return "o" if det["c"] in OFF else "d" if det["c"] in DEF else "x"


# ---------------------------------------------------------------- tracking
# Re-ID: each trail keeps a running appearance signature (see look()). Frame to frame it breaks ties between
# players who are close together (crossings, piles); after a gap it lets a player who was hidden or out of the
# picture pick his old trail back up instead of starting a new one.
REID = {
    "w": float(os.environ.get("REID_WEIGHT", "0.8")),    # how much looks count next to distance in each step
    "block": float(os.environ.get("REID_BLOCK", "0.62")),          # looks this different: never the same player, however close
    "join": 0.30,           # looks this alike: allowed to rejoin after a long gap
    "long_gap": int(os.environ.get("REID_MAX_GAP", "30")),     # kept frames (~5 s at 6 a second)
}


def _learn_look(t, a):
    if a is None:
        return
    if t.get("a") is None:
        t["a"], t["n_a"] = a, 1
        return
    r = 0.25 if t["n_a"] >= 4 else 1.0 / (t["n_a"] + 1)
    v = (1 - r) * t["a"] + r * a
    t["a"], t["n_a"] = v / (np.linalg.norm(v) + 1e-9), t["n_a"] + 1


TILES = {"frames": 0, "added": 0}
NUMBERS = {"named": 0}
MAX_COAST = int(os.environ.get("TRACK_MAX_COAST", "6"))     # kept frames a player can be followed by flow alone (~1 s)


def link(frames, times, dets, Hs, model, use_flow=True):
    Gs = [np.linalg.inv(H) for H in Hs]
    hs = [d["h"] * math.sqrt(abs(np.linalg.det(Gs[k][:2, :2]))) for k in range(len(dets)) for d in dets[k]]
    unit = float(np.median(hs)) if hs else 40.0           # a player's height, in reference pixels
    use_flow = use_flow and os.environ.get("TRACK_FLOW", "1") != "0" and len(FLOW["idx"]) == len(dets) and len(FLOW["g"]) > 0
    H_img, W_img = frames[0].shape[:2]
    tracks, nid = [], 0
    for k, ds in enumerate(dets):
        pts = []
        for d in ds:
            col = torso_lab(frames[k], d)
            fx, fy = d["x"], d["y"] + d["h"] / 2            # feet: where he is on the field
            rx, ry = to_ref(Gs[k], fx, fy)
            pts.append({"rx": rx, "ry": ry, "side": side_of(d, col, model), "c": d["c"], "d": d, "a": look(frames[k], d)})
        live = [t for t in tracks if k - t["last"] <= 4]
        # flow: where each live player's box went since the last kept frame (only for trails seen or followed there)
        if use_flow and k > 0:
            fl = [t for t in live if t.get("bk") == k - 1 and t.get("box")]
            for t, nb in zip(fl, flow_boxes(k - 1, [t["box"] for t in fl])):
                t["pred"] = nb
        cost = np.full((len(live), len(pts)), 1e6)
        for i, t in enumerate(live):
            gap = k - t["last"]
            nb = t.get("pred") if t.get("bk") == k - 1 else None
            guesses = []
            if nb is not None:                          # flow knows where he went: trust it, and keep the gate tight
                fx_, fy_ = to_ref(Gs[k], nb[0], nb[1] + nb[3] / 2)
                guesses.append((fx_, fy_, 0.55))
            if nb is None or t.get("nc", 0) > 0:        # no flow, or flow alone has been carrying him: also where he was heading
                dk, (dx_, dy_) = t.get("dk", t["last"]), t.get("dp", (t["p"][-1][1], t["p"][-1][2]))
                g2 = k - dk
                guesses.append((dx_ + t["vx"] * g2, dy_ + t["vy"] * g2, 0.8 + 0.4 * g2))   # a sprinter covers about 1/2 a body height per kept frame
            for j, q in enumerate(pts):
                dist = min((math.hypot(q["rx"] - gx, q["ry"] - gy) / unit if math.hypot(q["rx"] - gx, q["ry"] - gy) / unit <= gt else 1e9) for gx, gy, gt in guesses)
                if dist >= 1e9:
                    continue
                ts = t["sides"].most_common(1)[0][0]
                if q["side"] != ts and "x" not in (q["side"], ts) and sum(t["sides"].values()) >= 3:
                    continue                                # jersey says other team: never the same player
                app = look_dist(t.get("a"), q["a"])
                if app > REID["block"] and (t["n_a"] >= 3 or app > REID["block"] + 0.12):
                    continue                                # looks nothing like him: a different player
                cost[i, j] = dist + REID["w"] * app
        used, matched = set(), set()
        if live and pts:
            r, c = linear_sum_assignment(cost)
            for i, j in zip(r, c):
                if cost[i, j] >= 1e5:
                    continue
                t, q = live[i], pts[j]
                gap = k - t["last"]
                vx, vy = (q["rx"] - t["p"][-1][1]) / gap, (q["ry"] - t["p"][-1][2]) / gap
                t["vx"], t["vy"] = 0.3 * t["vx"] + 0.7 * vx, 0.3 * t["vy"] + 0.7 * vy
                t["p"].append([k, q["rx"], q["ry"]])
                t["last"] = k
                t["cls"][q["c"]] += 1
                t["sides"][q["side"]] += 1
                _learn_look(t, q["a"])
                d = q["d"]
                t["box"], t["bk"], t["nc"], t["dk"], t["dp"] = (d["x"], d["y"], d["w"], d["h"]), k, 0, k, (q["rx"], q["ry"])
                used.add(j)
                matched.add(id(t))
        # the model missed him this time: keep him going where flow followed him (a pile, a crossing, a blurry frame)
        for t in live:
            if id(t) in matched or t.get("bk") != k - 1 or t.get("nc", 0) >= MAX_COAST:
                continue
            nb = t.get("pred")
            if nb is None or not (0 <= nb[0] < W_img and 0 <= nb[1] + nb[3] / 2 < H_img):
                continue
            rx, ry = to_ref(Gs[k], nb[0], nb[1] + nb[3] / 2)
            t["p"].append([k, rx, ry])
            t.setdefault("coast", set()).add(k)
            t["last"], t["box"], t["bk"], t["nc"] = k, nb, k, t.get("nc", 0) + 1
        for t in live:
            t.pop("pred", None)
        for j, q in enumerate(pts):
            if j in used:
                continue
            d = q["d"]
            tracks.append({"id": nid, "p": [[k, q["rx"], q["ry"]]], "last": k, "vx": 0.0, "vy": 0.0,
                           "cls": Counter([q["c"]]), "sides": Counter([q["side"]]), "a": q["a"], "n_a": 1 if q["a"] is not None else 0,
                           "box": (d["x"], d["y"], d["w"], d["h"]), "bk": k, "nc": 0})
            nid += 1
    for t in tracks:                    # followed by flow at the end but never seen again: not trustworthy, drop that tail
        cs = t.get("coast") or set()
        while len(t["p"]) > 1 and t["p"][-1][0] in cs:
            cs.discard(t["p"][-1][0])
            t["p"].pop()
        t["last"] = t["p"][-1][0]
    n = len(dets)
    tracks = stitch(tracks, unit)
    keep = [t for t in tracks if len(t["p"]) >= max(4, int(n * 0.2))]
    for t in keep:
        s = t["sides"].most_common(1)[0][0]
        t["side"] = s if s != "x" else ("o" if sum(t["cls"][c] for c in OFF) >= sum(t["cls"][c] for c in DEF) else "d")
    return keep, unit


def stitch(tracks, unit, max_gap=12):
    """Joins a trail that ended to one that started later: the same player, lost for a moment.
    Short gaps join on where he should be; longer gaps (up to REID long_gap) also need his looks to match,
    which is how a player who leaves the picture and comes back keeps his trail."""
    pairs = []
    long_gap = max(max_gap, REID["long_gap"])
    for i, a in enumerate(tracks):
        for j, b in enumerate(tracks):
            gap = b["p"][0][0] - a["last"]
            if i == j or gap <= 0 or gap > long_gap:
                continue
            sa, sb = a["sides"].most_common(1)[0][0], b["sides"].most_common(1)[0][0]
            if sa != sb and "x" not in (sa, sb):
                continue
            app = look_dist(a.get("a"), b.get("a"))
            if app > REID["block"] and min(a.get("n_a", 0), b.get("n_a", 0)) >= 3:
                continue
            if gap <= max_gap:
                dist = math.hypot(b["p"][0][1] - a["p"][-1][1] - a["vx"] * gap, b["p"][0][2] - a["p"][-1][2] - a["vy"] * gap) / unit
                if dist <= 0.6 + 0.25 * gap:
                    pairs.append((dist / gap + 0.5 * app, i, j, False))
            elif app <= REID["join"] and a.get("n_a", 0) >= 3 and b.get("n_a", 0) >= 2:
                # long gap: he could have gone anywhere he can run in that time (half a body height per kept frame),
                # measured from where he was heading
                damp = min(gap, 6)
                dist = math.hypot(b["p"][0][1] - a["p"][-1][1] - a["vx"] * damp, b["p"][0][2] - a["p"][-1][2] - a["vy"] * damp) / unit
                if dist <= 1.0 + 0.5 * gap:
                    pairs.append((dist / gap + 1.5 * app + 0.3, i, j, True))
    head, tail, into, by_look = set(), set(), {}, set()
    for _, i, j, lk in sorted(pairs):
        root = j
        while root in into:
            root = into[root]
        if i in tail or j in head or root == i:      # root check: never join a trail onto itself
            continue
        if lk and _overlaps_any(tracks, i, j, into):
            continue
        tail.add(i)
        head.add(j)
        into[i] = j
        if lk:
            by_look.add(i)
    gone = set()
    REID["rejoined"] = REID.get("rejoined", 0) + len(by_look)
    for i in sorted(into, key=lambda x: tracks[x]["p"][0][0]):
        a, b = tracks[i], tracks[into[i]]
        b["p"] = a["p"] + b["p"]
        b["coast"] = (a.get("coast") or set()) | (b.get("coast") or set())
        b["cls"] += a["cls"]
        b["sides"] += a["sides"]
        na, nb = a.get("n_a", 0), b.get("n_a", 0)
        if a.get("a") is not None and b.get("a") is not None:
            v = (na * a["a"] + nb * b["a"]) / max(1, na + nb)
            b["a"] = v / (np.linalg.norm(v) + 1e-9)
        elif b.get("a") is None:
            b["a"] = a.get("a")
        b["n_a"] = na + nb
        if i in by_look:
            b["reid"] = b.get("reid", 0) + 1
        gone.add(i)
    return [t for i, t in enumerate(tracks) if i not in gone]


def _overlaps_any(tracks, i, j, into):
    """A long-gap join is only allowed if the trail being added doesn't share frames with what it joins."""
    fi = {q[0] for q in tracks[i]["p"]}
    fj = {q[0] for q in tracks[j]["p"]}
    return bool(fi & fj)


def smooth(p):
    if len(p) < 3:
        return p
    out = [p[0]]
    for i in range(1, len(p) - 1):
        out.append([p[i][0], (p[i - 1][1] + 2 * p[i][1] + p[i + 1][1]) / 4, (p[i - 1][2] + 2 * p[i][2] + p[i + 1][2]) / 4])
    out.append(p[-1])
    return out


# ---------------------------------------------------------------- snap + pre-snap read
def find_snap(tracks, times, unit):
    """First moment most of the offense starts moving at once."""
    n = len(times)

    def frac(kk):
        moving = tot = 0
        for t in tracks:
            a = {q[0]: q for q in t["p"]}
            if kk in a and kk - 1 in a:
                tot += 1
                step = math.hypot(a[kk][1] - a[kk - 1][1], a[kk][2] - a[kk - 1][2]) / unit
                moving += step / max(1e-3, times[kk] - times[kk - 1]) > 0.8      # about 1.5+ yards a second
        return moving / tot if tot >= 5 else 0
    for k in range(1, n - 1):
        if frac(k) >= 0.4 and frac(k + 1) >= 0.4:   # both teams move at the snap, so count everyone
            return k
    return None


def presnap_read(dets_k):
    if not dets_k:
        return None
    cnt = Counter(d["c"] for d in dets_k)
    off = [d for d in dets_k if d["c"] in OFF]
    de = [d for d in dets_k if d["c"] in DEF]
    out = {"qb": cnt.get("qb", 0), "center": cnt.get("center", 0) + cnt.get("c", 0), "skill": cnt.get("skill", 0),
           "lb": cnt.get("lb", 0), "db": cnt.get("db", 0)}
    if len(off) < 3 or len(de) < 3:
        return out
    hgt = float(np.median([d["h"] for d in dets_k]))
    cen = [d for d in dets_k if d["c"] in ("center", "c")]
    oc = np.mean([[d["x"], d["y"] + d["h"] / 2] for d in off], axis=0)
    dc = np.mean([[d["x"], d["y"] + d["h"] / 2] for d in de], axis=0)
    c0 = np.array([cen[0]["x"], cen[0]["y"] + cen[0]["h"] / 2]) if cen else oc
    u = dc - oc
    if np.linalg.norm(u) < 1:
        return out
    u = u / np.linalg.norm(u)
    v = np.array([-u[1], u[0]])
    box = deep = 0
    for d in de:
        p = np.array([d["x"], d["y"] + d["h"] / 2]) - c0
        depth, lat = float(p @ u) / hgt, float(p @ v) / hgt
        if depth <= 4.0 and abs(lat) <= 2.6:
            box += 1
        if depth >= 5.0:
            deep += 1
    out.update({"box": box, "deep": deep, "shell": "0-high" if deep == 0 else "1-high" if deep == 1 else "2-high"})
    return out


# ---------------------------------------------------------------- yards
MPH = 3600 / 1760.0


HASH_MODEL = "hash-yards-intersection/4"
HASH = {"detect": None, "used": 0}


def hash_fit(img, t, seed):
    """Field ruler from the Hash Yards Intersection model: each mark is a yard line crossing a hash row.
    seed (image -> field) only says which line and row each mark is; the marks set the exact fit."""
    if HASH["detect"] is None:
        return None
    try:
        preds = HASH["detect"](img, t)
    except Exception:
        return None
    pts = [(p["x"], p["y"]) for p in preds or [] if p.get("confidence", 1) >= 0.3]
    if len(pts) < 6:
        return None
    img_p = np.float32(pts)
    fld = cv2.perspectiveTransform(img_p.reshape(-1, 1, 2), seed).reshape(-1, 2)
    rows = np.array([0.0, fieldmod.HASH_YARDS])
    snap = np.stack([5.0 * np.round(fld[:, 0] / 5.0), rows[np.argmin(np.abs(fld[:, 1:2] - rows), axis=1)]], axis=1)
    ok = np.hypot(*(fld - snap).T) < 2.0
    if ok.sum() < 6 or len(set(snap[ok, 1])) < 2 or len(set(snap[ok, 0])) < 2:
        # the crossings don't sit on the seed's 5-yard grid: the paint reading is off (it can skip every other
        # line and come out half scale). The crossings are the real grid, so read the field from them alone.
        M = fieldmod.fit_hash(pts, img.shape[1], img.shape[0], cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
        if M is not None:
            HASH["used"] += 1
            HASH["overruled"] = HASH.get("overruled", 0) + 1
        return M
    M, inl = cv2.findHomography(img_p[ok], np.float32(snap[ok]), cv2.RANSAC, 0.75)
    if M is None or inl.sum() < 6:
        return None
    HASH["used"] += 1
    return M


def hash_only(frames, times, Hs, tracks, k_pre):
    """Field ruler from hash crossings on a few frames; the reading most of them agree on wins. Returns (F, frame) or None."""
    if HASH["detect"] is None:
        return None
    n, cands = len(frames), []
    for k in dict.fromkeys([k_pre, max(0, k_pre - 4), min(n - 1, k_pre + 4), n // 3, (2 * n) // 3]):
        try:
            preds = HASH["detect"](frames[k], times[k])
        except Exception:
            continue
        pts = [(p["x"], p["y"]) for p in preds or [] if p.get("confidence", 1) >= 0.3]
        h, w = frames[k].shape[:2]
        M = fieldmod.fit_hash(pts, w, h, cv2.cvtColor(frames[k], cv2.COLOR_BGR2GRAY))
        if M is not None:
            F = M @ Hs[k]
            cands.append((F / F[2, 2], k))
    if not cands:
        return None
    P = np.float32([[q[1], q[2]] for t in tracks for q in t["p"][:1]]).reshape(-1, 1, 2)
    fld = [cv2.perspectiveTransform(P, F).reshape(-1, 2) for F, _ in cands]

    def same(a, b):
        dx, dy = a[:, 0] - b[:, 0], a[:, 1] - b[:, 1]
        return np.median(np.abs(dx - 5.0 * np.round(dx / 5.0))) < 1.0 and np.median(np.abs(dy)) < 1.0 \
            and np.std(dx) < 1.5
    votes = [sum(same(a, b) for b in fld) for a in fld]
    best = int(np.argmax(votes))
    if len(cands) > 1 and votes[best] < 2:          # no two frames agree: don't guess
        return None
    HASH["used"] += 1
    return cands[best]


def drift_fix(frames, dets, Hs, F, k0, every=8, times=None):
    """Re-reads the paint through the play and returns how far off the camera-follow has drifted, frame by frame.
    Paint only numbers yard lines from the first one it sees, so any 5-yard difference isn't drift."""
    n = len(frames)
    step = max(1, n // every)

    def walk(ks):
        px, py, got = 0.0, 0.0, []
        for k in ks:
            if len(dets[k]) < 4:
                continue
            M = hash_fit(frames[k], times[k] if times else None, F @ np.linalg.inv(Hs[k]))
            if M is None:
                res, _ = fieldmod.fit(frames[k], dets[k])
                if not res:
                    continue
                M = res["F"]
            P = np.float32([[d["x"], d["y"] + d["h"] / 2] for d in dets[k]]).reshape(-1, 1, 2)
            main = cv2.perspectiveTransform(P, F @ np.linalg.inv(Hs[k])).reshape(-1, 2)
            paint = cv2.perspectiveTransform(P, M).reshape(-1, 2)
            dx, dy = main[:, 0] - paint[:, 0], main[:, 1] - paint[:, 1]
            mx, my = float(np.median(dx)), float(np.median(dy))
            cx = mx - 5.0 * round((mx - px) / 5.0)
            if abs(my - py) > 2.5 or abs(cx - px) > 2.5 or max(np.std(dx), np.std(dy)) > 1.5:
                continue                                # this frame's paint read doesn't agree: ignore it
            px, py = cx, my
            got.append((k, cx, my))
        return got
    pts = walk(range(k0 + step, n, step)) + walk(range(k0 - step, -1, -step)) + [(k0, 0.0, 0.0)]
    pts.sort()
    ks = [p[0] for p in pts]
    return np.interp(range(n), ks, [p[1] for p in pts]), np.interp(range(n), ks, [p[2] for p in pts]), len(pts) - 1


def measure(frames, dets, Hs, times, tracks, k_pre, k_snap):
    """Field ruler from the yard lines, then depth, speed and position in yards for every trail point."""
    n = len(frames)
    order, why, fit = [], None, None
    for k in [k_pre, max(0, k_pre - 2), 0, min(n - 1, k_pre + 3), n // 2]:
        if k not in order:
            order.append(k)
    for k in order:
        fit, why = fieldmod.fit(frames[k], dets[k])
        if fit:
            M = hash_fit(frames[k], times[k], fit["F"])      # sharper ruler from the hash crossings when the model sees them
            F = (M if M is not None else fit["F"]) @ Hs[k]
            F = F / F[2, 2]
            break
    if not fit:                                     # paint too faint to read: build the ruler from the hash model alone
        got = hash_only(frames, times, Hs, tracks, k_pre)
        if got is None:
            return {"ok": False, "why": why}
        F, k = got
        fit = {"lines": None, "fromHash": True}
    for t in tracks:
        P = np.float32([[q[1], q[2]] for q in t["p"]]).reshape(-1, 1, 2)
        t["f"] = cv2.perspectiveTransform(P, F).reshape(-1, 2).tolist()
    cx, cy, checks = drift_fix(frames, dets, Hs, F, k, times=times)
    for t in tracks:
        t["f"] = [[f[0] - cx[q[0]], f[1] - cy[q[0]]] for q, f in zip(t["p"], t["f"])]

    def at(t, k):
        best = min(zip(t["p"], t["f"]), key=lambda x: abs(x[0][0] - k))
        return best[1] if abs(best[0][0] - k) <= 3 else None
    def teams():
        o = [f for f in (at(t, k_pre) for t in tracks if t["side"] == "o") if f]
        d = [f for f in (at(t, k_pre) for t in tracks if t["side"] == "d") if f]
        return o, d
    off, de = teams()
    if len(off) < 2 or len(de) < 3:
        return {"ok": False, "why": "couldn't see both teams before the snap"}
    if MODE.get("teams_from_catch"):        # the catcher is on offense: his jersey color settles which team is which
        pass
    elif MODE["unsup"]:           # the offense puts 7 on the line and nobody deep; the defense has deep safeties
        s = 1.0 if np.median([f[0] for f in de]) > np.median([f[0] for f in off]) else -1.0
        mid = (np.percentile([s * f[0] for f in off], 85) + np.percentile([s * f[0] for f in de], 15)) / 2
        score = lambda dist: sum(1 for v in dist if v <= 2.0) - 2 * sum(1 for v in dist if v >= 7.5)
        if score([s * f[0] - mid for f in de]) > score([mid - s * f[0] for f in off]):
            for t in tracks:
                t["side"] = {"o": "d", "d": "o"}.get(t["side"], t["side"])
            off, de = teams()
    sgn = 1.0 if np.mean([f[0] for f in de]) > np.mean([f[0] for f in off]) else -1.0
    if k_snap is not None and k_snap <= 3:
        # the clip starts at the snap: there's no lined-up look to tell which way the offense is going, but in the
        # first 1.5 s receivers and defensive backs both head downfield, so the crowd's drift shows the way
        mv = []
        for t in tracks:
            a = {q[0]: f for q, f in zip(t["p"], t["f"])}
            if k_snap in a and k_snap + 9 in a:
                mv.append(a[k_snap + 9][0] - a[k_snap][0])
        if len(mv) >= 5 and abs(float(np.mean(mv))) > 0.8:
            sgn = 1.0 if np.mean(mv) > 0 else -1.0
    if MODE["player_only"]:
        los0 = (np.percentile([sgn * f[0] for f in off], 85) + np.percentile([sgn * f[0] for f in de], 15)) / 2
        for t in tracks:                            # before the snap everyone is on his own side of the ball
            f = at(t, k_pre)
            if f:
                d = sgn * f[0] - los0
                if t["side"] == "x" and abs(d) > 0.5 or abs(d) > 2.5:
                    t["side"] = "d" if d > 0 else "o"
        presnapmod.align_roles(tracks, lambda t: at(t, k_pre), sgn, los0)
    cen = [at(t, k_pre) for t in tracks if t["side"] == "o" and t["cls"].most_common(1)[0][0] in ("center", "c")]
    cen = [f for f in cen if f]
    ol = [at(t, k_pre) for t in tracks if t["side"] == "o" and (t.get("role") == "OL" if MODE["player_only"] else t["cls"].most_common(1)[0][0] in ("ol", "oline"))]
    ol = [f for f in ol if f]
    if cen:
        los = sgn * cen[0][0] + 0.5                 # the ball is just in front of the center's feet
    elif len(ol) >= 3:
        los = float(np.median([sgn * f[0] for f in ol])) + 0.5     # linemen stand just behind the ball
    else:
        los = (np.percentile([sgn * f[0] for f in off], 85) + np.percentile([sgn * f[0] for f in de], 15)) / 2
    k0 = k_snap if k_snap is not None else 0
    for t in tracks:                                # a jump no player could make means the trail hopped to someone else: cut it there
        if t.get("catcher"):                        # the carrier's path was already checked against both angles
            continue
        ks, f = [q[0] for q in t["p"]], t["f"]
        i0 = min(range(len(ks)), key=lambda i: abs(ks[i] - (k_snap if k_snap is not None else k_pre)))

        def bad(i, j):
            dt = abs(times[ks[j]] - times[ks[i]])
            return dt > 0 and math.hypot(f[j][0] - f[i][0], f[j][1] - f[i][1]) / dt > 12.5      # yards a second, about 25 mph
        hi = next((i + 1 for i in range(i0, len(ks) - 2) if bad(i, i + 2)), len(ks))
        lo = next((i for i in range(i0, 1, -1) if bad(i, i - 2)), 0)
        if lo > 0 or hi < len(ks):
            t["p"], t["f"], t["cut"] = t["p"][lo:hi], t["f"][lo:hi], True
    for t in tracks:
        ks = [q[0] for q in t["p"]]
        tt = [times[k] for k in ks]
        mph = []
        # speed = the straight-line fit of his field position over ~0.7 s around each point (not point-to-point,
        # which turns every wobble of a foot box into speed). Needs 4+ points spread over 0.4 s+ with no big hole.
        for i in range(len(ks)):
            w = [j for j in range(len(ks)) if abs(tt[j] - tt[i]) <= 0.35]
            if len(w) < 4 or tt[w[-1]] - tt[w[0]] < 0.4 or max(np.diff([tt[j] for j in w])) > 0.4:
                mph.append(None)
                continue
            T_ = np.array([tt[j] for j in w]) - tt[i]
            vx = np.polyfit(T_, [t["f"][j][0] for j in w], 1)[0]
            vy = np.polyfit(T_, [t["f"][j][1] for j in w], 1)[0]
            v = math.hypot(vx, vy) * MPH
            mph.append(round(v, 1) if v <= 23 else None)    # faster than any high schooler: a tracking glitch
        # a jump in speed no player can make (more than ~20 mph per second) is a trail hopping between players: drop it
        for i in range(1, len(mph)):
            j = i - 1
            while j >= 0 and mph[j] is None:
                j -= 1
            if j >= 0 and mph[i] is not None:
                dt_ = tt[i] - tt[j]
                if dt_ > 0 and abs(mph[i] - mph[j]) / dt_ > 20:
                    mph[i] = None
        t["mph"] = mph
        after = [i for i, k in enumerate(ks) if k >= k0]
        dep = [sgn * t["f"][i][0] - los for i in after]
        # top speed = the best he held for 3 points in a row (one spiky reading isn't a top speed)
        held = [min(mph[i - 1], mph[i], mph[i + 1]) for i in after if 0 < i < len(mph) - 1 and None not in (mph[i - 1], mph[i], mph[i + 1])]
        t["deep"] = round(max(dep), 1) if dep else None
        t["top"] = round(max(held), 1) if held else None
    return {"ok": True, "F": [round(float(x), 7) for x in F.flatten()[:8]], "dir": sgn, "los": round(float(los), 2),
            "dx": [round(float(x), 2) for x in cx], "dy": [round(float(x), 2) for x in cy],
            "hashFits": HASH["used"], "paintOverruled": HASH.get("overruled", 0), "drift": round(float(max(np.max(np.abs(cx)), np.max(np.abs(cy)))), 2), "driftChecks": checks, "lines": fit.get("lines"), "tick": fit.get("tick"), "rms": fit.get("rms"), "fromHash": bool(fit.get("fromHash")), "hashYards": round(fieldmod.HASH_YARDS, 2)}


# ---------------------------------------------------------------- one clip
def process(path, detect, a=None, b=None, snap=None, presnap_detect=None, hash_detect=None, jerseys=None, tight=None, tight_offset=0.0):
    t0 = time.time()
    FIELD.clear()
    REID["rejoined"] = 0
    TILES["frames"], TILES["added"] = 0, 0
    NUMBERS["named"] = 0
    HASH["detect"], HASH["used"], HASH["overruled"] = hash_detect, 0, 0
    frames, times = read_samples(path, a, b)
    dets = detect_all(frames, times, detect)
    Hs, fails = camera_path(frames, dets)
    n = len(frames)
    k_snap = None
    if snap not in (None, ""):
        try:
            k_snap = min(range(n), key=lambda i: abs(times[i] - float(snap)))
        except (TypeError, ValueError):
            k_snap = None
    upto = k_snap if k_snap else max(2, n // 4)
    model = side_model(frames, dets, upto, jerseys)
    tiled = 0
    if TILE_SECS > 0 and hasattr(detect, "__call__"):
        try:                                        # zoomed looks where the whole-frame look came up short, from the snap on
            ks0 = k_snap
            if ks0 is None:
                t0_, u0_ = link(frames, times, dets, Hs, model, use_flow=False)
                ks0 = find_snap(t0_, times, u0_)
            rate = 1.0 / max(1e-3, float(np.median(np.diff(times)))) if n > 1 else SAMPLE_FPS
            span = range(max(0, (ks0 if ks0 is not None else 0) - 1), min(n, (ks0 if ks0 is not None else 0) + int(TILE_SECS * rate) + 1))
            if ks0 is None:                         # no snap found: the frames where the model saw the fewest players
                span = sorted(range(n), key=lambda k: len(dets[k]))[:MAX_TILE_FRAMES]
            ks = [k for k in span if sum(1 for d in dets[k] if d["c"] not in NOT_PLAYERS) < TILE_MIN][:MAX_TILE_FRAMES]
            tiled = detect_tiles(path, times, ks, detect, dets)
            TILES["frames"], TILES["added"] = len(ks), tiled
        except KeyProblem:
            raise
        except Exception:                           # zoomed looks are a bonus: never lose the clip over them
            pass
    tracks, unit = link(frames, times, dets, Hs, model)
    if k_snap is None:
        k_snap = find_snap(tracks, times, unit)
    k_pre = max(0, (k_snap or 1) - 1)
    catch_k, catch_how = None, None
    if tight:                                       # Tight angle: who has the ball after the throw
        try:
            k_from = (k_snap or 0)
            sub = list(range(0, n))
            on_field = None
            for kf in [k_pre, max(0, k_pre - 2), min(n - 1, k_pre + 3), n // 2]:
                fr_, _ = fieldmod.fit(frames[kf], dets[kf])
                if fr_:
                    FF = fr_["F"] @ Hs[kf]
                    def on_field(rx, ry, FF=FF):        # inside the sidelines, with a yard to spare
                        v = FF @ np.array([rx, ry, 1.0])
                        return -21.5 <= v[1] / v[2] <= 34.8
                    break
            picks, catch_k = anglesmod.carrier(path, tight, [times[k] for k in sub], detect, [Hs[k] for k in sub], tight_offset, on_field=on_field, wide_dets=[dets[k] for k in sub], start=k_from)
            picks = {sub[i]: v for i, v in picks.items()}
            catch_k = sub[catch_k] if catch_k is not None else None
            c = anglesmod.attach(tracks, picks, catch_k, unit, n, k_snap, dets, Hs)
            NUMBERS["named"] = anglesmod.numbers(tracks, sub, unit)
            catch_how = None if c is None else ("matched" if not c.get("fromTight") or len(c["fromTight"]) < len(c["p"]) else "tight only")
        except KeyProblem:
            raise
        except Exception:                           # the second angle is a bonus: never lose the clip over it
            catch_k, catch_how = None, None
    pre = presnap_read(dets[k_pre]) or {}
    info = None
    if presnap_detect is not None:
        try:
            to_field = None
            for j in sorted(range(n), key=lambda x: abs(x - k_pre)):      # the nearest frame the paint can be read on
                res, _ = fieldmod.fit(frames[j], dets[j])
                if res:
                    A = res["F"] @ Hs[j] @ np.linalg.inv(Hs[k_pre])
                    to_field = lambda p, A=A: cv2.perspectiveTransform(p.reshape(-1, 1, 2), A).reshape(-1, 2)
                    break
            info = presnapmod.read(presnap_detect(frames[k_pre], times[k_pre]), to_field, frames[k_pre])
        except KeyProblem:
            raise
        except Exception:                           # the extra read is a bonus: never lose the clip over it
            info = None
    tracks = presnapmod.apply(tracks, info, Hs[k_pre], k_pre, unit)
    for t in tracks:                # Full Field Read was trained on positions: its label wins; the pre-snap read only splits WR/Slot
        c = t["cls"].most_common(1)[0][0]
        if c in ROLE_OF and t["cls"][c] >= 0.5 * sum(t["cls"].values()):
            r = ROLE_OF[c]
            js, n = t["sides"].most_common(1)[0]
            if js != "x" and n >= 0.7 * sum(t["sides"].values()) and js != ("d" if r == "DEF" else "o"):
                # his jersey says the other team: trust the jersey. A "DB" in the offense's color is the receiver he lines up on.
                r = "DEF" if js == "d" else ("WR" if c == "db" else t.get("role") if t.get("role") in ("WR", "Slot", "TE", "RB") else None)
                t["side"] = js
                if r is None:
                    t.pop("role", None)
                    continue
            t["role"] = "Slot" if r == "WR" and t.get("role") == "Slot" else r
            t["side"] = "d" if r == "DEF" else "o"
    MODE["player_only"] = not any(c in OFF | DEF for d in dets for c in [x["c"] for x in d])
    if MODE["player_only"]:         # positions come from the alignment in measure(), teams from jersey color
        for t in tracks:
            t.pop("role", None)
            t["side"] = t["sides"].most_common(1)[0][0]
    if info:
        pre.update({x: info[x] for x in ("view", "splits", "personnel", "box", "deep", "shell", "fixed")})
    if (MODE["player_only"] and sum(1 for t in tracks if t["p"][0][0] <= k_pre + 1) >= 12) or info and sum(1 for t in tracks if t.get("role")) >= 6:     # good read: role-less trails starting after the snap are pieces
        tracks = [t for t in tracks if t["p"][0][0] <= k_pre + 1 or t.get("catcher")]
    for t in tracks:
        t["p"] = smooth(t["p"])
    MODE["teams_from_catch"] = False
    cat = [t for t in tracks if t.get("catcher")]
    if cat and (MODE["unsup"] or MODE["player_only"]):
        c0 = cat[0]
        seen_wide = len(c0.get("fromTight") or ()) < len(c0["p"])       # his own Wide trail says which jersey he wears
        if seen_wide and c0["sides"].most_common(1)[0][0] == "d":
            swap = {"o": "d", "d": "o"}
            for t in tracks:                        # his jersey color was filed as the defense: swap the teams
                t["side"] = swap.get(t["side"], t["side"])
                t["sides"] = Counter({swap.get(kk, kk): v for kk, v in t["sides"].items()})
        MODE["teams_from_catch"] = seen_wide
    fld = measure(frames, dets, Hs, times, tracks, k_pre, k_snap)
    for t in tracks:                    # the ball carrier after a catch is on offense, whatever his trail's colors said
        if t.get("catcher"):
            t["side"] = "o"
    if fld.get("ok"):
        k0 = k_snap if k_snap is not None else k_pre
        tracks = [t for t in tracks if t.get("catcher") or -21.5 <= float(np.median([f[1] for f in t["f"]])) <= 34.8]     # on the field only
        tracks = presnapmod.tidy(tracks, k0)
        pre.update(presnapmod.formation(tracks, k0, fld["dir"], fld["los"]))
        presnapmod.cover(tracks, k0)
        presnapmod.routes(tracks, k0, fld["dir"], fld["los"])
        try:
            line = olinemod.measure(tracks, k0, times, fld["dir"], fld["los"], pre, k_snap is not None)
        except Exception:                           # line numbers are a bonus: never lose the clip over them
            line = None
    if not fld.get("ok"):
        line = None
    out_tracks = []
    for t in tracks:
        cls = [c for c, _ in t["cls"].most_common() if c in OFF | DEF]
        o = {"id": t["id"], "side": t["side"], "cls": cls[0] if cls else "",
             "p": [[q[0], round(q[1], 1), round(q[2], 1)] for q in t["p"]]}
        if fld.get("ok"):
            o["f"] = [[round(f[0], 2), round(f[1], 2)] for f in t["f"]]
            o["mph"], o["deep"], o["top"] = t["mph"], t["deep"], t["top"]
        if t.get("catcher"):
            o["catcher"] = True
        if t.get("num"):
            o["num"] = t["num"]
        if t.get("fromTight"):
            o["fromTight"] = sorted(t["fromTight"])
        for x in ("role", "route", "cover", "sepSnap", "dpos", "reid"):
            if x in t:
                o[x] = t[x]
        out_tracks.append(o)
    h, w = frames[0].shape[:2]
    out = {
        "v": 2, "model": MODEL, "W": w, "H": h, "t": times,
        "Hs": [[round(float(x), 6) for x in H.flatten()[:8]] for H in Hs],
        "snap": times[k_snap] if k_snap is not None else None, "snapK": k_snap, "snapFrom": "clip" if snap not in (None, "") else ("motion" if k_snap is not None else None),
        "preK": k_pre, "preDets": [[round(d["x"], 1), round(d["y"], 1), round(d["w"], 1), round(d["h"], 1), d["c"], round(d["p"], 2)] for d in dets[k_pre]],
        "pre": pre, "oline": line, "tracks": out_tracks, "field": fld, "unit": round(unit, 1), "camFails": fails,
        "calls": len(frames) + 4 * TILES["frames"], "secs": round(time.time() - t0, 1), "teamColors": model is not None, "teamFrom": MODE.get("team_from"), "reid": REID.get("rejoined", 0),
        "catchK": catch_k, "numbered": NUMBERS["named"], "catcherFrom": catch_how, "tileFrames": TILES["frames"], "tileAdded": TILES["added"], "followed": sum(len(t.get("coast") or ()) for t in tracks),
    }
    try:
        out["card"] = cardmod.make(frames, out)     # top-down field picture for the play card
    except Exception:                               # the card is a bonus: never lose the clip over it
        out["card"] = None
    return out
