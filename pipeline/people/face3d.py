"""Solve a face in real depth: the front and the turned portrait together, each through its own camera, moving only the body maker's
own shapes, each within its limits. Nothing is pushed freely. Portraits are only measured. Every portrait is one of our own invented people.
face3d.py name mode [ridge]   reads out/clay-<name>-<mode>.* (blender.sh clay.py), writes the shapes to solved/; render mode n to see them."""
import glob, gzip, json, os, sys
import cv2, numpy as np
from scipy.optimize import least_squares, lsq_linear
import face3d_field, fit, score, trace
W, T = fit.W, fit.T; C = score.C; con = score.con; IPD = .5
SKIP = ("age", "head-trans", "head-angle", "eye-bag", "eyefold", "eye-push", "eye-height", "dimples", "laugh", "compression", "cleft", "pushed", "ear-flap", "ear-lobe", "ear-rot", "ear-shape", "ear-trans-up", "ear-trans-down", "ear-scale-vert", "ear-scale-depth", "double")


def shapes():
    out = {}
    for d in ("head", "nose", "eyes", "mouth", "chin", "cheek", "forehead", "ears"):
        for f in sorted(glob.glob(f"{T}/{d}/*.target.gz")):
            n = os.path.basename(f)[:-10]
            if n.startswith("r-") or any(q in n for q in SKIP): continue
            names = [f"{d}/{n}"] + ([f"{d}/r-{n[2:]}"] if n.startswith("l-") else []); D = []
            for m in names: D += [(int(a[0]), float(a[1]), -float(a[3]), float(a[2])) for a in (l.split() for l in gzip.open(f"{T}/{m}.target.gz", "rt") if l[0] not in "#\n")]
            out["|".join(names)] = np.array(D)
    return out


HOLD = lambda keys: np.array([3. if any(q in k for q in ("depth", "backward", "forward", "prognath", "prominent", "nubian", "septum", "temple", "push")) else 2. if "ears/" in k else 3. if any(q in k for q in ("head-scale", "forehead")) else 1. for k in keys])  # depth is seen least well, so it needs the best reason to move


def cam(co, t, dist, frame, turn, px):
    """where every point falls in one of clay.py's pictures, and how far it is from the camera"""
    r = np.radians(turn); d = np.array([np.sin(r), -np.cos(r), 0]); side = np.array([np.cos(r), np.sin(r), 0]); q = co - t; dep = dist - q @ d; k = px * dist / frame; return np.c_[px / 2 + k * (q @ side) / dep, px / 2 - k * q[:, 2] / dep], dep


def rot(v):
    a = np.linalg.norm(v); K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]) / max(a, 1e-12); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def project(X, q, dist=1.5):
    """q: turn (3), slide (2), size: the portrait's own camera, a portrait distance away"""
    Y = (X - X0) @ rot(q[:3]).T; dep = dist + Y[:, 1]; f = np.exp(q[5]); return np.c_[q[3] + f * Y[:, 0] / dep, q[4] - f * Y[:, 2] / dep]


oval = con(C.FACE_LANDMARKS_FACE_OVAL); _pose = []


def yaw(path):
    """how far a head is turned, from the finder's own standard head: read the same way on a portrait and on our grey picture, whose turn is known"""
    if not _pose: _pose.append(fit.vision.FaceLandmarker.create_from_options(fit.vision.FaceLandmarkerOptions(base_options=fit.BaseOptions(model_asset_buffer=open(os.path.join(W, "../models/face_landmarker.task"), "rb").read()), num_faces=1, min_face_detection_confidence=.2, output_facial_transformation_matrixes=True)))
    m = _pose[0].detect(fit.mp.Image(image_format=fit.mp.ImageFormat.SRGB, data=cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2RGB))).facial_transformation_matrixes[0]; a = float(np.degrees(np.arctan2(m[0, 2], m[2, 2]))); return a


CENTRE = [132, 133, 134, 135, 131, 5063, 164, 201, 291, 5134, 294, 5054]  # down the ridge of the nose, from between the eyes to the tip
EYE = {33: (18, 3.), 133: (1102, 3.), 362: (7794, 3.), 263: (6802, 3.)}; RINGS = json.load(open(os.path.join(fit.HERE, "lips.json")))


def spots(S, B):
    """which real spot of the head each point of the portrait is: known places of the shared body, never the finder's guess on our own picture (on
    smooth grey skin it put the edge of the nose 17% inside the true one, so every nose came out broad). {landmark: (points, shares, weight front, weight turned)}"""
    twin = lambda v: int(np.argmin(((S - S[v] * [-1, 1, 1]) ** 2).sum(1))); m = {a: ([v], [1.], w, w) for a, (v, w) in EYE.items()}
    for l, r, v, w in ((278, 48, (11673, 11669), 4.), (294, 64, (7099,), 3.)): m[l] = (list(v), [1 / len(v)] * len(v), w, w); m[r] = ([twin(q) for q in v], [1 / len(v)] * len(v), w, w * .3)
    m[4] = ([294, 5054], [.5, .5], 2., 3.); m[2] = ([343], [1.], 3., 2.); m[152] = ([5296], [1.], 2.5, 1.5); z = S[CENTRE, 2]
    for l in (168, 6, 197, 195, 5): f = np.clip((B[l, 1] - B[168, 1]) / (B[4, 1] - B[168, 1]), 0, 1); h = z[0] + f * (z[-2] - z[0]); q = int(np.clip(np.searchsorted(-z, -h) - 1, 0, len(z) - 2)); a = float(np.clip((z[q] - h) / (z[q] - z[q + 1]), 0, 1)); m[l] = ([CENTRE[q], CENTRE[q + 1]], [1 - a, a], .8, 2.)
    ring = np.array(RINGS[1]); p = S[ring]; mid = p[:, 2] > (p[:, 2].max() + p[:, 2].min()) / 2; c0, c1 = ring[p[:, 0].argmin()], ring[p[:, 0].argmax()]; m[61] = ([int(c0)], [1.], 2.5, 2.); m[291] = ([int(c1)], [1.], 2.5, 2.); zc = (S[c0, 2] + S[c1, 2]) / 2
    for ls, side in (((185, 40, 39, 37, 0, 267, 269, 270, 409), 1), ((146, 91, 181, 84, 17, 314, 405, 321, 375), -1)):
        v = ring[(S[ring, 2] - zc) * side > -1e-6]; v = v[np.argsort(S[v, 0])]; x = S[v, 0]
        for l in ls: f = (B[l, 0] - B[61, 0]) / (B[291, 0] - B[61, 0]); h = x[0] + f * (x[-1] - x[0]); q = int(np.clip(np.searchsorted(x, h) - 1, 0, len(v) - 2)); a = float(np.clip((h - x[q]) / max(x[q + 1] - x[q], 1e-6), 0, 1)); m[l] = ([int(v[q]), int(v[q + 1])], [1 - a, a], 1.5, 1.)
    return m


def dense(S, face_, lines_):
    """the traced edges of the mouth, each tiny step of them tied to the same place along the same edge of the head: hundreds of points instead of a handful"""
    out = {}; o = np.array(RINGS[1]); i = np.array(RINGS[-1])
    for k, ring, side in (("lip_top", o, 1), ("lip_low", o, -1), ("lip_seam", i, 1)):
        p = S[ring]; a, b = p[:, 0].argmin(), p[:, 0].argmax(); m = len(ring); go = [ring[(a + q) % m] for q in range((b - a) % m + 1)]; back = [ring[(a - q) % m] for q in range((a - b) % m + 1)]; go, back = (go, back) if S[go, 2].mean() > S[back, 2].mean() else (back, go); v = np.array(go if side > 0 else back); L = lines_[k]
        x = S[v, 0]; f = (L[:, 0] - L[0, 0]) / (L[-1, 0] - L[0, 0]); h = np.clip(x[0] + f * (x[-1] - x[0]), x[0], x[-1]); q = np.clip(np.searchsorted(x, h) - 1, 0, len(v) - 2); a_ = np.clip((h - x[q]) / np.maximum(x[q + 1] - x[q], 1e-6), 0, 1); t = np.gradient(L, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; out[k] = dict(v=np.c_[v[q], v[q + 1]], a=np.c_[1 - a_, a_], B=L, nr=np.c_[t[:, 1], -t[:, 0]])
    return out


JAW = [i for i in oval if i not in (10, 338, 297, 332, 284, 251, 389, 356, 127, 162, 21, 54, 103, 67, 109, 152)]


def along(Y, ED, EA, q, B, nr, u):
    """for every step of a traced edge: the piece of skin that stands furthest out there, and how far it still is from the line (millimetres)"""
    A, C = Y[ED[:, 0]], Y[ED[:, 1]]; X = A + (C - A) * EA[:, None]; p = project(X, q); t = np.c_[-nr[:, 1], nr[:, 0]]; w = 1.6 * u; at, e = [], []
    for b, n_, t_ in zip(B, nr, t): r = p - b; o = r @ n_; o = np.where((np.abs(r @ t_) < w) & (np.abs(o) < 14 * u), o, -1e9); i = int(o.argmax()); at.append(i); e.append(-o[i] / u if o[i] > -1e8 else np.nan)
    return X[at], np.array(e)


def settle(n, pull, co, S, sc, ear, P, ED, EA, PF):
    """the last fraction: the smoothest small change of the whole face that puts every measured edge on its line, repeated until they meet. Each measurement speaks only for its own direction. The two halves of a face are allowed to differ, as they do"""
    d2 = lambda A, B: ((A[:, None] - B[None]) ** 2).sum(2); fine = lambda d: 4.5 * np.exp(-d / (2 * .0065 ** 2)); wide = lambda d: 4.5 * np.exp(-d / (2 * .020 ** 2)); mir = np.array([-1, 1, 1]); D_ = np.array([-.94, 1., .94])  # the two sides of a face move together: depth exactly, sideways and up nearly, because nobody is quite even
    W_ = np.array([1., .06, 1.])  # an outline may bend within a few millimetres; depth only ever changes broadly, or it digs a hole beside a lip. And a whole edge of the face (q = 0) moves as one swell, never as a ridge along the line it was seen on
    gram = lambda X, G, q: fine(d2(X, X)) * ((G * W_) @ G.T) * np.outer(q, q) + fine(d2(X, X * mir)) * ((G * W_ * D_) @ G.T) * np.outer(q, q) + wide(d2(X, X)) * (G @ G.T) + wide(d2(X, X * mir)) * ((G * D_) @ G.T)
    def move(Q, X, a, G, q):
        i, j = d2(Q, X), d2(Q, X * mir); a = a[:, None]; q = q[:, None]; return fine(i) @ (a * q * G * W_) + fine(j) @ (a * q * G * W_ * D_) + wide(i) @ (a * G) + wide(j) @ (a * G * D_)
    qf, qt = P["front"]["q"], P["turn"]["q"]; uf, ut = (np.exp(q[5]) / 1.5 / 1000 for q in (qf, qt)); nor = lambda c, inside: (lambda k: k * np.sign(((c - inside) * k).sum(1))[:, None])((lambda t: np.c_[t[:, 1], -t[:, 0]] / np.linalg.norm(t, axis=1)[:, None])(np.gradient(c, axis=0)))
    jaw = trace.lines(PF + "neutral.png", ("jaw",))[0]["jaw"]; jaw = jaw[4:-4:3]; far = trace.far(PF + "turn.png")[0][2:-2:5]; mf, mt = P["front"]["B"][[13, 14]].mean(0), P["turn"]["B"][[13, 14]].mean(0); E = [(jaw, nor(jaw, mf), qf, uf, .35), (far, nor(far, mt + [40 * np.sign(mt[0] - far[:, 0].mean()), 0]), qt, ut, .6)]
    X0_, G0, e0, n0 = (np.array([a[i] for a in pull]) for i in range(4)); d = np.zeros_like(co); ss_ = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); fade = ss_(.050, .005, S[:, 1]) * ss_(1.245, 1.275, S[:, 2]) * ss_(1.480, 1.440, S[:, 2]); on = np.flatnonzero(fade > .001); acc = np.zeros_like(X0_); said = []
    for it in range(7):
        X, G, e, no, w = [X0_], [G0], [e0 - (G0 * acc).sum(1)], [n0], [np.ones(len(X0_))]; Y = co + d; miss = []
        for B, nr, q, u, s in E:
            x, er = along(Y, ED, EA, q, B, nr, u); ok = np.isfinite(er) & (np.abs(er) < 9); y0 = project(x, q); g = np.stack([(project(x + 1e-3 * a, q) - y0) / u for a in np.eye(3)], 1); g = (g * nr[:, None]).sum(2); miss.append(np.abs(er[ok]).mean()); k = ok
            X.append(x[k]); G.append(g[k]); e.append(er[k]); no.append(np.full(k.sum(), s)); w.append(np.zeros(k.sum()))
        X, G, e, no, w = map(np.concatenate, (X, G, e, no, w)); no = no * np.sqrt(1 + (e / 2.) ** 2); a = np.linalg.solve(gram(X, G, w) + np.diag(no ** 2), np.clip(e, -5, 5)); step = .8 if it < 6 else .5; d[on] += step * fade[on, None] * move(co[on], X, a, G, w) * 1e-3; acc += step * move(X0_, X, a, G, w); said.append("%.2f/%.2f" % tuple(miss))
    print("  jaw/far cheek, mm from the line, pass by pass:", " ".join(said), "| inner lines", "%.2f" % np.abs(e0 - (G0 * acc).sum(1)).mean()); Y = co + d
    std = np.load(f"{W}/std.npz"); ew = np.nan_to_num(std["wt"][:, [str(g) for g in std["groups"]].index("ears")]).astype(float); T3 = std["T"]; T3 = T3[(T3 < len(co)).all(1)]
    for _ in range(3): s_ = np.zeros(len(co)); c_ = s_.copy(); [(np.add.at(s_, T3[:, i], ew[T3[:, j]]), np.add.at(c_, T3[:, i], 1)) for i in range(3) for j in range(3) if i != j]; ew = np.maximum(ew, .75 * s_ / np.maximum(c_, 1))
    ew = np.clip(ew, 0, 1); jaw_ = trace.lines(PF + "neutral.png", ("jaw",))[0]["jaw"]; box = trace.earline(PF + "neutral.png", jaw_); H_ = np.linspace(0, 1, 60); fit_ = []
    TE = T3[(ew[T3] > .5).all(1)]; EE = np.unique(np.sort(np.r_[TE[:, :2], TE[:, 1:], TE[:, ::2]], 1), axis=0); mm = lambda y: (1.5 + y - X0[1]) / 1.5 / uf / 1000
    for sg, b in zip((-1, 1), box):  # ours, seen the same way
        E2 = EE[(S[EE[:, 0], 0] * sg > 0)]; p = np.concatenate([project(Y[E2[:, 0]] * (1 - k) + Y[E2[:, 1]] * k, qf) for k in np.linspace(0, 1, 9)]); J = jaw_[(jaw_[:, 0] - P["front"]["B"][6, 0]) * sg > 0]; J = J[np.argsort(J[:, 1])]; r = np.arange(int(p[:, 1].min()), int(p[:, 1].max()) + 1.); o = np.full(len(r), -1e9); np.maximum.at(o, np.clip(np.round(p[:, 1] - r[0]).astype(int), 0, len(r) - 1), p[:, 0] * sg); f = np.interp(r, J[:, 1], J[:, 0]) if b is None else np.where(r < b[0][0], b[2][0], np.where(r > b[0][-1], np.interp(r, J[:, 1], J[:, 0]), np.interp(r, b[0], b[2]))); on_ = np.flatnonzero(o - f * sg > .018 * np.linalg.norm(P["front"]["B"][33] - P["front"]["B"][263])); fit_.append((r[on_[0]:on_[-1] + 1], (o * sg)[on_[0]:on_[-1] + 1], f[on_[0]:on_[-1] + 1]))
    tall = [0 if b is None else b[0][-1] - b[0][0] for b in box]; seen = [i for i in (0, 1) if tall[i] > max(.85 * max(tall), 40 * uf)]; seen.sort(key=lambda i: -tall[i])  # an ear half lost in shadow or hair is no ruler: the other one speaks for both, and no ear is smaller than ears are
    for i, sg in enumerate((-1, 1)):
        if not seen: print("  ears are under the hair: left as they are"); break
        j = i if i in seen else seen[0]; b_ok = i in seen; rm, xm, fm = fit_[i]; rb, xb, fb = box[j]; a0, b0, a1, b1 = rm[0], rm[-1], rb[0], rb[-1]
        if j != i: a1, b1 = a0 + a1 - fit_[j][0][0], b0 + b1 - fit_[j][0][-1]; xb = fb.mean() + (xb - fb.mean()); xb = xm.mean() + sg * abs(1) * ((xb - fit_[j][1].mean()) * (1 if j == 1 else -1)) if False else np.interp(np.linspace(0, 1, len(rb)), np.linspace(0, 1, len(rm)), fm) + sg * np.abs(xb - fb)  # hidden: the twin of the one that shows
        side = np.flatnonzero((ew > .01) & (S[:, 0] * sg > 0)); py = project(Y[side], qf); h = (py[:, 1] - a0) / (b0 - a0); ny = a1 + h * (b1 - a1); gap = np.interp(H_, np.linspace(0, 1, len(xb)), xb) - np.interp(H_, np.linspace(0, 1, len(xm)), xm); g0 = np.median(gap[14:46]); gap = g0 + np.clip(gap - g0, -1.0 * uf, 1.0 * uf) * np.sin(np.pi * H_) ** 1.5; gap = np.convolve(np.pad(gap, 4, mode="edge"), np.ones(9) / 9, "valid");  # an ear stays an ear: as big as theirs and as far out, its outline eased a little, never bent to the hair in front of it
        root = np.abs(np.interp(py[:, 1], rm, fm) - P["front"]["B"][6, 0]); tip = np.abs(np.interp(py[:, 1], rm, xm) - P["front"]["B"][6, 0]); t = np.clip((np.abs(py[:, 0] - P["front"]["B"][6, 0]) - root) / np.maximum(tip - root, 4), 0, 1.1)
        d[side, 2] += -(ny - py[:, 1]) * mm(Y[side, 1]) * ew[side]; d[side, 0] += np.interp(h, H_, gap) * mm(Y[side, 1]) * t * ew[side]; print("  ear", "RL"[i], "ours %.0f mm tall, theirs %.0f; top off by %.1f, foot by %.1f, outline by %.1f mm" % ((b0 - a0) / uf, (b1 - a1) / uf, (a0 - a1) / uf, (b0 - b1) / uf, np.abs(gap).mean() / uf))
    L = np.linalg.norm(d, axis=1) * 1000; print("  moved: face at most %.1f mm, average %.2f" % (L[on].max(), L[on].mean())); d /= sc
    face3d_field.add(n, d)


_tw = []


def STWIN(S):
    if not _tw: from scipy.spatial import cKDTree; _tw.append(cKDTree(S).query(S * [-1, 1, 1])[1])
    return _tw[0]


def solve(n, mode, ridge=.012, finish=False):
    global X0
    d = np.load(f"{W}/out/clay-{n}-{mode}.npz"); co, body, sc = d["co"].astype("f8"), d["body"], float(d["scale"]); X0 = d["t"]; S = np.nan_to_num(np.load(f"{W}/std.npz")["co"]).astype("f8"); PF = os.path.join(fit.HERE, "..", "..", "generated", "portraits", n) + "/"; P = {}; true_ = float(d["turn"]) * abs(yaw(PF + "turn.png") / yaw(f"{W}/out/clay-{n}-{mode}-turn.png"))
    if finish: true_ = face3d_field.yaw(n) or true_  # one camera for the turned picture from here on: measured again each time it wanders by a degree, and a degree is two millimetres at the lips
    face = body[(S[body, 1] < -.022) & (S[body, 2] > 1.292) & (S[body, 2] < 1.43) & ((S[body, 2] > 1.302) | (S[body, 1] < -.085))]
    ear = np.unique([int(l.split()[0]) for f in glob.glob(f"{T}/ears/?-ear-*.target.gz") for l in gzip.open(f, "rt") if l[0] not in "#\n" and max(abs(float(x)) for x in l.split()[1:]) > .004]); face = np.setdiff1d(face, ear)  # an ear is not the edge of a face
    EW = trace.ears(PF + "neutral.png"); ear = np.intersect1d(ear, body); print("ears", EW)
    TT = np.load(f"{W}/std.npz")["T"]; TT = TT[np.isin(TT, face).all(1)]; ED = np.unique(np.sort(np.r_[TT[:, :2], TT[:, 1:], TT[:, ::2]], 1), axis=0); ED, EA = np.repeat(ED, 4, 0), np.tile([0, .25, .5, .75], len(ED))  # along every edge of the mesh, so an outline is found between its points too
    lib = shapes(); keys = list(lib); pos = np.full(len(co), -1); used = np.unique(np.r_[face, ear, np.array(RINGS[1] + RINGS[-1]), sum((v[0] for v in spots(S, fit.marks(PF + "neutral.png")[0][:, :2]).values()), [])]); pos[used] = range(len(used)); M = np.zeros((len(keys), len(used), 3))
    for q, k in enumerate(keys): a = lib[k]; v = pos[a[:, 0].astype(int)]; np.add.at(M[q], v[v >= 0], a[v >= 0, 1:] * .1 * sc)
    old = face3d_field.raw(n) if mode[0] == "n" else json.load(open(fit.STORE))[n]["raw"]; s0 = np.array([old.get(k, 0.) for k in keys]); s = s0.copy(); base = co[used]; BF = fit.marks(PF + "neutral.png")[0][:, :2]; m = spots(S, BF); TL = {'front': trace.lines(PF + 'neutral.png')[0], 'turn': trace.lines(PF + 'turn.png', ('lip_top', 'lip_low', 'lip_seam'))[0]}; DN = {v: dense(S, face, TL[v]) for v in TL}
    for v, pf in (("front", "neutral"), ("turn", "turn")):
        B = fit.marks(f"{PF}{pf}.png")[0][:, :2]; L = list(m); e = B[[33, 263]]; P[v] = dict(B=B, L=L, g=np.array([m[l][2 if v == "front" else 3] for l in L]), a0=0 if v == "front" else np.radians(-true_), q=np.r_[0, 0, 0 if v == "front" else np.radians(-true_), B.mean(0), np.log(np.linalg.norm(e[1] - e[0]) / (.09 if v == "front" else .078) * 1.5)])
    pick = lambda X, L: np.stack([(X[..., pos[m[l][0]], :] * np.array(m[l][1])[:, None]).sum(-2) for l in L], -2); first = None
    for it in range(3 if finish else 16):
        V = base + np.tensordot(s - s0, M, 1); rows, rhs, say = [], [], {}; pull = []
        for v, p in P.items():
            X = pick(V, p["L"]); g = p["g"][:, None]; B = p["B"][p["L"]]; f = lambda q: np.r_[((project(X, q) - B) * g).ravel() / 5, 400 * (q[2] - p["a0"]), 60 * (q[1])]; p["q"] = least_squares(f, p["q"], x_scale=[.1, .1, .1, 40, 40, .1], bounds=([-.6, -.6, -1.2, -9e3, -9e3, 0], [.6, .6, 1.2, 9e3, 9e3, 20])).x; u = np.exp(p["q"][5]) / 1.5 / 1000; MM = pick(M, p["L"])
            if v == "front":  # the edge of the face: the furthest skin out in that direction from the mouth, found again each time
                mix = lambda A: A[..., pos[ED[:, 0]], :] * (1 - EA)[:, None] + A[..., pos[ED[:, 1]], :] * EA[:, None]; Y = project(mix(V), p["q"]); c = p["B"][[13, 14]].mean(0); JP = TL["front"]["jaw"][8:-8:2]; r = Y - c; an, ra = np.arctan2(r[:, 1], r[:, 0]), np.linalg.norm(r, axis=1); jv = []
                for b_ in JP: t_ = np.arctan2(*(b_ - c)[::-1]); near = np.flatnonzero(np.abs(np.angle(np.exp(1j * (an - t_)))) < .05); jv.append(near[ra[near].argmax()] if len(near) else np.abs(np.angle(np.exp(1j * (an - t_)))).argmin())
                jv = np.array(jv); some = lambda A: A[..., pos[ED[jv, 0]], :] * (1 - EA[jv])[:, None] + A[..., pos[ED[jv, 1]], :] * EA[jv][:, None]; X = np.r_[X, some(V)]; MM = np.concatenate([MM, some(M)], 1); B = np.r_[B, JP]; g = np.r_[p["g"], np.full(len(JP), .55)]; L = p["L"] + [f"j{q}" for q in range(len(JP))]
            else: g, L = p["g"], p["L"]
            Y0 = project(X, p["q"]); J = np.stack([(project(X + 1e-3 * q, p["q"]) - Y0) / 1e-3 for q in MM]) / u; e = (B - Y0) / u
            if v == "front" and it != 0: ed = B[len(p["L"]):] - p["B"][[13, 14]].mean(0); ed /= np.linalg.norm(ed, axis=1)[:, None]; k_ = len(p["L"]); J[:, k_:] = (J[:, k_:] * ed).sum(-1, keepdims=True) * ed; e[k_:] = (e[k_:] * ed).sum(-1, keepdims=True) * ed  # along an edge there is nothing to match, only across it
            if finish: G3 = np.stack([(project(X + 1e-3 * a, p['q']) - Y0) / u for a in np.eye(3)], 1); kk = len(p['L']); pull += [(X[i], G3[i][:, c], e[i, c], .25 if v == 'front' else 1.2) for i in range(kk) for c in (0, 1) if p['g'][i] > 1.2 and not (p['L'][i] in (278, 48, 294, 64) and c == 1)] + ([(X[i], G3[i] @ ed[i - kk], float(e[i] @ ed[i - kk]), .9) for i in range(kk, len(X))] if v == 'front' and it else [])
            rob = g / np.sqrt(1 + (np.linalg.norm(e, axis=1) / 5) ** 2); rows.append((J * rob[None, :, None]).reshape(len(keys), -1).T); rhs.append(((e + np.tensordot(s, J, 1)) * rob[:, None]).ravel()); far = {}
            for k, dl in DN[v].items():
                at = pos[dl["v"]]; a_ = dl["a"][..., None]; X = (V[at] * a_).sum(1); Y0 = project(X, p["q"]); Jd = np.stack([(project(X + 1e-3 * (q[at] * a_).sum(1), p["q"]) - Y0) / 1e-3 for q in M]) / u; en = (((dl["B"] - Y0) / u) * dl["nr"]).sum(1); Jn = (Jd * dl["nr"]).sum(-1); gd = (.75 if v == "front" else .4) / np.sqrt(1 + (en / 3) ** 2); rows.append((Jn * gd).T); rhs.append((en + s @ Jn) * gd); far[k] = np.abs(en).mean()
                if finish: G3 = np.stack([(project(X + 1e-3 * a, p['q']) - Y0) / u for a in np.eye(3)], 1); pull += [(X[i], G3[i] @ dl['nr'][i], en[i], .5 if v == 'front' else 2.4) for i in range(2, len(X) - 2, 2)]
            say[v] = {k: np.linalg.norm(e[[L.index(l) for l in ls]], axis=1).mean() for k, ls in dict(eyes=(33, 133, 362, 263), wing=(278, 48, 294, 64), nose=(168, 6, 197, 195, 5, 4, 2), lips=(61, 291, 0, 17, 37, 267, 84, 314), chin=(152,), **(dict(edge=[f"j{q}" for q in range(len(JP))]) if v == "front" else {})).items()}
            if v == "front":
                for ew, sg in zip(EW, (-1, 1)):
                    if ew is None: continue
                    at = pos[ear[S[ear, 0] * sg > 0]]; Y0 = project(V[at], p["q"]); i = np.argmax(Y0[:, 0] * sg); X = V[at[i]][None]; en = (ew[0] - Y0[i, 0]) / u; Je = (project((X + 1e-3 * M[:, at[i]]), p["q"])[:, 0] - Y0[i, 0]) / 1e-3 / u; rows.append((Je * 3.)[None]); rhs.append(np.array([(en + s @ Je) * 3.])); far["ear" + "RL"[sg > 0]] = abs(en)
            say[v].update(far)
        first = first or say
        if finish: continue
        G, y = np.vstack(rows), np.concatenate(rhs); lam = np.sqrt(ridge * (G ** 2).sum(0).mean()) * HOLD(keys); s = .4 * s + .6 * lsq_linear(np.r_[G, np.diag(lam)], np.r_[y, np.zeros(len(keys))], (0, .9)).x
    print("turn %.0f degrees; miss in mm, before > after" % true_)
    for v in say: print(" ", v.ljust(5), "  ".join(f"{k} {first[v][k]:.2f}>{x:.2f}" for k, x in say[v].items()))
    wide = lambda A, a, b: np.linalg.norm(A[a] - A[b]); q0, q1 = (project(pick(Z, [278, 48, 33, 263, 133, 362, 61, 291]), P["front"]["q"]) for Z in (base, base + np.tensordot(s - s0, M, 1))); r = lambda A: (wide(A, 0, 1) / wide(A, 2, 3), wide(A, 4, 5) / wide(A, 2, 3), wide(A, 6, 7) / wide(A, 2, 3)); print("  nose / between eyes / mouth, as a share of eye to eye: portrait %.3f %.3f %.3f" % r(BF[[278, 48, 33, 263, 133, 362, 61, 291]]), " before %.3f %.3f %.3f" % r(q0), " after %.3f %.3f %.3f" % r(q1))
    if finish: return settle(n, pull, co, S, sc, ear, P, ED, EA, PF)
    raw = {k: round(float(x), 4) for k, x in zip(keys, s) if x > .01}; face3d_field.keep(n, raw, float(true_)); print("  shapes used", len(raw), "at the limit:", [k.split("/")[1][:28] for k, x in raw.items() if x > .85])


if __name__ == "__main__": solve(sys.argv[1], sys.argv[2], finish="finish" in sys.argv)
