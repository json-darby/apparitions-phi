"""The character creator's data: every slider as real movement of the body's own points. creator.py name [name...] (in Blender)
For each person: how every point moves at both ends of every slider, which points each corner of skin, cloth and hair follows,
and the hair styles they can change into. Bones follow the same points, so the skeleton always fits the body."""
import copy, gzip, json, os, sys, time
sys.path.insert(0, os.path.dirname(__file__)); import bpy, numpy as np, recipe, body, export, planes, skin
from mathutils.kdtree import KDTree
OUT = sys.argv[-1]
FACE = ["nose_width", "nose_length", "nose_depth", "nose_bridge", "nose_tip", "nose_wings", "eye_size", "eye_open", "eye_tilt", "eye_apart", "brow_height", "brow_angle", "cheekbones", "cheek_full", "lip_upper", "lip_lower", "mouth_width", "mouth_corners", "jaw", "chin_width", "chin_height", "chin_out", "head_width", "ear_size", "ear_out"]
BODY = ["shoulders", "waist", "hips", "belly", "arm_muscle", "thighs", "calves", "neck"]
HAIRS = ["locs", "afro", "brushed", "side_part", "quiff", "curtains", "pixie", "bob", "bob_fringe", "long", "waves", "ponytail", "low_bun", "top_knot", "braid"]


def target(path, n):
    d = np.zeros((n, 3), "f")
    for side in ("l", "r") if "*" in path else ("",):
        with gzip.open(os.path.join(body.TARGETS, path.replace("*", side) + ".target.gz"), "rt") as f:
            for q in f:
                q = q.split()
                if len(q) == 4 and q[0][0] != "#": d[int(q[0])] += (float(q[1]), -float(q[3]), float(q[2]))
    return d * .1


def shape(p):
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    o, rig, J = body.make(p); return np.array([v.co[:] for v in o.data.vertices], "f")


def one(n):
    t0 = time.time(); export.person(n); X = export.person.last; o, J, p, bones = X["o"], X["J"], X["p"], X["bones"]; ids = np.sort(body.ids(o, "body")); co = np.array([v.co[:] for v in o.data.vertices], "f"); scale = o["scale"]; N = len(co); parts = [(a, b) for a, b in X["parts"] if a not in ("hair", "cap")]
    for st in HAIRS:  # every hair style, grown on this very head
        q = copy.deepcopy(p); q["hair"]["style"] = st; j = np.array(X["J"]["jaw"]); a, b = J["neck"].z, J["head"].z; at = {k: i for i, k in enumerate(bones)}

        def weigh(c):
            W = np.zeros((len(c), len(bones)), "f"); h = np.clip((c[:, 2] - (J["jaw"].z - .05)) / .05, 0, 1); m = np.clip((c[:, 2] - (a - .03)) / .06, 0, 1) * (1 - h); W[:, at["head"]] = h; W[:, at["neck_01"]] = m; W[:, at["spine_03"]] = 1 - h - m; return np.maximum(W, 0)
        out = []; g = planes.cap(o, J, q)
        if g: d, names = export.carve(g, np.zeros(len(g.data.vertices)), .42, 0, True); out.append(export.pack(d, names, bones, 2.4, (.8, .8, .8)))
        g = planes.grow(o, J, q, [x for x in X["worn"] if x.name.startswith("top")])
        if g: out.append(export.pack(g.data, [], bones, 2.05 if st in ("locs", "afro", "curls") else 2, (1, 1, 1), weigh))
        parts.append(("hair:" + st, np.concatenate(out)))
    kd = KDTree(len(ids)); [kd.insert(co[i], k) for k, i in enumerate(ids)]; kd.balance(); A = np.concatenate([b for _, b in parts]); P, inv = np.unique((A[:, :3] * 1e5).round().astype("i4"), axis=0, return_inverse=True); I = np.zeros((len(P), 4), "u2"); W = np.zeros((len(P), 4), "f")
    for k, x in enumerate(P):
        for s, (_, i, d) in enumerate(kd.find_n(x / 1e5, 4)): I[k, s] = i; W[k, s] = 1 / (d + 2e-4) ** 2
    W /= W.sum(1, keepdims=True); bone = np.array([[i for _, i, _ in kd.find_n(b["head"], 40)] for b in X["B"]], "u2"); print("FOLLOW", len(P), round(time.time() - t0, 1), "s")
    names, D = [], []
    for k in FACE + BODY:
        lo, hi = (recipe.FACE if k in FACE else recipe.BODY)[k]; w = body.STRENGTH.get(k, .8) * (1.35 if k in FACE else 1.15); names.append(k); D += [target(lo, N)[ids] * scale * w, target(hi, N)[ids] * scale * w]
    base = shape(p)
    def macro(name, a, b): names.append(name); D.extend([shape(q)[ids] - base[ids] if q else np.zeros((len(ids), 3), "f") for q in (a, b)])
    def v(**k):
        q = copy.deepcopy(p)
        for a, b in k.items():
            if isinstance(b, dict): q[a].update(b)
            else: q[a] = b
        return q
    macro("frame", v(lean=dict(frame=0.0)), v(lean=dict(frame=1.0))); macro("weight", v(build=dict(weight=.12)), v(build=dict(weight=.95))); macro("muscle", v(build=dict(muscle=.12)), v(build=dict(muscle=.95))); macro("age", None, v(age=75)); macro("legs", v(build=dict(proportions=.2)), v(build=dict(proportions=.95)))
    for r in ("asian", "caucasian", "african"): macro(r, None, v(race={k: .92 if k == r else .04 for k in ("asian", "caucasian", "african")}))
    D = np.stack(D); lim = np.abs(D).max((1, 2)); np.savez(f"{OUT}/{n}-creator.npz", A=A, inv=inv.astype("u4"), I=I, W=W, bone=bone, D=(D / np.maximum(lim, 1e-9)[:, None, None] * 32767).round().astype("i2"), lim=lim, ids=ids)
    m = [i for i, k in enumerate(names) if k in ("frame", "weight", "muscle", "age", "legs", "asian", "caucasian", "african")]; json.dump(dict(names=names, parts=[(a, len(b)) for a, b in parts], at=dict(frame=p["lean"]["frame"], weight=p["build"]["weight"], muscle=p["build"]["muscle"], age=p["age"], legs=p["build"]["proportions"]), skin=p["skin"], hair=p["hair"]["style"], beard=p["beard"], wear=[w[2] for w in p["wear"]], kinds=[w[0] for w in p["wear"]]), open(f"{OUT}/{n}-creator.json", "w")); print("CREATOR", n, D.shape, "max mm", (lim * 1000).round().astype(int).tolist(), round(time.time() - t0, 1), "s")


if __name__ == "__main__":
    for n in sys.argv[sys.argv.index("--") + 1:-1]: one(n)
