"""Nobody goes out on the street unless they pass. Every person, at every level of detail, is measured off the finished file:
whole arms and hands, a natural shoulder, a figure that reads as who they are. street_index.py leaves out anybody who fails and says why."""
import json, os, struct, zlib
import numpy as np
G = np.random.default_rng(1)


def read(f):
    raw = zlib.decompress(open(f, "rb").read(), -15); n = struct.unpack("<I", raw[:4])[0]; h = json.loads(raw[4:4 + n]); at = 4 + n; out = []
    for l in h["lod"]: v = np.frombuffer(raw, "u1", l["nv"] * 28, at + l["v"]).reshape(-1, 28); out.append((v[:, :6].copy().view("<i2").astype(float) / 32767 * 2.2, np.frombuffer(raw, "<u2", l["ni"], at + l["i"]).reshape(-1, 3), v))
    return h, out


def spread(P, T, n=60):
    w = G.random((n, len(T), 2)); w = np.where(w.sum(-1, keepdims=True) > 1, 1 - w, w); return (P[T[:, 0]] + (P[T[:, 1]] - P[T[:, 0]]) * w[..., :1] + (P[T[:, 2]] - P[T[:, 0]]) * w[..., 1:]).reshape(-1, 3)


def edges(P, I):
    """open edges of a part, as points in order of nothing: (their places, the two ends of each)"""
    if not len(I): return np.zeros((0, 3)), np.zeros((0, 2), int)
    _, i = np.unique((P[I.ravel()] / 1e-4).round(), axis=0, return_inverse=True); f = i.ravel().reshape(-1, 3); C = np.zeros((f.max() + 1, 3)); C[f.ravel()] = P[I.ravel()]; e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); e = e[e[:, 0] != e[:, 1]]; u, c = np.unique(e, axis=0, return_counts=True); return C, u[c == 1]


def flat(P, I):
    """cloth without its turned-in edges: a strip there is all edge"""
    if not len(I): return I
    _, i = np.unique((P[I.ravel()] / 1e-4).round(), axis=0, return_inverse=True); f = i.ravel().reshape(-1, 3); rim = np.zeros(f.max() + 1, bool); rim[np.unique(edges(P, I)[1])] = True; return I[~rim[f].all(1)]


def seams(lods, k, num):
    """clean edges and layers in order, measured at rest at the two levels anybody can see close to. Movement is motion.mjs"""
    from scipy.spatial import cKDTree
    bad = []
    for q, (P, I, v) in enumerate(lods[:2]):
        kind, hue = v[I[:, 0], 11], v[I[:, 0], 16:19].astype(int) @ [65536, 256, 1]; tops, many = np.unique(hue[kind == 2], return_counts=True); O = I[(kind == 2) & (hue == tops[many.argmax()])]; outer = cKDTree(np.concatenate([P[O].mean(1), P[O].reshape(-1, 3)])) if len(tops) > 1 else None
        for name, code in (("top", 2), ("lower", 8)):
            for h in np.unique(hue[kind == code]):  # a hem is a smooth line: a torn one doubles back on itself every few millimetres
                C, e = edges(P, flat(P, I[(kind == code) & (hue == h)]))
                if len(e) < 12: continue
                nb = {}
                for a, b in e: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
                a = np.array([[x, *n] for x, n in nb.items() if len(n) == 2]); u, w = C[a[:, 1]] - C[a[:, 0]], C[a[:, 2]] - C[a[:, 0]]; lu, lw = np.linalg.norm(u, axis=1), np.linalg.norm(w, axis=1); seen = np.ones(len(a), bool) if outer is None or code == 8 or h == tops[many.argmax()] else outer.query(C[a[:, 0]])[0] > .03; turn = 180 - np.degrees(np.arccos(np.clip((u * w).sum(1) / np.maximum(lu * lw, 1e-9), -1, 1))); torn = float(((turn > 30) & seen).sum() / max(seen.sum(), 40))  # an inner edge under the outer shirt is nobody's business
                num[f"torn{q}"] = max(num.get(f"torn{q}", 0), round(torn, 3))
                if torn > (.04, .05)[q]: bad.append(f"lod {q}: the edges of the {name} are torn ({torn:.0%} of their points turn sharply)")
        # skin under cloth: well inside, wherever cloth is close over it
        T = np.concatenate([flat(P, I[(kind == a) & (hue == b)]) for a in (2, 8) for b in np.unique(hue[kind == a])]); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); c = P[T].mean(1); S = np.unique(P[I[kind == 0]].reshape(-1, 3).round(5), axis=0); d, j = cKDTree(c).query(S); X = S - c[j]; s = (X * n[j]).sum(1); side = np.sqrt(np.maximum(d ** 2 - s ** 2, 0)); out = (d < .03) & (side < .010) & (s > .002) & (s < .02)
        rim = np.concatenate([(lambda C, e: C[np.unique(e)])(*edges(P, I[(kind == a) & (hue == b)])) for a in (2, 8) for b in np.unique(hue[kind == a])]); out &= cKDTree(rim).query(S)[0] > .02; num[f"through{q}"] = int(out.sum())
        if out.sum() > (6, 6)[q]: bad.append(f"lod {q}: {out.sum()} points of skin lie outside the clothes")
    return bad


LIMIT = dict(hole=12, skin=4, low=6, inner=4, stretch=70, hand=30)  # pixels of a small full-length picture, then millimetres


def motion(names=None, parts=4):
    """everybody, in what they wear, through every walk, seat and gesture they have: {name: (what is wrong, numbers)}"""
    import shutil, subprocess
    js = os.path.join(os.path.dirname(os.path.abspath(__file__)), "motion.mjs"); P = [subprocess.Popen([shutil.which("node"), js, str(i), str(parts)] + ([",".join(names)] if names else []), stdout=subprocess.PIPE, text=True) for i in range(parts)]; out = {}
    for p in P:
        text = p.communicate()[0]; assert p.returncode == 0, "motion.mjs stopped"
        for r in json.loads(text): out[r["name"]] = ([f"{q} {r[q]} ({r['where'].get(q)})" for q, most in LIMIT.items() if r[q] > most], {"hand_in" if q == "hand" else q: r[q] for q in LIMIT})
    return out


def body(name):
    """the whole body under the clothes, as it left the engine: one closed skin with no way in, and nowhere folded through itself. Numbers only, nobody is ever drawn undressed"""
    W = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../work/people"); f = f"{W}/out/{name}-co.npy"
    if not os.path.exists(f): return [], {}
    if not hasattr(body, "T"):
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
        S = np.load(W + "/std.npz")["co"]; T = np.load(W + "/planes.npz")["T"]; e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, inv, c = np.unique(e, axis=0, return_inverse=True, return_counts=True); lab = connected_components(coo_matrix((np.ones(len(u)), (u[:, 0], u[:, 1])), shape=(len(S),) * 2))[1]; o = np.argsort(inv.ravel(), kind="stable"); at = np.concatenate([[0], np.cumsum(c)[:-1]])[c == 2]; tri = np.tile(np.arange(len(T)), 3)[o]
        body.T, body.S, body.pair, body.whole = T, S, np.c_[tri[at], tri[at + 1]], (len(np.unique(lab[np.unique(T)])), int((c != 2).sum()))
    T, S, pair = body.T, body.S, body.pair; low = (S[T].max(1)[:, 2] < 1.27)[pair].all(1)

    def folds(P): m = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-12); return ((m[pair[:, 0]] * m[pair[:, 1]]).sum(1) < np.cos(np.radians(100))) & low
    P = np.load(f)[:len(S)]; new = int((folds(P) & ~folds(S)).sum()); bad = []
    if body.whole != (1, 0): bad.append(f"the body is {body.whole[0]} pieces with {body.whole[1]} open edges")
    if new > 12 or not np.isfinite(P[T]).all(): bad.append(f"the body folds through itself in {new} places")
    return bad, dict(pieces=body.whole[0], open=body.whole[1], folds=new)


def person(f):
    """what is wrong with them, and their numbers"""
    global G; G = np.random.default_rng(1)  # the same measurement every time, whoever is measured first
    h, lods = read(f); B = {b["name"]: np.array(b["head"]) for b in h["bones"]}; names = [b["name"] for b in h["bones"]]; k = h["tall"] / 1.70; bad, num = [], {}
    lods = [(P, I, v.copy()) for P, I, v in lods]
    for _P, _I, v in lods:  # the four bones that spread an arm's twist (flesh_use.py) count as the arm they belong to
        for t, b in enumerate(("upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r")): v[v[:, 20] == 60 + t, 20] = names.index(b)
    arm = {s: [i for i, b in enumerate(names) if b.endswith("_" + s) and b.split("_")[0] in ("lowerarm", "hand", "index", "middle", "ring", "pinky", "thumb")] for s in "lr"}
    for q, (P, I, v) in enumerate(lods):
        if not np.isfinite(P).all() or np.abs(P[:, 0]).max() > 1.15 * k: bad.append(f"lod {q}: a point is out of place")
        for s in "lr":
            own = np.isin(v[:, 20], arm[s]); S = spread(P, I[own[I].all(1)], 60 if q < 2 else 240); E, W = B["lowerarm_" + s], B["hand_" + s]; L = np.linalg.norm(W - E); u = (W - E) / L; X = S - E; t = X @ u / L; r = np.linalg.norm(X - np.outer(t * L, u), axis=1) * 1000 / k
            th = [float(np.percentile(r[(t > a) & (t < b)], 62)) if ((t > a) & (t < b)).sum() > 20 else 0 for a, b in ((.15, .35), (.45, .6), (.75, .9), (.95, 1.05))]; hd = S[t > 1.05]; wide = float(np.sqrt(np.sort(np.linalg.eigvalsh(np.cov(hd.T)))[1]) * 1000 / k) if len(hd) > 50 else 0
            long_ = float(((hd - W) @ u).max() * 1000 / k) if len(hd) else 0; rings = int((((Y := (P[own] - E) @ u / L) > .2) & (Y < .9)).sum())
            if not all((17 if q < 2 else 11) < x < 66 for x in th[(q == 2):]): bad.append(f"lod {q} {s}: forearm {[round(x) for x in th]} mm")
            if not 16 < wide < 46 or not 130 < long_ < 235: bad.append(f"lod {q} {s}: hand {wide:.0f} wide {long_:.0f} long")
            if q < 2 and rings < 8: bad.append(f"lod {q} {s}: only {rings} points along the forearm")
            if q == 0:  # five whole fingers on each hand
                for d in ("thumb", "index", "middle", "ring", "pinky"):
                    m = int(np.isin(v[:, 20], [i for i, b in enumerate(names) if b.startswith(d) and b.endswith("_" + s)])[I].all(1).sum()); num["finger"] = min(num.get("finger", 999), m)
                    if m < 24: bad.append(f"{d} {s}: only {m} triangles left of it")
            if q == 0 and s == "l": num.update(forearm=[round(x) for x in th], hand=round(wide), rings=rings)
    # figure: shoulders against hips, measured on the clothes, arms left out
    P, I, v = lods[0]; trunk = np.isin(v[:, 20], [i for i, b in enumerate(names) if b.startswith(("pelvis", "spine", "clavicle", "thigh"))]); S = spread(P, I[trunk[I].all(1)], 12); hip = B["thigh_l"][2]; chest = B["upperarm_l"][2]
    w = lambda z: float(np.percentile(np.abs(S[np.abs(S[:, 2] - z) < .02 * k][:, 0]), 98) * 2000); num.update(shoulders=round(float(B["upperarm_l"][0] * 2000)), hips=round(w(hip - .02 * k)), waist=round(w(hip + .36 * (chest - hip)))); num["ratio"] = round(num["shoulders"] / num["hips"], 3)
    bad += seams(lods, k, num)
    g = h["person"].get("gender", "woman"); num["gender"] = g
    if (g == "woman" and num["ratio"] > .95) or (g == "man" and num["ratio"] < .98): bad.append(f"figure does not read as a {g}: shoulders {num['ratio']} of hips")
    if h["person"]["age"] < 25: bad.append("too young")
    return bad, num


if __name__ == "__main__":
    import glob, sys
    D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../app/public/packs/people"); F = sorted(glob.glob(D + "/*.bin")); only = [a for a in sys.argv[1:] if a != "--still"]; F = [f for f in F if not only or os.path.basename(f)[:-4] in only]; n = 0
    move = motion([os.path.basename(f)[:-4] for f in F]) if "--still" not in sys.argv else {}
    for f in F: b, m = person(f); e, w = move.get(os.path.basename(f)[:-4], ([], {})), body(os.path.basename(f)[:-4]); b, m = b + e[0] + w[0], {**m, **e[1], **w[1]}; n += bool(b); print(("FAIL " if b else "ok   ") + os.path.basename(f)[:-4].ljust(9), m, "; ".join(b[:4]))
    print(len(F) - n, "pass,", n, "fail")
