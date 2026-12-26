"""Hundreds of measured points where the finder gives a few dozen: each edge of a portrait's face is walked in tiny steps and every step is
moved on to the real edge in the picture. Portraits are only measured. trace.py name [picture] -> dict of lines; run it to see them drawn."""
import os, sys
import cv2, numpy as np
from scipy.interpolate import CubicSpline, make_lsq_spline
from scipy.ndimage import gaussian_filter1d, map_coordinates
import fit
LINES = dict(  # landmarks in order, steps, which picture shows the edge best, how far to look (share of eye to eye), closed
    lip_top=((61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291), 160, "red", .022), lip_low=((61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291), 160, "pink", .040),
    lip_seam=((78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308), 140, "dark", .018),
    lid_r_top=((33, 246, 161, 160, 159, 158, 157, 173, 133), 90, "lid", .016), lid_r_low=((33, 7, 163, 144, 145, 153, 154, 155, 133), 90, "lid", .014),
    lid_l_top=((263, 466, 388, 387, 386, 385, 384, 398, 362), 90, "lid", .016), lid_l_low=((263, 249, 390, 373, 374, 380, 381, 382, 362), 90, "lid", .014),
    jaw=((234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454), 260, "any", .045))

KNOTS = dict(lip_top=9, lip_low=6, lip_seam=7, jaw=8)


def smooth(c, n, rounds=5):
    """one clean curve through the measured points: few bends, both ends held, and a step that strayed on to something else counts for little"""
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; u /= u[-1]; kn = np.r_[[0.] * 4, np.linspace(0, 1, n + 2)[1:-1], [1.] * 4]; w = np.ones(len(u))
    for _ in range(rounds): w[[0, -1]] = 60; f = make_lsq_spline(u, c, kn, 3, w=w); e = np.linalg.norm(f(u) - c, axis=1); s = max(np.median(e) * 2.5, .25); w = 1 / (1 + (e / s) ** 2)
    return f(np.linspace(0, 1, len(c)))


def lines(path, only=None):
    q, img = fit.marks(path); q = q[:, :2]; eye = np.linalg.norm(q[33] - q[263]); lab = cv2.cvtColor(img.astype("f4") / 255, cv2.COLOR_BGR2LAB); out = {}
    maps = dict(pink=lab[..., 1], red=lab[..., 1] - .15 * lab[..., 0], dark=lab[..., 0], lid=lab[..., 0], any=lab[..., 0])
    for k, (ids, n, m, reach) in LINES.items():
        if only and k not in only: continue
        p = q[list(ids)]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; u = np.linspace(0, s[-1], n); c = CubicSpline(s, p)(u); t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; nr = np.c_[t[:, 1], -t[:, 0]]
        w = np.linspace(-1, 1, 61); step = w * reach * eye; I = cv2.GaussianBlur(maps[m], (0, 0), max(.8, eye * .003)); xy = c[:, None] + step[None, :, None] * nr[:, None]; v = map_coordinates(I, [xy[..., 1], xy[..., 0]], order=1, mode="nearest"); v = gaussian_filter1d(v, 1.2, axis=0)
        if m == "dark": cost = v - v.min(1, keepdims=True); cost /= max(np.percentile(cost, 90), 1e-6)
        else:
            g = np.gradient(gaussian_filter1d(v, 1.5, axis=1), axis=1); g = np.abs(g) if m == "any" else g * np.sign(np.median(g[np.arange(n), np.abs(g).argmax(1)])); cost = -g / max(np.percentile(g, 97), 1e-6)
        cost = cost + (.55 * w ** 2 if m != "pink" else .25 * (w + .25) ** 2); D = cost[0].copy(); back = []; J = np.arange(61)  # the smoothest way through the strongest edge
        for i in range(1, n): move = D[:, None] + .010 * (J[:, None] - J[None]) ** 2; b = move.argmin(0); back.append(b); D = move[b, J] + cost[i]
        j = [int(D.argmin())]; [j.append(int(b[j[-1]])) for b in back[::-1]]; off = gaussian_filter1d(step[np.array(j[::-1])], 2.0); hold = np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / (n * .04), 0, 1) if k != "jaw" else 1; out[k] = smooth(c + (off * hold)[:, None] * nr, KNOTS.get(k, 5))
    return out, q, img


def ears(path):
    """the outer edge of each ear in a front portrait and the height it is widest at, or None where hair covers it"""
    q, img = fit.marks(path); q = q[:, :2]; eye = np.linalg.norm(q[33] - q[263]); lab = cv2.cvtColor(cv2.GaussianBlur(img, (0, 0), 1.2).astype("f4") / 255, cv2.COLOR_BGR2LAB); skin = (lab[..., 0] > 26) & (lab[..., 1] > 5) & (lab[..., 2] > 5); out = []
    for top, sg in ((234, -1), (454, 1)):
        best = None
        for y in range(int(q[168, 1]), int(q[2, 1] + .1 * eye)):
            x = int(q[top, 0]) - sg * 4; miss = 0; last = x
            while 0 < x < img.shape[1] - 1 and miss < .05 * eye: x += sg; miss = 0 if skin[y, x] else miss + 1; last = x if skin[y, x] else last
            if best is None or (last - best[0]) * sg > 0: best = (last, y)
        out.append(best if best and .03 * eye < (best[0] - q[top, 0]) * sg < .4 * eye else None)
    return out


def far(path):
    """the whole edge of the face on the side turned away, from beside the eye down to the chin, against the dark behind it"""
    q, img = fit.marks(path); q = q[:, :2]; W_ = img.shape[1]; right = q[1, 0] > (q[33, 0] + q[263, 0]) / 2  # which way they turned
    if right: img = img[:, ::-1]; q = np.c_[W_ - 1 - q[:, 0], q[:, 1]]
    O = [356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152] if right else [127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152]; o = q[O]; eye = np.linalg.norm(q[33] - q[263]); g = cv2.GaussianBlur(img, (0, 0), .8).astype("f4") @ np.array([.15, .45, .40], "f4"); c = []; top = q[386 if right else 159, 1]
    for y in range(int(top - .05 * eye), int(q[152, 1] - .015 * eye)):
        r = g[y, :int(q[152, 0] + .2 * eye)]; lo = np.median(r[:60]); hit = r > lo + 28; run = np.convolve(hit, np.ones(7), "valid") >= 7; x = int(run.argmax())
        if not run.any() or x < 3 or x > len(r) - 14: continue
        h = (lo + np.median(r[x + 3:x + 10])) / 2; k = x - 3 + int((r[x - 3:x + 8] > h).argmax()); v = k - (r[k] - h) / max(r[k] - r[k - 1], 1.)
        if abs(v - np.interp(y, o[:, 1], o[:, 0])) < .17 * eye: c.append((v, y))  # further than that it is hair or a collar, not the face
    from scipy.interpolate import make_smoothing_spline
    c = np.array(c, float); y, x = c[:, 1], c[:, 0]; w = np.ones(len(c))
    for _ in range(8): f = make_smoothing_spline(y, x, w=w, lam=900.); e = np.abs(x - f(y)); w = 1 / (1 + (e / max(1.5 * np.median(e), .35)) ** 4) + 1e-5
    ok = (e < 1.6) & (np.abs(f.derivative()(y)) < 2.2); print("  far edge: %d of %d rows seen, %.2f px rough" % (ok.sum(), q[152, 1] - top, e[ok].mean())); s = np.c_[f(y), y][ok]; return (np.c_[W_ - 1 - s[:, 0], s[:, 1]] if right else s), eye  # only what was seen: never a guess across a gap


def earline(path, jaw):
    """the whole outline of each ear in a front portrait, row by row: (rows, outer edge, edge of the face behind it), or None where hair covers it"""
    from scipy.ndimage import median_filter, gaussian_filter1d
    q, img = fit.marks(path); q = q[:, :2]; eye = np.linalg.norm(q[33] - q[263]); lab = cv2.cvtColor(cv2.GaussianBlur(img, (0, 0), 1.).astype("f4") / 255, cv2.COLOR_BGR2LAB); skin = (lab[..., 0] > 17) & (lab[..., 1] > 4) & (lab[..., 2] > 3); out = []
    for o, sg in (((127, 234, 93, 132, 58), -1), ((356, 454, 323, 361, 288), 1)):
        ys = np.arange(int(q[o[0], 1] - .25 * eye), int(q[152, 1] - .35 * eye)); b = q[list(o)]; J = jaw[(jaw[:, 0] - q[6, 0]) * sg > 0]; J = J[np.argsort(J[:, 1])]; f = np.where(ys >= J[0, 1], np.interp(ys, J[:, 1], J[:, 0]), np.interp(ys, b[:, 1], b[:, 0]) + (J[0, 0] - np.interp(J[0, 1], b[:, 1], b[:, 0]))); x = np.zeros(len(ys))
        for i, y in enumerate(ys):
            c = int(f[i]) - sg * 3; last = c; miss = 0
            while 0 < c < img.shape[1] - 1 and miss < .05 * eye: c += sg; miss = 0 if skin[y, c] else miss + 1; last = c if skin[y, c] else last
            x[i] = last
        w = (median_filter(x, 5) - f) * sg / eye; m = int(np.argmax(w * (ys < q[2, 1] + .1 * eye))); a = b_ = m
        if not .035 < w[m] < .32: out.append(None); continue
        while a > 0 and w[a - 1] > .018: a -= 1
        while b_ < len(w) - 1 and w[b_ + 1] > .018: b_ += 1
        out.append((ys[a:b_ + 1].astype(float), gaussian_filter1d(median_filter(x, 5)[a:b_ + 1].astype(float), 1.5), f[a:b_ + 1]) if .20 * eye < b_ - a < .75 * eye else None)
    return out


if __name__ == "__main__":
    n = sys.argv[1]; pf = sys.argv[2] if len(sys.argv) > 2 else "neutral"; L, q, img = lines(os.path.join(fit.HERE, "..", "..", "generated", "portraits", n, pf + ".png")); eye = np.linalg.norm(q[33] - q[263]); print(n, pf, "points", sum(map(len, L.values())), "eye to eye", round(eye), "px")
    def crop(c, s, W=900, H=600):
        T = np.array([[s, 0, W / 2 - c[0] * s], [0, s, H / 2 - c[1] * s]]); a = cv2.warpAffine(img, T, (W, H), flags=cv2.INTER_CUBIC); b = a.copy()
        for k, p in L.items():
            for x in p: cv2.circle(b, tuple(int(v * 16) for v in (T[:, :2] @ x + T[:, 2])), 26, (80, 255, 80) if "low" in k else (80, 220, 255), -1, cv2.LINE_AA, 4)
        return np.vstack([a, b])
    cv2.imwrite(sys.argv[3], np.hstack([crop(q[[13, 14]].mean(0), 700 / (eye * .75)), crop(q[[33, 263]].mean(0), 860 / (eye * 1.15)), crop(q[4], 560 / (eye * 1.95))]))
