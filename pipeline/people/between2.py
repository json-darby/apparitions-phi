"""between2.py <name>: skin and shirt together as the game mixes them, in arm places nobody posed for: is the arm inside its sleeve, how far off does the sleeve stand, is anything folded? With the arm turned along its length by up to 70 degrees"""
import sys, numpy as np, drape as d, flesh_use as fl
from flesh_test import spots
n, many = sys.argv[1], int(sys.argv[2]); D = dict(np.load(f"{d.WORK}/drape-{n}.npz")); nm = D["names"] = [str(x) for x in D["names"]]; F = d.hung(n); H = D["head"].astype("f8"); T = F["T"]; arm = np.array([x.startswith(("upperarm", "lowerarm")) for x in nm]); on = np.clip((arm[F["gi"]] * F["gw"]).sum(1) * 1.4, 0, 1); own = D["bi"][:, 0]; off = np.array([x.startswith(("hand", "index", "middle", "ring", "pinky", "thumb", "head", "thigh", "calf", "foot", "ball")) for x in nm])[own]; mine = arm[own]; I2, W2 = fl.spread(F["gi"], F["gw"], nm, H, F["base"]); r = np.random.default_rng(4); out = []
ed, c = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_counts=True); E0 = np.linalg.norm(F["base"][ed[:, 0]] - F["base"][ed[:, 1]], axis=1)
NBR = {}
for a_, b_ in ed[c == 1]: NBR.setdefault(int(a_), []).append(int(b_)); NBR.setdefault(int(b_), []).append(int(a_))
if len(sys.argv) > 3:  # only what arms do at a table
    q = np.random.default_rng(99); P_ = []
    while len(P_) < many: v = np.array([q.uniform(-.35, .55), q.uniform(-1, -.35), q.uniform(-.9, .15)]); P_.append(("t", tuple(v / np.linalg.norm(v)), float(q.uniform(8, 115))))
else: P_ = spots(None, 9, many)
for v in P_:
    t = d.turns(D, v)
    for s in "lr": i = nm.index(f"upperarm_{s}"); u0 = d.unit(H[nm.index(f"lowerarm_{s}")] - H[i]); tw = np.radians(np.clip(r.normal() * 35, -70, 70)); t[f"upperarm_{s}"] = d.qmul(t[f"upperarm_{s}"], np.r_[u0 * np.sin(tw / 2), np.cos(tw / 2)])
    Q, S = d.bones_at(nm, D["parent"], H, t); w, Q2, T2 = fl.pose(n, D, Q, S); B, _ = fl.body(n, D, Q, S); N = d.facing(B, D["bT"]); add = np.zeros_like(F["base"]); x = np.clip((F["base"][:, 0] + .02) / .04, 0, 1); x = x * x * (3 - 2 * x)
    for k in range(len(F["cols"])): add += F["cols"][k] * (w[0][k] * x + w[1][k] * (1 - x))[:, None]
    C = d.go(F["base"] + add, *d.screw(I2, W2, Q2, T2)); g = np.zeros(len(C))
    for m, u in ((mine, on > .5), (~mine & ~off, on <= .5)): ids = np.flatnonzero(m); i = ids[d.Near(B[ids])(C[u])[1]]; g[u] = ((C[u] - B[i]) * N[i]).sum(1)
    fn = np.cross(C[T[:, 1]] - C[T[:, 0]], C[T[:, 2]] - C[T[:, 0]]); st = np.linalg.norm(C[ed[:, 0]] - C[ed[:, 1]], axis=1) / np.maximum(E0, .002); rn = d.facing(C, T); fu = d.unit(fn); bump = np.degrees(np.arccos(np.clip((fu * rn[T].mean(1)).sum(1), -1, 1))); a_ = np.array([[x_, *q_] for x_, q_ in NBR.items() if len(q_) == 2]); u_, v_ = d.unit(C[a_[:, 1]] - C[a_[:, 0]]), d.unit(C[a_[:, 2]] - C[a_[:, 0]]); kink = 180 - np.degrees(np.arccos(np.clip((u_ * v_).sum(1), -1, 1))); out.append(((g[on > .5] < -.001).mean(), np.median(g[on > .5]) * 1e3, np.percentile(g[on > .5], 95) * 1e3, (g[on <= .5] < -.001).mean(), ((fn * d.facing(C, T)[T].mean(1)).sum(1) < 0).sum(), np.percentile(st, 99.5), np.percentile(bump, 95), np.percentile(kink, 95)))
o = np.array(out); print(n, many, "new places. Sleeve inside the arm %.1f%% of points (worst pose %.1f%%); it stands off by %.0f mm usually, %.0f at the widest; shirt inside the trunk %.1f%%; folded faces %.0f usually, %.0f worst; most stretched %.2f; roughness %.0f deg, edge kinks %.0f deg" % (o[:, 0].mean() * 100, o[:, 0].max() * 100, o[:, 1].mean(), o[:, 2].mean(), o[:, 3].mean() * 100, np.median(o[:, 4]), o[:, 4].max(), o[:, 5].mean(), o[:, 6].mean(), o[:, 7].mean()))
