"""Everybody on the street, for the ride: whole people from the engine, small enough for a phone. street.py [name...] (in Blender)
Writes app/public/packs/people/<name>.bin: three levels of detail, 28 bytes a point, planes and skeleton in the header."""
import copy, json, os, sys, time, zlib
sys.path.insert(0, os.path.dirname(__file__)); import bpy, numpy as np, body, cast, export, features, join, planes, recipe, skin
from mathutils.bvhtree import BVHTree
OUT = sys.argv[-1]; TO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../app/public/packs/people"))
KIND = {0: 0, .3: 1, 1: 2, 1.2: 8, 1.4: 3, 2: 4, 2.05: 5, 2.4: 6, 2.6: 9, 3: 7}; TONES = [[238, 204, 184], [224, 180, 150], [203, 152, 116], [164, 111, 78], [104, 66, 46], [60, 38, 29]]
C = dict(navy=(.030, .062, .235), black=(.012, .012, .014), white=(.66, .67, .68), cream=(.60, .55, .44), green=(.022, .11, .045), sky=(.16, .36, .60), red=(.42, .02, .02), rose=(.60, .16, .24), gold=(.55, .32, .06), plum=(.14, .025, .12), orange=(.80, .17, .015), denim=(.045, .095, .20), pale=(.22, .33, .48), sand=(.36, .27, .16), grey=(.16, .17, .18), teal=(.02, .20, .22), mint=(.30, .56, .44), brown=(.075,.040,.026), lilac=(.36, .28, .55), pink=(.72, .10, .30), khaki=(.17, .15, .08), olive=(.07, .085, .03))


def tee(c, **k): return ("top", dict(dict(sleeve=.42, hem_at=.03, neck=.012, ease=.007, slack=.8, sim=False), **k), C[c], .9)
def shirt(c, **k): return ("top", dict(dict(sleeve=.60, hem_at=.05, collar=.012, neck=.05, wide=.035, ease=.012, slack=.5, sim=False), **k), C[c], .85)
def long_(c, **k): return shirt(c, **dict(dict(sleeve=1.84), **k))
def fit(c, **k): return ("top", dict(dict(sleeve=.30, hem_at=.02, neck=.06, wide=.08, ease=.005, slack=1.3, sim=False), **k), C[c], .5)
def camp(c, **k): return shirt(c, **dict(dict(sleeve=.66, neck=.085, wide=.050, ease=.010), **k))
def trousers(c, **k): return ("trousers", dict(dict(length=1.95), **k), C[c], .85)
def shorts(c, **k): return trousers(c, **dict(dict(length=.90), **k))
def skirt(c, **k): return ("skirt", dict(dict(length=.62, flare=.0), **k), C[c], .5)
def shoe(kind, c): return ("shoes", kind, C[c], .5)


F, M = "woman", "man"; W = dict(waist=-.58, hips=.06, thighs=-.04, calves=.06, shoulders=-.50, arm_muscle=-.42, neck=-.40)
# what makes a face read as a woman's before anything else: shorter chin, softer jaw, bigger eyes, fuller lips and cheeks
FEM = dict(jaw=-.18, chin_width=-.18, chin_height=-.38, nose_length=-.22, nose_width=-.10, eye_size=.45, eye_open=.25, lip_upper=.15, lip_lower=.15, brow_height=.32, cheek_full=.22, mouth_corners=.10)
# good looks come in kinds, so nobody is a copy of anybody: each is a push on top of the faces mixed for that person
MEN = dict(shoulders=.24, waist=-.12, hips=-.30, neck=.30, arm_muscle=.12, thighs=-.05, calves=.05)
LOOKS = dict(
    soft=dict(jaw=-.55, chin_width=-.25, eye_size=.50, eye_open=.15, lip_upper=.60, lip_lower=.55, nose_width=-.30, cheek_full=.30, brow_height=.25, mouth_corners=.35),
    sharp=dict(jaw=-.40, chin_width=-.40, cheekbones=.55, eye_tilt=.45, eye_size=.30, lip_upper=.55, lip_lower=.50, nose_width=-.35, brow_height=.20, brow_angle=.30, mouth_corners=.25),
    doll=dict(jaw=-.60, chin_width=-.40, eye_size=.75, eye_open=.25, lip_upper=.70, lip_lower=.50, nose_width=-.40, nose_length=-.30, brow_height=.30, cheek_full=.20, cupids_bow=.5, mouth_corners=.35),
    grand=dict(jaw=-.30, cheekbones=.40, eye_size=.40, lip_upper=.80, lip_lower=.80, mouth_width=.25, nose_width=-.15, brow_height=.25, mouth_corners=.30),
    warm=dict(jaw=-.25, cheek_full=.35, eye_size=.25, lip_lower=.30, mouth_corners=.55, brow_height=.15),
    clean=dict(jaw=.25, cheekbones=.35, chin_out=.20, nose_width=-.20, brow_height=-.05, eye_size=.15, mouth_corners=.15), rugged=dict(jaw=.50, chin_width=.25, cheekbones=.30, chin_out=.25, brow_height=-.15), boyish=dict(jaw=-.15, eye_size=.35, cheek_full=.20, lip_upper=.25, lip_lower=.25, nose_width=-.25, mouth_corners=.35))
KIND_OF = dict(noi="doll", mew="sharp", kwan="soft", dao="warm", som="sharp", gift="doll", pat="warm", orn="soft", amara="grand", zola="sharp", clara="soft", bee="sharp", chai="clean", lung="warm", somchai="warm", krit="clean", win="clean", nat="boyish", pong="rugged", ken="boyish", marc="rugged", kofi="clean")
# name: (whose painted skin, faces mixed, role, gender, ancestry, age, cm, skin, hair, hair colour, clothes, the rest)
CROWD = dict(
    noi=("fah", dict(fah=.55, ploy=.45), "bar_host", F, "thai", 28, 162, .30, "long_fringe", "black", [fit("red", neck=.05), skirt("red", length=.66), shoe("flat", "black")], dict(makeup=.8)),
    kwan=("ploy", dict(ploy=.6, fah=.4), "masseuse", F, "thai", 34, 158, .34, "low_bun", "black", [shirt("lilac", sleeve=.55, neck=.02, ease=.008, slack=1.0), trousers("plum"), shoe("sandal", "brown")], dict()),
    dao=("fah", dict(fah=.4, ploy=.55), "masseuse", F, "thai", 41, 161, .40, "ponytail", "black", [shirt("teal", sleeve=.55, neck=.02, ease=.010, slack=.8), trousers("black"), shoe("sandal", "black")], dict(weight=.46)),
    som=("ploy", dict(ploy=.75, fah=.2), "office", F, "thai", 30, 163, .22, "long", "black", [shirt("white", sleeve=.52, neck=.03, ease=.006, slack=1.2), skirt("black", length=.90), shoe("flat", "black")], dict()),
    gift=("fah", dict(fah=.7, ploy=.25), "local", F, "thai", 26, 165, .28, "top_knot", "black", [tee("mint", sleeve=.36, hem_at=.0), shorts("pale", length=.55), shoe("sneaker", "white")], dict()),
    pat=("ploy", dict(ploy=.5, fah=.5), "vendor", F, "thai", 46, 157, .48, "waves", "black", [tee("gold", ease=.012, slack=.5), trousers("grey", ease=.024), shoe("sandal", "brown")], dict(weight=.56)),
    orn=("fah", dict(fah=.5, ploy=.4), "local", F, "thai", 37, 159, .44, "shoulder", "black", [fit("teal"), skirt("teal", length=1.02, flare=.03), shoe("sandal", "brown")], dict()),
    amara=("fah", dict(fah=.55), "local", F, "african", 30, 170, .76, "afro", "black", [fit("gold", sleeve=.30), skirt("gold", length=.95, flare=.02), shoe("sandal", "brown")], dict(makeup=.6, african=1)),
    zola=("fah", dict(fah=.45, ploy=.15), "local", F, "african", 34, 167, .80, "locs", "black", [tee("white", sleeve=.30, hem_at=.0), trousers("denim", taper=.03), shoe("sneaker", "white")], dict(makeup=.5, african=1)),
    clara=("ploy", dict(ploy=.55), "tourist", F, "european", 33, 171, .08, "waves", "dark blond", [fit("sky", sleeve=.30), skirt("sky", length=.80, flare=.02), shoe("sandal", "brown")], dict(makeup=.3, european=1)),
    bee=("fah", dict(fah=.85), "local", F, "thai", 33, 168, .34, "bob", "black", [fit("plum", sleeve=.30), trousers("black", taper=.02), shoe("flat", "black")], dict(makeup=.6)),
    chai=("ton", dict(ton=.9), "moto_taxi", M, "thai", 36, 169, .56, "side_part", "black", [tee("grey", sleeve=.40), ("top", dict(sleeve=.02, hem_at=.05, neck=.24, wide=.05, ease=.010, slack=.9, under=.007, sim=False), C["orange"], .8), trousers("denim"), shoe("sneaker", "black")], dict()),
    lung=("ton", dict(ton=.8), "moto_taxi", M, "thai", 52, 166, .60, "brushed", "grey", [long_("white"), ("top", dict(sleeve=.02, hem_at=.05, neck=.24, wide=.05, ease=.010, slack=.9, under=.010, sim=False), C["orange"], .8), trousers("black"), shoe("sandal", "black")], dict(weight=.50)),
    somchai=("ton", dict(ton=1.0), "vendor", M, "thai", 48, 168, .54, "brushed", "black", [tee("red", ease=.012, slack=.5), shorts("khaki", ease=.024), shoe("sandal", "black")], dict(weight=.58)),
    krit=("ton", dict(ton=.65), "bar_host", M, "thai", 27, 176, .30, "curtains", "black", [long_("black", neck=.10, ease=.007, slack=1.0), trousers("black", taper=.02), shoe("leather", "black")], dict(weight=.34, muscle=.62)),
    win=("ton", dict(ton=.7), "office", M, "thai", 32, 173, .32, "side_part", "black", [long_("pale", ease=.009, slack=.9), trousers("navy"), shoe("leather", "brown")], dict(weight=.40)),
    nat=("ton", dict(ton=.6), "local", M, "thai", 26, 174, .38, "quiff", "black", [tee("black", sleeve=.46, ease=.012, slack=.5), shorts("grey"), shoe("sneaker", "white")], dict(weight=.36, muscle=.62)),
    pong=("ton", dict(ton=.85), "guard", M, "thai", 44, 170, .52, "crop", "black", [shirt("sky", ease=.008, slack=.9), trousers("navy"), shoe("leather", "black")], dict(weight=.48)),
    ken=("ton", dict(ton=.5), "local", M, "thai", 27, 173, .26, "quiff", "brown", [camp("sky"), trousers("black", taper=.0, ease=.024), shoe("sneaker", "white")], dict(weight=.34, muscle=.60)),
    marc=("ton", dict(ton=.35), "tourist", M, "european", 34, 182, .14, "quiff", "brown", [camp("mint"), shorts("sand"), shoe("sneaker", "white")], dict(weight=.42, muscle=.66, european=1)),
    kofi=("theo", dict(theo=.85), "local", M, "african", 37, 180, .84, "afro", "black", [tee("orange", ease=.009, slack=.8), trousers("denim"), shoe("sneaker", "white")], dict(weight=.42, muscle=.70, beard="short_beard")),
    mali=("ploy", dict(ploy=.45, fah=.45), "bar_host", F, "thai", 27, 164, .42, "waves", "black", [long_("plum", neck=.09, wide=.10, ease=.005, slack=1.3), skirt("plum", length=.62), shoe("flat", "black")], dict(makeup=.9, look="grand")),
    tida=("fah", dict(fah=.7, ploy=.2), "bar_host", F, "thai", 31, 170, .36, "waves", "black", [fit("gold", neck=.05), skirt("gold", length=.58), shoe("flat", "brown")], dict(makeup=1.0, weight=.32, look="grand")),
    ploypin=("fah", dict(fah=.35, ploy=.35), "bar_host", F, "luk_khrueng", 28, 168, .18, "ponytail", "brown", [long_("plum", neck=.0, ease=.011, slack=.8), shorts("denim", length=.52, ease=.014), shoe("flat", "black")], dict(makeup=.8, european=.45, look="doll")),
    nina=("fah", dict(fah=.40, ploy=.20), "local", F, "african", 28, 172, .70, "ponytail", "black", [fit("red", neck=.05), skirt("red", length=.64), shoe("flat", "black")], dict(makeup=.8, african=1, look="grand")),
    yaai=("ploy", dict(ploy=.55), "vendor", F, "thai", 66, 152, .56, "low_bun", "grey", [shirt("rose", sleeve=.60, ease=.014, slack=.4), trousers("plum", ease=.030), shoe("sandal", "brown")], dict(weight=.60, look="warm")),
    boat=("ton", dict(ton=.6), "bar_host", M, "thai", 29, 178, .44, "side_part", "black", [tee("white", sleeve=.44, ease=.006, slack=1.0), trousers("black", taper=.02), shoe("leather", "black")], dict(weight=.32, muscle=.78, look="clean")),
    malik=("theo", dict(theo=.55), "local", M, "african", 29, 184, .76, "locs", "black", [camp("plum"), trousers("sand", ease=.026), shoe("sneaker", "white")], dict(weight=.36, muscle=.68, beard="stubble", look="boyish")),
    ek=("ton", dict(ton=.75), "vendor", M, "thai", 39, 172, .58, "crop", "black", [tee("green", ease=.014, slack=.4), shorts("denim", ease=.026), shoe("sandal", "black")], dict(weight=.78, look="warm")),
    fon=("ploy", dict(ploy=.35, fah=.65), "local", F, "thai", 27, 164, .32, "ponytail", "black", [fit("white"), skirt("denim", length=.60), shoe("sneaker", "white")], dict(makeup=.6, look="soft")),
    jum=("fah", dict(fah=.45, ploy=.25), "bar_host", F, "thai", 32, 163, .46, "bob_fringe", "black", [long_("teal", neck=.08, wide=.09, ease=.005, slack=1.3), skirt("teal", length=.70), shoe("flat", "black")], dict(makeup=.9, look="sharp")),
    art=("ton", dict(ton=.45), "local", M, "thai", 26, 172, .40, "curtains", "black", [camp("plum"), trousers("black", ease=.028), shoe("sneaker", "white")], dict(weight=.24, muscle=.50, look="boyish")),
    golf=("ton", dict(ton=.8), "moto_taxi", M, "thai", 30, 174, .62, "crop", "black", [tee("black", sleeve=.44), ("top", dict(sleeve=.02, hem_at=.05, neck=.24, wide=.05, ease=.010, slack=.9, under=.007, sim=False), C["orange"], .8), trousers("denim"), shoe("sneaker", "black")], dict(muscle=.75, look="rugged")),
    tong=("ton", dict(ton=.9), "local", M, "thai", 63, 165, .58, "brushed", "grey", [shirt("sky", ease=.014, slack=.4), trousers("khaki"), shoe("sandal", "brown")], dict(weight=.52, look="warm")),
    ama=("fah", dict(fah=.35, ploy=.10), "local", F, "african", 29, 169, .76, "braid", "black", [long_("rose", neck=.08, wide=.09, ease=.005, slack=1.3), trousers("black", taper=.03, ease=.010), shoe("flat", "black")], dict(makeup=.8, african=1, look="sharp")),
    dre=("theo", dict(theo=.60), "local", M, "african", 34, 181, .80, "afro", "black", [tee("black", sleeve=.46, ease=.010, slack=.6), trousers("olive", ease=.022), shoe("sneaker", "white")], dict(weight=.48, muscle=.78, beard="stubble", look="rugged")),
)


def dainty(w):
    """a woman's evening top is cut close: slim straps of a sleeve and an open neckline, never a boxy t-shirt"""
    return (w[0], dict(w[1], sleeve=.26, neck=max(.075, w[1]["neck"]), wide=.095, ease=.005, slack=1.4, under=.006), *w[2:]) if w[0] == "top" and w[1]["sleeve"] == .30 else w


BONE = {"jaw", "chin_width", "chin_height", "chin_out", "cheekbones", "cheek_full", "brow_height", "mouth_corners"}  # the kinds of good looks only touch the bones: the features are chosen one by one in features.py


def settle(w):
    """two pushes in opposite directions leave only what is left over, so nothing is ever strained both ways"""
    out = dict(w)
    for a, b in (("-decr", "-incr"), ("-down", "-up"), ("-in", "-out"), ("-concave", "-convex"), ("-backward", "-forward"), ("-compress", "-uncompress")):
        for k in w:
            q = k[:-len(a)] + b if k.endswith(a) else None
            if q and q in w: m = min(w[k], w[q]); out[k] -= m; out[q] -= m
    return out


def solved(p, n):
    """a face solved on both its portraits (face3d.py) replaces the old sliders and everything that used to be pushed on top of them"""
    import face3d_field
    if face3d_field.has(n): p["fit"] = [tuple(x) for x in face3d_field.shape(n)]; p["finish"] = n; p.pop("true", None)


def person(n):
    if n in cast.CAST:
        p = cast.person(n)
        if p["gender"] == "woman": p["body"] = {k: W.get(k, 0) for k in p["body"]}; p["build"].update(bust=.62, proportions=.72); p["wear"] = [dainty(w) for w in p["wear"]]; p["hair"]["style"] = p["hair"]["style"] if features.traced(n) else {"low_bun": "waves"}.get(p["hair"]["style"], p["hair"]["style"])
        p["true"] = ([(n, 1.0)], ()); solved(p, n); p["fit"] = list(p["fit"]) + list(cast.CAST[n].get("more", ())); features.give(p, n); return p, n
    base, mix, role, gender, frm, age, cm, tone, hair, colour, wear, x = CROWD[n]; mix = features.W[n][0]; base = "theo" if x.get("african") else features.W[n][6] if features.W[n][6] in cast.CAST else base; r = np.random.default_rng(sum(map(ord, n)) * 77); fem = gender in (F, "trans_woman"); mid = gender == "nonbinary"
    p = recipe.person(sum(map(ord, n)) * 13, role=role, gender=gender, ancestry=frm, age=age, skin=tone, frame=x.get("frame", .95 if fem else .5 if mid else .04), face=.92 if fem else .5 if mid else .10, style=.94 if fem else .5 if mid else .10, move=float(r.uniform(.78, .92) if fem else .5 if mid else r.uniform(.08, .24)))
    old = [(w[0], dict(w[1], slack=min(w[1]["slack"], .30)), *w[2:]) if w[0] == "top" and not fem else dainty(w) if fem else w for w in wear]  # a man's shirt drops straight from the chest
    if x.get("under"): old = [tee(x["under"], sleeve=.40, hem_at=.02, ease=.004, slack=1.2, name="top-tee")] + old
    if sum(w[0] == "top" for w in old) > 1: old[0][1]["name"] = "top-tee"
    p.update(name=n, cm=cm, wear=old, beard=x.get("beard", "none"), makeup=x.get("makeup", 0), head=dict(shape="head/head-oval", amount=.2)); p["hair"].update(style=hair, colour=colour, thick=1.0); p["marks"]["moles"] = 0
    p["build"].update(weight=x.get("weight", .36 if fem else .42), muscle=x.get("muscle", .50 if fem else .58), proportions=.72 if fem else .60, bust=float(np.clip(r.normal(.60, .06), .48, .70)))
    p["body"] = {k: ({**W}.get(k, 0) if fem else MEN.get(k, 0)) + float(r.normal(0, .07)) for k in p["body"]}; w = {}
    for b, a in mix.items():
        for path, v in cast._fits()[b]["shape"]:
            if fem and cast.CAST[b]["who"]["gender"] == "man" and not path.startswith(("nose/", "mouth/", "eyes/")): continue  # she has his people's nose, lips and eyes, never his jaw
            w[path] = w.get(path, 0) + v * a
    for k, (lo, hi) in recipe.FACE.items():
        if k in ("nose_hump", "eye_bags", "face_fat", "ear_out"): continue
        v = float(np.clip(r.normal((LOOKS[x.get("look") or KIND_OF[n]].get(k, 0) if k in BONE else 0) + (FEM.get(k, 0) * .55 if fem else 0), .06 if fem else .10), -.95, .95)) * body.STRENGTH.get(k, .8)
        for side in ("l", "r") if "*" in lo else ("",): q = (hi if v > 0 else lo).replace("*", side); w[q] = w.get(q, 0) + abs(v)
    for k, v in features.shapes(n).items(): w[k] = w.get(k, 0) + v
    w = settle(w)
    import face3d_field
    if face3d_field.has(n): solved(p, n); features.give(p, n); p["feat"]["skin"] = base; p["push"] = 1.0
    else: p["fit"] = [(k, float(min(.95, v))) for k, v in w.items() if v > .01]; p["push"] = 1.0; p["true"] = (list(mix.items()), tuple(b for b in mix if fem and cast.CAST[b]["who"]["gender"] == "man")); features.give(p, n); p["feat"]["skin"] = base
    if x.get("african"): p["race"] = dict(asian=.05, caucasian=.05, african=.90)
    if x.get("european"): p["race"] = dict(asian=1 - .85 * x["european"] - .05, caucasian=.85 * x["european"], african=.05)
    return p, base


def lin(t): i = min(4, int(t * 5)); f = t * 5 - i; c = np.array(TONES[i]) * (1 - f) + np.array(TONES[i + 1]) * f; c = c / 255; return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def cut(A, want, guard=None):
    """corners in, fewer corners out: collapse edges, keeping place, map, colour, kind and weights"""
    n = len(A) // 3; _, first, inv = np.unique(np.c_[(A[:, :3] * 2e5).round(), (A[:, 14:15] * 100).round()], axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); f = inv.reshape(-1, 3); ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f, L = f[ok], np.arange(len(A)).reshape(-1, 3)[ok]
    me = bpy.data.meshes.new("l"); me.from_pydata(A[first][:, :3].tolist(), [], f.tolist()); me.update(); o = bpy.data.objects.new("l", me); bpy.context.collection.objects.link(o); V = np.array([l.vertex_index for l in me.loops]).reshape(-1, 3); assert (V == f).all(); L = L.ravel()
    for k, (i, j) in enumerate(((9, 10), (11, 12), (13, 14))): u = me.uv_layers.new(name=f"u{k}"); u.data.foreach_set("uv", A[L][:, [i, j]].astype("f").ravel())
    bones = sorted({int(b) for b in np.unique(A[:, 15:19])}); vg = {b: o.vertex_groups.new(name=str(b)) for b in bones}
    for i, c in enumerate(first):
        for b, w in zip(A[c, 15:19], A[c, 19:23]):
            if w > 0: vg[int(b)].add([i], float(w), "ADD")
    if want < len(f):
        m = o.modifiers.new("d", "DECIMATE"); m.ratio = want / len(f)
        if guard is not None: g = o.vertex_groups.new(name="keep"); q = guard(A[first]); [g.add([i], float(1 - q[i]), "REPLACE") for i in range(len(q))]; m.vertex_group, m.vertex_group_factor = "keep", 2.2
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get())
    for q in me.polygons: q.use_smooth = True
    me.calc_loop_triangles(); L = np.array([t.loops[:] for t in me.loop_triangles]).ravel(); V = np.array([l.vertex_index for l in me.loops])[L]; co = np.array([v.co[:] for v in me.vertices]); no = np.array([v.normal[:] for v in me.vertices]); uv = [np.array([l.uv[:] for l in me.uv_layers[f"u{k}"].data])[L] for k in range(3)]; Wt = np.zeros((len(co), 53)); nm = [g.name for g in o.vertex_groups]
    for v in me.vertices:
        for w in v.groups:
            if nm[w.group] != "keep": Wt[v.index, int(nm[w.group])] += w.weight
    i = np.argsort(-Wt, 1)[:, :4]; w = np.take_along_axis(Wt, i, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-6); bpy.data.objects.remove(o); return np.c_[co[V], no[V], no[V], uv[0], uv[1], uv[2], i[V], w[V]]


def thin(A, share, rng, wide=1.0):
    """hair is many locks: fewer of them, not blunter ones"""
    _, inv = np.unique((A[:, :3] * 2e5).round(), axis=0, return_inverse=True); inv = inv.ravel(); f = inv.reshape(-1, 3); par = np.arange(inv.max() + 1)
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for a, b, c in f: a, b, c = find(a), find(b), find(c); par[b] = a; par[find(c)] = a
    r = np.array([find(a) for a in f[:, 0]]); u = np.unique(r); keep = rng.permutation(u)[:max(1, int(len(u) * share))]; return A[np.repeat(np.isin(r, keep), 3)]


def under(parts, bones):
    """What lies under clothes moves with the clothes, whatever the outfit and whatever the pose, so skin can never come through.
    Skin takes the weights of the cloth over it, and gets its own back over the first few centimetres past the hem. A shirt does the same to what it hangs over."""
    from mathutils.kdtree import KDTree
    full = lambda A: (lambda M: (np.add.at(M, (np.repeat(np.arange(len(A)), 4), A[:, 15:19].astype(int).ravel()), A[:, 19:23].ravel()), M)[1])(np.zeros((len(A), len(bones))))
    def follow(A, over, reach, fade, tuck=0., ease=None):
        C = np.concatenate(over); C = C[np.unique(C[:, :3].round(4), axis=0, return_index=True)[1]]; T = KDTree(len(C)); [T.insert(q[:3].tolist(), i) for i, q in enumerate(C)]; T.balance(); WC, WA = full(C), full(A); U, inv = np.unique(A[:, :3].round(5), axis=0, return_inverse=True); inv = inv.ravel(); g = np.zeros(len(U)); M = np.zeros((len(U), len(bones)))
        for i, q in enumerate(U):
            near = T.find_n(q.tolist(), 5); d0 = near[0][2]
            if d0 > reach + fade: continue
            w = np.array([1 / (d + .002) ** 2 for _, _, d in near]); M[i] = (WC[[j for _, j, _ in near]] * w[:, None]).sum(0) / w.sum(); g[i] = min(1, max(0, 1 - (d0 - reach) / fade))
        k = g[inv][:, None]; W = WA * (1 - k) + M[inv] * k; A = A.copy(); A[:, :3] -= A[:, 3:6] * tuck * np.clip((k - .5) / .5, 0, 1) * (1 if ease is None else ease); i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); A = A.copy(); A[:, 15:19] = i; A[:, 19:23] = w / np.maximum(w.sum(1, keepdims=True), 1e-6); return A
    low = [A for a, A in parts if a in ("trousers", "skirt")]; tops = [A for a, A in parts if a == "top"]; out = []
    for a, A in parts:
        A = A.astype("f8")
        if a in ("trousers", "skirt") and tops: hem = min(t[:, 2].min() for t in tops); up = A[:, 2] > hem - .02; B = follow(A, tops, .014, .03); A = np.where(up[:, None], B, A)
        if a == "skin":
            H = np.unique(next(q for b, q in parts if b == "head")[:, :3].round(4), axis=0); H = H[H[:, 2] < H[:, 2].min() + .06]; R = KDTree(len(H)); [R.insert(q.tolist(), i) for i, q in enumerate(H)]; R.balance()  # the neck is not tucked in where it joins the head, or there is a step to see under
            A = follow(A, tops + low, .013, .035, .009, np.array([min(1, max(0, (R.find(q)[2] - .006) / .03)) for q in A[:, :3].tolist()])[:, None])
        out.append((a, A))
    return out


def one(n):
    t0 = time.time(); p, base = person(n); export.person(n, p); X = export.person.last; J, bones = X["J"], X["bones"]; head = json.load(open(f"{OUT}/{n}.json")); co = np.load(f"{OUT}/{n}-co.npy"); parts = under(X["parts"], X["bones"]); tone = lin(p["skin"]) / lin(cast.CAST[base]["who"]["skin"]); rng = np.random.default_rng(3)
    k = (J["head-2"].z - J["head"].z) / .133; eye = np.array(J["l-eye"]) if "l-eye" in J else np.array([.03, J["head"].y - .1, J["head"].z + .06])
    face = lambda A: np.clip(1.25 - np.linalg.norm((A[:, :3] - [0, eye[1], eye[2] - .035 * k]) / [.055 * k, .07 * k, .075 * k], axis=1), 0, 1); hand = lambda A: np.clip((.9 - np.abs(A[:, 2] - J["l-hand"].z) / .3), 0, 1) * (np.abs(A[:, 0]) > J["l-hand"].x - .02)
    low = np.array([b.startswith("lowerarm") for b in bones]); grip = np.array([b.startswith(("hand", "thumb", "index", "middle", "ring", "pinky")) for b in bones]); arm = lambda A: np.maximum(np.maximum(.6 * hand(A), .62 * (A[:, 19:23] * grip[A[:, 15:19].astype(int)]).sum(1)), .80 * (A[:, 19:23] * low[A[:, 15:19].astype(int)]).sum(1))  # a forearm keeps rings of points along it, or it pinches when the hand turns over
    chest = lambda A: np.clip((A[:, 2] - (J["neck"].z - .16 * k)) / (.05 * k), 0, 1) * np.clip((.15 * k - np.abs(A[:, 0])) / (.03 * k), 0, 1)
    me = X["o"].data; me.calc_loop_triangles(); vc = np.array([v.co[:] for v in me.vertices]); vn = np.array([v.normal[:] for v in me.vertices]); bs = set(int(i) for i in body.ids(X["o"], "body")); tt = np.array([t.vertices[:] for t in me.loop_triangles if all(i in bs for i in t.vertices)]); whole = BVHTree.FromPolygons(vc.tolist(), tt.tolist())

    def true(A):
        """skin is lit by the whole body it was cut from, so there is no seam where two pieces meet and no facets where points were saved"""
        U, inv = np.unique(A[:, :3].round(5), axis=0, return_inverse=True); inv = inv.ravel(); N = np.zeros_like(U); w = np.zeros(len(U))
        for i, q in enumerate(U):
            p_, _n, j, d_ = whole.find_nearest(q.tolist())
            if j is None: continue
            a, b, c = vc[tt[j]]; v0, v1, v2 = b - a, c - a, np.array(p_) - a; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; dn = max(d00 * d11 - d01 * d01, 1e-18); y = (d11 * d20 - d01 * d21) / dn; z = (d00 * d21 - d01 * d20) / dn; N[i] = vn[tt[j]].T @ [1 - y - z, y, z]; w[i] = np.clip(1 - (d_ - .012) / .02, 0, 1)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); g = w[inv][:, None]; O = A[:, 3:6] / np.maximum(np.linalg.norm(A[:, 3:6], axis=1, keepdims=True), 1e-9); A = A.copy(); g = g * ((O * N[inv]).sum(1, keepdims=True) > .2); A[:, 3:6] = O * (1 - g) + N[inv] * g; return A
    lods = []
    for lv in range(3):
        out = []
        for a, A in parts:
            A = A.astype("f8"); t = len(A) // 3
            if a in ("trousers", "skirt"): A[:, 14] = 1.2  # what is worn below, so it can be another colour on another night
            if a == "head": A = true(cut(A, (10500, 3200, 420)[lv], face))
            elif a == "skin": A = true(cut(A, (8800, 2300, 560)[lv], (lambda B: np.maximum.reduce([arm(B), chest(B), np.maximum(.7 * np.clip(1.6 - np.abs(B[:, 2] - J["l-knee"].z) / (.05 * k), 0, 1), .5 * (B[:, 2] < J["l-knee"].z)) * (np.abs(B[:, 0]) < J["l-hand"].x - .02)])) if lv < 2 else None))
            elif a in ("top", "trousers", "skirt"): A = export.dress.plain(A) if lv else A; A = cut(A, int(t * (.80, .28, .06)[lv]), export.dress.hemline(A) if lv == 1 else None)
            elif a == "shoes": A = cut(A, int(t * (1, .6, .2)[lv]))
            elif a == "cap": A = cut(A, int(t * (1, .7, .35)[lv]))
            elif a == "hair": A = thin(A, (1, 1, .5)[lv], rng); A = cut(A, int(min(len(A) // 3, (24000, 5200, 340)[lv])))
            elif a == "eye":
                if lv == 2: continue
                if lv == 1: A = cut(A, t // 3)
            out.append(A)
        lods.append(np.concatenate(out))
    # how open each point is to the night around it
    S = lods[1][:, :3]; tree = BVHTree.FromPolygons(S.tolist(), np.arange(len(S)).reshape(-1, 3).tolist()); d = rng.normal(size=(36, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); d[:, 2] = np.where(rng.random(36) < .7, np.abs(d[:, 2]), d[:, 2]); vs, ix, rng_ = [], [], []; 
    for A in lods:
        N = A[:, 3:6] / np.maximum(np.linalg.norm(A[:, 3:6], axis=1, keepdims=True), 1e-6); kd = np.array([min(KIND, key=lambda q: abs(q - x)) for x in np.unique(A[:, 14].round(2))]); u = np.unique(A[:, 14].round(2)); code = np.array([KIND[x] for x in kd])[np.searchsorted(u, A[:, 14].round(2))]
        col = A[:, 11:14].copy(); sk = code < 2; col[sk] = tone / 2.5; W4 = (A[:, 19:23] * 255).round(); W4[:, 0] += 255 - W4.sum(1)
        row = np.zeros(len(A), dtype=[("p", "<i2", 4), ("n", "i1", 4), ("u", "<u2", 2), ("c", "u1", 4), ("b", "u1", 4), ("w", "u1", 4)]); row["p"][:, :3] = (A[:, :3] / 2.2 * 32767).round(); row["n"][:, :3] = (N * 127).round(); row["n"][:, 3] = code; row["u"] = ((np.clip(A[:, 9:11], -2, 2) + 2) / 4 * 65535).round(); row["c"][:, :3] = (np.sqrt(np.clip(col, 0, 1)) * 255).round(); row["c"][:, 3] = join.mark(A[:, :3], np.where(sk, code, 9), co); row["c"][code == 6, 3] = join.rim(A[code == 6, :3]); row["b"] = A[:, 15:19]; row["w"] = np.clip(W4, 0, 255)
        q, inv = np.unique(row.view("V28"), return_inverse=True); q = q.view(row.dtype).copy(); inv = inv.ravel(); P = q["p"][:, :3] / 32767 * 2.2; NN = q["n"][:, :3] / 127.0; ao = np.empty(len(q))
        for i in range(len(q)):
            c = d @ NN[i]; o = P[i] + NN[i] * .006; hit = tot = 0
            for j in np.flatnonzero(c > .12): tot += c[j]; h = tree.ray_cast(o.tolist(), d[j].tolist(), .30); hit += c[j] * (1 - h[3] / .30) if h[0] is not None else 0
            ao[i] = 1 - hit / max(tot, 1e-6)
        q["p"][:, 3] = (np.clip(ao, 0, 1) * 32767).round(); assert len(q) < 65536; f = inv.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; f = f[np.argsort(f.min(1), kind="stable")]; import repal; q["p"][:, 3] = repal.calm(q, f, p["cm"] / 100); vs.append(q); ix.append(f.astype("<u2"))
    pl = np.load(skin.WORK + "/planes.npz"); T, fc = pl["T"], pl["face"]; q = np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]); NP = np.zeros((256, 3)); ok = fc >= 0; np.add.at(NP, fc[ok], q[ok]); NP /= np.maximum(np.linalg.norm(NP, axis=1, keepdims=True), 1e-12)
    blob, at, lod = [], 0, []
    # the closest version carries the face rig: the points that can move come first, and an older reader still sees a body
    import face_rig
    F_ = np.load(skin.WORK + "/std.npz")["T"]; eye_ = np.concatenate([A for a, A in parts if a == "eye"]); vs[0], ix[0], rig_, morph = face_rig.pack(vs[0], ix[0], eye_, co, p["race"], F_, lambda *a: print("STREET", n, *a), own=n)
    import drape; fold_, folds = drape.pack(n, vs, ix, rig_["n"]) if drape.ready(n) else (None, b"")  # the two friends' shirts are cloth: how it lies wherever an arm goes
    for q, f in zip(vs, ix):
        a, b = q.tobytes(), f.tobytes(); b += b"\0" * (-len(b) % 4); lod.append(dict(v=at, nv=len(q), i=at + len(a), ni=int(f.size))); blob += [a, b]; at += len(a) + len(b)
    pal = np.c_[(NP * 127).round(), np.zeros(256)].astype("i1").tobytes(); blob.append(pal); rig_["at"] = at + len(pal); blob.append(morph)
    if fold_: pad = -len(morph) % 4; blob += [b"\0" * pad, folds]; fold_["at"] = at + len(pal) + len(morph) + pad
    h = json.dumps(dict(name=n, base=list(cast.CAST).index(base), person=head["person"], bones=[dict(name=b["name"], parent=b["parent"], head=[round(v, 5) for v in b["head"]], tail=[round(v, 5) for v in b["tail"]]) for b in head["bones"]], head=head["head"], tall=p["cm"] / 100, wear=[[w[0], [round(float(v), 4) for v in w[2]]] for w in p["wear"]], hair=p["hair"]["style"], shoe=next(w[1] for w in p["wear"] if w[0] == "shoes"), lod=lod, pal=at, face=rig_, **(dict(fold=fold_) if fold_ else {}))).encode(); h += b" " * (-len(h) % 4); os.makedirs(TO, exist_ok=True); z = zlib.compressobj(9, zlib.DEFLATED, -15); raw = z.compress(np.uint32(len(h)).tobytes() + h + b"".join(blob)) + z.flush(); open(f"{TO}/{n}.bin", "wb").write(raw); print("STREET", n, [(len(q), len(f)) for q, f in zip(vs, ix)], "KB", len(raw) // 1024, round(time.time() - t0, 1), "s", flush=True)


if __name__ == "__main__":
    for n in sys.argv[sys.argv.index("--") + 1:-1]: one(n)
