"""The two people of the story "two nights" (plan/Krung Phi two nights story.md): JONAS and KAEW. They are made by the same engine as everybody on the
street, but everything that is theirs is in this one file, so nobody else's rows, numbers or files change.

    python story.py grow [names]     bones and features, mixed by hand and not by chance (writes solved/<name>.* and work/people/own-<name>.npz)
    sh blender.sh story.py build [names]     the whole body, and what they wear that nobody else has: his bum bag, her hoops and hair clip
    python story.py balance [names]  the last hand on the features, after a first build; then build again
    python story.py paint [names]    their own skin
    python story.py pack [names]     their pictures, and their rows of the list, in list order after everybody else
Everything for the game goes to STORY_TO (a folder of our own while we work), or to app/public/packs/people when it is not set."""
import json, math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
try: import bpy; BLENDER = True
except ImportError:
    from unittest.mock import MagicMock
    for k in ("bpy", "bmesh", "mathutils", "mathutils.kdtree", "mathutils.bvhtree", "body", "export", "planes"): sys.modules.setdefault(k, MagicMock())
    BLENDER = False
import cast, features, human, skin, street
if not BLENDER: import balance, beard  # (Blender has neither cv2 nor SciPy, and needs neither)
TO = os.path.abspath(os.environ.get("STORY_TO") or os.path.join(HERE, "../../app/public/packs/people")); NAMES = ("jonas", "kaew")
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------------------------------------------------------------- who they are
C = dict(butter=(.40, .28, .098), light=(.215, .29, .385), jeans=(.050, .082, .140), tan=(.30, .15, .065)); street.C.update(C)
skin.HAIR.setdefault("light brown", (.150, .090, .052)); skin.IRIS.setdefault("sea", (.050, .072, .090))
ROWS = dict(
    jonas=("bank", dict(bank=.20, lek=.20), "tourist", street.M, "european", 29, 186, .12, "pushed_back", "light brown", [street.tee("white", sleeve=.46, hem_at=.035, ease=.014, slack=.3), street.shorts("jeans", length=.76, ease=.025), street.shoe("sneaker", "white")], dict(weight=.53, muscle=.50, european=1, beard="stubble", look="warm")),
    kaew=("pim", dict(pim=.40, mai=.25, nok=.20), "local", street.F, "thai", 32, 150, .42, "clip_bun", "black", [street.tee("butter", sleeve=.31, hem_at=-.040, neck=.022, wide=.070, ease=.010, slack=.66), street.shorts("light", length=.44, ease=.019, waist=.018), street.shoe("sandal", "tan")], dict(weight=.31, muscle=.38, makeup=.12, look="warm")))
FACE = dict(jonas=(dict(bank=.20, lek=.20), "straight", "smile", "soft", "soft", "low", "bank", None), kaew=(dict(pim=.40, mai=.25, nok=.20), "low", "smile", "round", "soft", "middle", "pim", None))
# whose bones, eyes, nose and mouth, chosen and not drawn by lot. A European keeps only a share of a Thai face's measures (size)
MIX = dict(
    jonas=(dict(bones=dict(lek=.55, bank=.45), eyes=dict(lek=.7, bank=.3), nose=dict(bank=.6, lek=.4), mouth=dict(lek=.65, bank=.35)), dict(eyes=.40, nose=.25, mouth=.45, bones=.40)),
    kaew=(dict(bones=dict(pim=.62, mai=.22, nok=.16), eyes=dict(pim=.55, mai=.25, nok=.20), nose=dict(nok=.62, pim=.25, mai=.13), mouth=dict(pim=.55, nok=.25, mai=.20)), dict(eyes=1., nose=1., mouth=1., bones=1.)))
# what makes the head theirs, in the body maker's own words
MORE = dict(
    jonas={"head/head-oval": .10, "head/head-fat-incr": .12, "cheek/l-cheek-volume-incr": .40, "cheek/r-cheek-volume-incr": .37, "chin/chin-bones-decr": .32, "chin/chin-height-decr": .16, "nose/nose-scale-depth-incr": .18, "nose/nose-width2-incr": .10, "ears/l-ear-scale-incr": .16, "ears/r-ear-scale-incr": .16},
    kaew={"head/head-round": .30, "head/head-fat-decr": .10, "cheek/l-cheek-volume-incr": .18, "cheek/r-cheek-volume-incr": .20, "cheek/l-cheek-bones-incr": .15, "cheek/r-cheek-bones-incr": .15, "chin/chin-bones-decr": .46, "chin/chin-height-decr": .22, "nose/nose-greek-decr": .20, "nose/nose-width1-incr": .15})
PLAN = dict(kaew=dict(nose=.300, mouth=.410, up=.056, low=.072, jaw=.96, tip=0, full=.7, eye=.70, open=.022, brow=(1.1, .5, .70), under=.20), jonas=dict(nose=.262, mouth=.385, up=.041, low=.062, jaw=.98, tip=0, full=.35, eye=.30, open=.012, brow=(.2, -.1, .74), under=.2))
NOSE = dict(kaew=dict(tip=8.6, up=.4, drop=2.2, out=.2, wing=(7.2, 9.4, 7.8), crease=1.0, bridge=(-.5, -.4), slim=.9, strip=1.6))  # nose.py: a round tip with wings of its own, not a flat cut underneath
TINT = dict(jonas=(1.02, 1.13, 1.15))  # the sun has caught his face; his arms and legs are only fair
SMILE = dict(jonas=.22, kaew=0)  # how much of a real smile (face_rig.py, corners, cheeks and lids together) lies in the face at rest
EXTRA = [x for x in (("legs", "upperleg-fat-decr", .30), ("legs", "lowerleg-fat-decr", .20)) if os.path.exists(f"{skin.WORK}/blender/extensions/blender_org/mpfb/data/targets/{x[0]}/l-{x[1]}.target.gz")]
_arm = lambda **k: [(f"arms/{q}-{p.replace('_', '-')}-incr", v) for q in "lr" for p, v in k.items()]
LIMB = dict(  # ordinary measures, each beside their own group in the ANSUR II survey (work/people/ansur/groups.txt; anatomy.py measures): the middle of it for him, the slim side of it for her. No "ideal" figure, no squeezed waist
    jonas=[("arms/measure-upperarm-length-incr", .38), ("hands/l-hand-scale-decr", .15), ("hands/r-hand-scale-decr", .15), ("neck/neck-scale-horiz-decr", .40), ("neck/neck-scale-depth-decr", .40)] + _arm(lowerarm_scale_depth=.7, lowerarm_scale_vert=.9, lowerarm_muscle=.3),
    kaew=[("arms/measure-upperarm-length-incr", .20), ("arms/measure-lowerarm-length-incr", .38), ("hands/l-hand-scale-decr", .08), ("hands/r-hand-scale-decr", .08), ("feet/l-foot-scale-decr", .10), ("feet/r-foot-scale-decr", .10), ("neck/neck-scale-vert-decr", .05), ("neck/neck-scale-horiz-incr", .40), ("neck/neck-scale-depth-incr", .40), ("torso/torso-scale-vert-decr", .20), ("torso/torso-scale-depth-incr", .40), ("torso/measure-bust-circ-decr", .22)] + _arm(lowerarm_scale_depth=.5, lowerarm_scale_vert=.7, upperarm_scale_depth=.35, upperarm_scale_vert=.45))
HAND = dict(kaew=[-0.008, 0.025, 0.088, 0.5])  # how her hand lies on her hip (style.ts, hip): found by hip.mjs, the way that touches most and goes in least
BODY = dict(jonas=dict(belly=0, waist=.35, shoulders=-.45, hips=-.95, arm_muscle=.35, neck=-.25, thighs=0, calves=.05), kaew=dict(waist=-.45, hips=-.90, thighs=.10, calves=.12, shoulders=-.60, arm_muscle=-.10, neck=-.25))
MOVES = dict(jonas=dict(energy=.66, warmth=.92, nerve=.62, patience=.70, curiosity=.90), kaew=dict(energy=.58, warmth=.95, nerve=.92, patience=.55, curiosity=.70))
street.CROWD.update(ROWS); features.W.update(FACE); features.MEN_.add("jonas"); features.LID.setdefault("round", features.LID["soft"])
if not BLENDER: balance.PLAN.update(PLAN); beard.CAST["jonas"] = ("lek", .20, .06)


# ---------------------------------------------------------------- bones
def grow(n):
    import face3d_field as F, grow as G
    was = G.recipe
    def recipe(q):
        if q not in MIX: return was(q)
        import zlib; _p, _s, fem, x, _r = was(q); parts, size = MIX[q]; return {k: dict(v) for k, v in parts.items()}, dict(size), fem, x, np.random.default_rng(zlib.crc32(("story2" + q).encode()))
    G.recipe = recipe; G.main(n); raw = F.raw(n)
    for k, v in MORE[n].items(): raw[k] = min(.95, raw.get(k, 0) + v)
    for k in list(raw):
        for a, b in (("-incr", "-decr"), ("-up", "-down"), ("-in", "-out")):
            t = k[:-len(a)] + b if k.endswith(a) else None
            if t in raw: m = min(raw[k], raw[t]); raw[k] -= m; raw[t] -= m
    F.keep(n, {k: v for k, v in raw.items() if v > .008}, 0.)
    f = f"{skin.WORK}/own-{n}.npz"; o = dict(np.load(f)); o["marks"] = np.zeros((0, 5)) if n == "jonas" else np.array([[.0425, -.112, 1.3515, .0011, .42]]); np.savez(f, **o); d = f"{skin.WORK}/story-{n}.npy"; os.path.exists(d) and F.add(n, np.load(d)); import face_rig; co = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]); e = face_rig.mixed(dict(asian=.9, caucasian=.05, african=.05) if n == "kaew" else dict(asian=.1, caucasian=.85, african=.05), {**face_rig.MIX["smile"], **face_rig.both("eye-*-slit", .30)}); q = F.field(n); k = min(len(q), len(e)); q[:k] += (e[:k] * SMILE[n] * ss(1.272, 1.294, co[:k, 2])[:, None]).astype("f"); np.save(f"{F.AT}/{n}.npy", q)  # what balance() last worked out is kept. Her one small mole, low on the left cheek


def even(n):
    """balance.py's last hand, with these two in its plan"""
    import subprocess, face3d_field as F, nose
    co = np.load(f"{skin.WORK}/out/{n}-co.npy"); import grow as G; was = G.recipe
    G.recipe = lambda q: (lambda w: (MIX[q][0], MIX[q][1], w[2], w[3], w[4]))(was(q)) if q in MIX else was(q); S = balance.S
    d = balance.hood(n, co); e, m = balance.move(co, PLAN[n], "again" not in sys.argv); d = d + e; print("BALANCE", n, "had", balance.shares(m), "sockets %.1f %.1f" % balance.socket(co[:len(S)].astype("f8")), "ledge %.1f ahead %.1f" % balance.ledge(co))
    c = co[:len(S)].astype("f8") + d; d = d + balance.calm(c); d = d + balance.unfold(co[:len(S)].astype("f8") + d); 
    old = F.field(n); k = min(len(old), len(d)); s = json.load(open(f"{skin.WORK}/out/{n}.json"))["person"]["scale"]; old[:k] += (d[:k] / s).astype("f"); np.save(f"{F.AT}/{n}.npy", old); g = f"{skin.WORK}/story-{n}.npy"; q = np.zeros_like(old); q[:k] = d[:k] / s; np.save(g, (np.load(g) if os.path.exists(g) else 0) + q); print("NOW", n, balance.shares(balance.measure(co[:len(S)] + d)))


# ---------------------------------------------------------------- the person as the body maker wants them
_person, NOW_ = street.person, [None]


def person(n):
    p, base = _person(n); NOW_[0] = n
    if n not in ROWS and human.ON[0]: p = human.apply(p, n)  # a body solved from the measures of real people like them (human.py)
    if n in ROWS:
        p["body"] = {k: BODY[n].get(k, 0) for k in p["body"]}; p["traits"] = dict(MOVES[n]); p["eyes"] = "sea" if n == "jonas" else "dark"; p["marks"]["freckles"] = .30 if n == "jonas" else 0; p["marks"]["moles"] = 0; p["lopsided"] = .05
        if n == "kaew": p["build"].update(bust=.18, height=.34, proportions=.50); p["fit"] = list(p["fit"]) + LIMB[n]; p["lean"].update(move=.80, style=.88, face=.92); p["wear"] = [w for w in ROWS[n][10]]
        else: p["build"].update(proportions=.42); p["fit"] = list(p["fit"]) + LIMB[n]; p["lean"].update(move=.22)
    return p, base


street.person = person


# ---------------------------------------------------------------- their skin
_own = skin.own_skin


def own_skin(c, P, N, base, p, which):
    c = _own(c, P, N, base, p, which)
    if p.get("name") == "jonas" and which == "head":  # three days of sun on skin that never tans: the nose, the tops of the cheeks, the forehead and the ears
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; b = skin.blob; m = np.maximum.reduce([.95 * b(P, (0, -.15, 1.372), (.015, .05, .020)), .80 * b(P, (.040, -.115, 1.372), (.021, .06, .012)), .55 * b(P, (0, -.13, 1.440), (.050, .07, .016)), .60 * skin.ss(-.045, -.020, y) * skin.ss(1.34, 1.36, z) * skin.ss(.060, .068, x), .35 * b(P, (0, -.13, 1.302), (.018, .05, .010))]); m = m * (.72 + .56 * skin.noise(P, 60, 2)); c = np.clip(c * (1 + m[..., None] * np.array([.03, -.27, -.25], "f")), 0, 1)
    if p.get("name") == "jonas" and which == "head":
        b = skin.stubble(P, 1.); g = skin.blur(b, 5); c = c * (1 - .30 * g[..., None]) + np.array([.17, .105, .075], "f") * .30 * g[..., None]; c = c * (1 - .46 * b[..., None]) + np.array([.115, .062, .036], "f") * .46 * b[..., None]  # light brown, cheek to cheek along the jaw
    return c


skin.own_skin = own_skin
_lighter, _lip, _paint = skin.lighter, skin.own_lip, skin.paint


def lighter(p):
    """Kaew's brown is measured on Nok, who is nearly as dark, and only the painted hands and neck come from Pim: lightened or darkened by a rule, a pale skin never becomes a brown one"""
    if p.get("name") != "kaew": return _lighter(p)
    q = dict(p, feat=dict(p["feat"], skin="nok")); return skin.true_tone("nok", "head") * _lighter(q) / skin.true_tone(p["feat"]["skin"], "head")


def own_lip(o, base, woman):
    c = _lip(o, base, woman); return (.35 * c + .65 * np.asarray(base) * (.80, .60, .56)).astype("f") if NOW_[0] == "jonas" else (.6 * c + .4 * np.asarray(base) * (.86, .55, .52)).astype("f") if NOW_[0] == "kaew" else c


def paint(p, which="body"):
    NOW_[0] = p.get("name"); was = skin.HAIR["light brown"]; skin.HAIR["light brown"] = (.130, .054, .024)  # laid thinly over pink skin, his own brown reads as khaki: brows and sideburns are painted redder and darker
    try:
        o = _paint(p, which)
        if which == "head" and NOW_[0] in SMILE: o = (lived_in(NOW_[0], o[0]), *o[1:])
        return o
    finally: skin.HAIR["light brown"] = was


_brow = features.brow_of


def brow_of(b, *a, **k):
    b = _brow(b, *a, **k); return {**b, "dark": .66} if NOW_[0] == "kaew" else {**b, "dark": .95} if NOW_[0] == "jonas" else b  # soft brows: powder and not ink


features.brow_of = brow_of
_lift = features.own_lift
features.own_lift = lambda name, q, P: _lift(name, q, P) + (np.interp(np.abs(P[..., 0]), [0, .030, .055], [.0085, .0075, 0]) if name == "jonas" else 0)  # his hair starts a little lower
skin.lighter, skin.own_lip, skin.paint = lighter, own_lip, paint
def softened(c, S, w, times=24, most=.0016):
    """bone and corners melted into one round form where w says so (0..1, a number a point): what stands out from its surroundings goes in and what lies deep comes out, never further than `most`, and nothing grows"""
    import face_rig as R; T = R.std()["T"]; T = T[(T < len(S)).all(1)]; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.unique(np.r_[e, e[:, ::-1]], axis=0); m = len(S); deg = np.maximum(np.bincount(e[:, 0], minlength=m), 1)[:, None]; near = lambda q: np.stack([np.bincount(e[:, 0], q[e[:, 1], j], m) for j in range(q.shape[1])], 1) / deg
    o = c.copy(); on = (w > 0)[:, None]
    for _ in range(times): o = np.where(on, .5 * o + .5 * near(o), o)
    d = o - c; a = d.copy()
    for _ in range(times): a = .5 * a + .5 * near(a)  # a round face shrinks when it is evened out: that part is not wanted, only the corners
    d = (d - a) * w[:, None]; l = np.linalg.norm(d, axis=1, keepdims=True); return c + d * np.minimum(1, most / np.maximum(l, 1e-9))


def rested(n, c, S):
    """their faces with nothing on their mind, the very last: the measures of ordinary grown people of their own kind and height (ANSUR II, work/people/ansur: White men for him, Asian women for her), a mouth that lies level, so that a smile is something that comes and goes (face.ts), and a jaw and cheeks without corners"""
    x, y, z = S.T; ax = np.abs(x); sg = np.sign(x); f = ss(-.012, -.055, y); own = np.arange(len(S)) < 13380; face = ss(1.262, 1.300, z) * ss(1.428, 1.396, z) * ss(.012, -.030, y); was = c.copy()
    if n == "jonas":  # grow() laid a share of the common smile into him, and it sits in the corners of his mouth as a smirk: most of it goes again. And his cheekbones stood 159 mm apart, where men of his height have 146: that was the box
        import face_rig as R; d = R.mixed(dict(asian=.1, caucasian=.85, african=.05), {q: v for q, v in R.MIX["smile"].items() if q.startswith("mouth")})[:len(S)]; c -= d * SMILE[n] * .85 * ss(1.272, 1.294, z)[:, None]
        c[:, 0] -= sg * .0058 * ss(.030, .068, ax) * face; c[:, 2] -= .0010 * ss(1.338, 1.300, z) * ss(1.258, 1.284, z) * f
    if n == "kaew":  # her head was a small one on top of being a small person's: shorter in the face and narrower in the skull than women of her height. How wide her face is, her nose and her eyes are her own and stay
        c[:, 0] -= sg * .0032 * ss(.038, .068, ax) * face; c[:, 0] *= 1 + .022 * ss(1.400, 1.430, z); c[:, 2] -= .0046 * ss(1.338, 1.300, z) * ss(1.258, 1.284, z) * f
        c[:, 2] -= .0012 * np.exp(-((ax - .0215) / .0085) ** 2 - ((z - 1.3338) / .0075) ** 2) * ss(-.07, -.10, y)
    for g in (-1, 1):  # an eyeball stays a ball: it goes where its socket goes
        b = ~own & (np.linalg.norm(S - [g * .0282, -.111, 1.397], axis=1) < .022); c[b] = was[b] + (c[b] - was[b]).mean(0)
    mouth_ = np.exp(-(ax / .030) ** 4 - ((z - 1.334) / .017) ** 4); nose_ = ss(.026, .019, ax) * ss(1.340, 1.347, z); eye_ = np.exp(-((ax - .029) / .023) ** 4 - ((z - 1.399) / .016) ** 4); w = own * ss(.018, -.020, y) * ss(1.268, 1.290, z) * ss(1.432, 1.412, z) * (1 - np.clip(mouth_ + nose_ + eye_, 0, 1)); return softened(c, S, w)


def brows(c, P, x, z, front):
    """his brows, hair by hair: the painted ones are taken off, the skin grown back, and some four hundred hairs a side laid where a brow has them: upright by the nose, lying over towards the temple, thin at the tail. Any lighter than this and they lie above the line where the game lays the shine of skin on them, and come out khaki (folk.glsl.ts, dry)"""
    import cv2; ss = skin.ss; Y3 = np.array([.25, .6, .15], "f")
    b = np.exp(-((x - 31) / 26) ** 8 - ((z - 1414) / 10.5) ** 8) * front; l = c @ Y3; use = b > .5; ok = ((l > .86 * np.percentile(l[use], 80)) * (b > .02)).astype("f"); ok = (skin.blur(ok, 2) > .97).astype("f") + 1e-4; sk = skin.blur(c * ok[..., None], 22) / skin.blur(ok, 22)[..., None]; d = np.clip(1 - l / np.maximum(sk @ Y3, 1e-3), 0, 1) * b
    X = np.arange(9, 57.); on = (d > .30) & use; q = np.array([np.percentile(z[m], (4, 96)) if (m := on & (np.abs(x - v) < .7)).sum() > 20 else (np.nan, np.nan) for v in X]); g = np.isfinite(q[:, 0]); X, lo, hi = X[g], q[g, 0], q[g, 1]; a_, e_ = X[0], X[-1]; far = ss(.004, .05, skin.blur(d, 2.0)) * b
    c = c * (1 - far[..., None]) + (sk * (1 + .05 * (skin.noise(P, 700, 132) - .5))[..., None]) * far[..., None]; r = np.random.default_rng(77); up = 4
    for s in (-1, 1):
        m = use & (np.sign(P[..., 0]) == s); rows, cols = np.nonzero(m); r0, r1, c0, c1 = rows.min() - 8, rows.max() + 9, cols.min() - 8, cols.max() + 9; f = lambda u, w: np.stack([np.ones_like(u), u, w, u * u, u * w, w * w, u ** 3, u * u * w, u * w * w, w ** 3], -1); u, w = (x[m] - 31) / 20, (z[m] - 1413) / 10; k = np.linalg.lstsq(f(u, w), np.stack([cols - c0, rows - r0], -1).astype("f8"), rcond=None)[0]
        ink = np.zeros(((r1 - r0) * up, (c1 - c0) * up), "f")
        for i in range(440):
            t = r.beta(1.10, 1.50); h = r.uniform(-1, 1); h = np.sign(h) * abs(h) ** .85; xx = a_ + .2 + r.normal(0, .8) * (t < .2) + t * (e_ - a_ - 4.5); L, H = np.interp(xx, X, lo), np.interp(xx, X, hi); mid, half = (L + H) / 2, (H - L) / 2; thin = (1 - .62 * ss(.45, 1, t)) * (.62 + .38 * ss(0, .22, t)); mid += half * (1 - thin) * .12 * ss(.4, .8, t); half *= thin * .94; mid -= 1.5 * ss(.68, 1, t)
            slope = np.interp(xx + 1.5, X, (lo + hi) / 2) - np.interp(xx - 1.5, X, (lo + hi) / 2); run = np.arctan2(slope, 3.); turn = np.interp(t, (0, .12, .35, .7, 1), (1.05, .72, .38, .10, -.06)) - .30 * h * ss(.15, .5, t) + r.normal(0, .10); long_ = np.interp(t, (0, .2, .7, 1), (3.4, 5.4, 5.4, 4.2)) * r.uniform(.75, 1.15)
            n = np.linspace(0, 1, 7); an = run + turn * (1 - .45 * n); px = xx + np.r_[0, np.cumsum(np.cos(an[:-1]))] * long_ / 6; pz = mid + h * half + np.r_[0, np.cumsum(np.sin(an[:-1]))] * long_ / 6 - .32 * long_ * np.sin(max(turn, 0)); top = np.interp(px, X, hi) + .5; pz = np.minimum(pz, top + .25 * (pz - top)); p = f((px - 31) / 20, (pz - 1413) / 10) @ k * up; dark = r.uniform(.60, .95) * np.interp(t, (0, .16, .9, 1), (.34, 1, 1, .85)); one = np.zeros_like(ink)
            for j in range(6): cv2.line(one, tuple(int(v * 16) for v in p[j]), tuple(int(v * 16) for v in p[j + 1]), float(dark * (1 - .55 * n[j])), ((4, 4, 3, 3, 2, 1) if t < .62 else (3, 3, 3, 2, 2, 1))[j], cv2.LINE_AA if one.dtype == np.uint8 else 8, 4)
            ink = 1 - (1 - ink) * (1 - one)
        ink = cv2.resize(cv2.GaussianBlur(ink, (0, 0), 1.6), (c1 - c0, r1 - r0), interpolation=cv2.INTER_AREA); under = skin.blur(ink, 5) * .62; w = np.clip(1 - (1 - ink) * (1 - under), 0, .95)[..., None]; o = c[r0:r1, c0:c1]; c[r0:r1, c0:c1] = o * (1 - w) + (np.array([.0235, .0098, .0046], "f") * (1.5 - .6 * ink[..., None])) * w
    return c


def lived_in(n, c):
    """skin and lips the way they are and not the way they are painted: blood, brown and pores that change from one finger's breadth to the next, lips whose edge fades into the skin instead of being drawn round, and brows with skin between the hairs. c: the painted head, linear"""
    q = skin.texels("head"); P, ring = q["pos"], q["ring"]; x, y, z = np.abs(P[..., 0]) * 1e3, P[..., 1] * 1e3, P[..., 2] * 1e3; Y3 = np.array([.25, .6, .15], "f"); N = lambda f, s: skin.noise(P, f, s) - .5; front = ss(-45, -70, y); lum = c @ Y3
    lipz = (ring > .02) & (x < 30); hairy = ss(.62, .42, lum / np.maximum(skin.blur(lum, 40), 1e-3)); eye = np.exp(-((x - 29) / 19) ** 4 - ((z - 1399) / 10) ** 4); on = ss(1.0, .0, np.clip(hairy + eye + lipz + (lum < .03), 0, 1)); on = skin.blur(on.astype("f"), 2)
    # the skin that would be there without the lips, grown in from around them
    ok = ((ring < .02) & (lum > .06) & (z > 1300) & (z < 1346)).astype("f") + 1e-5; under = skin.blur(c * ok[..., None], 34) / skin.blur(ok, 34)[..., None]
    a = np.where(z > 1333.8, 2.5, 2.2) + 1.1 * N(230, 91) + .7 * N(700, 92); k = ss(-.25, 1, ring / a) * (ring > .001); k = np.where(lipz | (ring > .02), k, 0) * ss(29, 21, x); near = ss(9, 2, np.hypot(np.maximum(x - 24, 0), np.maximum(np.abs(z - 1333.5) - 11, 0))) * front  # the red comes up over a finger's nail of width, a little ragged, and thins out towards the corners
    red = c * 1.0; red = red * (1 + .16 * N(420, 93) + .10 * N(150, 94))[..., None]; red = red * .80 + under * np.array([.92, .72, .70], "f") * .20; inner = ring > 5.6; red = np.where(inner[..., None], c, red); mix = (k * front)[..., None]; line = near * (ring < a) * (~inner); c = np.where((line > 0)[..., None], (under * (1 - mix) + red * mix) * line[..., None] + c * (1 - line[..., None]), c * (1 - near[..., None] * (~inner)[..., None]) + red * near[..., None] * (~inner)[..., None])
    # blood, sun and pores
    blood = 1.1 * N(55, 95) + .8 * N(150, 96) + .5 * N(420, 97); brown = .9 * N(38, 98) + .7 * N(110, 99) + .5 * N(320, 100); pore = N(900, 101) + .7 * N(1500, 102); t = {"kaew": (.13, .085, .06), "jonas": (.19, .075, .07)}[n]; m = (on * front)[..., None]
    c = c * (1 + m * (blood[..., None] * t[0] * np.array([.12, -.55, -.50], "f") - brown[..., None] * t[1] * np.array([.8, 1., 1.15], "f") - (pore * ss(70, 25, x))[..., None] * t[2]))
    r = np.random.default_rng(sum(map(ord, n))); spots = np.zeros(x.shape, "f")  # a few small marks of the sun: no two alike, never in pairs
    for _ in range({"kaew": 26, "jonas": 90}[n]):
        cx, cz, s = r.normal(38, 15), r.normal(1370, 14) if r.random() < .8 else r.uniform(1424, 1450), r.choice((-1, 1)); w = r.uniform(.45, .95)
        if cx < 3 or cz > 1383 and cz < 1424 or cx < 20 and cz < 1356: continue
        g = (np.abs(P[..., 0] * 1e3 - s * cx) < 4) & (np.abs(z - cz) < 4); spots[g] = np.maximum(spots[g], np.exp(-(np.hypot((P[..., 0][g] * 1e3 - s * cx) * r.uniform(.8, 1.2), z[g] - cz) / w) ** 2) * r.uniform(.12, .34))
    c = c * (1 - (spots * on * front)[..., None] * np.array([.55, .80, .90], "f"))
    # brows: skin between the hairs, and no hard edge underneath
    brow = np.exp(-((x - 31) / 25) ** 6 - ((z - 1413) / 11) ** 6) * front; sk = skin.blur(c * (on + 1e-4)[..., None], 26) / skin.blur(on + 1e-4, 26)[..., None]; dark = np.clip(1 - (c @ Y3) / np.maximum(sk @ Y3, 1e-3), 0, 1) * brow; thin = {"kaew": .16, "jonas": .30}[n] * dark * (.55 + 1.3 * np.clip(N(620, 103) + .5, 0, 1) * 1.) ; c = c * (1 - thin[..., None]) + sk * thin[..., None]
    if n == "jonas": c = brows(c, P, x, z, front)
    return np.clip(c, 0, 1).astype("f")


if BLENDER:
    import form; _neck = form.neck

    def neck(co, *a, **k):
        """the last hand on their own two heads, on the finished head and before it is scaled: her nose gets a round tip and wings of its own, and the skin behind the jaw runs smoothly into the neck"""
        co = np.array(_neck(co, *a, **k), "f8"); n = NOW_[0]
        if n not in ROWS: return co
        import nose; S, T = nose.S, nose.T; m = len(S); c = co[:m].copy(); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.unique(np.r_[e, e[:, ::-1]], axis=0); deg = np.maximum(np.bincount(e[:, 0], minlength=m), 1)
        g = np.max([np.exp(-(np.linalg.norm((S - [q * .058, -.040, 1.330]) / [.020, .022, .026], axis=1)) ** 4) for q in (-1, 1)], 0) * (S[:, 2] < 1.352) * (deg > 1)
        for _ in range(40): u = c - S; u = np.stack([np.bincount(e[:, 0], u[e[:, 1], j], m) for j in range(3)], 1) / deg[:, None] - u; c += .5 * g[:, None] * u
        if n in NOSE: wide = c[(np.abs(S[:, 2] - 1.3525) < .006) & (np.abs(S[:, 0]) < .0225) & (S[:, 1] < -.118), 0]; c += nose.build(c, NOSE[n], float(wide.max() - wide.min()))
        if n == "kaew":  # the underside of it: a round tip that hangs a little lower than the wings, and wings that curve up and away to the sides. All at one height it was a shelf
            o, e2 = nose.around(); q = c[o] * 1e3; i = np.argmin(np.where(np.abs(S[o][:, 0]) < .0015, q[:, 1], 1e9)); q = q - [0, q[i, 1], q[i, 2]]; ax = np.abs(q[:, 0]); w = ss(3, -6, q[:, 2]) * ss(-24, -17, q[:, 2]) * ss(23, 16, q[:, 1]) * ss(25, 20, ax); d = np.zeros_like(q); d[:, 2] = w * (3.9 * ss(7, 19, ax) - 1.5 * np.exp(-(ax / 5.) ** 2)); d[:, 1] = -.7 * np.exp(-(ax / 6.) ** 2) * ss(5, -4, q[:, 2]) * ss(-14, -9, q[:, 2]); d[:, 0] = -np.sign(q[:, 0]) * .9 * w * ss(12, 19, ax); c[o] += nose.soften(d, e2, len(o), 4) / 1e3
        if n == "kaew":  # and from the face that was right the first time, a little: 6% shorter below the mouth with a small soft chin, a jaw a breath narrower, fullness high on the cheek only, and the corners of the mouth turned up
            x, y, z = S.T; ax = np.abs(x); f = ss(-.012, -.050, y); low = ss(1.327, 1.297, z) * ss(1.262, 1.284, z) * f; c[:, 2] += .0036 * low; c[:, 0] *= 1 - .070 * low * ss(-.085, -.110, y) - .050 * ss(1.352, 1.330, z) * ss(1.268, 1.292, z) * f * (1 - ss(-.100, -.125, y))
            up = np.exp(-((ax - .041) / .013) ** 2 - ((z - 1.3755) / .0095) ** 2) * ss(-.07, -.10, y); c[:, 1] -= .0013 * up; c[:, 0] += np.sign(x) * .0006 * up; c[:, 2] += .0004 * up
            turn = np.exp(-((ax - .0215) / .0085) ** 2 - ((z - 1.3338) / .0075) ** 2) * ss(-.07, -.10, y); c[:, 2] += .0026 * turn; c[:, 0] += np.sign(x) * .0004 * turn
        c = rested(n, c, S)
        print("FINISH", n, "moved up to %.1f mm" % (np.linalg.norm(c - co[:m], axis=1).max() * 1e3)); co[:m] = c
        return co
    form.neck = neck
    import story_wear; story_wear.fit(sys.modules[__name__])


# ---------------------------------------------------------------- into the game
def pack(names):
    import cv2, join, street_index as I, zlib
    _edges = I.check.edges; I.check.edges = lambda P, i: _edges(P, i) if len(i) else (np.zeros((0, 3)), np.zeros((0, 2), int))  # her loose strands are matt like cloth, and so narrow that they are all edge
    _seams = I.check.seams
    def seams(lods, k, num):  # the bag is cloth to the light and no garment to this check: only the shirt and the trousers have hems
        L = []
        for P, i, v in lods: hue = v[i[:, 0], 16:19].astype(int) @ [65536, 256, 1]; kind = v[i[:, 0], 11]; ar = np.linalg.norm(np.cross(P[i[:, 1]] - P[i[:, 0]], P[i[:, 2]] - P[i[:, 0]]), axis=1); u = np.unique(hue[kind == 2]); L.append((P, i[(kind != 2) | (hue == u[np.argmax([ar[(kind == 2) & (hue == q)].sum() for q in u])])], v))  # by how much of them it covers: by triangles the bag won
        return _seams(L, k, num)
    I.check.seams = seams
    I.TO = TO; f = TO + "/index.json"; rows = json.load(open(f)); rows = [r for r in rows if r["name"] not in names]; rd = I.rd; W = skin.WORK
    for n in names:
        raw = zlib.decompress(open(f"{TO}/{n}.bin", "rb").read(), -15); k = int(np.frombuffer(raw[:4], "<u4")[0]); h = json.loads(raw[4:4 + k]); bad, _ = I.check.person(f"{TO}/{n}.bin"); print("CHECK", n, bad or "clean"); assert h["person"]["age"] >= 25
        b = list(cast.CAST)[h["base"]]; neck = join.calm(rd(f"{W}/out/{b}-body.png")); hd = rd(f"{W}/out/{n}-head.png"); t = [round(a * b, 3) for a, b in zip(join.tint(hd, neck), TINT.get(n, (1, 1, 1)))]; own = join.tinted(neck, t); i = join.meet(hd, own); print("JOIN", n, join.step(i, own)); i = I.back(i); s = i.shape[0]; cv2.imwrite(f"{TO}/{n}-head.jpg", cv2.resize(i, (320, 320), interpolation=cv2.INTER_AREA), [1, 88]); x, y, w, q = (round(v * s) for v in I.CUT); cv2.imwrite(f"{TO}/{n}-face.jpg", cv2.resize(i[s - y - q:s - y, x:x + w], I.FACE, interpolation=cv2.INTER_AREA), [1, 88])
        rows.append({q: h[q] for q in ("name", "base", "tall", "shoe", "hair", "wear", "head")} | dict(person=h["person"], beard=beard.worn(n, json.load(open(f"{W}/out/{n}-who.json"))), tint=t, story=True)); rows[-1]["person"] = dict(rows[-1]["person"], **({"hip": HAND[n]} if n in HAND else {}))
    json.dump(rows, open(f, "w"), separators=(",", ":")); print("LIST", len(rows), [r["name"] for r in rows[-2:]])


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:-1] if BLENDER else sys.argv[1:]; what, names = a[0], [q for q in a[1:] if q in NAMES] or list(NAMES)
    if what == "build": street.TO = TO; [street.one(n) for n in names]
    if what == "grow": [grow(n) for n in names]
    if what == "balance": [even(n) for n in names]
    if what == "paint": import coat; [coat.coat(n) for n in names]
    if what == "pack": pack(names)
