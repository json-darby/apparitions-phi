"""One face rig for everybody. Every head is the same numbered points, so a shape made once fits all of them; here each
shape is taken from the body maker's own expression targets (mixed by the person's ancestry), sized to this person's
head, and then finished on it: the upper lid turns about their own eyeball until it lies on their own lower lid, and lips
that should touch do touch.

    d = shapes(co, race, eyes)   {name: (19158, 3) metres} added to the head at rest
    check(co, eyes, d)           what is wrong with them, as numbers; empty is good
    pack(...)                    the shapes for the points of a head as it is drawn (street.py), and the inside of the mouth
    python face_rig.py [names]   measures everybody already made (no Blender needed)
    python face_rig.py --master mali krit   writes a full master for each

NAMES is the order in the file and in app/src/night/people/face.ts. Only ever add to the end."""
import functools, glob, gzip, json, os, sys
import numpy as np
import close

HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE, "..", "work", "people"); OUT = W + "/out"
UNITS = W + "/blender/extensions/blender_org/mpfb/data/targets/expression/units"; N = 19158
NAMES = ["blinkL", "blinkR", "wide", "browUp", "browDown", "browIn", "smile", "sad", "jaw", "mbp", "aa", "ee", "ue", "oo", "or", "fv", "sn"]
SHUT = {"smile", "sad", "mbp", "blinkL", "blinkR", "wide", "browUp", "browDown", "browIn"}  # the lips stay together in these
both = lambda n, w: {n.replace("*", s): w for s in ("left", "right")}
MIX = dict(
    wide=both("eye-*-opened-up", .8), browUp=both("eyebrows-*-up", .8) | both("eyebrows-*-extern-up", .35), browDown=both("eyebrows-*-down", .7), browIn=both("eyebrows-*-inner-up", .9),
    smile={"mouth-corner-puller": .55, "mouth-retraction": .28} | both("eye-*-slit", .22), sad={"mouth-depression": .85}, jaw={"mouth-open": .45},
    mbp={"mouth-compression": .30}, aa={"mouth-open": .46, "mouth-depression-retraction": .12}, ee={"mouth-retraction": .75, "mouth-part-later": .14, "mouth-corner-puller": .18, "mouth-parling": .25},
    ue={"mouth-retraction": .35, "mouth-open": .06, "mouth-parling": .5}, oo={"mouth-pursing": .66, "mouth-protusion": .06, "mouth-parling": .55, "mouth-depression": .35}, fv={"mouth-elevation": .22}, sn={"mouth-parling": .45, "mouth-open": .05, "mouth-retraction": .1})
MIX["or"] = {"mouth-pursing": .46, "mouth-open": .24, "mouth-parling": .3, "mouth-depression": .45}
RINGS = json.load(open(HERE + "/lips.json")); PAIRS = [((37 + s) % 38, (18 - s) % 38) for s in range(-9, 10)]; CHIN = 733; UV = .15; UPPER, LOWER = [*range(26, 38), *range(11)], list(range(11, 26)); FADE = ((8, 1), (7, 1), (6, 1), (5, .9), (4, .7), (3, .45), (2, .25), (1, .1))
std = functools.lru_cache(None)(lambda: {k: v for k, v in np.load(W + "/std.npz").items()})


@functools.lru_cache(None)
def unit(race, name):
    d = np.zeros((40000, 3))
    for l in gzip.open(f"{UNITS}/{race}/{name}.target.gz", "rt"):
        if l[0] not in "#\n": i, x, y, z = l.split(); d[int(i)] = float(x), -float(z), float(y)
    return d[:N] * .1


def mixed(race, parts):
    t = sum(race.values()); return sum(w * (v / t) * unit(r, n) for n, w in parts.items() for r, v in race.items() if v > .02)


@functools.lru_cache(None)
def lid(side):
    """the edges of the lids in the shared numbering: for the upper one and the lower one, the points along the front of the edge, from the nose out; and how much of the turn each point of the upper lid takes"""
    s = std(); co, T = s["co"], s["T"]; g = 1 if side == "l" else -1; c = np.array([g * .0282, -.111, 1.397]); F = np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]])[:, 1] < 0; E = {}
    for i, t in enumerate(T):
        if np.linalg.norm(co[t[0]] - c) < .03:
            for a, b in ((0, 1), (1, 2), (2, 0)): E.setdefault((min(t[a], t[b]), max(t[a], t[b])), []).append(i)
    rim = np.array(sorted({v for e, f in E.items() if len(f) == 2 and F[f[0]] != F[f[1]] for v in e})); p = co[rim] - c; p[:, 0] *= g; t = -unit("asian", f"eye-{'left' if g > 0 else 'right'}-closure")[:, 2]
    up = rim[(t[rim] > .0004) & (p[:, 1] < -.0098) & (p[:, 2] > 0)]; lo = rim[(t[rim] <= .0002) & (p[:, 1] < -.0085) & (p[:, 2] < -.0004)]
    front = lambda v: v[np.argsort(co[v, 0] * g)]
    return front(up), front(lo), t


class cKDTree:
    """nearest points, with whatever is at hand: Blender's own search inside Blender, otherwise SciPy"""
    def __init__(s, P):
        try: from scipy.spatial import cKDTree as K; s.t = K(P); s.query = s.t.query
        except ImportError:
            from mathutils.kdtree import KDTree
            s.t = KDTree(len(P)); [s.t.insert(p, i) for i, p in enumerate(np.asarray(P, "f8").tolist())]; s.t.balance()

    def query(s, Q): r = [s.t.find(q) for q in np.asarray(Q, "f8").tolist()]; return np.array([x[2] for x in r]), np.array([x[1] for x in r], int)


def turn(p, a): c, s = np.cos(a), np.sin(a); return np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * s, p[:, 1] * s + p[:, 2] * c], 1)


angle = lambda p: np.arctan2(p[:, 2], -p[:, 1])  # how far above straight ahead


def edge(co, ids, c, x):
    """how high an edge is (angle about the eyeball) at each x, the outermost point winning"""
    p = co[ids] - c; o = np.argsort(p[:, 0]); return np.interp(x, p[o, 0], angle(p[o]))


def share(co, side):
    """the points of the upper lid, and how much of the turn each takes"""
    up, _, t = lid(side); mv = np.flatnonzero(t > 5e-5); o = np.argsort(co[up, 0]); return mv, np.clip(t[mv] / np.maximum(np.interp(co[mv, 0], co[up[o], 0], t[up[o]]), 1e-4), 0, 1)


CORNER = .10


def blink(co, eye, R, side):
    up, lo, _ = lid(side); c = np.asarray(eye); mv, u = share(co, side); p = co[mv] - c; x = p[:, 0]; a0, a1 = edge(co, up, c, x), edge(co, lo, c, x)
    gap = np.maximum(a0 - a1, 0); need = gap + .075 + CORNER * np.exp(-(gap / .13) ** 2)  # a hair past the lower one, so they overlap, and a little more in the corners, where a speck of white would show
    q = turn(p, need * u); r = np.linalg.norm(q, axis=1); keep = R * 1.05; f = np.where((r < keep) & (u > .08) & (q[:, 1] < 0), keep / np.maximum(r, 1e-6), 1); q = q * (1 + (f - 1) * np.clip(u / .3, 0, 1))[:, None]
    d = np.zeros((N, 3)); d[mv] = q - p; return d


def seam(co, ring, half, val=None):
    """a lip's edge as a line you can read at any x"""
    v = [RINGS[ring][i] for i in half]; x = co[v, 0]; o = np.argsort(x); y = (co if val is None else val)[v][o]; x = x[o]; return lambda at: np.array([np.interp(at, x, y[:, k]) for k in range(3)])


def settled(co):
    """the head at rest with the lower lip lying along the upper one all the way into the corners"""
    co = np.array(co, "f8")[:N]; f = seam(co, 8, UPPER); d = [(q, f(co[RINGS[8][q], 0]) - co[RINGS[8][q]]) for q in LOWER]
    for q, e in d:
        for r, w in FADE: co[RINGS[r][q], 1:] += e[1:] * w * (.6 if w < 1 else 1)
    return co


def tucked(co):
    """somebody seen from close by: their lower lip lies a hair behind and above the edge of the upper one, so no tooth and no light shows through a mouth that is shut"""
    co = co.copy()
    for q in LOWER[1:-1]: co[RINGS[8][q], 2] += .00022; co[RINGS[7][q], 2] += .00014; co[RINGS[8][q], 1] += .0001
    return co


def shapes(co, race, eyes, whose=None):
    """eyes: (left centre, right centre, radius). Left is their left, +x"""
    co = np.asarray(co, "f8")[:N]; S = std()["co"]; L = RINGS[6]; wide = lambda P: P[L, 0].max() - P[L, 0].min(); high = lambda P, e: e - P[RINGS[8][37], 2]; k = high(co, eyes[0][2]) / high(S, 1.397); size = np.array([wide(co) / wide(S), k, k])
    fade = np.clip((S[:, 2] - 1.272) / .022, 0, 1); fade = (fade * fade * (3 - 2 * fade))[:, None]; D = {}
    for n in [*NAMES, *close.MOVES.get(whose, ())]:
        if n in ("blinkL", "blinkR"): D[n] = blink(co, eyes[n == "blinkR"], eyes[2], "lr"[n == "blinkR"]); continue
        d = mixed(race, close.ASK if n == "browAsk" else MIX.get(n, MIX["jaw"])) * (np.array([k, k, k]) if n.startswith(("brow", "wide")) else size) * fade
        if n == "smile" and whose: d = close.smile(whose, co, S[:len(d)], k, d) * fade
        if n not in NAMES and n != "browAsk" and whose not in close.FEEL: d = close.move(whose, n, co, S[:len(d)], k, d) * fade
        if whose in close.FEEL and n in close.ALIVE: d = close.feel(whose, n, co, S[:len(d)], k, d) * fade
        if n == "fv":  # the lower lip goes up and back, under the top teeth
            m = co[RINGS[8][18]]; q = (co - m) / (np.array([.024, .02, .011]) * k); w = np.exp(-(q ** 2).sum(1)) * np.clip((m[2] + .0006 - co[:, 2]) / .0012, 0, 1); d[:, 1] += .0042 * k * w; d[:, 2] += .0004 * k * w
        if n.startswith("brow"):  # the lids stay on the eyes while the brow goes
            for s, side in enumerate("lr"): up = lid(side)[0]; o = up[np.argsort(co[up, 0])]; h = (co[:, 2] - np.interp(co[:, 0], co[o, 0], co[o, 2])) / k; f = np.clip((h - .003) / .009, 0, 1); own = co[:, 0] * (1 - 2 * s) > 0; d[own] *= (f * f * (3 - 2 * f))[own][:, None]
        gu, gl_ = seam(co + d, 8, UPPER), seam(co + d, 8, LOWER); ru, rl = seam(co, 6, UPPER, d), seam(co, 6, LOWER, d)
        for q in UPPER + LOWER:  # lips that touch move as one, and what is done to their edges fades out across them
            x = co[RINGS[8][q], 0]; m = (ru(x) + rl(x)) / 2; X = (co + d)[RINGS[8][q], 0]; shut = 1. if n in SHUT or n in close.KEEP or n == "browAsk" else float(np.clip((.0004 - (gu(X) - gl_(X))[2]) / .0004, 0, 1))
            if not shut: continue
            e = m - d[RINGS[6][q]]
            for r, w in FADE: v = RINGS[r][q]; d[v] = d[v] * (1 - shut) + m * shut if w == 1 else d[v] + e * w * shut
        if n not in SHUT and n not in close.KEEP and n != "browAsk":  # full lips meet sooner: the whole shape gives way until they only touch
            own = {q: d[RINGS[8][q]].copy() for q in UPPER + LOWER}; X = co[[RINGS[8][q] for q in UPPER + LOWER], 0]
            for _ in range(8):
                P = co + d; a, b = seam(P, 8, UPPER), seam(P, 8, LOWER); x = P[[RINGS[8][q] for q in UPPER + LOWER], 0]; over = max(0., max(float((b(i) - a(i))[2]) for i in x if abs(i) < np.abs(x).max() * .96))
                if over < .00025: break
                for half, sg in ((UPPER, 1), (LOWER, -1)):
                    for q in half:
                        i = P[RINGS[8][q], 0]; e = float((b(i) - a(i))[2])
                        if e <= 0: continue
                        for r, w in FADE: d[RINGS[r][q], 2] += sg * e * .55 * w
        d[np.linalg.norm(d, axis=1) < 4e-5] = 0; D[n] = d
    if whose in getattr(close, "MUSCLE", ()):  # their expressions come from a real set of face muscles, laid on their own head (muscle.py). Blinks, wide eyes and f/v stay as they are
        import muscle
        N_ = muscle.shapes(co, eyes, S[:len(co)], close.FEEL.get(whose, {}).get("lean", 0.), list(D), close.arch(whose, co[RINGS[8]], (co[RINGS[8][37]] + co[RINGS[8][18]]) / 2) if whose in close.SET else None, close.FEEL.get(whose, {}).get("much", 1.))
        for n in D: D[n] = N_[n] if n in N_ and n not in ("blinkL", "blinkR", "wide", "fv") else D[n]
    return D


def inner():
    """the points behind the lips, which are not kept"""
    T = std()["T"]; wall = set(RINGS[8]); near = {}
    for t in T:
        for a in t: near.setdefault(int(a), set()).update(int(b) for b in t)
    todo, seen = [554], {554}
    while todo:
        for v in near.get(todo.pop(), ()):
            if v not in seen and v not in wall: seen.add(v); todo.append(v)
    return seen if len(seen) < 1500 else set()


inner = functools.lru_cache(None)(inner)


def check(co, eyes, D):
    """lids meet with no eyeball between, all the way down; lips never cross; nothing outside the face moves"""
    co = np.asarray(co, "f8")[:N]; bad, S = [], std()["co"]; T = std()["T"]; out = {}
    for s, side in enumerate("lr"):
        up, lo, _ = lid(side); d = D["blink" + "LR"[s]]; c, R = np.asarray(eyes[s]), eyes[2]; T1 = T[(np.linalg.norm(co[T] - c, axis=2) < R * 2.2).all(1)]
        dirs = np.array([[np.sin(a) * np.cos(b), -np.cos(a) * np.cos(b), np.sin(b)] for a in np.linspace(-.75, .75, 41) for b in np.linspace(-.6, .6, 41)])
        def seen(P):  # looking out from the middle of the eye: how many ways out are open, and the smallest gap between eyeball and lid
            A, B, C = (P[T1[:, i]] - c for i in range(3)); free = np.ones(len(dirs), bool); near = np.full(len(dirs), 9.); e1, e2 = B - A, C - A
            for i, r in enumerate(dirs):
                h = np.cross(r, e2); det = (e1 * h).sum(1); ok = np.abs(det) > 1e-14; f = np.where(ok, 1 / np.where(ok, det, 1), 0); u = -(A * h).sum(1) * f; q = np.cross(-A, e1); v = (q @ r) * f; t = (q * e2).sum(1) * f; hit = ok & (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > R * .8)
                if hit.any(): free[i] = False; near[i] = t[hit].max() - R
            return free, near
        bulge = lambda w: co + d * w + (co - c) / np.maximum(np.linalg.norm(co - c, axis=1, keepdims=True), 1e-9) * ((d ** 2).sum(1) / (2 * R) * w * (1 - w))[:, None]
        was = seen(co)[0]; shut, near = seen(bulge(1.)); g1 = int(shut.sum()); n1 = near[was].min(); half = [seen(bulge(w)) for w in (.25, .5, .75)]; worst = min(m[was & ~f].min(initial=9) for f, m in half); out["blink" + "LR"[s]] = (int(was.sum()), g1, round(float(n1) * 1e3, 2), round(float(worst) * 1e3, 2))  # open at rest, open when shut, how far in front of the eyeball the lid is: shut, and at its nearest on the way
        if g1: bad.append(f"blink{'LR'[s]}: {g1} of {len(dirs)} ways still open")
        if min(n1, worst) < .0002: bad.append(f"blink{'LR'[s]}: eyeball {-min(n1, worst) * 1e3:.2f} mm through the lid")
    for s, side in enumerate("lr"):  # a relaxed eye: the upper lid lies over the top of the iris (drawn half as wide as the eyeball)
        p = co[lid(side)[0]] - eyes[s]; o = np.argsort(p[:, 0]); over = (eyes[2] * .5 - np.interp(0, p[o, 0], p[o, 2])) * 1e3; out["lid over iris " + side] = round(float(over), 1)
        if over < 1: bad.append(f"wide eyed: the {side} lid covers {over:.1f} mm of the iris")
    for n, d in D.items():
        P = co + d; x = P[[RINGS[8][i] for i in UPPER + LOWER], 0]; f, h = seam(P, 8, UPPER), seam(P, 8, LOWER); g = [(f(a) - h(a))[2] * 1e3 for a in x[np.abs(x) < np.abs(x).max() * .96]]; out[n + " lips"] = (round(float(min(g)), 2), round(float(max(g)), 2))
        if min(g) < -.45:  # a corner may overlap by the thickness of a hair
            bad.append(f"{n}: lips cross by {-min(g):.2f} mm")
        if n in SHUT and max(g) > .4: bad.append(f"{n}: lips open {max(g):.2f} mm")
        m = np.linalg.norm(d, axis=1); far = (S[:, 2] < 1.272) | (S[:, 1] > .02) | (np.abs(S[:, 0]) > .085)
        if m[far].max() > 1e-4: bad.append(f"{n}: moves {m[far].max() * 1e3:.2f} mm outside the face")
        if m.max() > .035: bad.append(f"{n}: {m.max() * 1e3:.0f} mm is too far")
    return bad, out


def eyes_of(tri):
    """from the eye part export.py makes (kind 3): centres and radius"""
    e = tri[np.abs(tri[:, 14] - 3) < .01]; r = []
    for g in (1, -1):
        p = e[e[:, 0] * g > 0][:, :3].astype("f8"); R = (p[:, 0].max() - p[:, 0].min()) / 2 / np.sin(1.5); r.append([(p[:, 0].max() + p[:, 0].min()) / 2, p[:, 1].min() + R, (p[:, 2].max() + p[:, 2].min()) / 2])
    return r[0], r[1], float(R)


def normals(P, T): n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); v = np.zeros_like(P); [np.add.at(v, T[:, i], n) for i in range(3)]; return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)


def mouth(co, D, eyes, own=None):
    """what is behind the lips: a dark hollow and two rows of teeth, hidden while the mouth is shut. Returns points, normals, colour, kind, faces, and how they move"""
    loop = RINGS[8]; a = co[loop]; k = np.ptp(a[:, 0]) / .0354; m = (co[loop[37]] + co[loop[18]]) / 2; P, C, K, Q, F = [], [], [], [], []; low = np.array([9 <= i <= 27 for i in range(38)]); chin = lambda n: D[n][CHIN] * (n in ("jaw", "aa", "or", "ue", "sn", "hinge"))
    P += list(a); Q += [("p", i) for i in loop]; back = a * [.80, 1, 1] + [0, .020 * k, 0]; back[:, 2] += np.where(low, -.006, .006) * k; P += list(back); Q += [("c", .7 if l else 0) for l in low]; P.append(m + [0, .034 * k, 0]); Q.append(("c", .4)); n = 38
    for i in range(n): j = (i + 1) % n; F += [(i, j, n + j), (i, n + j, n + i), (n + i, n + j, 2 * n)]
    C += [(0, .9, 0) if os.environ.get('RIG_DEBUG') else (.007, .0015, .002)] * len(P); K += [10] * len(P)
    if own in close.FEEL: p_, c_, k_, j_, f_ = close.teeth(m, own, a); o = len(P); P += p_; C += c_; K += k_; Q += [("c", j) for j in j_]; F += [tuple(o + v for v in t) for t in f_]
    for z0, z1, mv, deep in () if own in close.FEEL else ((-.0024, .0075, 0, .0045), (-.0170, -.0082, 1, .0070) if own in close.MOVES else (-.0105, -.0034, 1, .0058)):  # somebody close by shows the upper ones only, and the dark under them  # they sit behind the lips, a little apart
        o = len(P); u = np.linspace(-1, 1, 11)
        for x in u:
            for z in (z0, z1): P.append(m + np.array([x * .0165, deep + .0100 * x * x, z]) * k); Q.append(("c", mv)); C.append(((.74, .60, .45) if abs(x) < .75 else (.40, .31, .23)) if own in close.MOVES else (.42, .38, .33) if abs(x) < .75 else (.22, .19, .17)); K.append(3)
        for i in range(10): a0 = o + 2 * i; F += [(a0, a0 + 2, a0 + 3), (a0, a0 + 3, a0 + 1)]
    # lashes along the edge of each upper lid: nothing at all while the eye is open, a line where it is shut
    for s, side in enumerate("lr"):
        up = lid(side)[0]; g = 1 - 2 * s; S = std()["co"][up] - [g * .0282, -.111, 1.397]; e = up[(S[:, 1] < -.0126) | (np.abs(S[:, 0] * g) > .0085)]; e = e[np.argsort(co[e, 0])]; e = e[np.r_[True, np.diff(co[e, 0]) > .0004]]; o = len(P); c = np.array(eyes[s]); q_ = co[lid(side)[1]] - c; q_ = q_[np.argsort(q_[:, 0])]; lows = q_[:, 0], np.hypot(q_[:, 1], q_[:, 2]); near_ = np.flatnonzero(np.linalg.norm(co - c, axis=1) < eyes[2] * 1.5); skin_ = (co + D["blink" + "LR"[s]])[near_] - c  # in front of the shut lid, whatever shape it is
        for i, v in enumerate(e): a_ = co[v] - c; low_ = edge(co, lid(side)[1], c, a_[0]); r_ = np.interp(a_[0], *lows); z_ = r_ * np.sin(low_); h_ = skin_[np.abs(skin_[:, 0] - a_[0]) < .0026]; to = c + [a_[0], min(-r_ * np.cos(low_), (h_[:, 1] + .9 * np.abs(h_[:, 2] - z_)).min(initial=0)) - .0004, z_] - co[v]; t = min(1, 2.2 * min(i + .15, len(e) - .85 - i) / len(e)); P += [co[v]] * 2; Q += [("l", (s, to + [0, 0, .0004 * t])), ("l", (s, to - [0, 0, .0006 * t]))]; C += [(0, 0, .9) if os.environ.get('RIG_DEBUG') else (.010, .005, .004)] * 2; K += [10] * 2
        for i in range(len(e) - 1): a0 = o + 2 * i; F += [(a0, a0 + 2, a0 + 3), (a0, a0 + 3, a0 + 1)]
    if own in close.FEEL: C[:2 * n] = [(.040, .0125, .0115)] * n + [(.020, .006, .006)] * n; C[2 * n] = (.010, .003, .003)  # warm by the lips, darker further in: flesh, never a black hole
    P = np.array(P); nrm = np.array([[0, -1, 0]] * len(P), "f8"); t = np.array(K) == 3; nrm[t, 0] = (P[t, 0] - m[0]) / (.02 * k) * .7; nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    return P, nrm, np.array(C), np.array(K), np.array(F), {n: np.array([D[n][v] if q == "p" else (v[1] if n == "blink" + "LR"[v[0]] else np.zeros(3)) if q == "l" else chin(n) * v for q, v in Q]) for n in D}


def pack(q, f, tri, co, race, T, warn=print, own=None):
    """q: the drawn points of a LOD0 body (the 28-byte rows of street.py), f its faces. Gives them back with every point that can move first, a header entry and the shapes, two signed bytes-by-four per point and shape (place, then normal)"""
    raw = np.asarray(co, "f8")[:N]; co = tucked(settled(raw)) if own in close.FEEL else settled(raw); eyes = eyes_of(tri); D = shapes(co, race, eyes, own); bad, _ = check(co, eyes, D)
    if own in close.SET: bad = [*bad, *close.bite(own, co[RINGS[8]], (co[RINGS[8][37]] + co[RINGS[8][18]]) / 2)]  # nobody is packed with teeth out of proportion without being told
    for b in bad: warn("FACE", b)
    ins = inner(); T = T[[not any(int(v) in ins for v in t) for t in T]]; mid = cKDTree(raw[T].mean(1)); at = q["p"][:, :3] / 32767 * 2.2; code = q["n"][:, 3]; head = code[f].min(1) == 1; head &= code[f].max(1) == 1; Fh = f[head].astype(int); d, near = mid.query(at[Fh].mean(1)); ok = d < 4e-4
    if (~ok).mean() > .02: warn("FACE", f"{(~ok).sum()} faces of the head are not in the shared numbering"); 
    new, key, F2 = [], {}, f.astype(int).copy(); H = np.flatnonzero(head)
    for h, face, t, good in zip(H, Fh, near, ok):  # the lips lie on each other at rest: a drawn point that belongs to both is made two
        for e, v in enumerate(face):
            c = T[t] if good else np.arange(0); i = int(c[np.linalg.norm(raw[c] - at[v], axis=1).argmin()]) if good else -1; w = key.setdefault((int(v), i), len(key)); F2[h, e] = w
    keep = list(key); hv = np.array([v for v, _ in keep]); hi = np.array([i for _, i in keep]); rest = np.setdiff1d(np.unique(f), hv); used = np.unique(f[~head]); rest = np.union1d(rest, used); back = np.zeros(len(q), int); back[rest] = np.arange(len(rest)) + len(keep); F2[~head] = back[f[~head]]
    q2 = np.concatenate([q[hv], q[rest]]); ids = np.concatenate([hi, np.full(len(rest), -1)]); at2 = q2["p"][:, :3] / 32767 * 2.2; lone = np.flatnonzero((ids < 0) & (np.arange(len(ids)) < len(keep)))
    skin = np.unique(T); tree = cKDTree(raw[skin])
    if len(lone): ids[lone] = skin[tree.query(at2[lone])[1]]
    w = np.flatnonzero(ids >= 0); w = w[np.linalg.norm(co[ids[w]] - raw[ids[w]], axis=1) > 1e-5]; q2["p"][w, :3] = (co[ids[w]] / 2.2 * 32767).round()
    ALL = list(D); P, nm, C, K, Fm, dm = mouth(co, D, eyes, own); m = np.zeros(len(P), dtype=q.dtype); m["p"][:, :3] = (P / 2.2 * 32767).round(); m["p"][:, 3] = 12000; m["n"][:, :3] = (nm * 127).round(); m["n"][:, 3] = K; m["u"] = 32768; m["c"][:, :3] = (np.sqrt(C) * 255).round(); hb = q[hv]; j = int(np.bincount(hb["b"][:, 0], weights=hb["w"][:, 0].astype(float)).argmax()); m["b"][:, 0] = j; m["w"][:, 0] = 255
    # hair on the face goes with the skin it grows from
    hairy = np.flatnonzero((ids < 0) & np.isin(q2["n"][:, 3], (4, 5)) & (at2[:, 1] < co[RINGS[8][8], 1] + .035) & (at2[:, 2] < eyes[0][2] - .015)); hd, hn = tree.query(at2[hairy]) if len(hairy) else (np.zeros(0), np.zeros(0, int)); hairy, hn = hairy[hd < .012], hn[hd < .012]; ids[hairy] = skin[hn]
    loose = np.zeros(0, int)
    if own in close.FEEL:  # a loose strand over the cheek rides on it as one: every point takes what the skin under it does on average, less and less the further off it hangs, and none of them stays behind
        loose = np.flatnonzero((ids < 0) & np.isin(q2["n"][:, 3], (2, 4, 5)) & (at2[:, 2] > eyes[0][2] - .100) & (at2[:, 1] < co[RINGS[8][8], 1] + .085) & (at2[:, 2] < eyes[0][2] + .040)); face_ = skin[co[skin, 1] < co[RINGS[8][8], 1] + .085]; lw = np.zeros((len(loose), len(face_)), "f4")
        for u in range(0, len(loose), 300): dd = np.linalg.norm(at2[loose[u:u + 300]][:, None] - co[face_][None], axis=2); nr = dd.min(1, keepdims=True); g_ = np.exp(-((dd - nr) / .009) ** 2); f_ = np.clip((.060 - nr) / .040, 0, 1); lw[u:u + 300] = g_ / g_.sum(1, keepdims=True) * f_ * f_ * (3 - 2 * f_) * np.clip((eyes[0][2] + .040 - at2[loose[u:u + 300], 2]) / .030, 0, 1)[:, None]
    N0 = normals(co, T); allp = np.concatenate([q2, m]); F3 = np.concatenate([F2, Fm + len(q2)]); L = len(allp); mv = np.zeros((L, len(ALL), 3)); mn = np.zeros_like(mv); b = ids >= 0
    for s, n in enumerate(ALL): mv[:len(q2), s][b] = D[n][ids[b]]; mv[len(q2):, s] = dm[n]; mv[loose, s] = lw @ D[n][face_] if len(loose) else 0; mn[:len(q2), s][b] = (normals(co + D[n], T) - N0)[ids[b]]
    mn[np.linalg.norm(mv, axis=2) < 1e-6] *= (np.linalg.norm(mn, axis=2) > .03)[np.linalg.norm(mv, axis=2) < 1e-6][:, None]
    scale = np.maximum(np.abs(mv).max((0, 2)), 1e-5); A = np.zeros((L, len(ALL), 2, 4), "i1"); A[:, :, 0, :3] = (mv / scale[None, :, None] * 127).round(); A[:, :, 1, :3] = np.clip(mn / 2 * 127, -127, 127).round()
    # a lid painted open is lashes and shadow: as it comes down it wears that person's own skin from the bone under the brow (folk.glsl.ts), all but its edge, which keeps the line the lashes grow from. Here: how far it changes, and how far along the eye it lies
    for s, side in enumerate("lr"):
        up = lid(side)[0]; mv_, u = share(co, side); hold, along = np.zeros(N), np.zeros(N); hold[mv_] = np.clip(u / .30, 0, 1) * np.where(u > .95, .30, 1); x = np.abs(co[mv_, 0]); e = np.abs(co[up, 0]); along[mv_] = np.clip((x - e.min()) / (e.max() - e.min()), 0, 1)
        w = np.flatnonzero(b & (hold[np.maximum(ids, 0)] > 0)); A[w, s, 0, 3], A[w, s, 1, 3] = (hold[ids[w]] * 127).round(), (along[ids[w]] * 127).round()
    if own in getattr(close, "FINE", ()): allp, F3, A = finer(allp, F3, A, ids, co, D, ALL, scale, T, len(q2)); L = len(allp)
    go = A.reshape(L, -1).any(1); order = np.concatenate([np.flatnonzero(go), np.flatnonzero(~go)]); inv = np.empty(L, int); inv[order] = np.arange(L); F3 = inv[F3]; F3 = F3[np.argsort(F3.min(1), kind="stable")]; assert L < 65536
    return allp[order], F3.astype("<u2"), dict(v=1, n=int(go.sum()), names=ALL, scale=[round(float(s), 6) for s in scale], eyes=[[round(float(v), 5) for v in e] for e in eyes[:2]], r=round(eyes[2], 5)), A[order[:go.sum()]].tobytes()


def finer(allp, F, A, ids, co, D, ALL, scale, T, n2):
    """the front of a head seen from an arm's length, with a point in the middle of every edge, on the round surface and not on the flat between its ends; at rest and in every shape. No point that was there moves. Edges of lips and lids, and the border to the rest of the head, stay straight, so nothing opens"""
    S = std()["co"]; ok = np.zeros(len(co), bool); ok[(S[:N, 2] > 1.276) & (S[:N, 2] < 1.478) & (S[:N, 1] < -.012) & (np.abs(S[:N, 0]) < .074)] = True; t = T[ok[T].all(1)]; e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); E, cnt = np.unique(e, axis=0, return_counts=True); hard = np.zeros(len(co), bool); hard[RINGS[8]] = True
    for sd in "lr": hard[lid(sd)[0]] = hard[lid(sd)[1]] = True
    a, b = E[:, 0], E[:, 1]; round_ = (cnt == 2) & ~(hard[a] & hard[b]); m = len(E); big = len(co) + 1; code = E[:, 0] * big + E[:, 1]
    key = lambda i, j: np.minimum(i, j) * big + np.maximum(i, j)
    def find(k): p = np.minimum(np.searchsorted(code, k), m - 1); return np.where(code[p] == k, p, -1)
    te = np.stack([find(key(t[:, i], t[:, (i + 1) % 3])) for i in range(3)], 1) + len(co); fine = np.concatenate([np.stack([t[:, 0], te[:, 0], te[:, 2]], 1), np.stack([t[:, 1], te[:, 1], te[:, 0]], 1), np.stack([t[:, 2], te[:, 2], te[:, 1]], 1), te]); rest = T[~ok[T].all(1)]; TT = np.concatenate([fine, rest])
    def mids(P):
        n = normals(P, T); v = P[b] - P[a]; l = np.linalg.norm(v, axis=1); h = ((v * n[b]).sum(1) - (v * n[a]).sum(1)) / 8; lim = .10 * l; h = np.clip(h, -lim, lim) * np.clip(((n[a] * n[b]).sum(1) - .45) / .35, 0, 1) * round_; up = n[a] + n[b]; up /= np.maximum(np.linalg.norm(up, axis=1, keepdims=True), 1e-9); return (P[a] + P[b]) / 2 + up * h[:, None]
    M0 = mids(co); N0 = normals(np.concatenate([co, M0]), TT); dm = np.zeros((m, len(ALL), 3)); dn = np.zeros((m, len(ALL), 3)); an = np.zeros((len(co), len(ALL), 3))
    for s, n in enumerate(ALL):
        P = co + D[n]; M = mids(P); dm[:, s] = M - M0; x = normals(np.concatenate([P, M]), TT) - N0; still = np.linalg.norm(dm[:, s], axis=1) < 1e-6; x[len(co):][still] = 0; dn[:, s] = x[len(co):]
    code_ = allp["n"][:, 3]; idx = np.r_[ids, np.full(len(allp) - n2, -1)]; F = np.asarray(F).astype(int); c = idx[F]; skin_ = (c >= 0).all(1) & (code_[F] == 1).all(1)
    # how many there is room for: the moving points of a face lie side by side in one picture, and many phones take no picture wider than 8192; and a body has at most 65535 points. The longest edges go first
    ce = np.stack([np.where(skin_, find(key(c[:, i], c[:, (i + 1) % 3])), -1) for i in range(3)], 1); moves = np.linalg.norm(dm, axis=2).max(1) > 4e-5; far = np.linalg.norm(co[a] - co[b], axis=1); drawn = np.bincount(np.unique(np.concatenate([np.stack([np.minimum(F[:, i], F[:, (i + 1) % 3]), np.maximum(F[:, i], F[:, (i + 1) % 3]), ce[:, i]], 1)[ce[:, i] >= 0] for i in range(3)]), axis=0)[:, 2], minlength=m); o_ = np.argsort(-far); room = 7950 - int(A.reshape(len(A), -1).any(1).sum()); go = np.zeros(m, bool); go[o_] = (np.cumsum((drawn * moves)[o_]) < room) & (np.cumsum(drawn[o_]) < 65300 - len(allp)) & (far[o_] > .0020); ce = np.where((ce >= 0) & go[ce], ce, -1)
    new, rows, out, par = {}, [], [], []
    base = len(allp)
    for f, g in zip(F, ce):
        w = [-1, -1, -1]
        for i in range(3):
            if g[i] >= 0:
                k = (min(f[i], f[(i + 1) % 3]), max(f[i], f[(i + 1) % 3]))
                if k not in new: new[k] = base + len(par); par.append((*k, g[i]))
                w[i] = new[k]
        n_ = sum(v >= 0 for v in w); x, y, z = f
        if n_ == 0: out.append((x, y, z))
        elif n_ == 3: out += [(x, w[0], w[2]), (y, w[1], w[0]), (z, w[2], w[1]), (w[0], w[1], w[2])]
        elif n_ == 1: i = next(i for i in range(3) if w[i] >= 0); p, q, r = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; out += [(p, w[i], r), (w[i], q, r)]
        else: i = next(i for i in range(3) if w[i] < 0); p, q, r = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; u, v = w[(i + 1) % 3], w[(i + 2) % 3]; out += [(p, q, u), (p, u, v), (v, u, r)]
    if not par: return allp, F, A  # no room for any: the head stays as it is
    par = np.array(par); i, j, g = par.T; add = allp[i].copy()
    add["p"][:, :3] = (M0[g] / 2.2 * 32767).round(); n = allp["n"][i, :3].astype(float) + allp["n"][j, :3]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); add["n"][:, :3] = (n * 127).round(); add["u"] = ((allp["u"][i].astype(float) + allp["u"][j]) / 2).round(); add["c"] = ((allp["c"][i].astype(float) + allp["c"][j]) / 2).round(); B = np.zeros((len(add), 8), "u1"); W_ = np.zeros((len(add), 8)); B[:, :4], B[:, 4:] = allp["b"][i], allp["b"][j]; W_[:, :4], W_[:, 4:] = allp["w"][i] / 2., allp["w"][j] / 2.
    for r in range(len(add)):  # the same bones, half and half
        q = {}
        for bb, ww in zip(B[r], W_[r]): q[bb] = q.get(bb, 0) + ww
        q = sorted(q.items(), key=lambda v: -v[1])[:4]; s = sum(v for _, v in q) or 1; v = [int(round(x * 255 / s)) for _, x in q]; v[0] += 255 - sum(v); add["b"][r] = [k for k, _ in q] + [0] * (4 - len(q)); add["w"][r] = v + [0] * (4 - len(v))
    X = np.zeros((len(add), len(ALL), 2, 4), "i1"); X[:, :, 0, :3] = np.clip(dm[g] / scale[None, :, None] * 127, -127, 127).round(); X[:, :, 1, :3] = np.clip(dn[g] / 2 * 127, -127, 127).round(); X[:, :, :, 3] = ((A[i][:, :, :, 3].astype(float) + A[j][:, :, :, 3]) / 2).round()
    return np.concatenate([allp, add]), np.array(out), np.concatenate([A, X])


def person(n): h = json.load(open(f"{OUT}/{n}-who.json")); return settled(np.load(f"{OUT}/{n}-co.npy")), h, np.fromfile(f"{OUT}/{n}.bin", "<f4").reshape(-1, 23)


def master(n):
    """everything about one person, at full detail, in the shared numbering: points, skeleton, recipe, the face's shapes and where their whole skin is. Written on demand: ~1 MB each without the skin"""
    co, who, tri = person(n); eyes = eyes_of(tri); D = shapes(co, who["race"], eyes); k = np.unique(np.concatenate([np.flatnonzero(np.abs(d).any(1)) for d in D.values()])); os.makedirs(W + "/masters", exist_ok=True); part = json.load(open(f"{OUT}/{n}.json"))
    np.savez_compressed(f"{W}/masters/{n}.npz", points=co.astype("f4"), faces=std()["T"].astype("u2"), move=k.astype("u2"), shapes=np.stack([D[s][k] for s in NAMES]).astype("f2"), names=NAMES, eyes=np.array([*eyes[:2]]), eye_radius=eyes[2], recipe=json.dumps(who), skeleton=json.dumps(part), skin_label=np.load(W + "/planes.npz")["label"])
    import shutil; shutil.copyfile(f"{OUT}/{n}-head.png", f"{W}/masters/{n}-head.png"); s = sum(os.path.getsize(f) for f in glob.glob(f"{W}/masters/{n}*")); print("MASTER", n, s // 1024, "KB")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["--master"]: [master(n) for n in a[1:]]; sys.exit()
    for n in a or sorted(os.path.basename(f)[:-7] for f in glob.glob(OUT + "/*-co.npy")):
        try: co, who, tri = person(n); e = eyes_of(tri)
        except Exception as x: print(n, "no files:", x); continue
        D = shapes(co, who["race"], e, n); bad, out = check(co, e, D); print(n, "OK " if not bad else "BAD", "; ".join(bad)); a and print("  ", out)
