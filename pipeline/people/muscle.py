"""Expressions carried over from Meta's Momentum Human Rig (Apache-2.0, https://github.com/facebookresearch/MHR; the notice goes with the app) onto our own heads.
muscle.npz holds its 72 face shapes read at our points (matched by hand-set marks and a bent fit, once for everybody). What is carried is not how far a point goes but how each small patch of skin
turns, stretches and folds, laid in the direction that patch has on this person. So the way a corner travels comes out of this person's own cheek, lips and jaw, and nobody is pulled towards a common face."""
import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); _M = {}
def both(**k): return {f"{n}_{s}": v for n, v in k.items() for s in "LR"}
def quad(n, v, w=None): return {f"{n}_{s}{h}": (v if h == "T" or w is None else w) for s in "LR" for h in "TB"}
def add(*a):
    r = {}
    for d in a:
        for k, v in d.items(): r[k] = r.get(k, 0) + v
    return r
# whole expressions, as FACS mixes. The names of the engine are made of these below
SMALL = both(lipCornerPuller=.40, cheekRaiser=.26, lidTightener=.10)  # the first half of a smile: cheeks and lower lids lead, the corners are half way
SMILE = both(lipCornerPuller=.66, cheekRaiser=.27, nasolabialFurrow=.26, lidTightener=.10)
JAW = {"jawDrop": .40}
LAUGH = add(both(lipCornerPuller=.78, cheekRaiser=.42, upperLipRaiser=-.10, lowerLipDepressor=.10, nasolabialFurrow=.32, lidTightener=.16), {"jawDrop": .25})
MIX = dict(hinge=JAW, aa={"jawDrop": .50}, jaw={"jawDrop": .50}, spread=both(lipStretcher=.40), round=add(both(lipPucker=.60), quad("lipFunneler", .32)), part=both(lowerLipDepressor=.45, upperLipRaiser=.22),
    ee=add(both(lipStretcher=.50, lowerLipDepressor=.30), {"jawDrop": .10}), oo=add(both(lipPucker=.75), quad("lipFunneler", .35), {"jawDrop": .10}), ue=add(both(lipPucker=.35), {"jawDrop": .10}), sn=add(both(lipStretcher=.25, lowerLipDepressor=.25), {"jawDrop": .08}),
    mbp=both(lipPressor=.60), browUp=both(innerBrowRaiser=.55, outerBrowRaiser=.50), browDown=both(browLowerer=.50), browIn=add(both(innerBrowRaiser=.35, browLowerer=.30)), browAsk={"innerBrowRaiser_L": .35, "outerBrowRaiser_L": .55, "browLowerer_R": .30}, sad=both(lipCornerDepressor=.45, innerBrowRaiser=.35))
MIX["or"] = add(both(lipPucker=.40), quad("lipFunneler", .30), {"jawDrop": .32})


def data():
    if not _M:
        z = np.load(HERE + "/muscle.npz"); _M.update({k: z[k] for k in z.files}); _M["at"] = {n: i for i, n in enumerate(_M["names"].tolist())}
    return _M


def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def turn(a, b):
    """the shortest turn that takes direction a to direction b, for many at once"""
    v = np.cross(a, b); c = (a * b).sum(1); K = np.zeros((len(a), 3, 3)); K[:, 0, 1], K[:, 0, 2], K[:, 1, 0], K[:, 1, 2], K[:, 2, 0], K[:, 2, 1] = -v[:, 2], v[:, 1], v[:, 2], -v[:, 0], -v[:, 1], v[:, 0]; return np.eye(3) + K + K @ K / np.maximum(1 + c, .2)[:, None, None]
def frame(p, T): a, b = p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]]; n = np.cross(a, b); return np.stack([a, b, n / np.sqrt(np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-14))], 2)


class Head:
    """one person's head, made ready once: solve(mix) gives how every point goes (N, 3), metres"""
    def __init__(s, co, eyes, S):
        M = data(); s.co = co = np.asarray(co, "f8"); s.eyes = eyes; n = len(co); src = S.astype("f8").copy(); src[M["points"]] = M["rest"]; s.src = src; T = M["faces"].astype(int); s.pt = M["points"]
        a = np.cross(src[T[:, 1]] - src[T[:, 0]], src[T[:, 2]] - src[T[:, 0]]); b = np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]); A, B = np.linalg.norm(a, axis=1), np.linalg.norm(b, axis=1); s.area = B / 2
        # the skin's own direction, smoothed over the neighbours: small patches lie at odd angles in both heads
        def smooth(q, k=6):
            for _ in range(k): v = np.zeros((n, 3)); [np.add.at(v, T[:, i], q) for i in range(3)]; q = unit(v)[T].sum(1)
            return unit(q)
        s.A = turn(smooth(a), smooth(b)); sane = (A > 1.2e-8) & (B > 1e-9) & ((unit(a) * smooth(a, 2)).sum(1) > .15); s.trust = np.where(sane, 1., 0.); s.T = T
        inv = np.linalg.pinv(np.stack([co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]], 2)); g = np.concatenate([-inv.sum(1, keepdims=True), inv], 1); m = len(T)  # the slope of a patch from its three corners
        s.g, s.w = g, s.area * np.maximum(s.trust, .15)  # plain numpy: this runs inside Blender, which has no SciPy
        used = np.zeros(n, bool); used[np.unique(T)] = True; x, y, z = np.abs(S[:, 0]), S[:, 1], S[:, 2]; e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True)
        import face_rig as R
        rim = np.zeros(n, bool); rim[u[c == 1].ravel()] = True; rim[[i for i in R.RINGS[8]]] = False; lids = np.r_[M["edgel"], M["edger"]]; rim[lids] = False; s.lids = lids; s.free = used & ~rim & ~((z > 1.470) | (y > -.034) | (x > .072)); s.used = used; s.R = R; s.S = S; s.lu = {}; s.nb = u; s.on = np.flatnonzero(used); back = np.full(n, -1); back[s.on] = np.arange(len(s.on)); s.back = back; s.L = np.zeros((len(s.on),) * 2); K_ = np.einsum("mik,mjk->mij", g, g) * s.w[:, None, None]; np.add.at(s.L, (np.repeat(back[T], 3, 1).ravel(), np.tile(back[T], (1, 3)).ravel()), K_.ravel())

    def solve(s, mix, hold=None):
        """hold: {point: where it goes}, for the edges of the lids"""
        M = data(); d = np.zeros_like(s.src); q = np.zeros((len(s.pt), 3))
        for k, v in mix.items(): q += M["d"][M["at"][k]].astype("f8") * v
        d[s.pt] = q; F0, F1 = frame(s.src, s.T), frame(s.src + d, s.T); D = F1 @ np.linalg.inv(F0 + np.eye(3) * 1e-12) - np.eye(3); D = s.A @ D @ s.A.transpose(0, 2, 1); size = np.linalg.norm(D, axis=(1, 2)); D *= (np.minimum(size, 1.9) / np.maximum(size, 1e-9))[:, None, None]
        bad = s.trust < .5  # patches the match has crushed take what their neighbours do
        for _ in range(8):
            v = np.zeros((len(s.co), 3, 3)); w = np.zeros(len(s.co)); g = np.where(bad, .02, 1.) * s.area
            for i in range(3): np.add.at(v, s.T[:, i], D * g[:, None, None]); np.add.at(w, s.T[:, i], g)
            v /= np.maximum(w, 1e-15)[:, None, None]; D[bad] = v[s.T[bad]].mean(1)
        rhs = np.zeros_like(s.co); each = np.einsum("mck,mdk->mcd", s.g, D) * s.w[:, None, None]; [np.add.at(rhs, s.T[:, i], each[:, i]) for i in range(3)]; out = np.zeros_like(s.co); fixed = ~s.free if hold is None else ~s.free | np.isin(np.arange(len(s.co)), list(hold)); key = "h" if hold is not None else "f"
        if hold is not None: i = np.array(list(hold)); out[i] = np.array([hold[k] for k in i])
        fr = np.flatnonzero(~fixed & s.used); fx = np.flatnonzero(fixed & s.used); a, b = s.back[fr], s.back[fx]
        if key not in s.lu: s.lu[key] = np.linalg.inv(s.L[np.ix_(a, a)])
        out[fr] = s.lu[key] @ (rhs[fr] - s.L[np.ix_(a, b)] @ out[fx]); out[~s.used] = 0
        return out


KEPT = {"glow", "warm", "smile", "spread", "round", "mbp", "browUp", "browDown", "browIn", "browAsk", "sad"}  # the lips stay together in these
def lean(mix, l): return {k: v * (1 + l * (1 if "_L" in k else -1 if "_R" in k else 0)) for k, v in mix.items()}  # nobody smiles quite evenly


def lids(H, d):
    """what the edges of the lids do in one shape: the upper one stays (blinking is its own business), the lower one follows the cheek a few millimetres under it, sliding on the ball"""
    M = data(); hold = {}
    for g, key in enumerate(("edgel", "edger")):
        e = M[key]; c, r = np.asarray(H.eyes[g], "f8"), H.eyes[2]; p = H.co[e]; x = p[:, 0]; a, b = x.argmin(), x.argmax(); t = (x - x[a]) / (x[b] - x[a]); line = p[a, 2] + (p[b, 2] - p[a, 2]) * t; low = p[:, 2] < line; mid = np.sin(np.pi * np.clip(t, 0, 1)) ** .7
        for v, q, l, s in zip(e, p, low, mid):
            if not l: hold[int(v)] = np.zeros(3); continue
            at = q + [0, 0, -.0055]; w = np.exp(-((H.co[H.pt] - at) ** 2).sum(1) / (2 * .0016 ** 2)); lift = float((d[H.pt, 2] * w).sum() / max(w.sum(), 1e-9)); lift = np.clip(lift, -.001, .0085) * .42 * s; o = q[1:] - c[1:]; k = lift / max(abs(o[0]), 1e-4); cs, sn = np.cos(k), np.sin(k); hold[int(v)] = np.array([0, o[0] * cs + o[1] * sn - o[0], o[1] * cs - o[0] * sn - o[1]])  # a small turn about the middle of the eye
    return hold


def off_ball(H, d):
    """no skin goes into the eye"""
    P = H.co + d
    for c in H.eyes[:2]: r = P[H.pt] - c; n = np.linalg.norm(r, axis=1); n0 = np.linalg.norm(H.co[H.pt] - c, axis=1); want = np.minimum(n0, H.eyes[2] * 1.02); m = (n < want) & (n0 < H.eyes[2] * 1.6); d[H.pt[m]] += r[m] / n[m][:, None] * (want - n)[m][:, None]
    return d


def skin(H, d, hold, most=1.55, least=.45, times=60):
    """skin is only so stretchy: any edge that grows or shrinks past that hands the rest on to its neighbours. This is what keeps the corners of the mouth whole in a laugh"""
    e = H.nb; p, q = e[:, 0], e[:, 1]; w = np.where(H.free, 1., 0.); w[list(hold)] = 0; l0 = np.linalg.norm(H.co[p] - H.co[q], axis=1); base = np.maximum(l0, .0009); P = H.co + d; cnt = np.maximum(np.bincount(np.r_[p, q], minlength=len(P)), 1)
    for _ in range(times):
        v = P[q] - P[p]; l = np.linalg.norm(v, axis=1); want = np.clip(l, np.minimum(l0 * least, l), base * most); m = np.flatnonzero(np.abs(want - l) > 1e-6)
        if not len(m): break
        g = (v[m] / np.maximum(l[m], 1e-9)[:, None]) * ((l - want)[m] / np.maximum(w[p[m]] + w[q[m]], 1e-9))[:, None]; o = np.zeros_like(P); np.add.at(o, p[m], g * w[p[m]][:, None]); np.add.at(o, q[m], -g * w[q[m]][:, None]); P += o / np.sqrt(cnt)[:, None] * .8
    return P - H.co


def lips(H, d, shut):
    """lips that touch move as one; lips that part never pass through each other"""
    R, co = H.R, H.co; hu, hl = R.UPPER, R.LOWER
    if shut:
        ru, rl = R.seam(co, 6, hu, d), R.seam(co, 6, hl, d)
        for q in hu + hl:
            x = co[R.RINGS[8][q], 0]; m = (ru(x) + rl(x)) / 2; e = m - d[R.RINGS[6][q]]
            for r, w in R.FADE: v = R.RINGS[r][q]; d[v] = m if w == 1 else d[v] + e * w
        for q in hl[1:-1]: d[R.RINGS[8][q], 2] += .00003; d[R.RINGS[7][q], 2] += .00002  # the lower lip tucks in a hair behind the upper one: shut is shut
        return d
    for _ in range(12):
        P = co + d; a, b = R.seam(P, 8, hu), R.seam(P, 8, hl); worst = 0.
        for half, sg in ((hu, 1), (hl, -1)):
            for q in half:
                i = P[R.RINGS[8][q], 0]; e = float((b(i) - a(i))[2]); worst = max(worst, e)
                if e <= 0: continue
                for r, w in R.FADE: d[R.RINGS[r][q], 2] += sg * e * .55 * w
        if worst < .0001: break
    return d


def on_teeth(H, d, front):  # the lower lip lies on the lower teeth, which stand 2.6 mm further in
    """lips lie on the teeth: one that is drawn back stops there and slides round them. front: how far behind the middle of the lips the teeth are, millimetres at x"""
    R = H.R; P = H.co + d; m = (H.co[R.RINGS[8][37]] + H.co[R.RINGS[8][18]]) / 2
    for r, room in ((8, 1.1), (7, 1.5), (6, 2.0), (5, 2.5), (4, 3.0)):
        i = np.array(R.RINGS[r]); x = (P[i, 0] - m[0]) * 1000; most = m[1] + (front(x) - room + 2.6 * np.isin(np.arange(38), R.LOWER) * np.clip(1 - (x / (.8 * np.abs(x).max())) ** 2, 0, 1)) * .001;  # and in the corners the two lips are one
        over = np.where(np.abs(x) < 25, np.maximum(P[i, 1] - most, 0), 0); d[i, 1] -= over
    return d


def shapes(co, eyes, S, l=0., names=(), front=None, much=1.):
    """name -> (points, 3) metres, on this person. l: how much more their left does than their right"""
    H = Head(co, eyes, S); M = data()
    def one(mix, shut):
        d = H.solve(mix); hold = lids(H, d); d = skin(H, H.solve(mix, hold), hold); 
        for e, b in (("edgel", "backl"), ("edger", "backr")): i = np.linalg.norm(H.co[M[b]][:, None] - H.co[M[e]][None], axis=2).argmin(1); d[M[b]] = d[M[e]][i]
        d = lips(H, off_ball(H, d), shut); d = on_teeth(H, d, front) if front else d
        if shut: return skin(H, d, {**hold, **{i: 0 for i in H.R.RINGS[8]}}, times=60)
        w = np.abs(H.co[H.R.RINGS[8], 0]); mid = [i for i, x in zip(H.R.RINGS[8], w) if x < .62 * w.max()]  # an open mouth: the middle of the lips stays where it is, and the corners share out what the last few points had to take alone
        for _ in range(3): d = lips(H, skin(H, d, {**hold, **{i: 0 for i in mid}}, most=1.45, least=.55, times=80), False)
        return d
    D = {n: one(m, n in KEPT) for n, m in MIX.items()}
    if "glow" in names:
        big = lambda q: {k: v * (much if k != "jawDrop" else 1) for k, v in lean(q, l).items()}; G = one(big(SMALL), True); A = one(big(SMILE), True); D["glow"], D["warm"], D["smile"] = G, A - G, A; D["jaw"] = (one(big(LAUGH), False) - A - .62 * D["hinge"]) / .8  # the rest of a laugh, laid over the smile and the open jaw (face.ts)
    else: D["smile"] = one(SMILE, True)
    f = np.clip((S[:, 2] - 1.266) / .024, 0, 1); f = (f * f * (3 - 2 * f))[:, None]
    for n in D: D[n] = D[n] * f; D[n][np.linalg.norm(D[n], axis=1) < 4e-5] = 0
    return D
