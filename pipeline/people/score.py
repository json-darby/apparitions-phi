"""How true each face is, in millimetres. Reads pictures of people taken in the game itself, finds the same 478 points on them as on
the portrait they were measured from, lays one over the other and says how far apart they are, feature by feature.
score.py folder prefix name...   For people without a portrait: how different they are from their nearest neighbour (never a twin)."""
import os, sys
import cv2, numpy as np, fit
from mediapipe.tasks.python import vision
C = vision.FaceLandmarksConnections; con = lambda *c: sorted({i for e in c for q in e for i in (q.start, q.end)})
PART = dict(lips=con(C.FACE_LANDMARKS_LIPS), nose=[1, 2, 4, 5, 6, 19, 48, 64, 94, 97, 98, 115, 129, 168, 195, 197, 220, 240, 278, 294, 326, 327, 344, 358, 440, 460], eyes=con(C.FACE_LANDMARKS_LEFT_EYE, C.FACE_LANDMARKS_RIGHT_EYE), brows=con(C.FACE_LANDMARKS_LEFT_EYEBROW, C.FACE_LANDMARKS_RIGHT_EYEBROW), outline=con(C.FACE_LANDMARKS_FACE_OVAL))
KEY = sorted(set(sum(PART.values(), [])))


def points(f): return fit.marks(f)[0][:, :2]


def lay(A, B):
    """B moved, turned and sized to sit on A"""
    a, b = A[KEY], B[KEY]; ma, mb = a.mean(0), b.mean(0); U, S, V = np.linalg.svd((a - ma).T @ (b - mb)); R = U @ np.diag([1, np.sign(np.linalg.det(U @ V))]) @ V; s = S.sum() / ((b - mb) ** 2).sum(); return (B - mb) @ R.T * s + ma


def mm(P): return 118.0 / np.linalg.norm(P[10] - P[152]) * 1.55  # a face from the top of the forehead to the chin is about 183 mm in the picture's own scale


if __name__ == "__main__":
    D, pre, names = sys.argv[1], sys.argv[2], sys.argv[3:]; got = {}
    for n in names:
        try: got[n] = points(f"{D}/{pre}{n}.png")
        except AssertionError: print(n.ljust(9), "NO FACE FOUND")
    for n, P in got.items():
        f = os.path.join(fit.HERE, "..", "..", "generated", "portraits", n, "neutral.png")
        if os.path.exists(f): Q = points(f); e = np.linalg.norm(lay(Q, P) - Q, axis=1) * mm(Q); print(n.ljust(9), "off by mm:", "  ".join(f"{k} {e[i].mean():.1f}" for k, i in PART.items()), "  worst lips/nose", round(float(max(e[PART["lips"]].max(), e[PART["nose"]].max())), 1))
        else:
            near = min(((np.linalg.norm(lay(P, Q) - P, axis=1)[KEY].mean() * mm(P), m) for m, Q in got.items() if m != n), default=(0, "-")); print(n.ljust(9), f"nearest to {near[1]}: {near[0]:.1f} mm apart")
