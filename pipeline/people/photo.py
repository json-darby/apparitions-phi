"""Lay one of our own invented portraits onto the measured head: colour with the studio light taken out, and how far to
trust it at each point. photo.py name [name...]; needs fit.py's marks and a fresh fit_shot.py."""
import os, sys
import cv2, numpy as np
from scipy.interpolate import RBFInterpolator
import skin
W = skin.WORK


def marks(n):
    """for a face that has not been solved in depth: stretch the picture between the face finder's marks"""
    f, m = np.load(f"{W}/out/fit-{n}.npz"), np.load(f"{W}/out/marks-{n}.npz"); co = f["co"]; X = (co[m["idx"]] * m["w"][..., None]).sum(1); px = m["px"][:, :2]; sc = float(f["scale"]); use = np.unique(np.round(X / sc, 4), axis=0, return_index=True)[1]
    near = f["body"][co[f["body"], 2] > X[:, 2].min() - .11 * sc]; U = np.zeros((len(co), 2)); U[near] = RBFInterpolator(X[use], px[use], kernel="thin_plate_spline", smoothing=1e-6, neighbors=60)(co[near])
    return co, U, near


def main(names, which="head"):
    T = skin.texels(which); fine = 3.2 if which == "head" else 1; ti, tw, hit = T["ti"], T["tw"], T["hit"]; tw = tw / np.maximum(tw.sum(-1, keepdims=True), 1e-6)
    lips = T["msk"][..., T["groups"].index("lips")]; P0 = T["pos"]
    for n in names:
        import place
        if place.solved(n):  # through the camera that solved the shape
            V = place.view(n); co, U = V["co"], V["px"]; S_ = V["S"]; near = V["body"][S_[V["body"], 2] > 1.215]
        else: co, U, near = marks(n)
        uv = (U[ti] * tw[..., None]).sum(2).astype("f"); pos = (co[ti] * tw[..., None]).sum(2); ok = hit & np.isin(ti, near).all(-1)
        t = co[ti]; nn = np.cross(t[..., 1, :] - t[..., 0, :], t[..., 2, :] - t[..., 0, :]); nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-12); nn = cv2.GaussianBlur(nn.astype("f"), (0, 0), 4 * fine); nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-6)
        pic = cv2.imread(os.path.join(skin.HERE, "..", "..", "generated", "portraits", n, "neutral.png"))[..., ::-1].astype("f") / 255; pic = skin.lin(pic); a = cv2.remap(pic, uv[..., 0], uv[..., 1], cv2.INTER_AREA if False else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        lum = a @ np.array([.25, .6, .15], "f"); face = ok & (nn[..., 1] < -.45); x, z = np.abs(P0[..., 0]), P0[..., 2]; plain = face & (lips < .1) & (z < 1.44) & (z > 1.30) & ~((x > .008) & (x < .056) & (z > 1.381) & (z < 1.425)) & (lum > np.percentile(lum[face], 25))
        N = nn; H = np.stack([np.ones_like(x), N[..., 0], N[..., 1], N[..., 2], N[..., 0] * N[..., 2], N[..., 0] ** 2, N[..., 2] ** 2], -1); c, *_ = np.linalg.lstsq(H[plain][::29], np.log(lum[plain][::29] + 1e-3), rcond=None); sh = np.exp(np.clip(H @ c - np.median((H @ c)[plain]), -.9, .5)).astype("f"); flat = a / sh[..., None]
        for _ in range(1):  # shine: pull the brightest skin back to its own colour
            y = flat @ np.array([.25, .6, .15], "f"); top = np.percentile(y[plain], 80); g = np.where(y > top, top + (y - top) * .35, y) / np.maximum(y, 1e-5); flat = flat * g[..., None]
        base = np.median(flat[plain], 0); w = skin.ss(.38, .72, -nn[..., 1]) * ok * skin.ss(1.262, 1.300, z) * skin.ss(-.02, -.07, P0[..., 1]); w = cv2.GaussianBlur((w * ok).astype("f"), (0, 0), 3 * fine) * ok
        np.savez(f"{W}/photo-{n}-{which}.npz", rgb=flat.astype("f2"), w=w.astype("f2"), base=base.astype("f")); print("PHOTO", n, "skin", (np.where(base < .0031, base * 12.92, 1.055 * base ** (1 / 2.4) - .055) * 255).round())


if __name__ == "__main__": [main(sys.argv[1:], w) for w in ("body", "head")]
