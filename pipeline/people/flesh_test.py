"""arms in places the shapes were never made for: how far is our skin from the model's, plain and with the shapes? python flesh_test.py name how_many [extra]"""
import sys, numpy as np, fleshon as fo, drape as d
from fleshon import *
def spots(f, seed, n):
    r = np.random.default_rng(seed); o = []
    while len(o) < n:
        v = r.normal(size=3); v = U(v)
        if v[0] < -.45 or v[1] > .30 or v[2] > .75 or (v[0] < 0 and v[1] > -.5): continue  # where an arm can go: not through the chest, not far behind
        o.append(("t", tuple(v), float(r.uniform(5, 125))))
    return o
def shares(dirs, v, s=.72):
    A = np.array([U(np.array(q)) for q in dirs]); g = lambda x: np.exp(-(np.arccos(np.clip(A @ x, -1, 1)) / s) ** 2); M = np.linalg.inv(np.stack([g(a) for a in A])); w = np.maximum(M @ g(v), 0); return w / max(w.sum(), 1e-9)
def bent(g, at_=(75, 135)): a, b = at_; return (g / a, 0.) if g < a else (1 - (g - a) / (b - a), (g - a) / (b - a)) if g < b else (0., 1.)
def pose(f, p):
    T = d.turns(f.D, p); tq = lambda q: np.r_[TO(q[:3]), q[3]]; dr = lambda s: TO(qr(T[f"upperarm_{s}"], U(f.H[f"lowerarm_{s}"] - f.H[f"upperarm_{s}"]))); fr = lambda s: TO(qr(T[f"lowerarm_{s}"], U(f.H[f"hand_{s}"] - f.H[f"lowerarm_{s}"])))
    x = arm({s: (dr(s), fr(s), tq(T[f"clavicle_{s}"])) for s in "l"}); return {**f.x0, **{k: v for k, v in x.items() if k[0] != "_"}}
if __name__ == "__main__":
    f = Fit(sys.argv[1]); n = int(sys.argv[2]); X = np.load(f"{d.WORK}/flesh-{f.n}.npz"); names = [p[0] for p in d.PLACES]; reg = np.array(rb.OWN).astype(str); left = np.isin(reg, ["upperarm_l", "clavicle_l", "lowerarm_l"]) | ((reg == "spine_03") & (f.V0[:, 0] > .05)); ib = f.V0; bi, bw = near(f.B, f.BN, f.P, f.PN); sh = {k: (X[k][bi] * bw[..., None]).sum(1) / f.k for k in names + ["elbow75", "elbow135"]}; rows = []; g0 = np.degrees(np.arccos(np.clip(U(f.H["lowerarm_l"] - f.H["upperarm_l"]) @ U(f.H["hand_l"] - f.H["lowerarm_l"]), -1, 1)))
    for p in spots(f, 5, n):
        x = pose(f, p); a, V, plain, r, Q, T = f.add(x); w = shares([q[1] for q in d.PLACES], np.array(p[1])); e = bent(max(p[2] - g0, 0)); add = sum(w[i] * sh[k] for i, k in enumerate(names)) + e[0] * sh["elbow75"] + e[1] * sh["elbow135"]; got = d.go(f.V0 + add, *d.screw(f.mi, f.mw, Q, T)); q = lambda A: np.linalg.norm(A - V, axis=1)[left] * 1e3; o, z = q(plain), q(got); rows.append((np.median(o), np.percentile(o, 95), np.median(z), np.percentile(z, 95), z.max(), *p[1], p[2]))
    R = np.array(rows); print(f.n, n, "new arm places. Before: usually %.1f mm off, worst twentieth %.1f. With the shapes: usually %.1f, worst twentieth %.1f, worst place %.1f" % (R[:, 0].mean(), R[:, 1].mean(), R[:, 2].mean(), R[:, 3].mean(), R[:, 3].max()))
    for r in R[np.argsort(-R[:, 3])[:6]]: print("   hardest: arm", r[5:8].round(2).tolist(), "bend %d" % r[8], "was %.0f, now %.0f mm" % (r[1], r[3]))
