"""The character engine, part 2d: hair. Locks grow from the scalp, are combed, fall under gravity and slide over the head,
neck and shoulders, then get cut. One set of rules makes every style."""
import bpy, math, numpy as np, random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import body

# len: metres. comb: which way the roots go (back, up, out from the parting). cut: "brow", "jaw", "shoulder" or None
S = dict(
    buzz=None, shaved=None, bald=None, cornrows=None, receding=dict(len=.022, comb=(.7, .2, .1), n=260, lift=.004, skip=.5), crop=dict(len=.030, comb=(-.35, .35, .15), n=380, lift=.007), fade=dict(len=.026, comb=(0, 1, .2), n=260, lift=.012, top=True, curl=.004),
    side_part=dict(len=.046, comb=(.45, .10, .75), n=460, lift=.007, part=.030, short=.45), undercut=dict(len=.085, comb=(.95, .25, .1), n=230, lift=.012, top=True), quiff=dict(len=.070, comb=(.7, .75, .0), n=300, lift=.014, short=.35), curtains=dict(len=.13, comb=(.1, .2, 1), n=300, lift=.011, part=0, short=.55, cut="eye"),
    mullet=dict(len=.21, comb=(.6, .1, .4), n=330, lift=.011, short=.25, cut="shoulder"), pixie=dict(len=.070, comb=(-.2, .1, .8), n=360, lift=.010, part=.025, short=.6), bob=dict(len=.30, comb=(.15, .2, 1), n=380, lift=.017, part=.012, cut="jaw"), bob_fringe=dict(len=.30, comb=(.1, .1, 1), n=320, lift=.013, part=0, cut="jaw", fringe=True),
    shoulder=dict(len=.36, comb=(.15, .1, 1), n=330, lift=.012, part=.02, cut="shoulder"), long=dict(len=.70, comb=(.35, .25, .9), n=270, lift=.017, part=.018, curl=.004, cut="chest", narrow=2.0), long_fringe=dict(len=.70, comb=(.3, .25, .9), n=270, lift=.017, part=0, curl=.004, cut="chest", narrow=2.0, fringe=True), waves=dict(len=.70, comb=(.3, .3, .9), n=270, lift=.021, part=.026, curl=.011, cut="chest", narrow=2.0),
    curls=dict(len=.30, comb=(.1, .5, 1), n=340, lift=.022, part=.01, curl=.017), afro=dict(len=.085, comb=(0, 1, 0), n=620, lift=.006, curl=.007, stand=1), locs=dict(len=.34, comb=(.3, .1, .9), n=150, lift=.016, part=.0, curl=.002, narrow=.45),
    ponytail=dict(len=.34, tie=(.092, .062), n=340, lift=.008, narrow=1.2), man_bun=dict(len=.0, tie=(.085, .070), n=280, lift=.006, bun=.028), low_bun=dict(len=.0, tie=(.092, -.030), n=320, lift=.005, bun=.040), top_knot=dict(len=.0, tie=(.045, .118), n=300, lift=.006, bun=.036), braid=dict(len=.42, tie=(.090, -.025), n=300, lift=.005, plait=True))


def strands(p, size=512, seed=3):
    """picture of 4 locks side by side: rgb = light and dark hairs, alpha = where there is hair. bottom row = the tips"""
    r = np.random.default_rng(seed); a, l = np.zeros((size, size), "f"), np.zeros((size, size), "f"); y = np.arange(size) / size; X = np.arange(size)[None]
    for k in range(4):
        x0 = k * size / 4
        for _ in range(46):
            u = r.uniform(.07, .93); w = r.uniform(.7, 1.7); tip = r.uniform(0, .5) ** 1.3 + .20 * abs(u - .5) * 2; sway = r.normal(0, 3) * (1 - y) ** 1.6 + r.normal(0, 2) * np.sin(y * r.uniform(2, 6) + r.uniform(0, 6)); x = x0 + u * size / 4 + sway; g = np.exp(-((X - x[:, None]) / w) ** 2) * (np.clip((y - tip) / .10, 0, 1) * np.clip((1.02 - y) / .03, 0, 1))[:, None]; m = g > a; l[m] = r.uniform(.55, 1.35); a = np.maximum(a, g)
    return l, np.clip(a * 1.5, 0, 1)


def grow(o, J, p, cloth=()):
    """returns the hair mesh, or None when the skin picture does it all"""
    s = S.get(p["hair"]["style"]); r = random.Random(p["seed"] * 3 + 2)
    if not s: return None
    H = J["head-2"].z - J["head"].z; k = (H / .133); me = o.data; sc = set(int(i) for i in body.ids(o, "scalp")); T = [t.vertices[:] for t in _tris(me) if all(v in sc for v in t.vertices)]; V = [v.co.copy() for v in me.vertices]
    skin = set(int(i) for i in body.ids(o, "body")); tris = [t.vertices[:] for t in _tris(me) if all(v in skin for v in t.vertices)]; vv = list(V); ff = list(tris)
    for c in cloth: n = len(vv); vv += [v.co.copy() for v in c.data.vertices]; c.data.calc_loop_triangles(); ff += [[i + n for i in t.vertices] for t in c.data.loop_triangles]
    tree = BVHTree.FromPolygons(vv, ff); mid = Vector((0, J["head"].y + .012 * k, J["head"].z + .062 * k)); area = [((V[b] - V[a]).cross(V[c] - V[a])).length for a, b, c in T]; eye = J["l-eye"]
    cutz = {"jaw": J["jaw"].z - .012, "shoulder": J["l-shoulder"].z - .02, "chest": J["l-shoulder"].z - .11, "eye": eye.z - .01, None: -9}[s.get("cut")]; tie = Vector((0, mid.y + s["tie"][0] * k, mid.z + s["tie"][1] * k)) if "tie" in s else None; part = (s.get("part") or 0) * r.choice((-1, 1)) * k
    P, N, F, U, C = [], [], [], [], []; down = Vector((0, 0, -1))

    def lock(path, nor, width, taper=.55):
        b = len(P); q = r.randrange(4) / 4; n = len(path); tone = r.uniform(.72, 1.22)
        for i, (x, m) in enumerate(zip(path, nor)):
            d = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized(); a = d.cross(m); a = a.normalized() if a.length > 1e-6 else Vector((1, 0, 0)); w = width * (1 - (1 - taper) * (i / (n - 1)) ** 2) / 2; t = 1 - i / (n - 1)
            for e, uu in ((-1, .008), (0, .125), (1, .242)): P.append(x + a * w * e + m * (.0022 * k if e == 0 else 0)); N.append((m + a * e * .35).normalized()); U.append((q + uu, t)); C.append(tone * (.55 + .45 * min(1, i / 2)))
        for i in range(n - 1):
            for e in (0, 1): j = b + i * 3 + e; F.append((j, j + 1, j + 4, j + 3))

    for _ in range(int(s["n"] * (.72 + .28 * p["hair"]["thick"]))):
        a, b, c = T[r.choices(range(len(T)), area)[0]]; u, v = sorted((r.random(), r.random())); x = V[a] * u + V[b] * (v - u) + V[c] * (1 - v); m = (V[b] - V[a]).cross(V[c] - V[a]).normalized(); high = (x.z - mid.z) / (.075 * k); front = (mid.y - x.y) / (.09 * k)
        if s.get("top") and high < .22 + r.uniform(-.08, .08): continue
        if s.get("skip") and front > .15 and high > .1 and r.random() < s["skip"] * 2: continue
        L = s["len"] * r.uniform(.86, 1.08); fr = s.get("fringe") and front > .45 and abs(x.x) < .052 * k and high > .15
        if s.get("short") and high < .15: L *= s["short"] if p["hair"]["style"] != "mullet" or front > -.2 else 1.15
        lift = s["lift"] * k * r.uniform(.35, 1.25); side = 1 if x.x > part else -1; cb, cu, co = s.get("comb", (0, 0, 0))
        if tie: d = tie - x; L = max(d.length, .03) * 1.04
        elif fr: d = Vector((x.x * 3, -.5, -.9)); L = .5
        else: d = Vector((side * co * (1 if abs(x.x) < .05 * k or co < .5 else .5), cb, cu - .35))
        d = (d - m * d.dot(m) * (0 if s.get("stand") else 1)); d = d.normalized() if d.length > 1e-5 else down.copy()
        if s.get("stand"): d = m.copy()
        step = max(.009, min(.046 if s.get("cut") == "chest" else .026, L / 7)) * k; n = max(3, int(L * k / step)); path, nor = [x + m * .001], [m]; q = x.copy(); ph, cr = r.uniform(0, 6.3), s.get("curl", 0) * r.uniform(.7, 1.3)
        for i in range(1, n + 1):
            f = i / n
            if tie: d = ((tie - q).normalized() * .8 + d * .4).normalized()
            elif not s.get("stand"): d = (d + down * (.32 if L > .1 else .16) * (1 + f)).normalized()
            q = q + d * step; at, nn, _i, dist = tree.find_nearest(q)
            if at is not None:
                out = (q - at); inside = out.dot(nn) < 0; need = lift * min(1, i / 2.2) * (1 if not tie else 1 - f * .7) + .0015
                if not inside and L <= .16 and not tie and not s.get('stand') and dist > need * (1.25 + f): q = at + (q - at).normalized() * need * (1.25 + f); d = (q - path[-1]).normalized()  # short hair stays with the head
                if (inside or dist < need) and not s.get("stand"): q = at + nn * need; d = (q - path[-1]); d = d.normalized() if d.length > 1e-6 else down.copy()
                m2 = nn if dist < .05 else nor[-1]
            else: m2 = nor[-1]
            if fr and q.z < eye.z + .021 * k + .004 * math.sin(x.x * 300): break
            if q.z < cutz + .008 * math.sin(ph): break
            w = Vector((math.cos(ph + i * 1.5), math.sin(ph + i * 1.5), 0)) * cr * min(1, f * 1.6); path.append(q + w); nor.append((nor[-1] * .4 + m2 * .6).normalized())
        if len(path) > 2: lock(path, nor, (.021 if s["len"] > .1 or tie else .013) * k * s.get("narrow", 1) * r.uniform(.8, 1.25), (1.0 if s.get("cut") == "chest" else .75) if tie or s.get("cut") else .5)
    if tie:
        out = (tie - mid).normalized(); t0 = tie + out * .008
        if s.get("bun"):
            R = s["bun"] * k; ctr = t0 + out * R * .55
            for i in range(46):
                ax = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(); ax = (ax + out * 1.2).normalized(); e = ax.orthogonal().normalized(); g = ax.cross(e); a0 = r.uniform(0, 6.3); rr = R * r.uniform(.86, 1.04); tilt = r.uniform(-.55, .55); lock([ctr + (e * math.cos(a0 + j * .5) + g * math.sin(a0 + j * .5)) * rr * math.cos(tilt) + ax * rr * math.sin(tilt) for j in range(8)], [((e * math.cos(a0 + j * .5) + g * math.sin(a0 + j * .5)) * math.cos(tilt) + ax * math.sin(tilt)).normalized() for j in range(8)], .017 * k, 1)
        elif s.get("plait") or s["len"] > 0:
            for i in range(34 if not s.get("plait") else 60):
                ph = r.uniform(0, 6.3); q = t0.copy(); d = (out + Vector((0, 0, .1 if not s.get("plait") else -.8))).normalized(); path, nor = [], []; n = 14; st = s["len"] * r.uniform(.8, 1.05) / n
                for j in range(n + 1):
                    f = j / n; w = (.004 + .017 * math.sin(min(1, f * 1.7 + .12) * 2.2)) * k * (1 if not s.get("plait") else .75 + .35 * abs(math.sin(f * 17))); a = ph + (f * 9 if s.get("plait") else 0); o1 = Vector((math.cos(a), math.sin(a) * .8, 0)); path.append(q + o1 * w); nor.append((o1 + out * .2).normalized()); d = (d + down * .42).normalized(); q = q + d * st; at, nn, _i, dist = tree.find_nearest(q)
                    if at is not None and ((q - at).dot(nn) < 0 or dist < .02): q = at + nn * .02
                lock(path, nor, .015 * k, .5)
    m = bpy.data.meshes.new("hair"); m.from_pydata(P, [], F); u = m.uv_layers.new(name="uv"); u.data.foreach_set("uv", np.array([U[l.vertex_index] for l in m.loops], "f").ravel()); c = m.color_attributes.new("tone", "FLOAT_COLOR", "POINT"); c.data.foreach_set("color", np.array([(t, t, t, 1) for t in C], "f").ravel()); m.normals_split_custom_set_from_vertices([n[:] for n in N])
    g = bpy.data.objects.new("hair", m); bpy.context.collection.objects.link(g); return g


def _tris(me):
    me.calc_loop_triangles(); return me.loop_triangles
