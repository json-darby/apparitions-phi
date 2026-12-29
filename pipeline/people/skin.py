"""The character engine, part 2b: skin, brows, lips, stubble, make-up, nails and eyes, painted for one person.

Every body shares one skin layout, and texel.npz says where each pixel sits on the standard body, so everything here is
painted in real places (metres on the standard head), not in picture coordinates."""
import json
import os
import zlib

import numpy as np

import close

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, "..", "work", "people")
_map = None
_fine = 1.0

TONES = np.array([[238, 204, 184], [224, 180, 150], [203, 152, 116], [164, 111, 78], [104, 66, 46], [60, 38, 29]], "f") / 255
AT = np.array([0, .22, .42, .64, .85, 1.0])
HAIR = {"black": (.030, .024, .022), "greying": (.098, .090, .085), "brown": (.115, .068, .042), "dark blond": (.30, .205, .115), "blond": (.52, .385, .22), "red": (.31, .115, .045), "grey": (.42, .41, .40), "white": (.72, .71, .69)}
IRIS = {"dark": (.020, .010, .006), "brown": (.060, .027, .012), "hazel": (.13, .080, .032), "green": (.10, .15, .075), "blue": (.095, .18, .30), "grey": (.16, .20, .23)}


def lin(c):
    c = np.asarray(c, "f")
    return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def texels(which="body"):
    """body: the shared layout, 0.8 mm a dot. head: the head's own map, 0.25 mm a dot (headmap.py)"""
    global _map, _fine
    _map = _map or {}
    _fine = 3.2 if which == "head" else 1.0
    if which not in _map:
        d = np.load(os.path.join(WORK, "texel-head.npz" if which == "head" else "texel.npz"))
        k = 1 if which == "head" else d["pos"].shape[0] // 1024
        m = dict(pos=d["pos"][::k, ::k].astype("f"), nor=d["nor"][::k, ::k].astype("f"), msk=d["msk"][::k, ::k].astype("f") / 255, hit=d["hit"][::k, ::k], groups=[str(x) for x in d["groups"]],
                 J={str(n): v for n, v in zip(d["names"], d["joints"])}, ti=d["ti"][::k, ::k], tw=d["tw"][::k, ::k].astype("f"))
        r = np.zeros(int(m["ti"].max()) + 1, "f")  # how deep into the lips: 0 the skin above, 8 where they meet
        for i, ring in enumerate(json.load(open(os.path.join(HERE, "lips.json")))):
            r[[j for j in ring if j < len(r)]] = i
        m["ring"] = (r[m["ti"]] * m["tw"]).sum(-1).astype("f")
        if which == "head": import lids; m["lid"] = [(a[m["ti"]] * m["tw"]).sum(-1).astype("f") for a in lids.field()]  # the map of the eye: how far from the edge of the lid, upper or lower, how far along
        _map[which] = m
    return _map[which]


def noise(p, f, seed=0):
    """smooth 3D noise, 0..1, at points p"""
    key = (f, seed, p.shape, np.ascontiguousarray(p[::97, ::89]).tobytes()) if p.ndim == 3 and p.shape[0] > 512 else None  # every head shares one map: work it out once
    if key in _noise: return _noise[key].astype("f")
    f_ = None
    if key:
        import zlib; f_ = os.path.join(WORK, "grain", f"{zlib.crc32(repr(key[:3]).encode() + key[3]):08x}.npy")
        if os.path.exists(f_): _noise[key] = np.load(f_); return _noise[key].astype("f")
    q = p.reshape(-1, 3); on = np.flatnonzero(np.abs(q).sum(1) > 0) if key else np.arange(len(q)); out = np.zeros(len(q), "f")  # only where there is skin, a slice at a time
    for k in range(0, len(on), 400000): j = on[k:k + 400000]; out[j] = _noise_at(q[j], f, seed)
    out = out.reshape(p.shape[:-1])
    if key and len(_noise) < 14: _noise[key] = out.astype("f2"); os.makedirs(os.path.dirname(f_), exist_ok=True); (f, seed) in SAME and np.save(f_, _noise[key])
    return out


_noise = {}
SAME = {(14, 1), (60, 2), (420, 3), (900, 6), (520, 9), (50, 4), (760, 21), (1500, 22), (620, 21), (1250, 22), (150, 12), (520, 14), (260, 5), (520, 15)}  # the grain that is the same on everybody


def _noise_at(p, f, seed):
    q = p * f + seed * 17.13
    i = np.floor(q).astype(np.int64)
    u = q - i
    u = u * u * (3 - 2 * u)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = (i[..., 0] + dx) * 374761393 + (i[..., 1] + dy) * 668265263 + (i[..., 2] + dz) * 2147483647 + seed * 1274126177
                h = (h ^ (h >> 13)) * 1274126177 & 0xffffffff
                h = ((h ^ (h >> 16)) & 0xffff) / 65535.0
                w = (u[..., 0] if dx else 1 - u[..., 0]) * (u[..., 1] if dy else 1 - u[..., 1]) * (u[..., 2] if dz else 1 - u[..., 2])
                out = out + w * h
    return out.astype("f")


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blob(p, c, r):
    """soft spot, both sides of the face at once"""
    d = np.stack([(np.abs(p[..., 0]) - c[0]) / r[0], (p[..., 1] - c[1]) / r[1], (p[..., 2] - c[2]) / r[2]], -1)
    return np.exp(-(d ** 2).sum(-1))


def blur(a, n):
    """soften by a real distance, whichever map it is"""
    s = (.4 * n) ** .5 * _fine
    try: import cv2
    except ImportError:  # inside Blender
        r = int(s * 2.5 + 1); k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * s * s)); k /= k.sum(); a = np.asarray(a, "f")
        for ax in (0, 1): a = sum(w * np.roll(a, i - r, ax) for i, w in enumerate(k)).astype("f")
        return a
    return cv2.GaussianBlur(np.asarray(a, "f"), (0, 0), s)


def beard(P):
    """how far inside a natural full beard a point of the standard head is, in metres; below 0 is bare skin.
    Sideburn from the front of the ear, down the cheek to the moustache, round the mouth, and under the jaw from ear to
    ear, stopping where the throat begins: never at the chin."""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    cheek = np.interp(y, [-.140, -.115, -.095, -.076, -.063, -.055], [1.3505, 1.3425, 1.337, 1.343, 1.380, 1.391]) - z
    back = np.interp(z, [1.300, 1.322, 1.352, 1.362], [-.060, -.046, -.052, -.057]) - y
    throat = np.maximum(-.081 - y, z - (1.317 + .1 * (y + .08)))
    lip = np.where(y < -.10, (np.hypot(x / .0245, (z - 1.334) / .0096) - 1) * .012, 1)
    return np.minimum(np.minimum(cheek, back), np.minimum(throat, lip))


def beard_kind(P, kind):
    """the same number for every named cut: a goatee and a moustache are a full beard with the rest shaved off"""
    d = beard(P); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; front = np.minimum(1, (y < -.095) * 1.)
    if kind == "goatee": return np.where(front > 0, np.minimum(d, .0262 + .10 * np.maximum(0, 1.345 - z) * (z > 1.32) - x), -1.)
    if kind == "moustache": return np.where(front > 0, np.minimum(np.minimum(d, .0275 - x), z - (1.3405 - .15 * np.maximum(0, x - .010))), -1.)
    return d


def stubble(P, grow=1.):
    """a day or three of growth: every hair its own dot, thick on lip, chin and jaw, nearly nothing up on the cheek"""
    d = beard(P); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; low = ss(1.352, 1.325, z); chin = np.exp(-((z - 1.303) / .018) ** 2) * ss(.034, .016, x); lip = np.exp(-((z - 1.3480) / .0048) ** 2) * ss(.030, .022, x) * ss(.0004, .004, x)
    dense = np.clip(ss(-.004, .014, d) * (.30 + .45 * low + .30 * chin) + .35 * lip * (y < -.10), 0, 1); dot = .5 * noise(P, 1700, 21) + .5 * noise(P, 2700, 22)
    return np.clip(dense * .26 + dense * .62 * ss(.58 - .22 * dense, .76 - .20 * dense, dot), 0, .8) * grow


def whisker(P):
    """a short natural beard: dense along the jaw and chin, thinning up the cheek until single coils show skin between them"""
    d = beard(P); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; low = ss(1.352, 1.322, z); dense = np.clip(ss(-.004, .015, d) * (.42 + .75 * low), 0, 1); front = ss(-.094, -.104, y)
    top = 1.3486 - .16 * np.maximum(0, x - .013); tash = np.exp(-(np.abs(z - top) / .0050) ** 2.6) * ss(.036, .024, x) * (.50 + .50 * ss(-.0010, .0050, x)); side = np.exp(-((x - .0300 - .12 * np.maximum(0, 1.338 - z)) / .0066) ** 2) * ss(1.351, 1.343, z) * ss(1.310, 1.320, z)
    chin = ss(1.3245, 1.3185, z + .10 * np.maximum(0, x - .012)) * ss(1.296, 1.304, z) * ss(.036, .024, x); soul = np.exp(-(x / .0085) ** 2 - ((z - 1.3215) / .0042) ** 2)  # one beard: lip, corners, under the lip and chin run into each other, thinner where a man's own is thinner
    dense = np.maximum(dense, np.maximum.reduce([.86 * tash, .74 * side, .84 * chin, .74 * soul]) * front)
    coil = .6 * noise(P, 620, 21) + .4 * noise(P, 1250, 22); fine = noise(P, 1500, 22); return ss(-.20, .26, dense - 1.0 + coil * .92 + .02) * ss(.02, .12, dense) * (.74 + .26 * ss(.30, .62, fine))


def strand(P):
    """fine hairs running back from the forehead, for a hairline that is not a line"""
    return noise(np.stack([P[..., 0] * 9, P[..., 1] * .6, P[..., 2] * .6], -1), 150, 12)


def paint(p, which="body"):
    """colour (linear light) and roughness, both square, bottom row first"""
    m = texels(which)
    P, N, hit = m["pos"], m["nor"], m["hit"]
    G = {g: m["msk"][..., i] for i, g in enumerate(m["groups"])}
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    r = np.random.default_rng(p["seed"] + 5)
    old = max(0.0, (p["age"] - 25) / 50)
    tone = p["skin"]
    base = lin(np.stack([np.interp(tone, AT, TONES[:, k]) for k in range(3)]))
    ft = p.get("feat") or {}
    photo = os.path.join(WORK, f"photo-{ft.get('detail') or p.get('name')}-{which}.npz")
    photo = np.load(photo) if os.path.exists(photo) else None
    if photo is not None:
        own = photo["base"]; base = true_tone(ft.get("skin") or ft.get("detail") or p.get("name"), which)
        if ft.get("grown"): base = (base * lighter(p)).astype("f")
        rgb, seen = photo["rgb"].astype("f"), photo["w"].astype("f")
        if which == "head":  # the camera saw the head as a ball does: where skin folds away behind other skin it saw nothing, and nothing is taken from it there
            import cv2, headmap; uv0 = (headmap.unwrap(P) * headmap.S - .5).astype("f"); rgb, seen = (cv2.remap(i, uv0[..., 0], uv0[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for i in (rgb, seen)); ray = P - headmap.MID; out = (N * ray).sum(-1) / np.maximum(np.linalg.norm(ray, axis=-1), 1e-6); seen = seen * ss(.10, .30, out)
        if which == "head":
            rgb = level(rgb, seen); who = ft.get("detail") or p.get("name")
            lid = LIDS.get(who)
            if lid:  # half-closed eyes hide their own lids from the camera: borrow the fall of light from lids that do not
                q = np.load(os.path.join(WORK, f"photo-{lid}-head.npz")); g = level(q["rgb"].astype("f"), q["w"].astype("f")) / q["base"]; e = np.hypot((x - .0285) / .0205, (z - 1.3975) / .0098); e = ss(1.12, .86, e)[..., None] * (y < -.06)[..., None]; rgb = rgb * (1 - e) + own * np.clip(g, .02, 1.6) * e
        if ft.get("skin") and ft["skin"] != ft.get("detail"): rgb = base * np.clip(rgb / own, .02, 1.7) ** .92  # their detail, this person's skin
    c = np.ones(P.shape, "f") * base
    head = ss(1.265, 1.29, z) * (y < .06)
    face = head * ss(-.035, -.075, y)
    # blood under the skin, and where the sun has been
    big, mid, fine = noise(P, 14, 1), noise(P, 60, 2), noise(P, 420, 3)
    c *= (.93 + .14 * big)[..., None] * (.965 + .07 * mid)[..., None] * (.965 + .07 * fine)[..., None]
    red = np.zeros(P.shape[:2], "f")
    red += .55 * blob(P, (.047, -.105, 1.362), (.022, .05, .018)) + .5 * blob(P, (0, -.155, 1.362), (.014, .03, .014)) + .55 * G["ears"] + .25 * blob(P, (0, -.13, 1.302), (.02, .04, .012))
    J = m["J"]
    for j, w in (("l-knee", .035), ("l-elbow", .03), ("l-finger-2-2", .012), ("l-finger-3-2", .012), ("l-finger-4-2", .012), ("l-finger-5-2", .01), ("l-ankle", .03)):
        red += .4 * np.exp(-(((np.stack([x, y, z], -1) - J[j]) / w) ** 2).sum(-1))
    red *= 1.05 - .55 * tone
    c = c * (1 + red[..., None] * np.array([.10, -.20, -.22], "f"))
    # round the eyes: thinner, darker skin
    tired = .20 + .30 * old + .18 * max(0, p["face"]["eye_bags"])
    shade = blob(P, (.030, -.14, 1.3835), (.017, .03, .0055)) * tired + .20 * blob(P, (.028, -.14, 1.4055), (.017, .03, .006))
    own_face = which == "head" and photo is not None  # a measured face gets its own brows, lids, lashes, lips and nostrils further down: none of the stock ones may lie underneath
    st_ = 0. if own_face else 1.
    c *= 1 - st_ * shade[..., None] * np.array([.55, .72, .62], "f")
    c *= 1 - st_ * .75 * (blob(P, (.0085, -.1465, 1.3535), (.0036, .012, .0026)))[..., None]  # nostrils
    # spots, moles, freckles: first their own, every one where it is
    if which == "head" and p["marks"].get("own", 1) and own_look(p) is not None and not close.has(p.get("name")):
        for x0, y0, z0, r0, k0 in own_look(p)["marks"]:
            f = np.exp(-(((P - np.array([x0, y0, z0], "f")) ** 2).sum(-1) / (1.15 * r0) ** 2) ** 1.3) * min(.75, 1.7 * k0); c = c * (1 - f[..., None] * np.array([.78, 1.05, 1.15], "f"))
    if p["marks"]["freckles"] > 0:
        f = ss(.66, .78, noise(P, 520, 9)) * ss(.35, .7, big + .25) * (blob(P, (.03, -.13, 1.368), (.035, .06, .025)) + .25 * (z < 1.25))
        c *= 1 - f[..., None] * p["marks"]["freckles"] * np.array([.22, .42, .52], "f")
    for _ in range(0 if close.has(p.get("name")) else p["marks"]["moles"] + int(old * 4)):
        a = r.uniform(-.06, .06), r.uniform(1.31, 1.44)
        if abs(a[0]) < .037 and 1.328 < a[1] < 1.426: a = np.copysign(.041 + .4 * abs(a[0]), a[0]), a[1]  # out on the cheek or the temple, never on a nose, a lip, an eye or in a brow
        d = np.hypot(P[..., 0] - a[0], z - a[1]) / r.uniform(.0008, .0015)
        c *= 1 - (.72 * np.exp(-d ** 4) * face)[..., None]
    if old > .1:  # lines: forehead, crow's feet, smile lines
        f = np.zeros(P.shape[:2], "f")
        r2 = np.random.default_rng(zlib.crc32(("brow" + str(p.get("name"))).encode()))  # nobody's forehead is ruled: each line has its own height, its own two ends, and is deeper in some places than in others
        for k, zz in enumerate((1.4315, 1.4405, 1.4495)):
            d_ = z - zz - r2.uniform(-.0014, .0014) - r2.uniform(.0014, .0034) * np.cos(x * 60) - r2.uniform(-.045, .045) * P[..., 0] - .0050 * (noise(P, 45, 4 + k) - .5) - .0016 * (noise(P, 150, 14 + k) - .5); e_ = np.where(P[..., 0] > 0, r2.uniform(.026, .041), r2.uniform(.026, .041))
            deep = r2.uniform(.60, 1.0) * ss(e_, e_ - .018, x) * ss(.22, .62, noise(P, 70, 24 + k)); f += deep * (np.exp(-(d_ / (.0006 + .0006 * noise(P, 90, 34 + k))) ** 2) + .30 * np.exp(-(d_ / .0026) ** 2))
        for k in range(3):
            f += np.exp(-((z - 1.396 - (k - 1) * .16 * (x - .044) * 3) / .0006) ** 2) * ss(.046, .049, x) * ss(.062, .055, x)
        f += 1.3 * np.exp(-((x - .020 - (1.362 - z) * .42) / .0011) ** 2) * ss(1.330, 1.340, z) * ss(1.366, 1.357, z)
        c *= 1 - (f * face * min(.5, old * .5) * (close.WHO[p["name"]]["lines"] if close.has(p.get("name")) else 1))[..., None] * np.array([.55, .7, .7], "f")
    # scalp and body hair shadow, stubble and beards
    hair = np.asarray(HAIR[p["hair"]["colour"]], "f")
    if p["hair"]["colour"] == "greying": hair = hair * .25 + np.asarray(HAIR["black"], "f") * .75  # brows keep their colour long after the head has started to go grey
    hc = np.minimum(hair * 1.5, 1)
    dots = ss(.35, .75, noise(P, 900, 6))
    jaw = np.clip(ss(1.348, 1.338, z + np.maximum(0, .062 - x) * .16 - np.maximum(0, x - .035) * 1.2) * ss(1.268, 1.292, z) * ss(.0, -.03, y), 0, 1)
    lip = ss(.50, .98, blur(G["lips"], 2)) * (np.hypot(x / .0235, (z - 1.3338) / .0118) < 1.04)  # the group takes in a ring of skin round the lips
    tash = blob(P, (.011, -.145, 1.3495), (.013, .03, .0042))
    chin = blob(P, (0, -.14, 1.306), (.017, .04, .015))
    jaw *= 1 - ss(.15, .5, blur(lip, 6))
    tash = tash * (1 - ss(.3, .7, lip))
    b = {"none": 0 * jaw, "stubble": stubble(P), "moustache": np.maximum(.85 * ss(-.001, .005, beard_kind(P, "moustache")), .4 * stubble(P)), "goatee": np.maximum(.85 * ss(-.001, .006, beard_kind(P, "goatee")), .4 * stubble(P)), "short_beard": .92 * whisker(P), "full_beard": .95 * whisker(P)}[p["beard"]]
    if p["beard"] == "none" and p["lean"]["frame"] < .3 and p["lean"]["style"] < .5:
        b = .14 * np.maximum(jaw, tash)
    b = b * 0  # beards and stubble are a layer the game lays on, so they can be put on, grown and shaved off: beard.py
    grown = (b, hc)
    c = c * (1 - b[..., None]) + hc * b[..., None]
    if p["hair"]["style"] in ("shaved", "buzz", "bald", "fade", "undercut", "cornrows", "receding"):
        s = blur(G["scalp"], 5) * {"shaved": .5, "buzz": .86, "bald": .18, "fade": .8, "undercut": .8, "cornrows": .40, "receding": .3}[p["hair"]["style"]] * (.72 + .28 * dots)
    else:
        s = ss(.40, .60, blur(G["scalp"], 5) + .20 * (strand(P) - .5)) * .97
    if ft.get("line") and p["hair"]["style"] != "bald":  # their own hairline: single hairs first, then more, never a hard edge
        import features; d, rule = features.hairline(P, ft["line"], ft.get("lop", 0)); full = float(np.percentile(s[G["scalp"] > .9], 60)) if (G["scalp"] > .9).any() else .9
        fine_ = noise(np.stack([P[..., 0] * 9, P[..., 1] * .5, P[..., 2] * .5], -1), 520, 14); 
        import cv2; on = (blur(G["scalp"], 11) > .5).astype("u1"); dt = cv2.distanceTransform(on, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - on, cv2.DIST_L2, 5); side = np.minimum(np.clip(blur(dt.astype("f"), 4) * (.00026 if which == "head" else .0008), -.03, .03), features.sideburn(P, ft["line"], p["lean"]["style"] > .5))
        lie = noise(np.stack([P[..., 0] * .5, P[..., 1] * 9, P[..., 2] * .7], -1), 520, 15); D = np.clip(d, -.03, .03) * rule + side * (1 - rule) + (.0030 * (strand(P) - .5) + .0062 * (fine_ - .5)) * rule + .0085 * (lie - .5) * (1 - rule)  # past the temple the line runs down in front of the ear, over it and round the nape, all one line
        D = np.where(rule > 0, np.minimum(D, d + .004 * (fine_ - .5) + .015 * (1 - rule) ** 4), D)  # where the two lines meet, the forehead's own line has the last word
        s = ss(-.0030, .0038, D) * full; s = s * ((.72 + .28 * dots) / .86 if p["hair"]["style"] in ("shaved", "buzz", "fade", "undercut", "cornrows", "receding") else 1)
    s = s * (1 - ss(.30, .60, blur(G["ears"], 3)))  # no hair is ever painted on an ear
    under = 1 if p["hair"]["style"] in ("shaved", "buzz", "bald", "fade", "undercut", "cornrows", "receding") else .36  # as dark as the hair that stands on it, or a pale band shows between the two
    if ft.get("line") and p["hair"]["style"] == "low_bun": s = s * (1 - .72 * ss(.0013, .0004, x + .0008 * (noise(P, 300, 16) - .5)) * ss(-.012, -.040, y) * (z > 1.40))  # the bare line of a parting
    c = c * (1 - s[..., None]) + hair * under * s[..., None]
    # brows, hair by hair
    t = np.clip((x - .0125) / .0395, 0, 1)
    line = 1.4125 + (.0045 + .0035 * p["brows"]["arch"]) * np.sin(np.clip(t * 1.25, 0, 1.3) * np.pi * .62) - .0035 * ss(.62, 1, t)
    wide = .0034 * p["brows"]["thick"] * (1.05 - .72 * t ** 1.6)
    d = (z - line) / wide
    strands = noise(np.stack([(x * .9 - z * (.9 - 1.3 * t)) * 5.2, (x * .5 + z) * .45, y * 0], -1), 420, 8)
    brow = np.exp(-np.abs(d) ** 2.4) * ss(.0105, .0165, x) * ss(.0535, .046, x) * ss(-.07, -.10, y) * (.74 + .34 * ss(.25, .65, strands))
    brow = st_ * np.clip(brow * (.78 + .22 * min(1, p["brows"]["thick"])), 0, .96)
    bc = np.minimum(np.where(hair.max() > .2, hair * .34, hair * 1.25), 1)
    c = c * (1 - brow[..., None]) + bc * brow[..., None]
    # lashes and liner, following the lids
    e = np.hypot((x - .0282) / .0150, (z - (1.3965 + .0012 * (x - .028) / .014)) / .0068)
    fem, mk = p["lean"]["style"], p["makeup"]
    up = ss(1.394, 1.399, z)
    liner = np.exp(-((e - 1.0) / (.11 + .10 * mk)) ** 2) * (up * (.62 + .36 * fem) + (1 - up) * (.22 + .2 * mk)) * ss(-.09, -.115, y)
    wing = mk * np.exp(-((z - 1.3985 - (x - .043) * .45) / .0011) ** 2) * ss(.040, .043, x) * ss(.053, .047, x) * ss(-.05, -.09, y)
    c *= 1 - st_ * np.clip(liner if photo is not None else np.maximum(liner, wing), 0, .94)[..., None]  # (round measured eyes the lash line is drawn later, on the lids themselves)
    # lips
    lp = blur(lip, 1)
    natural = base * np.array([.98, .62, .60], "f") * (1.02 - .15 * tone)
    if p["lean"]["style"] < .5:
        natural = natural * .55 + base * .45 * np.array([1, .8, .78], "f")
    stick = lin(np.array([[.66, .16, .20], [.72, .32, .32], [.50, .08, .16], [.76, .28, .42], [.58, .25, .20]], "f")[r.integers(5)])
    if ft.get("stick"): stick = lin(np.array(ft["stick"], "f"))
    lc = natural * (1 - min(.92, mk * 1.1)) + stick * min(.92, mk * 1.1)
    seam = np.exp(-((z - 1.3338) / .0011) ** 2) * lp
    w = st_ * (lp * (.80 + .20 * noise(np.stack([P[..., 0] * 9, y, z * 1.2], -1), 260, 5)))[..., None]
    c = c * (1 - w) + lc * w
    c *= 1 - st_ * .72 * seam[..., None]
    if mk > 0:  # shadow on the lids, colour on the cheeks
        lid = blob(P, (.030, -.14, 1.4065), (.0165, .03, .0050)) * (1 - brow) * mk * st_
        sc = lin(np.array([[.35, .20, .18], [.42, .22, .32], [.22, .18, .24], [.50, .33, .20]], "f")[r.integers(4)])
        c = c * (1 - .62 * lid[..., None]) + sc * .62 * lid[..., None]
        ch = blob(P, (.049, -.10, 1.368), (.020, .05, .012)) * .20 * mk
        c = c * (1 - ch[..., None]) + base * np.array([1.12, .58, .60], "f") * ch[..., None]
    # nails
    nail = blur(G["fingernails"], 1)
    polish = mk > .45
    nc = stick if polish else base * np.array([1.12, .92, .88], "f")
    c = c * (1 - .85 * nail[..., None]) + nc * .85 * nail[..., None]
    rough = .50 + .08 * (fine - .5) - .10 * blob(P, (0, -.14, 1.375), (.018, .05, .045)) - .06 * blob(P, (0, -.12, 1.435), (.04, .05, .018)) - .16 * lp * (.3 + mk) - .25 * nail * polish + .10 * s + .34 * b
    if photo is not None:  # the cast: their own skin, measured from their own portrait
        k = seen
        l = np.log(np.maximum(rgb.mean(-1), 1e-4) / base.mean())  # only skin counts: no fringe, shirt collar or backdrop from the picture
        part = np.maximum(ss(.060, .050, x) * ss(1.374, 1.386, z) * ss(1.434, 1.422, z), ss(.022, .013, x) * ss(1.340, 1.349, z) * ss(1.372, 1.360, z))  # brows, lids and nostrils are dark because they are, not because something is in the way
        k = k * (part + (1 - part) * blur(np.exp(-(np.minimum(l, 0) / .75) ** 4 - (np.maximum(l, 0) / .55) ** 4), 14))
        if p["beard"] != "none":
            k = k * ss(1.349, 1.358, z)  # the beard is grown, not copied
        l_ = rgb @ np.array([.25, .6, .15], "f"); mid_ = float(np.median(l_[k > .6])) if (k > .6).any() else 1.; k = k * (1 - blur(ss(.86, .62, blur(l_, 4) / mid_) * ss(.036, .043, x) * ss(1.404, 1.414, z), 5) ** .5)  # the hair at the edge of the portrait is not skin
        k = k[..., None]
        if ft.get("line"): k = k * (1 - ss(.05, .5, s))[..., None]  # nobody else's fringe comes along with the skin
        if which == "head":  # where the camera could not see, the skin beside it runs on in, so no fold ever has a pale or a dark edge
            kk = k[..., 0]; y3 = np.array([.25, .6, .15], "f"); ns = ss(.024, .017, x) * ss(1.336, 1.342, z) * ss(1.374, 1.366, z) * (y < -.09); around = blur(rgb @ y3 * kk, 60) / np.maximum(blur(kk, 60), .02); tone_ = blur(rgb * kk[..., None], 60) / np.maximum(blur(kk, 60), .02)[..., None]; low_ = (ss(.80, .56, rgb @ y3 / np.maximum(around, 1e-3)) * ns)[..., None]; rgb = rgb * (1 - low_) + tone_ * .70 * low_  # nothing beside a nostril is as dark as a nostril
            import features; tr = features.traced(ft.get("grown") or ft.get("detail") or p.get("name")) if not ft.get("brows") else None; own_ = None if ft.get("brows") else dict(brow_read(rgb, kk, P), **({"trace": tr} if tr else {}))
            raw = rgb  # a portrait is only measured (tones, brow, lip colour): not one spot of it is ever laid on a face
        c = own_skin(c, P, N, base, p, which)
        if which == "head":
            sky = (np.load(WORK + "/naris.npy")[m["ti"]] * m["tw"] / np.maximum(m["tw"].sum(-1, keepdims=True), 1e-6)).sum(-1); at_ = ss(.0168, .0150, x) * ss(.0030, .0042, x) * ss(1.3440, 1.3465, z) * (y < -.095); deep_ = blur(ss(.70, .46, sky) * at_, 1.5)[..., None]  # inside the nostrils, by how much sky each spot really sees (work/people/naris.py)
            c = c * (1 - .34 * blur(np.clip(1 - sky, 0, .6) * (x < .024) * (z > 1.340) * (y < -.09), 2) * (1 - deep_[..., 0]))[..., None]; c = c * (1 - deep_) + base * np.array([.085, .040, .034], "f") * deep_
        if which == "head":
            import nose  # the soft dark of the creases, from this person's own finished nose
            if p.get("name") in nose.NOSES: f_ = nose.creases(np.load(f"{WORK}/out/{p['name']}-co.npy").astype("f8")); f_ = np.r_[f_, np.zeros(max(0, int(m["ti"].max()) + 1 - len(f_)))]; q_ = blur(((f_[m["ti"]] * m["tw"]).sum(-1) / np.maximum(m["tw"].sum(-1), 1e-6)).astype("f"), 2); c = c * (1 - q_[..., None] * np.array([.30, .37, .36], "f"))
        if which == "head" and not close.has(p.get("name")): import features; c = brow_hairs(c, P, features.brow_of(own_ or ft["brows"], p["lean"]["style"] > .5, own_ is not None, bool(ft.get("deep"))), bc, True, p["lean"]["style"] <= .5)
        c = mouth(c, m["ring"], P, base, raw if which == "head" else rgb, p, mk, stick, which == "head")
    else:
        c = mouth(c, m["ring"], P, base, None, p, mk, stick)
    if 0: b_ = (np.clip(grown[0] * 1.06, 0, .97) * ss(2.0, 1.2, m["ring"]))[..., None]; c = c * (1 - b_) + grown[1] * (.42 + .75 * noise(P, 760, 21))[..., None] * b_  # a beard is laid on last, over the finished skin, and stops at the lips
    if which == "head": c = lids_on(c, m["lid"], P, base, p, mk, sc if mk > 0 else None, photo is not None)
    # spread past the edges so nothing leaks in at a seam
    ok = hit.copy()
    for _ in range(6):
        w0, cc, rr = 0, 0, 0
        for ax, k in ((0, 1), (0, -1), (1, 1), (1, -1)):
            h = np.roll(ok, k, ax)
            w0 = w0 + h
            cc = cc + np.roll(c, k, ax) * h[..., None]
            rr = rr + np.roll(rough, k, ax) * h
        f = ~ok & (w0 > 0)
        c[f], rough[f] = (cc / np.maximum(w0, 1)[..., None])[f], (rr / np.maximum(w0, 1))[f]
        ok |= f
    if which == "head":  # round the eyes the paint simply runs on past its edge
        import cv2; near = (np.abs(m["lid"][0]) < .03) | ~hit; h, w_ = hit.shape; v, u = np.mgrid[0:h, 0:w_]; e = ~hit & ~((v > .27 * h) & (v < .385 * h) & (np.abs(u - .5 * w_) < .16 * w_)); _d, lb = cv2.distanceTransformWithLabels((~hit).astype("u1"), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); at = np.zeros(lb.max() + 1, int); at[lb[hit]] = np.flatnonzero(hit); c[e] = c.reshape(-1, 3)[at[lb[e]]]
    if which == "head":  # the openings themselves are not skin: a lash line round the eyes and the dark between the lips, so no pale rim ever shows
        h, w_ = hit.shape; v, u = np.mgrid[0:h, 0:w_]; import cv2; _n, lb, st, _c = cv2.connectedComponentsWithStats((~hit).astype("u1"), connectivity=4); size = st[:, 4]; gap = ~hit & (size[lb] < .012 * h * w_) & (size[lb] > 24) & (u > .30 * w_) & (u < .70 * w_) & (v > .27 * h) & (v < .385 * h); g = np.clip(blur(gap.astype("f"), 3) * 2.4 - .35, 0, 1); lash = np.where((v > .45 * h)[..., None], np.array([.020, .013, .011], "f") if p["lean"]["style"] > .5 else base * np.array([.20, .14, .12], "f"), base * np.array([.22, .10, .09], "f"))
        g = np.maximum(g * .85, gap)[..., None]; c = c * (1 - g) + lash * g
    return np.clip(c, 0, 1), np.clip(rough, .2, .9)


def level(rgb, w):
    """the studio lamp stood on one side: take its shade off, so the only light on this face is the street's"""
    l = np.log(np.maximum(rgb @ np.array([.25, .6, .15], "f"), 2e-3)); m = np.clip(w, 0, 1); mm = m * m[:, ::-1]; f = np.ones_like(rgb[..., 0])
    y3 = np.array([.25, .6, .15], "f"); mean = (rgb * m[..., None]).sum((0, 1)) / max(m.sum(), 1); mean = mean / (mean @ y3); own = rgb / np.maximum(rgb @ y3, 1e-3)[..., None]; far = blur(1 - m, 60)[..., None]; rgb = (own * (1 - np.clip(.25 + 1.6 * far, 0, .9)) + mean * np.clip(.25 + 1.6 * far, 0, .9)) * (rgb @ y3)[..., None]  # towards the edge of the picture the lamp turned the skin orange: the skin did not
    for s, a in ((260, .85), (70, .80), (16, .65)): d = blur((l[:, ::-1] - l) * mm, s) / np.maximum(blur(mm, s), .08) * .5 * a; l = l + d; f = f * np.exp(d)
    out = np.clip(rgb * f[..., None], 0, 1); lum = out @ y3; ok = m; low = blur(lum * ok, 42) / np.maximum(blur(ok, 42), 1e-3); goal = float(np.median(low[ok > .6])) if (ok > .6).any() else 1.; dark = float(np.clip((.42 - goal) / .30, 0, 1)); even = np.clip((goal / np.maximum(low, 1e-3)) ** (.30 + .55 * dark), .6, 1.9)  # the portrait's own light and shade come off the skin (the more so the darker it is): the street lights the face, not the photograph
    grey = out / np.maximum(lum, 1e-3)[..., None]; tint = blur(grey * ok[..., None], 42) / np.maximum(blur(ok, 42), 1e-3)[..., None]; av = (grey * ok[..., None]).sum((0, 1)) / max(ok.sum(), 1); out = out * (np.clip(av / np.maximum(tint, 1e-3), .7, 1.4) ** (.35 + .5 * dark)); return np.clip(out * even[..., None], 0, 1)


def brow_read(rgb, w, P):
    """a person's own brow, measured off their portrait: how high, how arched, how tilted, how thick, how dark and how long. The hairs are then drawn to those numbers"""
    Q = np.nan_to_num(P, nan=9.); x, y, z = np.abs(Q[..., 0]), Q[..., 1], Q[..., 2]; rgb, w = np.nan_to_num(rgb), np.nan_to_num(w); l = np.log(np.maximum(rgb @ np.array([.25, .6, .15], "f"), 2e-3))
    near = (x > .008) & (x < .062) & (z > 1.3985) & (z < 1.4400) & (y < -.05) & (w > .3); X, Z, L = x[near], z[near], l[near]; B = np.clip(((X - .010) / .0025).astype(int), 0, 20); xs, cs, ts, ds = [], [], [], []
    for b in range(21):
        o = B == b
        if o.sum() < 60: continue
        zz, ll = Z[o], L[o]; g = np.linspace(1.3985, 1.4400, 36); h = np.array([np.median(ll[np.abs(zz - q) < .0010]) if (np.abs(zz - q) < .0010).any() else np.nan for q in g]); h = np.where(np.isfinite(h), h, np.nanmedian(h)); d = np.clip(np.percentile(h, 78) - h, 0, None); d = d * np.exp(-((g - brow_line(np.array(.010 + (b + .5) * .0025))[1]) / .0085) ** 4); d = np.clip(d - .28 * d.max(), 0, None)
        if d.max() < .02: continue
        c = (g * d).sum() / d.sum(); xs.append(.010 + (b + .5) * .0025); cs.append(c); ts.append(2.35 * np.sqrt((((g - c) ** 2) * d).sum() / d.sum())); ds.append(d.max())
    if len(xs) < 6: return dict(lift=0., arch=0., thick=1., tilt=0., dark=.7, long=1.)
    xs, cs, ts, ds = map(np.array, (xs, cs, ts, ds)); t, a = brow_line(xs); m = np.minimum(ds / np.percentile(ds, 70), 1) ** 2 * (xs > .014) * (xs < .054); A = np.stack([np.ones_like(t), np.exp(-((t - .62) / .30) ** 2), t - .35], 1); R = np.diag([.05, .35, .35]); v = np.linalg.solve(A.T @ (A * m[:, None]) + R, A.T @ (m * (cs - a) * 1000))
    on = xs[(ds > .34 * np.percentile(ds, 75))]; return dict(lift=float(np.clip(v[0], -3.5, 3.5)), arch=float(np.clip(v[1], -3, 3)), tilt=float(np.clip(v[2], -4, 4)), thick=float(np.clip(.70 * (ts * m).sum() / m.sum() / (.0030 * (1.04 - .74 * .45 ** 1.8)), .6, 1.5)), dark=float(np.clip(.55 + .42 * np.percentile(ds, 75), .6, .95)), long=float(np.clip((on.max() + .001 - .0125) / .0395 + .06, .92, 1.10)))


# how far a finished face in the game was from its own portrait under even light, red green blue: the last correction, measured (Ploy is as the owner approved her)
TRIM = dict(fah=(1.07, .966, 1.06), pim=(1.08, .962, 1.05), mai=(1.05, .977, 1.03), nok=(1.02, .980, 1.15), ton=(1.025, .980, 1.12), bank=(1.10, .955, 1.04), lek=(1.0, .987, 1.15), theo=(1.06, .965, 1.03))


def lighter(p):
    """for somebody grown out of others: how much lighter or darker they are than the one whose skin they start from. Lighter keeps its warmth: following the table all the way turned pale people pink"""
    import cast; ft = p["feat"]; t0 = cast.CAST[ft.get("skin") or ft["detail"]]["who"]["skin"]; T = lambda q: lin(np.stack([np.interp(q, AT, TONES[:, k]) for k in range(3)])); r = T(p["skin"]) / T(t0); k = float(r @ np.array([.25, .6, .15])); return (k * (r / k) ** .3) ** .55


def true_tone(who, which):
    """the skin colour this person has in their own portrait, face and body alike. Street lamps flatter pale skin and wash out dark skin, so the darkest is held down to look in the ride as it does in the picture"""
    q = np.load(os.path.join(WORK, f"photo-{who}-head.npz")); r, w = q["rgb"].astype("f"), q["w"].astype("f"); y3 = np.array([.25, .6, .15], "f"); s = r[w > .7]; l = s @ y3; mid = np.median(s[(l > np.percentile(l, 30)) & (l < np.percentile(l, 75))], 0)
    base = np.load(os.path.join(WORK, f"photo-{who}-{which}.npz"))["base"]; return (base * np.array(TRIM.get(who, (1, 1, 1)), "f") * (mid @ y3) / (q["base"] @ y3) * (1 - .24 * float(ss(.21, .10, mid @ y3)))).astype("f")


def own_skin(c, P, N, base, p, which):
    """skin as this engine makes it: pores that lie where pores lie, soft shifts of colour under it, and the quiet shade that gives a face its depth"""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; fem = p["lean"]["style"] > .5; dark = float(ss(.34, .10, base @ np.array([.25, .6, .15], "f")))
    if which != "head": return c
    f = ss(-.035, -.080, y) * ss(1.270, 1.290, z); tz = np.maximum(blob(P, (0, -.15, 1.366), (.022, .05, .024)), .8 * blob(P, (0, -.14, 1.436), (.040, .05, .020))); ck = blob(P, (.034, -.13, 1.366), (.018, .05, .018))
    pore = ss(.56, .80, noise(P, 1350, 31)); bump = noise(P, 760, 32) - .5; vein = noise(P, 95, 33) - .5; amt = (.55 if fem else 1.) * (.45 + .55 * tz + .75 * ck) * f
    blot = noise(P, 170, 34) - .5; l = -.085 * pore * amt + .060 * bump * (.6 if fem else 1.) * f + .055 * vein * f + .060 * blot * f
    fold = np.exp(-((x - .0205 - (1.362 - z) * .46) / .0042) ** 2) * ss(1.334, 1.344, z) * ss(1.368, 1.356, z); under = blob(P, (0, -.14, 1.3205), (.014, .05, .0042)); phil = np.exp(-(x / .0022) ** 2) * ss(1.3425, 1.3445, z) * ss(1.3530, 1.3505, z) * (y < -.10)
    side = ss(.014, .0095, np.abs(x - .0135)) * 0 + np.exp(-((x - .0135) / .0042) ** 2) * ss(1.366, 1.376, z) * ss(1.408, 1.392, z) * (y < -.09); hollow = blob(P, (.050, -.085, 1.345), (.015, .045, .017)); temple = blob(P, (.060, -.07, 1.420), (.014, .05, .020))
    l -= f * ((.05 if fem else .11) * fold + .10 * under + .05 * phil + (.075 if fem else .06) * side + (.075 if fem else .10) * hollow + .05 * temple); l += f * (.05 * np.exp(-(x / .0038) ** 2) * ss(1.362, 1.372, z) * ss(1.410, 1.398, z) + .035 * blob(P, (.036, -.12, 1.383), (.014, .05, .007)))
    warm = f * ((.75 if fem else .30) * blob(P, (.044, -.11, 1.366), (.017, .05, .013)) + .30 * tz * ss(1.38, 1.36, z)) * (1 - .55 * dark); cool = 0
    flush = (noise(P, 70, 35) - .5) * f * (1 - .5 * dark); c = c * (1 + flush[..., None] * np.array([.05, -.10, -.08], "f"))  # blood sits nearer the surface in some places than in others
    o = own_look(p)
    if o is not None and "zones" in o:  # nose, cheeks, lids, brow: nobody's skin is one colour, and these are the differences measured on this very person
        s_, q_ = 1e-6, 0
        for a, b, g, h in o["zones"]: k = np.exp(-((x - a) ** 2 + (z - b) ** 2) / (2 * .0085 ** 2)); s_ = s_ + k; q_ = q_ + k[..., None] * np.array([0, g, h], "f")
        q_ = q_ / np.maximum(s_, .05)[..., None] * f[..., None]; q_ = q_ - (q_ @ np.array([.25, .6, .15], "f"))[..., None]; q_ = q_ * (1 - (.72 * dark if (p.get('feat') or {}).get('grown') else 0)); c = c * np.exp(q_); warm = warm * .25  # deep skin holds one colour across the face: a portrait's light must not leave orange cheeks round a grey nose
    return np.clip(c * np.exp(l)[..., None] * (1 + warm[..., None] * np.array([.05, -.12, -.09], "f")) * (1 - np.asarray(cool, "f")[..., None] * np.array([.17, .11, .07], "f")), 0, 1)


def grain(rgb, w, base, P, p):
    """what a portrait knows about a skin, without the light it was taken in: pores, creases, freckles, every brow hair and whisker, laid over
    this person's own even skin. Anything wider than a fingertip was shade, and shade belongs to the street and to the shape of the face"""
    rgb, w = np.nan_to_num(rgb), np.nan_to_num(w); y3 = np.array([.25, .6, .15], "f"); lum = np.log(np.maximum(rgb @ y3, 2e-3))
    mean = lambda v, m, s: blur(v * m, s) / np.maximum(blur(m, s), 1e-3)
    clear = w * ss(-.55, -.25, lum - mean(lum, w, 40)); wide = mean(lum, clear + 1e-4 * w, 30); mid = mean(lum, clear + 1e-4 * w, 5); all_ = float((wide * w).sum() / max(w.sum(), 1))
    fine, some, broad = lum - mid, mid - wide, wide - all_; dark = float(np.clip((.42 - float(base @ y3)) / .30, 0, 1))
    skin_ = np.clip(fine, -.60, .30 - .12 * dark) * (1.10 - .25 * dark) + np.clip(some, -.26, .16) * (.80 - .35 * dark) + np.clip(broad, -.34, .18) * (.46 - .28 * dark)
    skin_ = skin_ * (1 - .72 * ss(1.424, 1.434, P[..., 2]) * (P[..., 1] < -.05))  # loose hairs lay across the forehead in the picture: they are not lines in the skin
    tm = ss(.046, .054, np.abs(P[..., 0])) * ss(1.404, 1.414, P[..., 2]) * (P[..., 1] < -.03); skin_ = skin_ * (1 - tm) + np.clip(fine, -.12, .12) * .6 * tm
    out = skin_
    tint = rgb / np.maximum(rgb @ y3, 1e-3)[..., None]; tint = np.stack([mean(tint[..., i], w, 6) / np.maximum(mean(tint[..., i], w, 60), .05) for i in range(3)], -1)  # a flush, a mark, a mole: colour that changes over a centimetre
    return base * np.exp(out)[..., None] * np.clip(tint, .90, 1.12)


LIDS = dict(bank="pim", lek="pim", nok="mai")


def brow_line(x):
    """where every measured brow sits on the standard head"""
    t = np.clip((x - .0125) / .0395, 0, 1); return t, 1.4125 + .0052 * np.sin(np.clip(t * 1.25, 0, 1.3) * np.pi * .62) - .0035 * ss(.62, 1, t)


def brow_kind(x, b):
    t, a = brow_line(x); return t, a, a + (b["lift"] + b["arch"] * np.exp(-((t - .62) / .30) ** 2) + b["tilt"] * (t - .35)) / 1000


def brows_moved(rgb, P, b):
    """the real brow from the portrait, hair for hair, but lifted, bent, thickened or thinned until it is this person's own"""
    import cv2, headmap
    x, z = np.abs(P[..., 0]), P[..., 2]; t, a, to = brow_kind(x, b); w = ss(.004, .011, x) * ss(.064, .056, x) * ss(1.4055, 1.4095, z) * ss(1.436, 1.425, z) * (P[..., 1] < -.07); src = P.copy(); dz = z - to; w = w * ss(.0078, .0046, np.abs(dz)); src[..., 2] = np.maximum(z + (a + dz / b["thick"] - z) * w, np.minimum(z, 1.4085))
    uv = (headmap.unwrap(src) * headmap.S - .5).astype("f"); return cv2.remap(np.asarray(rgb, "f"), uv[..., 0], uv[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 1)


def brow_hairs(c, P, b, col, bare=False, man=False):
    """this person's own brow. What the picture had there is cleared away and the skin grown back over it, then every hair is laid in its
    own place: upright at the nose, lying flat towards the temple, thick at the start and running out to a point"""
    x, z = np.abs(P[..., 0]), P[..., 2]; front = P[..., 1] < -.06; t, _a, to = brow_kind(x, b); y3 = np.array([.25, .6, .15], "f")
    tr = b.get("trace"); zone = ss(.0055, .0100, x) * ss(.064, .057, x) * ss(1.4035, 1.4075, z) * ss(1.4345, 1.4285, z) * front; clear = ((zone < .02) & front & (x < .072) & (z > 1.398) & (z < 1.452)).astype("f"); lum = c @ y3; clear *= lum > .84 * np.percentile(lum[(clear > 0) & (z < 1.408)], 60); clear = clear * (blur(clear, 5) > .80)  # skin only: no hair, nor the shade at its edge
    own_ = np.median(c[clear > .5], 0); w_ = blur(clear, 60)[..., None]; a = (blur(c * clear[..., None], 60) + .03 * own_) / (w_ + .03); a = c if bare else a; c = c * (1 - zone[..., None]) + a * zone[..., None]
    wide = .0030 * b["thick"] * (1.04 - .74 * t ** 1.8); d = (z - to) / wide; end = .0125 + .0395 * b["long"]; on = (np.abs(d) < 2.4) & (x > .0085) & (x < end + .003) & front
    if tr is not None: lo_, hi_ = np.interp(x, tr["bx"], tr["blo"]), np.interp(x, tr["bx"], tr["bhi"]); on = (z > lo_ - .0035) & (z < hi_ + .0035) & (x > tr["bx"][0] - .004) & (x < tr["bx"][-1] + .004) & front  # hairs grow wherever their own brow is, not where the usual one would be
    lean = .70 + 3.1 * t ** 1.25; pack = np.sqrt(1.5 / (1 + lean ** 2)); h, g = np.zeros_like(x), np.zeros_like(x); s = (x - (z - to) * lean); h[on] = noise(np.stack([s * 13.5 * pack, z * .30 + x * .55, z * 0], -1)[on], 430, 8); g[on] = noise(np.stack([s * 9.5 * pack, z * .5, x * .5], -1)[on], 430, 15)
    if tr is not None:  # traced: both edges as they are, the start as soft and the tail as fine as theirs
        X, lo_, hi_ = tr["bx"], tr["blo"], tr["bhi"]; in_ = np.interp(x, X, lo_), np.interp(x, X, hi_); to = (in_[0] + in_[1]) / 2; wide = np.maximum((in_[1] - in_[0]) / 2, .0005) * 1.04 + .00075 * ss(X[0] + .001, X[0] + .010, x) * ss(X[-1] + .002, X[-1] - .010, x); d = (z - to) / wide; far = ss(X[0] - .0022, X[0] + .0125, x + (g - .5) * .0045) ** .8 * ss(X[-1] + .0012, X[-1] - .0030, x); deep_ = np.interp(x, X, np.clip(tr["bdark"] / np.percentile(tr["bdark"], 60), 0, 1)) ** .45  # the start lies in the shade of the socket and reads darker than its hair is, so it never sets the measure
        deep_ = np.maximum(deep_, .82) if man else deep_; edge = np.abs(d) + (g - .5) * .30; fur = ss(.34, .60, h); k = (np.maximum(.84 * ss(1.30, .72, edge) * (.45 + .55 * fur), ss(1.22, .80, edge) * (.66 + .34 * fur)) if man else np.maximum(.84 * ss(1.30, .72, edge), ss(1.22, .80, edge) * (.80 + .20 * ss(.30, .66, h)))) * far * deep_ * .95 * float(np.clip(np.percentile(tr["bdark"], 60) / .95, .62, 1)) * (front & (x < .068)); p6 = float(np.percentile(tr["bdark"], 60)); k = np.clip(1 - (1 - np.clip(k, 0, .96)) ** (1 + 1.0 * np.clip((.98 - p6) / .08, 0, 1) * ("eye" in tr) + (1.5 * float(ss(.18, .29, own_ @ y3)) if man else 0)), 0, .96)[..., None]; return c * (1 - k) + (np.asarray(col, "f") * .42 + a * np.array([.050, .034, .030], "f")) * k
    edge = d + (g - .5) * .85; soft = np.exp(-np.abs(d * .92) ** 2.8) * ss(.0100, .0165, x) * ss(end + .001, end - .008, x); body_ = ss(1.18, .60, np.abs(edge)) * ss(.0094, .0150, x + (g - .5) * .004) * ss(end + .001, end - .006, x)
    k = np.clip(np.maximum(soft * .90, body_ * (.80 + .20 * ss(.30, .66, h))) * b["dark"] * (front & (x < .064)), 0, .96)[..., None]; return c * (1 - k) + (np.asarray(col, "f") * .55 + a * np.array([.075, .055, .050], "f")) * k


def lids_on(c, lid, P, base, p, mk, shade, bare=False):
    """the eye, painted by the map of the eye itself (lids.py): the crease, the lid, the wet edge, the line the lashes grow from and the lashes one by one"""
    d, up, t = lid; mm = d * 1000; f = p.get("feat") or {}; e = dict(LID, **(f.get("lid") or {})); fem = p["lean"]["style"] > .5; top = ss(-.0004, .0006, up); x = np.clip(t, 0, 1); lum = c @ np.array([.25, .6, .15], "f")
    zone = ss(10.5, 7.6, np.where(t > 1.02, mm * .62, mm)) * ss(1.95, 1.70, t) * np.maximum(ss(1.4098, 1.4070, P[..., 2]), ss(5.5, 4.2, mm)); ok = ((zone < .02) & (mm < 60) & (lum > .55 * np.median(lum[(zone > .5) | ((mm > 9) & (mm < 16))]))).astype("f"); a = blur(c * ok[..., None], 60) / np.maximum(blur(ok, 60), 1e-3)[..., None]; low = np.clip(blur(lum, 9) / np.maximum(a @ np.array([.25, .6, .15], "f"), 1e-3), .72, 1.08)
    low = low + (1 - low) * ss(.80, 1.02, t)  # past the outer corner there is only skin
    skin = (a * .55 + base * .45) * (low ** .45)[..., None] * np.array([.97, .91, .90], "f"); z = zone[..., None]; thin_ = ss(9.0, 1.5, mm) * ss(1.5, .95, t) * ss(-.6, .05, t)
    c = c * (1 - thin_[..., None] * np.where(top[..., None] > .5, np.array([.035, .085, .075], "f"), np.array([.03, .055, .035], "f"))) if bare else c * (1 - z) + skin * z  # the skin of a lid is thin: a breath pinker and darker, fading into the cheek and the brow with no edge anywhere
    arc = np.sin(np.pi * np.clip(x * .92 + .05, 0, 1)) ** .55; h = e["high"] * (.42 + .58 * arc); cr = np.exp(-((mm - h) / np.where(mm < h, .34, .95)) ** 2) * top * ss(-.04, .10, t) * ss(1.12, .92, t) * e["crease"]  # the crease: sharp below, soft above
    hood = ss(0, h, mm) * ss(h + .4, h - .4, mm) * top * (1 - e["crease"] * .4); c = c * (1 - .74 * cr)[..., None] * (1 + .07 * np.exp(-((mm - h * .5) / 1.3) ** 2) * top * ss(.1, .4, t) * ss(.95, .7, t))[..., None]
    if shade is not None: s = (top * ss(h + 2.6, h - .6, mm) * ss(-.02, .25, t) * (.45 + .55 * x) * .50 * mk)[..., None] * (mm > -.5)[..., None]; c = c * (1 - s) + (np.asarray(shade, "f") * .55 + base * .25) * s
    bag = np.exp(-((mm - 5.2) / 1.7) ** 2) * (1 - top) * ss(.0, .25, t) * ss(1.0, .7, t); own_ = own_look(p) if bare else None
    if own_ is None: c = c * (1 - (.10 + .10 * p["face"]["eye_bags"]) * bag)[..., None]
    else:  # their own tired eyes or none, as measured millimetre by millimetre; the slider makes more or less of them on anybody
        dk = np.clip(1 - np.asarray(own_["under"]) @ np.array([.25, .6, .15]), 0, .5); g = np.interp(mm, np.arange(1.6, 15, 1.2) + .6, dk) * (1 - top) * ss(.0, .22, t) * ss(1.12, .72, t) * ss(15.5, 10., mm) * ss(-.2, 1.2, mm); c = c * (1 - (g * ((.24 if fem else .36) + .22 * p["face"]["eye_bags"]) * (p.get("under", 1.)))[..., None] * np.array([.85, 1.06, .98], "f"))
    wet = (ss(-1.5, -.9, mm) * ss(.12, -.12, mm))[..., None]; c = c * (1 - wet) + base * np.array([.86, .56, .52], "f") * wet; deep = ss(-1.1, -1.9, mm)[..., None]; c = c * (1 - deep) + (base * np.array([.42, .24, .22], "f") + np.array([.170, .115, .105], "f")) * deep  # turned to the side you see round the ball: that is wet and pink in everybody, never a dark gap
    ink = np.array([.012, .009, .008], "f"); wide = (e["line"] + (.55 * mk if fem else 0)) * (.45 + .75 * x) ; wide = wide + .16; line = ss(wide + .28, wide - .12, mm) * ss(-1.0, -.55, mm) * top * ss(-.02, .10, t) * ss(1.10, 1.0, t); tail_ = (t - 1) * 24; line = np.maximum(line, ss(-.6, .2, tail_) * ss(2.2, .9, tail_) * ss(.75, .2, np.abs(up * 1000 - .15 - tail_ * .28)) * .62 * ss(5., 3.5, mm) * ss(-1., -.3, mm)); under = ss(.34, .05, mm) * ss(-.7, -.3, mm) * (1 - top) * ss(.22, .5, t) * ss(1.06, .96, t) * (.30 + .30 * mk if fem else .22)
    if fem and mk > .62: w = (t - 1) * 24; line = np.maximum(line, ss(-.6, .2, w) * ss(3.2, 2.0, w) * ss(1.0, .35, np.abs(up * 1000 - .6 - w * .55) * (1 + .5 * np.maximum(w, 0))) * .92 * ss(7., 5., mm) * ss(-1., -.3, mm))
    n = 27; q = t * n + np.maximum(mm, 0) * (t - .42) * 1.5; k = np.floor(q); r = (np.sin(k * 127.1) * 43758.5453) % 1; long_ = e["lash"] * (.55 + .75 * x) * (.70 + .5 * r) * top + e["lash"] * .42 * (.6 + .6 * r) * (1 - top); g = np.clip(mm / np.maximum(long_, .05), 0, 1); hair_ = ss(.44, .14, np.abs(q - k - .5) * (1 + .7 * g)) * (1 - g ** 2) * (mm > -.2) * (mm < long_) * ss(.02, .16, t) * ss(1.08, 1.0, t) * (top * .85 + (1 - top) * .38)
    s = np.clip(np.maximum(np.maximum(line * (.97 if fem else .80), under), hair_), 0, .97)[..., None]; return c * (1 - s) + ink * s


LID = dict(high=4.4, crease=.75, line=.42, lash=2.0)  # millimetres: how high the lid folds, how deep, how thick the lashes stand at the root, how long they are


def own_look(p):
    """what own.py measured on the person this face was grown from: lip colour, under the eyes, marks"""
    n = (p.get("feat") or {}).get("grown") or (p.get("feat") or {}).get("detail") or p.get("name"); f = f"{WORK}/own-{n}.npz"
    if not os.path.exists(f): return None
    d = np.load(f); return {k: d[k] for k in ("lip", "under", "marks", "zones") if k in d.files} if "lip" in d.files else None


def own_lip(o, base, woman):
    """their own two lips against their own cheek. The lower one carries the colour, the light of the picture is taken out of the upper one"""
    lo = np.array(o["lip"][0], "f8"); k = lo / lo.sum() * 3; y = float(lo @ [.25, .6, .15]); r = np.clip(lo * (np.clip(y, .44 if woman else .50, .92) / y), .30, 1.02); return (r * np.asarray(base) * ((.90, .76, .82) if woman else (.94, .86, .88))).astype("f")  # the ride is lit brighter than a studio, and lips are the first thing it bleaches


def lip_tone(red, base, woman):
    """bare lips against this person's own skin: read off a portrait, but never past what lips do. A man's never look painted, a woman's never fade away"""
    lo, hi = ((.62, .34, .37), (.84, .50, .54)) if woman else ((.68, .44, .43), (.82, .57, .56))  # measured off the portraits (tones.py)
    d = float(ss(.40, .16, base[0])); hi = tuple(np.array(hi) * (1 + d * np.array([.14, .34, .50])))  # the lower lip of deep skin is the paler, pinker one
    return np.clip(red / np.maximum(base, 1e-4), lo, hi).astype("f") * base


def mouth(c, ring, P, base, photo, p, mk, stick, bare=False):
    """the lips are painted on the lips themselves, ring by ring, so the colour can never slip off the shape"""
    x, z = np.abs(P[..., 0]), P[..., 2]
    zone = blur((ring > .25).astype("f"), 14)
    old = np.clip(zone * 2.2, 0, 1)[..., None]  # clear away whatever was there, and grow the skin back in from around it
    w = (zone < .04).astype("f") * (np.abs(P).sum(-1) > 0)
    a = blur(c * w[..., None], 90) / np.maximum(blur(w, 90), 1e-4)[..., None]
    c = c if bare else c * (1 - old) + a * old
    red = base * np.array([.92, .50, .48], "f")
    if photo is not None:
        q = photo[(ring > 2.4) & (ring < 5.5)].astype("f")
        l = q.mean(-1)
        red = np.median(q[(l > np.percentile(l, 35)) & (l < np.percentile(l, 85))], 0) * np.array([1.0, .88, .88], "f")
    own_ = own_look(p); red = lip_tone(red, base, p["lean"]["style"] > .5) if own_ is None else own_lip(own_, base, p["lean"]["style"] > .5)
    k = min(.7, mk * .5) if photo is None else 0
    if (p.get("feat") or {}).get("stick"): k = min(.50, .10 + mk * .36)
    red = red * (1 - k) + stick * k
    if p["lean"]["style"] > .5: red = red * np.array([1., .90, .92], "f")  # a little more blood in a woman's lips
    red = red * min(1, .98 * float(base[0]) / max(float(red[0]), 1e-4)); red = np.maximum(red, red[0] * np.array([0, .21, .22], "f"))  # lipstick lies on skin: never brighter than the face round it, never a neon red
    # value ring + a wave that gives the upper lip its bow
    up = z > 1.3338 + .0
    edge = np.where(up, 1.15, 1.0) + .10 * np.exp(-(x / .0035) ** 2) * up  # the true edge of the red, measured through the solved camera: half way at ring 1
    with np.errstate(all="ignore"): step = np.linalg.norm(np.stack([np.gradient(P[..., i], axis=0) for i in range(3)], -1), axis=-1); wide = np.hypot(np.gradient(ring, axis=0), np.gradient(ring, axis=1)) / np.maximum(step, 1e-6)
    soft = np.clip(blur(np.nan_to_num(np.where(step < .002, wide, 0)).astype("f"), 3) * np.where(up, .00050, .00045), .07, .42); lip = ss(edge - soft, edge + soft, ring)[..., None]  # the edge of the red is as wide in millimetres wherever it runs
    side = ss(1.3330, 1.3346, z); side = side + (.5 - side) * ss(.015, .021, x); tone = (1.02 + (.76 - 1.02) * side) * (1 + .16 * np.exp(-((ring - 4.2) / 1.6) ** 2) * ~up)
    if photo is not None:  # the creases and the soft shine of real lips stay, in this person's colour
        fold = .90 + .20 * noise(np.stack([P[..., 0] * 7., P[..., 1] * .5, P[..., 2] * .9], -1), 210, 41); tone = tone * np.where(ring > .4, 1 + (fold - 1) * ss(5.6, 4.4, ring), 1)
    tone = tone * (1 - (.20 + .16 * ~up) * ss(.012, .023, x)) * (1 - .42 * ss(5.0, 7.0, ring)); lip = lip * .96 * (1 - .9 * ss(.0215, .0245, x) * ss(2.2, 5.5, ring))[..., None]
    c = c * (1 - lip) + red * tone[..., None] * lip
    c = c * (1 - .13 * (np.exp(-((ring - edge + 1.6 * soft) / np.maximum(1.8 * soft, .12)) ** 2) * ~up * ss(.017, .010, x))[..., None])  # the lower lip throws a thin line of shadow on the skin it rests over
    c = c * (1 - .20 * (np.exp(-((ring - .7) / .65) ** 2) * ~up * ss(.0105, .0165, x) * ss(.0290, .0245, x) * (ring > .05))[..., None])  # beside the lower lip the skin turns in towards the corner: it never catches the light in a pale line
    seam = ss(6.4, 7.7, ring) * (.62 + .30 * ss(.0, .016, x)) * (1 - .75 * ss(.0180, .0225, x))  # and it fades out into the corner: no line runs on into the cheek
    return c * (1 - seam[..., None] * np.array([.86, .94, .94], "f"))


def eye(p, size=256):
    """one eyeball seen from the front, linear light, bottom row first. The iris is 39% of the width of the ball: 46% of the opening, as on the portraits."""
    q = (np.mgrid[0:size, 0:size].astype("f") + .5) / size * 2 - 1
    y, x = q
    d, a = np.hypot(x, y), np.arctan2(y, x)
    r = np.random.default_rng(p["seed"])
    ray = np.interp(a, np.linspace(-np.pi, np.pi, 180), np.convolve(np.tile(r.uniform(0, 1, 179), 3), [.25, .5, .25], "same")[179:359])
    white = np.array([.70, .66, .62], "f") * (1 - .30 * ss(.55, 1.0, d))[..., None]
    white = white * (1 - ss(.72, 1, np.abs(x))[..., None] * np.array([.05, .28, .26], "f"))
    iris = np.asarray(IRIS[p["eyes"]], "f")
    R, pup = .392, .160
    k = np.clip((d - pup) / (R - pup), 0, 1)
    ic = iris * (.65 + .75 * ray * (1 - k) + .55 * ss(0, .8, -y / R + .4) * (1 - k * .4))[..., None]
    ic = ic * (1 - .72 * ss(.72, 1, k))[..., None]
    c = np.where((d < R)[..., None], ic, white)
    edge = np.exp(-((d - R) / .035) ** 2) * .5
    c = c * (1 - edge[..., None])
    c = c * (1 - .985 * ss(pup + .02, pup - .02, d))[..., None]
    c = c * (1 - .55 * ss(.12, .62, y))[..., None]  # the lid throws a shadow
    return np.clip(c, 0, 1)
