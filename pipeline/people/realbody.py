"""A human body surface (Meta MHR, Apache-2.0) laid on OUR skeleton and set to one person's own measures.  python realbody.py kaew jonas [--draw]
Our bones, our heads and all movement stay. Below the neck the skin comes from MHR: its own body shapes and the thickness of each limb are solved until
the body measures like the person (human.want). Out: work/people/real-<name>.npz (P, T, own bone per point, weights on our bones)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import numpy as np, anatomy, human
W = human.WORK + "/"; M = np.load(W + "mhr/mini.npz"); NM = [str(x) for x in M["rig.joint_names"]]; TURN = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1) * .01
LIKE = dict(jonas=("white", False, 186, 29, -.45), kaew=("thai", True, 150, 32, -.75))
def _joints():
    b = M["rig.inverse_bind_pose"].astype("f8"); q, t, s = b[:, 3:7] * [-1, -1, -1, 1], -b[:, :3], b[:, 7]; u, w = q[:, :3], q[:, 3:]; x = 2 * np.cross(u, t); return dict(zip(NM, TURN((t + w * x + np.cross(u, x)) / s[:, None])))
G = _joints(); A = TURN(M["lod.base_shape"].astype("f8")); S = TURN(M["lod.shape_vectors"][:45].astype("f8")); F = M["lod.faces"].astype("i4"); wi, ww = M["lod.skin_indices"].astype("i4"), M["lod.skin_weights"].astype("f8")
def bone(n):
    side = "_" + n[0] if n[:2] in ("l_", "r_") else ""; m = n[2:] if side else n
    for f in ("pinky", "ring", "middle", "index", "thumb"):
        if m.startswith(f): k = m[len(f):].strip("_"); return "hand" + side if k == "0" else f"{f}_0{3 if k == 'null' else k}{side}"
    for a, b in (("uparm", "upperarm"), ("lowarm", "lowerarm"), ("wrist_twist", "lowerarm"), ("wrist", "hand"), ("clavicle", "clavicle"), ("upleg", "thigh"), ("lowleg", "calf"), ("ball", "ball"), ("foot", "foot"), ("talocrural", "foot"), ("subtalar", "foot"), ("transversetarsal", "foot")):
        if m.startswith(a): return b + side
    return dict(root="pelvis", c_spine0="spine_01", c_spine1="spine_01", c_spine2="spine_02", c_spine3="spine_03").get(n, "neck_01" if n.startswith("c_neck") else "head")
BN = [bone(n) for n in NM]; NAMES = sorted(set(BN)); K = np.array([NAMES.index(b) for b in BN]); w = np.zeros((len(A), len(NAMES))); [np.add.at(w, (np.arange(len(A)), K[wi[:, j]]), ww[:, j]) for j in range(8)]; w /= w.sum(1, keepdims=True); OWN = np.array(NAMES)[w.argmax(1)]
THEIR = {}; [THEIR.setdefault(bone(n), n) for n in NM if not n.endswith(("twist", "proc", "null"))]; THEIR.update(head="c_head", thumb_01_l="l_thumb1", thumb_01_r="r_thumb1", neck_01="c_neck", foot_l="l_foot", foot_r="r_foot")
for s_ in "lr": THEIR["hand_" + s_] = s_ + "_wrist"
NEXT = {**{f"{a}_{s}": f"{b}_{s}" for s in "lr" for a, b in (("upperarm", "lowerarm"), ("lowerarm", "hand"), ("hand", "middle_01"), ("thigh", "calf"), ("calf", "foot"), ("foot", "ball"), *((f"{f}_0{i}", f"{f}_0{i + 1}") for f in ("thumb", "index", "middle", "ring", "pinky") for i in (1, 2)))}, "neck_01": "head"}
GROUPS = dict(up="upperarm", low="lowerarm", thigh="thigh", calf="calf", hand="hand", neck="neck")
def turn(a, b): a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; X = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + X + X @ X / (1 + c)
class Tape:
    """a tape measure: real cuts through the surface (every edge that crosses the plane), so it reads the same on a coarse and on a fine body"""
    def __init__(s, T, own):
        e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); st = lambda *k: np.array([str(o).startswith(k) for o in own]); left = np.array([str(o).endswith("_l") for o in own]); fing = st("thumb", "index", "middle", "ring", "pinky"); arm = st("upperarm", "lowerarm", "hand") | fing; head = np.array([str(o) == "head" for o in own])
        k = lambda m: e[m[e[:, 0]] & m[e[:, 1]]]; s.tor, s.up, s.neck, s.arm, s.leg, s.all = k(~arm & ~head), k(st("upperarm", "clavicle", "spine_03")), k(st("neck", "head", "spine_03", "clavicle")), k(arm & left & ~fing), k(st("thigh", "calf", "foot", "pelvis") & (left | st("pelvis"))), k(~fing)
    def cut(s, P, E, o, u):
        h = (P - o) @ u; a, b = h[E[:, 0]], h[E[:, 1]]; m = (a < 0) != (b < 0); E, a, b = E[m], a[m], b[m]; t = (a / (a - b))[:, None]; return P[E[:, 0]] * (1 - t) + P[E[:, 1]] * t
    def round(s, Q, o, u, near=9.):
        e = np.cross(u, [0, 1., 0]); e /= np.linalg.norm(e); f = np.cross(u, e); q = np.c_[(Q - o) @ e, (Q - o) @ f]; q = q[np.hypot(*q.T) < near]; return float(anatomy.hull(q)) if len(q) > 5 else 0.
    def read(s, P, H, J):
        z = np.array([0, 0, 1.]); top, low = P[:, 2].max(), P[:, 2].min(); hip, sh = H["thigh_l"][2], H["upperarm_l"][2]; at = lambda E, h: s.cut(P, E, np.array([0, 0, h]), z); W = [(h, q) for h in np.linspace(hip - .06, sh - .03, 18) if len(q := at(s.tor, h)) > 5]; wide = np.array([np.ptp(q[:, 0]) for _, q in W]); hs = np.array([h for h, _ in W]); deep = np.array([np.ptp(q[:, 1]) for _, q in W]); belt = at(s.tor, low + .597 * (top - low)); r = {}
        r["waist"], r["waistd"] = np.ptp(belt[:, 0]), np.ptp(belt[:, 1]); r["hips"] = wide[hs < hip + .07].max(); r["chestd"] = deep[(hs > sh - .22) & (hs < sh - .06)].max(); wd = lambda h: (q := s.cut(P, s.all, np.array([0, 0, h]), z)[:, 0], np.ptp(q[np.abs(q) < H["upperarm_l"][0] + .06]))[1]; r["across"] = max(wd(h) for h in np.linspace(sh - .015, sh + .02, 4))
        n0, n1 = H["neck_01"], H["head"]; u = (n1 - n0) / np.linalg.norm(n1 - n0); r["neck"] = min(v for t in np.linspace(.35, .95, 6) if (v := s.round(s.cut(P, s.neck, n0 + (n1 - n0) * t, u), n0 + (n1 - n0) * t, u, .11)) > .1)
        def limb(E, a, b, ts, near): u = (H[b] - H[a]) / np.linalg.norm(H[b] - H[a]); return [s.round(s.cut(P, E, H[a] + (H[b] - H[a]) * t, u), H[a] + (H[b] - H[a]) * t, u, near) for t in ts]
        r["bicep"] = max(limb(s.arm, "upperarm_l", "lowerarm_l", (.5, .6, .7), .09)); r["forearm"] = max(limb(s.arm, "lowerarm_l", "hand_l", (.12, .2, .28), .09)); r["wrist"] = min(limb(s.arm, "lowerarm_l", "hand_l", (.9, .95, .98), .06)); r["thigh"] = s.round(q := s.cut(P, s.leg, H["thigh_l"] - [0, 0, .09], z), q[q[:, 0] > 0].mean(0) if (q[:, 0] > 0).any() else q.mean(0), z, .16); r["calf"] = max(limb(s.leg, "calf_l", "foot_l", (.2, .28, .36), .10)); return r


class On:
    """MHR standing on one of our skeletons"""
    def __init__(s, n):
        D = np.load(f"{W}body-{n}.npz"); s.D = D; s.H = {str(a): h.astype("f8") for a, h in zip(D["names"], D["head"])}; s.J = {k: np.array(v, "f8") for k, v in json.loads(str(D["J"])).items()} if D["J"].dtype.kind in "US" else D["J"].item(); s.B = D["bP"].astype("f8"); s.T = D["bT"]; s.own = np.array([str(x) for x in D["names"]])[D["bi"][np.arange(len(s.B)), D["bw"].argmax(1)]]
        s.s = np.ptp(s.B[:, 2]) / np.ptp(A[:, 2]); H = s.H; s.R = {}
        for b in NAMES:
            g0, h0 = G[THEIR[b]], H[b]
            if b in NEXT: g1, h1 = G[THEIR[NEXT[b]]], H[NEXT[b]]; s.R[b] = (turn(g1 - g0, h1 - h0), (h1 - h0) / np.linalg.norm(h1 - h0), np.linalg.norm(h1 - h0) / np.linalg.norm(g1 - g0))
            elif b[-4:-2] == "03": s.R[b] = s.R[b[:-3] + "2" + b[-2:]]
            else: s.R[b] = (np.eye(3), np.array([0, 0, 1.]), s.s)
        # the trunk: hips and shoulders keep their own heights, everything between slides evenly
        mid = lambda d, a: (d[a + "l"] + d[a + "r"]) / 2; T_ = {k: G[v] for k, v in THEIR.items()}; s.z0 = [mid(T_, "thigh_")[2], mid(T_, "upperarm_")[2]]; s.z1 = [mid(H, "thigh_")[2], mid(H, "upperarm_")[2]]; s.y0 = [mid(T_, "thigh_")[1], mid(T_, "upperarm_")[1]]; s.y1 = [mid(H, "thigh_")[1], mid(H, "upperarm_")[1]]
    def lay(s, c, g):
        P = A + np.tensordot(c, S[:len(c)], 1); out = np.zeros_like(P)
        for i, b in enumerate(NAMES):
            m = w[:, i] > 0; p = P[m]; R, u, L = s.R[b]; r = s.s * (1 + next((g[k] for k, v in GROUPS.items() if b.startswith(v) or (k == "hand" and b[-4:-2] in ("01", "02", "03") and b[:5] != "spine")), 0.))
            if b in ("pelvis", "spine_01", "spine_02", "spine_03") or b.startswith("clavicle"):
                f = (p[:, 2] - s.z0[0]) / (s.z0[1] - s.z0[0]); q = np.c_[p[:, 0] * s.s, (p[:, 1] - (s.y0[0] + (s.y0[1] - s.y0[0]) * np.clip(f, 0, 1.2))) * s.s + s.y1[0] + (s.y1[1] - s.y1[0]) * np.clip(f, 0, 1.2), s.z1[0] + f * (s.z1[1] - s.z1[0])]; low = f < 0; q[low, 2] = s.z1[0] + (p[low, 2] - s.z0[0]) * s.s
            else: v = (p - G[THEIR[b]]) @ R.T; a = v @ u; q = s.H[b] + (v - a[:, None] * u) * r + (a * L)[:, None] * u
            out[m] += q * w[m, i:i + 1]
        # an arm is slim or strong as one: what the upper arm is made thinner or fuller by, the cap of the shoulder is too, running out into the collarbone. Else it steps from thick to thin below the shoulder, and reads as a second joint
        if g.get("up"):
            for e, z in ((1, "l"), (-1, "r")):
                o, u = s.H["upperarm_" + z], s.H["lowerarm_" + z] - s.H["upperarm_" + z]; L_ = np.linalg.norm(u); u = u / L_; v = out - o; t = v @ u; rad = v - t[:, None] * u; sm = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1)); cap = sm(-.050, .012, v[:, 0] * e) * sm(.16, .11, np.linalg.norm(rad, axis=1)) * (t < L_); had = w[:, NAMES.index("upperarm_" + z)] + w[:, NAMES.index("lowerarm_" + z)] + w[:, NAMES.index("hand_" + z)]
                out = out + rad * ((1 + g["up"] * np.maximum(cap, had)) / (1 + g["up"] * had) - 1)[:, None] * (cap > 0)[:, None]
        return out
    def size(s, P): return TAPE.read(P, s.H, s.J)
TAPE = Tape(F, OWN)
def solve(n, rounds=4):
    o = On(n); g, wo, cm, age, build = LIKE[n] if n in LIKE else human.row(n); to, many = human.want(g, wo, cm, age, build); keys = [k for k in human.MAP if k not in ("uparm", "fore", "hand", "crotch")]; T = np.array([to[k][0] for k in keys]); wt = np.array([to[k][2] / to[k][1] for k in keys]); nc = 12; gk = list(GROUPS); x = np.zeros(nc + len(gk)); lim = np.r_[np.full(nc, 1.6), np.full(len(gk), .28)]
    f = lambda x: np.array([o.size(o.lay(x[:nc], dict(zip(gk, x[nc:]))))[k] * 100 for k in keys]); m0 = m = f(x); best = (np.inf, x, m)
    for _ in range(rounds):
        h = np.r_[np.full(nc, .3), np.full(len(gk), .04)]; Jc = np.stack([(f(x + np.eye(len(x))[i] * h[i]) - m) / h[i] for i in range(len(x))], 1); Q = np.concatenate([Jc * wt[:, None], np.diag(np.r_[np.full(nc, .9), np.full(len(gk), 4.)])]); b = np.r_[(T - m + Jc @ x) * wt, np.zeros(len(x))]; x = np.clip(np.linalg.lstsq(Q, b, rcond=None)[0], -lim, lim); m = f(x); e = (((m - T) * wt) ** 2).sum()
        if e < best[0]: best = (e, x, m)
        else: break
    _, x, m = best; P = o.lay(x[:nc], dict(zip(gk, x[nc:]))); ours = Tape(o.T, o.own).read(o.B, o.H, o.J); print(n, f"{many} people; body shapes", x[:nc].round(2), "limbs", dict(zip(gk, x[nc:].round(2))))
    for i, k in enumerate(keys): print("  %-8s old body %5.1f  plain MHR %5.1f  now %5.1f  want %5.1f +-%.1f" % (k, ours[k] * 100, m0[i], m[i], T[i], to[k][1]))
    np.savez_compressed(f"{W}real-{n}.npz", P=P.astype("f4"), T=F, own=OWN, names=NAMES, w=w.astype("f4"), x=x); return o, P
def _nor(P, T): n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P); [np.add.at(N, T[:, i], n) for i in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def _part(own): return np.array([next((i + 1. + 5 * str(o).endswith("_r") for i, f in enumerate(("thumb", "index", "middle", "ring", "pinky")) if str(o).startswith(f)), 0.) for o in own])
def wrap(n, o=None):
    """our own skin, point for point, laid on the real body: so clothes, weights, faces and movement all keep working. Head and neck untouched, the shoulders run into them. Out: work/people/real-<name>-move.npy, one step per body point"""
    from scipy.spatial import cKDTree; import scipy.sparse as sp
    o = o or On(n); R = np.load(f"{W}real-{n}.npz"); P, T = R["P"].astype("f8"), R["T"]; out = lambda q, t: t if (np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]) * (q[t].mean(1) - q.mean(0))).sum() > 0 else t[:, ::-1]; T = out(P, T); B, TB = o.B.copy(), out(o.B, o.T); N = _nor(P, T); own = _part(OWN); keep = ~np.array([str(x) == "head" for x in OWN]); tt = T[keep[T].all(1)]
    bary = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [1 / 3] * 3]); X = np.concatenate([(P[tt] * b[None, :, None]).sum(1) for b in bary]); XN = np.concatenate([(N[tt] * b[None, :, None]).sum(1) for b in bary]); XO = np.concatenate([own[tt].max(1)] * 7); tree = cKDTree(np.c_[X, XN * .035, XO * .5]); mine = _part(o.own)
    e = np.unique(np.sort(np.concatenate([TB[:, [0, 1]], TB[:, [1, 2]], TB[:, [2, 0]]]), 1), axis=0); m = len(B); L = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (m, m)).tocsr(); L = sp.diags(1 / np.maximum(np.asarray(L.sum(1)).ravel(), 1)) @ L
    zn, zh = o.H["neck_01"][2], o.H["head"][2]; body_ = np.clip((zn + .004 - B[:, 2]) / .060, 0, 1) * ~np.array([str(x) == "head" for x in o.own]); body_ = body_ * body_ * (3 - 2 * body_); nm = [str(x) for x in o.D["names"]]; limb = np.array([not x.startswith(("spine", "pelvis", "Root", "neck", "head", "foot", "ball", "hand", "thumb", "index", "middle", "ring", "pinky")) for x in nm], "f8"); lw = (limb[o.D["bi"]] * o.D["bw"]).sum(1) / np.maximum(o.D["bw"].sum(1), 1e-9)
    for _ in range(14): lw = L @ lw * .6 + lw * .4
    lw = np.clip(lw * 1.5 - .15, 0, 1); body_ = body_ * lw * lw * (3 - 2 * lw); C = B.copy()
    for k, soft in enumerate((60, 40, 25, 15, 8, 5, 3, 2)):
        NB = _nor(C, TB); d, i = tree.query(np.c_[C, NB * .035, mine * .5], k=6); wt = 1 / (d + 1e-4) ** 2; to = (X[i] * wt[..., None]).sum(1) / wt.sum(1, keepdims=True); g = to - C; ok = ((XN[i[:, 0]] * NB).sum(1) > .3) & (np.linalg.norm(g, axis=1) < .07); g[~ok] = 0; q = ok.astype("f8")[:, None]
        for _ in range(soft): g, q = L @ g * .7 + g * .3, L @ q * .7 + q * .3
        C = C + g / np.maximum(q, .15) * body_[:, None]
        for _ in range(2): a_ = L @ C - C; NB = _nor(C, TB); C = C + .35 * (a_ - (a_ * NB).sum(1, keepdims=True) * NB) * body_[:, None]
    d, _i = tree.query(np.c_[C, _nor(C, TB) * 0, mine * .5]); near = cKDTree(X).query(C[body_ > .99])[0] * 1e3; fl = np.cross(C[TB[:, 1]] - C[TB[:, 0]], C[TB[:, 2]] - C[TB[:, 0]]); fl0 = np.cross(o.B[TB[:, 1]] - o.B[TB[:, 0]], o.B[TB[:, 2]] - o.B[TB[:, 0]]); bad = np.unique(TB[(fl * fl0).sum(1) < 0]); bn = np.array([str(x) for x in o.own])[bad]; print("   turned at", sorted(((int((bn == b).sum()), str(b)) for b in np.unique(bn)), reverse=True)[:9]); print(n, "wrapped: off the real surface by", np.percentile(near, [50, 95, 99.5]).round(1), "mm, turned over", int(((fl * fl0).sum(1) < 0).sum()), "of", len(TB), "moved up to", round(float(np.linalg.norm(C - o.B, axis=1).max() * 1e3)), "mm")
    np.save(f"{W}real-{n}-move.npy", (C - o.B).astype("f4")); return C, TB


def clay(P, T, c, size, yaw, px=420, col=(205, 160, 132)):
    import cv2
    a, b = np.cos(yaw), np.sin(yaw); R = np.array([[a, b, 0], [-b, a, 0], [0, 0, 1]]); Q = (P - c) @ R.T; n0 = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]); VN = np.zeros_like(Q); [np.add.at(VN, T[:, i], n0) for i in range(3)]; VN /= np.maximum(np.linalg.norm(VN, axis=1, keepdims=True), 1e-12); k = (np.abs(Q[T][:, :, [0, 2]]) < size * .62).all((1, 2)) & (n0[:, 1] < 0); t = T[k]; q = Q[t]; N = VN[t].mean(1); o = np.argsort(-q[:, :, 1].mean(1)); sh = np.clip(N @ np.array([-.5, -.62, .6]), 0, 1) * .85 + .13; I = np.full((px * 2, px * 2, 3), 40, "u1"); xy = np.stack([(q[:, :, 0] / size + .5) * px * 2, (.5 - q[:, :, 2] / size) * px * 2], -1)
    for i in o: cv2.fillConvexPoly(I, np.round(xy[i] * 16).astype("i4"), tuple(float(v) for v in np.clip(np.array(col[::-1]) * sh[i], 0, 255)), cv2.LINE_AA, 4)
    return cv2.resize(I, (px, px), interpolation=cv2.INTER_AREA)
if __name__ == "__main__":
    import cv2
    for n in [a for a in sys.argv[1:] if a[0] != "-"]:
        o, P = solve(n); H = np.ptp(o.B[:, 2]); sh = o.H["upperarm_l"]; ha = o.H["middle_01_l"]; rows = []; C, TB = wrap(n, o)
        for name, q, t in (("before", o.B, o.T), ("real", P, F), ("ours on it", C, TB)):
            v = np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]); t = t if (v * (q[t].mean(1) - q.mean(0))).sum() > 0 else t[:, ::-1]; rows.append(np.hstack([cv2.putText(clay(q, t, np.array(c), z, y), f"{n} {name}", (8, 22), 0, .6, (255, 255, 255), 1, cv2.LINE_AA) for c, z, y in ((sh * [.9, 1, 1] + [0, 0, -.04], .50, .5), (sh * [.9, 1, 1] + [0, 0, -.04], .50, 2.7), (o.H["lowerarm_l"], .50, .5), (ha, .26, .6))]))
        cv2.imwrite(f"{W}real-{n}.jpg", np.vstack(rows), [1, 90])
