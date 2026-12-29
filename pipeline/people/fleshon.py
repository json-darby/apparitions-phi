"""flesh.py laid on one of our own people: for each arm place, elbow bend and leg place, what our skin must add so that it lies as a real body's does.
  python fleshon.py kaew        -> work/people/flesh-kaew.npz and the numbers"""
import sys, numpy as np, flesh, drape as d, realbody as rb
from flesh import qm, qr, qi
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
U = lambda v: v / np.linalg.norm(v); TO = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1); OURS = rb.TURN  # our axes -> the model's, and back in metres
MAN = flesh.Man(); at = MAN.at
_J0 = MAN.joints({}); _CH = {}
def chain(e):
    """from the collarbone to the wrist and nothing else, so that a pose is found in a moment"""
    if e in _CH: return _CH[e]
    j, L = at[f"{e}_wrist"], []
    while j != MAN.par[at[f"{e}_clavicle"]]: L.append(j); j = MAN.par[j]
    L = L[::-1]; K = [f"{e}_clavicle_ry", f"{e}_clavicle_rz", f"{e}_uparm_twist", f"{e}_uparm_ry", f"{e}_uparm_rz", f"{e}_elbow_bend"]; R = np.array([[MAN.T[i * 7 + 3 + c][[MAN.pn[k] for k in K]] for c in range(3)] for i in L]); _CH[e] = (L, K, R, j); return _CH[e]
def arm(want, x0=None):
    """want: {side: (upper arm, forearm, collarbone turn or None)} in the model's axes -> its joint controls"""
    out = {}
    for s, (u, f, cl) in want.items():
        L, K, R, root = chain(s); c0 = U(_J0[1][at[f"{s}_uparm"]] - _J0[1][at[f"{s}_clavicle"]]); c1 = c0 if cl is None else qr(cl, c0); ik = [L.index(at[f"{s}_{b}"]) for b in ("clavicle", "uparm", "lowarm", "wrist")]
        def go(x):
            q, p = _J0[0][root], _J0[1][root]; P = []; E = flesh.euler(R @ x)
            for i, e in zip(L, E): p = p + qr(q, MAN.off[i]); q = qm(q, qm(MAN.pre[i], e)); P.append(p)
            return [P[i] for i in ik]
        def miss(x): C, S_, E_, W_ = go(x); return np.r_[(U(S_ - C) - c1) * 1.5, (U(E_ - S_) - u) * 3, (U(W_ - E_) - f) * 2, x * [.02, .02, .05, .02, .02, .01]]
        best = None
        for x in ([0, 0, 0, 0, 0, .4], [0, 0, .8, .4, .4, .8], [0, 0, -.8, .4, .4, .8]):
            r = least_squares(miss, x, method="lm", max_nfev=160); best = r if best is None or r.cost < best.cost else best
            if np.abs(miss(best.x)[:9]).max() < .02 and np.abs(best.x[2]) < 1.2: break
        out.update(dict(zip(K, best.x))); out[f"_{s}"] = np.degrees(np.abs(miss(best.x)[3:9]).max() / 2.5)
    return out
def split(I, W, names, H, P):
    """the arm turns along its length: near the shoulder the skin keeps out of the arm's own twist, near the elbow it has all of it; the forearm likewise from elbow to wrist.
    Bones 60, 61: the upper arm without its twist, left and right. 62, 63: the forearm without the hand's turn. Four a point, as the game draws them"""
    n = len(I); A = np.zeros((n, 64)); np.add.at(A, (np.arange(n)[:, None], I.astype(int)), W); A /= A.sum(1, keepdims=True)
    for e, s in enumerate("lr"):
        for b, nx, v, lo, hi in (("upperarm", "lowerarm", 60, .10, .92), ("lowerarm", "hand", 62, .02, .60)):
            a, z = H[f"{b}_{s}"], H[f"{nx}_{s}"]; u = z - a; t = np.clip((((P - a) @ u) / (u @ u) - lo) / (hi - lo), 0, 1); i = names.index(f"{b}_{s}"); free = A[:, i] * (1 - t); A[:, v + e] += free; A[:, i] -= free
    o = np.argsort(-A, 1)[:, :4]; w = np.take_along_axis(A, o, 1); return o, w / w.sum(1, keepdims=True)
def near(P, N, Q, QN, k=6):
    """for every point of Q the points of P it belongs to: close by, and facing the same way"""
    dd, i = cKDTree(np.c_[P, N * .04]).query(np.c_[Q, QN * .04], k=k); w = 1 / (dd + 1e-4) ** 2; return i, w / w.sum(1, keepdims=True)
class Fit:
    def __init__(s, n):
        D = dict(np.load(f"{d.WORK}/drape-{n}.npz")); s.n = n; s.names = D["names"] = [str(x) for x in D["names"]]; s.D = D; s.H = dict(zip(s.names, D["head"].astype("f8"))); R = np.load(f"{d.WORK}/real-{n}.npz"); s.c = R["x"][:12]; s.P = R["P"].astype("f8"); s.F = R["T"]; s.B = D["bP"].astype("f8"); s.T = D["bT"]; o = lambda q, t: t if (np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]) * (q[t].mean(1) - q.mean(0))).sum() > 0 else t[:, ::-1]; s.F, s.T = o(s.P, s.F), o(s.B, s.T)
        s.shape = MAN.rest + np.tensordot(s.c, MAN.S[:12].astype("f8"), 1); s.k = float(rb.On(n).s); s.limb = float(R["x"][12]); s.I, s.W = split(D["bi"], D["bw"], s.names, s.H, s.B); s.PN, s.BN = d.facing(s.P, s.F), d.facing(s.B, s.T); A = np.zeros((len(s.B), 64)); np.add.at(A, (np.arange(len(s.B))[:, None], s.I), s.W); i, w = near(s.B, s.BN, s.P, s.PN); M = (A[i] * w[..., None]).sum(1); q = np.argsort(-M, 1)[:, :4]; s.mi, s.mw = q, np.take_along_axis(M, q, 1); s.mw /= s.mw.sum(1, keepdims=True)
        u = lambda a, b: U(s.H[b] - s.H[a]); s.x0 = arm({e: (TO(u(f"upperarm_{e}", f"lowerarm_{e}")), TO(u(f"lowerarm_{e}", f"hand_{e}")), None) for e in "lr"}); s.x0 = {k: v for k, v in s.x0.items() if k[0] != "_"}; s.J0 = MAN.joints(s.x0); s.V0 = OURS(MAN.skin(s.J0, s.shape)); s.toB = near(s.P, s.PN, s.B, s.BN)
    def bones(s, J):
        """how the model's bones have turned since the resting pose, named as ours, in our axes"""
        own = lambda q: np.r_[q[0], -q[2], q[1], q[3]]; Q = np.zeros((64, 4)); Q[:, 3] = 1; T = np.zeros((64, 3)); p0, p1 = OURS(s.J0[1]), OURS(J[1])
        def put(i, q, b): Q[i] = q; T[i] = p1[at[b]] - qr(q, p0[at[b]])
        for b in s.names:
            if b in rb.THEIR: m = rb.THEIR[b]; put(s.names.index(b), own(qm(J[0][at[m]], qi(s.J0[0][at[m]]))), m)
        for e, c in enumerate("lr"):
            qc = Q[s.names.index(f"clavicle_{c}")]; a, b, w_ = at[f"{c}_uparm"], at[f"{c}_lowarm"], at[f"{c}_wrist"]; u0, u1 = U(p0[b] - p0[a]), U(p1[b] - p1[a]); put(60 + e, qm(d.between(qr(qc, u0), u1), qc), f"{c}_uparm"); put(62 + e, Q[s.names.index(f"lowerarm_{c}")], f"{c}_lowarm")
        return Q, T
    def add(s, x):
        """in the pose x: what must be added to the resting skin so that, once the game has turned it, it lies as the model's does. For our points, in metres"""
        J = MAN.joints(x); V = OURS(MAN.skin(J, s.shape)); Q, T = s.bones(J); R = d.screw(s.mi, s.mw, Q, T); r = d.back(V, *R) - s.V0; plain = d.go(s.V0, *R); i, w = s.toB; return (r[i] * w[..., None]).sum(1) * s.k, V, plain, r, Q, T
if __name__ == "__main__":
    n = sys.argv[1]; f = Fit(n); D = f.D; names = f.names; tq = lambda q: np.r_[TO(q[:3]), q[3]]; out = {}; up = names.index("upperarm_l"); reg = np.array(rb.OWN).astype(str)
    dirs = lambda T, s: TO(qr(T[f"upperarm_{s}"], U(f.H[f"lowerarm_{s}"] - f.H[f"upperarm_{s}"])))
    print(n, "scale %.3f" % f.k)
    for p in d.PLACES:
        T = d.turns(D, (p[0], p[1], 20)); fore = lambda s: TO(qr(T[f"lowerarm_{s}"], U(f.H[f"hand_{s}"] - f.H[f"lowerarm_{s}"]))); x = arm({s: (dirs(T, s), fore(s), tq(T[f"clavicle_{s}"])) for s in "lr"}); a, V, plain, r, Q, Tr = f.add({k: v for k, v in x.items() if k[0] != "_"}); out[p[0]] = a
        S = OURS(MAN.joints({k: v for k, v in x.items() if k[0] != "_"})[1])[at["l_uparm"]]; c = (np.linalg.norm(V - S, axis=1) < .15) & np.isin(reg, ["upperarm_l", "clavicle_l", "spine_03"]) & (V[:, 0] > S[0] - .03)
        e = np.linalg.norm(plain - V, axis=1) * 1e3; print("%-7s our plain skin is off the real one round the shoulder by %.1f mm usually, %.1f at worst; top of shoulder %+.1f mm, front %+.1f, outside %+.1f; adds up to %.0f mm" % (p[0], np.median(e[c]), e[c].max(), (plain[c][:, 2].max() - V[c][:, 2].max()) * 1e3, (V[c][:, 1].min() - plain[c][:, 1].min()) * 1e3, (plain[c][:, 0].max() - V[c][:, 0].max()) * 1e3, np.linalg.norm(a, axis=1).max() * 1e3))
    for g in (75, 135):
        x = dict(f.x0); [x.__setitem__(f"{s}_elbow_bend", x[f"{s}_elbow_bend"] + np.radians(g)) for s in "lr"]; a, V, plain, r, *_ = f.add(x); out[f"elbow{g}"] = a; c = np.isin(reg, ["upperarm_l", "lowerarm_l"]); e = np.linalg.norm(plain - V, axis=1)[c] * 1e3; print("elbow %3d: off by %.1f mm usually, %.1f at worst; adds up to %.0f mm" % (g, np.median(e), e.max(), np.linalg.norm(a, axis=1).max() * 1e3))
    np.savez_compressed(f"{d.WORK}/flesh-{n}.npz", **{k: v.astype("f4") for k, v in out.items()}, I=f.I, W=f.W)
