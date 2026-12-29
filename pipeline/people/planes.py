"""The character engine, part 2e: hair cut from planes, to match the faces. Every lock is a folded wedge you can see from
across the street. It follows the skull, lets go where the head turns under, falls, and slides over neck and shoulders.
No see-through pictures, so it is also far cheaper to draw on a phone than hair cards."""
import bpy, math, numpy as np, random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import body

# len metres · comb (back, up, outwards) · gap between roots · wide: lock width · rise: how far it stands off the head
# sides: how much shorter below the temples · part: None or metres from the middle · cut: where a blunt line falls
S = dict(
    shaved=None, bald=None, buzz=None, cornrows=None,
    crop=dict(len=.030, comb=(-.6, .2, .25), gap=.0135, wide=.018, rise=.007, sides=.55), side_part=dict(len=.056, comb=(.55, .1, .75), gap=.0145, wide=.021, rise=.011, sides=.42, part=.030),
    brushed=dict(len=.046, comb=(.95, .25, .16), gap=.0140, wide=.019, rise=.012, sides=.40), quiff=dict(len=.062, comb=(.75, .5, .12), gap=.0145, wide=.021, rise=.021, sides=.33), undercut=dict(len=.080, comb=(1, .1, .1), gap=.0145, wide=.022, rise=.014, only=.24),
    receding=dict(len=.026, comb=(.8, 0, .2), gap=.0135, wide=.016, rise=.005, sides=.8, bare=.35), fade=dict(len=.020, comb=(0, 1, 0), gap=.0115, wide=.015, rise=.013, only=.30, stand=True), curtains=dict(len=.125, comb=(.15, .15, 1), gap=.0150, wide=.024, rise=.012, sides=.5, part=0),
    mullet=dict(len=.15, comb=(.7, .1, .35), gap=.0150, wide=.022, rise=.011, sides=.3, cut="shoulder"), pixie=dict(len=.070, comb=(-.25, 0, .9), gap=.0145, wide=.020, rise=.010, sides=.6, part=.026),
    bob=dict(len=.40, comb=(.12, 0, 1), gap=.0150, wide=.026, rise=.015, part=.014, cut="jaw"), bob_fringe=dict(len=.40, comb=(.12, 0, 1), gap=.0150, wide=.026, rise=.015, part=0, cut="jaw", fringe=True), shoulder=dict(len=.44, comb=(.2, 0, 1), gap=.0150, wide=.026, rise=.014, part=.022, cut="shoulder"),
    long=dict(len=.56, comb=(.25, 0, 1), gap=.0150, wide=.027, rise=.014, part=.0), long_fringe=dict(len=.56, comb=(.25, 0, 1), gap=.0150, wide=.027, rise=.014, part=0, fringe=True), waves=dict(len=.50, comb=(.25, 0, 1), gap=.0155, wide=.028, rise=.018, part=.024, wave=.011),
    curls=dict(len=.26, comb=(.1, .2, 1), gap=.0165, wide=.023, rise=.024, part=.01, wave=.015), afro=dict(len=.070, gap=.0110, wide=.030, rise=0, comb=(0, 0, 0), stand=True, ball=True), locs=dict(len=.172, comb=(0, 0, 0), gap=.0152, wide=.0122, rise=.010, rope=True),
    ponytail=dict(len=.30, tie=(.092, .050), gap=.0145, wide=.024, rise=.007, tail=True), man_bun=dict(tie=(.085, .066), gap=.0145, wide=.023, rise=.007, bun=.027), low_bun=dict(tie=(.090, -.022), gap=.0145, wide=.025, rise=.007, bun=.038, part=.0), top_knot=dict(tie=(.040, .116), gap=.0145, wide=.024, rise=.007, bun=.034), braid=dict(len=.40, tie=(.088, -.022), gap=.0145, wide=.024, rise=.006, plait=True))


CAP = dict(locs=.013, afro=.030, curls=.012, waves=.0050, quiff=.010, brushed=.006, side_part=.006, crop=.004, undercut=.007, curtains=.006, pixie=.006, bob=.0048, bob_fringe=.0060, shoulder=.0048, long=.0048, long_fringe=.0060, mullet=.006, receding=.001, fade=.006, ponytail=.003, man_bun=.003, low_bun=.0075, top_knot=.003, braid=.003)


# coily hair is not straight hair painted black: the same name asks for the shape that hair really makes
COILY = dict(ponytail="puff", low_bun="low_puff", top_knot="puff", braid="cornrows", curls="afro", bob="afro", waves="twists", shoulder="twists", long="twists")
S.update(
    afro=dict(coil=.052, round_=.55), afro_short=dict(coil=.022, round_=.35), high_top=dict(coil=.058, round_=.2, flat=.058), buzz=dict(coil=.0035, round_=0),
    puff=dict(tie=(.050, .108), gap=.0125, wide=.020, rise=.004, puff=.064), low_puff=dict(tie=(.092, .010), gap=.0125, wide=.020, rise=.004, puff=.050),
    cornrows=dict(rows=19, tie=(.088, -.030), plait=.34), rows_back=dict(rows=13), twists=dict(len=.26, gap=.0175, wide=.0100, rise=.010, rope=True, comb=(0, 0, 0)), locs=dict(len=.185, comb=(0, 0, 0), gap=.0188, wide=.0128, rise=.010, rope=True))
S.update(tousled=dict(len=.060, tousle=True, sides=.6)); CAP.update(tousled=.012)
SLEEK = dict(tousled=.80, quiff=.62, brushed=.72, side_part=.80, crop=.85, pixie=.80, bob=.80, bob_fringe=.80, shoulder=.80, long=.80, long_fringe=.80, waves=.72, curtains=.75, mullet=.7, undercut=.7)  # how much of the room is the dense body of the hair; the locks fill the rest
CAP.update(puff=.0025, low_puff=.0025, twists=.004, locs=.004)


def kind(p):
    """the style as this person's own hair makes it"""
    s = p["hair"]["style"]
    if p.get("race", {}).get("african", 0) >= .5 and s in COILY: s = COILY[s]
    if s == "cornrows": p["hair"]["style"] = "cornrows"  # the paint leaves the scalp showing between the rows
    return s


def coily(p): return p.get("race", {}).get("african", 0) >= .5 or p["hair"]["style"] in ("afro", "locs", "cornrows")


def patch(o, L, keep, off, fine=0, one=False):
    """a clean piece of the head's own surface: points, normals, triangles, how far each point is from the edge, and its number"""
    import bmesh, dress
    from mathutils.kdtree import KDTree
    g = body.part(o, "patch", keep); bm = bmesh.new(); bm.from_mesh(g.data); lay = bm.verts.layers.float.new("d")
    for v, a in zip(bm.verts, L[sorted(int(i) for i in keep)]): v[lay] = float(a - off)
    dress.cut(bm, lay); one and solo(bm); bmesh.ops.triangulate(bm, faces=bm.faces)
    if fine: bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=fine, use_grid_fill=True, smooth=.6); bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS"); bm.normal_update(); bm.verts.index_update(); rim = [v.co for v in bm.verts if v.is_boundary]; T = KDTree(max(1, len(rim))); [T.insert(q, i) for i, q in enumerate(rim)]; T.balance()
    out = [v.co.copy() for v in bm.verts], [v.normal.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], [T.find(v.co)[2] if rim else 1. for v in bm.verts], [v[lay] for v in bm.verts]
    bm.free(); bpy.data.objects.remove(g); return out


def solo(bm):
    """only the one big piece: no scraps left floating in front of an ear"""
    import bmesh
    left, parts = set(bm.verts), []
    while left:
        v = left.pop(); go, got = [v], [v]
        while go:
            for e in go.pop().link_edges:
                for w in e.verts:
                    if w in left: left.discard(w); go.append(w); got.append(w)
        parts.append(got)
    top = max(len(q) for q in parts); bmesh.ops.delete(bm, geom=[v for q in parts if len(q) < top for v in q], context="VERTS")


def crown(co, d, mid, s, k, share=1.):
    """where the outside of a coily head of hair is: up steeply from the hairline, then one even round volume"""
    ln = s["coil"] * k; R = sum((c - mid).length for c in co) / max(1, len(co)); w = max(.012 * k, ln * 1.35); out = []
    for c, a in zip(co, d):
        t = min(1, a / w); h = ln * math.sqrt(max(0, 1 - (1 - t) ** 2)) * share; u = c - mid; r0 = u.length; u = u / r0; u = (u + Vector((0, .75 if u.y < 0 else -.25, .85)) * (1 - t) ** 1.5 * .8).normalized() if t < 1 else u; e_ = (c - mid) / r0; b = s["round_"] * t; q = mid + e_ * (r0 * (1 - b) + R * b) + u * (h * (1 + .035 * math.sin(u.x * 9 + u.z * 7) * math.sin(u.y * 8 - u.z * 5)))
        if s.get("flat"): top = mid.z + .075 * k + s["flat"] * k; q.z = min(q.z, top - .012 * k * ((q - mid).xy.length / (.10 * k)) ** 2)
        out.append(q)
    return out


PART = (Vector((0, -.080, .052)), Vector((0, .004, .098)))  # where a centre parting starts and ends, from the middle of the head


def room(o, p, k):
    """how far hair stands off the head, whichever way you look, measured on the person's own two portraits (mane.py). For everybody else the same rule that fits those: a skull ends higher than a hairline, so hair is never a skin on the forehead"""
    import features, skin; n = (p.get("feat") or {}).get("grown") or (p.get("feat") or {}).get("detail") or p.get("name"); own = features.traced(n); std = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]); m = min(len(std), len(o.data.vertices)); V = np.array([o.data.vertices[i].co[:] for i in range(m)]); near = (np.abs(std[:m, 2] - 1.425) < .004) & (np.abs(std[:m, 0]) < .08) & (np.abs(std[:m, 1]) < .16); c = np.array([0, (V[near, 1].min() + V[near, 1].max()) / 2, np.median(V[near, 2])]); same = own is not None and "mane_front" in own and (n == p.get("name") or p.get("mane")); a_ = own["mane_angle"] if same else np.radians(np.arange(-30, 211, 3.)); lift = .30 if p["hair"]["style"] in ("quiff", "tousled") else 0; big_ = .56 if p["hair"]["style"] == "tousled" else .70
    if same: f_, t_ = own["mane_front"], own["mane_turn"]; f_ = (f_ + f_[::-1]) / 2 * .6 + f_ * .4; t_ = np.where(t_ < 1, f_ * .6, t_)
    else: up = np.clip(np.sin(a_), 0, 1); f_ = t_ = 9 + 11 * up ** 1.5 + CAP.get(kind(p), .006) * 1000 * (.6 + .9 * up)
    if "ponytail" == kind(p) or "bun" in kind(p): pass
    def at(q):
        """metres of hair at a place on the head"""
        v = (np.array(q[:]) - c) / k; v[1] *= .86; v = v / max(1e-6, np.linalg.norm(v)); t = math.radians(24); x2, y2 = v[0] * math.cos(t) + v[1] * math.sin(t), -v[0] * math.sin(t) + v[1] * math.cos(t); w1, w2 = (1 - v[1] ** 2) ** 2 + .02, (1 - y2 ** 2) ** 2 + .02; w2 *= .8; g = lambda x, H: float(np.interp((math.atan2(v[2], x) + math.pi / 6) % (2 * math.pi) - math.pi / 6, a_, H, H[0], H[-1])); h = (w1 * g(v[0], f_) + w2 * g(x2, t_)) / (w1 + w2); back = max(0., v[1]); return h / 1000 * k * (1 - .25 * back) * big_ * min(1., max(.22, (v[2] + .42) / .62))  # a head seen from two paces shows its edge a little further out than its surface stands
    return at


def parted(s): return s.get("part") is not None and "tie" in s


def parting(q, mid, k):
    """how far a point is from the bare line of the parting, which closes to nothing at the crown (metres)"""
    y = (q.y - mid.y) / k; return abs(q.x) - .0006 * k * min(1, max(0, (.004 - y) / .030)) if y < .004 and q.z > mid.z + .03 * k else 9.


def combed(q, mid, k, tie):
    """parted hair that is tied back: every hair leaves the parting at a right angle, goes round the head and ends at the tie. The number is the same all along one hair (the lines of flow between a slit and a sink, on a ball)"""
    import cmath; t = (tie - mid).normalized(); e = Vector((1, 0, 0)); e = (e - t * e.dot(t)).normalized(); g = t.cross(e)
    def flat(v): b = v.normalized(); w = max(1e-3, 1 - b.dot(t)); return complex(b.dot(e) / w, b.dot(g) / w)
    a, b, z = flat(PART[0]), flat(PART[1]), flat(q - mid); return abs(cmath.acosh((z - (a + b) / 2) / ((b - a) / 2)).imag) / 3.1416


def strands(q, mid, s, k, tie):
    """a number that stays the same all the way along a hair, so streaks and shine run with the hair and not across it"""
    a = q - mid
    if tie is not None and parted(s): return combed(q, mid, k, tie)
    if tie is not None: u = (tie - mid).normalized(); e = u.orthogonal().normalized(); g = u.cross(e); b = a.normalized(); return abs(math.atan2(b.dot(g), b.dot(e))) / 3.1416
    if s.get("part") is not None:
        y0, y1 = -.055 * k, .030 * k
        if a.y < y1: return .02 + .5 * (a.y + .11 * k) / (.14 * k)
        return .52 + max(0., 1.5708 - abs(math.atan2(a.x, a.y - y1 + 1e-5))) / 3.1416  # carries on from the front half without a jump
    return .5 + a.x / (.20 * k) if s.get("comb", (0, 0, 0))[0] > .3 else abs(math.atan2(a.x, a.y + 1e-6)) / 3.1416


def cap(o, J, p):
    """the dense base under every style: hair lifts off the scalp as one soft mass before it ever becomes locks. No gaps, no floating."""
    st = kind(p); s = S.get(st)
    if not s or "rows" in s or s.get("coil", 1) < .01: return None
    import bmesh, dress
    k = (J["head-2"].z - J["head"].z) / .133; mid = Vector((0, J["head"].y + .012 * k, J["head"].z + .062 * k)); L_, keep = mapped(o, p); import skin as _s; q_ = np.nan_to_num(np.load(_s.WORK + "/std.npz")["co"]); n_ = min(len(q_), len(L_)); L_[:n_] -= .0020 * np.clip((1.432 - q_[:n_, 2]) / .010, 0, 1) * np.clip((-.050 - q_[:n_, 1]) / .006, 0, 1); g = body.part(o, "cap", keep); bm = bmesh.new(); bm.from_mesh(g.data); lay = bm.verts.layers.float.new("d")
    for v, a in zip(bm.verts, L_[sorted(int(i) for i in keep)]): v[lay] = float(a - .0022)  # painted hairs show in front of it
    if parted(s):
        for x_ in (-.0050, -.0014, .0014, .0050): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x_ * k, 0, 0), plane_no=(1, 0, 0), dist=1e-6)
        for v in bm.verts: v[lay] = min(v[lay], parting(v.co, mid, k))
    dress.cut(bm, lay); solo(bm); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.normal_update(); rim = [v.co.copy() for v in bm.verts if v.is_boundary]; far = [min((v.co - q).length for q in rim) for v in bm.verts]; tie = Vector((0, mid.y + s["tie"][0] * k, mid.z + s["tie"][1] * k)) if "tie" in s else None; coil = "coil" in s or s.get("rope")
    old = [v.co.copy() for v in bm.verts]
    if "coil" in s: move = crown(old, far, mid, s, k, .90)
    else:
        h = CAP.get(st, .005); move = []; full = room(o, p, k) if not s.get("rope") and not s.get("only") else None; part_ = SLEEK.get(st, .96) * (.86 if p["hair"].get("sheet") else 1)
        for v, a in zip(bm.verts, far):
            if parted(s): a = min(a, max(0, parting(v.co, mid, k)) * 1.6)
            high = (v.co.z - mid.z) / (.075 * k); f = min(1, a / ((.034 if s.get("len", 0) >= .3 else .022) * k)) ** .7
            if parted(s): f = min(1, a / (.032 * k)); f = f * (1.6 - .6 * f)  # rises off the skin gently, so no step ever shows at the temple
            if s.get("only"): f *= min(1, max(0, (high - s["only"] + .1) / .15))
            if s.get("sides"): f *= .45 + .55 * min(1, max(0, high + .2) / .5)
            if full:  # out to where their own outline runs, rising all the way from the hairline
                T = full(v.co) * part_; ramp = min(1, a / (max(.030, T * 1.25))); f = math.sqrt(max(0, 1 - (1 - ramp) ** 2)) if not parted(s) else ramp * (1.6 - .6 * ramp)
                if s.get("tie") and "bun" not in st: pass
                move.append(v.co + v.normal * (max(T, h * k * .5) * f + .0007)); continue
            move.append(v.co + v.normal * (h * k * f + .0007))
    uv = bm.loops.layers.uv.active or bm.loops.layers.uv.new("uv"); val = [(-1., 0.) if coil else (strands(c, mid, s, k, tie), min(1.9, max(-1.9, (c.z - mid.z) * 8))) for c in old]
    for v, c in zip(bm.verts, move): v.co = c
    bm.verts.index_update()
    for f in bm.faces:
        for l in f.loops: l[uv].uv = val[l.vert.index]
    bm.to_mesh(g.data); bm.free(); return g


def mapped(o, p):
    """where hair grows on this one head (features.py): a number for every point, and the points worth keeping"""
    import features, skin
    std = np.load(skin.WORK + "/std.npz")["co"]; V = np.array([v.co[:] for v in o.data.vertices]); sc = body.ids(o, "scalp"); f = p.get("feat") or {}
    L, front = features.head(V, sc, std, f.get("line", "round"), f.get("lop", 0)); b = np.zeros(len(V), bool); b[body.ids(o, "body")] = True; b[body.ids(o, "ears")] = False; 
    # behind the ears and at the nape: a soft line drawn through the skin, not the edge of whichever polygons were marked as scalp
    E = np.array([e.vertices[:] for e in o.data.edges]); E = E[b[E].all(1)]; m = np.zeros(len(V)); m[sc] = 1; deg = np.maximum(1, np.bincount(E.ravel(), minlength=len(V)))
    for _ in range(4): m = .4 * m + .6 * (np.bincount(E[:, 0], m[E[:, 1]], len(V)) + np.bincount(E[:, 1], m[E[:, 0]], len(V))) / deg
    side_ = np.full(len(V), .02); n_ = min(len(V), len(std)); side_[:n_] = features.sideburn(np.nan_to_num(std[:n_]), f.get("line", ""), (p.get("lean") or {}).get("style", 0) > .5); L = np.where(front, L, np.minimum(np.minimum(.02, (m - .5) * .05), side_)); keep = np.flatnonzero(b & (L > -.016)); return L, keep


def whiskers(co, no, std, k, p):
    """a short beard is thickness on the jaw itself, so it has no edge and no seam"""
    if p["beard"] != "short_beard": return co
    import skin
    n = min(len(co), len(std)); Q = np.nan_to_num(std[:n]); f = skin.ss(0, .014, skin.beard(Q)) * (Q[:, 2] > 1.27); full = np.exp(-((Q[:, 2] - 1.300) / .020) ** 2) * np.exp(-(Q[:, 0] / .036) ** 2); co = co.copy(); co[:n] += no[:n] * (f * (.0010 + .0042 * full) * k)[:, None]; return co


def beard(o, J, p): return None  # it grows with the rest of the hair: see whisk


SHELLED = dict(short_beard=(.0046, 1.), goatee=(.0040, 1.), moustache=(.0034, 1.), full_beard=(.0100, 1.))


def whisk(o, k, p, shells):
    """a beard with real depth: coils standing off the jaw, fullest at the chin, thinning to single hairs at its edge"""
    import skin
    std = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]); V = np.array([v.co[:] for v in o.data.vertices]); n = min(len(V), len(std)); D = np.full(len(V), -1.); D[:n] = skin.beard_kind(std[:n], p["beard"]); b = np.zeros(len(V), bool); b[body.ids(o, "body")] = True; b[:n] &= (std[:n, 2] > 1.27) & (std[:n, 2] < 1.41); b[n:] = False
    co, nn, tr, _d, e = patch(o, D, np.flatnonzero(b & (D > -.012)), 0.); ln, _q = SHELLED[p["beard"]]
    if not tr: return
    full = [math.exp(-((c.z - V[554][2] + .030 * k) / (.022 * k)) ** 2) * math.exp(-(c.x / (.036 * k)) ** 2) for c in co]; g = [float(skin.ss(0, .010, np.float64(max(0, a)))) for a in e]
    lift = [a * (.0010 + .0042 * f) * k if p["beard"] == "short_beard" else 0. for a, f in zip(g, full)]  # planes.whiskers has already filled the jaw out by this much
    shells([([c + m * (h + ln * k * a * (.25 + .75 * f) * (.45 + .75 * q) + .0004) for c, m, h, q, f in zip(co, nn, lift, full, g)], w) for a, w in ((.18, .10), (.45, .38), (.75, .66), (1.05, .92))], tr, [.12 + .95 * a for a in g])


from close import HAIRLINE  # where the hair by the face lies on her portrait


def tucked(o, J, p, k, mid, tree, r):
    """a chin-length bob combed from a parting and tucked behind the ears: one body of hair from the parting to its ends, each half one sheet, strand beside strand, so there is never a join between the hair on the head and the hair that hangs.
    By the face it follows the line it takes on the portrait. Over the head it lies on the cap; where the head turns under it lets go, is widest behind the ear, falls and turns in to the neck. Returns points, their numbers and faces with soft normals"""
    import skin; g = cap(o, J, p); g.data.calc_loop_triangles(); T = BVHTree.FromPolygons([v.co.copy() for v in g.data.vertices], [t.vertices[:] for t in g.data.loop_triangles]); bpy.data.objects.remove(g); P, F, U, NN = [], [], [], []; ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1., max(0., (x - a) / (b - a)))); px = p["hair"].get("part", .010) * k
    E = [o.data.vertices[int(i)].co for i in body.ids(o, "ears")]; ear = {sd: [e for e in E if e.x * sd > 0] for sd in (-1, 1)}; low = J["jaw"].z - .004 * k; nc, nr, n1 = 60, 32, 18; std = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]); m_ = min(len(std), len(o.data.vertices)); std = std[:m_]; front_ = std[:, 1] < -.02; bi = np.zeros(m_, bool); bi[[i for i in body.ids(o, "body") if i < m_]] = True; bi &= front_
    def out(u):
        """how far out the hair is that way, from the middle of the head: on the cap, or on the skin where there is none"""
        q = T.ray_cast(mid + u * .3 * k, -u, .3 * k)[0]; h = tree.ray_cast(mid + u * .3 * k, -u, .3 * k)[0]; return max((q - mid).length if q is not None else 0, (h - mid).length + .001 * k if h is not None else 0)
    def spot(x, z): i = np.flatnonzero(bi); i = i[np.argsort((std[i, 0] - x) ** 2 + (std[i, 2] - z) ** 2)[:4]]; return sum((o.data.vertices[int(j)].co for j in i), Vector()) / 4
    for sd in (-1, 1):
        ez = max(e.z for e in ear[sd]); front = min(e.y for e in ear[sd]); back = max(e.y for e in ear[sd]); away = max(abs(e.x) for e in ear[sd]); wob = [r.uniform(0, 6.28) for _ in range(6)]
        over_ear = Vector((sd * (away + .001 * k), front + .20 * (back - front), ez - .013 * k)); rim = [spot(x / 1000, z / 1000) for x, z in HAIRLINE[sd]] + [over_ear]; run = [0.]; [run.append(run[-1] + (b_ - a_).length) for a_, b_ in zip(rim, rim[1:])]
        def edge(t): t *= run[-1]; j = min(len(rim) - 2, max(0, int(np.searchsorted(run, t)) - 1)); return (rim[j].lerp(rim[j + 1], (t - run[j]) / (run[j + 1] - run[j])) - mid).normalized()
        sharp = edge; edge = lambda t: sum((sharp(min(1., max(0., t + q * .035))) for q in (-2, -1, 0, 1, 2)), Vector()).normalized()  # no corner where it turns back over the ear
        f0 = math.atan2(over_ear.x * sd, -(over_ear.y - mid.y))
        for lay in range(2):
            G_ = []
            for i in range(nc):
                a = (i / (nc - 1)) ** .92  # 0 by the face, 1 down the middle of the back
                S_ = (Vector((px, mid.y + (-.070 + .088 * min(1, a / .62)) * k, mid.z + .09 * k)) - mid).normalized(); az = f0 + (math.pi - f0) * ss(0, 1, a) ** .85; M_ = Vector((math.sin(az) * sd, -math.cos(az), (over_ear.z - mid.z) / (.088 * k))).normalized(); ang = S_.angle(M_); by = 1 - ss(0, .42, a); pts = []
                for j in range(n1): t = j / (n1 - 1); u = (S_ * math.sin((1 - t) * ang) + M_ * math.sin(t * ang)) / math.sin(ang); u = (u * (1 - by) + edge(t) * by).normalized(); pts.append(mid + u * (out(u) + .013 * k * ss(.45, 1, t) * ss(.03, .22, a) * (1 - .6 * ss(.55, 1, a))))
                e_ = pts[-1]; tuck = 1 - ss(0, .22, a); go = Vector((0, 1, 0)) * max(0, back - e_.y + .003 * k) * tuck; n2 = nr - n1; L = e_.z - low + (.010 * ss(.3, 1, a) - .0055 * math.sin(a * 17 + wob[0]) - .0050 * math.sin(a * 43 + wob[1]) - .0035 * math.sin(a * 97 + wob[4])) * k; rad = Vector((e_.x, e_.y - mid.y, 0)).normalized()  # set free: round the back of the ear, then down
                for j in range(1, n2 + 1):
                    t = j / n2; q = e_ + go * ss(0, .42, t) + rad * ((.013 * math.sin(math.pi * min(1, t * 1.4)) * ss(0, .1, a)) - (.024 - .006 * ss(.4, 1, a)) * ss(.34, 1.05, t) ** 1.2 - .010 * tuck * ss(0, .35, t) * (1 - ss(.45, .9, t))) * k + Vector((0, 0, -L * t)); at, nn, _i, d_ = tree.find_nearest(q); need = (.0050 + .004 * t) * k
                    if (q - at).dot(nn) < need and d_ < .05: q = at + nn * need
                    pts.append(q)
                G_.append(pts)
            for _ in range(5): G_ = [[(G_[max(0, i - 1)][j] + G_[i][j] * 2 + G_[min(nc - 1, i + 1)][j]) / 4 if 0 < i < nc - 1 else G_[i][j] for j in range(nr)] for i in range(nc)]
            for _ in range(12): G_ = [[c[0]] + [c[j - 1] * .25 + c[j] * .5 + c[j + 1] * .25 for j in range(1, nr - 1)] + [c[-1]] for c in G_]
            def normals(G):
                N_ = []
                for i in range(nc):
                    row = []
                    for j in range(nr): a_, b_ = G[min(nc - 1, i + 1)][j] - G[max(0, i - 1)][j], G[i][min(nr - 1, j + 1)] - G[i][max(0, j - 1)]; n_ = a_.cross(b_); n_ = n_.normalized() if n_.length > 1e-12 else Vector((0, 0, 1)); h = G[i][j] - mid; h.z *= .5 if j < n1 else 0.; row.append(-n_ if n_.dot(h) < 0 else n_)
                    N_.append(row)
                return N_
            N_ = normals(G_)
            for i in range(nc):
                a = i / (nc - 1)
                for j in range(nr): t = j / (nr - 1); q = G_[i][j]; clump = (math.sin(a * 31 + wob[2] + t * 2) + .7 * math.sin(a * 67 + wob[3] - t * 3)) * .0008 * ss(.2, 1, t); up = (.0016 + .0036 * ss(0, .22, t) * (.55 + .45 * ss(0, .10, a)) - .0026 * lay + clump * (1 if not lay else -1) + (.0050 if sd < 0 else .0020) * ss(0, .10, t) * ss(.62, .22, t) * (.35 + .65 * ss(0, .16, a)) * (1 - .8 * ss(.45, .9, a))) * k; at = T.find_nearest(q); low_ = (q - at[0]).dot(at[1]) if at[0] is not None and j < n1 else 0.; G_[i][j] = q + N_[i][j] * (up + max(0., -low_)); at, nn, _i, d_ = tree.find_nearest(G_[i][j]); G_[i][j] = G_[i][j] + nn * max(0., .0017 * k - (G_[i][j] - at).dot(nn)) if j < n1 and at is not None else G_[i][j]  # never under the cap nor the skin: smoothing cuts corners
            for _ in range(3):  # the cap under it has flat sides: smooth over them, off the skin
                G_ = [[(G_[max(0, i - 1)][j] + G_[i][j] * 2 + G_[min(nc - 1, i + 1)][j]) / 4 if 0 < i < nc - 1 else G_[i][j] for j in range(nr)] for i in range(nc)]; G_ = [[c[0]] + [c[j - 1] * .25 + c[j] * .5 + c[j + 1] * .25 for j in range(1, nr - 1)] + [c[-1]] for c in G_]
                for i in range(nc):
                    for j in range(n1): at, nn, _i, d_ = tree.find_nearest(G_[i][j]); G_[i][j] = G_[i][j] + nn * max(0., (.0017 + .0026 * ss(6, 11, j) * ss(14, 3, i)) * k - (G_[i][j] - at).dot(nn)) if at is not None else G_[i][j]  # and clear of the temple and the top of the ear, which came through it
            N_ = normals(G_); b = len(P); top = G_ if not lay else top
            for i in range(nc):
                for j in range(nr): P.append(G_[i][j]); U.append((1.36 + .185 * (i + .37 * lay) / nc, 1.24 * j / (nr - 1)))
            for i in range(nc - 1):
                for j in range(nr - 1):
                    for tri in (((i, j), (i, j + 1), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i + 1, j))):
                        c = [G_[x][y] for x, y in tri]; n_ = (c[1] - c[0]).cross(c[2] - c[0]); tri = tri if n_.dot(N_[i][j]) >= 0 else tri[::-1]; F.append(tuple(b + x * nr + y for x, y in tri)); NN.append([N_[x][y] for x, y in tri])
        loose(o, k, mid, tree, r, sd, top, edge, (P, U, F, NN), ss)
    return P, U, F, NN


def loose(o, k, mid, tree, r, sd, G, edge, out_, ss):
    """the hairs that keep a head of hair from being a cap: short ones growing out of the skin along the hairline and over into the hair, a few down on the forehead, some standing off the crown, thin ones before the ear, and ends that do not all agree.
    Each is a strip half a millimetre wide that comes to a point"""
    P, U, F, NN = out_; nc, nr = len(G), len(G[0])
    def strand(pts, w):
        b = len(P); n = len(pts); u0 = r.uniform(.72, 1.30)
        for i, q in enumerate(pts):
            t = i / (n - 1); d = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]); h = (q - mid); h.z *= .5; h = h.normalized(); s_ = d.cross(h); s_ = s_.normalized() if s_.length > 1e-9 else Vector((1, 0, 0)); half = w * .5 * k * (1 - .80 * t ** 1.6) * (.55 + .45 * ss(0, .12, t))
            P.extend((q - s_ * half, q + s_ * half)); U.extend(((u0, .12 + .86 * t), (u0 + .004, .12 + .86 * t))); nn = (d.normalized().cross(s_)); nn = nn if nn.dot(h) > 0 else -nn
            if i:
                for tri, ns in (((b + 2 * i - 2, b + 2 * i - 1, b + 2 * i + 1), (last, last, nn)), ((b + 2 * i - 2, b + 2 * i + 1, b + 2 * i), (last, nn, nn))):
                    c = [P[x] for x in tri]; ok = (c[1] - c[0]).cross(c[2] - c[0]).dot(nn) >= 0; F.append(tri if ok else tri[::-1]); NN.append(list(ns if ok else ns[::-1]))
            last = nn
    def skin_(u, up):
        h = tree.ray_cast(mid + u * .3 * k, -u, .3 * k)[0]; return (h if h is not None else mid + u * .09 * k) + u * up * k
    into = lambda t: (G[max(1, int(nc * .16))][min(17, int(round(t * 17)))] - mid).normalized()
    for n in range(90):  # along the hairline
        t = r.random() ** 1.35 * .60; e = edge(t); back = into(t); wide = max(.01, e.angle(back)); f0 = -r.uniform(.0002, .0014 if n % 4 else .0026) / (.09 * wide); f1 = r.uniform(.008, .020) / (.09 * wide); go = r.uniform(.05, .22); lift = r.uniform(.0008, .0030); pts = []
        for i in range(7): q = i / 6; f = f0 + (f1 - f0) * q ** .85; e_ = edge(min(1, t + go * q ** 1.4)); b_ = into(min(1, t + go * q ** 1.4)); u = (e_ + (b_ - e_) * f).normalized(); pts.append(skin_(u, .0003 + (.0040 + lift) * ss(0, .75, q)))
        strand(pts, r.uniform(.00022, .00040))
    for n in range(0):  # short ones that fall forward on to the forehead beside the parting
        t = r.random() * .30; ln = r.uniform(.006, .014) / .09; dt = r.uniform(-.02, .10); pts = []
        for i in range(6): q = i / 5; e_ = edge(max(0, t + dt * q)); b_ = into(max(0, t + dt * q)); a_ = (e_ - b_).normalized(); pts.append(skin_((e_ - a_ * .035 + a_ * (.035 + ln) * q).normalized(), .0040 * (1 - q) ** 1.5 + .0007))
        strand(pts, r.uniform(.00030, .00045))
    for n in range(26):  # standing off the crown
        i = r.uniform(.04, .85) * (nc - 1); j0 = r.randrange(0, 7); ln = r.randrange(6, 12); di = r.uniform(-3, 5); hi = r.uniform(.0015, .0065); pts = []
        for m in range(8): q = m / 7; j = min(nr - 1, int(j0 + ln * q)); c = G[int(min(nc - 1, max(0, i + di * q)))][j]; pts.append(c + (c - mid).normalized() * (.0012 + hi * math.sin(math.pi * min(1, q * 1.05) ** .8)) * k)
        strand(pts, r.uniform(.00030, .00045))
    for n in range(12):  # thin ones before the ear
        e = edge(r.uniform(.70, .84)); ln = r.uniform(.016, .034) / .09; back = r.uniform(.0, .10); pts = []
        for i in range(7): q = i / 6; u = (e + Vector((0, back * q, -ln * q))).normalized(); pts.append(skin_(u, .0008 + .0022 * (1 - q)))
        strand(pts, r.uniform(.00030, .00050))
    for n in range(74):  # ends
        i = int(r.random() * (nc - 1)); m = r.randrange(5, 9); a_, b_ = G[i][nr - m], G[i][nr - 1]; d = (b_ - a_); c0 = Vector((a_.x, a_.y - mid.y, 0)).normalized(); side = Vector((-c0.y, c0.x, 0)); fan = (c0 * r.uniform(-.10, .55) + side * r.uniform(-.40, .40)); ln = r.uniform(.75, 1.30); pts = []
        for h in range(7): q = h / 6; pts.append(a_ + d * q * ln + fan * d.length * ss(.15, 1.1, q) * .75 + c0 * .0008 * k)
        strand(pts, r.uniform(.00040, .00080))


def _tris(me): me.calc_loop_triangles(); return me.loop_triangles


def grow(o, J, p, cloth=()):
    st = kind(p); s = S.get(st); r = random.Random(p["seed"] * 3 + 2)
    if not s and p["beard"] not in SHELLED: return None
    s = s or {}
    k = (J["head-2"].z - J["head"].z) / .133; me = o.data; V = [v.co.copy() for v in me.vertices]; L_, keep_ = mapped(o, p); sc = set(int(i) for i in keep_); old = set(int(i) for i in body.ids(o, "scalp")); T = [t.vertices[:] for t in _tris(me) if all(v in sc for v in t.vertices)]; skin = set(int(i) for i in body.ids(o, "body")) - set(int(i) for i in body.ids(o, "ears")); vv, ff = list(V), [t.vertices[:] for t in _tris(me) if all(v in skin for v in t.vertices)]; head = BVHTree.FromPolygons(vv, ff)
    for c in cloth: n = len(vv); vv += [v.co.copy() for v in c.data.vertices]; ff += [[i + n for i in t.vertices] for t in _tris(c.data)]
    tree = BVHTree.FromPolygons(vv, ff); mid = Vector((0, J["head"].y + .012 * k, J["head"].z + .062 * k)); eye = J["l-eye"]; down = Vector((0, 0, -1)); part = None if s.get("part") is None else s["part"] * r.choice((-1, 1)) * k; tie = Vector((0, mid.y + s["tie"][0] * k, mid.z + s["tie"][1] * k)) if "tie" in s else None
    if tie:  # tied against this skull, not where an average one would be
        q, m, _i, _d = head.ray_cast(tie + (tie - mid).normalized() * .15, (mid - tie).normalized(), .4); tie = q + m * .004 * k if q else tie
    cutz = {"jaw": J["jaw"].z - .010 * k, "shoulder": J["l-shoulder"].z - .015, None: -9}[s.get("cut")]; P, F, U, NN = [], [], [], []

    def wedge(path, nor, width, end, tone, ridge=.24, flat=1., open_=3.4):
        b, n, sides = len(P), len(path), []
        for i, (x, m) in enumerate(zip(path, nor)):
            f = i / (n - 1); d = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized(); a = d.cross(m); a = a.normalized() if a.length > 1e-6 else Vector((1, 0, 0)); w = width / 2 * (.10 + .90 * min(1, f * open_) ** .7) * (1 - (1 - end) * max(0, (f - .35) / .65) ** 1.5)
            sides.append([(m + a * e * (.30 + ridge) * flat).normalized() for e in (-1, 1)])
            for e in (-1, 1): P.append(x + a * w * e); U.append((max(.30, tone + .20 * e), f * .9 if i < n - 1 else 1.25))  # past 1 the shader cuts every few hairs at their own length
        for i in range(n - 1):  # one ribbon, rounded by its light
            j = b + i * 2; F.append((j, j + 1, j + 3, j + 2)); NN.append([sides[i][0], sides[i][1], sides[i + 1][1], sides[i + 1][0]])

    def rope(path, rad, tone, sides_=5, plait=0.):
        """round all the way, with the small swellings a real loc or plait has. plait: how far each bulge swings from side to side"""
        b, n, m_ = len(P), len(path), sides_; q = r.uniform(0, 1); no = []; a = None
        for i, x in enumerate(path):
            d = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized(); a = (a - d * a.dot(d)).normalized() if a is not None and (a - d * a.dot(d)).length > .1 else d.orthogonal().normalized(); c = d.cross(a); end = 1.10 if i == 0 else .55 if i == n - 1 else 1
            w = rad * end * ((1.12 if i % 2 else .86) if plait else (.90 + .22 * r.random())); o_ = c * rad * plait * (1 if i % 2 else -1) * (0 if i in (0, n - 1) else 1)
            for j in range(m_): t = (j + q) * 6.2832 / m_; v = a * math.cos(t) + c * math.sin(t); P.append(x + o_ + v * w); no.append(v); U.append((max(.3, tone * ((1.25 if i % 2 else .72) if plait else .92 + .16 * (j % 2))), i / (n - 1)))
        for i in range(n - 1):
            for j in range(m_): f = (i * m_ + j, i * m_ + (j + 1) % m_, (i + 1) * m_ + (j + 1) % m_, (i + 1) * m_ + j); F.append(tuple(b + q_ for q_ in f)); NN.append([no[q_] for q_ in f])
        if not plait:  # a loc ends in a rounded tip, not a lid
            x = path[-1]; d = (path[-1] - path[-2]).normalized(); c = d.cross(a)
            for g_, w_ in ((.30, .46), (.48, .20)):
                e_ = len(P) - m_
                for j in range(m_): t = (j + q) * 6.2832 / m_; v = a * math.cos(t) + c * math.sin(t); P.append(x + d * rad * g_ * 1.6 + v * rad * w_); no.append((v * w_ + d * g_ * 1.4).normalized()); U.append((max(.3, tone), 1.))
                for j in range(m_): F.append((e_ + j, e_ + (j + 1) % m_, e_ + m_ + (j + 1) % m_, e_ + m_ + j)); NN.append([no[i_ - b] for i_ in F[-1]])
            F.append(tuple(len(P) - m_ + j for j in range(m_))); NN.append([d] * m_); return
        F.append(tuple(b + (n - 1) * m_ + j for j in range(m_))); NN.append([(path[-1] - path[-2]).normalized()] * m_)

    def shells(layers, tris, dens):
        """soft hair: thin layers over each other, each with fewer coils left in it, so the edge is made of hair and not of a polygon. All one piece."""
        first = len(P)
        for q, (co, f) in enumerate(layers):
            b = len(P); P.extend(co); U.extend((-max(.02, min(1, a)), f) for a in dens); nn = [Vector() for _ in co]
            for t in tris: c = (co[t[1]] - co[t[0]]).cross(co[t[2]] - co[t[0]]); nn[t[0]] += c; nn[t[1]] += c; nn[t[2]] += c
            nn = [v.normalized() if v.length > 1e-12 else Vector((0, 0, 1)) for v in nn]; F.extend(tuple(b + i for i in t) for t in tris); NN.extend([nn[i] for i in t] for t in tris)
            if q: F.append((first, b, b + 1)); NN.append([nn[0]] * 3)

    from mathutils.kdtree import KDTree as KD_
    kd_ = KD_(max(1, len(keep_))); [kd_.insert(V[int(i)], int(i)) for i in keep_]; kd_.balance(); own_l = lambda x: float(L_[kd_.find(x)[1]])

    def finish():
        if p["beard"] in SHELLED: whisk(o, k, p, shells)
        if not F: return None
        m = bpy.data.meshes.new("hair"); m.from_pydata(P, [], F); g = m.attributes.new("cn", "FLOAT_VECTOR", "CORNER"); g.data.foreach_set("vector", np.array([v[:] for q in NN for v in q], "f").ravel()); u = m.uv_layers.new(name="uv"); u.data.foreach_set("uv", np.array([U[l.vertex_index] for l in m.loops], "f").ravel()); g = bpy.data.objects.new("hair", m); bpy.context.collection.objects.link(g); return g

    if not s: return finish()
    if "coil" in s:
        co, nn, tr, d, _l = patch(o, L_, keep_, .0008, one=True); ln = s["coil"] * k
        if ln < .01: shells([([c + n * ln * f for c, n in zip(co, nn)], f) for f in (.25, .6, 1)], tr, [min(1, .25 + a / (.012 * k)) for a in d])
        else: shells([(crown(co, d, mid, s, k, a), f) for a, f in ((.94, .22), (1.0, .46), (1.07, .72), (1.15, .95))], tr, [min(1, .45 + a / (.010 * k)) for a in d])
        return finish()
    if "rows" in s:
        from mathutils.kdtree import KDTree
        KD = KDTree(len(keep_)); [KD.insert(V[int(i)], int(i)) for i in keep_]; KD.balance(); n_ = s["rows"]
        def on(u): q, m, _i, _d = head.ray_cast(mid + u * .3 * k, -u, .4); return (q, m, L_[KD.find(q)[1]]) if q else None
        def cane(path, rad, a_=None):
            """one braid lying in the scalp: a low arch over the row, wider where each strand comes over. The strands themselves are drawn on it (folk.glsl.ts reads vU.x past 1.6 as across the braid, vU.y as along it)"""
            b, n, z_ = len(P), len(path), []
            for i, (q, m) in enumerate(path):
                d = (path[min(i + 1, n - 1)][0] - path[max(i - 1, 0)][0]).normalized(); c = d.cross(m).normalized(); m = c.cross(d).normalized(); w = (rad if a_ is None else a_[i]) * min(1, .24 + .76 * (i / 6) ** .8) * (1 if n - i > 3 else .55 + .15 * (n - i)); o_ = c * w * .13 * (1 if i % 2 else -1) * (0 if i in (0, n - 1) else 1)
                for t in (-1.75, -.85, 0, .85, 1.75): s_ = math.sin(t); P.append(q + o_ + c * w * s_ + m * w * (.95 * math.cos(t) - .12)); z_.append((c * s_ + m * math.cos(t)).normalized()); U.append((1.8 + .19 * s_, -1.9 + i / 32))
            for i in range(n - 1):
                for j in range(4): f = (i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5); F.append(tuple(b + v for v in f)); NN.append([z_[v] for v in f])
            return
            for h_ in (0, 1):
                pp = []
                for i, (q, m) in enumerate(path): d = (path[min(i + 1, len(path) - 1)][0] - path[max(i - 1, 0)][0]).normalized(); c = d.cross(m).normalized() * (1 if h_ else -1); pp.append(q + c * rad * (.62 if (i + h_) % 2 else .30) + m * rad * (.25 if (i + h_) % 2 else .75))
                rope(pp, rad * .80, r.uniform(.92, 1.08), 4)
        if tie:  # every row runs from the hairline straight to where the hair is tied, the whole way round. They stand as far apart as real ones, measured where each pair is widest, so there is never a bare wedge between two of them
            B = (tie - mid).normalized(); e_ = Vector((0, 0, 1)); e_ = (e_ - B * e_.dot(B)).normalized(); g_ = B.cross(e_); R_ = .086 * k; gap = .0146 * k; at_ = lambda h, a: B * math.cos(a) + (e_ * math.cos(h) + g_ * math.sin(h)) * math.sin(a)
            def edge_(h):
                far_ = 0
                for a in range(14, 176, 2):
                    z = on(at_(h, math.radians(a)))
                    if z is not None and z[2] > .0006 and KD.find(z[0])[2] < .024: far_ = a  # the shoulder is not the head
                    elif far_ and a - far_ > 6: break
                return far_
            ring = [edge_(math.radians(q)) for q in range(0, 360, 4)]; ring = [sorted(ring[(i + j) % 90] for j in (-1, 0, 1))[1] for i in range(90)]; ring = [(ring[i - 1] + 2 * ring[i] + ring[(i + 1) % 90]) / 4 for i in range(90)]; wide_ = lambda h: (lambda a: 1. if a > 90 else max(.35, math.sin(math.radians(a))))(ring[int(h / 6.28319 * 90) % 90])
            hs, h = [], 0.
            while h < 6.28319: hs.append(h); h += gap / (R_ * wide_(h))
            fit_ = 6.28319 / h
            for h in (q * fit_ for q in hs):
                a0 = math.radians(ring[int(h / 6.28319 * 90) % 90]); step_ = gap * fit_ / (R_ * wide_(h)); path, rads, last = [], [], None
                if a0 < .3: continue
                for w in range(261):
                    a = a0 + (.04 - a0) * w / 260; z = on(at_(h, a))
                    if z is None or KD.find(z[0])[2] > .024 or (last is not None and (z[0] - last).length < .0048 * k): continue
                    last = z[0]; path.append((z[0] + z[1] * .0010 * k, z[1])); rads.append(max(.0026 * k, min(.0074 * k, .51 * step_ * R_ * math.sin(a))))
                if len(path) > 4: cane(path, 0, rads)
        for i in range(0 if tie else n_):  # each row starts at the hairline and runs back over the head: the middle ones over the top, the outer ones above the ear and down to the nape
            f = i / (n_ - 1) * 2 - 1; az = f * 1.42; A = None
            for e in range(76, -30, -2):  # down from the top until the hair stops
                el = math.radians(e); u = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))); z = on(u)
                if z is None or (A is None and z[2] < .0004): continue
                if z[2] < .0004: break
                A = u
            if A is None: continue
            B = (tie - mid).normalized() + Vector((f * .30, 0, 0)) if tie else Vector((f * .62, .80, -.52)); B.normalize(); la = f * 1.50; M = Vector((math.sin(la), .12 + .10 * abs(f), math.cos(la) + .10 * abs(f))).normalized(); C = M * 2 - (A + B) / 2; path = []; last = None
            for w in range(241):
                w /= 240; z = on((A * (1 - w) ** 2 + C * 2 * w * (1 - w) + B * w * w).normalized())
                if z is None: continue
                if z[2] < .0002:
                    if len(path) > 6 and w > .6: break
                    continue
                if last is not None and (z[0] - last).length < .0048 * k: continue
                last = z[0]; path.append((z[0] + z[1] * .0012 * k, z[1]))
            if len(path) > 4: cane(path, .0070 * k)
        if tie:  # and one real three-strand plait from there
            q = tie + (tie - mid).normalized() * .008; d = Vector((0, .7, -.7)); path = [q.copy()]; st_ = .0065 * k
            for i in range(int(s["plait"] / .0065)):
                d = (d + down * .28).normalized(); q = q + d * st_; at, nn, _i, dist = tree.find_nearest(q)
                if (q - at).dot(nn) < 0 or dist < .016: q = at + nn * .016
                path.append(q.copy())
            nn_ = len(path); X = Vector((1, 0, 0))
            for a in range(3):
                pp = []
                for i, c in enumerate(path): d = (path[min(i + 1, nn_ - 1)] - path[max(i - 1, 0)]).normalized(); y = d.cross(X).normalized(); w = i * .92 + a * 2.0944; z = (1 - .45 * i / nn_) * k; pp.append(c + X * math.sin(w) * .0105 * z + y * math.sin(2 * w) * .0050 * z)
                rope(pp, .0074 * k, r.uniform(.92, 1.08), 5)
            rope([tie - (tie - mid).normalized() * .004, tie + (tie - mid).normalized() * .004, tie + (tie - mid).normalized() * .012], .015 * k, .6, 8); rope(path[-3:], .009 * k, .5, 6)
        return finish()

    if s.get("tousle"):  # thick clumps, each a rounded lock that rises out of the mass, bends and ends in a point. Neighbours lean nearly the same way, so it falls together the way hair does
        full = room(o, p, k); inn = SLEEK["tousled"]; area = [((V[b] - V[a]).cross(V[c] - V[a])).length for a, b, c in T]; got, sd_ = [], p["seed"] % 100; rim_ = [i for i in keep_ if abs(L_[int(i)]) < .0025]; kr = KD_(max(1, len(rim_))); [kr.insert(V[int(i)], j) for j, i in enumerate(rim_)]; kr.balance()
        flow = lambda q: Vector((.55 * math.sin(q.z * 31 / k + sd_) + .45 * math.sin(q.x * 38 / k + q.y * 17 / k + 1.3), .30 + .55 * math.sin(q.x * 27 / k + 2.1 + sd_) , .25 * math.sin(q.y * 29 / k + q.x * 21 / k)))
        def lock(path, nor, width, thick, tone):
            b, n = len(P), len(path)
            for i, (x, m) in enumerate(zip(path, nor)):
                f = i / (n - 1); d = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized(); a = d.cross(m).normalized(); m = a.cross(d).normalized(); w = width / 2 * (.45 + .55 * min(1, f * 3)) * max(.02, 1 - max(0, (f - .30) / .70) ** 1.6)
                for t in (-1.45, -.75, 0, .75, 1.45): P.append(x + a * math.sin(t) * w + m * math.cos(t) * thick * w / (width / 2)); U.append((max(.30, tone + .22 * math.sin(t)), f * .9 if i < n - 1 else 1.22))
            for i in range(n - 1):
                for j in range(4):
                    q = (b + i * 5 + j, b + i * 5 + j + 1, b + i * 5 + j + 6, b + i * 5 + j + 5); F.append(q)
            for i in range(n - 1):
                for j in range(4):
                    z = []
                    for ii, jj in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)): t = (-1.45, -.75, 0, .75, 1.45)[jj]; d = (path[min(ii + 1, n - 1)] - path[max(ii - 1, 0)]).normalized(); a = d.cross(nor[ii]).normalized(); m = a.cross(d).normalized(); z.append((a * math.sin(t) * .8 + m * math.cos(t)).normalized())
                    NN.append(z)
        for a, b, c in r.choices(T, area, k=16000):
            u, v = sorted((r.random(), r.random())); x = V[a] * u + V[b] * (v - u) + V[c] * (1 - v); rl = L_[a] * u + L_[b] * (v - u) + L_[c] * (1 - v); high = (x.z - mid.z) / (.075 * k)
            if rl < .0015 or high < .16 or any((x - y).length < (.0064 if high > .45 else .0072) * k for y in got): continue
            got.append(x)
        for x in got:
            m = head.find_nearest(x)[1]; high = min(1.2, (x.z - mid.z) / (.075 * k)); front = (mid.y - x.y) / (.09 * k); full_ = full(x); base = full_ * inn; L = (.036 + .036 * max(0, high)) * k * r.uniform(.75, 1.25); n = 6; q = x + m * base * .5; w_ = flow(x); path, nor = [], []; rl = own_l(x)
            comb = Vector((.35 * math.copysign(min(1, abs(x.x) / (.03 * k)), x.x), .30 - 1.05 * max(0, front) * max(0, high), .10 + .55 * max(0, high) - (0 if high > .3 else .9 * (.3 - high)))) + w_ * (.80 if high > .3 else .35)
            edge_ = min(1, rl / .018); lift_ = r.random(); falls = front > .45 and high > .25 and rl < .024 and r.random() < .62  # along the front some fall forward over the hairline, each its own way; the rest stand up behind them
            if falls: comb = Vector((.55 * math.copysign(1, x.x) * r.uniform(-.35, 1.0) + r.uniform(-.25, .25), -1.0, -.75)); L = min(L, (rl + r.uniform(.004, .013)) * k * 1.25 + .010 * k)
            for i in range(n):
                f = i / (n - 1); at, nn, _i, dist = head.find_nearest(q); T_ = full(at) * inn; e_ = min(1, kr.find(at)[2] / max(.030, T_ * 1.25)); up_ = math.sqrt(max(0, 1 - (1 - e_) ** 2)); want = T_ * up_ + (-.0020 + (.0050 + .0060 * lift_) * math.sin(min(1, f * 1.4) * 1.5708) * (.35 + .65 * up_)) * k; want = min(want, (.0105 + .004 * lift_) * k * (1 - .62 * f)) if falls and i > n // 2 and own_l(at) < .004 else want; path.append(at + nn * want); nor.append(nn.copy()); d = comb + Vector((0, 0, -.55 * f)); d = (d - nn * d.dot(nn)); d = d.normalized() if d.length > 1e-6 else down.copy(); q = at + d * (L / (n - 1))
            for _ in range(2): path = [path[0]] + [path[i - 1] * .25 + path[i] * .5 + path[i + 1] * .25 for i in range(1, n - 1)] + [path[-1]]
            path[-1] = path[-1] + nor[-1] * r.uniform(-.003, .003) * k; lock(path, nor, r.uniform(.006, .013) * k, r.uniform(.0016, .0030) * k, r.uniform(.50, .74))
        return finish()
    # roots: evenly spread, so there is never a bald patch or a clump
    area = [((V[b] - V[a]).cross(V[c] - V[a])).length for a, b, c in T]; own = {}; roots, grid, gap = [], {}, s["gap"] * (1 if s.get("rope") or s.get("ball") else .42 if 0 < s.get("len", 0) < .1 and not s.get("tie") else .42) * k * (1.12 - .12 * p["hair"]["thick"])
    for a, b, c in r.choices(T, area, k=26000):
        u, v = sorted((r.random(), r.random())); x = V[a] * u + V[b] * (v - u) + V[c] * (1 - v); g = tuple(int(q // gap) for q in x)
        if any((x - y).length < gap for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for y in grid.get((g[0] + dx, g[1] + dy, g[2] + dz), ())): continue
        rl = L_[a] * u + L_[b] * (v - u) + L_[c] * (1 - v)
        if rl < .0012: continue
        grid.setdefault(g, []).append(x); roots.append(x); own[tuple(x)] = rl
    if tie:  # hair that is pulled back runs in one piece from the hairline to the tie
        count = {}
        for t in (q for q in T if all(i in old for i in q)):
            for a, b in ((0, 1), (1, 2), (2, 0)): e = tuple(sorted((t[a], t[b]))); count[e] = count.get(e, 0) + 1
        rim = [V[i] for e, c in count.items() if c == 1 for i in e]; far = lambda x: min((x - q).length_squared for q in rim) ** .5
        roots = [x for x in roots if (own[tuple(x)] < .011 if own[tuple(x)] < .0199 else far(x) < .013 * k) or (part is not None and abs(x.x - part) < .010 * k and x.z > mid.z and x.y < mid.y + .02)]
    if s.get("puff") or parted(s): roots = []  # sleek: one smooth body of hair, no loose ribbons on it
    if p["hair"].get("sheet"): P_, U_, F_, N_ = tucked(o, J, p, k, mid, tree, r); P += P_; U += U_; F += F_; NN += N_; return finish()
    roots.sort(key=lambda x: x.z)
    framing = set()
    if s.get("rope"):  # a few thin ones fall loose at the temples; everything else is swept back off the face
        for sd, at_y, at_z in ((-1, -.058, .034), (-1, -.040, .022), (1, -.056, .036), (1, -.038, .018)): framing.add(id(min(roots, key=lambda x: (x - Vector((sd * .062 * k, mid.y + at_y * k, mid.z + at_z * k))).length)))
    for x in roots:
        m = head.find_nearest(x)[1]; high = (x.z - mid.z) / (.075 * k); front = (mid.y - x.y) / (.09 * k)
        if s.get("only") and high < s["only"] + r.uniform(-.05, .05): continue
        if s.get("bare") and high > .15 and front > 1 - s["bare"] - .9 * r.random(): continue
        tone = r.uniform(.84, 1.18); up = min(1, max(0, (high + .6) / 1.5)); rise = s["rise"] * k * (.35 + .75 * up) * r.uniform(.82, 1.15); L = s.get("len", 0) * k * (r.uniform(.88, 1.10) if s.get("len", 0) >= .1 else r.uniform(.85, 1.35)); fr = s.get("fringe") and front > .40 and abs(x.x) < .059 * k and high > .15
        burn = not s.get("rope") and not tie and not fr and high < .10 and abs(x.x) > .045 * k and x.y < J["head"].y - .022 * k; L = .022 * k * r.uniform(.8, 1.2) if burn and L >= .2 * k else L * (.55 if burn else 1)  # in front of the ear hair lies down and back, close to the face; long hair leaves only a few fine wisps there
        if fr: continue  # a fringe is one curtain: see below
        if burn: continue  # the sideburn is fine painted hair on a close base: a lock there is a flake stuck to the cheek
        trim = s.get("len", 0) < .1 and not s.get("rope") and not tie and not fr and not s.get("stand") and not s.get("ball")
        if trim and high < .16 and st != "pixie" and st != "receding": continue  # cut close at the sides and the nape: only the combed base shows
        if trim: L *= 1.45 if high > .4 else 1.2
        swept = L > .30 * k and not s.get("rope") and not tie and not fr and x.y < J["head"].y - .010 * k and high < .75  # long hair by the face is tucked back over the ear, never a flat ribbon across the cheek
        if s.get("sides") and high < .35: L *= s["sides"] + (1 - s["sides"]) * max(0, high) / .35
        if s.get("cut") == "shoulder" and p["hair"]["style"] == "mullet" and front < -.1 and high < .5: L = .3 * k
        side = 1 if x.x > (part or 0) else -1
        if s.get("ball"):
            d = (x - mid).normalized(); q = x + d * (L * r.uniform(.80, 1.04)); a = d.orthogonal().normalized(); c = d.cross(a); b = len(P); w = s["wide"] * k * .62; t0 = r.uniform(0, 6); P.append(q + d * w * .5); U.append((tone * 1.1, .8))
            for j in range(5): t = t0 + j * 1.2566; P.append(q + (a * math.cos(t) + c * math.sin(t)) * w * r.uniform(.8, 1.2) - d * w * r.uniform(.2, .6)); U.append((tone * .75, .3))
            for j in range(5): f = (b, b + 1 + j, b + 1 + (j + 1) % 5); F.append(f); NN.append([((P[f[1]] + P[f[2]] + P[b]) / 3 - q + d * w).normalized()] * 3)
            continue
        if tie: L = (tie - x).length * 1.28
        if fr: L = .3 * k; tone = 1 + (tone - 1) * .22; rise = s["rise"] * k * .9 + (round((x.x / k + .06) / .0062) % 3) * .0023 * k  # each lock of a fringe lies clear of the one beside it
        if s.get("rope"):  # locs: each from its own small section, up off the scalp first, then over and down, no two alike
            rad = s["wide"] * k / 2 * r.uniform(.80, 1.22); base = CAP.get(st, .004) * k * min(1, max(.25, up * 1.3)); layer = base * .8 + rad * r.choice((.7, 1.3, 1.9)) * (.5 + .5 * up); frame = id(x) in framing
            comb = Vector((side * (.10 if high > .3 else .04), 1.0 if front > -.5 else .45, .16 if high > .5 else -.22)) if not frame else Vector((side * .55, -.05, -.8)); st = .0185 * k; rad *= .72 if frame else 1; q = x.copy(); path = [q - m * rad * 1.1]; free = False; bend = r.uniform(.12, .34); phase = r.uniform(0, 6.3); walked = 0
            for i in range(max(5, round(L * r.uniform(.80, 1.12) / st))):
                at, nn, _i, dist = tree.find_nearest(q)
                if i == 0: d = (nn * .9 + comb * .5).normalized()  # up out of its own section first
                elif not free: c1 = comb + down * ((.25 + .9 * max(0, .35 - nn.z)) if frame or q.y > mid.y else .10); d = (c1 - nn * c1.dot(nn)).normalized()
                else: d = (d * .35 + down + Vector((math.sin(phase + i * .8), math.cos(phase + i * .7), 0)) * abs(bend)).normalized()
                if not free and nn.z < .12 and (frame or q.y > J["head"].y + .040 * k): free = True
                q = q + d * st; at, nn, _i, dist = tree.find_nearest(q); lift = layer * min(1, (i + 1) / 2)
                if not free or (q - at).dot(nn) < 0 or dist < lift: q = at + nn * lift
                path.append(q.copy())
            rope(path, rad, tone); continue
        n = max(3, min(11, round(L / (.034 * k)) + 2)) if not s.get("stand") else 3; step = L / n; path, nor, q, free = [x + m * (.0005 if L < .2 * k or tie or fr else -.001)], [m], x.copy(), False; ph = r.uniform(0, 6.3); was_ = None; cz = cutz + r.uniform(-.004, .004) * k; done = False
        cb, cu, co = s.get("comb", (0, 0, 0)); edge = max(0., 1 - own[tuple(x)] / .019) if own[tuple(x)] < .0199 and x.y < mid.y - .03 * k and not fr else 0.
        if edge and cb >= 0: cb, cu, co = cb + 1.1 * edge, cu + .35 * edge, co * (1 - .45 * edge)  # hair at the very front is swept up and off the face, never across it
        if burn: cb, cu, co = .55, -.75, 0; rise *= .35
        if swept: s_ = min(1, max(0, (J["head"].y - .010 * k - x.y) / (.045 * k))) * min(1, max(0, (.75 - high) / .30)); cb, cu, co = cb + (1.9 - cb) * s_, cu + (.10 - cu) * s_, co + (.10 - co) * s_  # by degrees, so locks lie beside each other and never across
        sway = Vector((r.gauss(0, .035), r.gauss(0, .035), r.gauss(0, .02)))
        for i in range(1, n + 1):
            f = i / n; at, nn, _i, dist = tree.find_nearest(q)
            if s.get("stand"): d = (m + Vector((0, -.1, .25)) + sway).normalized()
            elif tie: d = tie - q
            elif fr: d = Vector((x.x * 2.2, -.6, -1.0))
            else: d = Vector((side * co * (1 - .88 * min(1, max(0, (nn.y - .05) / .45))) * (1 if part is not None else math.copysign(min(1, abs(x.x) / (.04 * k)), x.x) * side), cb, cu - .30 - .5 * f)) + sway
            if not free and not s.get("stand"): d = d - nn * d.dot(nn)
            if not tie and not fr and L > .1 * k and (nn.z < .12 or free) and (free or not swept or q.y > J["head"].y + .006 * k): free = True; d = (nor[-1] * .02 + down + sway * .3)
            d = d.normalized() if d.length > 1e-6 else down.copy()
            if was_ is not None and L > .1 * k and not tie and not fr: d = (was_ * .36 + d * .64).normalized()  # long hair turns a corner slowly
            was_ = d; q = q + d * step; at, nn, _i, dist = tree.find_nearest(q); h = rise * (math.sin(min(1, f * 1.35) * 1.5708)) if not tie else rise * (.25 + .75 * math.sin(f * 3.1416))
            inside = (q - at).dot(nn) < 0
            if s.get("stand"): pass
            elif not free: q = at + nn * h
            elif inside or dist < h: q = at + nn * h
            if s.get("wave") and free: q = q + Vector((math.sin(ph + i * 1.35), math.cos(ph + i * 1.35), 0)) * s["wave"] * k * min(1, f * 1.5)
            stop = eye.z + .0225 * k + .0015 * math.sin(x.x * 400) if fr else cz
            if q.z < stop and not tie:
                a = path[-1]; t = (a.z - stop) / max(1e-6, a.z - q.z); q = a + (q - a) * max(.05, min(1, t)); done = True
            path.append(q.copy()); nor.append((nor[-1] * .35 + (nn if dist < .06 else nor[-1]) * .65).normalized())
            if done or (tie and (tie - q).length < step * .6): break
        if len(path) < 3: path.insert(1, (path[0] + path[1]) / 2); nor.insert(1, nor[0])
        if len(path) > 4 and not tie:  # hair bends, it never folds
            for _ in range(2): path = [path[0]] + [path[i - 1] * .25 + path[i] * .5 + path[i + 1] * .25 for i in range(1, len(path) - 1)] + [path[-1]]
            for i in range(2, len(path)):
                for _ in range(2):  # over the shoulders it lies on the shirt, whole locks and not only their middles
                    at, nn, _i, _d = tree.find_nearest(path[i]); gap_ = (path[i] - at).dot(nn); need = max(rise * .5, .0085 * k) if path[i].z < J["neck"].z + .02 * k else rise * .5
                    if _d < .04 and gap_ < need: path[i] = path[i] + nn * (need - gap_)
        short = trim  # short hair is one combed mass: every lock lit like a tile of its own reads as scales
        wedge(path, nor, s["wide"] * (.21 if short else .30) * k * r.choice((.45, .7, .9, 1.1, 1.35)), .82 if (s.get("cut") or fr or tie) else .05 if short else .10, 1 + (tone - 1) * (.25 if short else .7 if L > .2 * k else 1), .16 if fr or s.get("cut") else .09 if tie else .12 if short else .22, .26 if short else .42 if L > .2 * k and not tie else 1)
    if s.get("fringe"):  # one curtain of hair from the crown down to the brows, strand beside strand, so there is nothing to overlap
        nc, nr = 43, 14; low = eye.z + .0215 * k
        for lay, (more, off) in enumerate(((.0016, 0.), (.0040, .37))):
            G_, M_ = [], []
            for i in range(nc):
                u = 2 * i / (nc - 1) - 1; q = Vector((u * .069 * k, mid.y - .030 * k, mid.z + .110 * k)); at, nn, _i, dist = tree.find_nearest(q); edge_ = 1 - abs(u) ** 6; stop = low + (.0012 * math.sin(i * 1.9 + off * 9) + .0010 * math.sin(i * 4.3) + .0010 * abs(u) ** 3 - .0018 * lay) * k; hh = (CAP.get(st, .0085) + more) * k * (.30 + .70 * edge_); q = at + nn * hh; pa, na = [q.copy()], [nn.copy()]
                for j in range(60):
                    d = Vector((u * .24, -.75, -1.0)); d = (d - nn * min(0., d.dot(nn))).normalized() if False else (d - nn * d.dot(nn)); d = d.normalized() if d.length > 1e-6 else down.copy(); q = q + d * .005 * k; at, nn, _i, dist = tree.find_nearest(q); q = at + nn * hh; pa.append(q.copy()); na.append((na[-1] * .6 + nn * .4).normalized())
                    if q.z < stop: break
                run = [0.]; [run.append(run[-1] + (b - a).length) for a, b in zip(pa, pa[1:])]; T_ = [run[-1] * j / (nr - 1) for j in range(nr)]; c_, m_ = [], []
                for t in T_:
                    j = min(len(run) - 2, max(0, int(np.searchsorted(run, t)) - 1)); w = (t - run[j]) / max(1e-9, run[j + 1] - run[j]); c_.append(pa[j].lerp(pa[j + 1], w)); m_.append(na[j].lerp(na[j + 1], w).normalized())
                G_.append(c_); M_.append(m_)
            for _ in range(3): G_ = [[(G_[max(0, i - 1)][j] + G_[i][j] * 2 + G_[min(nc - 1, i + 1)][j]) / 4 if 0 < i < nc - 1 else G_[i][j] for j in range(nr)] for i in range(nc)]
            b = len(P)
            for i in range(nc):
                for j in range(nr): P.append(G_[i][j]); U.append((1.36 + .18 * i / (nc - 1), 1.2 * j / (nr - 1)))
            for i in range(nc - 1):
                for j in range(nr - 1):
                    a0, a1, a2, a3 = (i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)
                    for tri in ((a0, a3, a2), (a0, a2, a1)): F.append(tuple(b + x_ * nr + y_ for x_, y_ in tri)); NN.append([M_[x_][y_] for x_, y_ in tri])
    if tie:
        out = (tie - mid).normalized(); t0 = tie + out * .004
        if s.get("bun"):
            R = s["bun"] * k; c = t0 + out * R * .62; e = out.orthogonal().normalized(); g = out.cross(e)
            for ring, tilt in enumerate((-.55, -.05, .45, .95)):  # one long twist, wound round itself
                for i in range(7):
                    a0 = i / 7 * 6.283 + ring * .4; pa, no = [], []
                    for j in range(5): a = a0 + j * .30; t = tilt + j * .06; v = (e * math.cos(a) + g * math.sin(a)) * math.cos(t) + out * math.sin(t); pa.append(c + v * R * (.94 + .06 * (j % 2))); no.append(v)
                    wedge(pa, no, R * .72, .9, r.uniform(.75, 1.25), .20)
        elif s.get("puff"):
            import bmesh
            R = s["puff"] * k; c = tie + out * R * .48; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1); bm.verts.index_update(); u = [v.co.normalized() for v in bm.verts]; tr = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free()
            soft = [1 + .05 * math.sin(v.x * 5 + v.y * 4) * math.sin(v.z * 6 - v.x * 3) for v in u]; shells([([c + v * R * a * q for v, q in zip(u, soft)], f) for a, f in ((.86, 0.), (.91, .26), (.97, .50), (1.04, .74), (1.11, .95))], tr, [1.] * len(u)); rope([tie + out * a + (out.orthogonal() * .0) for a in (-.004, .004, .010)], .019 * k, .5, 9)
        elif s.get("plait"):
            q = t0.copy(); d = (out - Vector((0, 0, .9))).normalized(); n = int(s["len"] / .021)
            for i in range(n):
                f = i / n; w = (.020 - .010 * f) * k
                for sd in (1, -1): a = q + Vector((sd * w * .85, 0, 0)); wedge([a + Vector((sd * w * .5, 0, .012)), a, q - Vector((sd * w * .1, 0, .016)), q - Vector((sd * w * .5, 0, .028))], [out] * 4, w * 1.5, .5, r.uniform(.75, 1.25), .3)
                d = (d + down * .4).normalized(); q = q + d * .021; at, nn, _i, dist = tree.find_nearest(q)
                if (q - at).dot(nn) < 0 or dist < .02: q = at + nn * .02
        elif s.get("tail"):
            for i in range(26):
                ph = i / 26 * 6.283; q = t0.copy(); d = (out + Vector((0, 0, .04))).normalized(); pa, no = [], []; n = 9; st = s["len"] * k * r.uniform(.80, 1.05) / n
                for j in range(n + 1):
                    f = j / n; w = (.005 + .021 * math.sin(min(1, f * 1.8 + .1) * 2.0)) * k * (1 if i % 2 else .6); v = Vector((math.cos(ph), math.sin(ph) * .85, 0)); pa.append(q + v * w); no.append((v + out * .25).normalized()); d = (d + down * (.75 if j else .35)).normalized(); q = q + d * st; at, nn, _i, dist = tree.find_nearest(q)
                    if (q - at).dot(nn) < 0 or dist < (.020 if j < 3 else .013): q = at + nn * (.020 if j < 3 else .013)
                wedge(pa, no, .018 * k, .15, r.uniform(.72, 1.28), .25)
    return finish()
