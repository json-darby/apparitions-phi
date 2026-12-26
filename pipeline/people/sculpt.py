"""The planes of a head, cut the way a sculptor blocks one in: by hand, at the places every face turns (brow, socket, cheekbone, nose, jaw, chin),
with straight edges between them. One drawing in the head's own map fits everybody; each person's planes then face the way their own head does.
Run after headmap.py: sculpt.py [picture.png]. Rewrites label and face in planes.npz; repal.py then turns every built person's planes."""
import os, sys
import cv2, numpy as np
from scipy.spatial import Delaunay, cKDTree
import headmap, skin
W, S = skin.WORK, headmap.S
# millimetres on the standard head. On the middle line: height. Then half a face: out from the middle, height. Then the side and back: how far back, height
MIDDLE = [1470, 1444, 1418, 1399, 1377, 1363, 1352, 1343.5, 1334, 1322, 1309, 1297, 1284]
FACE = [(17, 1466), (36, 1457), (52, 1441), (15, 1441), (31, 1440), (45, 1427), (59, 1425), (9, 1417), (23, 1422), (40, 1420), (53, 1410), (62, 1405),
        (12, 1398), (17, 1386.5), (31, 1385), (47, 1392), (31, 1407.5), (6, 1384), (8.5, 1369), (18.5, 1356), (10.5, 1351), (23, 1371), (37, 1371), (50, 1379), (62, 1387),
        (27, 1351), (42, 1354), (54, 1361), (63, 1368), (13, 1342.5), (26, 1334), (37, 1337), (50, 1341), (13, 1322.5), (26, 1319), (39, 1318), (15, 1309), (13, 1297), (27, 1304)]
SIDE = [(-66, 1448), (-55, 1408), (-48, 1382), (-52, 1352), (-55, 1330), (-52, 1312), (-62, 1300), (-34, 1430), (-30, 1322), (-30, 1465), (8, 1432), (12, 1398), (10, 1335), (20, 1470), (52, 1400), (45, 1335)]
BACK = [(-55, 1491), (0, 1495), (48, 1478), (84, 1410), (66, 1335), (50, 1305)]


def points():
    P = np.load(f"{W}/std.npz")["co"]; q = np.load(f"{W}/planes.npz"); V = P[np.unique(q["T"][q["use"]])]; V = V[(V[:, 2] > 1.27) & (np.linalg.norm(V - headmap.MID, axis=1) > .05)]; out = []
    front = V[V[:, 1] < -.03]; rim = lambda A, d, w: A[np.argmin(d + w)]
    for z in MIDDLE: z = z / 1000; k = front[np.argmin(np.hypot(front[:, 0], front[:, 2] - z) - .1 * -front[:, 1] * 0)]; out.append((0, k[1], z))
    for x, z in FACE: x, z = x / 1000, z / 1000; d = np.hypot(front[:, 0] - x, front[:, 2] - z); n = np.flatnonzero(d < max(.004, d.min() + .0015)); k = front[n[np.argmin(front[n, 1])]]; out.append((x, k[1], z))
    half = V[V[:, 0] > .02]
    for y, z in SIDE: y, z = y / 1000, z / 1000; d = np.hypot(half[:, 1] - y, half[:, 2] - z); n = np.flatnonzero(d < max(.006, d.min() + .002)); k = half[n[np.argmax(half[n, 0])]]; out.append((k[0], y, z))
    for y, z in BACK: out.append((0, y / 1000, z / 1000))
    return np.array(out)


def main():
    Q = points(); uv = headmap.unwrap(Q); m = np.isclose(Q[:, 0], 0); uv[m, 0] = np.where(Q[m, 1] < 0, .5, 1.); n = len(uv)
    top = np.array([[.5, 1.0], [.75, 1.0], [1., 1.0], [.5, 0.], [.75, 0.], [1., 0.]]); pts = np.r_[uv, top]; tri = Delaunay(pts * [1., 1.]).simplices
    on = lambda i, v: np.isclose(pts[i, 0], v); K = len(tri); own = np.arange(K); other = own + K
    for t, (a, b, c) in enumerate(tri):
        if any(on(i, v) and on(j, v) for i, j in ((a, b), (b, c), (c, a)) for v in (.5, 1.)): other[t] = own[t]  # a plane on the middle line is one plane, never two halves
    ids = np.unique(np.r_[own, other]); new = np.full(2 * K, -1); new[ids] = np.arange(len(ids)); print("PLANES", len(ids)); assert len(ids) < 250
    lab = np.full((S, S), 0, "i4"); y, x = np.mgrid[0:S, 0:S]; u, v = (x + .5) / S, (y + .5) / S; f = Delaunay(pts); s = f.find_simplex(np.stack([np.where(u < .5, 1 - u, u), v], -1).reshape(-1, 2)).reshape(S, S)
    same = {tuple(sorted(t)): i for i, t in enumerate(tri)}; turn = np.array([same[tuple(sorted(t))] for t in f.simplices]); s = turn[np.maximum(s, 0)]; lab = np.where(u < .5, new[other[s]], new[own[s]]).astype("i4")
    q = dict(np.load(f"{W}/planes.npz")); mu = q["uv"][q["T"]]; c = mu.mean(1); px = np.clip((c * S).astype(int), 0, S - 1); face = np.where(q["face"] >= 0, lab[px[:, 1], px[:, 0]], -1)
    q["label"], q["face"] = lab, face.astype("i8"); np.savez_compressed(f"{W}/planes.npz", **q)
    im = np.random.default_rng(3).integers(60, 255, (len(ids), 3))[lab].astype("u1")[::-1].copy(); cv2.imwrite(sys.argv[1] if len(sys.argv) > 1 else f"{W}/planes.png", im)
    cnt = np.bincount(face[face >= 0], minlength=len(ids)); print("without skin under them", int((cnt == 0).sum()))


if __name__ == "__main__": main()
