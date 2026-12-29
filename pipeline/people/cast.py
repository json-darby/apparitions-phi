"""The people already in the app, as recipes. Same machine as everybody else on the street."""
import json, os

import recipe

NAVY, WHITE, BLACK, DENIM, LEATHER = (.030, .062, .235), (.70, .71, .72), (.012, .012, .014), (.045, .095, .20), (.16, .062, .028)
CAST = dict(
    ploy=dict(who=dict(gender="woman", ancestry="thai", age=26, skin=.20, frame=.96, face=.93, style=.93, move=.86, role="office"), cm=164, hair="low_bun", body=dict(waist=-.45, hips=.35, thighs=.15, calves=.10, shoulders=-.20), makeup=.62, weight=.36, head="head/head-oval",
              wear=[("top", dict(sleeve=1.86, hem_at=.02, collar=.026, neck=0, ease=.005, slack=1.3, sim=False), NAVY, .7), ("skirt", dict(length=.92, flare=-.012), NAVY, .7), ("shoes", "flat", NAVY, .35)]),
    ton=dict(who=dict(gender="man", ancestry="thai", age=45, skin=.40, frame=.04, face=.10, style=.10, move=.14, role="local"), cm=171, hair="brushed", makeup=0, weight=.52, head="head/head-square", beard="none",
             wear=[("top", dict(sleeve=.60, hem_at=.05, collar=.012, neck=.05, wide=.035, ease=.012, slack=.5, sim=False), (.16, .36, .60), .85), ("trousers", dict(length=1.95), (.022, .032, .062), .85), ("shoes", "leather", LEATHER, .4)]),
    fah=dict(who=dict(gender="woman", ancestry="thai", age=27, skin=.24, frame=.95, face=.9, style=.96, move=.88, role="bar_host"), cm=162, hair="bob_fringe", body=dict(waist=-.45, hips=.40, thighs=.20, calves=.10, shoulders=-.20), makeup=.80, weight=.34, head="head/head-oval",
             wear=[("top", dict(sleeve=.30, hem_at=.02, neck=.075, wide=.09, ease=.005, slack=1.3, sim=False), BLACK, .32), ("skirt", dict(length=.62, flare=.0), BLACK, .32), ("shoes", "flat", BLACK, .3)]),
    theo=dict(who=dict(gender="man", ancestry="african", age=33, skin=.80, frame=.03, face=.08, style=.12, move=.12, role="tourist"), cm=183, hair="locs", muscle=.68, body=dict(shoulders=-.05, waist=-.35, arm_muscle=.30, neck=.15), makeup=0, weight=.40, head="head/head-oval", beard="short_beard", push=1.0,
              wear=[("top", dict(sleeve=.40, hem_at=.02, neck=.012, ease=.004, slack=1.2, sim=False, name="top-tee"), (.022, .11, .045), .9), ("top", dict(sleeve=.74, hem_at=.04, neck=.30, wide=.060, ease=.006, slack=1.1, under=.005, sim=False), (.60, .55, .44), .9), ("trousers", dict(length=1.95), BLACK, .85), ("shoes", "sneaker", (.030, .030, .036), .6)]),
    pim=dict(who=dict(gender="woman", ancestry="thai", age=32, skin=.24, frame=.95, face=.90, style=.93, move=.85, role="local"), cm=163, hair="shoulder", body=dict(waist=-.45, hips=.30, thighs=.12, calves=.08, shoulders=-.20), makeup=.25, weight=.36, head="head/head-oval",
             wear=[("top", dict(sleeve=.60, hem_at=.03, collar=.012, neck=.05, wide=.05, ease=.006, slack=1.2, sim=False), (.60, .55, .44), .8), ("trousers", dict(length=1.95), DENIM, .85), ("shoes", "sneaker", WHITE, .5)]),
    mai=dict(who=dict(gender="woman", ancestry="thai", age=38, skin=.20, frame=.95, face=.90, style=.92, move=.85, role="office"), cm=165, hair="long", body=dict(waist=-.45, hips=.30, thighs=.12, calves=.08, shoulders=-.20), makeup=.35, weight=.36, head="head/head-oval",
             wear=[("top", dict(sleeve=.60, hem_at=.03, collar=.012, neck=.05, wide=.05, ease=.006, slack=1.2, sim=False), (.22, .33, .48), .8), ("trousers", dict(length=1.95), NAVY, .85), ("shoes", "flat", BLACK, .5)]),
    nok=dict(who=dict(gender="woman", ancestry="thai", age=58, skin=.46, frame=.90, face=.86, style=.86, move=.80, role="vendor"), cm=156, hair="bob", sheet=True, part=.025, studs=True, silver=1.0, more=(("ears/l-ear-scale-incr", .55), ("ears/r-ear-scale-incr", .55), ("ears/l-ear-lobe-incr", .6), ("ears/r-ear-lobe-incr", .6), ("neck/neck-double-incr", .35)), colour="greying", body=dict(waist=-.20, hips=.30, thighs=.12, calves=.08, shoulders=-.15), makeup=0, weight=.54, head="head/head-round",
             wear=[("top", dict(sleeve=.60, hem_at=.05, neck=.02, wide=.075, ease=.012, slack=.5, sim=False), NAVY, .85), ("trousers", dict(length=1.95, ease=.026), (.075, .040, .022), .85), ("shoes", "sandal", LEATHER, .5)]),
    bank=dict(who=dict(gender="man", ancestry="thai", age=30, skin=.36, frame=.04, face=.10, style=.10, move=.14, role="bar_host"), cm=176, hair="tousled", makeup=0, weight=.38, muscle=.62, head="head/head-square", beard="stubble",
              wear=[("top", dict(sleeve=.66, hem_at=.05, collar=.012, neck=.05, wide=.035, ease=.010, slack=.5, sim=False), (.030, .030, .034), .85), ("trousers", dict(length=1.95), BLACK, .85), ("shoes", "leather", BLACK, .4)]),
    lek=dict(who=dict(gender="man", ancestry="thai", age=37, skin=.40, frame=.04, face=.10, style=.10, move=.14, role="moto_taxi"), cm=172, hair="side_part", makeup=0, weight=.30, muscle=.55, head="head/head-oval", beard="stubble",
             wear=[("top", dict(sleeve=.46, hem_at=.05, neck=.014, ease=.011, slack=.5, sim=False), (.11, .12, .13), .9), ("trousers", dict(length=1.95), DENIM, .85), ("shoes", "sneaker", BLACK, .5)]),
)


def _fits():
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), "faces.json"); return json.load(open(f)) if os.path.exists(f) else {}


def person(name, fitted=True):
    c = CAST[name]; w = dict(c["who"]); p = recipe.person(sum(map(ord, name)), role=w.pop("role"), **w); p["eyes"] = "dark"; p["name"], p["cm"], p["makeup"], p["wear"] = name, c["cm"], c["makeup"], c["wear"]
    p["hair"].update(style=c["hair"], colour=c.get("colour", "black"), thick=1.0); p["hair"].update({q: c[q] for q in ("sheet", "part", "studs", "silver") if q in c}); p["build"].update(weight=c["weight"]); p["beard"] = c.get("beard", "none"); p["head"] = dict(shape=c["head"], amount=.2); p["face"] = {k: round(v * .35, 3) for k, v in p["face"].items()}; p["marks"]["moles"] = 0; p["push"] = c.get("push", 1.0); p["body"] = {k: c.get("body", {}).get(k, 0) for k in p["body"]}; p["build"]["muscle"] = c.get("muscle", p["build"]["muscle"]); f = _fits().get(name)
    if fitted: p["fit"] = [tuple(x) for x in f["shape"]] if f else []
    return p
