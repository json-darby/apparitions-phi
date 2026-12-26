"""Where a solved head sits in its own portraits, so skin, brows and hairline are all read through the camera that solved the shape (never through the
face finder's idea of our own mesh). view(name, "front"|"turn") -> head points, their places in the picture, which way they face, the picture"""
import json, os
import cv2, numpy as np
from scipy.optimize import least_squares
import face3d, face3d_field, fit
PIC = dict(front="neutral", turn="turn")


def solved(n): return face3d_field.has(n) and os.path.exists(f"{fit.W}/out/clay-{n}-n.npz")


def view(n, v="front"):
    d = np.load(f"{fit.W}/out/clay-{n}-n.npz"); co = d["co"].astype("f8"); face3d.X0 = d["t"]; S = np.nan_to_num(np.load(f"{fit.W}/std.npz")["co"]).astype("f8"); f = os.path.join(fit.HERE, "..", "..", "generated", "portraits", n, PIC[v] + ".png")
    B, img = fit.marks(f); B = B[:, :2]; m = face3d.spots(S, B); L = list(m); X = np.stack([(co[m[l][0]] * np.array(m[l][1])[:, None]).sum(0) for l in L]); g = np.array([m[l][2 if v == "front" else 3] for l in L])[:, None]
    a = 0 if v == "front" else -np.radians(24); e = B[[33, 263]]; q = least_squares(lambda q: ((face3d.project(X, q) - B[L]) * g).ravel(), np.r_[0, 0, a, B.mean(0), np.log(np.linalg.norm(e[1] - e[0]) / (.09 if v == "front" else .078) * 1.5)], x_scale=[.1, .1, .1, 40, 40, .1], loss="soft_l1", f_scale=3.).x
    r = face3d.rot(q[:3]); px = face3d.project(co, q); eye = np.array([0, -1.5, 0]); Y = (co - face3d.X0) @ r.T; no = d["no"].astype("f8") @ r.T; look = Y - eye; look /= np.linalg.norm(look, axis=1)[:, None]
    miss = np.linalg.norm(face3d.project(X, q) - B[L], axis=1); print("PLACE", n, v, "turn %.1f, typical miss %.1f px" % (np.degrees(q[2]), np.median(miss))); return dict(B=B, co=co, S=S, px=px, face=-(no * look).sum(1), deep=Y[:, 1], cam=q, img=img, body=d["body"], scale=float(d["scale"]), unit=np.exp(q[5]) / 1.5 / 1000)
