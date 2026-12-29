"""How somebody who talks with you looks from an arm's length away. The street coat (skin.py) is made to be read across a road; this goes over it for the few people you stand
in front of, and every number is read off their own portrait through the solved camera (place.py). Nothing of the picture itself is ever laid on the face: its light would come with it.
Lengths are millimetres on the standard head: x out from the middle, z up."""
import numpy as np

# brow: x, its lower and its upper edge. lips: colour against the skin of the face. tone: what the film takes out of this skin, put back before it goes in
WHO = dict(nok=dict(
    tone=(1.0, .895, .84),
    brow=((12, 1406.6, 1411.8), (17, 1407.9, 1415.0), (22.5, 1409.9, 1416.9), (29, 1411.5, 1418.0), (34.5, 1412.2, 1418.3), (39, 1412.9, 1417.4), (43, 1412.4, 1415.4), (46, 1410.6, 1412.6), (48.5, 1408.8, 1409.7)),
    brow_colour=(.046, .029, .021), brow_deep=1.2,
    lip_up=(.52, .315, .325), lip_low=(.66, .41, .45), freckles=120, lines=1.35, blush=.6))


# the smile, off their own smiling portrait against their resting one: millimetres at a full smile. corner, cheek and the rim of the lower lid: out and up. The lips stay closed: a gentle one
SMILE = dict(nok=dict(corner=(5.0, 3.4), cheek=(2.0, 2.6), lid=1.3, lift=.8))


HAIRLINE = {1: ((20.5, 1468), (32, 1463), (42, 1457), (52.5, 1447), (60, 1434), (64, 1418), (68, 1404)), -1: ((20.5, 1468), (7, 1467.5), (-9, 1464), (-24, 1459), (-36, 1452), (-48, 1440), (-56.5, 1428), (-65, 1416), (-68, 1404))}  # where the hair by the face lies on her portrait, from the parting (over her left eye) to over the ear, each side its own: millimetres on the standard head


def smile(n, co, S, k, d):
    """d: the common smile, (points, 3) metres. Theirs instead: the same on both sides to the hair's breadth, from the corners, with the cheeks pushed up and full and the lower lids rising with them"""
    q = SMILE.get(n)
    if not q: return d
    X, y, z = S[:, 0] * 1000, S[:, 1], S[:, 2] * 1000; x = np.abs(X); s = np.sign(X); f = np.clip((-.050 - y) / .03, 0, 1); f = f * f * (3 - 2 * f); g = lambda cx, cz, rx, rz: np.exp(-((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2) * f; o = np.zeros_like(d); mm = .001 * k
    c, ch, ld = g(24, 1334, 11, 12), g(41, 1366, 17, 15), g(31, 1388, 13, 5); side = np.clip(x / 12, 0, 1); side = side * side * (3 - 2 * side)
    o[:, 0] = s * side * (q["corner"][0] * c + q["cheek"][0] * ch) * mm; o[:, 2] = (q["corner"][1] * c * side + q["cheek"][1] * ch + q["lid"] * ld + q["lift"] * g(0, 1337, 14, 5) * .5) * mm
    o[:, 1] = (2.0 * c * side - 1.5 * ch - .3 * ld) * mm  # the corners go back round the teeth, the cheeks come forward
    return o


# how somebody you talk with moves, over and above the shapes everybody has: a jaw that turns on its hinge, lips that only lean towards a sound, and a smile in two halves, cheeks and lids first.
# Lengths are what a whole one is, off their own pictures (smile, puzzled) where there is one. The mouth never needs a whole one to speak
MOVES = dict(nok=("hinge", "spread", "round", "part", "glow", "warm", "browAsk"))
KEEP = {"spread", "round", "glow", "warm"}  # the lips stay together in these
ASK = {"eyebrows-left-up": .55, "eyebrows-left-extern-up": .30, "eyebrows-right-inner-up": .10, "eyebrows-right-down": .22}  # one brow up, the other a little down: her puzzled picture


def move(n, what, co, S, k, old):
    """one of those shapes, (points, 3) metres. old: the common open mouth, for how much of the turn of the jaw each point takes"""
    X, y, z = S[:, 0] * 1000, S[:, 1], S[:, 2] * 1000; x = np.abs(X); s = np.sign(X); f = np.clip((-.050 - y) / .03, 0, 1); f = f * f * (3 - 2 * f); g = lambda cx, cz, rx, rz: np.exp(-((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2) * f; o = np.zeros_like(old); mm = .001 * k; side = np.clip(x / 12, 0, 1); side = side * side * (3 - 2 * side)
    if what == "hinge":  # about the joint just before the ear. A mouth that opens to speak also slides a little forward there, so the chin goes back half as far as it goes down
        i = np.flatnonzero((x > 60) & (y > -.050) & (y < -.030) & (z > 1372) & (z < 1384)); h = co[i, 1:].mean(0) if len(i) else co[:, 1:].mean(0); r = co[:, 1:] - h; u = np.stack([-r[:, 1] * 0 - 0 * r[:, 0], r[:, 0]], 1); u = np.stack([-r[:, 1], r[:, 0]], 1)  # d(y, z) for a small turn: back as far as it lies below, down as far as it lies in front
        w = np.clip((old[:, 1:] * u).sum(1) / np.maximum((u ** 2).sum(1), 1e-9), 0, None); chin = np.argmin(np.abs(S - [0, -.120, 1.300]).sum(1)); w = np.minimum(w / w[chin], 1.12); down, back = -u[chin, 1], u[chin, 0]; a = .0094 * k / max(1e-6, down); slide = (back - .66 * down) * a; o[:, 1:] = (u * a - [slide, 0]) * w[:, None]; o[:, 0] = old[:, 0] * .35; return o
    if what == "spread": c = g(24, 1334, 11, 9); o[:, 0] = s * side * 2.4 * c * mm; o[:, 1] = 1.0 * c * side * mm; o[:, 2] = .5 * c * side * mm
    if what == "round": c = np.exp(-(x / 34) ** 4 - ((z - 1333) / 12) ** 2) * f; o[:, 0] = -X * .115 * c * mm; o[:, 1] = -(1.8 * g(0, 1333, 17, 9) + .8 * g(18, 1333, 9, 9)) * mm
    if what == "part":
        import face_rig as R; up = z > 1333.6
        for q in R.UPPER + R.LOWER:
            for ring in range(len(R.RINGS)): up[R.RINGS[ring][q]] = q in R.UPPER  # which lip a point belongs to, not how high it lies: the edges are not level
        c = np.clip(1 - (x / 25) ** 2, 0, 1) * f; o[:, 2] = np.where(up, 2.3 * np.exp(-((z - 1334) / 8) ** 2), -2.3 * np.exp(-((z - 1333) / 9) ** 2)) * c * mm
    if what == "glow": ch, ld = g(41, 1366, 17, 15), g(30, 1391, 14, 5); o[:, 0] = s * side * 1.7 * ch * mm; o[:, 1] = (-1.6 * ch - .3 * ld) * mm; o[:, 2] = (2.3 * ch + 1.3 * ld) * mm
    if what == "warm": q = SMILE[n]; c, fo = g(25, 1334, 12, 11), g(31, 1348, 9, 10); o[:, 0] = s * side * (q["corner"][0] * c + 1.2 * fo) * mm; o[:, 1] = (1.8 * c * side - .5 * fo) * mm; o[:, 2] = (q["corner"][1] * c * side + 1.2 * fo + .5 * g(0, 1337, 14, 5)) * mm
    return o


# ---------------------------------------------------------------- the two friends of the story, whose faces you watch for minutes
# Theirs are worked out on their own heads (story.py), from where their own mouth, cheeks and lids lie, and the skin slides over the face instead of being pulled through it: a corner that goes out also goes back
# round the teeth. Lengths are millimetres on a head of the common size, at a whole smile. lean: how much more one side does than the other, for nobody smiles quite evenly
FEEL = dict(jonas=dict(much=.82, out=5.5, up=4.6, cheek=(1.8, 3.6, 2.6), lid=1.75, lean=.03, bare=3.7), kaew=dict(out=5.0, up=4.2, cheek=(1.6, 3.4, 2.6), lid=1.5, lean=-.03, bare=3.5))
MOVES.update({n: ("hinge", "spread", "round", "part", "glow", "warm", "browAsk") for n in FEEL})
FINE = {"jonas", "kaew"}  # whose face is drawn with four times the points (face_rig.finer)
MUSCLE = {"jonas", "kaew"}  # whose face moves by muscle.py. Everybody can: add the name and build again
ALIVE = {"hinge", "spread", "round", "part", "glow", "warm", "jaw", "smile"}  # what is built here for them. "jaw" is not an open jaw on them but the rest of a laugh: the upper lip drawn up off the teeth, laid over the smile (face.ts)
OPEN = {"part", "jaw"}  # and these are meant to part the lips


def ground(p, use, at, r=8.5):
    """how far forward the face lies at these places (x, z), its lips, folds and pores left out: what the skin slides over"""
    q = p[use]; out = np.empty(len(at))
    for i in range(0, len(at), 400):
        d = ((at[i:i + 400, None, 0] - q[None, :, 0]) ** 2 + (at[i:i + 400, None, 1] - q[None, :, 2]) ** 2) / (r * r); w = np.exp(-d) + 1e-9; X = q[None, :, 0] - at[i:i + 400, None, 0]; Z = q[None, :, 2] - at[i:i + 400, None, 1]  # a small plane through what is near, or a round face is flattened
        s = w.sum(1); mx, mz, my = (w * X).sum(1) / s, (w * Z).sum(1) / s, (w * q[None, :, 1]).sum(1) / s; X = X - mx[:, None]; Z = Z - mz[:, None]; Y = q[None, :, 1] - my[:, None]; a, b, c = (w * X * X).sum(1) + s * .5, (w * X * Z).sum(1), (w * Z * Z).sum(1) + s * .5; e, f = (w * X * Y).sum(1), (w * Z * Y).sum(1); t = a * c - b * b
        out[i:i + 400] = my - mx * (c * e - b * f) / t - mz * (a * f - b * e) / t
    return out


def feel(n, what, co, S, k, old):
    """one shape of theirs, (points, 3) metres. old: the common open mouth, for how much of the turn of the jaw each point takes"""
    import face_rig as R
    if what == "hinge":  # the jaw as it is, but the mouth opens like an eye and not like a letter box: less and less towards its corners
        o = move(n, what, co, S, k, old); m_ = co[R.RINGS[8][18]]; w_ = np.abs(co[[R.RINGS[8][i] for i in range(38)], 0] - m_[0]).max(); t = np.clip(np.abs(co[:, 0] - m_[0]) / w_, 0, 1); b = np.exp(-((co[:, 2] - m_[2]) / (.007 * k)) ** 2) * (np.abs(co[:, 0] - m_[0]) < w_ * 1.02) * (S[:, 1] < -.05); return o * (1 - .45 * b * t ** 4)[:, None]
    if what == "smile": return feel(n, "glow", co, S, k, old) + feel(n, "warm", co, S, k, old)  # both halves at once, for whoever only knows the common shapes
    q = FEEL[n]; m = 1000 / k; p = co * m; st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); Y0 = S[:, 1]; f = st(-.050, -.085, Y0) * st(1.272, 1.296, S[:, 2])
    ring = np.array(R.RINGS[8]); L, Rr = p[ring[p[ring, 0].argmax()]], p[ring[p[ring, 0].argmin()]]; mid = (p[ring[37]] + p[ring[18]]) / 2; x = p[:, 0] - mid[0]; s = np.sign(x); a = np.abs(x); z = p[:, 2]; cx = np.where(x > 0, L[0] - mid[0], mid[0] - Rr[0]); cz = np.where(x > 0, L[2], Rr[2]); seam = mid[2] + (cz - mid[2]) * np.clip(a / cx, 0, 1.3) ** 2; h = z - seam
    ap = lambda X, Z, r: p[(np.abs(np.abs(S[:, 0]) * 1000 - X) < r) & (np.abs(S[:, 2] * 1000 - Z) < r) & (Y0 < -.06)].copy(); c_ = ap(41, 1366, 4); chx, chz = np.abs(c_[:, 0] - mid[0]).mean(), c_[:, 2].mean(); side = 1 + q["lean"] * np.where(x > 0, 1, -1) * st(0, 14, a)
    t = a / cx; run = np.where(t < 1, np.minimum(t, 1) ** 1.25, st(1 + 33 / cx, 1, t)); rise = np.where(t < 1, np.minimum(t, 1) ** 2, st(1 + 34 / cx, 1, t)); low = np.exp(-(np.minimum(h, 0) / 11) ** 2); high = np.exp(-(np.maximum(h, 0) / 15) ** 2); near = low * high * f; g = lambda X, Z, rx, rz: np.exp(-((a - X) / rx) ** 2 - ((z - Z) / rz) ** 2) * f
    ux = np.zeros(len(p)); uz = np.zeros(len(p)); by = np.zeros(len(p)); cheek = lambda u: g(chx, chz + 1, 17, 14) * u
    if what == "warm":  # the mouth goes after the cheeks: drawn out along its whole length, most at its ends, and up in one long curve. No point at the corner
        ux = q["out"] * run * near * side; uz = (q["up"] * rise + .5 * (1 - np.clip(t, 0, 1)) ** 2) * near * side; ux += cheek(.25) * q["cheek"][0] * side; uz += cheek(.30) * q["cheek"][1] * side; by = cheek(.35) * q["cheek"][2] * side + .8 * g(cx[0] + 9, mid[2] + 5, 8, 10)  # skin gathers beside it
        uz -= .7 * np.exp(-((h - 6) / 4) ** 2) * st(1.1, .6, t) * f  # a lip drawn wide is a thinner one
    if what == "glow":  # the cheeks come up and forward, and push the lower lids before them
        ux = cheek(1.) * q["cheek"][0] * side; uz = cheek(1.) * q["cheek"][1] * side; by = cheek(1.) * q["cheek"][2] * side; ux += 1.0 * run * near; uz += .8 * rise * near
    if what == "spread": ux = 3.0 * run * near; uz = .5 * rise * near
    if what == "round": ux = -.21 * cx * np.minimum(t, 1) * np.where(t < 1, 1, st(1 + 16 / cx, 1, t)) * near; by = 3.0 * st(1.25, .2, t) * np.exp(-(h / 9) ** 2) * f
    if what in OPEN:
        up = h > 0
        for q_ in R.UPPER + R.LOWER:
            for r in range(len(R.RINGS)): up[R.RINGS[r][q_]] = q_ in R.UPPER  # which lip a point belongs to, not how high it lies
        over = np.clip(1 - t ** 2, 0, 1) ** 1.25
        if what == "part": uz = np.where(up, 1.9 * np.exp(-(np.maximum(h, 0) / 8) ** 2), -2.4 * np.exp(-(np.minimum(h, 0) / 9) ** 2)) * over * f
        else: uz = np.where(up, q["bare"] * np.exp(-(np.maximum(h, 0) / 11) ** 2), -.5 * np.exp(-(np.minimum(h, 0) / 9) ** 2)) * over * f; uz += cheek(.25) * q["cheek"][1]; by = cheek(.25) * q["cheek"][2]; ux = 1.2 * run * near
    ux *= s; use = (Y0 < -.045) & (S[:, 2] > 1.285) & (S[:, 2] < 1.425) & ~((np.abs(S[:, 0]) < .020) & (S[:, 2] > 1.345)) & (np.arange(len(S)) < 13380) & ~np.isin(np.arange(len(S)), list(R.inner())); near_ = np.flatnonzero((np.abs(ux) + np.abs(uz) + np.abs(by)) > 1e-3)
    o = np.zeros_like(old); P0 = p[near_][:, [0, 2]]; P1 = P0 + np.stack([ux, uz], 1)[near_]; o[near_, 0] = ux[near_]; o[near_, 2] = uz[near_]; o[near_, 1] = ground(p, use, P1) - ground(p, use, P0) - by[near_]; nose = st(25, 18, np.abs(S[:, 0]) * 1000) * st(1.3445, 1.3515, S[:, 2]); o *= (1 - .85 * nose)[:, None]  # a nose is gristle: it stays
    if what in ("glow", "warm"):  # the lower lid rides up over the eyeball, never through it; and nothing of the cheek reaches the eye itself
        for i, sd in enumerate("lr"):
            up_, lo_, _ = R.lid(sd); e = p[lo_]; e = e[np.argsort(e[:, 0])]; c = eye_mid(p, R, sd); line = np.interp(p[:, 0], e[:, 0], e[:, 2]); own = (p[:, 0] > 0) == (sd == "l"); d = line - z; u = np.clip((p[:, 0] - e[0, 0]) / max(1e-6, e[-1, 0] - e[0, 0]), 0, 1); w = np.sin(np.pi * u) ** .7 * np.where(d >= -.6, np.exp(-(np.maximum(d, 0) / 7) ** 2), np.exp(-((d + .6) / .5) ** 2)) * own * f; ball = st(10, 3, d) * own * (np.abs(p[:, 0] - c[0]) < 19)
            o *= (1 - .85 * ball * (d < 12))[:, None]; amt = q["lid"] * (1. if what == "glow" else .25) * w; r = p[:, 1:] - c[1:]; o[:, 2] += amt; rr = np.hypot(r[:, 0], r[:, 1]); zz = r[:, 1] + amt; keep = np.sqrt(np.maximum(rr ** 2 - zz ** 2, 0)); o[:, 1] += np.where((amt > .01) & (r[:, 0] < 0) & (rr < 24), -keep - r[:, 0], 0)
    return calm(o, near=f > 0, S=S) * .001 * k


def eye_mid(p, R, sd):
    """the middle of the eyeball behind these lids, near enough: the lids lie on it"""
    up, lo, _ = R.lid(sd); q = p[np.r_[up, lo]]; c = (q.max(0) + q.min(0)) / 2; return np.array([c[0], q[:, 1].min() + 13.5, c[2]])


def calm(o, near, S, times=3):
    """nobody's skin jumps where its neighbour stays: what is done is evened out along the surface, lip by lip"""
    import face_rig as R
    T = R.std()["T"]; T = T[(T < len(o)).all(1)]; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.unique(np.r_[e, e[:, ::-1]], axis=0); n = len(o); deg = np.maximum(np.bincount(e[:, 0], minlength=n), 1); hold = np.zeros(n, bool); hold[[v for r in (5, 6, 7, 8) for v in R.RINGS[r]]] = True  # the edges of the lips are set by the lips
    for sd in "lr": up, lo, _ = R.lid(sd); hold[up] = hold[lo] = True
    for _ in range(times): a = np.stack([np.bincount(e[:, 0], o[e[:, 1], j], n) for j in range(3)], 1) / deg[:, None]; o = np.where(hold[:, None], o, .5 * o + .5 * a)
    return o



# real teeth, millimetres: widths and heights from the middle back (two front ones, eye tooth, two small ones, first big one), then the widths of the lower ones.
# Thai widths: Dechkunakorn's 100 models as quoted in the Khon Kaen Dental Journal (both sexes, x.985 for a woman: the gap between the sexes in the Saudi casts is 3 to 5%). His widths and everybody's heights: 160 adults, King Saud University (PMC8046947).
# Guesses: the first small tooth, the heights behind the eye tooth, and that a Thai and a north European tooth is as high as a Saudi one
TEETH = dict(thai_woman=((8.45, 6.90, 7.90, 7.20, 6.80, 10.1), (9.6, 7.9, 8.7, 7.8, 6.9, 6.6), (5.4, 6.0, 6.85, 7.0, 7.05)), man=((8.90, 6.80, 8.00, 7.20, 6.90, 10.5), (10.0, 8.3, 9.5, 8.3, 7.3, 7.0), (5.5, 6.1, 7.1, 7.2, 7.2)))
SET = dict(kaew=("thai_woman", -2.1, .0262), jonas=("man", -1.6, .0250))  # whose teeth, how far the front ones come below the line of the closed lips, and how quickly the arch turns back


def adopt(n, woman, mouth=None):
    """gives anybody the whole face the two friends have: the muscles, the finer skin, lips and teeth of their own size. mouth: how wide theirs is at rest, metres. A bigger mouth has slightly bigger teeth, never by more than a twentieth.
    What is measured is their own head; what is guessed is the set (Thai women's widths, men's widths) and which side smiles first"""
    i = sum(ord(c) * (k + 3) for k, c in enumerate(n)); lean = (.04 + .05 * (i % 7) / 6) * (1 if i % 2 else -1); FEEL.setdefault(n, dict(FEEL["kaew" if woman else "jonas"], lean=round(lean, 3))); MOVES.setdefault(n, MOVES["kaew"]); MUSCLE.add(n); FINE.add(n)
    if n not in SET: k = 1. if mouth is None else float(np.clip((mouth * 1000 / (43.9 if woman else 47.9)) ** .5, .95, 1.05)); SET[n] = (("thai_woman", -2.1, .0262) if woman else ("man", -1.6, .0250)) + (k,)


def bite(own, lips, m):
    """what is wrong with somebody's teeth, in words: every new face passes this before it is packed (face_rig.pack). Real people: front teeth 8 to 9.6 mm wide and 9 to 11.5 high, eye teeth 32 to 38 mm apart from tip to tip, two thirds of the mouth"""
    P = (np.array(teeth(m, own, lips)[0])[:11 * 35] - m).reshape(11, 7, 5, 3) * 1000; wide = [max(np.linalg.norm(t[6, r] - t[0, r]) for r in range(5)) for t in P]; high = np.ptp(P[0][3, :, 2]); tips = 2 * abs(P[2][3, 4, 0]); a = (lips - m) * 1000; mouth = np.ptp(a[:, 0]); o = a[np.argsort(a[:, 0])]; bad = []
    if not 7.9 <= wide[0] <= 9.7: bad.append(f"teeth: the front ones are {wide[0]:.1f} mm wide")
    if not 8.8 <= high <= 11.6: bad.append(f"teeth: the front ones are {high:.1f} mm high")
    if not .60 <= wide[1] / wide[0] <= .90: bad.append(f"teeth: the second is {wide[1] / wide[0]:.2f} of the first")
    if not 32 <= tips <= 38.5: bad.append(f"teeth: eye teeth {tips:.0f} mm apart")
    if not .56 <= tips / mouth <= .82: bad.append(f"teeth: the eye teeth take {tips / mouth:.2f} of a mouth {mouth:.0f} mm wide")
    x = np.abs(P[:6, :, :, 0]); y = P[:6, :, :, 1]; gap = (y - np.interp(P[:6, :, :, 0], o[:, 0], o[:, 1]))[x < np.abs(a[:, 0]).max() * .9]
    if gap.min() < 1.4: bad.append(f"teeth: one stands {gap.min():.1f} mm behind the lip")
    if P[0][3, 4, 1] > 7: bad.append(f"teeth: the front ones lie {P[0][3, 4, 1]:.1f} mm behind the lips")
    return bad


def arch(own, lips, m):
    """where the front of the upper teeth lies: how far behind the middle of the lips, millimetres, at x millimetres from the middle. One curve, moved back whole until no tooth is nearer than 2 mm to the lips at rest"""
    b = SET[own][2]; o = lips[np.argsort(lips[:, 0])]; x = np.linspace(-23, 23, 47); y = np.interp(x, (o[:, 0] - m[0]) * 1000, (o[:, 1] - m[1]) * 1000); inside = np.abs(x) < np.abs(o[:, 0] - m[0]).max() * 1000 * .96; back = max(3.0, float((y + 2.0 - b * x * x)[inside].max())); return lambda q: back + b * np.asarray(q) ** 2


def teeth(m, own, lips):
    """twelve upper and ten lower teeth at their true size, each its own, set edge to edge along one arch, with the gum above them and a tongue. m: the middle of the closed lips. Gives points, colours, kinds (3 lit, 10 not), how much of the jaw's way each goes, faces"""
    P, C, K, J, F = [], [], [], [], []; (W, H, L), low = TEETH[SET[own][0]], SET[own][1]; W, H, L = [tuple(v * (SET[own][3] if len(SET[own]) > 3 else 1) for v in q) for q in (W, H, L)]; front = arch(own, lips, m); X = np.linspace(0, 40, 800)
    def lay(widths): y = front(X); s = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(y)))]; return lambda l: np.interp(l, s, X)
    def tooth(s, at, wide, z0, z1, up, deep, jaw, tint, tip):  # z0 the gum, z1 the biting edge
        o = len(P); n, rows = 7, 5; xs = lay(None)
        for c in range(n):
            u = 2 * c / (n - 1) - 1
            for r in range(rows):
                v = r / (rows - 1); half = wide / 2 * (.80 + .20 * min(1, v * 1.7)) * (1 - .05 * (v > .9)); l = at + wide / 2 + u * half * .985; x = float(xs(l)); e = abs(u); z = z0 + (z1 - z0) * v; z += (1.0 * e ** 2.2 * (1 - v) ** 2 * (-1 if up else 1)) + (v > .9) * (.55 * e ** 5 + (.9 * e if tip else 0)) * (1 if up else -1)
                y = float(front(x)) + deep + .9 * e ** 2.4 + .55 * (2 * v - 1.1) ** 2; P.append(m + np.array([s * x, y, z]) * .001); dark = (1 - .42 * e ** 6) * (.80 + .20 * v) * float(np.interp(x, (6, 13, 17, 21, 25), (1, .90, .58, .26, .09))); C.append(tuple(q * dark for q in tint)); K.append(3); J.append(jaw)
        for c in range(n - 1):
            for r in range(rows - 1): a = o + rows * c + r; f = [(a, a + rows, a + rows + 1), (a, a + rows + 1, a + 1)]; f = f if up else [q[::-1] for q in f]; F.extend(f if s > 0 else [q[::-1] for q in f])
    rise = (0., .55, .05, .75, 1.35, 1.9)  # the edges climb towards the back, as the lower lip does in a smile
    for s in (-1, 1):
        at = 0.
        for i, w in enumerate(W): tooth(s, at, w, low + rise[i] + H[i], low + rise[i], True, 0., 0., (.50, .435, .345) if i != 2 else (.47, .40, .305), i == 2); at += w
        at = 0.
        for i, w in enumerate(L): tooth(s, at, w, low - 7.2, low + (1.0, .9, 1.1, .5, .2)[i], False, 2.6, 1., (.40, .345, .27), i == 2); at += w * .985
    o = len(P); g = np.linspace(-25, 25, 21)  # the gum, a hair behind the teeth, so it shows between and above them
    for x in g:
        h = np.interp(abs(x), np.cumsum(W) - np.array(W) / 2, np.array(H) + rise)
        for z, d in ((low + h - 3.4, .9), (low + h + 1.2, .35), (16., 1.2)): P.append(m + np.array([x, float(front(x)) + d, z]) * .001); k_ = float(np.interp(abs(x), (8, 18, 24), (1, .55, .25))); C.append((.165 * k_, .056 * k_, .052 * k_)); K.append(3); J.append(0.)
    for c in range(len(g) - 1):
        for r in (0, 1): a = o + 3 * c + r; F += [(a, a + 3, a + 4)[::-1], (a, a + 4, a + 1)[::-1]]
    o = len(P); a = np.linspace(-1, 1, 7)
    for x in a:
        for v in (0., .35, 1.): P.append(m + np.array([x * 13 * (1 - .25 * v), 11.5 + 16 * v + 3 * x * x, -7.4 + 2.6 * np.sin(np.pi * min(1, v * 1.4)) - 2.2 * x * x]) * .001); C.append(tuple(q * (1 - .55 * v) * (1 - .4 * x * x) for q in (.075, .020, .018))); K.append(10); J.append(.9)
    for c in range(6):
        for v in (0, 1): b = o + 3 * c + v; F += [(b, b + 3, b + 4), (b, b + 4, b + 1)]
    return P, C, K, J, F


def has(n): return n in WHO


def over(n, c, skin):
    """c: the painted head, linear. Returns it with this person's own colour, brows, lips and marks"""
    q = WHO[n]; m = skin.texels("head"); P, ring = m["pos"], m["ring"]; ss, noise, blur = skin.ss, skin.noise, skin.blur; X, y, z = P[..., 0] * 1000, P[..., 1], P[..., 2] * 1000; x = np.abs(X); front = ss(-.050, -.075, y); Y3 = np.array([.25, .6, .15], "f"); lum = c @ Y3; r = np.random.default_rng(sum(map(ord, n)))
    G = {g: m["msk"][..., i] for i, g in enumerate(m["groups"])}; skin_ = ss(.045, .10, blur(lum, 1.5)); spot = lambda cx, cz, rx, rz: np.exp(-((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2) * front
    # warm again: the film and the lamps take the red out of a skin first
    c = c * (1 + (np.array(q["tone"], "f") - 1) * skin_[..., None]); base = np.median(c[(np.abs(x - 35) < 12) & (np.abs(z - 1368) < 10) & (y < -.09)], 0)
    # blood near the surface on the cheeks, the nose and the chin; gold on the forehead; browner and softer round the eyes
    b = q["blush"]; c = c * (1 + b * (spot(42, 1370, 17, 12) * .8 + spot(0, 1360, 13, 11) * .9 + .45 * spot(0, 1300, 16, 9) + .6 * G["ears"])[..., None] * np.array([.045, -.095, -.075], "f"))
    c = c * (1 - (spot(29, 1387, 15, 5) * .8 + spot(16, 1398, 6, 8) * .8 + spot(30, 1406, 17, 5) * .6)[..., None] * np.array([.10, .16, .17], "f"))
    c = c * (1 + (spot(0, 1348, 15, 5) * .05 + spot(32, 1377, 12, 6) * .045)[..., None])  # nothing dark is ever left over the lip
    c = c * (1 - (spot(0, 1440, 50, 24) + .45 * spot(0, 1302, 20, 12))[..., None] * np.array([-.01, .085, .06], "f"))  # and gold there again, where the light falls straight on it
    # sun spots: small, brown, mostly high on the cheeks, no two alike and never in pairs
    f = np.zeros(z.shape, "f")
    for _ in range(q["freckles"]):
        t = r.random(); cx, cz = (r.normal(43, 11), r.normal(1366, 11)) if t < .80 else (r.uniform(0, 14), r.normal(1366, 7)) if t < .90 else (r.uniform(5, 45), r.uniform(1426, 1452)); s = r.choice((-1, 1)); a = r.uniform(.50, 1.0) * (1 if r.random() < .8 else 1.7); w = r.uniform(.8, 1.35)
        if cx < 24 and cz < 1356 or cz > 1385 and t < .8: continue
        d = np.hypot((X - s * cx) * w, z - cz) / a; f = np.maximum(f, np.exp(-d ** 2.4) * r.uniform(.16, .42))
    c = c * (1 - (f * front)[..., None] * np.array([.55, .80, .88], "f"))
    # the years, drawn fine and soft: at the outer corners of the eyes, under them, from the nose to the mouth, below its corners, across the forehead
    ln = np.zeros(z.shape, "f")
    for pts, w, a in (((( 43, 1398), (51, 1402), (58, 1404)), .55, .19), (((44, 1394.5), (53, 1394.5), (61, 1393)), .60, .22), (((42.5, 1391), (50, 1387), (56, 1382.5)), .55, .16), (((21, 1387), (29, 1383), (38, 1384), (43, 1388)), .8, .24), (((24, 1381), (32, 1377), (41, 1379)), 1.3, .13),
                      (((18.5, 1361), (24, 1352), (29, 1342), (31.5, 1334)), 1.2, .24), (((18.5, 1361), (25, 1351), (30.5, 1341), (33, 1332)), 4.0, .12), (((27.5, 1332), (31, 1327), (32.5, 1320)), 1.3, .20), (((4.5, 1408), (5.5, 1419)), .7, .13), (((0, 1436), (20, 1438.5), (36, 1434)), .55, .09), (((0, 1446), (18, 1448), (34, 1445)), .55, .08), (((34, 1402.5), (41, 1400), (46, 1395)), 1.1, .10)):
        for s in (-1, 1):
            q_ = np.array(pts, "f") + r.normal(0, .45, (len(pts), 2)); t_ = np.linspace(0, 1, 28); u_ = np.linspace(0, 1, len(q_)); c_ = np.stack([np.interp(t_, u_, q_[:, i]) for i in (0, 1)], 1); c_[1:-1] = (c_[:-2] + 2 * c_[1:-1] + c_[2:]) / 4
            for (px, pz), t in zip(c_, t_): near = (np.abs(X - s * px) < 4 * w + 1) & (np.abs(z - pz) < 4 * w + 1); ln[near] = np.maximum(ln[near], a * np.sin(np.pi * np.clip(t * .86 + .10, 0, 1)) ** .7 * np.exp(-((X[near] - s * px) ** 2 + (z[near] - pz) ** 2) / (w * w) * .8))
    c = c * (1 - WHO[n]['lines'] * (ln * front)[..., None] * np.array([.80, 1.0, 1.04], "f"))
    # the nostrils: two soft dark slants under a round tip, as you see them from her own height
    ns = np.exp(-(((x - 9.8) + (z - 1351.6) * .9) / 4.6) ** 2 - (((z - 1351.6) - (x - 9.8) * .12) / 1.9) ** 2) * ss(-.112, -.120, y); c = c * (1 - .42 * ns[..., None] * np.array([.86, 1.0, 1.02], "f"))
    pit = np.exp(-((x - 8.3) / 3.3) ** 4 - ((y * 1000 + 135.2) / 3.2) ** 4) * ss(1355.2, 1357.2, z) * ss(1361.5, 1360.3, z); c = c * (1 - .86 * pit[..., None])  # and the holes themselves are dark: they are only a dent in the shape
    # where the hair starts there is never an edge: fine short hairs on skin, thinning out over a finger's breadth, leaning the way the hair is swept
    H = np.array(HAIRLINE[-1][::-1] + HAIRLINE[1][1:], "f"); at = np.arctan2(H[:, 0], H[:, 1] - 1396); o = np.argsort(at); an = np.arctan2(X, z - 1396); rr = np.hypot(X, z - 1396); ins = np.interp(an, at[o], np.hypot(H[:, 0], H[:, 1] - 1396)[o]) - rr; top = ss(-.02, -.045, y) * ss(1400, 1412, z)
    arc = an * 66; go = np.where(X > 20.5, 1., -1.); baby = noise(np.stack([(arc - go * ins * .8) * .0070, ins * .00062, z * 0], -1).astype("f"), 430, 71); few = noise(np.stack([arc * .0009, ins * .0009, z * 0], -1).astype("f"), 430, 72)
    d_ = ins + (few - .5) * 7; k = np.clip(ss(7.5, -1.0, d_) * ss(.34, .66, baby) * .46 + ss(5.0, -2.5, d_) * .60, 0, .92) * top; c = c * (1 - k[..., None]) + np.array([.026, .019, .015], "f") * k[..., None]
    # lips: the upper one deeper and browner, the lower one fuller and pinker, both finely lined, the edge soft
    red = blur(ss(.35, 1.90, ring), 3.0) * (y < -.09) * (.25 + .75 * ss(27.0, 19.0, x)); up = ss(1332.8, 1335.0, z); line = noise(np.stack([P[..., 0] * 7, y, P[..., 2] * .8], -1), 260, 5) - .5; lc = (np.array(q["lip_up"], "f") * up[..., None] + np.array(q["lip_low"], "f") * (1 - up)[..., None]) * base; lc = lc * (1 + .22 * line + .10 * np.exp(-(X / 9) ** 2 - ((z - 1327.5) / 3) ** 2))[..., None]
    in_ = ss(7.2, 7.9, ring) * (y < -.09); k = (red * (1 - in_) * ss(.02, .05, lum))[..., None]; c = c * (1 - .92 * k) + lc * .92 * k
    # brows: hair by hair, thin and loose at the nose, closest over the eye, and out to a fine point that comes down
    T = np.array(q["brow"], "f"); lo, hi = np.interp(x, T[:, 0], T[:, 1]), np.interp(x, T[:, 0], T[:, 2]); t = np.clip((x - 12) / 36.5, 0, 1); mid, half = (lo + hi) / 2, np.maximum((hi - lo) / 2, .28); d = (z - mid) / half
    lean = .55 + 3.6 * t ** 1.1; p = np.sqrt(1 + lean ** 2); u = (X - np.sign(X) * (z - mid) * lean) / p; v = (np.sign(X) * X * lean + (z - mid)) / p; side = (X > 0) * 37.
    h1 = noise(np.stack([u * .0062 + side, v * .00052, u * 0], -1).astype("f"), 430, 61); h2 = noise(np.stack([u * .0095 + side, v * .00075 + 9, u * 0], -1).astype("f"), 430, 62); hair = np.maximum(ss(.47, .62, h1), .9 * ss(.52, .66, h2)); wob = (noise(np.stack([u * .006 + side, u * 0, u * 0], -1).astype("f"), 430, 63) - .5) * .85
    body = ss(1.22 + .0, .35, np.abs(d) + wob * (.5 + .5 * ss(-.2, .8, d))); thick = (.45 + .55 * ss(0, .26, t)) * (1 - .30 * ss(.72, 1, t)); ends = ss(11.0, 17.5, x + wob * 3) * ss(49.2, 46.8, x)
    k = body * ends * front * thick; k = np.clip(q["brow_deep"] * (k * .62 + hair * k * .46), 0, .93)[..., None]; c = c * (1 - k) + (np.array(q["brow_colour"], "f") + base * .05) * k
    return np.clip(c, 0, 1).astype("f")
