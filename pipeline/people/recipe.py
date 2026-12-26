"""The character engine, part 1: who somebody is.

A person is a RECIPE: a plain dict made from one seed, so the same seed always gives the same person.
Nothing here knows about Blender. `build.py` turns a recipe into a body.

Everybody is an adult. AGE_MIN is a hard floor, checked again in build.py: the body maker's own scale puts
25 years at 0.5 and goes down to children below that, so nothing under 0.5 is ever passed to it.
"""
from __future__ import annotations

import random

AGE_MIN, AGE_MAX = 25, 80

# who is on the street. share: how common. from: ancestry mixes, each (weight, asian, caucasian, african, skin range)
# skin is 0 (lightest) to 1 (deepest)
PEOPLE = {
    "thai":      dict(share=0.66, mix=[(1.0, 0.0, 0.0)], skin=(0.26, 0.62), hair=["black"] * 9 + ["brown"]),
    "luk_khrueng": dict(share=0.04, mix=[(0.55, 0.45, 0.0)], skin=(0.16, 0.42), hair=["black", "brown", "brown"]),
    "european":  dict(share=0.14, mix=[(0.0, 1.0, 0.0)], skin=(0.03, 0.26), hair=["brown", "brown", "dark blond", "blond", "grey", "red", "black"]),
    "south_asian": dict(share=0.06, mix=[(0.35, 0.65, 0.0)], skin=(0.45, 0.78), hair=["black"]),
    "african":   dict(share=0.04, mix=[(0.0, 0.0, 1.0)], skin=(0.72, 1.0), hair=["black"]),
    "middle_east": dict(share=0.03, mix=[(0.1, 0.9, 0.0)], skin=(0.2, 0.5), hair=["black", "brown"]),
    "east_asian": dict(share=0.03, mix=[(1.0, 0.0, 0.0)], skin=(0.08, 0.32), hair=["black", "black", "brown"]),
}

# what they are doing out tonight. who: ancestry allowed (None: anyone). age: years. sex: None, "f" or "m"
ROLES = {
    "moto_taxi":  dict(who=["thai"], age=(26, 60), sex="m", outfit="vest"),
    "vendor":     dict(who=["thai"], age=(32, 70), sex=None, outfit="apron"),
    "masseuse":   dict(who=["thai"], age=(28, 55), sex="f", outfit="spa"),
    "bar_host":   dict(who=["thai"], age=(25, 40), sex=None, outfit="night"),
    "office":     dict(who=["thai"], age=(25, 55), sex=None, outfit="office"),
    "local":      dict(who=["thai", "luk_khrueng"], age=(25, 75), sex=None, outfit="casual"),
    "tourist":    dict(who=["european", "south_asian", "african", "middle_east", "east_asian"], age=(25, 72), sex=None, outfit="holiday"),
    "expat":      dict(who=["european"], age=(45, 75), sex=None, outfit="holiday"),
    "guard":      dict(who=["thai"], age=(30, 62), sex="m", outfit="uniform"),
}

# Being masculine or feminine is not one switch. Four separate sliders, 0 masculine to 1 feminine, each with its own spread:
#   frame  the skeleton and build      face  the features      style  hair, clothes and make-up      move  how they carry themselves
# `gender` is who they are. A trans woman is a woman: her style and movement come from the same place as any other woman's,
# and her frame and face land wherever they land, as they do in life.
GENDERS = {
    "woman":       dict(share=0.495, frame=(0.95, 0.06), face=(0.88, 0.12), style=(0.82, 0.16), move=(0.80, 0.14)),
    "man":         dict(share=0.495, frame=(0.05, 0.06), face=(0.12, 0.12), style=(0.12, 0.12), move=(0.18, 0.13)),
    "trans_woman": dict(share=0.0, frame=(0.38, 0.17), face=(0.66, 0.16), style=(0.93, 0.07), move=(0.90, 0.09)),
    "trans_man":   dict(share=0.0, frame=(0.62, 0.15), face=(0.34, 0.14), style=(0.08, 0.08), move=(0.17, 0.10)),
    "nonbinary":   dict(share=0.0, frame=(0.5, 0.36), face=(0.5, 0.2), style=(0.5, 0.25), move=(0.5, 0.22)),
}
# average height in cm (masculine frame, feminine frame)
CM = {"thai": (170, 158), "luk_khrueng": (174, 163), "european": (179, 166), "south_asian": (170, 157), "african": (175, 163), "middle_east": (175, 162), "east_asian": (173, 161)}

# personality: five numbers, 0 to 1. The street behaviour (part 3) reads these and nothing else.
TRAITS = ("energy", "warmth", "nerve", "patience", "curiosity")

# face sliders, both sides at once where there are two. value -1..1: minus uses the first target, plus the second
FACE = {
    "nose_width": ("nose/nose-scale-horiz-decr", "nose/nose-scale-horiz-incr"),
    "nose_length": ("nose/nose-scale-vert-decr", "nose/nose-scale-vert-incr"),
    "nose_depth": ("nose/nose-scale-depth-decr", "nose/nose-scale-depth-incr"),
    "nose_bridge": ("nose/nose-greek-decr", "nose/nose-greek-incr"),
    "nose_hump": ("nose/nose-hump-decr", "nose/nose-hump-incr"),
    "nose_tip": ("nose/nose-point-down", "nose/nose-point-up"),
    "nose_wings": ("nose/nose-flaring-decr", "nose/nose-flaring-incr"),
    "eye_size": ("eyes/*-eye-scale-decr", "eyes/*-eye-scale-incr"),
    "eye_open": ("eyes/*-eye-height2-decr", "eyes/*-eye-height2-incr"),
    "eye_tilt": ("eyes/*-eye-corner2-down", "eyes/*-eye-corner2-up"),
    "eye_apart": ("eyes/*-eye-trans-in", "eyes/*-eye-trans-out"),
    "eye_bags": ("eyes/*-eye-bag-decr", "eyes/*-eye-bag-incr"),
    "brow_height": ("eyebrows/eyebrows-trans-down", "eyebrows/eyebrows-trans-up"),
    "brow_angle": ("eyebrows/eyebrows-angle-down", "eyebrows/eyebrows-angle-up"),
    "cheekbones": ("cheek/*-cheek-bones-decr", "cheek/*-cheek-bones-incr"),
    "cheek_full": ("cheek/*-cheek-volume-decr", "cheek/*-cheek-volume-incr"),
    "mouth_width": ("mouth/mouth-scale-horiz-decr", "mouth/mouth-scale-horiz-incr"),
    "lip_upper": ("mouth/mouth-upperlip-volume-decr", "mouth/mouth-upperlip-volume-incr"),
    "lip_lower": ("mouth/mouth-lowerlip-volume-decr", "mouth/mouth-lowerlip-volume-incr"),
    "mouth_corners": ("mouth/mouth-angles-down", "mouth/mouth-angles-up"),
    "cupids_bow": ("mouth/mouth-cupidsbow-decr", "mouth/mouth-cupidsbow-incr"),
    "chin_width": ("chin/chin-width-decr", "chin/chin-width-incr"),
    "chin_height": ("chin/chin-height-decr", "chin/chin-height-incr"),
    "chin_out": ("chin/chin-prominent-decr", "chin/chin-prominent-incr"),
    "jaw": ("chin/chin-bones-decr", "chin/chin-bones-incr"),
    "face_fat": ("head/head-fat-decr", "head/head-fat-incr"),
    "head_width": ("head/head-scale-horiz-decr", "head/head-scale-horiz-incr"),
    "ear_size": ("ears/*-ear-scale-decr", "ears/*-ear-scale-incr"),
    "ear_out": ("ears/*-ear-wing-decr", "ears/*-ear-wing-incr"),
}
HEAD_SHAPES = ["head/head-oval", "head/head-round", "head/head-square", "head/head-rectangular", "head/head-triangular", "head/head-invertedtriangular", "head/head-diamond"]
BODY = {
    "shoulders": ("torso/measure-shoulder-dist-decr", "torso/measure-shoulder-dist-incr"),
    "waist": ("torso/measure-waist-circ-decr", "torso/measure-waist-circ-incr"),
    "hips": ("torso/measure-hips-circ-decr", "torso/measure-hips-circ-incr"),
    "belly": ("stomach/stomach-tone-incr", "stomach/stomach-tone-decr"),
    "arm_muscle": ("arms/*-upperarm-muscle-decr", "arms/*-upperarm-muscle-incr"),
    "thighs": ("legs/measure-thigh-circ-decr", "legs/measure-thigh-circ-incr"),
    "calves": ("legs/measure-calf-circ-decr", "legs/measure-calf-circ-incr"),
    "neck": ("neck/measure-neck-circ-decr", "neck/measure-neck-circ-incr"),
}

# every hair style: (how feminine it reads 0..1, how common, texture it needs or None)
HAIR = {
    "shaved": (0.05, 3, None), "buzz": (0.08, 5, None), "crop": (0.10, 9, None), "side_part": (0.10, 7, None), "undercut": (0.15, 6, None), "quiff": (0.12, 5, None), "tousled": (0.12, 5, None),
    "curtains": (0.30, 4, None), "mullet": (0.30, 2, None), "man_bun": (0.25, 2, None), "receding": (0.02, 4, None), "bald": (0.02, 3, None),
    "pixie": (0.62, 3, None), "bob": (0.85, 6, None), "bob_fringe": (0.88, 5, None), "shoulder": (0.86, 7, None), "long": (0.95, 10, None), "long_fringe": (0.95, 4, None),
    "waves": (0.95, 6, None), "ponytail": (0.88, 8, None), "low_bun": (0.85, 6, None), "top_knot": (0.80, 3, None), "braid": (0.90, 2, None),
    "afro": (0.5, 4, "coil"), "locs": (0.4, 3, "coil"), "fade": (0.1, 6, "coil"), "cornrows": (0.45, 2, "coil"), "curls": (0.8, 3, "coil"),
}
BEARD = ["none", "none", "none", "none", "stubble", "stubble", "moustache", "goatee", "short_beard"]
EYES = {k: ["dark"] * 5 + ["brown"] * 2 for k in PEOPLE}
EYES.update(european=["blue", "blue", "green", "hazel", "brown", "brown", "grey"], luk_khrueng=["brown", "hazel", "dark"], middle_east=["dark", "brown", "hazel"])
CLOTH = {
    "vest": [(0.86, 0.26, 0.03)], "apron": [(0.10, 0.22, 0.16), (0.45, 0.08, 0.08), (0.08, 0.14, 0.32)], "spa": [(0.34, 0.12, 0.36), (0.10, 0.30, 0.28), (0.52, 0.42, 0.28)],
    "night": [(0.03, 0.03, 0.035), (0.42, 0.03, 0.08), (0.62, 0.60, 0.58), (0.30, 0.05, 0.26)], "office": [(0.62, 0.64, 0.68), (0.28, 0.36, 0.52), (0.55, 0.45, 0.42)],
    "casual": [(0.08, 0.08, 0.09), (0.55, 0.54, 0.50), (0.10, 0.20, 0.34), (0.38, 0.10, 0.08), (0.16, 0.26, 0.16)],
    "holiday": [(0.60, 0.30, 0.12), (0.12, 0.38, 0.42), (0.64, 0.62, 0.56), (0.48, 0.12, 0.22), (0.16, 0.18, 0.30)], "uniform": [(0.30, 0.36, 0.44)],
}
TROUSERS = [(0.05, 0.07, 0.13), (0.04, 0.04, 0.045), (0.24, 0.20, 0.15), (0.12, 0.14, 0.18)]


def _bell(r: random.Random, spread: float) -> float:
    return max(-1.0, min(1.0, r.gauss(0.0, spread)))


def _pick(r: random.Random, table: dict) -> str:
    names = list(table)
    return r.choices(names, [table[n]["share"] for n in names])[0]


def person(seed: int, role: str | None = None, **fixed) -> dict:
    """One person. `fixed` overrides anything: person(4, role='local', sex='f', age=30)."""
    r = random.Random(f"phi-{seed}")
    ancestry = _pick(r, PEOPLE)
    job = role or r.choice([k for k, v in ROLES.items() if ancestry in v["who"]])
    rule = ROLES[job]
    if ancestry not in rule["who"]:
        ancestry = r.choice(rule["who"])
    ancestry = fixed.get("ancestry", ancestry)
    a = PEOPLE[ancestry]
    asian, caucasian, african = r.choice(a["mix"])
    kinds = [k for k in GENDERS if rule["sex"] is None or (k in ("woman", "trans_woman")) == (rule["sex"] == "f")]
    gender = fixed.get("gender") or r.choices(kinds, [GENDERS[k]["share"] for k in kinds])[0]
    lean = {k: round(max(0.0, min(1.0, fixed.get(k, r.gauss(*GENDERS[gender][k])))), 3) for k in ("frame", "face", "style", "move")}
    lo, hi = rule["age"]
    age = int(round(max(AGE_MIN, min(AGE_MAX, fixed.get("age", r.triangular(lo, hi, lo + (hi - lo) * 0.35))))))
    older = (age - 25) / 50
    weight = max(0.12, min(0.95, r.gauss(0.42 + 0.16 * older + (0.08 if ancestry in ("european", "middle_east") else 0), 0.13)))
    muscle = max(0.2, min(0.9, r.gauss(0.52 - 0.12 * older, 0.12)))
    height = max(0.2, min(0.85, r.gauss(0.5, 0.11)))
    hair = r.choice(a["hair"])
    if older > 0.5 and r.random() < older:
        hair = "grey"
    fem, coil = lean["style"], ancestry == "african"
    bag = {k: n * 2.718 ** (-((fem - f) / 0.17) ** 2) for k, (f, n, need) in HAIR.items() if (need == "coil") == coil or (coil and k in ("shaved", "buzz", "bald", "braid"))}
    for k in ("bald", "receding"):
        if k in bag:
            bag[k] *= 0.0 if older < 0.2 else 3.0 * older
    style = r.choices(list(bag), [v + 1e-6 for v in bag.values()])[0]
    beard = r.choice(BEARD) if fem < 0.35 and gender in ("man", "trans_man", "nonbinary") else "none"
    makeup = max(0.0, r.gauss((fem - 0.45) * 0.9, 0.15)) if fem > 0.5 else 0.0
    if rule["outfit"] == "night":
        makeup = min(1.0, makeup + 0.3) if fem > 0.5 else 0.0
    tall, small = CM[ancestry]
    cm = round(max(145, min(200, max(-1.9, min(1.9, r.gauss(0, 1))) * 5.5 + tall + (small - tall) * lean["frame"])), 1)
    outfit = rule["outfit"]
    legs = "trousers" if outfit in ("vest", "uniform", "office", "spa") else r.choice(["shorts", "trousers"] if fem < 0.6 else ["shorts", "trousers", "skirt"])
    if outfit == "night":
        legs = "skirt" if fem > 0.6 and r.random() < 0.7 else "trousers"
    p = dict(
        seed=seed, role=job, ancestry=ancestry, gender=gender, lean=lean, age=age,
        race={k: round(v * 0.76 + 0.08, 3) for k, v in dict(asian=asian, caucasian=caucasian, african=african).items()},  # nobody is a textbook drawing of where they are from
        build=dict(weight=round(weight, 3), muscle=round(muscle, 3), height=round(height, 3), proportions=round(max(0.3, min(0.85, r.gauss(0.58, 0.1))), 3), bust=round(max(0.15, min(0.7, r.gauss(0.42, 0.1))), 3)),
        skin=round(r.uniform(*a["skin"]), 3),
        head=dict(shape=r.choice(HEAD_SHAPES), amount=round(r.uniform(0.05, 0.28), 3)),
        face={k: round(_bell(r, 0.34), 3) for k in FACE},
        body={k: round(_bell(r, 0.24), 3) for k in BODY},
        lopsided=round(r.uniform(0.02, 0.10), 3),  # nobody's two sides match
        hair=dict(style=style, colour=hair, thick=round(max(0.5, min(1.0, r.gauss(0.95 - 0.25 * older * (1 - lean["frame"]), 0.08))), 2)),
        beard=beard, makeup=round(min(1.0, makeup), 2), cm=cm,
        brows=dict(thick=round(max(0.35, min(1.5, r.gauss(1.15 - 0.5 * lean["style"], 0.15))), 2), arch=round(r.gauss(0.2 + 0.6 * lean["face"], 0.2), 2)),
        eyes=r.choice(EYES[ancestry]), marks=dict(freckles=round(max(0.0, r.gauss(-0.1, 0.3)), 2) if ancestry == "european" else 0.0, moles=r.choice([0, 0, 1, 2, 3])),
        clothes=dict(outfit=outfit, legs=legs, top=r.choice(CLOTH[outfit]), bottom=r.choice(TROUSERS), sleeve=round(r.uniform(0.25, 0.5), 2)),
        traits={t: round(max(0.05, min(0.95, r.gauss(0.5, 0.2))), 2) for t in TRAITS},
    )
    for k in ("skin",):
        if k in fixed:
            p[k] = fixed[k]
    assert p["age"] >= AGE_MIN
    return p


if __name__ == "__main__":
    import collections
    import sys

    many = [person(i) for i in range(2000)]
    assert person(7) == person(7) and min(p["age"] for p in many) >= AGE_MIN
    for key in ("ancestry", "role", "gender"):
        print(key, dict(collections.Counter(p[key] for p in many)), file=sys.stdout)
