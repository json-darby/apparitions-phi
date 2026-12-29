"""a body turned as flesh turns: the shapes flesh_learn.py found, mixed by where the arms point and how far the elbows bend. NumPy only, so Blender can use it too"""
import os, numpy as np
W = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../work/people")) + "/"
HELD = {}
def ready(n): return not os.environ.get("NOFLESH") and os.path.exists(f"{W}flesh-{n}.npz") and "right" in np.load(f"{W}flesh-{n}.npz").files
def load(n):
    if n not in HELD: HELD[n] = dict(np.load(f"{W}flesh-{n}.npz"))
    return HELD[n]
def share(F, u, g):
    """u: where the upper arm points, x outwards. g: the bend of the elbow in degrees -> one share a shape"""
    q = np.exp(-(np.arccos(np.clip(F["C"] @ (u / np.linalg.norm(u)), -1, 1)) / float(F["s"])) ** 2); B = F["bend"]; g = min(max(g, 0), B[-1]); return np.r_[q / q.sum(), [np.interp(g, B, np.eye(len(B))[i]) for i in range(1, len(B))]]
def spread(I, W4, names, H, P):
    """each arm bone's hold on a point shared out along the arm (fleshon.split): 60, 61 the upper arm without its twist, 62, 63 the forearm without the hand's"""
    n = len(I); A = np.zeros((n, 64)); np.add.at(A, (np.arange(n)[:, None], np.asarray(I).astype(int)), W4); A /= np.maximum(A.sum(1, keepdims=True), 1e-9)
    for e, s in enumerate("lr"):
        for b, nx, v, lo, hi in (("upperarm", "lowerarm", 60, .10, .92), ("lowerarm", "hand", 62, .02, .60)):
            a, z = np.asarray(H[names.index(f"{b}_{s}")], "f8"), np.asarray(H[names.index(f"{nx}_{s}")], "f8"); u = z - a; t = np.clip((((P - a) @ u) / (u @ u) - lo) / (hi - lo), 0, 1); i = names.index(f"{b}_{s}"); free = A[:, i] * (1 - t); A[:, v + e] += free; A[:, i] -= free
    o = np.argsort(-A, 1)[:, :4]; w = np.take_along_axis(A, o, 1); return o, w / w.sum(1, keepdims=True)
def pose(n, D, Q, T):
    """Q, T: the turns and shifts of our bones -> the shares of the shapes (left, right), and the turns and shifts with the four bones that spread the twist"""
    import drape as d
    F, nm, H = load(n), list(D["names"]), D["head"].astype("f8"); Q2, T2 = np.zeros((64, 4)), np.zeros((64, 3)); Q2[:, 3] = 1; Q2[:len(Q)] = Q; T2[:len(T)] = T; chest = Q[nm.index("spine_03")]; w = []
    for e, (s, g) in enumerate((("l", 1), ("r", -1))):
        a, b, h, c = (nm.index(f"{x}_{s}") for x in ("upperarm", "lowerarm", "hand", "clavicle")); u0, f0 = H[b] - H[a], H[h] - H[b]; u1, f1 = d.qrot(Q[a], u0), d.qrot(Q[b], f0); u = d.qrot(d.qinv(chest), u1); bend = np.degrees(np.arccos(np.clip(d.unit(u1) @ d.unit(f1), -1, 1))); w.append(share(F, u * [g, 1, 1], bend))
        q = d.qmul(d.between(d.qrot(Q[c], u0), u1), Q[c]); Q2[60 + e] = q; T2[60 + e] = T[a] + d.qrot(Q[a], H[a]) - d.qrot(q, H[a]); Q2[62 + e] = Q[b]; T2[62 + e] = T[b]
    return w, Q2, T2
def moves(n, w): F = load(n); return np.tensordot(w[0], F["left"].astype("f8"), 1) + np.tensordot(w[1], F["right"].astype("f8"), 1)
def body(n, D, Q, T, base=None, use=None):
    """-> the skin in that pose, and what it is before it is turned. base, use: other points in place of those of the skin (with proper things worn), and which"""
    import drape as d
    F = load(n); use = slice(None) if use is None else use; w, Q2, T2 = pose(n, D, Q, T); P = (D["bP"].astype("f8")[use] if base is None else base) + moves(n, w)[use]; return d.go(P, *d.screw(F["I"][use], F["W"][use], Q2, T2)), P
