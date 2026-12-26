"""The last hand on a grown face: its nose, lips, mouth and jaw set to that person's own measured proportions, so that no mix of
other people's parts can ever leave one feature out of step with the rest.  balance.py name...   (after a build; then build again)

Shares of the width of the face, taken from what Black women really measure: Porter & Olson 2001 (108 African American women, nose
.281 of the face) and Wilson et al. 2023 (156 young Black South African women: nose .308, upper red .079, lower red .095, upper:lower .84).
Everybody has their own place inside that range. Nothing here narrows a nose below it."""
import json, os, sys
import numpy as np
import face3d_field as F, nose, skin
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
R = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "lips.json"))); ALA, CH = (11760, 5146), (7302, 561)
# nose, mouth, upper and lower red: shares of the face · jaw: times as wide as it grew · tip: mm the tip of the nose is lifted · full: mm the lips come forward
# for grow.py: eye, how much larger than they grew; open, how much higher the lids stand; brow: lift and arch in mm, times as thick; under: how much of the shade under the eyes stays
PLAN = dict(
    amara=dict(nose=.300, mouth=.392, up=.080, low=.092, jaw=.93, tip=0, full=1.2, eye=.90, open=.026, brow=(1.0, 1.0, .80), under=.35),   # long oval, high cheekbones
    zola=dict(nose=.305, mouth=.400, up=.083, low=.096, jaw=.94, tip=0, full=1.5, eye=.82, open=.020, brow=(.8, .3, .86), under=.40),     # soft and even, the fullest mouth
    nina=dict(nose=.286, mouth=.380, up=.076, low=.090, jaw=.90, tip=0, full=.9, eye=.72, open=.022, brow=(1.2, 1.6, .76), under=.35),     # a heart: narrow chin
    ama=dict(nose=.296, mouth=.372, up=.080, low=.090, jaw=.96, tip=0, full=1.1, eye=.95, open=.034, brow=(1.0, .2, .92), under=.30),     # round and young, full cheeks
    kofi=dict(nose=.312, mouth=.392, up=.071, low=.092, jaw=1., tip=0, full=.9, eye=0, open=0, brow=(0, 0, .86), under=.8),      # broad and calm
    malik=dict(nose=.295, mouth=.380, up=.066, low=.090, jaw=1., tip=0, full=.7, eye=0, open=0, brow=(.4, .3, .84), under=.8),   # leaner
    dre=dict(nose=.300, mouth=.386, up=.069, low=.091, jaw=1., tip=0, full=.8, eye=0, open=0, brow=(.2, .5, .84), under=.8))
S = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]).astype("f8")


def measure(co):
    c = co[:len(S)]; w = lambda q: float(abs(c[q[0], 0] - c[q[1], 0])); r = c[R[1]]; mid = r[np.abs(r[:, 0]) < .004]; o = c[R[8]]; sto = float(o[np.abs(o[:, 0]) < .004][:, 2].mean())
    face = 2 * float(np.abs(c[(S[:, 2] > 1.355) & (S[:, 2] < 1.397) & (S[:, 1] < -.062) & (np.abs(S[:, 0]) < .068)][:, 0]).max())
    return dict(face=face, nose=w(ALA), mouth=w(CH), up=float(mid[:, 2].max()) - sto, low=sto - float(mid[:, 2].min()), sto=sto)


UPPER, LOWER = [*range(26, 38), *range(11)], list(range(11, 26)); OVER = {(37 + s) % 38: (18 - s) % 38 for s in range(-9, 10)}  # which point of the lower lip lies under which of the upper


def ledge(co):
    """mm the skin above the lip hangs out over its edge (a real lip starts level with that skin or in front of it), and mm the upper lip stands in front of the lower"""
    a, b, k = co[R[0]], co[R[1]], np.minimum(co[R[2]][:, 1], co[R[3]][:, 1]); u, l = ([i for i in q if abs(b[i, 0]) < .014] for q in (UPPER, LOWER)); return float((b[u, 1] - a[u, 1]).max() * 1e3), float((k[l].min() - k[u].min()) * 1e3)


def profile(c, full):
    """the mouth from the side, ring by ring: skin, a fine edge level with it, forward to the fullest part, then rolling in to the fold. The skin round it follows"""
    P = np.stack([c[r] for r in R]); half = np.abs(P[:6, :, 0]).max(); w = np.sqrt(np.clip(1 - (P[1, :, 0] / half) ** 2, 0, 1)); t = P[..., 1].copy(); f = .6 + .4 * full
    for j in UPPER:
        skin_ = t[0, j] + .35 * max(0., t[1, j] - t[0, j]); t[0, j] = skin_; want = skin_ + np.array([-.0004, -.0010 * f, -.0010 * f, .0002, .0015, .0029, .0035, .0039]); t[1:, j] = P[1:, j, 1] + (want - P[1:, j, 1]) * w[j]
    q = np.array(UPPER)[np.argsort(P[2, UPPER, 0])]; top_ = lambda x, v=np.minimum(t[2, q], t[3, q]): np.interp(x, P[2, q, 0], v); q8 = np.array(UPPER)[np.argsort(P[8, UPPER, 0])]; fold = lambda x: np.interp(x, P[8, q8, 0], t[8, q8])
    for j in LOWER:  # the lower lip follows the upper one round the face: what stands forward in the middle is nearly level with the skin at the corners
        x = P[2, j, 0]; top, seam, k = top_(x), fold(P[8, j, 0]), w[j]; want = np.array([min(P[1, j, 1], P[0, j, 1] - .0002 - .0024 * k), top + .0004 + .0010 * k, top + .0002 + .0008 * k, top + .0006 + .0011 * k, top + .0010 + .0018 * k, seam - .0008 * k, seam - .0003, seam]); t[1:, j] = P[1:, j, 1] + (want - P[1:, j, 1]) * np.sqrt(w[j])
    from scipy.spatial import cKDTree
    at = np.concatenate([S[r] for r in R]); go = (t - P[..., 1]).ravel(); near = np.flatnonzero((S[:, 1] < -.05) & (np.abs(S[:, 0]) < .045) & (S[:, 2] > 1.300) & (S[:, 2] < 1.360)); q, i = cKDTree(at).query(S[near], k=8); k = 1 / (q + 2e-4) ** 2; d = np.zeros(len(S)); d[near] = (go[i] * k).sum(1) / k.sum(1) * np.exp(-(np.clip(q[:, 0] - .001, 0, None) / .0055) ** 2)
    return d


# mm the brow stands in front of the edge of the upper lid, a quarter and six tenths of the way along the eye. Measured here: women 2.7 to 5.6 and under 3, Thai men 6 to 8 and 1.4 to 4, Theo 9 and 3.7
DEEP = dict(w=5.2, m=7.4, we=6.6, mw=9.0); LIKE = dict(w=("ploy", "mai", "fah"), m=("ton", "bank", "lek"))


def socket(c):
    """how deep the eye sits: mm from the edge of the upper lid forward to the brow above it, near the nose and further out"""
    import face_rig; T = np.load(skin.WORK + "/std.npz")["T"]; T = T[(T < len(S)).all(1)]; up, lo, _ = face_rig.lid("l"); e = np.r_[up, lo]; o = c[up][np.argsort(c[up, 0])]; x0, x1 = c[e, 0].min(), c[e, 0].max(); out = []
    for at in (.25, .6):
        X = x0 + (x1 - x0) * at; z, y = np.interp(X, o[:, 0], o[:, 2]), np.interp(X, o[:, 0], o[:, 1]); q = c[T]; q = q[(q[..., 1].max(1) < -.07) & (q[..., 2].min(1) > z + .006) & (q[..., 2].max(1) < z + .026) & (q[..., 0].min(1) < X) & (q[..., 0].max(1) > X)]; p = []
        for a, b in ((0, 1), (1, 2), (2, 0)): u, v = q[:, a], q[:, b]; k = (u[:, 0] - X) * (v[:, 0] - X) < 0; t = (X - u[k, 0]) / (v[k, 0] - u[k, 0]); p.append(u[k] + t[:, None] * (v[k] - u[k]))
        p = np.concatenate(p); p = p[(p[:, 2] > z + .010) & (p[:, 2] < z + .020)]; out.append(float(y - np.median(np.sort(p[:, 1])[:5])) * 1e3 if len(p) else np.nan)
    return tuple(out)


def brow(c, n, fem, heavy=False):
    """a ridge that hangs over the eye like a hood, with the forehead running back above it, is a man's, and more of it than any man here has is nobody's. The brow and forehead go
    towards the measured people of that sex, point by point, exactly as far as this person needs and no further"""
    import zlib; lid_ = lambda q: float(q[_lid(), 1].mean()); have = socket(c)[0]; want = DEEP[("we" if heavy else "w") if fem else ("mw" if heavy else "m")] + float(np.random.default_rng(zlib.crc32(("brow" + n).encode())).uniform(-.7, .7)); x, y, z = S.T; ax = np.abs(x); d = np.zeros_like(c)
    if have <= want: return d
    like = [np.load(f"{skin.WORK}/out/{q}-co.npy")[:len(S)].astype("f8") for q in LIKE["w" if fem else "m"]]; to = np.mean([q[:, 1] - lid_(q) for q in like], 0) - (c[:, 1] - lid_(c)); low = np.interp(ax, (.010, .020), (1.4120, 1.4015)); m = ss(low, low + np.interp(ax, (.010, .020), (.014, .007)), z) * ss(1.505, 1.470, z) * ss(.078, .058, ax) * ss(-.040, -.075, y)
    a, b = 0., 1.25
    for _ in range(12): t = (a + b) / 2; d[:, 1] = to * m * t; a, b = (t, b) if socket(c + d)[0] > want else (a, t)
    return d


def _lid(): import face_rig; return face_rig.lid("l")[0]


NO = np.load(skin.WORK + "/std.npz")["no"][:len(S)]


def underlid(c):
    """under the eye the skin runs from the edge of the lid down on to the cheek in one easy slope. Where mixing people has left a step in it, the step throws a dark band that reads as no sleep: the
    slope is drawn again from what the lid and the cheek really are, with only a breath of hollow in it"""
    import face_rig; d = np.zeros_like(c); own = (np.arange(len(c)) < 13380) & (NO[:, 1] < -.25) & (S[:, 1] < -.05)
    for side in "lr":
        lo = face_rig.lid(side)[1]; o = lo[np.argsort(np.abs(c[lo, 0]))]; ax = np.abs(c[:, 0]); same = own & (np.sign(c[:, 0]) == np.sign(c[lo, 0].mean())); x0, x1 = np.abs(c[o[[0, -1]], 0]); t = (ax - x0) / (x1 - x0); lz = np.interp(ax, np.abs(c[o, 0]), c[o, 2]); below = (lz - c[:, 2]) * 1e3; near = np.where(same & (t > -.3) & (t < 1.35) & (below > -1) & (below < 34))[0]; p = c[near] * 1e3; far = np.hypot(p[:, None, 0] - p[None, :, 0], p[:, None, 2] - p[None, :, 2]); near = near[p[:, 1] - np.where(far < 8., p[None, :, 1] + 1.1 * np.maximum(far - 2., 0), 1e9).min(1) < 3.4]  # only the skin you can see, nothing from inside the socket
        def at(mm, q): w = np.exp(-((below[near][None] - mm) / 1.3) ** 2 - ((t[near][None] - t[q][:, None]) / .10) ** 2) + 1e-12; return (w * c[near, 1][None]).sum(1) / w.sum(1)
        a, b = at(1.6, near), at(15., near); u = np.clip((below[near] - 1.6) / 13.4, 0, 1); goal = a + (b - a) * u + .0005 * np.sin(np.pi * u); w = ss(1.2, 3., below[near]) * ss(17., 12.5, below[near]) * ss(-.22, .08, t[near]) * ss(1.30, 1.0, t[near]); e = (goal - c[near, 1]) * w * .85; f = at(26., near); v = np.clip((below[near] - 1.6) / 24.4, 0, 1); line = a + (f - a) * v; y = c[near, 1] + e; deep = np.maximum(y - line, 0); keep = .0021 * np.tanh(deep / .0021)  # a hollow of some two millimetres is a face, four is a skull
        d[near, 1] = e - np.minimum(deep - keep, .0028) * ss(1.2, 5., below[near]) * ss(27., 19., below[near]) * ss(.02, .50, t[near]) * ss(1.35, .95, t[near])
    return d


def shares(m): return {k: round(m[k] / m["face"], 3) for k in ("nose", "mouth", "up", "low")}


def move(co, plan, jaw=True):
    """how far every point has to go, in metres"""
    c = co[:len(S)].astype("f8"); m = measure(c); x, y, z = S.T; ax = np.abs(x); d = np.zeros_like(c); front = ss(-.050, -.075, y)
    wn = front * ss(1.340, 1.350, z) * ss(1.400, 1.368, z) * ss(.036, .019, ax); d[:, 0] += c[:, 0] * (plan["nose"] * m["face"] / m["nose"] - 1) * wn
    d[:, 2] += plan["tip"] * .001 * front * np.exp(-((x / .012) ** 2 + ((z - 1.358) / .011) ** 2)) * ss(-.122, -.138, y) * jaw
    wm = front * ss(1.300, 1.322, z) * ss(1.352, 1.342, z) * ss(.046, .026, ax); d[:, 0] += c[:, 0] * (plan["mouth"] * m["face"] / m["mouth"] - 1) * wm
    half = m["mouth"] / 2 * 1.04; side = np.sqrt(np.clip(1 - (c[:, 0] / half) ** 2, 0, 1)); h = c[:, 2] - m["sto"]; skin_up = float(np.median(c[343, 2]) - m["sto"])
    for s, have, want, reach in ((1, m["up"], plan["up"] * m["face"], max(skin_up, m["up"] * 1.5)), (-1, m["low"], plan["low"] * m["face"], m["low"] * 2.0)):
        q = np.clip(s * h, 0, None); grow = np.where(q < have, q / have, np.clip((reach - q) / (reach - have), 0, 1)); d[:, 2] += s * (want - have) * grow * side * front * (s * h > 0)
    if jaw: wj = ss(-.010, -.045, y) * ss(1.268, 1.296, z) * ss(1.368, 1.326, z); d[:, 0] += c[:, 0] * (plan["jaw"] - 1) * wj * (1 - wm * .5)
    d[:, 1] += profile(c + d, plan["full"])
    return d, m


_net = None


def _corner():
    """the net of the head, and the small patch of it round each corner of the mouth"""
    global _net
    if _net is None:
        import scipy.sparse as sp; T = np.load(skin.WORK + "/std.npz")["T"]; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(S),) * 2).tocsr(); A.data[:] = 1; d = np.asarray(A.sum(1)).ravel()
        c = S[R[1]][np.argmax(S[R[1]][:, 0])]; g = np.max([np.exp(-(np.linalg.norm(S - c * [s, 1, 1], axis=1) / .007) ** 4) for s in (-1, 1)], 0) * (S[:, 1] < -.05) * (d > 0); t = T[(np.linalg.norm(S[T].mean(1) - c, axis=1) < .012) & (S[T].mean(1)[:, 1] < -.05)]; E = {}
        for i, q in enumerate(t):
            for a, b in ((0, 1), (1, 2), (2, 0)): E.setdefault(tuple(sorted((q[a], q[b]))), []).append(i)
        _net = sp.diags(1 / np.maximum(d, 1)) @ A, g[:, None], t, np.array([v for v in E.values() if len(v) == 2])
    return _net


def creased(co):
    """how much sharper the skin folds round the corner of the mouth than it does on the head everybody starts from: under 1700 is a face, over 2100 can be seen as a nick"""
    _G, _g, t, P = _corner()
    def bend(c): n = np.cross(c[t[:, 1]] - c[t[:, 0]], c[t[:, 2]] - c[t[:, 0]]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12; return np.degrees(np.arccos(np.clip((n[P[:, 0]] * n[P[:, 1]]).sum(1), -1, 1)))
    return float(np.clip(bend(co[:len(S)].astype("f8")) - bend(S) - 20, 0, None).sum())


def calm(co, most=1700):
    """metres to move so that no corner of a mouth is pinched: what this face adds to the common head is evened out over a few millimetres of skin there. A face that is already clean is left exactly as it is"""
    c = co[:len(S)].astype("f8"); G, g, _t, _P = _corner(); u = c - S
    if creased(c) <= most: return np.zeros_like(c)
    for _ in range(10): u = u * (1 - g) + g * (.35 * u + .65 * (G @ u))
    return S + u - c


def hood(n, co):
    """anybody grown, with a plan or without: only the brow"""
    import grow; _p, _s, fem, x, _r = grow.recipe(n); c = co[:len(S)].astype("f8"); d = brow(c, n, fem, bool((x.get("african") and not fem) or x.get("european", 0) > .5)); return d + underlid(c + d)


_rim = None


def rim():
    """the skin along the edge of the lips: its triangles, and which of them share an edge"""
    global _rim
    if _rim is None:
        T = np.load(skin.WORK + "/std.npz")["T"]; q = S[T].mean(1) * 1000; t = T[(np.abs(q[:, 0]) < 19) & (q[:, 2] > 1324) & (q[:, 2] < 1357) & (q[:, 1] < -128)]; E = {}
        for i, f in enumerate(t):
            for a, b in ((0, 1), (1, 2), (2, 0)): E.setdefault(tuple(sorted((f[a], f[b]))), []).append(i)
        P = np.array([v for v in E.values() if len(v) == 2]); n = turned(S, t); _rim = t, P[(n[P[:, 0]] * n[P[:, 1]]).sum(1) > .75]
    return _rim


def turned(c, t): n = np.cross(c[t[:, 1]] - c[t[:, 0]], c[t[:, 2]] - c[t[:, 0]]); return n / (np.linalg.norm(n, axis=1)[:, None] + 1e-12)


def folds(c, least=.35):
    """where the skin at the edge of a lip has gone over itself (a fold a tenth of a millimetre deep catches the light like a smudge)"""
    t, P = rim(); n = turned(c, t); return P[(n[P[:, 0]] * n[P[:, 1]]).sum(1) < least]


def unfold(co, least=.45, rounds=60):
    """metres to move so that no edge of a lip is folded: only round each fold, only as much as opens it"""
    c = co[:len(S)].astype("f8"); t, _P = rim(); G = _corner()[0]; u = c - S
    if not len(folds(c)): return np.zeros_like(c)
    for _ in range(rounds):
        f = folds(S + u, least)
        if not len(f): break
        g = np.zeros(len(S)); g[t[f].ravel()] = 1; g = np.minimum(1, g + .8 * np.asarray(G @ g).ravel())[:, None]; g = np.minimum(1, g + .35 * (G @ g)) * (S[:, 1:2] < -.05); u = u * (1 - g) + g * (.5 * u + .5 * (G @ u))
    d = S + u - c; was, now = len(folds(c)), len(folds(c + d)); return d if now * 4 <= was and np.linalg.norm(d, axis=1).max() < .002 else np.zeros_like(c)  # a face it would really change is left as it is


def usual(n, co):
    """a plan for anybody grown who has none written down: their own nose, mouth and jaw as they came, lips no thinner than the portraits of Thai men (.037 to .046 above, .062 to .072 below) and women
    (.045 to .056, .064 to .073) allow, everybody at their own place in that range, and the upper lip rolled out of the skin like a lip. Mixing people leaves it standing like a shelf, three to five mm proud"""
    import zlib, grow; _p, _s, fem, _x, _r = grow.recipe(n); who = json.load(open(f"{skin.WORK}/out/{n}-who.json")); m = shares(measure(co)); own = zlib.crc32(n.encode()) % 100 / 100; thin = float(ss(48, 75, who["age"])) * .012
    lo, hi = (.052, .060) if fem else (.046, .053); up = max(m["up"], lo + (hi - lo) * own - thin); low = min(max(m["low"], up / .82), up / .62); return dict(nose=m["nose"], mouth=max(m["mouth"], .372 if fem else .366), up=up, low=low, jaw=1., tip=0, full=.6 if fem else .4)


if __name__ == "__main__":
    first = "again" not in sys.argv
    if "corner" in sys.argv:  # only the corners of the mouth
        for n in [q for q in sys.argv[1:] if q != "corner"]: co = np.load(f"{skin.WORK}/out/{n}-co.npy"); d = calm(co); e = unfold(co[:len(S)] + d); print("CORNER", n, "creased %.0f -> %.0f" % (creased(co), creased(co[:len(S)] + d)), "lip folds %d -> %d" % (len(folds(co[:len(S)] + d)), len(folds(co[:len(S)] + d + e)))); d = d + e; old = F.field(n); k = min(len(old), len(d)); old[:k] += (d[:k] / 1.06).astype("f"); np.save(f"{F.AT}/{n}.npy", old)
        sys.exit()
    for n in [q for q in sys.argv[1:] if q != "again"]:
        co = np.load(f"{skin.WORK}/out/{n}-co.npy"); d = hood(n, co); had = socket(co[:len(S)].astype("f8")); now = socket(co[:len(S)] + d); print("BROW", n, "%.1f %.1f -> %.1f %.1f" % (*had, *now), "moved up to %.1f mm" % (np.abs(d).max() * 1e3))
        import cast; PLAN_ = PLAN if n in PLAN or n in cast.CAST else {n: usual(n, co)}
        if n in PLAN_: e, m = move(co, PLAN_[n], first); d = d + e; print("BALANCE", n, "had", shares(m), "wants", {k: round(PLAN_[n][k], 3) for k in ("nose", "mouth", "up", "low")}, "ratio %.2f" % (m["up"] / m["low"]), "ledge %.1f, upper ahead %.1f" % ledge(co))
        if n in nose.NOSES: c = co[:len(S)].astype("f8") + d; m = measure(c); e = nose.build(c, nose.NOSES[n], PLAN[n]["nose"] * m["face"] if n in PLAN else m["nose"]); d = d + e; print("NOSE", n, "moved up to %.1f mm" % (np.linalg.norm(e, axis=1).max() * 1e3), "width %.3f of the face" % (measure(c + e)["nose"] / m["face"]))
        c = co[:len(S)].astype("f8") + d; e = calm(c); d = d + e; print("CORNER", n, "creased %.0f -> %.0f" % (creased(c), creased(c + e))); e = unfold(co[:len(S)].astype("f8") + d); d = d + e
        old = F.field(n); k = min(len(old), len(d)); old[:k] += (d[:k] / 1.06).astype("f"); np.save(f"{F.AT}/{n}.npy", old)
