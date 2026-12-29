"""shirt_learn.py <name>: the shirt learns where it has to give way. It is moved through 70 arm places with the arm turned in it; wherever skin comes too near, the cloth is eased out, and those easings are laid into its shapes. -> work/people/shirt-<name>.npz, which drape.hung() then uses as it is"""
import os, sys, numpy as np, drape as d, flesh_use as fl
from flesh_test import spots
n = sys.argv[1]; P_ = f"{d.WORK}/shirt-{n}.npz"; os.path.exists(P_) and os.remove(P_); D = dict(np.load(f"{d.WORK}/drape-{n}.npz")); nm = D["names"] = [str(x) for x in D["names"]]; F = d.hung(n); H = D["head"].astype("f8"); T, E = F["T"], F["E"]; arm = np.array([x.startswith(("upperarm", "lowerarm")) for x in nm]); on = np.clip((arm[F["gi"]] * F["gw"]).sum(1) * 1.4, 0, 1); own = D["bi"][:, 0]; off = np.array([x.startswith(("hand", "index", "middle", "ring", "pinky", "thumb", "head", "thigh", "calf", "foot", "ball")) for x in nm])[own]; mine = arm[own]; near_ = (D["bP"][:, 2] > F["base"][:, 2].min() - .05) & ~off; base, cols = F["base"].copy(), F["cols"].copy(); I2, W2 = fl.spread(F["gi"], F["gw"], nm, H, base); import scipy.sparse as sp
def quick(E, n): L = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); L = sp.diags(1 / np.maximum(np.asarray(L.sum(1)).ravel(), 1)) @ L; return lambda P: L @ P
FI = sp.coo_matrix((np.ones(3 * len(T)), (T.T.ravel(), np.tile(np.arange(len(T)), 3))), (len(base), len(T))).tocsr()
def face_(C): f = np.cross(C[T[:, 1]] - C[T[:, 0]], C[T[:, 2]] - C[T[:, 0]]); return f, d.unit(FI @ f)
mean = quick(E, len(base)); K = len(cols); IRON = float(os.environ.get('IRON', .25)); x = np.clip((base[:, 0] + .02) / .04, 0, 1); x = x * x * (3 - 2 * x); gap = .0045 + .0025 * on; r = np.random.default_rng(12); S = []
def table(seed, many):
    """what arms do in front of somebody: reach, pour, hold a glass, drink"""
    q = np.random.default_rng(seed); o = []
    while len(o) < many:
        v = np.array([q.uniform(-.35, .55), q.uniform(-1, -.35), q.uniform(-.9, .15)]); o.append(("t", tuple(v / np.linalg.norm(v)), float(q.uniform(8, 115))))
    return o
for v in spots(None, 21, 45) + table(8, 45):
    t = d.turns(D, v)
    for s in "lr": i = nm.index(f"upperarm_{s}"); u0 = d.unit(H[nm.index(f"lowerarm_{s}")] - H[i]); tw = np.radians(np.clip(r.normal() * 35, -70, 70)); t[f"upperarm_{s}"] = d.qmul(t[f"upperarm_{s}"], np.r_[u0 * np.sin(tw / 2), np.cos(tw / 2)])
    Q, Sh = d.bones_at(nm, D["parent"], H, t); w, Q2, T2 = fl.pose(n, D, Q, Sh); B, _ = fl.body(n, D, Q, Sh); N = d.facing(B, D["bT"]); q = [(np.flatnonzero(m & near_)) for m in (mine, ~mine)]; S.append((w[0], B, N, q, [d.Near(B[i]) for i in q], d.screw(I2, W2, Q2, T2)))
# cloth lies evenly: what is seen in each place is drawn smooth, most of all in the fold under the arm, and every edge into one clean line (Taubin: evened without shrinking)
ed, cn = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_counts=True); rim = ed[cn == 1]; onrim = np.zeros(len(base), bool); onrim[rim] = True; rmean = quick(rim, len(base)); pit = np.clip(4 * on * (1 - on) * 1.3, 0, 1); pit = np.where(base[:, 2] < H[nm.index("upperarm_l")][2] - .01, pit, 0)
for _ in range(8): pit = .5 * pit + .5 * mean(pit[:, None])[:, 0]
pit = np.clip(pit * 1.6, 0, 1)[:, None]; free = ~onrim[:, None]
def even(C):
    for i in range(24):  # IRON: how much of the cloth's own folds is taken out, 0..1. All of it is, near the armpit, where cloth tangles; elsewhere little: a shirt with no fold in it looks like a block
        m = mean(C) - C; r_ = rmean(C) - C; k = .55 if i % 2 == 0 else -.53; C = C + np.where(free, m * k * np.maximum(pit, 1. if i < 24 * IRON else 0.), r_ * k)
    for _ in range(6): C = C + np.where(free, (mean(C) - C) * .5 * pit, (rmean(C) - C) * .25)
    return C
def unfold(C):
    """wherever the cloth has folded over on itself it is drawn flat, with what is round it"""
    for _ in range(14):
        f, N_ = face_(C); bad = (f * N_[T].mean(1)).sum(1) < .25 * np.linalg.norm(f, axis=1)
        if not bad.any(): break
        v = np.zeros((len(C), 1)); v[T[bad]] = 1
        for _k in range(3): v = np.maximum(v, .75 * mean(v))
        C = C + v * .6 * np.where(free, mean(C) - C, rmean(C) - C)
    return C
def straight(P, keep=.12):
    """cotton hangs from what holds it: in front, from the fullest part of the chest down to the hem, and behind, from the shoulder blades, it falls in one line and never follows the body in and out again"""
    P = P.copy(); hem = P[:, 2].min(); sh = H[nm.index("upperarm_l")]; low = (P[:, 2] < sh[2] - .05) & (on < .25); mid = np.median(P[low, 1]); out = P.copy()
    for side in (-1, 1):  # front, back
        use = np.flatnonzero(low & ((P[:, 1] - mid) * side > .02))
        for i in use:
            q = use[np.abs(P[use, 0] - P[i, 0]) < .014]; z, y = P[q, 2], P[q, 1] * side; hi, lo = z > P[i, 2] + .004, z < P[i, 2] - .004; best = P[i, 1] * side
            if hi.any() and lo.any(): t = (P[i, 2] - z[lo][:, None]) / (z[hi][None] - z[lo][:, None]); best = max(best, float((y[lo][:, None] * (1 - t) + y[hi][None] * t).max()))
            out[i, 1] = P[i, 1] * keep + side * best * (1 - keep)
    D_ = out - P
    for _ in range(10): D_ = .5 * D_ + .5 * mean(D_)
    print("   hangs straight: up to %.0f mm further out" % (np.abs(D_[:, 1]).max() * 1e3)); return P + D_
base = straight(base)
X = np.array([s[0] for s in S]); A = np.linalg.solve(X.T @ X + .10 * np.eye(K), X.T)  # left and right take the same place, mirrored
def folds():
    """the folds the cotton made of itself in each of the six places it was dropped in, 3 to 6 mm deep. One shirt that has to fit every place comes out as their middle, which has none: so they are taken from the drop and laid back on, each where that arm place is. None where cloth tangles under the arm, and none in the sewn edges"""
    RAW = np.load(f"{d.WORK}/fall-{n}.npz")["P"].astype("f8"); rimmed = onrim.astype(float)[:, None]
    for _ in range(3): rimmed = np.maximum(rimmed, .72 * mean(rimmed))
    keep = np.clip(1 - 1.5 * pit, 0, 1) * np.clip(1.25 - 1.25 * rimmed, 0, 1); W6, H6 = [], []
    for k, v in enumerate(d.PLACES):
        Q, Sh = d.bones_at(nm, D["parent"], H, d.turns(D, v)); w, Q2, T2 = fl.pose(n, D, Q, Sh); sc = d.screw(I2, W2, Q2, T2); C = RAW[k]; q = C.copy()
        for i in range(70): m = mean(q) - q; r_ = rmean(q) - q; q = q + (.55 if i % 2 == 0 else -.53) * np.where(free, m, r_)
        h = (C - q) * keep; h = .5 * h + .5 * mean(h); l = np.linalg.norm(h, axis=1, keepdims=True); h *= np.minimum(1, .009 / np.maximum(l, 1e-9)); W6.append(w[0]); H6.append(d.qrot(d.qinv(sc[0]), h))
    W6, H6 = np.array(W6), np.array(H6); at_table = H6[1]; got = np.linalg.solve(W6.T @ W6 + .03 * np.eye(K), W6.T); side = np.clip((np.abs(base[:, 0]) - .005) / .07, 0, 1); side = (side * side * (3 - 2 * side))[:, None]
    w1 = W6[1]; more = np.tensordot(got, H6 - at_table, 1) * side; return at_table - np.tensordot(w1, more, 1), more
for turn, soft in enumerate((1., .8, .4, .0)):
    if not soft and not os.environ.get("NOFOLDS"): b_, c_ = folds(); base = base + b_; cols = cols + c_; print("   folds laid back on, up to %.0f mm" % (np.linalg.norm(b_, axis=1).max() * 1e3))
    M = np.zeros((len(S), len(base), 3)); bad = []
    for j, (w, B, N, q, KD, sc) in enumerate(S):
        C0 = d.go(base + np.tensordot(w, cols, 1), *sc); C = unfold(C0 + soft * (even(C0) - C0) if soft else C0)
        for _ in range(3):
            g = np.zeros(len(C)); nn = np.zeros_like(C); far = np.zeros(len(C))
            for ids, k, u in zip(q, KD, (on > .5, on <= .5)): dd, i = k(C[u]); i = ids[i]; g[u] = ((C[u] - B[i]) * N[i]).sum(1); nn[u] = N[i]; far[u] = dd
            if _ == 0: bad.append((g[on > .5] < -.001).mean())
            G = nn * (np.clip(gap - g, 0, .03) * (far < .05))[:, None]
            for _k in range(4): m = mean(G); G = np.where((np.linalg.norm(m, axis=1) > np.linalg.norm(G, axis=1))[:, None], m, G)
            C = C + G
        C = unfold(C)
        M[j] = d.qrot(d.qinv(sc[0]), C - C0)
    add = np.tensordot(A, M, 1)
    add = np.stack([np.where(free, .6 * a + .4 * mean(a), .5 * a + .5 * rmean(a)) for a in add])
    cols += add; print("  round", turn, "sleeve inside the arm %.1f%%, eased by up to %.0f mm" % (np.mean(bad) * 100, np.linalg.norm(add, axis=2).max() * 1e3), flush=True)
np.savez_compressed(P_, base=base, cols=cols, gi=F["gi"], gw=F["gw"], T=T, E=E, d=F["d"], names=np.array(nm), R=F["R"], P=F["P"])
