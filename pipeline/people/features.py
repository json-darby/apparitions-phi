"""What makes a face that person's and nobody else's: nose, lips, eyes, brows and hairline, each a named kind, chosen by hand
for every person on the street. Shapes are the body maker's own controls; brows, lips and hairline are also painted (skin.py)
and the hair itself grows from the same line (planes.py), so paint and hair can never disagree."""
import numpy as np

NOSE = dict(
    button={"nose-point-up": .45, "nose-scale-vert-decr": .30, "nose-scale-horiz-decr": .20, "nose-greek-decr": .25, "nose-point-width-incr": .15},
    straight={"nose-greek-incr": .35, "nose-width1-decr": .30, "nose-point-width-decr": .30, "nose-scale-horiz-decr": .10},
    fine={"nose-scale-horiz-decr": .45, "nose-nostrils-width-decr": .35, "nose-greek-incr": .20, "nose-width3-decr": .30},
    broad={"nose-scale-horiz-incr": .50, "nose-flaring-incr": .45, "nose-width3-incr": .40, "nose-greek-decr": .20, "nose-point-width-incr": .25},
    round={"nose-volume-incr": .35, "nose-point-width-incr": .50, "nose-width3-incr": .25, "nose-greek-decr": .15},
    long={"nose-scale-vert-incr": .35, "nose-base-down": .20, "nose-width2-decr": .20},
    hooked={"nose-hump-incr": .40, "nose-point-down": .30, "nose-greek-incr": .20},
    low={"nose-scale-depth-decr": .35, "nose-greek-decr": .40, "nose-width1-incr": .30, "nose-flaring-incr": .20},
    strong={"nose-scale-depth-incr": .30, "nose-greek-incr": .30, "nose-width2-incr": .25, "nose-volume-incr": .15})
LIPS = dict(
    full={"mouth-upperlip-volume-incr": .32, "mouth-lowerlip-volume-incr": .34, "mouth-upperlip-height-incr": .35, "mouth-lowerlip-height-incr": .35},
    bow={"mouth-cupidsbow-incr": .60, "mouth-upperlip-height-incr": .30, "mouth-scale-horiz-decr": .25, "mouth-lowerlip-volume-incr": .15},
    wide={"mouth-scale-horiz-incr": .45, "mouth-angles-up": .25, "mouth-cupidsbow-width-incr": .30},
    thin={"mouth-upperlip-height-decr": .40, "mouth-lowerlip-height-decr": .25, "mouth-upperlip-volume-decr": .15},
    pout={"mouth-lowerlip-volume-incr": .36, "mouth-lowerlip-height-incr": .45, "mouth-scale-horiz-decr": .15, "mouth-trans-forward": .10},
    flat={"mouth-cupidsbow-decr": .50, "mouth-cupidsbow-width-incr": .30, "mouth-lowerlip-height-incr": .15},
    smile={"mouth-angles-up": .45, "mouth-dimples-in": .30, "mouth-scale-horiz-incr": .20},
    heavy={"mouth-lowerlip-volume-incr": .28, "mouth-upperlip-volume-incr": .24, "mouth-scale-horiz-incr": .22, "mouth-angles-down": .12})
EYES = dict(
    almond={"eye-corner2-up": .35, "eye-eyefold-up": .20, "eye-scale-incr": .12},
    round={"eye-height2-incr": .30, "eye-height1-incr": .15, "eye-scale-incr": .18, "eye-eyefold-up": .20},
    mono={"eye-eyefold-down": .55, "eye-epicanthus-in": .45, "eye-height2-decr": .12, "eye-eyefold-convex": .30},
    fox={"eye-corner2-up": .65, "eye-height2-decr": .15, "eye-corner1-down": .20},
    hooded={"eye-eyefold-down": .45, "eye-eyefold-angle-down": .40, "eye-height3-decr": .20},
    soft={"eye-corner2-down": .28, "eye-scale-incr": .15, "eye-eyefold-up": .15},
    deep={"eye-push2-in": .30, "eye-eyefold-concave": .30, "eye-trans-in": .10},
    narrow={"eye-height2-decr": .30, "eye-height1-decr": .15, "eye-epicanthus-in": .30},
    set_wide={"eye-trans-out": .30, "eye-scale-incr": .10})
# lift and arch in mm · thick: times as wide · tilt: outer end up in mm · dark: 0..1 · long: where the tail ends, 1 is usual
BROWS = dict(
    straight=dict(lift=-.4, arch=-2.6, thick=1.10, tilt=.2, dark=.80, long=1.), arch=dict(lift=1.4, arch=2.6, thick=.78, tilt=.8, dark=.85, long=1.04), soft=dict(lift=.6, arch=.4, thick=.90, tilt=0, dark=.50, long=.96),
    bushy=dict(lift=-.8, arch=0, thick=1.55, tilt=.4, dark=.95, long=1.02), thin=dict(lift=1.8, arch=1.4, thick=.56, tilt=.3, dark=.75, long=1.05), wing=dict(lift=.6, arch=1.2, thick=.98, tilt=3.0, dark=.92, long=1.06),
    short=dict(lift=0, arch=-1., thick=1.15, tilt=-.4, dark=.65, long=.80), fall=dict(lift=.4, arch=.8, thick=1.0, tilt=-2.2, dark=.65, long=1.), flat_thick=dict(lift=-1.2, arch=-2.8, thick=1.40, tilt=.9, dark=.92, long=.98))


def brow_of(b, woman, own=False, deep=False):
    """the same named brow sits lower, thicker and flatter on a man. A brow read off a portrait keeps its shape and is only kept from fading out. `deep`: a taller lid, so the brow comes down to meet it"""
    if own: return {**b, "dark": max(.88, b["dark"])}  # what was measured is what is drawn: nobody's brow is thinned, lifted or arched towards an ideal
    if woman: return {**b, "lift": min(b["lift"], .8) - (2.0 if deep else 0), "arch": min(b["arch"], .9), "thick": float(np.clip(b["thick"] * 1.25, .95, 1.55)), "tilt": float(np.clip(b["tilt"], -1.0, 2.0)), "dark": max(.86, b["dark"]), "long": max(.93, b["long"])}
    return {**b, "lift": min(b["lift"], .4) - 1.2, "arch": min(b["arch"], .3) - 2.1, "thick": max(1.36, b["thick"] * 1.30), "tilt": float(np.clip(b["tilt"], -.7, 1.2)), "dark": max(.92, b["dark"]), "long": max(.95, b["long"])}


# mm the line is moved by, from the middle of the forehead out to the temple
AT = np.array([0, 7, 14, 21, 28, 35, 42, 49, 55, 60.5]) / 1000
LINES = dict(
    round=[4, 3.5, 2.5, 1, -1, -3, -4.5, -5, -3, 0], high=[10, 10, 9.5, 9, 8, 7, 6, 4, 2, 0], low=[-7, -7, -6.5, -6, -5.5, -5, -5, -4, -2, 0], peak=[-3.5, -1.8, .6, 2.4, 3, 2.4, 1, 0, 0, 0], heart=[-2, 0, 2.2, 3.4, 3, .6, -2, -4, -3, 0],
    square=[-1, -1, -1, -.5, 1, 3.5, 7, 9, 5, 0], temples=[0, .5, 2, 5, 10, 15, 17, 14, 7, 0], recede=[6, 7, 10, 15, 20, 24, 23, 17, 8, 0], middle=[5, 3, 1, 0, -1.5, -3.5, -5, -5, -3, 0], wave=[1, 4, 1, -3, -1, 4, 3, 0, 0, 0], shape_up=[-2, -2, -2, -2, -1.5, 0, 5, 9, 6, 0])
_X, _Z = np.array([0, 9, 19, 30, 39, 47, 53, 58, 61, 63]) / 1000, np.array([1452, 1452, 1451, 1449, 1446, 1442, 1438, 1431, 1424, 1414]) / 1000  # measured on the portraits: from hairline to brow is .38 to .46 of brow to chin (work/people/fore.py)
OWN = dict(ploy=2.0, mai=-1.5, pim=0, nok=-4.0, ton=3.0)  # millimetres each measured person's own line sits off that
LINES.update({n + "_own": [v + OWN[n] * w for v, w in zip(LINES[k], [1, 1, 1, 1, .9, .7, .5, .3, .1, 0])] for n, k in dict(ploy="round", mai="heart", pim="round", nok="middle", ton="square").items()})


_own = {}


def traced(name):
    """this person's own hairline and brows, as own.py read them off their portraits; None if they have none"""
    if name not in _own: import os, skin; f = f"{skin.WORK}/own-{name}.npz"; _own[name] = kind_brow(name, dict(np.load(f))) if os.path.exists(f) else None
    return _own[name]


def kind_brow(name, q):
    """a brow that climbs steeply from the nose and never comes down again looks cross on a face at rest. The people measured keep their own; a woman mixed from them climbs ten degrees at most, and her tail comes down two millimetres"""
    if "eye" not in q or "bx" not in q or name not in W or not set(W[name][0]) & {"ploy", "mai", "nok", "pim", "fah", "noi"} or name in MEN_: return q
    X, c = q["bx"], (q["blo"] + q["bhi"]) / 2; u = (X - X[0]) / (X[-1] - X[0]); top = float(np.clip(u[c.argmax()], .4, .8)); p, a = c.max(), np.interp(.12, u, c)
    lift = max(0., p - a - np.tan(np.radians(10.)) * (X[-1] - X[0]) * (top - .12)) * np.clip((top - u) / (top - .12), 0, 1.1); drop = max(0., c[-1] - p + .0020) * np.clip((u - top) / (1 - top), 0, 1) ** 1.6
    return {**q, "blo": (q["blo"] + lift - drop).astype("f4"), "bhi": (q["bhi"] + lift - drop).astype("f4")}


MEN_ = {"chai", "lung", "somchai", "krit", "win", "nat", "pong", "boat", "ek", "art", "golf", "tong", "marc", "ken", "malik", "dre", "kofi"}


def unwrap(P):
    """headmap.unwrap, which Blender cannot load"""
    q = P - np.array([0, -.045, 1.372]); r = np.maximum(np.linalg.norm(q, axis=-1), 1e-9); a = np.arctan2(q[..., 0], -q[..., 1]) / np.pi; f = np.arcsin(np.clip(q[..., 2] / r, -1, 1)) / (np.pi / 2); return np.stack([.5 + .5 * (1.5 * a - .5 * a ** 3), .5 + .5 * (1.25 * f - .25 * f ** 3)], -1)


def own_line(P, q):
    """the same two numbers as hairline(), for a line traced on a portrait: it runs from the parting down past the temple to the front of the ear, in one piece"""
    sh = P.shape[:-1]; A = np.nan_to_num(np.asarray(P, "f8")).reshape(-1, 3) * [1, 1, 1]; A[:, 0] = np.abs(A[:, 0]); c = q["line"]; t = np.linspace(0, len(c) - 1, 1400); C = np.stack([np.interp(t, np.arange(len(c)), c[:, k]) for k in range(3)], 1); near_ = lambda B: np.sqrt(((B[:, None] - C[None, ::4]) ** 2).sum(2)).min(1)  # (Blender has no scipy)
    try: from scipy.spatial import cKDTree; d = cKDTree(C).query(A)[0]
    except ImportError: d = np.concatenate([near_(A[i:i + 4000]) for i in range(0, len(A), 4000)])
    C0 = unwrap(np.array([[0, -.150, 1.405]]))[0]; u = unwrap(A) - C0; an = np.arctan2(u[:, 1], np.abs(u[:, 0])); r = np.hypot(u[:, 0], u[:, 1]); R = np.interp(an, q["th"], q["r"]); s = np.where(r > R, 1, -1)
    w = np.clip((an - q["th"][0]) / .10, 0, 1) * np.clip((np.interp(A[:, 2], [1.424, 1.442], [-.030, .020]) - A[:, 1]) / .010, 0, 1); return (d * s).reshape(sh), w.reshape(sh)


def own_lift(name, q, P):
    """how far this person's hair starts below the line of the faces she is mixed from, metres. Every mix of the same few measured people has nearly the same line, a high one: so her own kind of
    hairline bends it, and on nobody is it higher than on the people it was measured on. The measured people themselves, and coiled hair, keep the line they have"""
    if "eye" not in q or name not in W or "theo" in W[name][0]: return 0.
    return np.interp(np.abs(P[..., 0]), AT, np.clip(5.5 - .45 * np.array(LINES[W[name][5]]), 0, 9.5) * [1, 1, 1, 1, 1, .9, .7, .45, .2, 0]) / 1000


def hairline(P, kind, lop=0.):
    """metres above the hairline (below 0 is forehead), and how much this line rules here: 1 on the forehead, 0 past the temple"""
    q = traced(kind[:-4]) if kind.endswith("_own") else None; q = q if q is not None and "line" in q else None
    if q is not None: d, w = own_line(P, q); d = d + own_lift(kind[:-4], q, P) * w; return d, w if kind == "ploy_own" else w * np.clip((P[..., 2] - 1.404) / .020, 0, 1)  # seen from the front, the side of a head hides where its hair really starts: below the temple sideburn() rules
    s, x, y, z = P[..., 0], np.abs(P[..., 0]), P[..., 1], P[..., 2]; go = np.interp(x + lop * s * .6, AT, np.array(LINES[kind])) / 1000 + lop * np.sin(s * 90) * .012; line = np.interp(x, _X, _Z) + go
    edge = np.clip((.0600 - x) / .010, 0, 1) * np.clip((-.052 - y) / .012, 0, 1) * np.clip((z - 1.398) / .008, 0, 1)
    slope = np.sqrt(1 + np.interp(x, [0, .02, .035, .050, .062], [0, .1, .6, 1.4, 2.6]) ** 2); return (z - line) / slope, edge


# where a sideburn ends (metres up the head: 1.370 is level with the hole of the ear, 1.395 its top) and how far its front edge stands forward of the usual, read off their portraits
BURN = dict(fah=(1.392, 0), pim=(1.391, .001), mai=(1.392, 0), nok=(1.402, -.003), ton=(1.380, .001), bank=(1.371, .002), lek=(1.384, -.001), theo=(1.366, .001))


def burn_of(name, fem):
    if name in BURN: return BURN[name]
    import zlib; r = np.random.default_rng(zlib.crc32(("burn" + str(name)).encode())); return (float(r.uniform(1.387, 1.394)), float(r.uniform(-.002, .002))) if fem else (float(r.uniform(1.368, 1.387)), float(r.uniform(-.003, .003)))


def sideburn(P, kind="", fem=True):
    """how far behind the front edge of the hair a point is, from the temple down to the sideburn (above 0 is hair, metres). It slants back towards the ear as it comes down and ends in a point against it: long on a man, a few fine hairs on a woman"""
    z, y = P[..., 2], P[..., 1]; name = kind[:-4] if kind.endswith("_own") else kind
    if name == "ploy": front = np.interp(z, [1.388, 1.394, 1.410, 1.425, 1.440, 1.460], [-.0560, -.0640, -.0715, -.0780, -.0890, -.1130])
    else: end, fwd = burn_of(name, fem); base = np.interp(z, [1.366, 1.398, 1.412, 1.425, 1.440, 1.460], [-.0735, -.0790, -.0840, -.0885, -.0950, -.1130]) - fwd; t = np.clip((end + .013 - z) / .017, 0, 1); front = base + (-.050 - base) * t * t * (3 - 2 * t)
    return y - front + .5 * np.clip((z - 1.450) / .02, 0, 1) + .5 * np.clip((y + .056) / .008, 0, 1)


def head(V, scalp, std, kind, lop=0.):
    """for the hair itself: a number for every point of the head, above 0 where hair grows"""
    n = min(len(V), len(std)); L = np.full(len(V), -1.); L[scalp] = .02; Q = np.nan_to_num(std[:n]); d, w = hairline(Q, kind, lop); f = (w > .5) & (Q[:, 1] < (np.interp(Q[:, 2], [1.424, 1.442], [-.034, .012]) if kind.endswith("_own") and "line" in (traced(kind[:-4]) or {}) else -.05)); L[:n][f] = d[f]; return L, np.r_[f, np.zeros(len(V) - n, bool)]


# name: faces measured, how much of each · nose · lips · eyes · brows · hairline · whose painted detail · lipstick
W = dict(
    noi=(dict(fah=.75, pim=.20), "button", "bow", "round", "straight", "low", "fah", (.70, .16, .22)), kwan=(dict(pim=.80, ploy=.20), "low", "smile", "soft", "soft", "middle", "pim", None), dao=(dict(mai=.60, nok=.35), "round", "wide", "hooded", "thin", "high", "mai", (.62, .24, .24)),
    som=(dict(ploy=.70, mai=.25), "fine", "thin", "mono", "arch", "round", "ploy", (.68, .30, .30)), gift=(dict(pim=.55, fah=.40), "button", "pout", "almond", "flat_thick", "heart", "pim", (.80, .42, .40)), pat=(dict(nok=.80, mai=.10), "broad", "smile", "hooded", "fall", "temples", "nok", None),
    orn=(dict(mai=.85, pim=.10), "straight", "flat", "narrow", "short", "wave", "mai", (.66, .30, .28)), bee=(dict(fah=.60, mai=.35), "strong", "wide", "fox", "wing", "square", "fah", (.42, .10, .14)), mali=(dict(ploy=.45, pim=.50), "straight", "full", "almond", "arch", "peak", "ploy", (.58, .06, .14)),
    tida=(dict(ploy=.85, fah=.10), "fine", "full", "fox", "wing", "high", "ploy", (.74, .22, .16)), ploypin=(dict(pim=.60, ploy=.15), "straight", "bow", "round", "bushy", "peak", "pim", (.72, .28, .32)), fon=(dict(fah=.90), "low", "smile", "soft", "straight", "heart", "pim", (.82, .40, .42)),
    jum=(dict(mai=.50, ploy=.40), "long", "pout", "narrow", "thin", "low", "mai", (.40, .06, .18)), yaai=(dict(nok=1.0), "round", "thin", "hooded", "fall", "recede", "nok", None), clara=(dict(pim=.35), "long", "thin", "deep", "soft", "heart", "pim", (.78, .40, .38)),
    amara=(dict(theo=.45, fah=.12), "broad", "full", "almond", "arch", "round", "ploy", (.52, .16, .16)), zola=(dict(theo=.55, mai=.08), "round", "heavy", "soft", "short", "high", "mai", None), nina=(dict(theo=.30, ploy=.18), "straight", "full", "fox", "wing", "peak", "mai", (.56, .08, .12)), ama=(dict(theo=.38, pim=.12), "button", "pout", "round", "bushy", "heart", "pim", (.62, .22, .20)),
    chai=(dict(lek=.80, ton=.15), "broad", "wide", "narrow", "flat_thick", "square", "lek", None), lung=(dict(ton=.80, lek=.15), "strong", "thin", "hooded", "bushy", "recede", "ton", None), somchai=(dict(ton=.95), "round", "smile", "soft", "fall", "temples", "ton", None), krit=(dict(bank=.70, lek=.20), "straight", "bow", "fox", "wing", "middle", "bank", None),
    win=(dict(lek=.60, bank=.30), "fine", "flat", "mono", "straight", "low", "lek", None), nat=(dict(bank=.55, ton=.10), "button", "full", "round", "bushy", "low", "bank", None), pong=(dict(ton=.60, lek=.35), "low", "heavy", "narrow", "short", "temples", "ton", None), ken=(dict(bank=.45, lek=.10), "long", "pout", "almond", "soft", "wave", "bank", None),
    boat=(dict(bank=.95), "strong", "wide", "deep", "flat_thick", "peak", "bank", None), ek=(dict(ton=.55, bank=.40), "round", "full", "soft", "bushy", "round", "ton", None), art=(dict(lek=.45), "low", "bow", "set_wide", "soft", "heart", "lek", None), golf=(dict(lek=.95), "hooked", "thin", "deep", "wing", "peak", "lek", None),
    tong=(dict(ton=.45, lek=.50), "long", "flat", "hooded", "thin", "recede", "ton", None), marc=(dict(bank=.30), "hooked", "thin", "deep", "bushy", "temples", "bank", None), kofi=(dict(theo=.90), "broad", "heavy", "soft", "flat_thick", "shape_up", "theo", None), malik=(dict(theo=.60), "straight", "full", "almond", "arch", "round", "theo", None),
    dre=(dict(theo=.45, bank=.15), "strong", "wide", "narrow", "bushy", "square", "theo", None))
CAST_LINE = dict(ploy="ploy_own", fah="round", pim="pim_own", mai="mai_own", nok="nok_own", ton="ton_own", theo="shape_up", bank="wave", lek="high")


# how each kind of eye is made up of lid: how high the lid folds and how deep (0: a single lid, no fold), how thick the lash roots look, how long the lashes are. Millimetres
LID = dict(almond=dict(high=2.8, crease=.68, line=.42, lash=2.1), round=dict(high=3.4, crease=.78, line=.40, lash=2.5), mono=dict(high=1.4, crease=.08, line=.34, lash=1.4), fox=dict(high=2.5, crease=.64, line=.52, lash=2.3), hooded=dict(high=1.8, crease=.62, line=.46, lash=1.6),
           soft=dict(high=2.9, crease=.42, line=.34, lash=1.9), deep=dict(high=4.3, crease=.92, line=.44, lash=2.2), narrow=dict(high=1.9, crease=.40, line=.38, lash=1.5), set_wide=dict(high=3.1, crease=.66, line=.40, lash=2.2))
CAST_LID = dict(ploy=dict(high=3.0, crease=.62, line=.92, lash=2.8), fah=dict(high=2.4, crease=.60, line=.46, lash=2.4), pim=dict(high=2.7, crease=.82, line=.48, lash=2.5), mai=dict(high=2.5, crease=.78, line=.44, lash=2.2), nok=dict(high=1.8, crease=.80, line=.52, lash=2.0),
                ton=dict(high=1.8, crease=.58, line=.30, lash=1.3), theo=dict(high=3.3, crease=.74, line=.34, lash=1.7), bank=dict(high=1.9, crease=.76, line=.32, lash=1.5), lek=dict(high=2.1, crease=.78, line=.32, lash=1.5))  # the nine with a portrait: read off it


def lid(kind, name, woman):
    """that kind of eye, on this one person: nobody's fold or lashes are quite like anybody else's"""
    import zlib; r = np.random.default_rng(zlib.crc32(name.encode())); q = dict(LID[kind]); q["high"] *= r.uniform(.90, 1.12); q["crease"] = min(1, q["crease"] * r.uniform(.85, 1.15)); q["lash"] *= r.uniform(.90, 1.15) * (1.30 if woman else .72); q["line"] *= r.uniform(.9, 1.1) * (1.15 if woman else 1.0); return {k: float(v) for k, v in q.items()}


# the nine measured pairs of eyes (work/people/eyenum.py, read off the portraits): width against the gap between them, tilt in degrees, how high the upper lid rises
# and how far out its peak is, how deep the lower one dips and where. Heights and places are shares of the eye's own width, from the nose out
EYE = dict(ploy=(.726, 9.5, .240, .47, .110, .69), ton=(.71, 3.2, .187, .50, .076, .63), fah=(.77, 7.9, .235, .44, .111, .70), theo=(.78, 4.2, .200, .54, .088, .70), pim=(.72, 7.1, .247, .50, .114, .72), mai=(.75, 8.0, .243, .43, .108, .71), nok=(.70, 2.9, .205, .56, .050, .70), bank=(.73, 5.7, .212, .42, .080, .70), lek=(.77, 6.5, .236, .51, .083, .70))
EYE_KIND = dict(almond=(1, 0, 1, 1), round=(1, -1, 1.13, 1.12), mono=(1, .5, .88, .92), fox=(1.03, 2.6, .94, .92), hooded=(1, -.5, .86, .95), soft=(1, -2.4, 1.02, 1.05), deep=(1, -.5, .97, 1), narrow=(1.02, .8, .82, .88), set_wide=(.96, 0, 1, 1))


def eye_curve(p, name):
    """the opening of this person's eyes as numbers: their own if they were measured, otherwise mixed from the faces they are mixed from, then bent to their kind of eye"""
    q = traced(name)
    if name not in EYE and q and "eye" in q: return tuple(float(v) for v in q["eye"])  # grown from measured eyes (grow.py)
    if name in EYE: return EYE[name]  # exactly as traced: the shape round it is right now, so the eyes no longer have to be drawn bigger
    mix, _n, _l, ey, *_r = W[name]; s = sum(mix.values()); q = np.array([np.array(EYE[n]) * w for n, w in mix.items()]).sum(0) / s; woman = p["lean"]["style"] > .5
    if s < .7: q = q * s + np.array((.74, 6.0 if woman else 4.0, .232 if woman else .206, .47, .102 if woman else .084, .70)) * (1 - s)
    a, b, c, d = EYE_KIND[ey]; q[0] *= a; q[1] += b; q[2] *= c; q[4] *= d; q = q * ((1.03, 1, 1.12, 1, 1.12, 1) if woman else 1); return tuple(float(v) for v in np.clip(q, (.66, 0, .165, .40, .045, .60), (.82, 12, .285, .60, .135, .74)))


def give(p, name):
    """everything about a person's face that paint and hair need to agree on"""
    p = give_(p, name); q = p["feat"].get("lid")
    if name in W and q and p["lean"]["style"] > .5 and p.get("makeup", 0) >= .5: q["line"], q["lash"] = max(q["line"], .55 + .40 * p["makeup"]), max(q["lash"], 2.2 + .75 * p["makeup"])  # a woman dressed for the evening has done her eyes: a lash line you can see from the road
    return p


def give_(p, name):
    if name in W and traced(name) and "eye" in traced(name): _, no, li, ey, br, ln, _d, stick = W[name]; p["feat"] = dict(lid=lid(ey, name, p["lean"]["style"] > .5), nose=no, lips=li, eyes=ey, brows=None, line=name + "_own", detail=_d, grown=name, stick=stick, lop=0.)  # everything measured, mixed anew
    elif name in W: _, no, li, ey, br, ln, _d, stick = W[name]; p["feat"] = dict(lid=lid(ey, name, p["lean"]["style"] > .5), nose=no, lips=li, eyes=ey, brows=dict(BROWS[br]), line=ln, detail=_d, stick=stick, deep="theo" in W[name][0] and p["lean"]["style"] > .5, lop=round(((sum(map(ord, name)) * 37) % 100 / 100 - .5) * .5, 3))
    else: p["feat"] = dict(lid=CAST_LID.get(name), brows=None, line=name + "_own" if traced(name) and "line" in traced(name) else CAST_LINE.get(name, "round"), detail=name, stick=None, lop=0.)
    return p


def shapes(name, k=1.0):
    """the pushes on top of the measured faces, as the body maker's own names"""
    _, no, li, ey, *_r = W[name]; out = {}
    for t, v in NOSE[no].items(): out["nose/" + t] = v * k
    for t, v in LIPS[li].items(): out["mouth/" + t] = v * k
    for t, v in EYES[ey].items():
        for s in "lr": out[f"eyes/{s}-{t}"] = v * k
    return out


if __name__ == "__main__":  # nobody may share a set with anybody
    import glob, os, collections
    T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../work/people/blender/extensions/blender_org/mpfb/data/targets/"); bad = {t for n in W for t in shapes(n) if not os.path.exists(T + t + ".target.gz")}; print("missing shapes", bad)
    print("sets", len(W), "different", len({v[1:6] for v in W.values()})); print("closest pair shares", max(sum(a == b for a, b in zip(W[i][1:6], W[j][1:6])) for i in W for j in W if i < j), "of 5")
    print({k: dict(collections.Counter(v[i] for v in W.values())) for i, k in ((1, "nose"), (2, "lips"), (3, "eyes"), (4, "brows"), (5, "line"))})
