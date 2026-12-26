"""relief.py name [k] : the shape that no outline shows: the ridge and side planes of the nose, read from light and shade in both portraits.
The lamp of each portrait is worked out from the plain skin of the whole face, then the nose is moved in depth, smoothly and evenly on both sides, until
our surface would shade like theirs. Adds to finish.npz. Portraits are only measured."""
import os, sys
import cv2, numpy as np
from scipy.ndimage import gaussian_filter
import face3d, face3d_field, fit, place, skin
STEP = .0007; X = np.arange(-.056, .0561, STEP); Z = np.arange(-.100, .0601, STEP)


def basis(n): x, y, z = n[..., 0], n[..., 1], n[..., 2]; return np.stack([np.ones_like(x), x, y, z, x * z, x * x, z * z, x * y, z * y], -1)
def normal(Y): a, b = np.gradient(Y, STEP)[::-1]; n = np.stack([a, -np.ones_like(Y), b], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)


def front(co, S, body, top, sc):
    """the outermost skin only, as a height for every spot of a front view: nothing from inside the mouth, the nose or the eye sockets"""
    TT = np.load(f"{fit.W}/std.npz")["T"]; TT = TT[np.isin(TT, body).all(1) & (S[TT][:, :, 1] < -.05).all(1) & (S[TT][:, :, 2] > 1.25).all(1)]; Y = np.full((len(Z), len(X)), np.inf); P = co[TT] - [0, 0, top]; sx = STEP * sc
    for p in P:
        i0, i1 = np.searchsorted(X * sc, [p[:, 0].min(), p[:, 0].max()]); j0, j1 = np.searchsorted(Z, [p[:, 2].min(), p[:, 2].max()])
        if i1 <= i0 or j1 <= j0: continue
        x, z = np.meshgrid(X[i0:i1] * sc, Z[j0:j1]); D = (p[1, 0] - p[0, 0]) * (p[2, 2] - p[0, 2]) - (p[2, 0] - p[0, 0]) * (p[1, 2] - p[0, 2])
        if abs(D) < 1e-12: continue
        u = ((x - p[0, 0]) * (p[2, 2] - p[0, 2]) - (p[2, 0] - p[0, 0]) * (z - p[0, 2])) / D; v = ((p[1, 0] - p[0, 0]) * (z - p[0, 2]) - (x - p[0, 0]) * (p[1, 2] - p[0, 2])) / D; m = (u >= -.01) & (v >= -.01) & (u + v <= 1.01); y = p[0, 1] + u * (p[1, 1] - p[0, 1]) + v * (p[2, 1] - p[0, 1]); q = Y[j0:j1, i0:i1]; q[m] = np.minimum(q[m], y[m])
    ok = np.isfinite(Y); from scipy.ndimage import distance_transform_edt; i = distance_transform_edt(~ok, return_distances=False, return_indices=True); return Y[tuple(i)]


def main(n, k=1.):
    import cast; beard = cast.person(n).get("beard", "none") != "none"
    vs = [place.view(n, v) for v in ("front", "turn")]; d = vs[0]; co, S, sc = d["co"], d["S"], d["scale"]; top = co[132, 2]; b = d["body"]; b = b[(S[b, 1] < -.085) & (S[b, 2] > 1.28) & (S[b, 2] < 1.47) & (np.abs(S[b, 0]) < .07)]; b = b[np.isfinite(co[b]).all(1)]
    gx, gz = np.meshgrid(X * sc, Z); Y0 = front(co, S, d["body"], top, sc); Y0 = gaussian_filter(Y0, 2.5); u = S[343, 2] - S[132, 2]; lo = co[343, 2] - top; ax = np.abs(gx)
    lum = []
    for v in vs:
        q = v["cam"]; P = np.stack([gx, Y0, gz + top], -1); px = face3d.project(P.reshape(-1, 3), q).reshape(*gx.shape, 2).astype("f"); im = cv2.GaussianBlur(v["img"], (0, 0), 1.2).astype("f") / 255; im = np.where(im < .04045, im / 12.92, ((im + .055) / 1.055) ** 2.4); lum.append(np.log(np.maximum(cv2.remap(im.astype("f"), px[..., 0], px[..., 1], cv2.INTER_LINEAR) @ np.array([.15, .6, .25], "f"), 2e-3)))
    eye = (ax > .013) & (ax < .058) & (gz > -.020) & (gz < .034); mouth = (ax < .032) & (gz < lo - .006) & (gz > lo - .036); hole = (ax < .020) & (gz < lo + .008) & (gz > lo - .006); plain = ~eye & ~mouth & ~hole & (gz < .045) & (gz > lo - .045) & (np.hypot(gx / .055, (gz + .02) / .085) < 1)
    cx, cz = np.arange(0, .0181, .003), np.arange(lo + .010, .0161, .005); T = []; win = np.exp(-(np.maximum(ax - .013, 0) / .005) ** 2) * (1 / (1 + np.exp(-(gz - lo - .013) / .0035))) * (1 / (1 + np.exp((gz - .001) / .003)))
    for a in cx:
        for c in cz: T.append((np.exp(-((ax - a) / .0032) ** 2) * np.exp(-((gz - c) / .0055) ** 2)) * win)
    nn = len(T); B0 = vs[0]["B"]; un = vs[0]["unit"]; px_ = lambda l: (B0[l] - B0[168]) / un / 1000 * [1, -1]  # and the rest of the face, broader and more slowly: the hollow under the eye and the bag above it, the fold beside the mouth, cheek and chin
    ey = np.zeros_like(gx, bool)
    for ls in ((33, 133, 159, 145), (263, 362, 386, 374)): c_ = px_(list(ls)).mean(0); w_ = abs(px_([ls[0]])[0, 0] - px_([ls[1]])[0, 0]) / 2; ey |= (np.abs(gx - c_[0]) / (w_ * 1.45)) ** 2 + ((gz - c_[1] - .0015) / .0100) ** 2 < 1
    br = (gz > px_([105, 334]).mean(0)[1] - .009) & (gz < px_([105, 334]).mean(0)[1] + .012) & (ax > .006); li = px_([61, 291, 0, 17]); lip = ((gx - li[:2, 0].mean()) / (abs(li[1, 0] - li[0, 0]) / 2 * 1.12)) ** 2 + ((gz - li[2:, 1].mean()) / (abs(li[2, 1] - li[3, 1]) / 2 * 1.35)) ** 2 < 1
    rough = beard & (gz < lo + .004); oval_ = np.hypot(gx / .056, (gz + .022) / .088) < 1; ok_ = oval_ & ~ey & ~br & ~lip & ~hole & ~rough & (gz < .040) & (gz > lo - .052); soft = cv2.GaussianBlur((oval_ & ~br & ~lip & (gz < .036)).astype("f"), (0, 0), 5) * (1 - win)
    for sx in np.arange(.0125, .0501, .0050):  # in pairs, and never where the mouth is
        for c in np.arange(li[2, 1] + .0045, .034, .0055):
            w_ = (np.exp(-((gx - sx) / .0044) ** 2) + np.exp(-((gx + sx) / .0044) ** 2)) * np.exp(-((gz - c) / .0048) ** 2) * soft * skin.ss(li[2, 1] + .002, li[2, 1] + .010, gz)
            if (w_ * ok_).sum() > .25 * w_.sum() and w_.max() > .3: T.append(w_)
    T = np.array(T); a = np.zeros(len(T)); zone = (win > .15) & ~hole & (gz > lo + .012) & (gz < .003) & ~((gz > -.012) & (ax > .0125)) & ~((gz > -.002) & (ax > .0095)) & ((ax < .0115) | (gz > lo + .018)); face = ok_ & ~(win > .15); fine_ = zone.copy(); zone = zone | face; on = zone[::2, ::2]; wt_ = np.where(fine_, 1., .55)[::2, ::2][on]; say = []
    for it in range(5):
        Y = Y0 + np.tensordot(a, T, 1); N = normal(Y); J, r = [], []
        for w, L in zip((1., .8), lum):
            use = plain & np.isfinite(L) & (N[..., 1] < -.35); A = basis(N)[use]; y = L[use]; g = np.ones(len(y))
            for _ in range(6): c = np.linalg.solve((A * g[:, None]).T @ A + 1e-2 * np.eye(9), (A * g[:, None]).T @ y); e = y - A @ c; g = 1 / (1 + (e / .12) ** 2)
            f = lambda M: (basis(M) @ c)[::2, ::2][on]; e = L[::2, ::2][on] - f(N); e -= np.median(e); G = np.stack([(f(normal(Y + 3e-4 * t)) - f(N)) / 3e-4 for t in T], 1); G -= G.mean(0); q = w * wt_ / (1 + (e / .15) ** 2) ** .5; J.append(G * q[:, None]); r.append(e * q); say.append(float(np.sqrt((e ** 2).mean())))
        J, r = np.vstack(J), np.concatenate(r); B = T[:, ::3, ::3].reshape(len(T), -1); R = 7e5 * (B @ B.T) / B.shape[1] * 60; k_ = np.r_[np.ones(nn), np.full(len(T) - nn, 6.)]; R = R * np.sqrt(k_[:, None] * k_[None]); H = J.T @ J; a = a + .7 * np.linalg.solve(H + R + 1e-6 * np.trace(H) * np.eye(len(a)), J.T @ r - R @ a)
    if "show" in sys.argv:
        im = []
        for L in lum:
            for M in (normal(Y0), normal(Y0 + np.tensordot(a, T, 1))):
                use = plain & (M[..., 1] < -.35); c = np.linalg.lstsq(basis(M)[use], L[use], rcond=None)[0]; im.append(basis(M) @ c)
            im.append(np.where(zone, L, L - .25))
        im = [im[2], im[0], im[1], im[5], im[3], im[4]]; q = [np.clip((np.exp(i - np.median(i[plain])) * 120), 0, 255).astype("u1")[::-1] for i in im]; cv2.imwrite(sys.argv[sys.argv.index("show") + 1], cv2.resize(np.vstack([np.hstack(q[:3]), np.hstack(q[3:])]), None, fx=2.4, fy=2.4))
    print("  shape units", nn, "+", len(T) - nn, "| spots of skin read", int(on.sum()) * 2); D = np.tensordot(a, T, 1) * k; D = np.clip(D, -.0032, .0032); D = gaussian_filter(D, 2.6); Db = np.clip(np.tensordot(a[nn:], T[nn:], 1), -.0016, .0016); D = gaussian_filter(np.clip(np.tensordot(a[:nn], T[:nn], 1), -.0032, .0032), 2.6) + gaussian_filter(Db, 4.5); print("shade misfit, front/turned: before %.3f %.3f  after %.3f %.3f" % (say[0], say[1], say[-2], say[-1]))
    for z in (.008, .002, -.005, -.012, -.020, -.028, -.034): i = int(np.argmin(np.abs(Z - z))); 0 and print("  %4.0f mm from the top: " % (z * 1000), " ".join("%5.1f" % (-1000 * D[i, int(np.argmin(np.abs(X - q)))]) for q in (0, .003, .006, .009, .012, .016)), " mm forward at 0 3 6 9 12 16 mm out")
    from scipy.interpolate import RegularGridInterpolator
    dy = np.zeros(len(co)); dy[b] = RegularGridInterpolator((Z, X * sc / .1 * .1), D, bounds_error=False, fill_value=0)(np.c_[co[b, 2] - top, co[b, 0]]); face3d_field.add(n, np.c_[dy * 0, dy, dy * 0] / sc)


if __name__ == "__main__": main(sys.argv[1])
