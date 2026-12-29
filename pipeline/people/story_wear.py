"""What only the two people of the story wear (story.py, inside Blender): JONAS's bum bag, worn across the chest, and KAEW's gold hoops, hair clip and the
hair that has come out of it. Each piece is laid on the finished clothes of the finished body, so it touches what it lies on, and takes its bones from there."""
import math, sys
import numpy as np
import bpy, body, drape, export, planes, skin
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
BLACK, WEB, TAPE, STEEL, BUCKLE, PULL, LINING = (.020, .023, .030), (.030, .033, .041), (.011, .012, .015), (.40, .40, .39), (.040, .042, .050), (.62, .20, .030), (.045, .050, .062)


class Pile:
    """corners, with smooth light, one colour a piece"""
    def __init__(s): s.r = []

    def tri(s, P, N, col, kind, W): s.r.append((np.asarray(P, "f8"), np.asarray(N, "f8"), col, kind, W))

    def grid(s, G, col, kind, W, wrap=False, out=None, skip=None):
        """a sheet of points G[i][j]; out: a point the light should face away from, or None to keep the way it is wound"""
        G = np.asarray(G, "f8"); n, m = G.shape[:2]; a = np.gradient(G, axis=0); b = (np.roll(G, -1, 1) - np.roll(G, 1, 1)) / 2 if wrap else np.gradient(G, axis=1); N = unit(np.cross(a, b)); flip = out is not None and ((G - out) * N).sum() < 0; N = -N if flip else N
        for i in range(n - 1):
            for j in range(m if wrap else m - 1):
                k = (j + 1) % m; c = col(i, j) if callable(col) else col
                if skip and skip(i, j): continue
                for t in (((i, j), (i + 1, j), (i + 1, k)), ((i, j), (i + 1, k), (i, k))): t = t[::-1] if flip else t; w = W if isinstance(W, tuple) else [W[x][y] for x, y in t]; s.tri([G[x, y] for x, y in t], [N[x, y] for x, y in t], c, kind, w)

    def tube(s, path, rad, col, kind, W, sides=6, closed=False):
        path = np.asarray(path, "f8"); n = len(path); d = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else unit(np.gradient(path, axis=0)); u = np.cross(d[0], [0, 0, 1.]); u = u if np.linalg.norm(u) > .1 else np.cross(d[0], [1., 0, 0]); G = []
        for i in range(n): u = unit(u - d[i] * (u @ d[i])); v = np.cross(d[i], u); r = rad[i] if np.ndim(rad) else rad; G.append([path[i] + (u * math.cos(t) + v * math.sin(t)) * r for t in np.arange(sides) / sides * 2 * math.pi])
        if closed: G.append(G[0])  # (a ring carried round itself comes back almost where it began; these are thinner than a millimetre)
        N = np.array([(np.array(g) - np.mean(g, 0)) for g in G]); N = unit(N); G = np.array(G); m = sides
        for i in range(len(G) - 1):
            for j in range(m):
                k = (j + 1) % m
                for t in (((i, j), (i, k), (i + 1, k)), ((i, j), (i + 1, k), (i + 1, j))): s.tri([G[x, y] for x, y in t], [N[x, y] for x, y in t], col, kind, W if isinstance(W, tuple) else W[min(i, len(W) - 1)])

    def box(s, c, ax, half, r, col, kind, W, hole=None):
        """a rounded box: centre, its three directions, half sizes, how round its edges are"""
        c, ax, half = np.asarray(c, "f8"), np.asarray(ax, "f8"), np.asarray(half, "f8"); k = [-1, -.72, .72, 1]
        for f in range(3):
            for sg in (-1, 1):
                a, b = (f + 1) % 3, (f + 2) % 3; P = np.zeros((4, 4, 3)); N = np.zeros((4, 4, 3))
                for i in range(4):
                    for j in range(4):
                        q = np.zeros(3); q[f] = sg; q[a] = k[i]; q[b] = k[j]; full = q * half; core = np.clip(full, -(half - r), half - r); e = full - core; e = e / max(np.linalg.norm(e), 1e-9); P[i, j] = c + (core + e * r) @ ax; N[i, j] = e @ ax
                for i in range(3):
                    for j in range(3):
                        for t in (((i, j), (i + 1, j), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i, j + 1))): t = t if sg > 0 else t[::-1]; s.tri([P[x, y] for x, y in t], [N[x, y] for x, y in t], col, kind, W)

    def out(s):
        rows = []
        for P, N, col, kind, W in s.r:
            f = np.cross(P[1] - P[0], P[2] - P[0]); a = np.linalg.norm(f)
            if a < 1e-10: continue
            f = f / a
            for i in range(3): w = W if isinstance(W, tuple) else W[i]; rows.append([*P[i], *N[i], *f, 0, 0, *col, kind, *w[0], *w[1]])
        return np.array(rows, "<f4")


def four(w):
    """the four bones that matter most, as export.py packs them"""
    i = np.argsort(-w)[:4]; v = w[i] / max(w[i].sum(), 1e-9); return tuple(int(q) for q in i), tuple(float(q) for q in v)


class Cloth:
    """the shirt as it finally hangs, to lie things on"""
    def __init__(s, A, bones, body_only=True):
        arm = np.array([b.startswith(("upperarm", "lowerarm", "hand")) for b in bones]); w = (A[:, 19:23] * arm[A[:, 15:19].astype(int)]).sum(1).reshape(-1, 3).mean(1); T = A.reshape(-1, 3, A.shape[1]); s.T = T[w < .30] if body_only else T; s.nb = len(bones); s.P = s.T[:, :, :3].astype("f8"); s.tree = BVHTree.FromPolygons(s.P.reshape(-1, 3).tolist(), np.arange(len(s.P) * 3).reshape(-1, 3).tolist())

    def ray(s, o, d, far=.45):
        """the outermost sheet that way"""
        at, last = np.array(o, "f8"), None; go = 0.
        while go < far:
            h = s.tree.ray_cast(at.tolist(), list(d), far - go)
            if h[0] is None: break
            last = np.array(h[0]); step = h[3] + .0006; at = at + np.array(d) * step; go += step
        return last

    def near(s, q): h = s.tree.find_nearest([float(v) for v in q]); return np.array(h[0]), np.array(h[1]), h[2], h[3]

    def weight(s, q):
        c, _n, i, _d = s.near(q); P = s.P[i]; d = 1 / (np.linalg.norm(P - c, axis=1) + 1e-4) ** 2; d /= d.sum(); w = np.zeros(s.nb)
        for j in range(3): np.add.at(w, s.T[i, j, 15:19].astype(int), s.T[i, j, 19:23] * d[j])
        return w


def hull(P):
    """the way a strap goes: straight across every hollow"""
    i = np.lexsort((P[:, 1], P[:, 0])); Q = P[i]; cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); half = []
    for seq in (Q, Q[::-1]):
        h = []
        for q in seq:
            while len(h) > 1 and cr(h[-2], h[-1], q) <= 0: h.pop()
            h.append(q)
        half += h[:-1]
    return np.array(half)


def bumbag(X):
    """over his left shoulder, across the chest, under the right arm and up the back. The bag sits on the breastbone where he can get at it"""
    J, bones = X["J"], X["bones"]; k = (J["head-2"].z - J["head"].z) / .133; top = Cloth(np.concatenate([a for q, a in X["parts"] if q == "top"]), bones); L = Pile(); sh = np.array(J["l-shoulder"]); neck = np.array(J["neck"])
    A = np.array([sh[0] * .50, 0, sh[2] + .06]); B = np.array([-sh[0] * .86, 0, sh[2] - .215 * k]); u = unit(A - B); Y = np.array([0, 1., 0]); n_ = np.cross(u, Y); mid = (A + B) / 2; ys = [top.ray([mid[0], neck[1], mid[2]], d) for d in ((0, 1, 0), (0, -1, 0))]; mid[1] = (ys[0][1] + ys[1][1]) / 2
    Q = []
    for a in np.linspace(0, 2 * np.pi, 240, endpoint=False):
        d = u * math.cos(a) + Y * math.sin(a)
        for off in (-.012, 0, .012):
            h = top.ray(mid + n_ * off, d)
            if h is not None: Q.append([(h - mid) @ u, (h - mid) @ Y])
    H = hull(np.array(Q)); H = np.r_[H, H[:1]]; run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(H, axis=0), axis=1))]; whole = run[-1]; n = 150; t = np.arange(n) / n * whole; h2 = np.stack([np.interp(t, run, H[:, i]) for i in (0, 1)], 1)
    for _ in range(3): h2 = (np.roll(h2, 1, 0) + 2 * h2 + np.roll(h2, -1, 0)) / 4
    path = mid + h2[:, :1] * u + h2[:, 1:] * Y; tan = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0)); nor = unit(np.cross(tan, n_)); nor *= np.sign(((path - mid) * nor).sum(1))[:, None]
    # which way along it is up the front of him: from the armpit to the shoulder
    front = path[:, 1] < mid[1]; i0 = int(np.argmin(np.where(front, np.abs(path[:, 0] + .040) , 9))); up = 1 if tan[i0] @ u > 0 else -1
    if up < 0: path, tan, nor = path[::-1], -tan[::-1], nor[::-1]; i0 = n - 1 - i0
    at = np.arange(n) * whole / n; seat = lambda q: np.stack([np.interp((q + at[i0]) % whole, np.r_[at, whole], np.r_[v, v[:1]]) for v in path.T], -1); N_ = lambda q: unit(np.stack([np.interp((q + at[i0]) % whole, np.r_[at, whole], np.r_[v, v[:1]]) for v in nor.T], -1)); T_ = lambda q: unit(np.stack([np.interp((q + at[i0]) % whole, np.r_[at, whole], np.r_[v, v[:1]]) for v in tan.T], -1))
    half, high = .150 * k, .062 * k; c0 = seat(0.); n0 = unit(N_(0.) + .5 * N_(.05) + .5 * N_(-.05)); t0 = unit(T_(0.) - n0 * (T_(0.) @ n0)); a0 = np.cross(n0, t0); a0 = a0 if a0[2] > 0 else -a0
    W0 = four(np.mean([top.weight(c0 + t0 * a + a0 * b) for a in (-.06, 0, .06) for b in (-.03, .03)], 0)); W0 = (W0[0], W0[1])
    # the strap: webbing 38 mm wide, laid on the shirt, its two edges pushed out until both clear it
    wide, thick = .0185 * k, .0017 * k; free = half * .84; S = np.linspace(free, whole - free, 120); rows, ws = [], []
    for s in S:
        c, no, ta = seat(s), N_(s), T_(s); e_ = s if s < whole / 2 else s - whole; into = float(ss(half + .075 * k, half * .98, abs(e_))); c = c * (1 - into) + (seat(e_) * .5 + (c0 + t0 * e_ + n0 * .004) * .5 + n0 * .003) * into  # both ends run on into the bag, which stands off the ribs there: the strap used to stop at the shirt and leave a gap
        _q, sn, _i, dist = top.near(c); sn = sn if sn @ no > 0 else -sn; no = unit(no * .45 + sn * .55 * (dist < .02) + no * .55 * (dist >= .02)); ac = unit(np.cross(no, ta)); no = np.cross(ta, ac); no = no if no @ N_(s) > 0 else -no; ln = []
        for e in (-1, -.5, 0, .5, 1):
            q = c + ac * wide * e; b, bn, _i, _d = top.near(q); bn = bn if bn @ no > 0 else -bn; gap = (q - b) @ bn; q = q + no * max(0, (.0016 + .0050 * (1 - min(1, (s - free) / .07, (whole - free - s) / .07))) * k - gap) if _d < .03 else q; ln.append(q)
        end = float(ss(0, .10, min(s - free, whole - free - s))); rows.append((np.array(ln), no)); ws.append(four(top.weight(c) * end + (1 - end) * np.bincount(W0[0], W0[1], top.nb)))
    R = np.array([r[0] for r in rows]); O = np.array([r[1] for r in rows])
    for _ in range(4): R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
    up_ = R + O[:, None] * thick; low = R - O[:, None] * .0006; ring = np.concatenate([up_, low[:, ::-1]], 1); Wg = [[w] * ring.shape[1] for w in ws]; edge = lambda i, j: WEB if j in (1, 2) else tuple(.72 * v for v in WEB)
    L.grid(ring, edge, 1, Wg, wrap=True, out=mid)
    # the bag: a soft pouch with a flat back, fullest low down, that lies along the strap
    nt, ns = 15, 33; sA, tA = np.linspace(-1, 1, ns), np.linspace(-1, 1, nt); sA = np.sign(sA) * np.abs(sA) ** .82
    tall = lambda s: high * (1 - .10 * abs(s) ** 2 - .56 * float(ss(.62, 1., abs(s)))); bend = lambda s: seat(s * half) * .5 + (c0 + t0 * s * half + n0 * .004) * .5
    def back(s, t): return bend(s) + a0 * t * tall(s) + n0 * .002
    lift = np.zeros((ns, nt))
    for i, s in enumerate(sA):
        for j, t in enumerate(tA): q = back(s, t); b, bn, _i, _d = top.near(q); bn = bn if bn @ n0 > 0 else -bn; lift[i, j] = max(0, .0018 - (q - b) @ bn) if _d < .05 else 0
    clear = float(np.percentile(lift, 92)); print("BAG", "clears the shirt by moving %.1f mm" % (clear * 1e3), "bones", [(bones[i], round(w, 2)) for i, w in zip(*W0)])
    deep = lambda s, t: .058 * k * max(0., 1 - abs(s) ** 3.4) ** .55 * max(0., 1 - abs(t) ** 3.0) ** .50 * (1 - .16 * (t + 1) / 2); pocket = lambda s, t: .0060 * k * float(ss(.78, .70, abs(s)) * ss(.16, .06, t) * ss(-.90, -.74, t)); soft = lambda s, t: .0011 * k * math.sin(s * 9 + 1.7 * t) * math.sin(t * 5 + s * 3) * max(0, 1 - s * s) * max(0, 1 - t * t)
    def face(s, t, o=0.): return back(s, t) + n0 * (clear + deep(s, t) + pocket(s, t) + soft(s, t) + o)
    Fr = np.array([[face(s, t) for t in tA] for s in sA]); Bk = np.array([[back(s, t) + n0 * clear * .4 for t in tA] for s in sA]); inside = c0 + n0 * .01
    L.grid(Fr, lambda i, j: BLACK if not (abs(sA[i]) < .72 and -.80 < tA[j] < .08) else LINING, 1, W0, out=inside); L.grid(Bk[:, ::2], BLACK, 1, W0, out=inside + n0 * .03)
    def on(s0, s1, t0_, t1_, m, o): return [[face(s, t, o) for t in np.linspace(t0_, t1_, 3)] for s in np.linspace(s0, s1, m)]
    for zt, a, b in ((.44, -.80, .80), (.150, -.66, .66)):  # two zips: tape and dark teeth. No pulls: from below they stood clear of the bag and read as bits floating in the air
        L.grid(on(a, b, zt - .062, zt + .062, 30, .0009 * k), TAPE, 1, W0, out=inside); m = 74; g = on(a, b, zt - .021, zt + .021, m, .0018 * k); L.grid(g, lambda i, j: tuple((.34 if i % 2 else .16) * v for v in STEEL), 1.6, W0, out=inside)
    rim = [face(s, t) - n0 * deep(s, t) * 1. + n0 * .0025 for s, t in [(s, .985) for s in np.linspace(-.97, .97, 26)] + [(s, -.985) for s in np.linspace(.97, -.97, 26)]]; L.tube(rim, .0019 * k, WEB, 1, W0, 6, closed=True)  # the piping round its seam
    # the buckle, on the strap where it climbs to the shoulder, and the loose end hanging out of it
    def plate(s, hs, hw, th, col, o=0.): c, ta = seat(s), T_(s); i = int(np.argmin(np.abs(S - s))); no = O[i]; ac = unit(np.cross(no, ta)); w = ws[i]; L.box(R[i, 2] + no * (thick + th + o), np.array([ta, ac, no]), (hs, hw, th), min(th, hs) * .55, col, 2.6, w); return R[i, 2] + no * thick, ta, ac, no, w
    b0 = half + .060 * k; q, ta, ac, no, w = plate(b0, .0150 * k, .0215 * k, .0042 * k, BUCKLE); plate(b0 + .0215 * k, .0085 * k, .0205 * k, .0034 * k, tuple(.8 * v for v in BUCKLE))
    for e in (-1, 1): L.box(q + ta * .010 * k + ac * e * .0205 * k + no * .0042 * k, np.array([ta, ac, no]), (.0085 * k, .0030 * k, .0030 * k), .0016 * k, tuple(1.5 * v for v in BUCKLE), 2.6, w)
    plate(b0 + .078 * k, .0040 * k, .0220 * k, .0024 * k, BUCKLE); plate(b0 + .092 * k, .0040 * k, .0220 * k, .0024 * k, BUCKLE)
    return L.out()


def sandals(X, col):
    """flat sandals: a sole the shape of her own foot and two plain straps that lie on it"""
    o, J, bones = X["o"], X["J"], X["bones"]; L = Pile(); skin_ = Cloth(next(a for q, a in X["parts"] if q == "skin"), bones, False); me = o.data; me.calc_loop_triangles(); b = set(int(i) for i in body.ids(o, "body")); V = np.array([v.co[:] for v in me.vertices]); top = J["l-ankle"].z + .02; tri = np.array([t.vertices[:] for t in me.loop_triangles if t.vertices[0] in b and max(V[i][2] for i in t.vertices) < top])
    for s in (1, -1):
        T = tri[(V[tri][:, :, 0] * s > 0).all(1)]; tree = BVHTree.FromPolygons(V.tolist(), T.tolist()); F = V[np.unique(T)]; low = F[F[:, 2] < .018][:, :2]; H = hull(low); H = np.r_[H, H[:1]]; run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(H, axis=0), axis=1))]; t = np.arange(44) / 44 * run[-1]; H = np.stack([np.interp(t, run, H[:, i]) for i in (0, 1)], 1)
        for _ in range(3): H = (np.roll(H, 1, 0) + 2 * H + np.roll(H, -1, 0)) / 4
        c = H.mean(0); H = H + unit(H - c) * .0055; w = [four(skin_.weight([*q, .006])) for q in H]; wc = four(skin_.weight([*c, .006])); mid = np.array([*c, -.006]); ring = np.array([[[*(c + (q - c) * f), z] for q in H] for f, z in ((.985, .0012), (1., -.0010), (1., -.0110), (.98, -.0135))]); L.grid(ring, lambda i, j: col if i < 1 else tuple(.55 * v for v in col), 1.4, [w] * 4, wrap=True, out=mid)
        for z, up, cc in ((.0012, 1, tuple(.8 * v for v in col)), (-.0135, -1, tuple(.4 * v for v in col))):
            for j in range(44): k = (j + 1) % 44; r = ring[0 if up > 0 else 3]; t3 = [np.array([*c, z]), r[j], r[k]]; n = np.cross(t3[1] - t3[0], t3[2] - t3[0])[2]; o_ = (0, 1, 2) if n * up > 0 else (0, 2, 1); ws = [wc, w[j], w[k]]; L.tri([t3[i] for i in o_], [[0, 0, float(up)]] * 3, cc, 1.4, [ws[i] for i in o_])
        y0, y1 = F[:, 1].min(), F[:, 1].max()
        for at, wide in ((.27, .0135), (.50, .0095)):
            rows = []
            for e in (-1, -.4, .4, 1):
                y = y0 + (y1 - y0) * at + e * wide; q = F[np.abs(F[:, 1] - y) < .012]; mx = (q[:, 0].min() + q[:, 0].max()) / 2; hz = min(.020, q[:, 2].max() * .45); line = []
                for a in np.radians(np.linspace(-112, 112, 23)):
                    d = np.array([math.sin(a), 0, math.cos(a)]); h = tree.ray_cast([mx + d[0] * .09, y, hz + d[2] * .09], (-d).tolist(), .12); line.append(np.array(h[0]) + d * .0050 if h[0] is not None else np.array([np.nan] * 3))
                line = np.array(line); ok = np.isfinite(line[:, 0]); line = np.stack([np.interp(np.arange(23), np.flatnonzero(ok), line[ok, i]) for i in range(3)], 1)
                for _ in range(3): line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
                line[:, 2] = np.maximum(line[:, 2], -.004); rows.append(line)
            G = np.array(rows); W_ = [[four(skin_.weight(q)) for q in r] for r in G]; L.grid(G, col, 1.4, W_, out=np.array([G[..., 0].mean(), G[..., 1].mean(), .012]))
    return L.out()


def hoops(X):
    """thin gold hoops, 24 mm across, hanging from the lobe and turned the way hoops hang"""
    o, J, bones = X["o"], X["J"], X["bones"]; k = (J["head-2"].z - J["head"].z) / .133; L = Pile(); W = ((bones.index("head"), 0, 0, 0), (1., 0., 0., 0.)); E = np.array([o.data.vertices[int(i)].co[:] for i in body.ids(o, "ears")])
    for s in (-1, 1):
        e = E[E[:, 0] * s > 0]; low = e[e[:, 2] < e[:, 2].min() + .007 * k]; c = np.array([s * np.abs(low[:, 0]).mean(), np.median(low[:, 1]), e[:, 2].min() + .0042 * k]); r = .0118 * k; a = math.radians(24); f = np.array([s * math.sin(a), -math.cos(a), 0]); m = c - np.array([0, 0, r * .96]) + np.array([s * .0012, 0, 0]); t = np.linspace(0, 2 * np.pi, 28, endpoint=False); L.tube([m + (f * math.sin(v) + np.array([0, 0, 1.]) * math.cos(v)) * r for v in t], .00085 * k, (.66, .40, .10), 2.6, W, 6, closed=True)
    return L.out()


def hairs(X, make):
    """hairs laid one by one. make(add, tools) calls add(points, width in metres, tone)"""
    o, J, p = X["o"], X["J"], X["p"]; k = (J["head-2"].z - J["head"].z) / .133; bones = X["bones"]; W = ((bones.index("head"), 0, 0, 0), (1., 0., 0., 0.)); mid = np.array([0, J["head"].y + .012 * k, J["head"].z + .062 * k]); col = skin.HAIR[p["hair"]["colour"]]; out = []; r = np.random.default_rng(p["seed"] + 8)
    me = o.data; me.calc_loop_triangles(); b = set(int(i) for i in body.ids(o, "body")); f = [t.vertices[:] for t in me.loop_triangles if all(i in b for i in t.vertices)]; V = np.array([v.co[:] for v in me.vertices]); head = BVHTree.FromPolygons(V.tolist(), f); H = [a for q, a in X["parts"] if q in ("cap", "hair")]; H = np.concatenate(H)[:, :3].astype("f8"); mass = BVHTree.FromPolygons(H.tolist(), np.arange(len(H)).reshape(-1, 3).tolist()); lay, keep = planes.mapped(o, p); std = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"])
    rim = [int(i) for i in keep if i < len(std) and abs(lay[int(i)]) < .0032 and std[int(i), 1] < -.035 and std[int(i), 2] > 1.412]
    def out_of(q, tree, up): h = tree.find_nearest([float(v) for v in q]); a, n = np.array(h[0]), np.array(h[1]); n = n if n @ (a - mid) > 0 else -n; g = (q - a) @ n; return q + n * max(0., up - g)
    def add(pts, w, tone=1., tint=1., down=0., kind=2, even=False):
        if pts is None: return
        pts = np.array(pts, "f8"); n = len(pts)
        for _ in range(3): pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4
        d = unit(np.gradient(pts, axis=0)); h = unit(pts - mid); s = unit(np.cross(d, h)); N = unit(np.cross(s, d)); N = np.where((N * h).sum(1)[:, None] < 0, -N, N); N = unit(N + [0, 0, -down]); t = np.linspace(0, 1, n); q = w / 2 * (1 - .80 * t ** 1.8) * (.6 + .4 * np.minimum(1, t * 6)); u0 = r.uniform(*((.94, 1.05) if even else (.72, 1.30))) * tone
        for i in range(n - 1):
            for T in (((i, -1), (i, 1), (i + 1, 1)), ((i, -1), (i + 1, 1), (i + 1, -1))):
                P = [pts[a] + s[a] * q[a] * e for a, e in T]; F = np.cross(P[1] - P[0], P[2] - P[0]); a_ = np.linalg.norm(F)
                if a_ < 1e-13: continue
                if F @ N[i] < 0: T, P, F = T[::-1], P[::-1], -F
                for (a, e), x in zip(T, P): out.append([*x, *N[a], *(F / a_), u0 + .004 * e, .10 + .86 * t[a], *(np.array(col) * tint), kind, *W[0], *W[1]])
    F_ = np.array(f); F_ = F_[(lay[F_] > .0006).all(1)]; F_ = F_[np.isin(F_, keep).all(1)]; ar = np.linalg.norm(np.cross(V[F_[:, 1]] - V[F_[:, 0]], V[F_[:, 2]] - V[F_[:, 0]]), axis=1)
    def spots(n, edge=None):
        """n places among the roots; edge: only within so many metres of the front hairline"""
        i = r.choice(len(F_), n if edge is None else n * 40, p=ar / ar.sum()); u, v = np.sort(r.random((2, len(i))), 0); w = np.stack([u, v - u, 1 - v], 1)[..., None]; q = (V[F_[i]] * w).sum(1)
        if edge is None: return q
        m = (np.array(lay)[F_[i]] * w[..., 0]).sum(1); y_ = (std[np.minimum(F_[i], len(std) - 1), 1] * w[..., 0]).sum(1); return q[(m < edge) & (y_ < -.035)][:n]
    def far(d):
        """how far out the skull and the hair are that way"""
        a, b = (t.ray_cast((mid + d * .135 * k).tolist(), (-d).tolist(), .135 * k)[0] for t in (head, mass)); s_ = np.linalg.norm(np.array(a) - mid) if a is not None else .08 * k; return s_, max(s_ + .0008 * k, np.linalg.norm(np.array(b) - mid) if b is not None else 0)
    make(add, dict(spots=spots, far=far, k=k, mid=mid, r=r, V=V, rim=rim, head=head, mass=mass, off=out_of, J=J, eye=np.array(J["l-eye"]))); return np.array(out, "<f4")


def soft_edge(add, z, back=(.35, 1., .30), n=150, long_=(.010, .024), wide=(.00022, .00042)):
    """the short hairs along the front, growing out of the skin and over into the rest, so no line shows where hair begins"""
    k, r = z["k"], z["r"]
    for _ in range(n):
        x = z["V"][z["rim"][int(r.integers(len(z["rim"])))]] + r.normal(0, .0016, 3) * k; sd = np.sign(x[0]) or 1; L = r.uniform(*long_) * k; d = unit(np.array([sd * back[0] * min(1, abs(x[0]) / (.03 * k)), back[1], back[2]]) + r.normal(0, .22, 3)); q = z["off"](x, z["head"], .0002); P = [q]
        for i in range(1, 7): q = q + d * L / 6; q = z["off"](q, z["head"], .0005 + .0042 * k * float(ss(0, .8, i / 6))); P.append(q)
        add(P, r.uniform(*wide) * k)


def lie(z, D, up, ramp):
    """a lock laid along directions D from the middle of the head: out of the scalp at its root, then on top of the hair"""
    R_ = np.array([z["far"](d) for d in D]); n = len(D); a, b = R_[:, 0], R_[:, 1].copy(); up = np.broadcast_to(up, n)
    for i in range(1, n):  # past the nape comes the shoulder, and no hair goes there
        if R_[i, 0] > .125 * z["k"] or R_[i, 0] > R_[i - 1, 0] + .010 * z["k"]:
            if i < 4: return None
            D, a, b, up = D[:i], a[:i], b[:i], up[:i]; n = i; break
    for _ in range(3): b[1:-1] = (b[:-2] + 2 * b[1:-1] + b[2:]) / 4
    t = np.linspace(0, 1, n); q = np.minimum(1, t / ramp) ** .6; r_ = np.maximum(a + .0003, (a + .0002) * (1 - q) + (b + up) * q); return z["mid"] + D * r_[:, None]


def jonas_hair(add, z):
    """pushed back with his fingers: hundreds of locks, each out of its own root, lifted a little at the front and lying back over the crown, short and close above the ears"""
    k, r, mid = z["k"], z["r"], z["mid"]
    for x in np.r_[z["spots"](1150), z["spots"](620, .010)]:
        d = unit(x - mid); h = (x[2] - mid[2]) / (.075 * k); y = (x[1] - mid[1]) / (.09 * k); top = float(ss(.10, .55, h)); front = top * float(ss(-.40, -.80, y)); go = np.array([.22 * d[0], 1., .12]) * top + np.array([0, 1. - .75 * float(ss(.0, .7, y)), -.45 - .75 * float(ss(0, .7, y))]) * (1 - top); go = go + r.normal(0, .24, 3); L = (r.uniform(.038, .066) * top + r.uniform(.014, .024) * (1 - top)) * (1 + .25 * front); n = 9 if front > .2 else 7; D = [d]; q = d.copy()
        for i in range(n - 1): s = go - q * (go @ q); q = unit(q + unit(s) * L / .088 / (n - 1)); D.append(q)
        t = np.linspace(0, 1, n); up = (r.uniform(.0002, .0020) + (front * r.uniform(.0010, .0085) + top * r.uniform(0, .0030)) * np.sin(np.pi * np.minimum(1, t * 1.10) ** .75) - .0012 * t ** 3) * k; add(lie(z, np.array(D), up, .55 if front > .2 else .35), r.uniform(.0005, .0015) * k, 1., r.choice([.62, .8, 1., 1.15, 1.4], p=[.2, .25, .28, .19, .08]))
    soft_edge(add, z, (.25, 1., .75), 130, (.008, .020))


def swept(add, z, tie, n=860):
    """combed up into the clip: locks that run from the hairline to the twist, over the smooth mass, so it is hair and never a cap"""
    k, r, mid = z["k"], z["r"], z["mid"]; T = unit(tie - mid); rim = z["V"][z["rim"]]; m = 13
    for x in np.r_[z["spots"](n // 2), rim[r.integers(len(rim), size=n // 2)] + r.normal(0, .0013, (n // 2, 3)) * k]:
        a = unit(x - mid); w = math.acos(max(-1, min(1, a @ T)))
        if w < .45: continue
        t = np.linspace(0, max(.2, 1 - .20 / w), m); D = (np.sin((1 - t) * w)[:, None] * a + np.sin(t * w)[:, None] * T) / math.sin(w); side = unit(np.cross(T, a)); D = unit(D + side * (r.normal(0, .020) * np.sin(np.pi * t))[:, None]); add(lie(z, D, (r.uniform(-.0002, .0013) + .0006 * np.sin(np.pi * t)) * k, .16), r.uniform(.0004, .0011) * k, 1., r.uniform(.45, .85), 0., 2, True)


def kaew_hair(add, z):
    k, r, mid, eye = z["k"], z["r"], z["mid"], z["eye"]; soft_edge(add, z, (.55, 1., .10), 110); swept(add, z, z["tie"])
    def fall(x, L, out, fwd, n, spread, curl, thick, tone=1.):
        """a lock that has come out: it leaves the hairline, goes over the temple and hangs beside the cheek, curling in at the end"""
        sd = np.sign(x[0]); ph = r.uniform(0, 6.28)
        for h in range(n):
            q = x + r.normal(0, spread, 3) * k; P = []; l = L * r.uniform(.80, 1.12) * k; o_ = r.normal(0, .0016) * k; m = 11
            for i in range(m):
                t = i / (m - 1); c = np.array([x[0] + sd * out * k * (math.sin(min(1., t * 1.7) * 1.57) - curl * float(ss(.55, 1.05, t))), x[1] + (fwd * math.sin(t * 2.2) + .0040 * math.sin(ph + t * 5) * t) * k, x[2] - l * (t ** 1.15)]); c = c + (q - x) * (1 + 1.1 * t) + np.array([sd * o_, 0, 0]); c = z["off"](c, z["head"], (.0012 + .0050 * float(ss(0, .30, t))) * k); P.append(c)
            add(P, r.uniform(*thick) * k * .62, tone, .30, 0., 1)
    V = z["V"]; rim = V[z["rim"]]; pick = lambda x, zz: rim[np.argmin((np.abs(rim[:, 0] - x * k)) ** 2 + (rim[:, 2] - (mid[2] + zz * k)) ** 2)]
    fall(pick(.047, .020), .098, .016, -.004, 52, .0019, .55, (.0005, .0011)); fall(pick(-.049, .016), .078, .014, -.003, 40, .0017, .60, (.0005, .0011)); fall(pick(-.030, .034), .060, .022, -.006, 6, .0011, .40, (.0004, .0008)); fall(pick(.056, .004), .050, .006, .002, 7, .0012, .3, (.0004, .0007))
    for _ in range(46):  # flyaways over the crown
        d = unit(np.array([r.normal(0, .55), r.normal(-.05, .55), 1.])); h = z["mass"].ray_cast((mid + d * .3 * k).tolist(), (-d).tolist(), .3)
        if h[0] is None: continue
        q = np.array(h[0]); go = unit(np.array([r.normal(0, .35), 1., r.uniform(-.1, .4)])); L = r.uniform(.022, .046) * k; hi = r.uniform(.0015, .0060) * k; add([z["off"](q + go * L * t, z["mass"], .0006 + hi * math.sin(3.14 * min(1, t * 1.02) ** .8)) for t in np.linspace(0, 1, 8)], r.uniform(.00028, .00042) * k)
    tie = z["tie"]; ax = unit(tie - mid)
    for _ in range(36):  # the ends that stand out of the top of the twist, and a few that have slipped down the nape
        a = r.uniform(-1.05, 1.05); d = unit(np.array([math.sin(a), .45 + r.normal(0, .12), math.cos(a) * .95])); L = r.uniform(.016, .036) * k; q = z["clip"] + d * .020 * k; P = []
        for i in range(8): t = i / 7; P.append(q + d * L * t + np.array([math.sin(a) * .006, .010, -.020]) * k * t * t * r.uniform(.6, 1.4))
        add(P, r.uniform(.0005, .0013) * k, 1., .30, 0., 1)
    for _ in range(26):
        x = np.array([r.uniform(-.040, .040) * k, mid[1] + .080 * k, mid[2] - r.uniform(.070, .092) * k]); q = z["off"](x, z["head"], .0004); L = r.uniform(.018, .046) * k; sw = r.normal(0, .25); add([(lambda h: np.array(h[0]) + np.array(h[1]) * (.0005 + .0018 * k * t))(z["head"].find_nearest((q + np.array([sw * t * .02 * k, 0, -L * t])).tolist())) for t in np.linspace(0, 1, 7)], r.uniform(.0003, .0006) * k)


def clip(X, c, ax):
    """a claw clip in dark honey tortoiseshell: a rounded spine across the twist and two combs of curved teeth that hold it"""
    J, bones = X["J"], X["bones"]; k = (J["head-2"].z - J["head"].z) / .133; L = Pile(); W = ((bones.index("head"), 0, 0, 0), (1., 0., 0., 0.)); x = np.array([1., 0, 0]); up = unit(np.array([0, 0, 1.]) - ax * ax[2]); R = .041 * k; cols = ((.34, .145, .035), (.12, .045, .014)); pt = lambda a, w, r_=1.: c + (ax * math.cos(a) + up * math.sin(a)) * R * r_ * math.sqrt(max(.05, 1 - (w * .82) ** 2)) + x * w * .040 * k
    L.tube([pt(.10, w, 1.20) for w in np.linspace(-1, 1, 15)], [(.0052 * math.sqrt(max(.06, 1 - w ** 4)) + .0006) * k for w in np.linspace(-1, 1, 15)], cols[1], 2.6, W, 8)
    for sg in (-1, 1):
        G = [[pt(.10 + sg * (.10 + .62 * t), w, 1.17 - .02 * t) for t in np.linspace(0, 1, 5)] for w in np.linspace(-.96, .96, 19)]; G2 = np.array(G); G2 = np.concatenate([G2, (G2 - (G2 - c) * .055)[:, ::-1]], 1); L.grid(G2, lambda i, j: cols[(i // 2 + j) % 3 == 0], 2.6, W, wrap=True)
        for i in range(6): w = -.90 + i * .36; L.tube([pt(.10 + sg * (.66 + .74 * t), w * (1 - .10 * t), 1.15 - .17 * t * t) for t in np.linspace(0, 1, 8)], [(.0036 * (1 - .55 * t)) * k for t in np.linspace(0, 1, 8)], cols[i % 2], 2.6, W, 7)
    return L.out()


BOTH = [None]


def flush(X):
    """the neck runs on up inside the head, drawn in by a few millimetres. The head's own skin ends in a row of points, and between them that step showed as little dark nicks: here it only begins above them"""
    from mathutils.kdtree import KDTree
    std = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]); bi = [int(i) for i in body.ids(X["o"], "body") if i < len(std) and 1.262 < std[int(i), 2] < 1.300]; V = X["o"].data.vertices; T = KDTree(len(bi)); [T.insert(V[i].co, i) for i in bi]; T.balance()
    for n, (a, A) in enumerate(X["parts"]):
        if a != "skin": continue
        A = A.copy(); low = min(V[i].co.z for i in bi) - .01; hi = max(V[i].co.z for i in bi) + .01; got = 0
        for c in np.flatnonzero((A[:, 2] > low) & (A[:, 2] < hi) & (np.abs(A[:, 0]) < .1)):
            _q, i, d = T.find(A[c, :3].tolist())
            if d > .0062: continue
            t = 1 - float(ss(1.2815, 1.2900, std[i, 2])); A[c, :3] += (np.array(V[i].co) - A[c, :3]) * t; got += 1
        X["parts"][n] = (a, A); print("NECK", got, "corners made flush with the head")


def covered(X, arms=True):
    """skin that no opening could ever show, well up inside a sleeve or under the shirt, is taken away: in the fold of an armpit there is no telling skin from cloth"""
    from mathutils.kdtree import KDTree
    P = X["parts"]; A = np.concatenate([a for q, a in P if q == "top"]); q, inv = np.unique((A[:, :3] * 1e5).round().astype(int), axis=0, return_inverse=True); f = inv.ravel().reshape(-1, 3); e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); rim = q[np.unique(u[c == 1])] / 1e5; T = KDTree(len(rim)); [T.insert(v, i) for i, v in enumerate(rim.tolist())]; T.balance(); isrim = np.zeros(len(q), bool); isrim[np.unique(u[c == 1])] = True; sheet = np.repeat(~isrim[f].all(1), 3); A = A[sheet]; top = BVHTree.FromPolygons(A[:, :3].tolist(), np.arange(len(A)).reshape(-1, 3).tolist())  # only the outer cloth: the turned edge faces the arm, and the whole arm under it once counted as outside
    for n_, (a, S) in enumerate(P):
        if a != "skin": continue
        V, inv = np.unique(S[:, :3].round(5), axis=0, return_inverse=True); rimmed = np.array([T.find(v)[2] for v in V.tolist()]); near = [top.find_nearest(v) for v in V.tolist()]; close = np.array([(h[3] if h[0] is not None else 9) for h in near]); side_ = np.array([(np.array(v) - np.array(h[0])) @ np.array(h[1]) if h[0] is not None else 0 for v, h in zip(V, near)])
        fold = (side_ > .0015) & (close < .022) & (rimmed > .013) & (np.abs(V[:, 0]) > .08) & (V[:, 2] < X["J"]["l-shoulder"].z) & (V[:, 2] > X["J"]["l-shoulder"].z - .13); pit = KDTree(max(1, int(fold.sum()))); [pit.insert(v, i) for i, v in enumerate(V[fold].tolist())]; pit.balance(); by = np.array([pit.find(v)[2] if fold.any() else 9 for v in V.tolist()]); S_ = np.array(X["J"]["l-shoulder"]); pit_ = np.min([np.linalg.norm(V - (S_ * [q_, 1, 1] + [-.012 * q_, -.030, -.050]), axis=1) for q_ in (1, -1)], 0) < .062; bad = (by < .012) & (rimmed > .010); deep_ = pit_ & (rimmed > .024) & (close < .022); q = inv.ravel().reshape(-1, 3); hz = X["J"]["l-upper-leg"].z; arm_ = np.zeros(len(V)); np.maximum.at(arm_, inv.ravel(), sum((S[:, 19:23] * (S[:, 15:19].astype(int) == i_)).sum(1) for i_, b_ in enumerate(X["bones"]) if b_.startswith(("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky")))); belt = (arm_ < .05) & (V[:, 2] > hz + .012) & (V[:, 2] < hz + .165)  # and none is left behind the waistband, where shirt and shorts lie over each other: up the leg of the shorts of somebody sitting it was seen from inside
        under_ = (side_ < -.0005) & (close < .075) & (rimmed > .060) & (arm_ < .02); bad, deep_ = (bad, deep_) if arms else (bad & (arm_ < .15), deep_ & (arm_ < .15)); far = under_[q].all(1) | bad[q].any(1) | deep_[q].all(1) | belt[q].all(1); S = S.copy(); slim = (.008 if arms else 0) * ss(.006, .026, rimmed) * ((side_ < .001) & (close < .06) & (arm_ > .5)); Nn = np.zeros_like(V); np.add.at(Nn, inv.ravel(), S[:, 3:6]); S[:, :3] -= (unit(Nn) * slim[:, None])[inv.ravel()]  # inside a sleeve the arm is a little slimmer: nobody can see it, and it never comes through the cloth
        P[n_] = (a, S[np.repeat(~far, 3)]); print("SLIM", int((slim > .002).sum()), "points inside the sleeves"); print("COVERED", int(far.sum()), "of", len(far), "in the fold", int(fold.sum()))


def socks(X):
    """the foot inside a shoe is taken away from a finger's breadth below its rim: an ankle bends and a shoe does not, and it came out through the side of it as soon as he sat down"""
    P = X["parts"]; Sh = np.concatenate([a for q, a in P if q == "shoes"]); q, inv = np.unique((Sh[:, :3] * 1e5).round().astype(int), axis=0, return_inverse=True); f = inv.ravel().reshape(-1, 3); e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); rim = q[np.unique(u[c == 1])] / 1e5; rim = rim[rim[:, 2] > .03]; T = KD(rim * [1, 1, 0])
    for n, (a, S) in enumerate(P):
        if a != "skin" or not len(rim): continue
        low = S[:, 2] < rim[:, 2].max(); d = np.zeros(len(S)); d[low] = [rim[T.find([x, y, 0])[1], 2] - z for x, y, z in S[low, :3].tolist()]; gone = (d > .011).reshape(-1, 3).all(1); P[n] = (a, S[np.repeat(~gone, 3)]); print("SOCKS", len(rim), "points of rim at", rim[:, 2].min().round(3), rim[:, 2].max().round(3), "take away", int(gone.sum()), "triangles")


def KD(P):
    from mathutils.kdtree import KDTree
    T = KDTree(len(P)); [T.insert(q, i) for i, q in enumerate(np.asarray(P).tolist())]; T.balance(); return T


ZONE = []
ARMS = []


def joints_of(P):
    """1 round an elbow or a knee, softly down to 0: where the skin has to keep all its rings of points to bend round"""
    w = np.zeros(len(P))
    for c, r in ZONE: w = np.maximum(w, ss(r, r * .72, np.linalg.norm(P[:, :3] - c, axis=1)))
    return w


def lip(X):
    """the turned edge inside a hem lies two millimetres deeper, so that no bend ever brings it out through the cloth in front of it"""
    P = X["parts"]
    for n, (a, A) in enumerate(P):
        if a not in ("top", "trousers"): continue
        A = A.copy(); q, inv = np.unique((A[:, :3] * 1e5).round().astype(int), axis=0, return_inverse=True); inv = inv.ravel(); f = inv.reshape(-1, 3); N = np.zeros((len(q), 3)); F = np.cross(A[1::3, :3] - A[::3, :3], A[2::3, :3] - A[::3, :3]); [np.add.at(N, f[:, i], F) for i in range(3)]
        e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); rim = np.zeros(len(q), bool); rim[np.unique(u[c == 1])] = True; edge = rim[f].all(1); inner = np.zeros(len(q), bool)  # a strip is all edge: of its two sides the inner one is the side whose points no other cloth shares
        body_ = np.zeros(len(q), bool); body_[np.unique(f[~edge])] = True; T = KD(q[body_] / 1e5) if body_.any() else None; hem_ = np.flatnonzero(body_ & rim); Th = KD(q[hem_] / 1e5)
        for i in np.unique(f[edge]): p = q[i] / 1e5; inner[i] = T.find(p)[2] > .0016
        go = inner[inv]; at_h = np.array([q[hem_[Th.find((q[i] / 1e5).tolist())[1]]] / 1e5 if inner[i] else (0, 0, 0) for i in range(len(q))]); A[go, :3] = at_h[inv][go] + (A[go, :3] - at_h[inv][go]) * .50 + A[go, 3:6] * .0024; P[n] = (a, A)


def fold(X):
    """the cloth in front of an armpit falls in one soft curve: a pinch there turned into a dark little diamond as soon as she lifted her arm"""
    J, P = X["J"], X["parts"]; S = np.array(J["l-shoulder"])
    for n, (a, A) in enumerate(P):
        if a != "top": continue
        A = A.copy(); U, inv = np.unique(A[:, :3].round(5), axis=0, return_inverse=True); inv = inv.ravel(); f = inv.reshape(-1, 3); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.r_[e, e[:, ::-1]]; deg = np.maximum(np.bincount(e[:, 0], minlength=len(U)), 1); u, c = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0, return_counts=True); rim = np.zeros(len(U), bool); rim[np.unique(u[c == 1])] = True
        g = np.max([ss(.085, .045, np.linalg.norm(U - (S * [q, 1, 1] + [-.030 * q, -.035, -.055]), axis=1)) for q in (1, -1)], 0) * ~rim; Q = U.copy()
        for _ in range(14): m = np.stack([np.bincount(e[:, 0], Q[e[:, 1], i], len(U)) for i in range(3)], 1) / deg[:, None]; Q += (m - Q) * (.6 * g)[:, None]
        A[:, :3] += (Q - U)[inv]; P[n] = (a, A.astype("<f4"))


def sleeves(X):
    """a sleeve lies near the arm it is on: past the armpit every point is drawn in to a finger's breadth from the skin, and the turned edge inside the hem goes with it"""
    o, J, bones = X["o"], X["J"], X["bones"]; me = o.data; me.calc_loop_triangles(); V = np.array([v.co[:] for v in me.vertices]); b = set(int(i) for i in body.ids(o, "body")); tri = np.array([t.vertices[:] for t in me.loop_triangles if t.vertices[0] in b]); at = {q: i for i, q in enumerate(bones)}; P = X["parts"]
    for n, (a, A) in enumerate(P):
        if a != "top": continue
        A = A.copy(); full = lambda names: sum((A[:, 19:23] * (A[:, 15:19].astype(int) == at[q])).sum(1) for q in names)
        for s, c in (("l", 1), ("r", -1)):
            S, E = np.array(J["l-shoulder"]) * [c, 1, 1], np.array(J["l-elbow"]) * [c, 1, 1]; u = unit(E - S); L = np.linalg.norm(E - S); nb = len(bones); ARMS[:] = (ARMS if c < 0 else []) + [(S, u, L)]; full_ = lambda R_: (lambda M_: (np.add.at(M_, (np.repeat(np.arange(len(R_)), 4), R_[:, 15:19].astype(int).ravel()), R_[:, 19:23].ravel()), M_)[1])(np.zeros((len(R_), nb))); mine = [at[q] for q in (f"upperarm_{s}", f"lowerarm_{s}")]
            Sk = next(q for b_, q in P if b_ == "skin"); Sk = Sk[(Sk[:, 0] * c > S[0] * c * .8) & (Sk[:, 2] > E[2] - .02)]; WS = full_(Sk); on = WS[:, mine].sum(1) > .5; Sk, WS = Sk[on], WS[on]; skin_ = KD(Sk[:, :3])  # the arm itself, and none of the side of the body next to it
            T = tri[(V[tri][:, :, 0] * c > S[0] * c * .82).all(1)]; T = T[[skin_.find(q)[2] < .012 for q in V[T].mean(1).tolist()]]; tree = BVHTree.FromPolygons(V.tolist(), T.tolist()); w = full((f"upperarm_{s}", f"lowerarm_{s}")); go = np.flatnonzero((A[:, 0] * c > 0) & ((A[:, :3] - S) @ u > 0) & ((A[:, :3] - S) @ u < L)); U, inv = np.unique(A[go, :3].round(5), axis=0, return_inverse=True); inv = inv.ravel(); D = np.zeros_like(U); turned = np.zeros(len(U), bool)
            # what is sleeve and what is only the shirt beside it: a sleeve looks away from the arm it goes round, the side of the shirt looks at it
            _q, i_all = np.unique((A[:, :3] * 1e5).round().astype(int), axis=0, return_inverse=True); f = i_all.ravel().reshape(-1, 3); e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); e, cnt = np.unique(e, axis=0, return_counts=True); rim = np.zeros(len(_q), bool); rim[np.unique(e[cnt == 1])] = True; sheet = np.repeat(~rim[f].all(1), 3)[go]; outer = np.zeros(len(U), bool); outer[inv[sheet]] = True; turned = ~outer; Nu = np.zeros_like(U); np.add.at(Nu, inv[sheet], A[go][sheet, 3:6]); rd = U - S; rd = unit(rd - (rd @ u)[:, None] * u)
            gate = ss(-.05, .40, (unit(Nu) * rd).sum(1)) * np.array([float(ss(.040, .026, tree.find_nearest(q)[3] or 9)) if tree.find_nearest(q)[0] is not None else 0. for q in U.tolist()]); own = KD(U[outer]); io = np.flatnonzero(outer); gate = np.where(outer, gate, [gate[io[own.find(q)[1]]] for q in U.tolist()]); near = KD(U); gate = np.array([(lambda h: (gate[[x[1] for x in h]] * (wh := np.exp(-(np.array([x[2] for x in h]) / .009) ** 2))).sum() / wh.sum())(near.find_n(q, 16)) for q in U.tolist()]); along = ((U - S) @ u) / L
            for i, q in enumerate(U):
                h = tree.find_nearest(q.tolist())
                if h[0] is None: continue
                p, m = np.array(h[0]), np.array(h[1]); out = (q - p) @ m; t = float(ss(.06, .22, along[i]) * gate[i]); want = .0052 if turned[i] else .0092; D[i] = (p + m * want - q) * t if out > want else 0
            G = np.zeros_like(D)
            for i, q in enumerate(U.tolist()): h = near.find_n(q, 14); w_ = np.exp(-(np.array([x[2] for x in h]) / .007) ** 2) * (turned[[x[1] for x in h]] == turned[i]); G[i] = (D[[x[1] for x in h]] * w_[:, None]).sum(0) / w_.sum()  # neighbours go together: the outer cloth and the edge turned in behind it keep the distance they had
            G = np.where(turned[:, None], G[io[[own.find(q)[1] for q in U.tolist()]]], G); A[go, :3] += G[inv]
            # and a sleeve is moved by the very bones that move the arm inside it: one with a share of its own let the arm out at the hem as soon as it was raised
            U2 = U + G; W0 = np.zeros((len(U), nb)); W0[inv] = full_(A[go]); t = (ss(.05, .20, along) * gate)[:, None]; M = W0 * (1 - t) + WS[[skin_.find(q)[1] for q in U2.tolist()]] * t; g2 = np.minimum(1, t * 6)
            ed = np.unique(np.sort(np.concatenate([(k := np.full(len(A), -1), k.__setitem__(go, inv))[0].reshape(-1, 3)[:, p_] for p_ in ([0, 1], [1, 2], [2, 0])]), 1), axis=0); ed = ed[(ed[:, 0] >= 0) & (ed[:, 0] != ed[:, 1])]; ed = np.r_[ed, ed[:, ::-1]]; deg = np.maximum(np.bincount(ed[:, 0], minlength=len(U)), 1)[:, None]
            for _ in range(8): H = np.zeros_like(M); np.add.at(H, ed[:, 0], M[ed[:, 1]]); M = M + (H / deg - M) * .5 * g2 * (1 - .92 * ss(.55, 1., t))  # (at the hem it goes exactly with the arm) no two neighbours are ever moved very differently: that is what tears cloth
            M = np.where(turned[:, None], M[io[[own.find(q)[1] for q in U.tolist()]]], M); i4 = np.argsort(-M, 1)[:, :4]; w4 = np.take_along_axis(M, i4, 1); w4 = w4 / np.maximum(w4.sum(1, keepdims=True), 1e-9); hit = t[:, 0] > 1e-3; hit = hit[inv]; A[go[hit], 15:19] = i4[inv][hit]; A[go[hit], 19:23] = w4[inv][hit]; print("SLEEVE", s, "of", len(U), "points", int((gate * ss(.05, .20, along) > .5).sum()), "go with the arm; moved up to %.1f mm" % (np.linalg.norm(G, axis=1).max() * 1e3))
        P[n] = (a, A.astype("<f4"))


def drop(X):
    """shorts hang from the widest part of the hips: one straight fall of cloth over the seat, down to the hem, with nothing drawn in between or under it"""
    import dress; J, P = X["J"], X["parts"]; k = (J["head-2"].z - J["head"].z) / .133; hip = J["l-upper-leg"].z; axis = np.array([J["l-upper-leg"].x, J["l-upper-leg"].y])
    for n, (a, A) in enumerate(P):
        if a != "trousers": continue
        A = A.copy(); U, inv = np.unique(A[:, :3].round(5), axis=0, return_inverse=True); inv = inv.ravel(); mid = np.array([0, (U[:, 1].min() + U[:, 1].max()) / 2]); Q = U.copy()
        for _ in range(2):  # over the seat, one curve from side to side
            zs = np.linspace(hip - .10 * k, Q[:, 2].max(), 40); H = Q.copy()
            for z in zs:
                i = np.flatnonzero((np.abs(Q[:, 2] - z) < .010) & (Q[:, 1] > mid[1])); j = np.flatnonzero((np.abs(Q[:, 2] - z) <= (zs[1] - zs[0]) / 2) & (Q[:, 1] > mid[1]))
                if len(i) < 8 or not len(j): continue
                h = hull(Q[i][:, :2]); h = h[np.argsort(h[:, 0])]; h = h[h[:, 1] > mid[1]]; top_ = {}; [top_.__setitem__(round(x, 4), max(top_.get(round(x, 4), -9), y)) for x, y in h]; xs = sorted(top_); H[j, 1] = np.maximum(Q[j, 1], np.interp(Q[j, 0], xs, [top_[x] for x in xs]) ) * (np.abs(Q[j, 0]) < .12 * k) + Q[j, 1] * (np.abs(Q[j, 0]) >= .12 * k)
            Q = H
        for c in (1, -1):  # and each leg straight down from there
            i = np.flatnonzero((Q[:, 0] * c >= 0) & (Q[:, 2] < hip + .02 * k)); L = dress.hang(Q[i], np.ones(len(i)), hip - .005 * k, .004 * k, .10, np.array([axis[0] * c, axis[1]])); L[:, 0] = np.where(L[:, 0] * c < .002, Q[i, 0], L[:, 0]); Q[i] = L
        T = KD(U); D = Q - U; G = np.zeros_like(D)
        for i, q in enumerate(U.tolist()): h = T.find_n(q, 24); w = np.exp(-(np.array([x[2] for x in h]) / .014) ** 2); G[i] = (D[[x[1] for x in h]] * w[:, None]).sum(0) / w.sum()
        ax_ = np.abs(U[:, 0]) - axis[0]; G *= (ss(hip + .105 * k, hip + .055 * k, U[:, 2]) * np.clip(ss(-.035 * k, .010 * k, ax_) + ss(-.010, .030, U[:, 1] - mid[1]) * ss(hip - .085 * k, hip - .045 * k, U[:, 2]), 0, 1))[:, None]; A[:, :3] += G[inv]; P[n] = (a, A.astype("<f4")); print("DROP", "moved up to %.1f mm" % (np.linalg.norm(G, axis=1).max() * 1e3))


def finer_joints(X):
    """round an elbow and a knee every edge of the skin gets a point in its middle, laid on the round of the limb and not on the straight between its ends: a bend is a curve and not a few flats"""
    P = X["parts"]; n_bones = len(X["bones"]); full = lambda I, W: (lambda M: (np.add.at(M, (np.repeat(np.arange(len(I)), 4), I.astype(int).ravel()), W.ravel()), M)[1])(np.zeros((len(I), n_bones)))
    for n, (a, A) in enumerate(P):
        if a != "skin" or not ZONE: continue
        A = A.astype("f8"); T = A.reshape(-1, 3, 23); near = np.zeros(len(T), bool); mids = []; split = []
        for q in range(3):
            x, y = T[:, q], T[:, (q + 1) % 3]; m = (x[:, :3] + y[:, :3]) / 2; on = np.max([np.linalg.norm(m - c, axis=1) < r * .92 for c, r in ZONE], 0); N1, N2 = unit(x[:, 3:6]), unit(y[:, 3:6]); p1 = m - ((m - x[:, :3]) * N1).sum(1, keepdims=True) * N1; p2 = m - ((m - y[:, :3]) * N2).sum(1, keepdims=True) * N2; V = (x + y) / 2; V[:, :3] = m + .6 * ((p1 + p2) / 2 - m); V[:, 3:6] = unit(N1 + N2)
            i = np.flatnonzero(on); M = (full(x[i, 15:19], x[i, 19:23]) + full(y[i, 15:19], y[i, 19:23])) / 2; o = np.argsort(-M, 1)[:, :4]; w = np.take_along_axis(M, o, 1); V[i, 15:19] = o; V[i, 19:23] = w / np.maximum(w.sum(1, keepdims=True), 1e-9); V[:, 14] = x[:, 14]; mids.append(V); split.append(on)
        split = np.stack(split, 1); k = split.sum(1); out = [T[k == 0]]
        i = k == 3; a_, b_, c_ = T[i, 0], T[i, 1], T[i, 2]; ab, bc, ca = (mids[q][i] for q in range(3)); out += [np.stack(t, 1) for t in ((a_, ab, ca), (ab, b_, bc), (ca, bc, c_), (ab, bc, ca))]
        for q in range(3):
            r1, r2 = (q + 1) % 3, (q + 2) % 3; i = (k == 1) & split[:, q]; x, y, z, m = T[i, q], T[i, r1], T[i, r2], mids[q][i]; out += [np.stack((x, m, z), 1), np.stack((m, y, z), 1)]
            i = (k == 2) & ~split[:, q]; x, y, z = T[i, q], T[i, r1], T[i, r2]; m1, m2 = mids[r1][i], mids[r2][i]; out += [np.stack((x, y, m1), 1), np.stack((x, m1, m2), 1), np.stack((m2, m1, z), 1)]  # y-z and z-x are split
        B = np.concatenate(out); F = np.cross(B[:, 1, :3] - B[:, 0, :3], B[:, 2, :3] - B[:, 0, :3]); s_ = np.sign((F * B[:, 0, 6:9]).sum(1))[:, None]; B[:, :, 6:9] = (unit(F) * np.where(s_ == 0, 1, s_))[:, None]; P[n] = (a, B.reshape(-1, 23).astype("<f4")); print("FINER", len(T), "->", len(B), "triangles of skin")


def hinge(X):
    """an elbow and a knee turn over three or four rings of points on each side of the joint, evenly all the way round, so a bent arm is a bent arm and not a folded strip"""
    J, bones = X["J"], X["bones"]; at = {q: i for i, q in enumerate(bones)}; P = X["parts"]
    for n, (a, A) in enumerate(P):
        if a not in ("skin", "top", "trousers"): continue
        A = A.copy(); I = A[:, 15:19].astype(int); W = A[:, 19:23]
        for s, c in (("l", 1), ("r", -1)):
            for up, low, (p, q, r), half in ((f"upperarm_{s}", f"lowerarm_{s}", ("l-shoulder", "l-elbow", "l-hand"), .046), (f"thigh_{s}", f"calf_{s}", ("l-upper-leg", "l-knee", "l-ankle"), .092)):
                e = np.array(J[q]) * [c, 1, 1]; d = unit(unit(e - np.array(J[p]) * [c, 1, 1]) + unit(np.array(J[r]) * [c, 1, 1] - e)); two = (np.isin(I, (at[up], at[low])) * W).sum(1); on = np.flatnonzero((two > .985) & (np.abs((A[:, :3] - e) @ d) < half * 2.2)); t = ss(-half, half, (A[on, :3] - e) @ d); I[on] = [at[up], at[low], 0, 0]; W[on] = np.stack([1 - t, t, 0 * t, 0 * t], 1)
        A[:, 15:19] = I; A[:, 19:23] = W; P[n] = (a, A)


def fit(story):
    planes.S["pushed_back"] = dict(planes.S["brushed"], sides=.55); planes.CAP["pushed_back"] = .0040; planes.SLEEK["pushed_back"] = .46; planes.S["clip_bun"] = dict(tie=(.084, .040), gap=.0145, wide=.024, rise=.007, bun=.040); planes.CAP["clip_bun"] = .0050; planes.SLEEK["clip_bun"] = .66; was = export.person; carve = export.carve

    def finely(g, keep, ratio, factor=6, mirror=True):
        """the skin leaves with twice the points, and with every one it has round the elbows and the knees: thirteen points cannot make an elbow"""
        if not g.name.startswith("skin") or not ZONE: return carve(g, keep, ratio, factor, mirror)
        P = np.array([v.co[:] for v in g.data.vertices]); tri = sum(len(f.vertices) - 2 for f in g.data.polygons); return carve(g, np.maximum(keep, joints_of(P)), min(1, 26000 / tri), factor, mirror)
    export.carve = finely; make = export.body.make

    def made(p):
        o, rig, J = make(p); import realskin; realskin.ready(p.get("name")) and realskin.lay(o, p["name"], body.ids(o, "body")); ZONE[:] = [(np.array(J[q]) * [c, 1, 1], r) for q, r in (("l-elbow", .105), ("l-knee", .13)) for c in (1, -1)] if p.get("name") in story.ROWS else []; return o, rig, J
    export.body.make = made

    def person(n, p=None):
        was(n, p); X = person.last
        if n not in story.ROWS:
            if drape.ready(n): lip(X); drape.clear(X, n); drape.tee(X, n); covered(X, False); drape.hems(X)  # anybody whose shirt has been dropped on them
            return
        P = X["parts"]; J = X["J"]; flush(X); n == "jonas" and socks(X); real = drape.ready(n); lip(X); real or sleeves(X); n == "kaew" and (drop(X), real or fold(X)); real and (drape.clear(X, n), drape.tee(X, n)); finer_joints(X); real or hinge(X); covered(X, not real); real and (hinge(X), drape.hems(X)); k = (J["head-2"].z - J["head"].z) / .133
        if n == "jonas": P.append(("bag", bumbag(X))); P.append(("hair", hairs(X, jonas_hair)))
        if n == "kaew":
            mid = np.array([0, J["head"].y + .012 * k, J["head"].z + .062 * k]); ax = unit(np.array([0, .084, .040])); H = np.concatenate([a for q, a in P if q == "hair"])[:, :3].astype("f8"); d = (H - mid) @ ax; far = H[d > np.percentile(d, 99.5) - .030 * k]; c = far.mean(0); c[0] = 0; X["at"] = c
            P[:] = [q for q in P if q[0] != "shoes"] + [("shoes", sandals(X, story.C["tan"]))]
            for i, (a, A) in enumerate(P):
                if a in ("cap", "hair"): A = A.copy(); A[:, 11:14] *= .55; P[i] = (a, A)
            P.append(("clip", clip(X, c, ax))); P.append(("hoops", hoops(X))); P.append(("hair", hairs(X, lambda add, z: kaew_hair(add, dict(z, tie=mid + ax * .1 * k, clip=c)))))
        if n in story.HAND: import json; j_ = json.load(open(f"{export.OUT}/{n}.json")); j_["person"]["hip"] = story.HAND[n]; json.dump(j_, open(f"{export.OUT}/{n}.json", "w"))
        print("WEARS", n, {a: len(b) // 3 for a, b in P if a in ("bag", "clip", "hoops")}, "hair", [len(b) // 3 for a, b in P if a == "hair"])
    export.person = person
    import repal, street; under = street.under; calm = repal.calm

    def even_neck(q, f, tall):
        """where head and neck overlap, a point just under the other skin is in the dark, and its darkness ran out over the triangle in a little dark tooth: round the join the shade is what it is beside it"""
        ao = calm(q, f, tall); m = q["c"][:, 3].astype(int); k = q["n"][:, 3]; i = (k < 2) & (m > 98) & (m < 140)
        ao = ao.copy()
        if i.any(): ao[i] = np.maximum(ao[i], int(np.percentile(ao[i], 45)))
        ao[k == 2] = np.maximum(ao[k == 2], int(.50 * 32767)); ao[k == 0] = np.maximum(ao[k == 0], int(.62 * 32767))  # a point up inside a sleeve is black, and its black ran out over the arm below the hem in an angular patch
        return ao
    cut = street.cut

    def finer(A, want, guard=None):
        """seen from an arm's length away: the closest version keeps every point of its cloth, so no turned edge is ever torn, and half as many again on its skin"""
        n = len(A) // 3; return A if .795 < want / n < .805 and ZONE and drape.ready(story.NOW_[0]) and .9 < np.median(A[:, 14]) < 1.1 else cut(A, int(n * .86), export.dress.hemline(A, 1.)) if .795 < want / n < .805 else cut(A, min(n, 23000) if want == 8800 else min(n, 4200) if want == 2300 else want, (lambda B: np.maximum(guard(B) if guard else 0, (.97 if want == 8800 else .5) * joints_of(B))) if want in (8800, 2300) else guard)
    street.cut = finer
    if BOTH[0] is None: BOTH[0] = 1; repal.calm = even_neck

    def neat(parts, bones):
        """the neck is drawn in under a collar, but never where the head's own skin ends: that left a row of small nicks above the neckline of somebody with a short neck"""
        out = under(parts, bones); H = next(q for b, q in parts if b == "head")[:, :3]; H = np.unique(H.round(4), axis=0); H = H[H[:, 2] < H[:, 2].min() + .05]; from mathutils.kdtree import KDTree; T = KDTree(len(H)); [T.insert(q, i) for i, q in enumerate(H.tolist())]; T.balance(); res = []
        for (a, A), (_b, B) in zip(parts, out):
            if a == "skin": high = A[:, 2] > H[:, 2].min() - .07; w = np.ones(len(A)); w[high] = [float(ss(.018, .050, T.find(q)[2])) for q in A[high, :3].tolist()]; arm_ = sum((A[:, 19:23] * (A[:, 15:19].astype(int) == bones.index(q_))).sum(1) for q_ in ("upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r")); al_ = np.max([np.where(A[:, 0] * S_[0] > 0, ((A[:, :3] - S_) @ u_) / L_, 0) for S_, u_, L_ in ARMS], 0) if ARMS else np.zeros(len(A)); own_ = ss(.50, .80, arm_) * ss(.08, .26, al_); w = w * (1 - .88 * own_); B = B.copy(); nb_ = len(bones); F_ = lambda R_: (lambda M_: (np.add.at(M_, (np.repeat(np.arange(len(R_)), 4), R_[:, 15:19].astype(int).ravel()), R_[:, 19:23].ravel()), M_)[1])(np.zeros((len(R_), nb_))); hit_ = np.flatnonzero(own_ > .001); W_ = F_(B[hit_]) * (1 - own_[hit_, None]) + F_(A[hit_]) * own_[hit_, None]; i4_ = np.argsort(-W_, 1)[:, :4]; w4_ = np.take_along_axis(W_, i4_, 1); B[hit_, 15:19] = i4_; B[hit_, 19:23] = w4_ / np.maximum(w4_.sum(1, keepdims=True), 1e-9); B[:, :3] = A[:, :3] + (B[:, :3] - A[:, :3]) * w[:, None]  # and an arm is as thick inside its sleeve as outside it: drawn in by 9 mm it had a notch at the hem, and moved by the cloth's bones instead of its own it thinned when it was raised
            res.append((a, B))
        return res
    street.under = neat
