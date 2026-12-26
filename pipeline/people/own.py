"""own.py name... : one person's own hairline and brows, traced on their two portraits and kept as smooth lines on the standard head.
Nothing of the picture itself is kept, only where the lines run. Read by features.py (hair) and skin.py (paint)."""
import os, sys
import cv2, numpy as np
from scipy.interpolate import LSQUnivariateSpline
from scipy.ndimage import gaussian_filter1d
import headmap, place, skin
Y3 = np.array([.15, .6, .25]); C0 = None; H = headmap.S
C0 = headmap.unwrap(np.array([[0, -.150, 1.405]]))[0]  # between the brows: every line is measured outwards from here


def seen(n, v, tx):
    d = place.view(n, v); ti, tw = tx["ti"], tx["tw"] / np.maximum(tx["tw"].sum(-1, keepdims=True), 1e-6); uv = (d["px"][ti] * tw[..., None]).sum(2).astype("f"); f = (d["face"][ti] * tw).sum(2); up = cv2.GaussianBlur(d["img"], (0, 0), .8)
    a = cv2.remap(up, uv[..., 0], uv[..., 1], cv2.INTER_CUBIC).astype("f") / 255; return a, tx["hit"] & (f > .15)


def smooth(t, y, w, knots):
    k = np.linspace(t[0], t[-1], knots + 2)[1:-1]
    for _ in range(6): f = LSQUnivariateSpline(t, y, k, w=w, k=3); e = np.abs(y - f(t)); w = w * 0 + 1 / (1 + (e / max(np.median(e) * 1.5, 1e-5)) ** 2)
    return f


TH = np.radians(np.arange(-46, 90.1, .5)); RR = np.linspace(.03, .42, 1561)  # .25 mm of the map's own width is 1/1536; one step here is about a quarter of that


def best(E, bend, reach=6):
    """the one unbroken path through a picture of evidence (rows = along the line, columns = where it may be) that has the most behind it"""
    n, m = E.shape; C = np.zeros((n, m)); B = np.zeros((n, m), int); C[0] = E[0]; st = np.arange(-reach, reach + 1)
    for i in range(1, n):
        P = np.stack([np.r_[np.full(max(0, -s), -1e9), C[i - 1][max(0, s):m + min(0, s)], np.full(max(0, s), -1e9)] - bend * (s / reach) ** 2 for s in st]); k = P.argmax(0); B[i] = np.clip(np.arange(m) + st[k], 0, m - 1); C[i] = E[i] + P[k, np.arange(m)]
    j = int(C[-1].argmax()); out = [j]
    for i in range(n - 1, 0, -1): j = B[i][j]; out.append(j)
    return np.array(out[::-1])


def line(ims, woman):
    """how far out the hair starts, by angle (90 is straight up, 0 out towards the ear, below that the sideburn): skin on the near side, hair on the far side, followed in one piece through every view at once.
    First round the forehead, where nothing can be mistaken for hair; that says how dark this person's hair is in each photo, and then all the way down past the shadow on the cheek"""
    d = np.degrees(TH); step = RR[1] - RR[0]; j = np.arange(len(RR)); views = []; r0 = np.interp(d, [-46, -20, 0, 12, 30, 50, 90], [.165, .165, .170, .165, .150, .140, .140]); r1 = np.interp(d, [-46, -5, 15, 40, 60, 90], [.255, .290, .325, .350, .360, .360])
    for a, ok, sides, lo in ims:
        lum = np.log(cv2.GaussianBlur(a @ Y3.astype("f"), (0, 0), 1.2) ** 2.2 + .02)
        for sg in sides:
            x, y = ((C0[0] + sg * np.cos(TH)[:, None] * RR) * H - .5).astype("f"), ((C0[1] + np.sin(TH)[:, None] * RR) * H - .5).astype("f"); l = cv2.remap(lum, x, y, cv2.INTER_LINEAR); o = (cv2.remap(ok.astype("f"), x, y, cv2.INTER_LINEAR) > .99).astype("f"); l = np.where(o > 0, l, 0); views.append((np.c_[np.zeros(len(l)), np.cumsum(l, 1)], np.c_[np.zeros(len(l)), np.cumsum(o, 1)], lo))
    def mean(c, k, a, b): i0, i1 = np.clip(j + a, 0, len(RR)), np.clip(j + b, 0, len(RR)); n = k[:, i1] - k[:, i0]; return (c[:, i1] - c[:, i0]) / np.maximum(n, 1), n
    p = None
    for turn in (0, 1):
        E = np.zeros((len(TH), len(RR))); W = E.copy()
        for c, k, lo in views:
            w = int((.022, .009)[turn] / step); (s0, n0), (s1, n1) = mean(c, k, -w, 0), mean(c, k, 0, w); s = s0 - s1; v = (n0 > .8 * w) & (n1 > .30 * w) & (d[:, None] >= (max(lo, 3) if turn == 0 else lo))
            if turn: (s2, n2) = mean(c, k, -3 * w, -2 * w); q = np.flatnonzero((d > 24) & (d < 70)); hair = np.median([s1[i, min(p[i] + w // 2, len(RR) - 1)] for i in q]); skin_ = np.median([s0[i, p[i]] for i in q]); s = (s - .35 * np.clip(s2 - s0, 0, 1) * (n2 > w / 2)) * (.12 + .88 * np.clip((hair + .80 * (skin_ - hair) - s1) / (.35 * (skin_ - hair)), 0, 1))
            s = cv2.GaussianBlur(np.clip(s, 0, 1.6) * v, (0, 0), sigmaX=2, sigmaY=2.); E += s; W += v
        E = E / np.maximum(W, 1) * np.minimum(1, .5 + .35 * W); E = np.where((RR > r0[:, None]) & (RR < r1[:, None]), E, -.5)
        if turn: E -= .05 * np.clip((d - 3) / 8, 0, 1)[:, None] * np.minimum(4, ((RR - RR[p][:, None]) / .010) ** 2)  # hair cut short fades in, and only the wide look sees where it truly begins
        p = best(E, .10)
    v = E[np.arange(len(p)), p]; top = np.median(v[(d > -5) & (d < 40)]); from_ = np.flatnonzero((d < 6) & (gaussian_filter1d(v, 3) < .34 * top)); return RR[p], v, (from_.max() if len(from_) else 0)


def robust(x, y):
    w = np.ones(len(x))
    for _ in range(8): e = np.abs(y - np.polynomial.Polynomial.fit(x, y, 4, w=w)(x)); w = 1 / (1 + (e / max(1.5 * np.median(e), 1e-4)) ** 2)
    return w


def brow(ims, P):
    """upper and lower edge of the brow and how dark it is, all the way along, both sides together"""
    ax, z = np.abs(P[..., 0]), P[..., 2]; xs = np.arange(.0120, .0681, .0010); zz = np.arange(1.396, 1.442, .0004); rows = []; grain = []
    for a, ok, sides in ims:
        lum = cv2.GaussianBlur(a @ Y3.astype("f"), (0, 0), 1.2) ** 2.2; lg = np.log((a @ Y3.astype("f")) ** 2.2 + .01); hp = cv2.GaussianBlur((lg - cv2.GaussianBlur(lg, (0, 0), 2.5)) ** 2, (0, 0), 3.0) ** .5
        for sg in sides:
            near = ok & (P[..., 0] * sg > .003) & (ax < .070) & (z > 1.394) & (z < 1.444) & (P[..., 1] < -.05); xi = np.round((ax[near] - xs[0]) / .001).astype(int); zi = np.round((z[near] - zz[0]) / .0004).astype(int); g = (xi >= 0) & (xi < len(xs)) & (zi >= 0) & (zi < len(zz)); s = np.zeros((len(xs), len(zz))); c = s.copy(); np.add.at(s, (xi[g], zi[g]), lum[near][g]); np.add.at(c, (xi[g], zi[g]), 1); w = cv2.GaussianBlur(c, (0, 0), 1.); rows.append((cv2.GaussianBlur(s, (0, 0), 1.) / np.maximum(w, 1e-6), w > .05)); s2 = np.zeros_like(s); np.add.at(s2, (xi[g], zi[g]), hp[near][g]); grain.append(cv2.GaussianBlur(s2, (0, 0), 1.) / np.maximum(w, 1e-6))
    v = sum(np.where(k, r, 0) for r, k in rows); w = sum(k.astype(float) for r, k in rows); L = np.where(w > 0, v / np.maximum(w, 1), np.nan); x_ = xs < .0590; xs, L = xs[x_], L[x_]
    # a brow is a band darker than the skin above it AND below it. The one band that fits best all the way along, both edges at once, is it: the shade of the socket is dark on one side only
    G = np.log(np.maximum(cv2.GaussianBlur(np.where(np.isnan(L), np.nanmedian(L), L).astype("f"), (0, 0), 1.), 1e-3)); m = len(zz); cs = np.c_[np.zeros(len(xs)), np.cumsum(G, 1)]; mean = lambda i, a, b: (cs[i][np.clip(b, 0, m)] - cs[i][np.clip(a, 0, m)]) / np.maximum(np.clip(b, 0, m) - np.clip(a, 0, m), 1)
    R_ = np.mean(grain, 0)[x_]; R_ = np.clip(R_ / max(np.percentile(R_[:, (zz > 1.404) & (zz < 1.424)], 90), 1e-6), 0, 1.2); cr = np.c_[np.zeros(len(xs)), np.cumsum(R_, 1)]; rough = lambda i, a, b: (cr[i][np.clip(b, 0, m)] - cr[i][np.clip(a, 0, m)]) / np.maximum(np.clip(b, 0, m) - np.clip(a, 0, m), 1); hs = np.arange(6, 34); lo = np.arange(m); E = np.full((len(xs), len(hs), m), -9.); fl = 9
    for i in range(len(xs)):
        for j, h in enumerate(hs):
            inn = mean(i, lo, lo + h); up, dn = mean(i, lo + h + 1, lo + h + 1 + fl) - inn, mean(i, lo - 1 - fl, lo - 1) - inn; e = .5 * (up + dn) - .30 * np.abs(up - dn) + .25 * np.minimum(np.minimum(up, dn), .25); e -= .06 * np.maximum(0, np.abs(zz[lo] + h * .0002 - 1.4135) - .008) / .002 + .010 * max(0, h - (24 if xs[i] > .018 else 18)); e += .30 * (rough(i, lo, lo + h) - .5 * rough(i, lo + h + 1, lo + h + 1 + fl) - .5 * rough(i, lo - 1 - fl, lo - 1)) - 220 * np.maximum(0, np.interp(xs[i], [.012, .022, .034, .050, .058], [1.4055, 1.4062, 1.4068, 1.4050, 1.4030]) - zz[lo]); E[i, j] = np.where((lo + h + 3 < m) & (lo > 3), e, -9.)
    C, B = E[0].copy(), []
    for i in range(1, len(xs)):
        best_, frm = np.full(C.shape, -1e9), np.zeros(C.shape + (2,), int)
        for dl in range(-2, 3):
            for dh in range(-2, 3):
                pen = .012 * (dl * dl + (dl + dh) ** 2) + (.05 * max(0, 2 * dl + dh) if xs[i] > .042 else .07 * max(0, dl) if xs[i] < .025 else 0); q = np.full(C.shape, -1e9); jj, ll = np.meshgrid(np.arange(len(hs)), lo, indexing="ij"); j0, l0 = jj - dh, ll - dl; g = (j0 >= 0) & (j0 < len(hs)) & (l0 >= 0) & (l0 < m); q[g] = C[j0[g], l0[g]] - pen; k = q > best_; best_[k] = q[k]; frm[k] = (dh, dl)
        B.append(frm); C = best_ + E[i]
    j, l = np.unravel_index(C.argmax(), C.shape); path = [(j, l)]
    for frm in B[::-1]: dh, dl = frm[j, l]; j, l = j - dh, l - dl; path.append((j, l))
    path = np.array(path[::-1]); h = hs[path[:, 0]]; lo_, hi_ = zz[path[:, 1]], zz[np.minimum(path[:, 1] + h, m - 1)]; dark = np.array([1 - np.exp(mean(i, np.array([path[i, 1]]), np.array([path[i, 1] + h[i]]))[0] - max(mean(i, np.array([path[i, 1] + h[i] + 1]), np.array([path[i, 1] + h[i] + 1 + fl]))[0], mean(i, np.array([path[i, 1] - 1 - fl]), np.array([path[i, 1] - 1]))[0])) for i in range(len(xs))]); over = gaussian_filter1d(np.array([mean(i, np.array([path[i, 1] + h[i] + 1]), np.array([path[i, 1] + h[i] + 1 + fl]))[0] - mean(i, np.array([path[i, 1]]), np.array([path[i, 1] + h[i]]))[0] for i in range(len(xs))]), 1.2); side = np.array([1 - np.exp(mean(i, np.array([path[i, 1]]), np.array([path[i, 1] + h[i]]))[0] - min(mean(i, np.array([path[i, 1] + h[i] + 1]), np.array([path[i, 1] + h[i] + 1 + fl]))[0], mean(i, np.array([path[i, 1] - 1 - fl]), np.array([path[i, 1] - 1]))[0])) for i in range(len(xs))]); dark = gaussian_filter1d(dark, 1.2); side = gaussian_filter1d(side, 1.2)
    # it starts where hair darkens the forehead above it, and ends where it stops being darker than what is under it
    k = np.flatnonzero((dark > .38 * np.percentile(dark, 85)) & (side > np.where(xs < .026, -9, .22) * np.percentile(side, 85)) & (over > np.where(xs < .026, .46, .15) * np.percentile(over, 85))); k = max(np.split(k, np.flatnonzero(np.diff(k) > 3) + 1), key=len); x = xs[k]; f = [np.polynomial.Polynomial.fit(x, e[k], 4, w=np.clip(dark[k], .1, None) * robust(x, e[k])) for e in (lo_, hi_)]; X = np.linspace(x[0], x[-1], 60); lo, hi = f[0](X), f[1](X); hi = np.maximum(hi, lo + .0008)
    return X, lo, hi, gaussian_filter1d(np.interp(X, x, dark[k]), 2) * 1.35


HIDDEN = ("fah", "lek")  # a fringe and a cap: nobody can see where their hair begins, so it is drawn, not traced


ZONES = np.array([(0, 1.452), (0, 1.432), (.024, 1.446), (.044, 1.434), (.060, 1.418), (0, 1.411), (0, 1.391), (0, 1.374), (0, 1.361), (.0165, 1.355), (.030, 1.3835), (.030, 1.366), (.048, 1.378), (.050, 1.360), (.028, 1.347), (.046, 1.334), (0, 1.347), (.016, 1.314), (0, 1.310), (.032, 1.418)])


def zones(n, L, P, ok, base):
    """how much redder or yellower the skin is in each part of the face than in this face as a whole, read only where the lamp fell. Twenty spots, two numbers each"""
    x, z = P[..., 0], P[..., 2]; y3 = np.array([.25, .6, .15]); f = ok & (P[..., 1] < -.045); man = __import__("cast").person(n)["gender"] == "man"; out = np.full((len(ZONES), 2), np.nan)
    lit = np.median((L[f & (z > 1.352) & (z < 1.376) & (np.abs(x) > .026) & (np.abs(x) < .046)] @ y3))
    for i, (a, b) in enumerate(ZONES):
        if (man and b < 1.348 and a < .05) or (n in HIDDEN and b > 1.405): continue
        g = []
        for sg in ((-1, 1) if a else (1,)): q = L[f & ((x - sg * a) ** 2 + (z - b) ** 2 < .0055 ** 2)]; q = q[(q @ y3 > .70 * lit) & (q @ y3 < 1.30 * lit)]; g += [(np.median(q @ y3), np.median(np.log(q[:, 1] / q[:, 0])), np.median(np.log(q[:, 2] / q[:, 0])))] if len(q) > 60 else []
        if g: out[i] = max(g)[1:]
    m = np.isfinite(out[:, 0]); out = out - np.median(out[m], 0); out[~m] = 0; return np.clip(out, (-.09, -.13), (.12, .18))


def details(n, F, tx):
    """the small things that make a face theirs, as numbers and never as picture: lip colour against their cheek, how dark and how blue it is under the eyes, and every mole, freckle and mark (where, how big, how dark)"""
    a, ok = F; P = tx["pos"]; x, z = P[..., 0], P[..., 2]; ax = np.abs(x); L = (a[..., ::-1].astype("f8")) ** 2.2; ring = tx["ring"]; front = ok & (P[..., 1] < -.05); base = np.median(L[front & (z > 1.352) & (z < 1.376) & (ax > .026) & (ax < .046)], 0); up = z > 1.3338
    lip = [np.median(L[front & (ring > 2.0) & (ring < r) & (up == u) & (ax < .017)], 0) / base for u, r in ((False, 5.5), (True, 4.5))]
    d, top_, t = tx["lid"]; mm = d * 1000; col = front & (ax > .022) & (ax < .037) & (z < 1.3975); z0 = np.median(z[col & (top_ < 0) & (mm > .2) & (mm < 1.0)]); prof = [np.median(L[col & (z < z0 - q / 1000) & (z >= z0 - (q + 1.2) / 1000)], 0) / base for q in np.arange(1.6, 15, 1.2)]
    Y = np.log(np.maximum(cv2.GaussianBlur(L.astype("f4"), (0, 0), 1.) @ np.array([.25, .60, .15], "f4"), 3e-3)); keep = front & (ring < .05) & (mm > 10.5) & (z > 1.300) & (z < (1.4035 if n in HIDDEN else 1.440)) & (ax < .050) & ~((ax < .023) & (z > 1.338) & (z < 1.415)) & ~((z > 1.4035) & (z < 1.436)); 
    if __import__("cast").person(n)["gender"] == "man": keep &= z > 1.356  # a whisker is not a mole
    keep &= ~((ax > .017) & (ax < .035) & (z > 1.334) & (z < 1.364)) & (ax < .044)  # the smile line and the turn of the cheek are shade, not marks
    keep = cv2.erode(keep.astype("u1"), np.ones((9, 9), "u1")) > 0; out = []
    for s in (1.6, 2.6, 4.2):  # a mark is a small round place darker than all the skin round it, whichever way you cross it
        g = cv2.GaussianBlur(Y, (0, 0), s); ringv = np.stack([np.roll(g, (int(round(np.sin(q) * 3 * s)), int(round(np.cos(q) * 3 * s))), (0, 1)) for q in np.arange(8) * np.pi / 4]); dip = np.sort(ringv, 0)[1] - g; best = (dip == cv2.dilate(dip, np.ones((2 * int(2 * s) + 1,) * 2, "u1"))) & keep & (dip > (.085, .075, .075)[(1.6, 2.6, 4.2).index(s)])
        for y_, x_ in zip(*np.nonzero(best)): out.append((float(dip[y_, x_]), s, x_, y_))
    out.sort(reverse=True); got = []
    for dp, s, x_, y_ in out:
        if all(np.hypot(x_ - g[2], y_ - g[3]) > 2.2 * max(s, g[1]) for g in got): got.append((dp, s, x_, y_))
    got = got[:90]; return dict(base=base, lip=np.array(lip), under=np.array(prof), marks=np.array([(*P[y_, x_], s * headmap_mm() * 1.25, dp) for dp, s, x_, y_ in got]).reshape(-1, 5))


def headmap_mm(): return .00025


def main(n):
    tx = skin.texels("head"); P = tx["pos"]; F, T = seen(n, "front", tx), seen(n, "turn", tx); woman = __import__("cast").person(n)["gender"] == "woman"; th = TH; deg = np.degrees(th); r, v, foot = line([(*F, (-1, 1), 26), (*T, (1,), -46)], woman)
    t_ = np.r_[th, np.pi - th[::-1]]; f = smooth(t_, np.r_[r, r[::-1]], np.ones(len(t_)), 41); R = f(th); sk = tx["hit"] & (P[..., 0] > .045) & (P[..., 1] < -.005); q_ = P[sk]; u_ = headmap.unwrap(q_) - C0; an_, ar_ = np.arctan2(u_[:, 1], u_[:, 0]), np.hypot(u_[:, 0], u_[:, 1]); zf = np.array([q_[np.argmin((an_ - a_) ** 2 + (ar_ - b_) ** 2)][2] for a_, b_ in zip(th[::4], R[::4])]); zf = np.interp(th, th[::4], zf)
    foot = int(np.clip(foot, np.searchsorted(zf, 1.372 if woman else 1.346), np.searchsorted(zf, 1.392 if woman else 1.376))); R = R + .11 * np.clip((th[foot] - th) / .10, 0, 1) ** 1.5  # where the sideburn ends the line turns back to the ear
    keep_ = th > th[foot] - .10; th, R, deg = th[keep_], gaussian_filter1d(R, 2, mode="nearest")[keep_], deg[keep_]
    uv = np.stack([C0[0] + np.cos(th) * R, C0[1] + np.sin(th) * R], -1); m = tx["hit"] & (P[..., 0] > -.004) & (P[..., 1] < .03); yy, xx = np.nonzero(m); from scipy.spatial import cKDTree; d, i = cKDTree(np.c_[xx + .5, yy + .5] / H).query(uv, k=8); w = 1 / (d + 1e-4); c = (P[yy[i], xx[i]] * w[..., None]).sum(1) / w.sum(1)[:, None]; c = gaussian_filter1d(c, 4, axis=0, mode="nearest")
    X, lo, hi, dk = brow((( *F, (-1, 1)),), P)
    if X[-1] < .0475:  # the last thin hairs of the tail are too fine to see as a band: it runs on the way it was going, down to a point
        e = X > X[-1] - .010; mid_ = (lo + hi) / 2; sl = float(np.clip(np.polyfit(X[e], mid_[e], 1)[0], -.45, -.05)); x2 = np.linspace(X[-1], .0480, 16)[1:]; u = (x2 - X[-1]) / (x2[-1] - X[-1]); m2 = mid_[-1] + sl * (x2 - X[-1]); w2 = (hi - lo)[-1] * (1 - .82 * u); X, lo, hi, dk = np.r_[X, x2], np.r_[lo, m2 - w2 / 2], np.r_[hi, m2 + w2 / 2], np.r_[dk, dk[-1] * (1 - .55 * u)]
    D = details(n, F, tx); a_, ok_ = F; L_ = a_[..., ::-1].astype("f8") ** 2.2; D["zones"] = np.c_[ZONES, zones(n, L_, P, ok_, None)]; print("  redder where", " ".join("%.2f" % v for v in D["zones"][:, 2]), "\n", end=""); print("  lips low", D["lip"][0].round(2), "up", D["lip"][1].round(2), "| under the eye", (D["under"] @ [.25, .6, .15]).round(2), "| marks", len(D["marks"])); hid = n in HIDDEN; line_ = {} if hid else dict(th=th, r=R, line=c); np.savez(f"{skin.WORK}/own-{n}.npz", **D, **line_, bx=X, blo=lo, bhi=hi, bdark=dk); print("OWN", n, "hairline at the middle %.1f mm, brow from %.1f to %.1f mm out, thickest %.1f mm, darkest %.2f" % (c[-1][2] * 1000, X[0] * 1000, X[-1] * 1000, (hi - lo).max() * 1000, dk.max()))
    if "show" in sys.argv:
        im = (F[0] * 255).astype("u1").copy(); tm = (T[0] * 255).astype("u1").copy(); im[~F[1]] = 60; tm[~T[1]] = 60; x, z = np.abs(P[..., 0]), P[..., 2]; e = (np.abs(z - np.interp(x, X, lo)) < .00022) | (np.abs(z - np.interp(x, X, hi)) < .00022); e &= (x > X[0]) & (x < X[-1]) & (P[..., 1] < -.05); im[e] = (0, 255, 255); tm[e] = (0, 255, 255)
        for q in (im, tm):
            for sg in (-1, 1): cv2.polylines(q, [(np.c_[C0[0] + sg * np.cos(th) * R, C0[1] + np.sin(th) * R] * H * 8).astype("i4")], False, (0, 255, 255), 2, cv2.LINE_AA, 3)
        [cv2.circle(im, tuple(int(v * H * 8) for v in uv_), 40, (0, 0, 255), 1, cv2.LINE_AA, 3) for uv_ in (headmap.unwrap(D["marks"][:, :3]) if len(D["marks"]) else [])]; cv2.imwrite(sys.argv[sys.argv.index("show") + 1], np.hstack([im, tm])[::-1][330:1030, :])


if __name__ == "__main__": main(sys.argv[1])
