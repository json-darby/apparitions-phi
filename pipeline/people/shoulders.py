"""Arms hang down nearly all the time, so the shoulder is shaped with the arm lowered, then carried back to the pose the body is built in.
Without this, sleeves and the round of the shoulder stick out like puffed sleeves."""
import numpy as np
H = np.array([-.60, -.24, -.14, -.10, -.08, -.06, -.04, -.02, 0, .02, .04, .06, .08])
R = np.array([.043, .043, .043, .043, .043, .044, .044, .043, .040, .033, .022, .006, -.018])  # how far out the skin goes, from the line of the hanging arm


def _down(J, c, deg=8):
    A, E = np.array(J["l-shoulder"]) * [c, 1, 1], np.array(J["l-elbow"]) * [c, 1, 1]; u = (E - A) / np.linalg.norm(E - A); t = np.radians(deg); d = np.array([c * np.sin(t), 0, -np.cos(t)]); v = np.cross(u, d); s2 = v @ v
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return A, np.eye(3) + K + K @ K * ((1 - u @ d) / s2), np.tan(t)


def soft(r, lim):
    a = lim * .72; b = np.maximum(lim - a, 1e-4); return np.where(r > a, a + b * (1 - np.exp(-(r - a) / b)), r)


def shape(V, bones, J, k, wide, extra):
    """V: corners as pack() makes them. wide: how broad this person's arm is, 1 for a slim woman. extra: cloth thickness"""
    V = V.copy(); P = V[:, :3].astype("f8"); moved = np.zeros(len(V))
    for side, c in (("_l", 1), ("_r", -1)):
        own = np.array([b.endswith(side) and not b.startswith(("thigh", "calf", "foot", "ball", "clavicle")) for b in bones]); fore = np.array([own[i] and not b.startswith("upperarm") for i, b in enumerate(bones)]); A, M, tn = _down(J, c); w = (V[:, 19:23] * own[V[:, 15:19].astype(int)]).sum(1); B = (1 - w)[:, None, None] * np.eye(3) + w[:, None, None] * M; X = P - A; Q = np.einsum("nij,nj->ni", B, X); h = np.where((V[:, 19:23] * fore[V[:, 15:19].astype(int)]).sum(1) > .35, -1, Q[:, 2] / k)  # never the forearm or the hand
       
        x, y = c * Q[:, 0] - tn * -Q[:, 2], Q[:, 1]; lim = np.interp(h - extra, H, R) * wide * k + extra; near = (c * P[:, 0] > 0) & (h < .10 + extra) & (h > -.215) & (w > .02); x1 = x.copy()
        out = near & (x > 0); x1[out] = np.where(lim[out] > .01, soft(x[out], np.maximum(lim[out], .01)), np.minimum(x[out], lim[out]))
        arm = np.clip((-.05 - h) / .06, 0, 1) * np.clip((w - .6) / .3, 0, 1) * near; r = np.hypot(x1, y); r1 = soft(r, np.maximum(lim, .02) * 1.08); g = 1 + arm * (r1 / np.maximum(r, 1e-6) - 1); x1, y1 = np.where(arm > 0, x1 * g, x1), np.where(arm > 0, y * g, y)
        # the side of the chest is not an arm: low down, only what truly moves with the arm is shaped
        Q1 = Q.copy(); Q1[:, 0] = c * (x1 + tn * -Q[:, 2]); Q1[:, 1] = y1; fade = np.clip((h + .215) / .09, 0, 1); fade = (fade * fade * (3 - 2 * fade) * np.maximum(np.clip((h + .12) / .05, 0, 1), np.clip((w - .05) / .25, 0, 1)) * np.clip((.10 + extra - h) / .025, 0, 1))[:, None]; Q1 = Q + (Q1 - Q) * fade; d = near & (np.abs(Q1 - Q).max(1) > 1e-5); P[d] = A + np.linalg.solve(B[d], Q1[d][:, :, None])[:, :, 0]; moved = np.maximum(moved, np.linalg.norm(P - V[:, :3], axis=1))
    T = P.reshape(-1, 3, 3); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); a = np.linalg.norm(n, axis=1, keepdims=True); f = n / np.maximum(a, 1e-12); hit = moved > .0015; near = np.repeat(hit.reshape(-1, 3).any(1), 3)
    _, i = np.unique(V[:, :3].round(5), axis=0, return_inverse=True); i = i.ravel(); at = np.zeros(i.max() + 1, bool); at[i[near]] = True; soft_ = at[i]; N = np.zeros((i.max() + 1, 3)); np.add.at(N, i, np.repeat(n, 3, 0)); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    flip = np.sign((np.repeat(f, 3, 0) * V[:, 6:9]).sum(1))[:, None]; flip[flip == 0] = 1; new = N[i]; s2 = np.sign((new * V[:, 3:6]).sum(1))[:, None]; s2[s2 == 0] = 1; turn = np.zeros(i.max() + 1); np.add.at(turn, i, s2.ravel()); s2 = np.where(turn[i] < 0, -1, 1)[:, None]
    V[:, :3] = P; V[soft_, 3:6] = (new * s2)[soft_];  # one point, one normal, whichever triangle asks: anything pushed along it later moves as one piece
    V[near, 6:9] = (np.repeat(f, 3, 0) * flip)[near]; return V
