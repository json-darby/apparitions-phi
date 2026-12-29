"""A T-shirt that is real cloth. It is cut from the body's second skin, then falls on that body while the arms go through the places
they really go in the game (hanging, on a table, reaching, across, out, up). What it does in each place is kept: the first as the shirt
itself, the others as corrected shapes the game blends by where the upper arm points (folk.glsl.ts).
  blender.sh drape.py dump jonas      the body, its weights and the cut cloth -> work/people/drape-<name>.npz
  blender.sh drape.py fall jonas      the fall -> work/people/fall-<name>.npz, and grey pictures of every place"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
WORK = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../work/people"))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


# ------------------------------------------------ turning things, x y z w
def qmul(a, b): ax, ay, az, aw = np.moveaxis(np.asarray(a, "f8"), -1, 0); bx, by, bz, bw = np.moveaxis(np.asarray(b, "f8"), -1, 0); return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def qrot(q, v): q = np.asarray(q, "f8"); u, w = q[..., :3], q[..., 3:]; t = 2 * np.cross(u, v); return v + w * t + np.cross(u, t)
def qinv(q): return np.asarray(q) * [-1, -1, -1, 1]
def slerp(q, t): q = np.asarray(q, "f8"); q = q if q[3] >= 0 else -q; a = np.arccos(np.clip(q[3], -1, 1)); s = np.sin(a); return np.array([0, 0, 0, 1.]) if s < 1e-9 else np.r_[q[:3] / s * np.sin(a * t), np.cos(a * t)]
def between(a, b): a, b = unit(np.asarray(a, "f8")), unit(np.asarray(b, "f8")); q = np.r_[np.cross(a, b), 1 + a @ b]; return q / np.linalg.norm(q)


def bones_at(names, parent, head, turn):
    """turn: {bone: how far it has turned from rest, in the body's own axes}. The others go with their parent. Returns turns and shifts"""
    n = len(names); Q = np.zeros((n, 4)); Q[:, 3] = 1; P = head.copy()
    for i in range(n):
        p = parent[i]
        if p >= 0: P[i] = P[p] + qrot(Q[p], head[i] - head[p]); Q[i] = Q[p]
        if names[i] in turn: Q[i] = turn[names[i]]
    return Q, P - qrot(Q, head)


def screw(I, W, Q, T):
    """each point's own turn and shift: the bones' screws blended, as the game does it for the two friends (dual quaternions)"""
    r = Q[I]; s = np.sign((r * r[:, :1]).sum(-1)); s[s == 0] = 1; r = r * s[..., None]; t = np.concatenate([T[I], np.zeros(I.shape + (1,))], -1); d = .5 * qmul(t, r); w = W[..., None]; R = (r * w).sum(1); D = (d * w).sum(1); n = np.linalg.norm(R, axis=1, keepdims=True); R /= n; D /= n; return R, D
def go(P, R, D): t = 2 * (R[:, 3:] * D[:, :3] - D[:, 3:] * R[:, :3] + np.cross(R[:, :3], D[:, :3])); return qrot(R, P) + t
def back(P, R, D): t = 2 * (R[:, 3:] * D[:, :3] - D[:, 3:] * R[:, :3] + np.cross(R[:, :3], D[:, :3])); return qrot(qinv(R), P - t)


# where the upper arm goes, seen from the chest (left arm: + x to the left, - y forward, + z up), and how much the elbow bends there
PLACES = [("hang", (.24, .03, -.97), 12), ("table", (.18, -.69, -.70), 75), ("out", (.95, -.22, -.22), 40), ("fore", (.16, -.98, -.10), 55), ("across", (-.30, -.92, -.25), 70), ("up", (.45, -.55, .70), 60)]


def turns(D, place, t0=1., frm=None):
    """the turns of collarbone, upper arm and forearm of both arms for a place"""
    _n, d, bend = place; out = {}; names = list(D["names"]); H = D["head"]
    for s, g in (("l", 1), ("r", -1)):
        S, E, W, C = (H[names.index(f"{b}_{s}")] for b in ("upperarm", "lowerarm", "hand", "clavicle")); u0, f0 = unit(E - S), unit(W - E); d_ = unit(np.array(d) * [g, 1, 1]); up = np.degrees(np.arccos(np.clip(-d_[2], -1, 1))); lift = np.radians(max(0, up - 30) / 3.2); fwd = np.radians(max(0, -d_[1]) * 9)
        c0 = unit(S - C); c1 = c0.copy(); c1[2] += np.tan(lift); c1[1] -= np.tan(fwd) * abs(c0[0]); qc = between(c0, c1); qu = qmul(between(qrot(qc, u0), d_), qc)
        # the elbow is a hinge: the forearm swings forward and in, never sideways
        h0 = unit(np.cross(u0, f0)) if np.linalg.norm(np.cross(u0, f0)) > .05 else np.array([g, 0, 0.]); f1 = qrot(qu, f0); ax = unit(np.cross(d_, unit(np.array([-.35 * g, -1, .55]) - d_ * (np.array([-.35 * g, -1, .55]) @ d_)))); want = unit(d_ * np.cos(np.radians(bend)) + np.cross(ax, d_) * np.sin(np.radians(bend))); qf = qmul(between(f1, want), qu)
        for b, q in (("clavicle", qc), ("upperarm", qu), ("lowerarm", qf)): out[f"{b}_{s}"] = q
    return out


def mix(a, b, t): return {k: qmul(slerp(qmul(b[k], qinv(a[k])), t), a[k]) for k in b}


def weights(o, names):
    g = {v.index: v.name for v in o.vertex_groups}; at = {b: i for i, b in enumerate(names)}; W = np.zeros((len(o.data.vertices), len(names)))
    for v in o.data.vertices:
        for w in v.groups:
            if g[w.group] in at: W[v.index, at[g[w.group]]] += w.weight
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); return i, w / np.maximum(w.sum(1, keepdims=True), 1e-9)


class Cuts(dict):
    """how a T-shirt is cut: the two friends by hand, anybody else from the clothes in their own row of the cast"""
    def __missing__(s, n):
        import street
        q = street.CROWD[n]; w = [w[1] for w in q[10] if w[0] == "top"][-1]
        if w.get("collar") or w.get("under") or w["sleeve"] < .2: raise SystemExit(f"{n} does not wear a plain T-shirt")
        s[n] = dict(sleeve=min(w["sleeve"] * 1.2, 1.9), hem_at=w["hem_at"] + .008, neck=w["neck"], wide=w.get("wide", .070), ease=max(.018, w["ease"] * 1.5), modest=int(q[3] == street.F), bend=1.6 if q[3] == street.F else .6, even=4 if q[3] == street.F else 1); return s[n]


CUT = Cuts(jonas=dict(sleeve=.56, hem_at=.045, neck=.004, wide=.080, ease=.020), kaew=dict(sleeve=.50, hem_at=-.040, neck=.022, wide=.070, ease=.016, modest=1, bend=1.6, even=4))


def dump(n):
    import bpy, story, export, body, dress
    p = story.person(n)[0]; story.NOW_[0] = n; o, rig, J = export.body.make(p); export.bind(o, J); names = [b.name for b in rig.data.bones]; head = np.array([b.head_local[:] for b in rig.data.bones]); par = [names.index(b.parent.name) if b.parent else -1 for b in rig.data.bones]; q = CUT[n]
    zh = J["l-upper-leg"].z + .04 - q["hem_at"]; g = dress.tailor(o, J, "helper-tights", "tee", lambda P, arm, sl, leg: [np.where(arm > .5, q["sleeve"] - sl, max(.02, q["sleeve"] - .1)), np.where(arm > .5, 1, P[:, 2] - max(zh, J["l-upper-leg"].z + .012)), dress.neck_line(P, J, q["neck"], q["wide"], 0) - P[:, 2]])
    dress.ease_joints(g, 10, ("upperarm", "clavicle", "spine", "lowerarm", "pelvis", "thigh")); b = body.part(o, "skinny", [i for i in body.ids(o, "body")])
    tri = lambda m: (m.data.calc_loop_triangles(), np.array([t.vertices[:] for t in m.data.loop_triangles]))[1]; P = lambda m: np.array([v.co[:] for v in m.data.vertices]); gi, gw = weights(g, names); bi, bw = weights(b, names); _p, arm, sl, _l = dress.fields(g, J)
    poly = [list(f.vertices) for f in g.data.polygons]; ln = np.array([len(f) for f in poly]); np.savez(f"{WORK}/drape-{n}.npz", names=names, parent=par, head=head, gP=P(g), gN=dress._nor(g), gT=tri(g), gL=ln, gF=np.concatenate(poly), gi=gi, gw=gw, bP=P(b), bT=tri(b), bi=bi, bw=bw, arm=arm, sl=sl, J=json.dumps({k: list(v) for k, v in J.items()}), zh=zh)
    e = np.array([e.vertices[:] for e in g.data.edges]); L = np.linalg.norm(P(g)[e[:, 0]] - P(g)[e[:, 1]], axis=1) * 1e3; print("DUMP", n, "cloth", len(g.data.vertices), "points, threads", np.percentile(L, [5, 50, 95]).round(1), "mm; body", len(b.data.vertices))


def smooth(P, E, n, k=.5, back_=-.52):
    c = np.maximum(np.bincount(E.ravel(), minlength=len(P)), 1)[:, None]
    for i in range(n * 2): m = np.zeros_like(P); np.add.at(m, E[:, 0], P[E[:, 1]]); np.add.at(m, E[:, 1], P[E[:, 0]]); P = P + (k if i % 2 == 0 else back_) * (m / c - P)
    return P


def acted(o, lead, keys):
    """an object goes through whole poses, straight from each to the next"""
    from bpy_extras import anim_utils
    o.shape_key_add(name="Basis"); at = [lead] + [f for f, _ in keys]
    for i, (f, P) in enumerate(keys):
        k = o.shape_key_add(name=f"k{i}"); k.data.foreach_set("co", P.astype("f").ravel()); k.value = 0; k.keyframe_insert("value", frame=at[i]); k.value = 1; k.keyframe_insert("value", frame=f)
        if i + 1 < len(keys): k.value = 0; k.keyframe_insert("value", frame=at[i + 2])
    ad = o.data.shape_keys.animation_data
    for fc in anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot).fcurves:
        for kp in fc.keyframe_points: kp.interpolation = "LINEAR"


def fall(n, fine=0, lead=6, move=26, rest=14, bend=.6, mass=.18, stretch=18., friction=18., loose=.7, selfc=0, lead_by=.35, pull=6., name="", only="", keep=0, places=None):
    """the shirt goes on with the arms half out, then they go to each place in turn while the cloth follows"""
    import bpy
    t0 = time.time(); D = dict(np.load(f"{WORK}/drape-{n}.npz")); J = json.loads(str(D["J"])); names = [str(x) for x in D["names"]]; D["names"] = names; par, head = D["parent"], D["head"]; places = places or [PLACES[int(q)] for q in only.split("+")] if only else places or PLACES
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    # his body, without what no cloth can touch, and without the inside of the upper arm: pinched between two skins, cloth only tangles
    B = D["bP"]; nm = np.array(names); use = (B[:, 2] > J["l-upper-leg"][2] - .22) & (B[:, 2] < J["neck"][2] + .055) & ~np.isin(nm[D["bi"][:, 0]], [b for b in names if b.startswith(("hand", "index", "middle", "ring", "pinky", "thumb"))]); bT = D["bT"]; fn = unit(np.cross(B[bT[:, 1]] - B[bT[:, 0]], B[bT[:, 2]] - B[bT[:, 0]])); mid = B[bT].mean(1); inner = np.zeros(len(bT), bool)
    for q in (1, -1): S_, E_ = np.array(J["l-shoulder"]) * [q, 1, 1], np.array(J["l-elbow"]) * [q, 1, 1]; u = unit(E_ - S_); al = ((mid - S_) @ u) / np.linalg.norm(E_ - S_); arm_ = np.array([nm[i].startswith("upperarm") for i in D["bi"][bT[:, 0], 0]]); inner |= arm_ & (al < .55) & (mid[:, 0] * q > 0) & (fn @ unit(np.array([-q, 0, -.9])) > .25)
    idx = -np.ones(len(B), int); idx[use] = np.arange(use.sum()); shown = idx[bT[use[bT].all(1)]]; pinched = idx[bT[use[bT].all(1) & ~inner]]; bi, bw = D["bi"][use], D["bw"][use]; bare = B[use]; fat = np.interp(bare[:, 2], [float(D["zh"]) + .085, float(D["zh"]) + .125], [CUT[n].get("over", .012), 0]); flat_ = bare.copy()
    if CUT[n].get("modest"):  # an ordinary loose T-shirt with proper things under it: the cloth falls over one smooth, even front
        sh_ = J["l-shoulder"]; lo = float(D["zh"]) + .05; g_ = np.interp(bare[:, 2], [lo, lo + .06, sh_[2] - .04, sh_[2] + .01], [0, 1, 1, 0]) * np.interp(np.abs(bare[:, 0]), [abs(sh_[0]) * .80, abs(sh_[0]) * 1.02], [1, 0]) * np.interp(bare[:, 1], [sh_[1] - .02, sh_[1] + .02], [1, 0]); e_ = np.concatenate([shown[:, [0, 1]], shown[:, [1, 2]], shown[:, [2, 0]]]); e_ = np.concatenate([e_, e_[:, ::-1]]); c_ = np.maximum(np.bincount(e_[:, 0], minlength=len(bare)), 1)[:, None]
        for _ in range(260): m_ = np.zeros_like(flat_); np.add.at(m_, e_[:, 0], flat_[e_[:, 1]]); flat_ += (m_ / c_ - flat_) * (.6 * g_)[:, None]
        nrm_ = facing(flat_, shown); lack = np.maximum(((bare - flat_) * nrm_).sum(1), 0) * g_; print("MODEST smoothed by up to %.1f mm" % (lack.max() * 1e3)); flat_ += nrm_ * (g_ * (.004 + .55 * lack.max()))[:, None]
    B = flat_ + facing(flat_, shown) * fat[:, None]  # it falls over what is worn on the hips, not over the hips
    from mathutils.kdtree import KDTree; t_ = KDTree(len(bare)); [t_.insert(q, i) for i, q in enumerate(bare.tolist())]; t_.balance(); push = flat_ - bare; hit = [t_.find_n(q, 8) for q in D["gP"].tolist()]; w_ = np.array([[1 / (h[2] + .003) ** 2 for h in r] for r in hit]); push = (push[np.array([[h[1] for h in r] for r in hit])] * (w_ / w_.sum(1, keepdims=True))[..., None]).sum(1)  # the cloth starts outside what it falls on, by one even breadth
    faces, o = [], 0
    for l in D["gL"]: faces.append(D["gF"][o:o + l].tolist()); o += l
    me = bpy.data.meshes.new("tee"); G0 = D["gP"] + push + D["gN"] * (.006 + CUT[n]["ease"] * np.interp(D["arm"], [0, .5, 1], [.35, .45, loose]))[:, None]; me.from_pydata(G0.tolist(), [], faces); g = bpy.data.objects.new("tee", me); bpy.context.collection.objects.link(g)
    full = np.zeros((len(G0), len(names))); np.add.at(full, (np.repeat(np.arange(len(G0)), 4), D["gi"].ravel()), D["gw"].ravel())
    if fine:
        for j in np.flatnonzero(full.sum(0) > 1e-6): v = g.vertex_groups.new(name=names[j]); [v.add([int(i)], float(full[i, j]), "REPLACE") for i in np.flatnonzero(full[:, j] > 1e-4)]
        m = g.modifiers.new("s", "SUBSURF"); m.levels = fine; m.boundary_smooth = "PRESERVE_CORNERS"; me = bpy.data.meshes.new_from_object(g.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get()); vg = [x.name for x in g.vertex_groups]; bpy.data.objects.remove(g); g = bpy.data.objects.new("tee", me); bpy.context.collection.objects.link(g); full = np.zeros((len(me.vertices), len(names)))
        for v in me.vertices:
            for w in v.groups: full[v.index, names.index(vg[w.group])] += w.weight
    gi = np.argsort(-full, 1)[:, :4]; gw = np.take_along_axis(full, gi, 1); gw /= np.maximum(gw.sum(1, keepdims=True), 1e-9); E = np.array([e.vertices[:] for e in me.edges]); me.calc_loop_triangles(); T = np.array([t.vertices[:] for t in me.loop_triangles]); G1 = np.array([v.co[:] for v in me.vertices])
    # how firmly each point is led: a sleeve by its arm, the collar by the neck, the rest hardly at all
    on = full[:, [i for i, x in enumerate(names) if x.startswith(("upperarm", "lowerarm"))]].sum(1); ed_, cn = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_counts=True); rim = np.unique(ed_[cn == 1]); col = np.zeros(len(G1)); up_ = rim[(G1[rim, 2] > J["l-shoulder"][2] - .06) & (np.abs(G1[rim, 0]) < abs(J["l-shoulder"][0]) * .8)]; col[np.array([np.linalg.norm(G1[up_] - q, axis=1).min() < .012 for q in G1])] = 1
    
    still = {f"{b}_{s}": np.array([0, 0, 0, 1.]) for b in ("clavicle", "upperarm", "lowerarm") for s in "lr"}; stops = [still] + [turns(D, p) for p in places]; frames = lead + move + rest; got = []; from bpy_extras import anim_utils
    import flesh_use as flesh; real_ = flesh.ready(n); print("FLESH", n, "on" if real_ else "off")
    if real_:  # the shirt is led by the skin next to it, so it goes where the flesh goes
        tb = KDTree(len(bare)); [tb.insert(q, i) for i, q in enumerate(bare.tolist())]; tb.balance(); hb = [tb.find_n(q, 6) for q in G1.tolist()]; jb = np.flatnonzero(use)[np.array([[h[1] for h in r] for r in hb])]; wb = np.array([[1 / (h[2] + .006) ** 2 for h in r] for r in hb]); wb /= wb.sum(1, keepdims=True); I2, W2 = flesh.spread(gi, gw, names, head, G1)
    turned = lambda q: flesh.body(n, D, *q, base=B, use=use)[0] if real_ else go(B, *screw(bi, bw, *q))
    def ledby(q):
        if not real_: return go(G1, *screw(gi, gw, *q))
        w, Q2, T2 = flesh.pose(n, D, *q); return go(G1 + (flesh.moves(n, w)[jb] * wb[..., None]).sum(1), *screw(I2, W2, Q2, T2))
    for b, place in zip(stops[1:], places):  # every place from the same start, by the shortest way
        bT = pinched if place[1][2] < -.45 else shown  # with the arm up there is room under it, and the cloth must know the whole arm
        hard = place[1][2] > .3; near_ = np.clip((on - .08) / .4, 0, 1) if hard else np.clip((on - .25) / .5, 0, 1); led = np.maximum((.85 if hard else lead_by) * near_, .5 * col) + .01; g.vertex_groups.clear(); v = g.vertex_groups.new(name="led"); [v.add([int(i)], float(min(q, .9)), "REPLACE") for i, q in enumerate(led)]  # over the head the sleeve has no way to go but with the arm
        way = [(lead + round(move * i / 8), bones_at(names, par, head, mix(still, b, (lambda t: t * t * (3 - 2 * t))(i / 8)))) for i in range(1, 9)]
        bm = bpy.data.meshes.new("him"); bm.from_pydata(B.tolist(), [], bT.tolist()); c = bpy.data.objects.new("him", bm); bpy.context.collection.objects.link(c); acted(c, lead, [(f, turned(q)) for f, q in way]); acted(g, lead, [(f, ledby(q)) for f, q in way])  # the shirt is led by the arm it is on, softly, and falls as it likes
        c.modifiers.new("c", "COLLISION"); c.collision.thickness_outer, c.collision.cloth_friction = .0025, friction
        m = g.modifiers.new("cloth", "CLOTH"); s = m.settings; s.quality, s.mass, s.air_damping = 9, mass * (.25 if fine else 1), 1.5; s.tension_stiffness = s.compression_stiffness = stretch; s.shear_stiffness, s.bending_stiffness = 6, CUT[n].get("bend", bend); s.tension_damping = s.compression_damping = 8; s.bending_damping = .6; k = m.collision_settings; k.collision_quality, k.distance_min, k.use_self_collision = 4, .003, bool(selfc); k.self_distance_min = .003; m.point_cache.frame_start, m.point_cache.frame_end = 1, frames; s.vertex_group_mass, s.pin_stiffness = "led", pull
        sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, frames
        for f in range(1, frames + 1): sc.frame_set(f)
        e = g.evaluated_get(bpy.context.evaluated_depsgraph_get()); got.append(np.array([v.co[:] for v in e.data.vertices])); g.modifiers.remove(m); g.shape_key_clear(); g.data.vertices.foreach_set("co", G1.astype("f").ravel()); bpy.data.objects.remove(c); sc.frame_set(1); print("PLACE", len(got), round(time.time() - t0), "s", flush=True)
    me = g.data
    got = [smooth(P, E, CUT[n].get("even", 1)) for P in got]; Q = [bones_at(names, par, head, t) for t in stops[1:]]; R = [back(P, *screw(gi, gw, *q)) for P, q in zip(got, Q)]
    np.savez(f"{WORK}/fall-{n}{name}.npz", R=np.array(R), P=np.array(got), T=T, E=E, gi=gi, gw=gw, d=np.array([unit(np.array(p[1])) for p in places]), names=names)
    if keep:  # only some places were done again: they take their seats among the others
        old = dict(np.load(f"{WORK}/fall-{n}.npz")); now = dict(np.load(f"{WORK}/fall-{n}{name}.npz"))
        for a_, q in enumerate(only.split("+")): old["R"][int(q)], old["P"][int(q)] = now["R"][a_], now["P"][a_]
        np.savez(f"{WORK}/fall-{n}.npz", **old)
    st = [np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) for P in got]; base = np.linalg.norm(G1[E[:, 0]] - G1[E[:, 1]], axis=1)
    print("FALL", n, len(got[0]), "points,", frames, "frames,", round(time.time() - t0), "s; stretch 99%", [round(float(np.percentile(x / base, 99)), 2) for x in st], "furthest correction mm", [round(float(np.linalg.norm(r - R[0], axis=1).max() * 1e3)) for r in R], flush=True)
    os.environ.get("SHOW") and show(n, name, got, T, [go(bare, *screw(bi, bw, *q)) for q in Q], shown)


def show(n, name, G, T, B, bT, views=((.55, "a"), (-.9, "b"))):
    """grey pictures, lit from the side"""
    import bpy, math
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    sc = bpy.context.scene; sc.render.engine = "BLENDER_WORKBENCH"; sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "OBJECT"; sc.display.shading.show_cavity = True; sc.display.shading.cavity_type = "WORLD"; sc.display.render_aa = "8"; sc.render.resolution_x = sc.render.resolution_y = 560; sc.view_settings.view_transform = "Standard"
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 85; mid = np.r_[0, 0, np.median(G[0][:, 2]) + .06]
    for i, (g, b) in enumerate(zip(G, B)):
        obs = []
        for P, F, col in ((g, T, (.86, .86, .84, 1)), (b, bT, (.62, .42, .34, 1))): m = bpy.data.meshes.new("m"); m.from_pydata(P.tolist(), [], F.tolist()); m.shade_smooth(); x = bpy.data.objects.new("m", m); x.color = col; sc.collection.objects.link(x); obs.append(x)
        for a, tag in views:
            d = 2.75; cam.location = mid + np.array([math.sin(a) * d, -math.cos(a) * d, .18]); from mathutils import Vector; cam.rotation_euler = (Vector(mid) - cam.location).to_track_quat("-Z", "Y").to_euler(); sc.render.filepath = f"{WORK}/fall/{n}{name}-{i}{tag}.png"; bpy.ops.render.render(write_still=True)
        for x in obs: bpy.data.objects.remove(x)
    print("SHOWN", len(G))

# ------------------------------------------------ into the person, and into the game
def ready(n): return not os.environ.get("NODRAPE") and os.path.exists(f"{WORK}/fall-{n}.npz")
def facing(P, T): N = np.zeros_like(P); F = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); [np.add.at(N, T[:, i], F) for i in range(3)]; return unit(N)


def trim(F, rounds=10):
    """an edge is cut with scissors: along every hem and the collar the points are drawn into one even line, and the cloth next to it follows"""
    T = F["T"]; ed, c = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_counts=True); rim = ed[c == 1]; r = np.r_[rim, rim[:, ::-1]]; on = np.zeros(len(F["R"][0]), bool); on[rim] = True; deg = np.maximum(np.bincount(r[:, 0], minlength=len(on)), 1)[:, None]; e = np.r_[ed, ed[:, ::-1]]; de = np.maximum(np.bincount(e[:, 0], minlength=len(on)), 1)[:, None]; ring = np.zeros(len(on), bool); ring[e[on[e[:, 0]], 1]] = True; ring &= ~on
    for key in ("R", "P"):
        for k in range(len(F[key])):
            Q = F[key][k].copy()
            for i in range(rounds * 2): m = np.zeros_like(Q); np.add.at(m, r[:, 0], Q[r[:, 1]]); Q += np.where(on[:, None], (m / deg - Q) * (.55 if i % 2 == 0 else -.50), 0)
            for _ in range(2): m = np.zeros_like(Q); np.add.at(m, e[:, 0], Q[e[:, 1]]); Q += np.where(ring[:, None], (m / de - Q) * .5, 0)
            F[key][k] = Q


PUSH = {}
def clear(X, n, gap=.0045):
    """in every place the shirt lies outside the waistband it hangs over, by the thickness of the cloth"""
    from mathutils.bvhtree import BVHTree
    F, _N = kept(n); low = [A for a, A in X["parts"] if a in ("trousers", "skirt")]
    if not low: return
    A = np.concatenate(low); V = A[:, :3].astype("f8"); tree = BVHTree.FromPolygons(V.tolist(), np.arange(len(V)).reshape(-1, 3).tolist()); top = V[:, 2].max(); E = np.r_[F["E"], F["E"][:, ::-1]]; deg = np.maximum(np.bincount(E[:, 0], minlength=len(F["R"][0])), 1)[:, None]; mid = np.array([0, np.median(V[:, 1])]); out = []; most = 0
    for P in F["R"]:
        P = P.copy()
        for _ in range(4):
            D = np.zeros_like(P)
            for i in np.flatnonzero(P[:, 2] < top + .01):
                p = P[i]; d = np.r_[p[:2] - mid, 0]; d /= max(np.linalg.norm(d), 1e-6); o = np.r_[mid + d[:2] * .45, p[2]]; h = tree.ray_cast(o.tolist(), (-d).tolist(), .45)  # the outermost sheet of the waistband on this side of the body
                if h[0] is not None: D[i] = d * np.clip((np.array(h[0]) - p) @ d + gap, 0, .05)
            G = D.copy()
            for _ in range(3): m = np.zeros_like(G); np.add.at(m, E[:, 0], G[E[:, 1]]); m = m / deg; G = np.where((np.linalg.norm(m, axis=1) > np.linalg.norm(G, axis=1))[:, None], m, G)
            P += G; most = max(most, np.linalg.norm(G, axis=1).max())
            if np.linalg.norm(D, axis=1).max() < .0008: break
        out.append(P)
    PUSH[n] = np.array(out); print("CLEAR", n, "of the waistband, by up to %.1f mm" % (most * 1e3))


class Near:
    """the nearest points, with or without SciPy (Blender has none)"""
    def __init__(s, P):
        s.P = np.asarray(P, "f8")
        try: from scipy.spatial import cKDTree; s.t = cKDTree(s.P); s.sp = True
        except ImportError: from mathutils.kdtree import KDTree; s.t = KDTree(len(s.P)); [s.t.insert(q, i) for i, q in enumerate(s.P.tolist())]; s.t.balance(); s.sp = False
    def __call__(s, Q, k=1):
        if s.sp: d, i = s.t.query(Q, k=k); return d, i
        h = [s.t.find_n(q, k) for q in np.asarray(Q).tolist()]; d, i = np.array([[x[2] for x in r] for r in h]), np.array([[x[1] for x in r] for r in h]); return (d[:, 0], i[:, 0]) if k == 1 else (d, i)


HUNG = {}
def with_skin(D, T, E, G, on):
    """every thread moves with the skin under it: a sleeve with the arm, the rest with the trunk. So between two places the cloth goes where the skin goes, and nothing comes through"""
    import calm
    n = len(D["names"]); W = np.zeros((len(D["bP"]), n)); np.add.at(W, (np.repeat(np.arange(len(W)), 4), D["bi"].ravel()), D["bw"].ravel()); arm = np.array([x.startswith(("upperarm", "lowerarm")) for x in D["names"]]); mine = arm[D["bi"][:, 0]]; hand = np.array([x.startswith(("hand", "index", "middle", "ring", "pinky", "thumb", "head")) for x in D["names"]])[D["bi"][:, 0]]; got = []
    for m in (mine, ~mine & ~hand): ids = np.flatnonzero(m); d, i = Near(D["bP"][ids])(G, 8); w = 1 / (d + .004) ** 2; got.append((W[ids[i]] * (w / w.sum(1, keepdims=True))[..., None]).sum(1))
    t = np.clip((on - .25) / .5, 0, 1)[:, None]; t = t * t * (3 - 2 * t); w = got[0] * t + got[1] * (1 - t); mean = calm.ring_smooth(E, len(G))
    for _ in range(4): w = .5 * w + .5 * mean(w)
    i = np.argsort(-w, 1)[:, :4]; w = np.take_along_axis(w, i, 1); return i, w / w.sum(1, keepdims=True)


def links(E, n):
    c = np.maximum(np.bincount(E.ravel(), minlength=n), 1)[:, None]
    def mean(P): m = np.zeros_like(P); np.add.at(m, E[:, 0], P[E[:, 1]]); np.add.at(m, E[:, 1], P[E[:, 0]]); return m / c
    return mean
def cling(D, G, on, k=8):
    """the skin each point of cloth lies on: a sleeve's on the arm, the rest on the trunk"""
    arm = np.array([x.startswith(("upperarm", "lowerarm")) for x in D["names"]]); hand = np.array([x.startswith(("hand", "index", "middle", "ring", "pinky", "thumb", "head")) for x in D["names"]])[D["bi"][:, 0]]; mine = arm[D["bi"][:, 0]]; I, W_ = [], []
    for m in (mine, ~mine & ~hand): ids = np.flatnonzero(m); q, i = Near(D["bP"][ids])(G, k); w = 1 / (q + .008) ** 2; I.append(ids[i]); W_.append(w / w.sum(1, keepdims=True))
    s = np.clip((on - .25) / .5, 0, 1)[:, None]; return None, np.concatenate(I, 1), np.concatenate([W_[0] * s, W_[1] * (1 - s)], 1)[..., None]


def hung(n):
    """what fell, made to hang evenly (calm.py), clear of the body in every place, and carried by the skin it lies on"""
    if n in HUNG: return HUNG[n]
    import flesh_use as flesh
    if flesh.ready(n) and os.path.exists(f"{WORK}/shirt-{n}.npz") and os.path.getmtime(f"{WORK}/shirt-{n}.npz") > os.path.getmtime(f"{WORK}/fall-{n}.npz"): HUNG[n] = dict(np.load(f"{WORK}/shirt-{n}.npz")); return HUNG[n]  # learned already (shirt_learn.py)
    import calm, flesh_use as flesh; real_ = flesh.ready(n)
    F = dict(np.load(f"{WORK}/fall-{n}.npz")); D = dict(np.load(f"{WORK}/drape-{n}.npz")); names = [str(x) for x in D["names"]]; D["names"] = names; T, E = F["T"], F["E"]; arm = np.array([x.startswith(("upperarm", "lowerarm")) for x in names]); on = np.clip((arm[F["gi"]] * F["gw"]).sum(1) * 1.4, 0, 1); B, bT = D["bP"], D["bT"]; low, high = F["P"][0][:, 2].min() - .05, F["P"][5][:, 2].max() + .05; hand = np.array([x.startswith(("hand", "index", "middle", "ring", "pinky", "thumb", "head")) for x in names]); use = np.flatnonzero((B[:, 2] > low) & (B[:, 2] < high + .2) & ~hand[D["bi"][:, 0]]); worst = []; gi, gw = with_skin(D, T, E, F["R"][2], on)
    for k, p in enumerate(PLACES):
        t = bones_at(names, D["parent"], D["head"], turns(D, p)); B_ = flesh.body(n, D, *t)[0] if real_ else go(B, *screw(D["bi"], D["bw"], *t)); BN = facing(B_, bT)[use]; BP = B_[use]
        mine = arm[D["bi"][use, 0]]; KS = [(np.flatnonzero(w), Near(BP[w])) for w in (mine, ~mine)]  # a sleeve is kept clear of its arm and the rest of the trunk: in the fold between the two the nearest skin is the wrong one half the time
        def near(Q): a, b = (ids[K(Q)[1]] for ids, K in KS); return np.where(on > .5, a, b)
        Q = calm.calm(F["P"][k], T, E, on, gap=.0055 + .0055 * np.clip((on - .3) / .4, 0, 1), body=(near, BP, BN)); i = near(Q); worst.append(float(((Q - BP[i]) * BN[i]).sum(1).min() * 1e3)); F["P"][k] = Q; F["R"][k] = back(Q, *(screw(gi, gw, *t) if not real_ else screw(*flesh.spread(gi, gw, names, D["head"], F["R"][2]), *flesh.pose(n, D, *t)[1:])))
    if real_:  # what the cloth does of itself, and what it does because the skin under it moves. The second is known for every pose, not for six
        ride = [np.stack([(q_[NB_[1]] * NB_[2]).sum(1) for q_ in flesh.load(n)[s].astype("f8")]) for NB_ in [cling(D, F["R"][2], on)] for s in ("left", "right")]; LE = links(E, len(on))
        for _ in range(14): ride = [np.stack([.4 * r + .6 * LE(r) for r in q_]) for q_ in ride]
        own = []
        for k, p in enumerate(PLACES): w = flesh.pose(n, D, *bones_at(names, D["parent"], D["head"], turns(D, p)))[0]; own.append(F["R"][k] - np.tensordot(w[0], ride[0], 1) - np.tensordot(w[1], ride[1], 1))
        own = np.array(own); C_ = flesh.load(n)["C"]; dd = np.array([unit(np.array(p[1])) for p in PLACES]); six = np.exp(-(np.arccos(np.clip(C_ @ dd.T, -1, 1)) / .5) ** 2); six /= six.sum(1, keepdims=True); more = np.tensordot(six, own - own[0], 1); side = np.clip((np.abs(own[0][:, 0]) - .005) / .07, 0, 1); side = (side * side * (3 - 2 * side))[:, None]
        col = ride[0] + ride[1]; col[:len(C_)] += more * side; F["cols"] = col; F["base"] = own[0]
    F["gi"], F["gw"] = gi, gw; print("HUNG", n, "evenly; nearest to the skin in each place, mm", np.round(worst, 1).tolist()); HUNG[n] = F; return F


def kept(n):
    """the shirt in the arms-out frame every body is stored in: points and light directions for each place"""
    F = {k: v.copy() for k, v in hung(n).items()}
    if "base" in F: F["R"] = F["base"][None]; F["P"] = F["P"][:1]; trim(F); F["R"] = PUSH.get(n, F["R"]); return F, facing(F["R"][0], F["T"])[None]  # every other place comes from the shapes
    trim(F); F["R"] = PUSH.get(n, F["R"]); D = dict(np.load(f"{WORK}/drape-{n}.npz")); D["names"] = [str(x) for x in D["names"]]; N = []
    for p, P in zip(PLACES, F["P"]): r, _d = screw(F["gi"], F["gw"], *bones_at(D["names"], D["parent"], D["head"], turns(D, p))); N.append(qrot(qinv(r), facing(P, F["T"])))
    return F, np.array(N)


def tee(X, n):
    """his shirt in place of the old one, still without its hems"""
    F, N = kept(n); P, T = F["R"][0], F["T"]; parts = X["parts"]; old = next(A for a, A in parts if a == "top"); at = [X["bones"].index(str(b)) for b in F["names"]]; c = T.ravel(); A = np.zeros((len(c), 23), "f8"); A[:, :3] = P[c]; A[:, 3:6] = N[0][c]; A[:, 6:9] = np.repeat(unit(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])), 3, 0); A[:, 11:15] = np.median(old[:, 11:15], 0); A[:, 15:19] = np.array(at)[F["gi"]][c]; A[:, 19:23] = F["gw"][c]
    parts[:] = [(a, A.astype("<f4") if a == "top" else B) for a, B in parts]; print("TEE", n, len(T), "triangles for", len(old) // 3)


def hems(X, deep=.013, thick=.0016):
    """cloth ends in an edge turned in on itself, never in a line as thin as paper"""
    parts = X["parts"]
    for i, (a, A) in enumerate(parts):
        if a != "top": continue
        A = A.astype("f8"); U, first, inv = np.unique((A[:, :3] * 1e5).round().astype(int), axis=0, return_index=True, return_inverse=True); f = inv.ravel().reshape(-1, 3); P = A[first, :3]; N = A[first, 3:6]; E = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); third = np.concatenate([f[:, 2], f[:, 0], f[:, 1]]); key, c = np.unique(np.sort(E, 1), axis=0, return_counts=True); lone = set(map(tuple, key[c == 1])); go_ = np.array([tuple(sorted(e)) in lone for e in E.tolist()]); E, third = E[go_], third[go_]; inn = np.zeros_like(P); [np.add.at(inn, E[:, j], P[third] - P[E].mean(1)) for j in (0, 1)]
        r = np.unique(E); nb = {v: [] for v in r.tolist()}; [(nb[x].append(y), nb[y].append(x)) for x, y in E.tolist()]; tan = np.array([unit(P[nb[v][0]] - P[nb[v][-1]]) for v in r.tolist()]); d = inn[r] - (inn[r] * tan).sum(1, keepdims=True) * tan - (inn[r] * N[r]).sum(1, keepdims=True) * N[r]; d = unit(d); order = {v: k for k, v in enumerate(r.tolist())}
        for _ in range(3): d = unit(d + np.array([d[[order[w] for w in nb[v]]].mean(0) for v in r.tolist()]))
        rows = []; [rows.append(np.concatenate([P[r] + d * u - N[r] * t, m], 1)) for u, t, m in ((0, 0, N[r]), (-.0008, thick * .5, unit(-d + .2 * N[r])), (.0004, thick, unit(-N[r] - d)), (deep, thick * 2.8, -N[r]))]; out = []
        for x, y in E.tolist():
            for j in range(3):
                a_, b_ = rows[j], rows[j + 1]; p, q = order[x], order[y]
                for t in (((a_, q, x if 0 else y), (a_, p, x), (b_, p, x)), ((a_, q, y), (b_, p, x), (b_, q, y))):
                    V = np.zeros((3, 23)); [V.__setitem__((k, slice(None)), np.r_[R_[w], np.zeros(3), A[first[v], 9:23]]) for k, (R_, w, v) in enumerate(t)]; V[:, 6:9] = unit(np.cross(V[1, :3] - V[0, :3], V[2, :3] - V[0, :3])); out.append(V)
        parts[i] = (a, np.concatenate([A, np.concatenate(out)]).astype("<f4")); print("HEMS", len(out), "triangles")


def sewing(P, T):
    """how far each point lies from the edge of the collar, and from the nearest other edge: where the rib is knitted and the hems are stitched"""
    ed, c = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_counts=True); ed = ed[c == 1]; near = {}; [(near.setdefault(int(a), []).append(int(b)), near.setdefault(int(b), []).append(int(a))) for a, b in ed]; left, loops = set(near), []
    while left:
        go_, ring = [left.pop()], []
        while go_: v = go_.pop(); ring.append(v); new = [w for w in near[v] if w in left]; left.difference_update(new); go_ += new
        loops.append(ring)
    neck = max(loops, key=lambda r: P[r, 2].mean() - abs(P[r, 0].mean()) * 9)
    def off(edges): a, b = P[edges[:, 0]], P[edges[:, 1]]; d = b - a; L = np.maximum((d * d).sum(1), 1e-12); return np.array([np.linalg.norm(q - (a + np.clip(((q - a) * d).sum(1) / L, 0, 1)[:, None] * d), axis=1).min() for q in P])
    mine = np.isin(ed[:, 0], neck); print("SEWN", len(loops), "edges"); return np.stack([off(ed[mine]), off(ed[~mine])], 1)


def pack_flesh(n, vs, ix, first, kinds=(2,)):
    """skin and shirt together: what each point does in every shape (flesh_learn.py), and arm bones that share their twist along the limb. Two half-float texels a point and shape"""
    import flesh_use as flesh
    F, D = kept(n)[0], dict(np.load(f"{WORK}/drape-{n}.npz")); L = flesh.load(n); names = [str(x) for x in D["names"]]; B = D["bP"].astype("f8"); BT = D["bT"]; o = (np.cross(B[BT[:, 1]] - B[BT[:, 0]], B[BT[:, 2]] - B[BT[:, 0]]) * (B[BT].mean(1) - B.mean(0))).sum() > 0; BT = BT if o else BT[:, ::-1]; skin_ = (L["left"] + L["right"]).astype("f8"); base, cols, T = F["R"][0], F["cols"], F["T"]; K = len(cols); BN, CN = facing(B, BT), facing(base, T); dSN = np.stack([facing(B + q, BT) - BN for q in skin_]); dCN = np.stack([facing(base + q, T) - CN for q in cols]); seam = np.minimum(sewing(base, T), 1.); H = D["head"]
    NB, NC = Near(B), Near(base); out, blob, at = [], [], 0
    for lv in range(len(vs)):
        q, f = vs[lv], ix[lv].astype(int); P = q["p"][:, :3] / 32767 * 2.2; QN = q["n"][:, :3] / 127.; code = q["n"][:, 3]; W4 = q["w"] / 255.; far_ = q["b"].astype(int); I2, W2 = flesh.spread(far_, W4, names, H, P); arm = np.isin(far_, [names.index(f"{b}_{e}") for b in ("upperarm", "lowerarm") for e in "lr"]).any(1); w8 = (W2 * 255).round(); w8[:, 0] += 255 - w8.sum(1); q["b"][arm] = I2[arm]; q["w"][arm] = np.clip(w8[arm], 0, 255)
        if lv > 1: continue
        head = first if lv == 0 else 0; ids = np.arange(len(q)); d, j = NC(P, 24); mine = np.isin(code, kinds) & (ids >= head) & (d[:, 0] < .11); hue = q["c"][:, :3].astype(int) @ [65536, 256, 1]; own = np.bincount(np.unique(hue[mine & (d[:, 0] < .004)], return_inverse=True)[1]).argmax(); tee_ = np.unique(hue[mine & (d[:, 0] < .004)])[own]; cloth = hue == tee_
        ds, js = NB(P, 12); ws = np.clip((BN[js] * QN[:, None]).sum(2), .02, 1) ** 3 / (ds + 2e-4) ** 2;  # close by and facing the same way, or the chest would lend its shape to the arm
        ws /= ws.sum(1, keepdims=True); bare = (code == 0) & (ids >= head) & (np.abs(skin_[:, js[:, 0]]).max((0, 2)) > 2e-4); sig = np.where(cloth, .004, .028)[:, None]; w = np.exp(-(d / sig) ** 2) + 1e-9 * (d <= d[:, :1]); w /= w.sum(1, keepdims=True); any_ = mine | bare; sel = np.flatnonzero(any_)
        order = np.concatenate([np.arange(head), sel, np.setdiff1d(np.arange(head, len(q)), sel)]); inv = np.empty(len(q), int); inv[order] = ids; vs[lv] = q[order]; g = inv[f]; ix[lv] = g[np.argsort(g.min(1), kind="stable")].astype("<u2"); A = np.zeros((-(-len(sel) // 128) * 128, K, 2, 4), "<f2"); isb = bare[sel]; turn_ = np.where((unit(QN[sel].astype("f8")) * CN[j[sel, 0]]).sum(1) < -.2, -1, 1)[:, None]
        for k in range(K):
            c = (cols[k][j[sel]] * w[sel][..., None]).sum(1); m = (dCN[k][j[sel]] * w[sel][..., None]).sum(1) * turn_ * np.where(cloth[sel], 1, .25)[:, None]; A[:len(sel), k, 0, :3] = np.where(isb[:, None], (skin_[k][js[sel]] * ws[sel][..., None]).sum(1), c); A[:len(sel), k, 1, :3] = np.where(isb[:, None], (dSN[k][js[sel]] * ws[sel][..., None]).sum(1), m)
        lie = inv[sel[(turn_[:, 0] < 0) & cloth[sel]]]; q_ = vs[lv]["p"]; q_[lie, 3] = np.minimum(q_[lie, 3], int(.16 * 32767))  # the turned-in edge lies inside, where no lamp reaches
        uv = np.where(cloth[sel][:, None], (seam[j[sel]] * w[sel][..., None]).sum(1), 1.9); vs[lv]["u"][inv[sel[~isb]]] = ((uv[~isb] + 2) / 4 * 65535).round(); blob.append(A.tobytes()); out.append(dict(first=int(head), n=len(sel), at=at)); at += len(blob[-1])
    print("FLESHED", n, [o["n"] for o in out], "points,", K, "shapes,", at // 1024, "KB; furthest", round(float(np.linalg.norm(skin_, axis=2).max() * 1e3)), "mm skin,", round(float(np.linalg.norm(cols, axis=2).max() * 1e3)), "mm shirt")
    return dict(v=2, k=K, s=float(L["s"]), d=[[round(float(x), 4) for x in v] for v in L["C"]], bend=[float(b) for b in L["bend"]], lod=out), b"".join(blob)


def pack(n, vs, ix, first, kinds=(2,)):
    """for each version of the body: its shirt's points put together after the points of the face, and how each moves in every other place. Two half-float texels a point and place, 128 points to a row"""
    import flesh_use as flesh
    if flesh.ready(n): return pack_flesh(n, vs, ix, first, kinds)
    try: from scipy.spatial import cKDTree; near = lambda P, k: tree.query(P, k); tree = None
    except ImportError: cKDTree = None  # Blender has its own, slower, asked one point at a time
    F, N = kept(n); R, T = F["R"], F["T"]; cen = np.median(R[0], 0); out, blob, at = [], [], 0; seam = np.minimum(sewing(R[0], T), 1.); K = len(R) - 1; dP, dN = R[1:] - R[0], N[1:] - N[0]
    if cKDTree: tree = cKDTree(R[0])
    else:
        from mathutils.kdtree import KDTree; t_ = KDTree(len(R[0])); [t_.insert(q, i) for i, q in enumerate(R[0].tolist())]; t_.balance()
        def near(P, k): h = [t_.find_n(q, k) for q in P.tolist()]; return np.array([[x[2] for x in r] for r in h]), np.array([[x[1] for x in r] for r in h])
    for lv in range(2):
        q, f = vs[lv], ix[lv].astype(int); P = q["p"][:, :3] / 32767 * 2.2; code = q["n"][:, 3]; head = first if lv == 0 else 0; ids = np.arange(len(q)); d, j = near(P, 24); mine = np.isin(code, kinds) & (ids >= head) & (d[:, 0] < .11); hue = q["c"][:, :3].astype(int) @ [65536, 256, 1]; own = np.bincount(np.unique(hue[mine & (d[:, 0] < .004)], return_inverse=True)[1]).argmax(); tee_ = np.unique(hue[mine & (d[:, 0] < .004)])[own]
        cloth = hue == tee_; s = np.where(cloth, .004, .028)[:, None]; w = np.exp(-(d / s) ** 2) + 1e-9 * (d <= d[:, :1]); w /= w.sum(1, keepdims=True); sel = np.flatnonzero(mine); order = np.concatenate([np.arange(head), sel, np.setdiff1d(np.arange(head, len(q)), sel)]); inv = np.empty(len(q), int); inv[order] = ids; vs[lv] = q[order]; g = inv[f]; ix[lv] = g[np.argsort(g.min(1), kind="stable")].astype("<u2")
        A = np.zeros((-(-len(sel) // 128) * 128, K, 2, 4), "<f2")
        for k in range(K): A[:len(sel), k, 0, :3] = (dP[k][j[sel]] * w[sel][..., None]).sum(1); m = (dN[k][j[sel]] * w[sel][..., None]).sum(1); A[:len(sel), k, 1, :3] = m * np.where((unit(q["n"][sel, :3].astype("f8")) * N[0][j[sel, 0]]).sum(1) < -.2, -1, 1)[:, None] * np.where(cloth[sel], 1, .25)[:, None]
        uv = np.where(cloth[sel][:, None], (seam[j[sel]] * w[sel][..., None]).sum(1), 1.9); vs[lv]["u"][inv[sel]] = ((uv + 2) / 4 * 65535).round()
        blob.append(A.tobytes()); out.append(dict(first=int(head), n=len(sel), at=at)); at += len(blob[-1])
    d = F["d"]; phi = np.exp(-(np.arccos(np.clip(d @ d.T, -1, 1)) / .72) ** 2); print("DRAPED", n, [(o["n"]) for o in out], "points,", at // 1024, "KB; furthest", (np.linalg.norm(dP, axis=2).max(1) * 1e3).round(), "mm")
    return dict(v=1, k=K, s=.72, d=[[round(float(x), 4) for x in v] for v in d], m=[[round(float(x), 4) for x in v] for v in np.linalg.inv(phi)], lod=out), b"".join(blob)

if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]; kw = dict(x.split("=") for x in a[2:-1]); {"dump": dump, "fall": fall}[a[0]](a[1], **{k: v if k in ("name", "only") else float(v) if "." in v else int(v) for k, v in kw.items()})
