"""between.py <name> [...] : does the arm stay inside its sleeve BETWEEN the places too? 240 poses anybody can take: arms down, forward, across, out, up, elbow at any bend, collarbone a little more or less"""
import sys, numpy as np, drape as d
def look(n, count=240, old=False, still=False):
    """still: the sleeve hangs while the arm turns along its length inside it (armTwist in folk.ts)"""
    D = dict(np.load(f"{d.WORK}/drape-{n}.npz")); D["names"] = [str(x) for x in D["names"]]; nm = D["names"]; F = dict(np.load(f"{d.WORK}/fall-{n}.npz")) if old else d.hung(n); R = F["R"]; dirs = F["d"]; phi = np.exp(-(np.arccos(np.clip(dirs @ dirs.T, -1, 1)) / .72) ** 2); M = np.linalg.inv(phi); arm = np.array([x.startswith(("upperarm", "lowerarm")) for x in nm]); F0 = np.load(f"{d.WORK}/fall-{n}.npz"); on = np.clip((arm[F0["gi"]] * F0["gw"]).sum(1) * 1.4, 0, 1); hand = np.array([x.startswith(("hand", "index", "middle", "ring", "pinky", "thumb", "head", "thigh", "calf", "foot", "ball")) for x in nm])[D["bi"][:, 0]]; mine = arm[D["bi"][:, 0]]; rng = np.random.default_rng(1); out = []; import calm; rim = np.concatenate([r for r in calm.loops(F["T"]) if on[r].mean() > .5]); far = d.Near(R[2][rim])(R[2])[0]; far = np.where(on > .5, .008 * np.clip((far - .006) / .020, 0, 1), 0) * (not old)
    for q in range(count):
        a, b = rng.integers(0, 6, 2); t = rng.random(); v = dirs[a] * (1 - t) + dirs[b] * t + rng.normal(size=3) * .12; v /= np.linalg.norm(v); bend = np.clip(d.PLACES[a][2] * (1 - t) + d.PLACES[b][2] * t + rng.normal() * 25, 5, 135); T = d.turns(D, ("x", tuple(v), bend)); k = rng.uniform(.6, 1.3)
        for s in "lr": c = T[f"clavicle_{s}"]; e = d.slerp(c, min(k, 1.)) if k <= 1 else c; T[f"clavicle_{s}"] = e
        H = D["head"]; sew = np.zeros((len(R[0]), 3)); Rw = None
        for s, g_ in (("l", 1), ("r", -1)):  # an arm at work is turned along its length, by up to 70 degrees
            i_ = nm.index(f"upperarm_{s}"); u0 = d.unit(H[nm.index(f"lowerarm_{s}")] - H[i_]); tw = np.radians(np.clip(rng.normal() * 40, -70, 70)); T[f"upperarm_{s}"] = d.qmul(T[f"upperarm_{s}"], np.r_[u0 * np.sin(tw / 2), np.cos(tw / 2)]); aw = ((F["gi"] == i_) * F["gw"]).sum(1); turn_ = (i_, u0, tw, aw); Rw = (Rw or []) + [turn_]
        w = np.exp(-(np.arccos(np.clip(dirs @ v, -1, 1)) / .72) ** 2) @ M; w = np.maximum(w, 0); w /= w.sum(); rest = (R * w[:, None, None]).sum(0)
        if still:
            for i_, u0, tw, aw in Rw: a = -tw * aw; q_ = np.c_[u0 * np.sin(a / 2)[:, None], np.cos(a / 2)]; rest = np.where(aw[:, None] > .002, H[i_] + d.qrot(q_, rest - H[i_]), rest)
        bo = d.bones_at(nm, D["parent"], D["head"], T); C = d.go(rest, *d.screw(F["gi"], F["gw"], *bo)); B = d.go(D["bP"], *d.screw(D["bi"], D["bw"], *bo)); N = d.facing(B, D["bT"]); g = np.zeros(len(C))
        for m, u in ((mine, on > .5), (~mine & ~hand, on <= .5)): ids = np.flatnonzero(m); i = ids[d.Near(B[ids])(C[u])[1]]; g[u] = ((C[u] - B[i]) * N[i]).sum(1)
        g = g + far
        out.append(((g[on > .5] < -.001).mean(), g[on > .5].min() * 1e3, (g[on <= .5] < -.001).mean(), g[on <= .5].min() * 1e3, ((np.cross(C[F["T"][:, 1]] - C[F["T"][:, 0]], C[F["T"][:, 2]] - C[F["T"][:, 0]]) * d.facing(C, F["T"])[F["T"]].mean(1)).sum(1) < 0).sum()))
    o = np.array(out); print(n, "as it was" if old else "now", f"{count} poses. Sleeve inside the arm: {o[:, 0].mean():.1%} of its points, worst pose {o[:, 0].max():.1%}, deepest usual {np.median(o[:, 1]):.1f} mm, worst {o[:, 1].min():.1f}. Trunk: {o[:, 2].mean():.1%}, worst pose {o[:, 2].max():.1%}, usual {np.median(o[:, 3]):.1f}, worst {o[:, 3].min():.1f}. Folded faces: usual {np.median(o[:, 4]):.0f}, worst {o[:, 4].max():.0f}")
if __name__ == "__main__":
    for n in sys.argv[1:]: look(n, 120)
