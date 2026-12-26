"""mane.py name... : how much room a person's own hair takes up, measured on both portraits: the outline of the whole head against the plain backdrop,
as millimetres of hair standing off the scalp, by angle round the head. Kept in own-<name>.npz (mane_front, mane_turn, mane_angle); hair is then grown to fill it (planes.py)."""
import os, sys
import cv2, numpy as np
from scipy.ndimage import binary_fill_holes, gaussian_filter1d, median_filter
import place, skin
A = np.radians(np.arange(-30, 211, 3.))  # 0 is towards the right of the picture, 90 straight up


def outline(img):
    """everything that is not backdrop. Black hair on a black wall still differs from it: darker in its shade, lighter in its shine"""
    h, w = img.shape[:2]; I = cv2.GaussianBlur(img, (0, 0), 1.6).astype("f4"); yy, xx = np.mgrid[0:h, 0:w]; u, v = xx / w * 2 - 1, yy / h * 2 - 1; B = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], -1).astype("f4"); edge = ((np.abs(u) > .80) | (v < -.94)) & (v < .15); bg = np.stack([B @ np.linalg.lstsq(B[edge], I[..., c][edge], rcond=None)[0] for c in range(3)], -1); d = np.abs(I - bg).max(-1); s = np.percentile(d[edge], 98)
    m = (d > max(2.6, 1.25 * s)).astype("u1"); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))); n, L, st, _ = cv2.connectedComponentsWithStats(m); k = 1 + int(st[1:, 4].argmax()); return binary_fill_holes(L == k)


def main(n, show=None):
    out, pics = {}, []
    for v in ("front", "turn"):
        d = place.view(n, v); S, px, u = d["S"], d["px"], d["unit"]; sk = np.flatnonzero((S[:, 2] > 1.385) & np.isin(np.arange(len(S)), d["body"]) & ((np.abs(S[:, 0]) < .068) | (S[:, 2] > 1.43))); c = np.array([(px[sk, 0].min() + px[sk, 0].max()) / 2, np.interp(0, [0], [0]) + np.median(px[sk][np.abs(S[sk, 2] - 1.425) < .004, 1])]); r = px[sk] - c; an, ra = np.arctan2(-r[:, 1], r[:, 0]), np.hypot(*r.T); m = outline(d["img"]); H = []
        for a in A:
            near = np.abs(np.angle(np.exp(1j * (an - a)))) < .06; base = ra[near].max() if near.any() else np.nan; t = np.arange(base if np.isfinite(base) else 60, 62 * u + 90 * u); x, y = c[0] + np.cos(a) * t, c[1] - np.sin(a) * t; ok = (x > 0) & (y > 0) & (x < m.shape[1] - 1) & (y < m.shape[0] - 1); i = m[y[ok].astype(int), x[ok].astype(int)]; last = np.flatnonzero(i); H.append((t[ok][last[-1]] - base) / u if len(last) and np.isfinite(base) else 0.)
        H = gaussian_filter1d(median_filter(np.array(H), 5), 1.2); out[v] = H; im = np.clip((d["img"] / 255.) ** .55 * 255, 0, 255).astype("u1")
        for q, k in ((H * 0, (0, 0, 255)), (H, (0, 255, 255))):
            p = []; 
            for a, h_ in zip(A, q): near = np.abs(np.angle(np.exp(1j * (an - a)))) < .06; t = (ra[near].max() if near.any() else 60) + h_ * u; p.append(c + [np.cos(a) * t, -np.sin(a) * t])
            cv2.polylines(im, [(np.array(p) * 8).astype("i4")], False, k, 2, cv2.LINE_AA, 3)
        pics.append(cv2.resize(im, (480, int(480 * im.shape[0] / im.shape[1]))))
    f = f"{skin.WORK}/own-{n}.npz"; o = dict(np.load(f)); o.update(mane_angle=A, mane_front=out["front"], mane_turn=out["turn"]); np.savez(f, **o); at = lambda H, q: H[np.argmin(np.abs(A - np.radians(q)))]
    print("MANE", n, "front: right %.0f up-right %.0f top %.0f up-left %.0f left %.0f mm | turned: %.0f %.0f %.0f %.0f %.0f" % tuple(at(out[v], q) for v in ("front", "turn") for q in (10, 45, 90, 135, 170))); return np.vstack(pics)


if __name__ == "__main__":
    a = sys.argv[1:]; show = a.pop() if a[-1].endswith(".png") else None; P = [main(n) for n in a]
    if show: h = min(p.shape[0] for p in P); cv2.imwrite(show, np.hstack([p[:h] for p in P]))
