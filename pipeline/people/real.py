"""The character engine, part 2d: the person's own portrait worn as their skin. The painted head stays only where a portrait cannot
see (round the back, under the jaw, inside the lips, the rims of the lids). Usage: python real.py name...  (after coat.py)"""
import sys, os, numpy as np, cv2, skin
from skin import ss, blur
Y3 = np.array([.25, .6, .15], "f")


def wear(n):
    m = skin.texels("head"); P, ring = m["pos"], m["ring"]; x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; q = np.load(f"{skin.WORK}/photo-{n}-head.npz"); rgb, w = q["rgb"].astype("f"), q["w"].astype("f")
    f = f"{skin.WORK}/out/{n}-head.png"; keep = f"{skin.WORK}/out/{n}-painted.png"
    if not os.path.exists(keep) or os.path.getmtime(f) > os.path.getmtime(keep) + 2 and not os.path.exists(f + ".real"): cv2.imwrite(keep, cv2.imread(f))
    c = skin.lin(cv2.imread(keep)[::-1, :, ::-1].astype("f") / 255)
    # which way every spot of skin faces: the portrait only knows what looked at the camera
    du, dv = np.gradient(cv2.GaussianBlur(P, (0, 0), 3), axis=1), np.gradient(cv2.GaussianBlur(P, (0, 0), 3), axis=0); nn = np.cross(du, dv); nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-12); mid_ = (x < .02) & (y < -.10) & (z > 1.42) & (z < 1.45); nn = nn * (-np.sign(np.median(nn[..., 1][mid_]))); facing = -nn[..., 1]
    nose = ss(.024, .019, x) * ss(1.342, 1.346, z) * ss(1.372, 1.364, z) * (y < -.09); under = nose * ss(.62, .30, facing) * (nn[..., 2] < .1)
    # where the portrait is trusted: as far round as it could see, and only skin, brow and whisker (never the hair over the temple or the dark behind)
    lum = rgb @ Y3; seen = ss(.35, .75, w) * ss(-.012, -.040, y) * ss(1.278, 1.290, z) * ss(1.474, 1.462, z); core = (seen > .9) & (x < .045) & (z < 1.44); mid = np.median(lum[core])
    brow = (z > 1.400) & (z < 1.436) & (x < .058); grown = (z < 1.352); dark = (blur((lum < .42 * mid).astype("f"), 2) > .30) & ~brow & ~grown & ((x > .038) | (z > 1.436)) | (lum < .68 * mid) & (z > 1.425) & (x > .034) & ~brow | (lum < .60 * mid) & (z > 1.437) | (lum < .84 * mid) & (z > 1.430) & (x > .036); hair = cv2.dilate(dark.astype("u1"), np.ones((15, 15), "u1"))
    face = blur(cv2.erode(((seen > .5) & (hair == 0)).astype("u1"), np.ones((9, 9), "u1")).astype("f"), 14); face = ss(.45, .98, face)
    ys = (np.abs(x - .0315) / .0195, (z - 1.3975) / .0085); eye = ss(1.0, .72, np.hypot(*ys)); red_ = rgb[..., 1] / np.maximum(rgb[..., 0], .01); skin_ = float(np.median(red_[core])); lips = np.maximum(ss(.1, .9, ring), (ss(.93, .80, red_ / skin_) * ss(.034, .028, x) * ss(1.314, 1.318, z) * ss(1.350, 1.346, z) * (y < -.09))); M = np.clip(face * blur(np.clip((1 - eye) * (1 - lips) * (1 - under), 0, 1), 3), 0, 1)
    # the studio lamp comes off: slow changes of light and colour go back to this person's own even skin, everything finer is theirs and stays
    bare = ((face > .3) & (lum > .50 * mid) & (lum < 2.2 * mid) & ~(brow & (blur((lum < .72 * mid).astype("f"), 4) > .12)) & (eye < .05) & (ring < .5)).astype("f"); base = np.median(c[core & (bare > 0)], 0)
    own = np.median(rgb[core & (bare > 0)], 0); far_ = (blur(rgb * bare[..., None], 160) + .002 * own) / (blur(bare, 160) + .002)[..., None]; low = (blur(rgb * bare[..., None], 50) + .06 * far_) / (blur(bare, 50) + .06)[..., None]; k = np.clip((low @ Y3) / (own @ Y3), .3, 3)[..., None]; hue = low / np.maximum(low @ Y3, .01)[..., None] / (own / (own @ Y3))
    edge = (1 - ss(.0, .9, blur(face, 40)))[..., None]; rgb = rgb / k ** (.80 + .20 * edge) / np.clip(hue, .7, 1.4) ** (.55 + .45 * edge) * (base / own); rgb = np.clip(rgb, 0, 1)
    # whiskers do not stop where the photograph does: past its edge they are grown on, as dense as they were
    b = skin.beard(P); jaw = (b > .002) & (z < 1.345) & (M > .9) & (ring < .5); cheek = (z > 1.36) & (z < 1.395) & (x > .03) & (M > .9); thick = float(np.clip(1 - np.median((rgb @ Y3)[jaw]) / np.median((rgb @ Y3)[cheek]), 0, .7)) if jaw.any() else 0
    who = __import__("json").load(open(f"{skin.WORK}/out/{n}-who.json")); print(n, "whiskers %.2f" % thick)
    if who["lean"]["style"] < .5 and thick > .05 and who["beard"] in ("none", "stubble"): s_ = (np.clip(skin.stubble(P) * thick * 2.6, 0, .75) * ss(2., 1.2, ring))[..., None]; c = c * (1 - s_) + np.array([.035, .028, .026], "f") * s_
    out = c * (1 - M[..., None]) + rgb * M[..., None]
    o = np.where(out <= .0031308, out * 12.92, 1.055 * np.maximum(out, 1e-6) ** (1 / 2.4) - .055); cv2.imwrite(f, (np.clip(o, 0, 1) * 255 + .5).astype("u1")[::-1, :, ::-1]); open(f + ".real", "w").close(); print("REAL", n, "covers %.2f" % M.mean(), flush=True)


if __name__ == "__main__":
    for n in sys.argv[1:]: wear(n)
