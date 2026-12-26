"""Measure a portrait and solve for the face. fit.py name [name...]; needs out/fit-<name>.png and .npz from fit_shot.py.
Every portrait is one of our own invented people (AI-made); never point this at a photograph of a real person."""
import glob, gzip, json, os, sys
import cv2, mediapipe as mp, numpy as np
from scipy.optimize import lsq_linear
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE, "..", "work", "people"); T = os.path.join(W, "blender/extensions/blender_org/mpfb/data/targets"); STORE = os.path.join(HERE, "faces.json")
from mediapipe.tasks.python import BaseOptions, vision

BEARDED = {"theo"}
mesh = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_buffer=open(os.path.join(W, "../models/face_landmarker.task"), "rb").read()), num_faces=1, min_face_detection_confidence=.2))


def marks(path):
    i = cv2.imread(path); got = _marks(i, path); q = got[0]
    if path.endswith("turn.png") and "clay-" not in path and q[1, 0] > (q[33, 0] + q[263, 0]) / 2: i = i[:, ::-1].copy(); got = _marks(i, path)  # whoever turned the other way is read in the mirror, so there is only one kind of turned picture
    return got


def _marks(i, path):
    r = mesh.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(i, cv2.COLOR_BGR2RGB))); assert r.face_landmarks, f"no face found in {path}"
    h, w = i.shape[:2]; return np.array([[q.x * w, q.y * h, q.z * w] for q in r.face_landmarks[0]]), i


def shapes():
    out = {}
    for d in ("head", "nose", "eyes", "eyebrows", "mouth", "chin", "cheek"):
        for f in sorted(glob.glob(f"{T}/{d}/*.target.gz")):
            n = os.path.basename(f)[:-10]
            if n.startswith("r-") or any(q in n for q in ("trans-in", "trans-out", "age", "head-trans", "head-angle", "eyefold-concave", "pushed")) and "eye-trans" not in n: continue
            names = [f"{d}/{n}"] + ([f"{d}/r-{n[2:]}"] if n.startswith("l-") else []); D = []
            for m in names:
                for l in gzip.open(f"{T}/{m}.target.gz", "rt"):
                    if l[0] not in "#\n": a = l.split(); D.append((int(a[0]), float(a[1]), float(a[2]), float(a[3])))
            out["|".join(names)] = D
    return out


def main(names):
    lib = shapes(); store = json.load(open(STORE)) if os.path.exists(STORE) else {}
    for n in names:
        d = np.load(f"{W}/out/fit-{n}.npz"); co, S, z0, sc = d["co"], float(d["S"]), float(d["z"]), float(d["scale"]); A, _ = marks(f"{W}/out/fit-{n}.png"); B, pic = marks(os.path.join(HERE, "..", "..", "generated", "portraits", n, "neutral.png")); h = 512
        X = np.c_[(A[:, 0] / h - .5) * S, z0 - (A[:, 1] / h - .5) * S]; front = d["body"][co[d["body"], 1] < -.02 * sc]; F = co[front]; dist = ((F[None][:, :, [0, 2]] - X[:, None]) ** 2).sum(2) + (F[:, 1][None] - F[:, 1].min()) ** 2 * .02; k = np.argsort(dist, 1)[:, :3]; w = 1 / (np.take_along_axis(dist, k, 1) + 1e-7); w /= w.sum(1, keepdims=True); idx = front[k]
        keys = list(lib); M = np.zeros((len(keys), 478, 2)); at = {int(v): [] for v in np.unique(idx)}
        for i in range(478):
            for j in range(3): at[int(idx[i, j])].append((i, w[i, j]))
        for q, key in enumerate(keys):
            for v, dx, dy, dz in lib[key]:
                for i, g in at.get(v, ()): M[q, i] += g * np.array([dx, dy]) * .1 * sc
        imp = np.full(478, .5); con = lambda c: sorted({i for e in c for i in (e.start, e.end)}); fm = vision.FaceLandmarksConnections
        for c, g in ((fm.FACE_LANDMARKS_LIPS, 2.2), (fm.FACE_LANDMARKS_LEFT_EYE, 2.2), (fm.FACE_LANDMARKS_RIGHT_EYE, 2.2), (fm.FACE_LANDMARKS_LEFT_EYEBROW, 1.2), (fm.FACE_LANDMARKS_RIGHT_EYEBROW, 1.2), (fm.FACE_LANDMARKS_FACE_OVAL, 1.3)): imp[con(c)] = g
        imp[[1, 2, 98, 327, 94, 48, 278, 64, 294, 168, 6, 197, 195, 5, 4]] = 2.2; oval = con(fm.FACE_LANDMARKS_FACE_OVAL); bearded = n in BEARDED
        if bearded: imp[[i for i in oval if B[i, 1] > B[1, 1]] + [152, 175, 199, 200, 18, 83, 313, 171, 396, 148, 377, 176, 400]] = .04  # the edge of a beard is not the edge of a chin
        P = np.c_[B[:, 0], -B[:, 1]]; s0 = np.zeros(len(keys))
        prior = store.get(n, {}).get("raw", {}); s0 = np.array([prior.get(k, 0) for k in keys]); s = s0.copy()
        for _ in range(12):
            Y = X + np.tensordot(s - s0, M, 1); a = P - np.average(P, 0, imp); b = Y - np.average(Y, 0, imp); U = np.linalg.svd((a * imp[:, None]).T @ b); R = U[0] @ U[2]; g = a @ R; g *= (imp[:, None] * g * b).sum() / (imp[:, None] * g * g).sum(); goal = g + np.average(Y, 0, imp); G = (M * imp[None, :, None]).reshape(len(keys), -1).T; y = ((goal - X + np.tensordot(s0, M, 1)) * imp[:, None]).ravel(); lam = .0095 if bearded else .0030
            s = lsq_linear(np.r_[G, np.eye(len(keys)) * lam * np.sqrt(478) / 8], np.r_[y, np.zeros(len(keys))], (0, .55 if bearded else .85)).x
        e0, e1 = (np.sqrt(((v - goal) ** 2).sum(1)) * 1000 for v in (X, X + np.tensordot(s - s0, M, 1))); raw = {k: round(float(v), 4) for k, v in zip(keys, s) if v > .015}
        np.savez(f"{W}/out/marks-{n}.npz", idx=idx, w=w, px=B)
        cheek = np.median(pic[[tuple(np.clip(B[i, 1::-1].astype(int), 0, 9999)) for i in (50, 280, 205, 425, 117, 346)][0][0] - 8:][:16, int(B[50, 0]) - 8:int(B[50, 0]) + 8].reshape(-1, 3), 0)[::-1]
        store[n] = dict(raw=raw, shape=[(m, v) for k, v in raw.items() for m in k.split("|")], cheek=[int(c) for c in cheek]); print("FIT", n, "average miss before", e0.mean().round(2), "mm, expected after", e1.mean().round(2), "mm, sliders used", len(raw), "cheek", cheek)
    json.dump(store, open(STORE, "w"), indent=1)


if __name__ == "__main__": main(sys.argv[1:])
