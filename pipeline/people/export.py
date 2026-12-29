"""One whole person for the game's own renderer, with a skeleton to move them by: export.py name [name...]
Writes out/<name>.bin (floats, 23 a corner), out/<name>.json and the skin colour in out/<name>-skin.npz"""
import sys, os, json, time
sys.path.insert(0, os.path.dirname(__file__)); import bpy, bmesh, numpy as np, body, cast, dress, planes, shoulders, skin
OUT = sys.argv[-1]; MOUTH = 1.0; PUSH = 1.0  # how much further than the portrait each feature goes, away from the average face
RINGS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "lips.json")))  # nine rings of points round the mouth, from the skin above the lip in to where the lips meet


def shut(o, J):
    """bring the lips together: a mouth at rest is a fold, not a slot"""
    me = o.data; P = np.array([v.co[:] for v in me.vertices]); k = (J["head-2"].z - J["head"].z) / .133; last = RINGS[-1]; R = np.array(RINGS); up, low, end = [*range(26, 38), *range(0, 11)], [*range(12, 25)], [25, 11]
    def along(n, side, axis):  # one lip's edge as a line from corner to corner, read by where it is, never by the number of a point
        q = P[R[n][[end[0]] + side + [end[1]]]]; q = q[np.argsort(q[:, 0], kind="stable")]; return lambda x, x_=np.maximum.accumulate(q[:, 0] + np.arange(len(q)) * 1e-9), v=q[:, axis].copy(): np.interp(x, x_, v)
    u8, l8, u6, l6, u5, l5 = along(8, up, 2), along(8, low, 2), along(6, up, 1), along(6, low, 1), along(5, up, 1), along(5, low, 1); line = lambda x: (u8(x) + l8(x)) / 2; back = lambda x: np.maximum((u6(x) + l6(x)) / 2 + .0006 * k, np.maximum(u5(x), l5(x)) + .0011 * k); wide = [np.abs(P[r][:, 0]).max() for r in R]
    for n in range(1, 9):
        i = R[n]; x = P[i, 0]; s = np.zeros(38); s[up] = 1; s[low] = -1; mid = line(x); away = s * (P[i, 2] - mid); near_ = np.clip(1 - (x / wide[n]) ** 2, 0, 1)
        if n >= 6:  # a mouth at rest: the edges lie along one line, each fold behind the one before it, and run out to nothing at the corners
            gap = {6: .0008, 7: .00022, 8: 0}[n] * k; P[i, 2] = mid + s * np.minimum(gap * np.sqrt(near_), np.abs(away) + 1e-5) + (n == 8) * (s < 0) * .00005 * k; P[i, 1] = back(x) + {6: -.0007, 7: -.0003, 8: 0}[n] * k
        else:  # the red of the lips stays on its own side of that line, however full, and closes to a point like an almond
            least = {5: .00115, 4: .0013, 3: .00145, 2: .0016, 1: 0}[n] * k * np.sqrt(near_); most = {5: .0065, 4: .0085, 3: .0105, 2: .013, 1: .018}[n] * k * near_ + (5 - n) * .00035 * k; to = np.where(s == 0, 0, np.clip(away, least, np.maximum(most, least))); P[i, 2] += s * (to - away) * {5: 1, 4: 1, 3: .85, 2: .6, 1: .3}[n] + (s == 0) * (mid - P[i, 2]) * {5: 1, 4: .9, 3: .7, 2: .45, 1: .2}[n]
    me.vertices.foreach_set("co", P.astype("f").ravel()); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); wall = set(last); todo = [bm.verts[554]]; seen = {554}  # and nothing is kept behind them
    while todo:
        for e in todo.pop().link_edges:
            for v in e.verts:
                if v.index not in seen and v.index not in wall: seen.add(v.index); todo.append(v)
    bm.free(); return seen if len(seen) < 1500 else set()


def eyelids(o, q):
    """the edges of the lids are two clean curves from corner to corner, by the numbers measured on the portraits, and the skin round them follows. Nothing is left to how a slider happened to pull them"""
    import face_rig; me = o.data; P = np.array([v.co[:] for v in me.vertices]); sk = body.ids(o, "body"); ratio, tilt, hu, tu, hl, tl = q
    S = lambda t, m, k=1.32: (lambda f: f(t) / f(m))(lambda t: np.clip(t, 0, 1) ** (m * k) * np.clip(1 - t, 0, 1) ** ((1 - m) * k))
    for side, sg in (("l", 1), ("r", -1)):
        h = body.ids(o, f"helper-{side}-eye"); b = P[h]; c, R = (b.min(0) + b.max(0)) / 2, float((b.max(0) - b.min(0))[0] / 2); up, lo, _ = face_rig.lid(side); E = np.r_[up, lo]; x = P[E, 0] * sg; a0, b0 = x.min(), x.max(); zi, zo = P[E][x < a0 + .0008, 2].mean(), P[E][x > b0 - .0008, 2].mean()
        b1 = b0 * 1.005; r_ = ratio * 1.03; a1 = b1 / (1 + 2 * r_); a1 = float(np.clip(a1, a0 - .0036, a0 + .002)); w = b1 - a1; rise = np.tan(np.radians(tilt)) * w; mid = (zi + zo) / 2; t = (x - a0) / (b0 - a0); new = P[E].copy(); new[:, 0] = sg * (a1 + t * w); s = np.r_[S(t[:len(up)], tu) * hu, -S(t[len(up):], tl) * hl]; new[:, 2] = mid + rise * (t - .5) + s * w
        c1 = np.array([sg * (a1 + .505 * w), c[1], mid + (hu - hl) / 2 * w + .0002]); P[h] += c1 - c; c = c1; flat = ((new - c)[:, [0, 2]] ** 2).sum(1); new[:, 1] = c[1] - np.sqrt(np.maximum((R + .0009) ** 2 - flat, (.40 * R) ** 2)); d = new - P[E]
        near = sk[(np.linalg.norm(P[sk] - c, axis=1) < .045) & (P[sk, 1] < c[1] + .6 * R)]; D2 = ((P[near][:, None] - P[E][None]) ** 2).sum(2); K = np.exp(-D2 / (2 * .0022 ** 2)) + 1e-12; m = (K[..., None] * d[None]).sum(1) / K.sum(1)[:, None]; far = np.sqrt(D2.min(1)); f = np.clip(1 - far / .017, 0, 1); f = f * f * (3 - 2 * f); P[near] += m * f[:, None]; P[E] = new
    me.vertices.foreach_set("co", P.astype("f").ravel()); me.update()


def sockets(o):
    """the eyes sit in their lids: each ball moves back or forward until the edges of its own lids rest on it, and no skin round it is ever inside it"""
    import face_rig; me = o.data; P = np.array([v.co[:] for v in me.vertices]); sk = body.ids(o, "body")
    for side in "lr":
        h = body.ids(o, f"helper-{side}-eye"); q = P[h]; c, R = (q.min(0) + q.max(0)) / 2, float((q.max(0) - q.min(0))[0] / 2); up, lo, _ = face_rig.lid(side); e = P[np.r_[up, lo]]; flat = ((e - c)[:, [0, 2]] ** 2).sum(1); reach = np.sqrt(np.maximum((R + .0009) ** 2 - flat, (.35 * R) ** 2)); dy = float(np.clip(np.percentile((e[:, 1] - c[1]) + reach, 35), -.003, .003)); P[h, 1] += dy; c[1] += dy
        d = P[sk] - c; r = np.linalg.norm(d, axis=1); i = (r < R + .0008) & (d[:, 1] < .15 * R); P[sk[i]] = c + d[i] * ((R + .0008) / np.maximum(r[i], 1e-6))[:, None]
    me.vertices.foreach_set("co", P.astype("f").ravel()); me.update()


def bind(o, J):
    """the skin over a shoulder slides across the joint instead of swinging with the arm: without this, lowered arms push the corners out square"""
    me = o.data; P = np.array([v.co[:] for v in me.vertices]); g = {x.name: x.index for x in o.vertex_groups}; ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    for s, c in (("l", 1), ("r", -1)):
        A, B = np.array(J["l-shoulder"]) * [c, 1, 1], np.array(J["l-elbow"]) * [c, 1, 1]; u = (B - A) / np.linalg.norm(B - A); d = (P - A) @ u; off = P - A - d[:, None] * u; up = np.cross(np.cross(u, [0, 0, 1]), u); up /= np.linalg.norm(up); top = ss(-.045, .035, off @ up); arm = np.linalg.norm(B - A)
        want = ss(-.05 * arm, .52 * arm, d) * top + ss(-.22 * arm, .30 * arm, d) * (1 - top); ua, cl = o.vertex_groups[f"upperarm_{s}"], o.vertex_groups[f"clavicle_{s}"]; sp = o.vertex_groups["spine_03"]
        for v in me.vertices:
            w = {q.group: q.weight for q in v.groups}; a = w.get(ua.index, 0)
            if a <= 0: continue
            n = min(a, float(want[v.index])); free = a - n
            if free <= 1e-4: continue
            ua.add([v.index], n, "REPLACE"); t = float(top[v.index]); cl.add([v.index], w.get(cl.index, 0) + free * (.35 + .5 * t), "REPLACE"); sp.add([v.index], w.get(sp.index, 0) + free * (.65 - .5 * t), "REPLACE")


def weld(s):
    """join the lips along the fold, so no angle can ever see between them"""
    bm = bmesh.new(); bm.from_mesh(s.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.00004); bm.to_mesh(s.data); bm.free()


def silvered(A, J, k, much):
    """black hair that has begun to go grey: a few silver hairs at the temples, over the ears and along the parting, and none anywhere else"""
    A = A.copy(); mid = np.array([0, J["head"].y + .012 * k, J["head"].z + .062 * k]); q = (A[:, :3] - mid) / k; b = lambda c, r: np.exp(-(((np.abs(q[:, 0]) - c[0]) / r[0]) ** 2 + ((q[:, 1] - c[1]) / r[1]) ** 2 + ((q[:, 2] - c[2]) / r[2]) ** 2))
    g = np.clip(np.maximum.reduce([b((.068, -.060, -.005), (.030, .030, .034)), .75 * b((.072, -.020, -.010), (.030, .035, .028)), .50 * b((.012, -.070, .085), (.016, .045, .040)), .85 * b((.034, -.074, .074), (.016, .026, .030)) * (q[:, 0] > 0)]) * much, 0, 1)[:, None]
    A[:, 11:14] = np.array([.024, .0195, .018]) * (1 - g) + np.array([.120, .114, .110]) * g; return A


def studs(o, head, k):
    """a small gold ball in each ear"""
    out = []; E = np.array([o.data.vertices[int(i)].co[:] for i in body.ids(o, "ears")]); n, m = 10, 7; r = .0024 * k; pt = lambda i, j: np.array([np.sin(i / m * np.pi) * np.cos(j / n * 2 * np.pi), np.sin(i / m * np.pi) * np.sin(j / n * 2 * np.pi), np.cos(i / m * np.pi)])
    for s in (-1, 1):
        e = E[E[:, 0] * s > 0]; low = e[e[:, 2] < e[:, 2].min() + .009 * k]; c = np.array([s * (np.abs(low[:, 0]).max() + .0002), np.median(low[:, 1]), e[:, 2].min() + .0062 * k])
        for i in range(m):
            for j in range(n):
                q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
                for z in (0, 1, 2, 0, 2, 3): u = q[z]; out.append([*(c + u * r), *u, *u, 0, 0, .62, .36, .085, 2.6, head, 0, 0, 0, 1, 0, 0, 0])
    A = np.array(out, "<f4").reshape(-1, 3, 23); f = np.linalg.norm(np.cross(A[:, 1, :3] - A[:, 0, :3], A[:, 2, :3] - A[:, 0, :3]), axis=1) > 1e-10; return A[f].reshape(-1, 23)


def carve(g, keep, ratio, factor=6, mirror=True):
    """cut a part into planes. keep: per point, 1 holds its detail, 0 becomes clean facets"""
    c = g.copy(); c.data = g.data.copy(); bpy.context.collection.objects.link(c); c.modifiers.clear(); vg = c.vertex_groups.new(name="keep")
    for i, w in enumerate(keep): vg.add([i], float(1 - min(1, w)), "REPLACE")
    m = c.modifiers.new("d", "DECIMATE"); m.ratio, m.vertex_group, m.vertex_group_factor, m.use_symmetry, m.symmetry_axis = min(1, ratio), "keep", factor, mirror, "X"
    d = bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get())
    for f in d.polygons: f.use_smooth = True
    return d, [x.name for x in c.vertex_groups]


def pack(me, groups, bones, kind, col, weigh=None, sole=None):
    """corner by corner: place 3, soft normal 3, facet normal 3, uv 2, colour 3, kind 1, bones 4, weights 4"""
    me.calc_loop_triangles(); L = np.array([t.loops[:] for t in me.loop_triangles]).ravel(); V = np.array([l.vertex_index for l in me.loops])[L]; co = np.array([v.co[:] for v in me.vertices], "f"); P, N = co[V], np.array([v.normal[:] for v in me.vertices], "f")[V]; Q = P.reshape(-1, 3, 3); f = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); big = np.linalg.norm(f, axis=1) > 1e-9; F = np.repeat(f / np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-9), 3, 0)
    if "cn" in me.attributes: a = np.empty(len(me.loops) * 3, "f"); me.attributes["cn"].data.foreach_get("vector", a); N = F = a.reshape(-1, 3)[L]
    uv = np.array([l.uv[:] for l in me.uv_layers[0].data], "f")[L] if me.uv_layers else np.zeros((len(L), 2), "f"); W = np.zeros((len(co), len(bones)), "f"); at = {b: i for i, b in enumerate(bones)}
    if weigh is not None: W = weigh(co)
    else:
        for v in me.vertices:
            for w in v.groups:
                j = at.get(groups[w.group])
                if j is not None: W[v.index, j] += w.weight
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-6); assert (W.sum(1) > 0).all(), ("no bone", kind)
    C = np.broadcast_to(np.asarray(col, "f"), P.shape).copy()
    if sole: C[np.repeat(np.array([me.polygons[t.polygon_index].center.z < .012 for t in me.loop_triangles]), 3)] = sole
    return np.c_[P, N, F, uv, C, np.full((len(P), 1), kind), i[V], w[V]].astype("<f4").reshape(-1, 3 * 23)[big].reshape(-1, 23)


def person(n, p=None):
    t0 = time.time()
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    p = p or cast.person(n)
    if "fit" in p: p["fit"] = [(a, min(1.0, w * (MOUTH if a.startswith("mouth") else p.get("push", PUSH)))) for a, w in p["fit"]]
    o, rig, J = body.make(p); eyelids(o, __import__("features").eye_curve(p, p.get("name") or n)); sockets(o); bind(o, J); inside = shut(o, J); bones = [b.name for b in rig.data.bones]; at = {b: i for i, b in enumerate(bones)}; k = (J["head-2"].z - J["head"].z) / .133; solid = dress.shell(o); parts, cover, worn, made = [], [], [], []; hip = J["l-upper-leg"].z
    for nth, (kind, a, col, rough) in enumerate(p["wear"]):
        if kind == "shoes":
            for g in dress.shoes(o, J, a): parts.append(("shoes", pack(g.data, [x.name for x in g.vertex_groups], bones, 1.4, col, sole=((.20, .105, .045) if min(col) > .3 else (.62, .60, .55)) if a == "sneaker" else (.02, .018, .016))))
        else:
            tucked = kind == "top" and any(q[0] == "skirt" for q in p["wear"])
            if tucked: a = dict(a, hem_at=hip + .04 - (J["spine-4"].z - .012))  # the top goes inside the waistband
            if kind == "skirt": a = dict(a, over=worn, dress=any(q[0] == "top" and np.allclose(q[2], col, atol=1e-3) for q in p["wear"]))
            g = {"top": dress.top, "trousers": dress.legs, "skirt": dress.skirt}[kind](o, J, solid, **a); inner = kind == "top" and any(q[0] == "top" for q in p["wear"][nth + 1:]); made.append((kind, g, col, inner))
            if not inner: worn += [g]
            if kind == "skirt": made.append(("lining", dress.lining(o, J, solid, a["length"] - .04), col, False))
        cover.append((kind, {q: v for q, v in a.items() if q != "over"} if isinstance(a, dict) else a))

    # Layers go on in order, each a little proud of everything beneath it; then what can never be seen is taken away, and only then are the edges turned and the planes cut
    rank = {"lining": 0, "trousers": 0, "top": 1, "skirt": 2}; order = sorted(range(len(made)), key=lambda i: (rank[made[i][0]], i)); below = [(solid, .0035)]
    for i in order: slack_ = 1 if made[i][0] == "lining" else 5; before_ = np.array([v.co[:] for v in made[i][1].data.vertices]); left = dress.over(made[i][1], below, slack_) if slack_ > 1 else 0; dress.taut(made[i][1], before_) if made[i][0] == "skirt" else None; below.append((made[i][1], .0045)); print("LAYER", made[i][0], "still under by", round(left * 1000, 1), "mm")
    for i, (kind, g, col, inner) in enumerate(made):
        if inner: out_ = next(q[1] for q in made[i + 1:] if q[0] == "top"); dress.drop(g, dress.unseen(g, out_, .070)); dress.tuck_in(g, out_)
    collar = [g.data.vertices[int(i)].co[:] for kind, g, _c, _i in made if kind == "top" for r in dress.rims(g) for i in r]; mouth = dress.KDTree(len(collar) or 1); [mouth.insert(q, i) for i, q in enumerate(collar)]; mouth.balance()  # every opening of every top
    for kind, g, col, inner in made:
        if kind == "top": dress.ease_joints(g, 16, ("upperarm", "clavicle", "spine", "lowerarm", "pelvis", "thigh"))
        if kind in ("trousers", "lining"): dress.ease_joints(g, 26, ("pelvis", "spine", "thigh", "calf"))
    for i, (kind, g, col, inner) in enumerate(made):
        if inner: dress.same_pull(g, next(q[1] for q in made[i + 1:] if q[0] == "top"))
        if kind == "trousers":  # and so do trousers under a loose top: a leg coming forward never bites a piece out of the hem
            over_ = [q[1] for q in made if q[0] == "top" and not q[3]]
            if over_: dress.tuck_in(g, over_[-1], .007); dress.same_pull(g, over_[-1], .022, .055)
    for kind, g, col, inner in made:
        P = np.array([v.co[:] for v in g.data.vertices]); edge = dress.KDTree(sum(len(r) for r in dress.rims(g)) or 1); [edge.insert(P[j].tolist(), int(j)) for r in dress.rims(g) for j in r]; edge.balance()
        P = np.array([v.co[:] for v in g.data.vertices]); near = np.array([edge.find(q.tolist())[2] or 0 for q in P]); want = {"top": 3600, "trousers": 2600, "skirt": 1500, "lining": 1100}[kind]
        keep = np.maximum(np.clip((P[:, 2] - J["neck"].z + .02) / .03, 0, 1) * .5, np.clip(1 - (near - .006) / .012, 0, 1) * (0 if kind == "lining" else .85)); keep = np.maximum(keep, .6 * np.clip(1.5 - np.abs(P[:, 2] - J["l-knee"].z) / (.05 * k), 0, 1) * (kind == "trousers")); tri = sum(len(f.vertices) - 2 for f in g.data.polygons); d, names = carve(g, keep, min(1, want / tri), 3, True)
        def cloth(c):  # a skirt swings as one piece between both thighs, so a step never splits it; the shorts under it move with it to the millimetre, so they can never come through
            W = np.zeros((len(c), len(bones)), "f"); kz = J["l-knee"].z; t = np.clip((hip + .05 - c[:, 2]) / (hip + .05 - kz) * 1.6, 0, 1); t = t * t * (3 - 2 * t) * .985; s = np.clip(c[:, 0] / (.085 * k), -1, 1); s = .5 + .5 * np.sin(s * 1.5708); W[:, at["thigh_l"]] = t * s; W[:, at["thigh_r"]] = t * (1 - s); up = np.clip((c[:, 2] - J["spine-4"].z + .02) / .08, 0, 1) * .5 * (t < .01); W[:, at["pelvis"]] = (1 - t) * (1 - up); W[:, at["spine_01"]] = (1 - t) * up; return W
        parts.append(({"lining": "trousers"}.get(kind, kind), pack(d, names, bones, 1, col, cloth if kind in ("skirt", "lining") else None)))

    if True:  # everybody leaves here dressed: the whole trunk must have cloth over it, or nothing is written
        from mathutils.bvhtree import BVHTree
        vv, ff = [], []
        for g in worn: n0 = len(vv); vv += [v.co.copy() for v in g.data.vertices]; ff += [[i + n0 for i in f.vertices] for f in g.data.polygons]
        tree = BVHTree.FromPolygons(vv, ff); Pb, arm_, _s, _l = dress.fields(o, J); bi = body.ids(o, "body"); tr = [i for i in bi if arm_[i] < .1 and hip - .04 < Pb[i, 2] < J["l-shoulder"].z - .09]; bare = np.mean([tree.find_nearest(Pb[i])[3] > .045 for i in tr]); assert bare < .01, (n, "is not dressed", bare)

    def hide(P, arm, sl, leg):
        h = np.zeros(len(P), bool); far = np.array([(mouth.find(q)[2] or 0) > .05 for q in P.tolist()])  # skin stays wherever an opening could show it
        for kind, a in cover:
            if kind == "top": h |= (sl < max(a["sleeve"] - .20, .02)) & (P[:, 2] > hip + .06) & (P[:, 2] < dress.neck_line(P, J, a.get("neck", 0), a.get("wide", .075), a.get("collar", 0)) - .045) & far
            if kind == "trousers": h |= (arm < .2) & (P[:, 2] < J["spine-4"].z - .01) & (leg < a.get("length", 1.93) - .18)
            if kind == "skirt": h |= (arm < .2) & (P[:, 2] < J["spine-4"].z - .01) & (P[:, 2] > hip - (hip - J["l-knee"].z) * a["length"] + .035)
            if kind == "shoes" and a != "sandal": h |= P[:, 2] < J["l-ankle"].z * .45
        h |= [std[i, 2] > 1.292 if i < len(std) else False for i in src]
        if inside: h[[i for i, v in enumerate(src) if v in inside]] = True
        return h
    std = np.load(skin.WORK + "/std.npz")["co"]; src = [int(i) for i in sorted(body.ids(o, "body"))]; s = dress.bare(o, J, hide, np.array([.004 * min(1, max(0, (std[i, 2] - 1.271) / .012)) if i < len(std) else 0. for i in src])); weld(s);  # the neck runs on up inside the head, so there is never a slit where they meet
    P = np.array([v.co[:] for v in s.data.vertices]); ax = np.abs(P[:, 0]); keep = np.clip((P[:, 2] - (J["neck"].z + .000)) / .02, 0, 1) * 1.0
    hand_x = J["l-hand"].x - .02; i = body.ids(s, "fingernails"); keep[i] = np.maximum(keep[i], .5)
    keep = np.maximum(keep, np.clip((P[:, 2] - (J["neck"].z - .16 * k)) / (.05 * k), 0, 1) * np.clip((.15 * k - ax) / (.03 * k), 0, 1))  # neck, collarbones and what a neckline shows
    keep = np.maximum(keep, (P[:, 2] < hip) * (ax < hand_x) * np.maximum.reduce([np.where(P[:, 2] < J["l-knee"].z, .45, .22)] + [q * np.clip(1.6 - np.abs(P[:, 2] - J[j].z) / (.05 * k), 0, 1) for j, q in (("l-knee", .75), ("l-ankle", .55))]))  # a knee and an ankle keep rings of points, so a bent leg folds as a leg does
    hand = J["l-hand"]; grip = {g.index for g in s.vertex_groups if g.name.startswith(("hand", "thumb", "index", "middle", "ring", "pinky"))}; keep = np.maximum(keep, .45 * np.array([sum(w.weight for w in v.groups if w.group in grip) for v in s.data.vertices]));  # by the bones, not by where the hand happens to be: every finger and both thumbs
    tri = sum(len(f.vertices) - 2 for f in s.data.polygons); d, names = carve(s, keep, min(1, 14000 / tri)); parts.append(("skin", pack(d, names, bones, 0, (1, 1, 1))))
    # the head: every point kept, its own fine map, its planes painted in rather than cut out
    pl = np.load(skin.WORK + "/planes.npz"); me = o.data; tv = pl["T"]; edge = {}
    for f in me.polygons:
        q = f.vertices[:]
        for i in range(len(q)): edge[q[i], q[(i + 1) % len(q)]] = f
    tl = np.zeros_like(tv); high = np.flatnonzero((std[tv][:, :, 2] > 1.270).all(1))
    for i in high:  # which corner of the body's own faces each point of the plan sits on
        t = [int(v) for v in tv[i]]
        for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
            f = edge.get((t[a], t[b]))
            if f is not None and t[c] in f.vertices[:]: q = list(f.vertices); tl[i] = [f.loop_start + q.index(v) for v in t]; break
        else: raise AssertionError("the body's points moved")
    y = (std[tv][:, :, 2] > 1.270).all(1) & ~np.array([any(int(v) in inside for v in t) and all(int(v) in inside or int(v) in set(RINGS[-1]) for v in t) for t in tv]); tv, tl, fine = tv[y], tl[y], np.load(skin.WORK + "/join.npz")["wear"][y]; co = np.array([v.co[:] for v in me.vertices], "f"); np.save(f"{OUT}/{n}-co.npy", co); no = np.array([v.normal[:] for v in me.vertices], "f"); co = planes.whiskers(co, no, std, k, p); uv = np.array([l.uv[:] for l in me.uv_layers[0].data], "f")[tl]; uv[fine] = pl["uv"][tv[fine]]; lap = fine & (np.ptp(uv[..., 0], axis=1) > .5); uv[..., 0] += (lap[:, None] & (uv[..., 0] < .5)); V = tv.ravel(); W = np.zeros((len(co), len(bones)), "f"); nm = {g.index: g.name for g in o.vertex_groups}
    for v in np.unique(V):
        for w in me.vertices[int(v)].groups:
            if nm[w.group] in at: W[v, at[nm[w.group]]] += w.weight
    i4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, i4, 1); w4 /= np.maximum(w4.sum(1, keepdims=True), 1e-6); parts.append(("head", np.c_[co[V], no[V], no[V], uv.reshape(-1, 2), np.ones((len(V), 3)), np.repeat(np.where(fine, .3, 0), 3), i4[V], w4[V]].astype("<f4")))
    g = planes.cap(o, J, p)
    if g: d, names = carve(g, np.zeros(len(g.data.vertices)), 1. if p["hair"].get("sheet") else .42, 0, True); parts.append(("cap", pack(d, names, bones, 2.4, np.array(skin.HAIR[p["hair"]["colour"]]) * .8)))
    g = planes.grow(o, J, p, [x for x in worn if x.name.startswith("top")])
    if g:
        a, b = J["neck"].z, J["head"].z

        def weigh(co):
            W = np.zeros((len(co), len(bones)), "f"); h = np.clip((co[:, 2] - (J["jaw"].z - .05)) / .05, 0, 1); c = np.clip((co[:, 2] - (a - .03)) / .06, 0, 1) * (1 - h); W[:, at["head"]] = h; W[:, at["neck_01"]] = c; W[:, at["spine_03"]] = 1 - h - c; return np.maximum(W, 0)
        parts.append(("hair", pack(g.data, [], bones, 2.05 if p["hair"]["style"] in ("locs", "afro", "curls") else 2, skin.HAIR[p["hair"]["colour"]], weigh)))
    b = planes.beard(o, J, p)
    if b: d, names = carve(b, np.zeros(len(b.data.vertices)), 520 / max(520, sum(len(f.vertices) - 2 for f in b.data.polygons)), 0, True); parts.append(("beard", pack(d, names, bones, 2.2, skin.HAIR[p["hair"]["colour"]])))
    for side in "lr":
        v = np.array([o.data.vertices[int(i)].co[:] for i in body.ids(o, f"helper-{side}-eye")]); c, R = (v.min(0) + v.max(0)) / 2, float((v.max(0) - v.min(0))[0] / 2); out = []
        pt = lambda i, j: np.array([np.sin(i / 7 * 1.5) * np.cos(j / 16 * 6.2832), -np.cos(i / 7 * 1.5), np.sin(i / 7 * 1.5) * np.sin(j / 16 * 6.2832)])
        for i in range(7):
            for j in range(16):
                q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
                for z in ((0, 1, 2, 0, 2, 3) if i else (0, 1, 2)): u = q[z]; out.append([*(c + u * R), *u, *u, u[0], u[2], *skin.IRIS[p["eyes"]], 3, at["head"], 0, 0, 0, 1, 0, 0, 0])
        parts.append(("eye", np.array(out, "<f4")))
    if p["hair"].get("silver"): parts = [(a, silvered(q, J, k, p["hair"]["silver"])) if a in ("cap", "hair") else (a, q) for a, q in parts]
    if p["hair"].get("studs"): parts.append(("studs", studs(o, at["head"], k)))
    wide, layer = 1 + .06 * (1 - p["lean"]["frame"]) + .20 * (p["build"].get("muscle", .5) - .5) + .35 * max(0, p["build"]["weight"] - .4), 0
    for i, (a, b) in enumerate(parts):
        if a in ("skin", "top"): layer += a == "top"; parts[i] = (a, shoulders.shape(b, bones, J, k, wide, .0 if a == "skin" else .007 + .004 * layer).astype("<f4"))
        if a in ("top", "trousers", "skirt"): parts[i] = (a, dress.hem(parts[i][1]).astype("<f4"))
    json.dump(p, open(f"{OUT}/{n}-who.json", "w"), default=float); np.concatenate([a for _, a in parts]).tofile(f"{OUT}/{n}.bin")
    B = [dict(name=b.name, parent=b.parent.name if b.parent else None, head=list(b.head_local), tail=list(b.tail_local)) for b in rig.data.bones]; who = {q: p[q] for q in ("seed", "role", "age", "cm", "lean", "build", "traits", "gender", "ancestry")}; who["scale"] = float(o["scale"]); who["clothes"] = dict(outfit=p["clothes"]["outfit"], legs=next((w[0] for w in p["wear"] if w[0] in ("skirt", "trousers")), "trousers"))
    json.dump(dict(person=who, bones=B, head=list(J["head"]), crown=list(J["head-2"]), neck=list(J["neck"]), tall=p["cm"] / 100, parts={a: len(b) // 3 for a, b in parts}), open(f"{OUT}/{n}.json", "w")); tot = {}
    for a, b in parts: tot[a] = tot.get(a, 0) + len(b) // 3
    person.last = dict(o=o, rig=rig, J=J, p=p, parts=parts, worn=worn, bones=bones, B=B)
    print("PERSON", n, "tris", sum(tot.values()), tot, "inside", len(inside), round(time.time() - t0, 1), "s")


if __name__ == "__main__":
    for n in sys.argv[sys.argv.index("--") + 1:-1]: person(n)
