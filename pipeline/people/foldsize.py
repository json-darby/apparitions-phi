"""foldsize.py <name> [shirt files]: how deep the folds of a shirt are, mm, away from armpit and edges, in 6 table places: what stands off from the same cloth ironed flat. A real cotton T-shirt on somebody sitting: folds 3 to 10 mm deep, 2 to 6 cm apart"""
import sys, numpy as np, scipy.sparse as sp, drape as d, flesh_use as fl
n = sys.argv[1]; RAW = np.load(f"{d.WORK}/fall-{n}.npz")["P"]; D = dict(np.load(f"{d.WORK}/drape-{n}.npz")); nm = D["names"] = [str(x) for x in D["names"]]; H = D["head"].astype("f8"); arm = np.array([x.startswith(("upperarm", "lowerarm")) for x in nm])
for f in sys.argv[2:] or [f"{d.WORK}/shirt-{n}.npz"]:
    F = np.load(f); E, T, base = F["E"], F["T"], F["base"]; m = len(base); L = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (m, m)).tocsr(); L = sp.diags(1 / np.asarray(L.sum(1)).ravel()) @ L; on = (arm[F["gi"]] * F["gw"]).sum(1); I2, W2 = fl.spread(F["gi"], F["gw"], nm, H, base); o = []
    ed, c = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_counts=True); far = np.zeros(m); far[ed[c == 1]] = 1
    for _ in range(4): far = np.maximum(far, (L @ far > .05))
    for v in (("t", (.1, -.9, -.42), 25), ("t", (.15, -.75, -.64), 70), ("t", (.05, -.85, -.5), 110), ("t", (.3, -.4, -.85), 80), ("t", (.0, -.6, -.8), 95), ("t", (.4, -.8, -.4), 40)):
        Q, S = d.bones_at(nm, D["parent"], H, d.turns(D, v)); w, Q2, T2 = fl.pose(n, D, Q, S); C = d.go(base + np.tensordot(w[0], F["cols"], 1), *d.screw(I2, W2, Q2, T2)); q = C.copy()
        for i in range(60): q = q + (.55 if i % 2 == 0 else -.53) * (L @ q - q)
        N = d.facing(C, T); o.append(((C - q) * N).sum(1) * 1e3)
    raw = []
    for C in RAW:
        q = C.astype('f8').copy()
        for i in range(60): q = q + (.55 if i % 2 == 0 else -.53) * (L @ q - q)
        raw.append(((C - q) * d.facing(C, T)).sum(1) * 1e3)
    raw = np.array(raw); o = np.array(o); body = (on < .15) & (far == 0); slv = (on > .5) & (far == 0); print("%-28s trunk: usual %.1f, deepest twentieth %.1f mm; sleeve: %.1f, %.1f" % (f.split("/")[-1].split(chr(92))[-1], np.median(abs(o[:, body])), np.percentile(abs(o[:, body]), 95), np.median(abs(o[:, slv])), np.percentile(abs(o[:, slv]), 95)))
    print("   as it fell, before any of that: trunk usual %.1f, deepest twentieth %.1f mm; sleeve: %.1f, %.1f" % (np.median(abs(raw[:, body])), np.percentile(abs(raw[:, body]), 95), np.median(abs(raw[:, slv])), np.percentile(abs(raw[:, slv]), 95)))
