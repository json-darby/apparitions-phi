"""Pull a face on to its portrait. The sliders get within a few millimetres; this measures what is left, on pictures taken in the game
itself, and moves the skin by exactly that, smoothly, the same on both sides. Run it again after a rebuild and it corrects what is still off.
true.py folder prefix name...   Writes true.npz: for each measured person, how far every point of the head goes (body-maker units)."""
import json, os, sys
import numpy as np
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "work", "people"); STORE = os.path.join(W, "true.npz"); BEARDED = {"theo"}; EYES = 1.06;  # eyes are drawn a touch larger than life: a face made of planes reads smaller than a photograph
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
_got = {}


def field(mix, features_only=()):
    """the pushes of several measured people, mixed"""
    if not os.path.exists(STORE): return 0
    if not _got: d = np.load(STORE); _got.update({k: d[k] for k in d.files}); _got["std"] = np.load(f"{W}/std.npz")["co"]
    S = _got["std"]; near = (ss(1.318, 1.330, S[:, 2]) * ss(1.436, 1.424, S[:, 2]) * ss(.062, .050, np.abs(S[:, 0])))[:, None]  # a man's eyes, nose and lips, and nothing of his jaw
    return sum((_got[n] * w * (near if n in features_only else 1) for n, w in mix if n in _got), np.zeros((len(S), 3), "f"))


if __name__ == "__main__":
    import score
    D, pre, names = sys.argv[1], sys.argv[2], sys.argv[3:]; old = dict(np.load(STORE)) if os.path.exists(STORE) else {}; S = np.load(f"{W}/std.npz")["co"]; front = (ss(-.018, -.062, S[:, 1]) * ss(1.262, 1.296, S[:, 2]))[:, None]
    for n in names:
        A = score.points(f"{D}/{pre}{n}.png"); B = score.points(os.path.join(score.fit.HERE, "..", "..", "generated", "portraits", n, "neutral.png")); m = np.load(f"{W}/out/marks-{n}.npz"); sc = json.load(open(f"{W}/out/{n}.json"))["person"]["scale"]; co = np.load(f"{W}/out/{n}-co.npy") / sc
        X = (co[m["idx"]] * m["w"][..., None]).sum(1)[:, [0, 2]] * [1, -1]; B = score.lay(A, B); B = B.copy()
        for side in (score.C.FACE_LANDMARKS_LEFT_EYE, score.C.FACE_LANDMARKS_RIGHT_EYE): i = score.con(side); B[i] = B[i].mean(0) + (B[i] - B[i].mean(0)) * [EYES, 1 + (EYES - 1) * .6]
        T = np.r_[A, B]; a, b = X[score.KEY], A[score.KEY]; ma, mb = a.mean(0), b.mean(0); U, s, V = np.linalg.svd((a - ma).T @ (b - mb)); R = U @ V; k = s.sum() / ((b - mb) ** 2).sum(); A, B = ((q - mb) @ R.T * k + ma for q in (A, B))
        r = B - A; twin = np.argmin(((X[:, None] * [-1, 1] - X[None]) ** 2).sum(2), 1); r = (r + r[twin] * [-1, 1]) / 2; mm = 1000 * sc; g = np.ones(len(X)); oval = score.con(score.C.FACE_LANDMARKS_FACE_OVAL); top = [i for i in oval if X[i, 1] < X[168, 1]]; g[oval] = .75; g[top] = .15
        if n in BEARDED: g[[i for i in range(478) if X[i, 1] > X[17, 1] + .004]] = .1  # the edge of a beard is not the edge of a chin
        r *= g[:, None]; L = np.linalg.norm(r, axis=1); r *= np.minimum(1, .009 / np.maximum(L, 1e-9))[:, None]
        sig = .0075; K = np.exp(-((X[:, None] - X[None]) ** 2).sum(2) / (2 * sig ** 2)); c = np.linalg.solve(K + .30 * np.eye(len(X)), r); P = co[:, [0, 2]] * [1, -1]; hd = np.flatnonzero(front[:, 0] > 0); f = np.zeros((len(co), 3), "f"); d = np.exp(-((P[hd][:, None] - X[None]) ** 2).sum(2) / (2 * sig ** 2)) @ c
        f[hd, 0], f[hd, 2] = d[:, 0], -d[:, 1]; f *= front; was = old.get(n, 0); old[n] = (was + f).astype("f"); print("TRUE", n.ljust(6), "off before, mm:", "  ".join(f"{q} {np.linalg.norm((B - A)[i], axis=1).mean() * mm:.1f}" for q, i in score.PART.items()), " moved up to", round(float(np.linalg.norm(f, axis=1).max() * mm), 1), "mm")
    np.savez_compressed(STORE, **old)
