"""Everybody who has no portrait, grown from the nine who do: bones from one mix, eyes, nose and mouth each led by somebody else, so every face is made of
real measured parts and nobody is pushed towards one idea of pretty. Writes exactly what a solved person has (solved/<name>.json and .npy, own-<name>.npz),
so from here on the engine treats all of them the same. grow.py [name...]"""
import sys, zlib
import numpy as np
import balance, cast, face3d_field as F, features, skin
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
WOMEN, MEN = ("ploy", "fah", "pim", "mai", "nok"), ("ton", "bank", "lek"); LINED = dict(w=("ploy", "pim", "mai", "nok"), m=("ton", "bank")); KIND = 0.35  # how much of the named kinds (features.py) is still added for spice


def region(path): a = path.split("/")[0]; return a if a in ("nose", "mouth", "eyes") else "bones"


def masks(S):
    x, z, y = np.abs(S[:, 0]), S[:, 2], S[:, 1]; f = ss(-.045, -.075, y); e = f * ss(1.374, 1.386, z) * ss(1.428, 1.416, z) * ss(.0085, .0135, x) * ss(.064, .054, x); n = f * ss(1.3420, 1.3515, z) * ss(1.402, 1.390, z) * ss(.0235, .0175, x) * (1 - e); m = f * ss(1.304, 1.324, z) * ss(1.3540, 1.3440, z) * ss(.052, .026, x) * (1 - n); return dict(eyes=e, nose=n, mouth=m, bones=1 - e - n - m)


def recipe(n):
    """who gives this person what"""
    from unittest.mock import MagicMock
    for k in ("bpy", "bmesh", "mathutils", "mathutils.kdtree", "mathutils.bvhtree", "body", "export", "join", "planes"): sys.modules.setdefault(k, MagicMock())  # only the list of people is wanted here, not Blender
    import street
    row = street.CROWD[n]; fem = row[3] in (street.F, "trans_woman"); x = dict(row[-1], african=1) if row[4] == "african" else row[-1]; mix = dict(features.W[n][0]); r = np.random.default_rng(zlib.crc32(("grow" + n).encode())); s = min(1., sum(mix.values())); own = WOMEN if fem else MEN
    age = row[5]; pool = [q for q in own if not (q == "nok" and age < 45) and not (q == "ton" and age < 34)]; bones = {k: v for k, v in mix.items() if (k in WOMEN) == fem}; t = sum(bones.values()); bones = {k: v / t for k, v in bones.items()} if t > .15 else dict(zip(pool, map(float, r.dirichlet([.7] * len(pool)))))
    if x.get("african") and fem: k = dict(zip(pool, map(float, r.dirichlet([.6] * len(pool))))); bones = {q: .5 * bones.get(q, 0) + .5 * k[q] for q in pool}
    if len(bones) == 1 and not x.get("african"): a = [q for q in pool if q not in bones]; k = a[int(r.integers(len(a)))] if a else next(iter(bones)); bones = {q: v * .62 for q, v in bones.items()}; bones[k] = bones.get(k, 0) + .38
    out, last = {}, max(bones, key=bones.get); used = [last]
    if x.get("african") and not fem: a = MEN[int(r.integers(len(MEN)))]; k = float(r.uniform(.55, .85)); bones = {"theo": k, a: 1 - k}
    for part in ("eyes", "nose", "mouth"):
        if x.get("african"): lead, k = "theo", float(r.uniform(*(dict(eyes=(.15, .35), nose=(.24, .46), mouth=(.26, .46)) if fem else dict(eyes=(.45, .80), nose=(.42, .74), mouth=(.42, .72)))[part]))  # only one of the nine is Black: his nose and mouth are one voice among several, never stamped on everybody
        else: free = [q for q in pool if q not in used] or pool; lead = free[int(r.integers(len(free)))]; used.append(lead); k = float(r.uniform(.55, .75))
        w = {q: v * (1 - k) for q, v in bones.items() if not (x.get("african") and not fem and q == "theo")}; w[lead] = w.get(lead, 0) + k if not (x.get("african") and not fem) else k; out[part] = w
    out["bones"] = bones; size = dict(eyes=1., nose=1., mouth=1., bones=1.) if not x.get("european") else dict.fromkeys(("eyes", "nose", "mouth", "bones"), 1 - .55 * x["european"])
    return out, size, fem, x, r


def main(n):
    parts, size, fem, x, r = recipe(n); shape = {}; S = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]); M = masks(S); D = np.zeros((len(S), 3), "f")
    for part, mix in parts.items():
        for b, a in mix.items():
            for path, v in F.shape(b):
                if region(path) == part: shape[path] = shape.get(path, 0) + v * a * size[part]
            f = F.field(b); k = min(len(f), len(S)) if np.ndim(f) else 0
            if k: D[:k] += f[:k] * (M[part][:k] * a * size[part])[:, None].astype("f")
    for q, v in features.shapes(n).items(): shape[q] = shape.get(q, 0) + v * (.8 if x.get("european") else .30 if x.get("african") and region(q) in ("nose", "mouth") else (.45 if fem else .7) if x.get("african") else KIND)  # a nose or a mouth is never pushed further than it was measured
    plan = balance.PLAN.get(n)
    if plan:
        for s_ in "lr": shape[f"eyes/{s_}-eye-scale-incr"] = shape.get(f"eyes/{s_}-eye-scale-incr", 0) + plan["eye"]
    for q in list(shape):  # two pushes in opposite directions leave only what is left over
        for a, b in (("-incr", "-decr"), ("-up", "-down"), ("-in", "-out"), ("-forward", "-backward")):
            t = q[:-len(a)] + b if q.endswith(a) else None
            if t in shape: m = min(shape[q], shape[t]); shape[q] -= m; shape[t] -= m
    from scipy.spatial import cKDTree  # where one person's part meets another's, the skin runs smoothly from one to the other: no crease may mark the seam
    seam = np.zeros(len(S)); [np.maximum(seam, 4 * q * (1 - q), out=seam) for q in (M["mouth"], M["nose"], M["eyes"])]; lip = np.hypot(S[:, 0] / .0250, (S[:, 2] - 1.334) / .0110) < 1; near = np.flatnonzero((S[:, 1] < -.05) & (S[:, 2] > 1.27) & (S[:, 2] < 1.45)); at = near[(seam[near] > .02) & ~lip[near]]; q_, i_ = cKDTree(S[near]).query(S[at], k=70); w_ = np.exp(-(q_ / .0065) ** 2) * ~lip[near[i_]] + 1e-9; D[at] += (((D[near[i_]] * w_[..., None]).sum(1) / w_.sum(1)[:, None] - D[at]) * np.minimum(1, seam[at] * 1.6)[:, None]).astype("f")
    F.keep(n, {q: float(min(.95, v)) for q, v in shape.items() if v > .008}, 0.); np.save(f"{F.AT}/{n}.npy", D)
    own = {q: dict(np.load(f"{skin.WORK}/own-{q}.npz")) for q in WOMEN + MEN + ("theo",)}; [d.update({c: np.interp(np.linspace(0, 1, 75), np.linspace(0, 1, len(d[c])), d[c]) for c in ("bx", "blo", "bhi", "bdark")}) for d in own.values()]; blend = lambda key, w: sum(own[q][key] * a for q, a in w.items()) / sum(w.values()); lined = LINED["w" if fem else "m"]; o = {}
    if x.get("african") and not fem: L = {"theo": 1.}
    else: a, b = r.permutation(lined)[:2]; k = float(r.uniform(-.12, .45)); L = {str(a): 1 - k, str(b): k}
    res = lambda v, m=260: np.stack([np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(v)), c) for c in np.atleast_2d(v.T)], 1).squeeze(); o["th"], o["r"], o["line"] = (sum(res(own[q][key]) * a for q, a in L.items()) for key in ("th", "r", "line"))
    B = dict(parts["eyes"]) if not (x.get("african") and not fem) else {"theo": 1.}
    if fem: B = {q: v for q, v in B.items() if q in WOMEN}
    for key in ("bx", "blo", "bhi", "bdark"): o[key] = blend(key, B)
    lift = float(r.uniform(-.0012, .0012)); o["blo"] = o["blo"] + lift; o["bhi"] = o["bhi"] + lift * float(r.uniform(.4, 1.4)); o["bhi"] = np.maximum(o["bhi"], o["blo"] + .0008)
    o["lip"], o["zones"] = blend("lip", parts["mouth"]), blend("zones", parts["bones"]); o["under"] = 1 - (1 - blend("under", parts["eyes"])) * float(r.uniform(.55, 1.05)); spots = [m for q in parts["bones"] for m in own[q]["marks"] if q != "theo"]; k = int(r.integers(0, 4)); mk = np.array([spots[i] for i in r.permutation(len(spots))[:k]]).reshape(-1, 5) if spots else np.zeros((0, 5)); mk[:, 0] *= r.choice([-1, 1], len(mk)); o["marks"] = mk
    if plan: lf, ar, th = plan["brow"]; t_ = np.linspace(0, 1, len(o["blo"])); up_ = (lf + ar * np.exp(-((t_ - .66) / .24) ** 2)) * .001; h_ = (o["bhi"] - o["blo"]) * th; o["blo"] = o["blo"] + up_ + (o["bhi"] - o["blo"]) * (1 - th) * .5; o["bhi"] = o["blo"] + h_; o["under"] = 1 - (1 - o["under"]) * plan["under"]
    e = parts["eyes"]; o["eye"] = np.array(sum(np.array(features.EYE[q]) * a for q, a in e.items()) / sum(e.values())); o["eye"][2] += plan["open"] if plan else 0; np.savez(f"{skin.WORK}/own-{n}.npz", **o)
    print("GROWN", n, {k: {q: round(a, 2) for q, a in v.items()} for k, v in parts.items()}, "line", {q: round(a, 2) for q, a in L.items()})


if __name__ == "__main__":
    for n in sys.argv[1:] or list(features.W): main(n)
