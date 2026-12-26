"""The character engine, part 2c: clothes. Cut from the body's own second skin, eased, then left to hang under real
gravity against the body, so the folds are the folds that body makes. Skin under the clothes is taken away."""
import bmesh, bpy, math, numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
import body

ARM = ("upperarm_", "lowerarm_", "hand_", "thumb_", "index_", "middle_", "ring_", "pinky_")


def _poly(P, pts):
    """how far along a bent line each point sits: 0 at the first joint, 1 at the second, 2 at the third"""
    (a, b, c) = [np.array(q) for q in pts]
    t = ((P - a) @ (b - a)) / ((b - a) @ (b - a)); u = ((P - b) @ (c - b)) / ((c - b) @ (c - b))
    return np.where(t < 1, np.minimum(t, 1), 1 + np.maximum(u, 0))


def fields(o, J):
    """per vertex: arm (how much it belongs to an arm), sleeve (along the arm), leg (along the leg), z"""
    P = np.array([v.co[:] for v in o.data.vertices]); names = {g.index: g.name for g in o.vertex_groups}
    arm = np.array([sum(g.weight for g in v.groups if names[g.group].startswith(ARM)) for v in o.data.vertices]); s = np.where(P[:, 0] > 0, 1, -1)[:, None]; Q = P * np.c_[s, np.ones((len(P), 2))]
    t = _poly(Q, (J["l-shoulder"], J["l-elbow"], J["l-hand"])); sleeve = np.where(arm > .5, t, np.minimum(t, .1))
    h, k, a = J["l-upper-leg"].z, J["l-knee"].z, J["l-ankle"].z; z = P[:, 2]; leg = np.where(z > k, (h - z) / (h - k), 1 + (k - z) / (k - a)); leg = np.where(arm > .3, -1, leg)
    return P, arm, sleeve, leg


def neck_line(P, J, deep, wide=.075, up=.0):
    """height of the collar at each point: deep = how far it drops at the front"""
    n = J["neck"].z; front = np.clip((J["neck"].y + .01 - P[:, 1]) / .07, 0, 1); return n + up + .012 - front * (.028 + deep * np.clip(1 - np.abs(P[:, 0]) / wide, 0, 1))


def cut(bm, layer):
    """keep the side where the number is positive, with a clean edge exactly at zero"""
    for e in list(bm.edges):
        a, b = e.verts; fa, fb = a[layer], b[layer]
        if fa * fb < 0 and min(abs(fa), abs(fb)) > 1e-7: _, v = bmesh.utils.edge_split(e, a, fa / (fa - fb)); v[layer] = 0.0
    for f in list(bm.faces):
        z = [v for v in f.verts if v[layer] == 0.0]
        if len(z) == 2 and not any(set(e.verts) == set(z) for e in f.edges): bmesh.utils.face_split(f, z[0], z[1])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[layer] < 0], context="VERTS")


def tailor(o, J, src, name, keep):
    """copy the second skin and cut it to every field in `keep`"""
    g = body.part(o, name, body.ids(o, src))
    if name != "skirt": bm = bmesh.new(); bm.from_mesh(g.data); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, use_grid_fill=True, smooth=.0); bm.to_mesh(g.data); bm.free()  # finer first, then the scissors: an edge follows its line, not the points that happened to be near it
    P, arm, sl, leg = fields(g, J); rows = keep(P, arm, sl, leg); bm = bmesh.new(); bm.from_mesh(g.data)
    for k, r in enumerate(rows):
        L = bm.verts.layers.float.new(f"f{k}")
        for v, q in zip(bm.verts, r): v[L] = float(q)
    for k in range(len(rows)): cut(bm, bm.verts.layers.float[f"f{k}"]); bm.verts.ensure_lookup_table()
    bmesh.ops.dissolve_degenerate(bm, dist=.0022, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(g.data); bm.free(); return g


def _set(g, P): g.data.vertices.foreach_set("co", P.astype("f").ravel()); g.data.update()


def _nor(g): return np.array([v.normal[:] for v in g.data.vertices])


def hang(P, w, top, ease, slack, centre):
    """cloth falls from the widest point above it instead of clinging. w: which points hang, 0..1"""
    zs = np.linspace(P[:, 2].max(), P[:, 2].min(), 44); dz = zs[0] - zs[1]; th = np.linspace(-np.pi, np.pi, 49)[:-1]; m = w > .4; Q = P[m]; d = Q[:, :2] - centre; r0, a0 = np.hypot(*d.T), np.arctan2(d[:, 1], d[:, 0]); R = np.zeros((44, 48))
    for i, z in enumerate(zs):
        k = np.exp(-((Q[:, 2] - z) / (dz * .8)) ** 2)[None] * np.exp(-(((a0[None] - th[:, None] + np.pi) % (2 * np.pi) - np.pi) / .16) ** 2) + 1e-12; R[i] = (k * r0[None]).sum(1) / k.sum(1)
    for i in range(44):
        R[i] += ease * min(1, max(0, (top - zs[i]) / .12))
        if i and zs[i] < top: R[i] = np.maximum(R[i], R[i - 1] - slack * dz)
    d = P[:, :2] - centre; r, a = np.hypot(*d.T), np.arctan2(d[:, 1], d[:, 0]); u = np.clip((zs[0] - P[:, 2]) / dz, 0, 42.999); i = u.astype(int); f = u - i; q = (a + np.pi) / (2 * np.pi) * 48; j = q.astype(int) % 48; e = q - q.astype(int); j1 = (j + 1) % 48
    N = (R[i, j] * (1 - e) + R[i, j1] * e) * (1 - f) + (R[i + 1, j] * (1 - e) + R[i + 1, j1] * e) * f; k = np.where(P[:, 2] < top, w, 0) * np.maximum(N / np.maximum(r, 1e-5) - 1, 0); out = P.copy(); out[:, :2] += d * k[:, None]; return out


def _calm(g, P, n=2):
    """take out the last jitter of the simulation without losing the folds"""
    E = np.array([e.vertices[:] for e in g.data.edges]); c = np.bincount(E.ravel(), minlength=len(P))[:, None]
    for k in range(n * 2):
        s = np.zeros_like(P); np.add.at(s, E[:, 0], P[E[:, 1]]); np.add.at(s, E[:, 1], P[E[:, 0]]); P = P + (.5 if k % 2 == 0 else -.52) * (s / np.maximum(c, 1) - P)
    return P


def settle(g, solid, pin, frames=22, stiff=.35):
    """let it fall: real cloth against the body. pin: 0 free .. 1 held, per vertex"""
    vg = g.vertex_groups.new(name="pin")
    for i, w in enumerate(pin): vg.add([i], float(w), "REPLACE")
    arm = [m for m in g.modifiers if m.type == "ARMATURE"]
    for m in arm: m.show_viewport = m.show_render = False
    c = g.modifiers.new("cloth", "CLOTH"); s = c.settings; s.quality, s.mass, s.air_damping = 6, .25, 2.0; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness, s.bending_stiffness = 4, stiff; s.vertex_group_mass = "pin"; s.shrink_min = -.035
    k = c.collision_settings; k.collision_quality, k.distance_min, k.use_self_collision = 3, .003, False; c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, frames
    for f in range(1, frames + 1): sc.frame_set(f)
    e = g.evaluated_get(bpy.context.evaluated_depsgraph_get()); P = np.array([v.co[:] for v in e.data.vertices]); P = _calm(g, P); g.modifiers.remove(c); _set(g, P); sc.frame_set(1)
    for m in arm: m.show_viewport = m.show_render = True
    g.vertex_groups.remove(g.vertex_groups["pin"])


def rims(g):
    """every open edge as a run of points in order: collar, sleeves, hem"""
    bm = bmesh.new(); bm.from_mesh(g.data); nx = {}
    for e in bm.edges:
        if e.is_boundary: a, b = (v.index for v in e.verts); nx.setdefault(a, []).append(b); nx.setdefault(b, []).append(a)
    bm.free(); left, out = set(nx), []
    while left:
        a = left.pop(); run = [a]
        while True:
            b = next((q for q in nx[run[-1]] if q in left), None)
            if b is None: break
            left.discard(b); run.append(b)
        if len(run) > 7: out.append(np.array(run))
    return out


def even(g, J):
    """a hem is sewn along a line. Each open edge is drawn smooth, and the cloth next to it goes along so nothing is pinched"""
    P = np.array([v.co[:] for v in g.data.vertices]); E = np.array([e.vertices[:] for e in g.data.edges]); D = np.zeros_like(P); on = np.zeros(len(P), bool); cnt = np.maximum(np.bincount(E.ravel(), minlength=len(P)), 1)[:, None]
    for run in rims(g):
        Q = P[run]; n = len(run); neck = Q[:, 2].mean() > J["l-shoulder"].z - .16 and np.abs(Q[:, 0]).max() < .15; st = np.linalg.norm(Q - np.roll(Q, 1, 0), axis=1); sd = (.014 if neck else .030) / max(np.median(st), 1e-4); m = min(n // 2 - 1, int(sd * 2.5) + 1); w = np.exp(-.5 * (np.arange(-m, m + 1) / sd) ** 2); w /= w.sum()
        S = sum(a * np.roll(Q, i, 0) for i, a in zip(range(-m, m + 1), w)); S = S + (sum(a * np.roll(Q - S, i, 0) for i, a in zip(range(-m, m + 1), w))); D[run] = S - Q; on[run] = True  # the second pass gives back what smoothing took off the size
    F = D.copy()
    for _ in range(9): s = np.zeros_like(F); np.add.at(s, E[:, 0], F[E[:, 1]]); np.add.at(s, E[:, 1], F[E[:, 0]]); F = np.where(on[:, None], D, s / cnt * .96)
    _set(g, P + F)


def _tree(g):
    from mathutils.bvhtree import BVHTree
    g.data.calc_loop_triangles(); return BVHTree.FromPolygons([v.co[:] for v in g.data.vertices], [t.vertices[:] for t in g.data.loop_triangles])


def over(g, under, rounds=4):
    """layers lie on each other in the order they were put on. under: (what is beneath, how far off it this must stay). The push is spread out, so it shows as drape and never as a dent"""
    E = np.array([e.vertices[:] for e in g.data.edges]); cnt = np.maximum(np.bincount(E.ravel(), minlength=len(g.data.vertices)), 1); T = [(_tree(q), gap) for q, gap in under]; worst = 0.
    for r in range(rounds):
        P = np.array([v.co[:] for v in g.data.vertices]); N = _nor(g); need = np.zeros(len(P)); D = np.zeros_like(P)
        for tree, gap in T:
            for i, p in enumerate(P):
                c, n, _i, d = tree.find_nearest(p.tolist(), .06)
                if c is None: continue
                n = np.array(n); s = (p - np.array(c)) @ n; flat = d < 1e-6 or abs(s) / max(d, 1e-9) > .5
                if N[i] @ n < .1 or not flat or s >= gap: continue
                if gap - s > need[i]: need[i] = gap - s; D[i] = n * (gap - s)
        worst = need.max()
        if worst < 2e-4: break
        if r < rounds - 1:
            F = D.copy(); q = np.linalg.norm(D, axis=1)
            for _ in range(5):
                s = np.zeros_like(F); np.add.at(s, E[:, 0], F[E[:, 1]]); np.add.at(s, E[:, 1], F[E[:, 0]]); s /= cnt[:, None]; F = np.where((np.linalg.norm(s, axis=1) > np.linalg.norm(F, axis=1))[:, None], s, F)
            D = F
        _set(g, P + D)
    return worst


def taut(g, before):
    """a skirt is one sheet pulled round the hips: whatever pushed it out, it lies in one smooth sweep over all of it, with no pinch, no spike and no pocket. before: where its points were, so none ever slides over its neighbour"""
    P = np.array([v.co[:] for v in g.data.vertices]); c = np.array([0, before[:, 1].mean()]); a = np.arctan2(before[:, 1] - c[1], before[:, 0]); r = np.hypot(*(P[:, :2] - c).T); r = np.where(r > np.hypot(*(before[:, :2] - c).T) + .03, np.hypot(*(before[:, :2] - c).T), r); z = before[:, 2]; nz, na = 40, 120; lo, hi = z.min(), z.max()
    iz = np.clip(((z - lo) / (hi - lo) * (nz - 1)).round().astype(int), 0, nz - 1); ia = np.round((a + np.pi) / (2 * np.pi) * na).astype(int) % na; H = np.full((nz, na), -1.); np.maximum.at(H, (iz, ia), r)
    for _ in range(60):  # places with no point of their own take their neighbours'
        e = H < 0
        if not e.any(): break
        n = np.stack([np.roll(H, 1, 1), np.roll(H, -1, 1), np.r_[H[:1], H[:-1]], np.r_[H[1:], H[-1:]]]); k = n > 0; H = np.where(e & k.any(0), (n * k).sum(0) / np.maximum(k.sum(0), 1), H)
    med = np.median(np.stack([np.roll(H, s, 1) for s in range(-4, 5)]), 0); H = np.minimum(H, med + .006)  # one point sticking out is a mistake, not a hip
    M = np.max(np.stack([np.roll(np.r_[H[:1].repeat(max(0, -d), 0), H[max(0, d):nz + min(0, d)], H[-1:].repeat(max(0, d), 0)], s, 1) for s in (-1, 0, 1) for d in (-1, 0, 1)]), 0); S = M.copy()
    for _ in range(5): S = .5 * S + .25 * (np.roll(S, 1, 1) + np.roll(S, -1, 1)); S = .5 * S + .25 * (np.r_[S[:1], S[:-1]] + np.r_[S[1:], S[-1:]])
    fz = np.clip((z - lo) / (hi - lo) * (nz - 1), 0, nz - 1.001); fa = ((a + np.pi) / (2 * np.pi) * na) % na; i, j = fz.astype(int), fa.astype(int) % na; u, v = fz - i, fa - np.floor(fa); j1 = (j + 1) % na; R = S[i, j] * (1 - u) * (1 - v) + S[i + 1, j] * u * (1 - v) + S[i, j1] * (1 - u) * v + S[i + 1, j1] * u * v
    P = before.copy(); P[:, :2] = c + np.stack([np.cos(a), np.sin(a)], 1) * R[:, None]; _set(g, P)


def tuck_in(g, outer, deep=.006):
    """the shirt underneath lies closer to the body the further it is from the edge of the one over it, so no bend can bring it through"""
    T = _tree(outer); O = np.array([v.co[:] for v in outer.data.vertices]); rim = KDTree(sum(len(r) for r in rims(outer))); [rim.insert(O[i].tolist(), int(i)) for r in rims(outer) for i in r]; rim.balance(); P = np.array([v.co[:] for v in g.data.vertices]); N = _nor(g)
    for i, p in enumerate(P):
        if T.ray_cast((p - N[i] * .004).tolist(), N[i].tolist(), .10)[0] is not None: P[i] = p - N[i] * deep * min(1, max(0, (rim.find(p.tolist())[2] - .012) / .035))
    _set(g, P)


def ease_joints(g, n=16, bones=("upperarm", "clavicle", "spine", "lowerarm")):
    """cloth bends over a joint in a wide curve: the pull of each bone fades out over a hand's width, so a raised arm never looks like a peg in a hole"""
    B = [v.name for v in g.vertex_groups if v.name.startswith(bones)]; at = {g.vertex_groups[b].index: i for i, b in enumerate(B)}; W = np.zeros((len(g.data.vertices), len(B)))
    for v in g.data.vertices:
        for w in v.groups:
            if w.group in at: W[v.index, at[w.group]] = w.weight
    E = np.array([e.vertices[:] for e in g.data.edges]); c = np.maximum(np.bincount(E.ravel(), minlength=len(W)), 1)[:, None]; S = W.copy()
    for _ in range(n): s = np.zeros_like(S); np.add.at(s, E[:, 0], S[E[:, 1]]); np.add.at(s, E[:, 1], S[E[:, 0]]); S = .4 * S + .6 * s / c
    S *= (W.sum(1) / np.maximum(S.sum(1), 1e-9))[:, None]
    for i, b in enumerate(B):
        for j in np.flatnonzero(np.abs(S[:, i] - W[:, i]) > .003): g.vertex_groups[b].add([int(j)], float(S[j, i]), "REPLACE")


def same_pull(g, outer, reach=.02, fade=.02):
    """an inner shirt moves exactly as the one over it wherever it is covered, so it can never come through"""
    V, U = g.data.vertices, outer.data.vertices; t = KDTree(len(U)); [t.insert(v.co, v.index) for v in U]; t.balance(); nm = {x.index: x.name for x in outer.vertex_groups}; mine = {x.index: x for x in g.vertex_groups}
    for v in V:
        near = t.find_n(v.co, 4); k = min(1, max(0, 1 - (near[0][2] - reach) / fade))
        if k <= 0: continue
        w = {}; s = sum(1 / (d + .001) for _, _, d in near)
        for _, j, d in near:
            for q in U[j].groups: w[nm[q.group]] = w.get(nm[q.group], 0) + q.weight * k / (d + .001) / s
        for q in list(v.groups): n = mine[q.group].name; w[n] = w.get(n, 0) + q.weight * (1 - k)
        for n, x in w.items(): (g.vertex_groups.get(n) or g.vertex_groups.new(name=n)).add([v.index], x, "REPLACE")


def unseen(g, outer, reach):
    """points of an inner layer nobody can ever see: covered, and further than reach from every edge of what covers them"""
    T = _tree(outer); O = np.array([v.co[:] for v in outer.data.vertices]); rim = KDTree(sum(len(r) for r in rims(outer))); [rim.insert(O[i].tolist(), int(i)) for r in rims(outer) for i in r]; rim.balance(); N = _nor(g); h = np.zeros(len(N), bool)
    for i, v in enumerate(g.data.vertices): h[i] = T.ray_cast((v.co - Vector(N[i]) * .004).to_tuple(), N[i].tolist(), .10)[0] is not None and rim.find(v.co)[2] > reach
    return h


def drop(g, gone):
    bm = bmesh.new(); bm.from_mesh(g.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(gone[v.index] for v in f.verts)], context="FACES"); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS"); bm.to_mesh(g.data); bm.free()


def hem(V, depth=.009, thick=.0022):
    """cloth has thickness where you can see it: a turned edge lies just inside every opening. V: corners as export.pack() makes them, in their final place, so the turned edge is always exactly on the edge it belongs to"""
    n = len(V); _, first, inv = np.unique(V[:, :3].round(5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); f = inv.reshape(-1, 3); P = V[first, :3].astype("f8"); N = np.zeros_like(P); np.add.at(N, inv, V[:, 3:6]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); c = np.concatenate([np.arange(0, n, 3), np.arange(1, n, 3), np.arange(2, n, 3)]); c2 = np.concatenate([np.arange(1, n, 3), np.arange(2, n, 3), np.arange(0, n, 3)]); key = np.sort(e, 1) @ [len(P), 1]; _, i, m = np.unique(key, return_inverse=True, return_counts=True); rim = (m[i.ravel()] == 1) & (e[:, 0] != e[:, 1]); e, c, c2 = e[rim], c[rim], c2[rim]
    if not len(e): return V
    D = np.zeros_like(P); mid = P[f].mean(1); [np.add.at(D, f[:, q], mid - P[f[:, q]]) for q in range(3)]; D -= N * (D * N).sum(1, keepdims=True); D /= np.maximum(np.linalg.norm(D, axis=1, keepdims=True), 1e-9); S = D.copy(); np.add.at(S, e[:, 0], D[e[:, 1]]); np.add.at(S, e[:, 1], D[e[:, 0]]); D = S / np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
    A, B = P - N * .0004, P - N * thick + D * depth; out = []
    for corner, pt, place in ((c2, e[:, 1], A), (c, e[:, 0], A), (c, e[:, 0], B), (c2, e[:, 1], A), (c, e[:, 0], B), (c2, e[:, 1], B)): q = V[corner].copy(); q[:, :3] = place[pt]; q[:, 3:6] = q[:, 6:9] = -N[pt]; out.append(q)
    return np.concatenate([V, np.stack(out, 1).reshape(-1, V.shape[1])]).astype(V.dtype)


def plain(A):
    """the same cloth without its turned edges, for anybody too far off to see them"""
    import check
    I = np.arange(len(A)).reshape(-1, 3); return A[check.flat(A[:, :3], I).ravel()]


def hemline(A, w=.6):
    """how much each point of a garment matters to its edges, so fewer triangles never means a torn hem"""
    import check
    C, e = check.edges(A[:, :3], np.arange(len(A)).reshape(-1, 3)); t = KDTree(max(1, len(np.unique(e)))); [t.insert(C[i].tolist(), int(i)) for i in np.unique(e)]; t.balance(); return lambda B: w * np.array([min(1, max(0, 1.4 - (t.find(q)[2] or 0) / .012)) for q in B[:, :3].tolist()])


def shell(o):
    """what the cloth falls against"""
    c = body.part(o, "solid", body.ids(o, "body")); c.modifiers.clear(); c.parent = None; m = c.modifiers.new("c", "COLLISION"); c.collision.thickness_outer, c.collision.cloth_friction = .003, 12; c.hide_render = True; return c


def span(g, on, solid, lo, hi, side=-1, k=.94, soft=.05):
    """cloth stretches straight across a chest, a back or a seat: it never dips into the middle of it. side: -1 the front, 1 the back"""
    P = np.array([v.co[:] for v in g.data.vertices]); mid = P[on][:, 1].mean() if on.any() else 0; f = on & ((P[:, 1] - mid) * side > 0) & (np.abs(P[:, 0]) < .15); zs = np.linspace(lo, hi, 48); xs = np.linspace(-.15, .15, 61); H = np.full((48, 61), np.nan)
    for i, z in enumerate(zs):
        q = P[f & (np.abs(P[:, 2] - z) < .011)][:, :2] * [1, -side]
        if len(q) < 6: continue
        q = q[np.argsort(q[:, 0])]; h = []
        for a in q:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (a[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (a[0] - h[-2][0]) <= 0: h.pop()
            h.append(a)
        h = np.array(h); H[i] = np.interp(xs, h[:, 0], h[:, 1], left=np.nan, right=np.nan)
    ok = np.isfinite(H); K = np.exp(-.5 * (np.arange(-6, 7) / 2.6) ** 2); W = np.apply_along_axis(np.convolve, 0, ok.astype(float), K, 'same'); H = np.where(ok, np.apply_along_axis(np.convolve, 0, np.where(ok, H, 0), K, 'same') / np.maximum(W, 1e-6), np.nan)  # one smooth stretch, no steps
    j = np.flatnonzero(f & (P[:, 2] > lo) & (P[:, 2] < hi))
    if not len(j): return
    a = (P[j, 2] - lo) / (hi - lo) * 47; b = (P[j, 0] + .15) / .30 * 60; i0, k0 = np.minimum(a.astype(int), 46), np.minimum(b.astype(int), 59); u, v = a - i0, b - k0; y = H[i0, k0] * (1 - u) * (1 - v) + H[i0 + 1, k0] * u * (1 - v) + H[i0, k0 + 1] * (1 - u) * v + H[i0 + 1, k0 + 1] * u * v
    d = np.where(np.isfinite(y), np.maximum(P[j, 1] * -side - y, 0), 0); T = _tree(solid); d = np.minimum(d, np.maximum(.032 - np.array([T.find_nearest(q)[3] for q in P[j].tolist()]), 0))  # it stands off the body by so much and no more
    D = np.zeros(len(P)); D[j] = d * k * np.clip((P[j, 2] - lo) / soft, 0, 1); E = np.array([e.vertices[:] for e in g.data.edges]); c = np.maximum(np.bincount(E.ravel(), minlength=len(P)), 1)
    for _ in range(14): s = np.zeros(len(P)); np.add.at(s, E[:, 0], D[E[:, 1]]); np.add.at(s, E[:, 1], D[E[:, 0]]); D = .4 * D + .6 * s / c
    P[:, 1] += D * side; _set(g, P)


def top(o, J, solid, sleeve=.62, hem_at=.0, sim=True, neck=.0, wide=.075, ease=.022, slack=.12, collar=0., stiff=.35, name="top", tuck=False, under=.004):
    """shirt, blouse, polo, jacket, coat. hem_at: metres below the hip joint line"""
    zh = J["l-upper-leg"].z + .04 - hem_at
    g = tailor(o, J, "helper-tights", name, lambda P, arm, sl, leg: [np.where(arm > .5, sleeve - sl, max(.02, sleeve - .1)), np.where(arm > .5, 1, P[:, 2] - max(zh, J["l-upper-leg"].z + .012)), neck_line(P, J, neck, wide, collar) - P[:, 2]])
    P, arm, sl, leg = fields(g, J); N = _nor(g); w = np.clip(1 - arm * 1.6, 0, 1); P = P + N * under; axis = np.array([0, (J["spine-1"].y + J["spine-4"].y) / 2 - .01])
    P = hang(P, w, J["spine-1"].z + .06, ease, slack if not tuck else .9, axis); P += N * (arm * np.clip(sl / max(sleeve, .1), 0, 1) * ease * .55)[:, None]
    if zh < J["l-upper-leg"].z + .012:  # a long hem: pull the bottom edge down
        lo, hi = P[w > .5, 2].min(), J["spine-3"].z; k = np.clip((hi - P[:, 2]) / (hi - lo), 0, 1) * w; P[:, 2] -= k * (lo - zh)
    _set(g, P); z0 = J["neck"].z; pin = np.clip((P[:, 2] - (J["l-shoulder"].z - .015)) / .05, 0, 1); pin = np.maximum(pin, .0)
    if tuck: pin = np.maximum(pin, np.clip((zh + .03 - P[:, 2]) / .02, 0, 1) * w)
    if sim: settle(g, solid, pin, stiff=stiff)
    else: _set(g, _calm(g, np.array([v.co[:] for v in g.data.vertices]), 10))
    n = J["neck"].z; span(g, w > .5, solid, J["spine-3"].z, n); span(g, w > .5, solid, zh - .01, n - .04, 1, .85, .001); even(g, J); return g


def legs(o, J, solid, length=1.93, ease=.018, taper=.0, waist=.0, name="trousers", stiff=.8):
    zw = J["spine-4"].z + .02 + waist
    g = tailor(o, J, "helper-tights", name, lambda P, arm, sl, leg: [np.where(arm > .2, -1, zw - P[:, 2]), length - leg]); P, arm, sl, leg = fields(g, J); N = _nor(g); P = P + N * .003; s = np.sign(P[:, 0]); z = P[:, 2]
    ax = np.interp(-z, [-J["l-upper-leg"].z, -J["l-knee"].z, -J["l-ankle"].z], [J["l-upper-leg"].x + .004, J["l-knee"].x, J["l-ankle"].x]); ay = np.interp(-z, [-J["l-upper-leg"].z, -J["l-knee"].z, -J["l-ankle"].z], [J["l-upper-leg"].y, J["l-knee"].y, J["l-ankle"].y + .01])
    d = np.stack([P[:, 0] - s * ax, P[:, 1] - ay], -1); r = np.hypot(*d.T); want = np.interp(leg, [0, .4, 1, 2], [0, .078, .066 - taper * .4, .062 - taper]) + ease; k = np.clip(leg / .45, 0, 1); new = np.maximum(r + ease * .5, want * .92); P[:, :2] += d * (k * (new / np.maximum(r, 1e-4) - 1))[:, None]; q = np.abs(P[:, 0]) < .003; P[q & (k > 0), 0] = np.where(s[q & (k > 0)] >= 0, .003, -.003)
    _set(g, P); settle(g, solid, np.clip((P[:, 2] - (zw - .05)) / .03, 0, 1), frames=18, stiff=stiff); P = np.array([v.co[:] for v in g.data.vertices]); Q = _calm(g, P.copy(), 10); k = np.clip((zw - .06 - P[:, 2]) / .05, 0, 1)[:, None]; _set(g, P + (Q - P) * k)  # pressed: long folds stay, crumples go
    for s_ in (-1, 1): span(g, leg < .16, solid, J["l-upper-leg"].z - .035, zw, s_, .85, .03)
    even(g, J); return g


def lining(o, J, solid, length, waist=.0, name="lining"):
    """close shorts under every skirt, in the skirt's own cloth: the thighs are really there, whichever way somebody sits, and it can never gape"""
    zw = J["spine-4"].z - .01 + waist; g = tailor(o, J, "helper-tights", name, lambda P, arm, sl, leg: [np.where(arm > .2, -1, zw - P[:, 2]), length - leg])
    P, arm, sl, leg = fields(g, J); B = np.array([v.co[:] for v in g.data.vertices]); N = _nor(g); from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromObject(solid, bpy.context.evaluated_depsgraph_get()); Q = []
    for p in B: c, n, _i, _d = tree.find_nearest(p); Q.append(c + n * .0025)
    _set(g, np.array(Q)); return g


def skirt(o, J, solid, length=.95, flare=.02, waist=.0, ease=.006, name="skirt", stiff=.6, sim=False, over=(), dress=False):
    """dress: the lower half of a dress. It grows out of the top with no step, no band and no gather at the waist"""
    zw = J["spine-4"].z + .02 + waist; zh = J["l-upper-leg"].z - (J["l-upper-leg"].z - J["l-knee"].z) * length
    g = tailor(o, J, "helper-skirt", name, lambda P, arm, sl, leg: [P[:, 2] - zh, zw - P[:, 2]]); bm = bmesh.new(); bm.from_mesh(g.data); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, use_grid_fill=True); bm.to_mesh(g.data); bm.free(); P = np.array([v.co[:] for v in g.data.vertices])
    B = np.array([v.co[:] for v in solid.data.vertices]); B = np.concatenate([B] + [np.array([v.co[:] for v in q.data.vertices]) for q in over]); B = B[(np.abs(B[:, 0]) < .24) & (B[:, 2] < zw + .03) & (B[:, 2] > zh - .03)]; c = np.array([0, B[:, 1].mean()]); d = P[:, :2] - c; a = np.arctan2(d[:, 1], d[:, 0]); u = np.stack([np.cos(a), np.sin(a)], -1); zs = np.linspace(zh, zw, 14); fi = np.linspace(-np.pi, np.pi, 72, endpoint=False); uf = np.stack([np.cos(fi), np.sin(fi)], -1); near = np.cos(a[:, None] - fi[None]); near = np.where(near > .2, near, np.nan)
    H = np.stack([np.nanmin(np.where(np.abs(B[None, :, 2] - z) < .014 + .016 * np.clip((zw - z) / .10, 0, 1), uf @ (B[:, :2] - c).T, -9).max(1)[None] / near, 1) for z in zs])  # cloth stretched straight across both legs, never moulded round each
    H = np.maximum.accumulate(H[::-1], 0)[::-1] * .35 + H * .65
    q = np.clip((P[:, 2] - zh) / (zw - zh), 0, 1) * 13; i = np.minimum(q.astype(int), 12); f = q - i; n = np.arange(len(P)); R = H[i, n] * (1 - f) + H[i + 1, n] * f + ease * (1 - (.85 if dress else .45) * np.clip((q - 9.5) / 3.5, 0, 1)) + .010 * np.clip(1 - q / 9, 0, 1) + flare * (1 - q / 13); P[:, :2] = c + u * R[:, None]; P = _calm(g, P, 3); _set(g, P)
    if sim: settle(g, solid, np.clip((P[:, 2] - (zw - .06)) / .04, 0, 1), frames=18, stiff=stiff)
    even(g, J); return g


def _weigh(g, o):
    """clothes that are not cut from the body take the weights of the nearest skin"""
    ids = body.ids(o, "body"); t = KDTree(len(ids)); [t.insert(o.data.vertices[int(i)].co, int(i)) for i in ids]; t.balance(); names = {x.index: x.name for x in o.vertex_groups}; bones = {b.name for b in o.parent.data.bones}
    for v in g.data.vertices:
        for w in o.data.vertices[t.find(v.co)[1]].groups:
            n = names[w.group]
            if n in bones: (g.vertex_groups.get(n) or g.vertex_groups.new(name=n)).add([v.index], w.weight, "REPLACE")
    g.parent = o.parent; m = g.modifiers.new("a", "ARMATURE"); m.object = o.parent


def strap(bm, F):
    """a broad band over the front of the foot, the way a slide holds on: the foot's own section, a little proud of the skin"""
    y0, y1 = F[:, 1].min(), F[:, 1].max(); L = y1 - y0; rows = []
    for k in np.linspace(.24, .44, 4):  # toes point to -Y
        y = y0 + L * k; S = F[np.abs(F[:, 1] - y) < L * .06]; lo, hi = S[:, 0].min() - .005, S[:, 0].max() + .005; row = []
        for q in np.linspace(0, 1, 9):
            x = lo + (hi - lo) * q; near = S[np.abs(S[:, 0] - x) < max(.012, (hi - lo) * .16)]; z = (near[:, 2].max() if len(near) else 0) + .006; row.append([x, y, z])
        row = np.array(row); row[1:-1, 2] = (row[:-2, 2] + 2 * row[1:-1, 2] + row[2:, 2]) / 4 + .001; row[0, 2] = row[-1, 2] = 0.; rows.append([bm.verts.new(r) for r in row])
    for a, b in zip(rows, rows[1:]):
        for i in range(8): bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))


def shoes(o, J, kind="sneaker", mats=()):
    """sneaker, leather, flat, sandal. Built round the foot itself, so they always fit."""
    out = []; ids = body.ids(o, "body"); P = np.array([o.data.vertices[int(i)].co[:] for i in ids])
    for s in (1, -1):
        F = P[(P[:, 0] * s > 0) & (P[:, 2] < J["l-ankle"].z + {"sneaker": .018, "leather": .012, "flat": -.022, "sandal": -.03}[kind])]; bm = bmesh.new(); c = F.mean(0)
        if kind == "sandal": Q = np.concatenate([np.c_[F[F[:, 2] < .02][:, :2] * 1.0, np.full((F[:, 2] < .02).sum(), h)] for h in (-.016, .0005)])
        else: d = (F - c) * [1, 1, 0]; Q = F + d / np.maximum(np.linalg.norm(d, axis=1), 1e-5)[:, None] * .006 + np.array([0, 0, .003]) * (F[:, 2:3] > .02); Q = np.concatenate([Q, np.c_[Q[Q[:, 2] < .02][:, :2], np.full((Q[:, 2] < .02).sum(), -.016)]])
        for q in Q: bm.verts.new(q)
        r = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS"); bmesh.ops.dissolve_limit(bm, angle_limit=.12, verts=bm.verts, edges=bm.edges)
        if kind != "sandal": hi = max(v.co.z for v in bm.verts); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > .8 and f.calc_center_median().z > hi - .012], context="FACES")
        if kind != "sandal": bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, .011), plane_no=(0, 0, 1), dist=1e-4)  # a clean line where the sole meets the upper
        if kind == "sandal": strap(bm, F)
        bmesh.ops.triangulate(bm, faces=bm.faces); me = bpy.data.meshes.new("shoe"); bm.to_mesh(me); bm.free(); g = bpy.data.objects.new("shoe", me); bpy.context.collection.objects.link(g)
        for m in mats: me.materials.append(m)
        for f in me.polygons: f.material_index = 1 if len(mats) > 1 and f.center.z < .008 else 0; f.use_smooth = abs(f.normal.z) < .9
        _weigh(g, o); out.append(g)
    return out


def bare(o, J, hide, back=None):
    """the visible skin: everything under the clothes is removed. hide(P, arm, sleeve, leg) -> bool per vertex"""
    b = body.part(o, "skin", body.ids(o, "body"))
    if back is not None: _set(b, np.array([v.co[:] for v in b.data.vertices]) - _nor(b) * back[:, None])
    P, arm, sl, leg = fields(b, J); h = hide(P, arm, sl, leg); bm = bmesh.new(); bm.from_mesh(b.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(h[v.index] for v in f.verts)], context="FACES"); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS"); bm.to_mesh(b.data); bm.free(); return b
