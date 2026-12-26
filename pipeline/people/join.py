"""Where the head's own mesh meets the neck, once, for everybody: how far along the skin each point is from that ring. Up is plus, down is minus.
The street file carries it (mark), the light uses it, and the two paintings are brought to one colour by it (meet), so there is nothing left to see where they join."""
import os
import numpy as np
import skin
FAR = .10  # metres either way that a byte can say


def field():
    """for each of the shared points: metres from the ring where the head's own painting starts, and the ring's own points in order"""
    f = os.path.join(skin.WORK, "join.npz")
    if os.path.exists(f): q = np.load(f); return q["d"], q["ring"]  # made once, outside Blender: python join.py
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    q = np.load(skin.WORK + "/planes.npz"); T = q["T"]; co = np.load(skin.WORK + "/std.npz")["co"].astype(float); u = q["uv"][T][..., 0]; hd = q["use"] | (np.ptp(u, axis=1) > .5) & (co[T][:, :, 2] > 1.318).all(1); e = {}  # what wears the head's own painting: all of its map, and the strip up the back where the map joins itself
    for t in T[hd]:
        for a, b in ((0, 1), (1, 2), (2, 0)): k = tuple(sorted((int(t[a]), int(t[b])))); e[k] = e.get(k, 0) + 1
    nb, rings = {}, []
    for (a, b), c in e.items():
        if c == 1: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    left = set(nb)
    while left:
        ring, last = [min(left)], None
        while True:
            left.discard(ring[-1]); go = [v for v in nb[ring[-1]] if v != last and (v in left or v == ring[0] and len(ring) > 2)]
            if not go or go[0] == ring[0]: break
            last = ring[-1]; ring.append(go[0])
        rings.append(ring)
    around = [g for g in rings if len(g) > 20 and co[g, 2].max() < 1.335 and np.ptp(co[g, 0]) > .08 and np.ptp(co[g, 1]) > .06]; assert len(around) == 1, ("the painting must stop in one ring round the neck, not at a mouth or an ear", [(len(g), co[g, 2].min(), co[g, 2].max(), np.ptp(co[g, 0]), np.ptp(co[g, 1])) for g in rings]); ring = around[0]; assert all(len(nb[v]) == 2 for v in ring)
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); w = np.linalg.norm(co[E[:, 0]] - co[E[:, 1]], axis=1) + 1e-9; G = coo_matrix((w, (E[:, 0], E[:, 1])), shape=(len(co),) * 2).tocsr(); G = G.maximum(G.T); d = dijkstra(G, indices=ring, min_only=True)
    up = np.zeros(len(co), bool); up[np.unique(T[hd])] = True; d = np.where(np.isinf(d), 9., d) * np.where(up, 1, -1); d[ring] = 0; np.savez(f, d=d, ring=np.array(ring), wear=hd); return d, np.array(ring)


def near(P, co, use, v, k=4):
    """a value carried from the shared points to any place on the skin"""
    try: from scipy.spatial import cKDTree; d, i = cKDTree(co[use]).query(P, k=k)
    except ImportError:  # inside Blender
        from mathutils.kdtree import KDTree
        t = KDTree(len(use)); [t.insert(q, j) for j, q in enumerate(co[use].tolist())]; t.balance(); r = [t.find_n(q, k) for q in P.tolist()]; d, i = np.array([[h[2] for h in q] for q in r]), np.array([[h[1] for h in q] for q in r])
    w = 1 / (d + 2e-4) ** 2; return (v[use][i] * w).sum(1) / w.sum(1)


def mark(P, kind, co):
    """a byte for every point of skin: 128 on the ring, 1 a full FAR below it, 255 a full FAR above"""
    d, _ = field(); use = np.unique(np.load(skin.WORK + "/planes.npz")["T"]); out = np.full(len(P), 128, "u1")
    for code, lo, hi in ((0, -FAR, 0), (1, 0, FAR)):
        i = kind == code
        if i.any(): out[i] = (128 + 127 * np.clip(near(P[i], co, use, d), lo, hi) / FAR).round()
    return out


_maps = {}


def places(which, size):
    """for every dot of a painting that lies on skin: which dot, how far from the ring, which way round the neck, and where on the body"""
    if (which, size) not in _maps:
        m = skin.texels(which); n = m["pos"].shape[0]; s = n // size; assert n == s * size, (n, size); o = slice(s // 2, None, s); P, on, ti, tw = m["pos"][o, o], m["hit"][o, o], m["ti"][o, o], m["tw"][o, o]; on = (on > 0) & (P[..., 2] > 1.0); d, _ = field(); y, x = np.nonzero(on); f = (d[ti[y, x]] * tw[y, x]).sum(-1); q = P[y, x].astype(float); a = np.zeros(len(f)); i = np.abs(f) < .07; a[i] = along(q[i])[0]; _maps[which, size] = y, x, f, a, q
    return _maps[which, size]


lin = lambda i: (lambda c: np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))(i.astype("f8") / 255)
srgb = lambda c: (np.where(c < .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055) * 255).clip(0, 255)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def along(P):
    """how far round the ring the nearest place on it is, in metres, and how long the ring is"""
    from scipy.spatial import cKDTree
    _, ring = field(); co = np.load(skin.WORK + "/std.npz")["co"].astype(float); R = np.r_[co[ring], co[ring[:1]]]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=1))]; s = np.linspace(0, l[-1], 241)[:-1]; return s[cKDTree(np.stack([np.interp(s, l, R[:, i]) for i in range(3)], 1)).query(P)[1]], l[-1]


def rim(P, far=.025):
    """for a sheet of hair given as loose triangles: a byte for every point, how far in from the sheet's edge it is (255: far or more). The edge is then drawn as single hairs"""
    q, inv = np.unique((P * 1e5).round().astype("i8"), axis=0, return_inverse=True); f = inv.ravel().reshape(-1, 3); e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, n = np.unique(e, axis=0, return_counts=True); u = u[(n == 1) & (u[:, 0] != u[:, 1])]
    if not len(u): return np.full(len(P), 255, "u1")
    a, b = q[u[:, 0]] / 1e5, q[u[:, 1]] / 1e5; d = b - a; x = q[:, None] / 1e5 - a; t = np.clip((x * d).sum(-1) / np.maximum((d * d).sum(-1), 1e-12), 0, 1); m = np.linalg.norm(x - d * t[..., None], axis=-1).min(1); return (255 * np.clip(m / far, 0, 1)).round().astype("u1")[inv.ravel()]


def round_neck(a, v, L, w=.006):
    """a value by the way round the ring, smooth and joined up at its ends"""
    g = np.linspace(0, L, 241)[:-1]; d = np.abs((a[None] - g[:, None] + L / 2) % L - L / 2); k = np.exp(-(d / w) ** 2 / 2); n = k.sum(1); r = (k @ v) / np.maximum(n, 1e-6)[:, None]; assert n.min() > .05, "a stretch of the join has no paint"; return lambda q: np.stack([np.interp(q, np.r_[g, L], np.r_[r[:, i], r[0, i]]) for i in range(v.shape[1])], 1)


def calm(body, top=-.10):
    """The neck and what a collar shows, painted as smoothly as the face above it: broad flat shapes are for cloth-side skin, never for the join. body: colours 0..255, first row at the bottom"""
    import cv2
    s = body.shape[0]; y, x, f, a, q = places("body", s); c = lin(body); w = np.zeros((s, s)); w[y, x] = 1; k = np.zeros((s, s)); arm = np.abs(q[:, 0]); k[y, x] = ss(top - .06, top + .03, f) * ss(.20, .14, arm); sg = s / 1024 * 16; b = lambda v: cv2.GaussianBlur(v, (0, 0), sg)
    n = np.maximum(b(w), 1e-4); m = np.stack([b(c[..., i] * w) / n for i in range(3)], -1)
    fr = np.full((s, s), 9.); fr[y, x] = f; v = m @ [.25, .6, .15]; q_ = (k > .5) & (np.abs(fr + .035) < .035); mid = np.median(v[q_]); hue = np.median(m[q_] / v[q_][:, None], 0); g = ss(.55, .80, v / mid)[..., None]; m = m * (1 - g) + g * (.6 * v + .4 * mid)[..., None] * hue  # one tone all the way round, on skin and never on hair: a flushed cheek on the shared body once left a red stain under the jaw
    return srgb(c * (1 - k[..., None]) + m * k[..., None])


def meet(head, body, fade=.055):
    """the head's painting brought to the neck's colour where they touch, all the way round, and back to its own by the jaw"""
    s = head.shape[0]; y, x, f, a, _ = places("head", s); by, bx, bf, ba, _q = places("body", body.shape[0]); c, b = lin(head), lin(body); i, j = np.abs(f) < .005, np.abs(bf) < .006; assert i.sum() > 40 and j.sum() > 60, (i.sum(), j.sum())
    L = along(np.zeros((1, 3)))[1]; h, n = round_neck(a[i], c[y[i], x[i]], L), round_neck(ba[j], b[by[j], bx[j]], L); i = np.abs(f) < .07; y, x, f, a = y[i], x[i], f[i], a[i]; r = np.clip(n(a) / np.maximum(h(a), 1e-4), .4, 2.5); k = ss(fade, .002, f)[:, None]; c[y, x] *= 1 + (r - 1) * k; return srgb(c)


def tint(head, body):
    """what a shared body has to be multiplied by, red green blue in linear light, to be this person's own: nine painted bodies serve everybody, and hands, arms and neck must be the colour of the face above them"""
    q = np.abs(skin.texels("head")["pos"]); near = (np.abs(q[..., 0] - .035) < .012) & (np.abs(q[..., 2] - 1.368) < .010) & (skin.texels("head")["pos"][..., 1] < -.09); b = np.abs(skin.texels("body")["pos"][..., 0]); arm = (b > .30) & (b < .45)
    r = np.median(lin(head)[near], 0) / np.median(lin(body)[arm], 0); k = float(r @ np.array([.25, .6, .15])); return [round(float(v), 3) for v in np.clip(k * (r / k) ** .55, .55, 1.8)]  # a cheek is a little redder than an arm on everybody


def tinted(body, t): return srgb(lin(body) * np.array(t))


def step(head, body):
    """how far apart the two paintings are along the ring, in Lab lightness and colour (0..100 scale): the worst way round, and the middle"""
    import cv2
    lab = lambda v: cv2.cvtColor(np.clip(v, 0, 1).astype("f")[None], cv2.COLOR_RGB2LAB)[0]; L = along(np.zeros((1, 3)))[1]; g = np.linspace(0, L, 120); out = []
    for im, w, e in ((head, "head", .005), (body, "body", .006)): y, x, f, a, _ = places(w, im.shape[0]); i = np.abs(f) < e; out.append(lab(srgb(round_neck(a[i], lin(im)[y[i], x[i]], L, .005)(g)) / 255))
    d = np.linalg.norm(out[0] - out[1], axis=1); _, ring = field(); co = np.load(skin.WORK + "/std.npz")["co"]; R = co[np.r_[ring, ring[:1]]]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=1))]; nape = (np.abs(np.interp(g, l, R[:, 0])) < .012) & (np.interp(g, l, R[:, 1]) > -.02)  # the hair starts there, darker on one side than the other
    return float(d[~nape].max()), float(np.median(d)), float(np.median(out[0][:, 0] - out[1][:, 0])), float(d[nape].max())


if __name__ == "__main__":
    f = os.path.join(skin.WORK, "join.npz"); os.path.exists(f) and os.remove(f); d, ring = field(); print("ring of", len(ring), "points")
