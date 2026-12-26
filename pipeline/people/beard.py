"""Beards and stubble as a layer of their own: never in the skin, so any man can wear any of it, take it off, or let it grow, while the game runs.
Two pictures make every beard there is. hairs(): every hair a jaw could grow, drawn one by one the way it lies, kept as three nested crowds (a
quarter of them, over half, all) and at two lengths. MAPS: where it grows and how thickly: four men's own, measured on their portraits, and the
named cuts. The shader (folk.glsl.ts, `beard_`) mixes them by three numbers a person: which map, how much, how long.
beard.py [show out.png]   writes packs/people/beard-hairs.png and beard-maps.png"""
import os, sys
import cv2, numpy as np
from scipy.ndimage import gaussian_filter
import skin
from skin import ss
TO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../app/public/packs/people"); BOX = (.22, .165, .56, .29)  # u, v, width, height on the head's map: BEARD_CUT in folk.ts
W, H = 1536, 768; MW, MH = 192, 96; OWN = ["bank", "lek", "ton", "theo"]; CUTS = ["shadow", "goatee", "moustache", "full"]; Y3 = np.array([.25, .60, .15])


def ground():
    m = skin.texels("head"); s = m["pos"].shape[0]; a = [int(round(v * s)) for v in (BOX[1], BOX[1] + BOX[3], BOX[0], BOX[0] + BOX[2])]; return m["pos"][a[0]:a[1], a[2]:a[3]].astype("f4"), m["nor"][a[0]:a[1], a[2]:a[3]].astype("f4"), m["hit"][a[0]:a[1], a[2]:a[3]], m["ring"][a[0]:a[1], a[2]:a[3]]


def zone(P, ring):
    """1 where a man can grow anything at all, softly down to 0: cheek, lip, chin, under the jaw and the top of the throat, never on the red of the lips"""
    d = skin.beard(P); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; under = ss(1.262, 1.282, z) * ss(-.040, -.062, y) * (z < 1.325); return np.maximum(ss(-.010, .004, d), under * .8 * ss(1.33, 1.31, z)) * ss(1.6, .5, ring) * ss(1.392, 1.380, z)


def hairs():
    P, N, hit, ring = ground(); up = lambda a: cv2.resize(a, (W, H), interpolation=cv2.INTER_LINEAR); P = up(P); Z = up(zone(*(ground()[0], ring)).astype("f4")); r = np.random.default_rng(5); gx = np.gradient(gaussian_filter(P, (3, 3, 0)), axis=1); gy = np.gradient(gaussian_filter(P, (3, 3, 0)), axis=0); area = np.linalg.norm(np.cross(gx, gy), axis=-1) * 1e6  # square millimetres under each dot
    want = np.where(Z > .02, 1.35 * area, 0); want[area > .2] = 0; n = int(want.sum()); at = r.choice(W * H, n, p=(want / want.sum()).ravel(), replace=True); yy, xx = np.divmod(at, W); xx = xx + r.random(n) - .5; yy = yy + r.random(n) - .5; rank = r.random(n); q = P.reshape(-1, 3)[at]; ax = np.sign(q[:, 0]) * np.minimum(1, np.abs(q[:, 0]) / .006)
    low = ss(1.318, 1.300, q[:, 2]); tash = ss(1.339, 1.343, q[:, 2]) * ss(.032, .026, np.abs(q[:, 0])) * (q[:, 1] < -.1); back = ss(-.10, -.07, q[:, 1]); d = np.c_[ax * (.12 + .75 * tash), .35 * back + .55 * low, -1 + .35 * low]; d += r.normal(0, .26, d.shape); d /= np.linalg.norm(d, axis=1)[:, None]
    U, V = gx.reshape(-1, 3)[at], gy.reshape(-1, 3)[at]; a, b, c = (U * U).sum(1), (U * V).sum(1), (V * V).sum(1); e, f = (U * d).sum(1), (V * d).sum(1); k = np.maximum(a * c - b * b, 1e-22); du, dv = (c * e - b * f) / k, (a * f - b * e) / k  # dots per metre, along the hair
    out = []; O = 2
    for length, spread in ((.0009, .35), (.0030, .45)):  # a day or two; a week or more
        L = length * (1 - spread + 2 * spread * r.random(n)); bend = r.normal(0, .30, n); kinds = []
        for top in (.25, .58, 1.):
            im = np.zeros((H * O, W * O), "u1"); 
            for i in np.flatnonzero(rank < top):
                x0, y0, ex, ey = xx[i], yy[i], du[i] * L[i], dv[i] * L[i]; t = np.linspace(0, 1, 2 if length < .002 else 4)[:, None]; p = np.array([x0, y0]) + t * [ex, ey] + (t * t - t) * bend[i] * np.array([-ey, ex]); cv2.polylines(im, [np.round((p + .5) * O * 16).astype("i4")], False, 255, 2, cv2.LINE_AA, 4)
            kinds.append(cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA))
        out.append(np.dstack(kinds))
    return out, n


def grown(n):
    """how thickly one man's own beard grows, all over his jaw, from both portraits: thin dark lines are hairs, and skin gone grey is hairs just under it. His own cheek, higher up, is what no hair looks like"""
    import place
    m = skin.texels("head"); s = m["pos"].shape[0]; a = [int(round(v * s)) for v in (BOX[1], BOX[1] + BOX[3], BOX[0], BOX[0] + BOX[2])]; hi = a[1] + int(.14 * s); g_ = (slice(a[0], hi), slice(a[2], a[3])); P, hit, ring, ti, tw = (m[k][g_] for k in ("pos", "hit", "ring", "ti", "tw")); tot = 0; wt = 1e-6
    for v in ("front", "turn"):
        q = place.view(n, v); img = q["img"].astype("f4") / 255; lum = np.log(np.maximum((img ** 2.2)[..., ::-1] @ Y3.astype("f4"), 3e-3)); u = q["unit"]; bh = np.maximum(cv2.morphologyEx(lum, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(1.3 * u) | 1,) * 2)) - lum, 0); lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB); f = lambda k: (q[k][ti] * (tw if q[k].ndim == 1 else tw[..., None])).sum(2); px, face = f("px").astype("f4"), f("face")
        grab = lambda im: cv2.remap(im.astype("f4"), px[..., 0], px[..., 1], cv2.INTER_LINEAR); line = grab(cv2.GaussianBlur(np.minimum(bh, 1.2), (0, 0), .7 * u)); chroma = grab(cv2.GaussianBlur(np.hypot(lab[..., 1], lab[..., 2]), (0, 0), .7 * u))
        x, z = np.abs(P[..., 0]), P[..., 2]; w = ss(.30, .62, face) * hit; clean = (w > .5) & (z > 1.366) & (z < 1.385) & (x > .030) & (x < .050); l0, l1 = np.median(line[clean]), np.percentile(line[clean], 80); c0 = np.median(chroma[clean]); d = np.maximum(line - max(l1, 1.15 * l0), 0) / .30 + .9 * np.clip((c0 * .90 - chroma) / c0, 0, .5); tot = tot + d * w; wt = wt + w
    k = a[1] - a[0]; P, ring, tot, wt = P[:k], ring[:k], tot[:k], wt[:k]; d = np.clip(tot / wt, 0, 1.3); see = np.clip(wt, 0, 1); mir = d[:, ::-1]; ms = see[:, ::-1]; d = (d * see * 1. + mir * ms * .45) / (see + .45 * ms + 1e-6); sig = 2.3 / .25; z_ = zone(P, ring); known = np.maximum(see, ms) * (z_ > .05); f = lambda s: (gaussian_filter(d * known, s), gaussian_filter(known.astype(float), s)); (a1, w1), (a2, w2) = f(sig), f(sig * 5); far = a2 / np.maximum(w2, 1e-4); q = np.clip(w1 / .35, 0, 1); d = q * a1 / np.maximum(w1, 1e-3) + (1 - q) * far * .85  # under the jaw, where no picture looks, it goes on as it was going
    return np.clip(d, 0, 1) * z_


def cut(kind):
    P, N, hit, ring = ground(); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; Z = zone(P, ring); front = ss(-.085, -.100, y); red = ss(1.5, .4, ring)
    tash = front * red * ss(.0315, .0245, x + .25 * np.maximum(1.341 - z, 0)) * ss(1.3560 - .10 * np.maximum(x - .010, 0), 1.3520 - .10 * np.maximum(x - .010, 0), z) * ss(1.3300, 1.3345, z + .20 * np.maximum(x - .021, 0)) * (.55 + .45 * ss(.0004, .0040, x))
    chin = front * red * ss(1.3275, 1.3215, z - .25 * np.maximum(x - .010, 0)) * ss(.0275, .0205, x) * ss(1.280, 1.290, z); link = front * red * ss(.0330, .0290, x) * ss(.0215, .0245, x) * ss(1.3470, 1.3420, z) * ss(1.310, 1.318, z)
    full = red * ss(-.004, .010, skin.beard(P)) * (.62 + .38 * ss(1.352, 1.325, z)); full = np.maximum.reduce([gaussian_filter(full, 6), tash, chin, link * .9]); return np.maximum(Z, front * red) * red * gaussian_filter(dict(shadow=.55 * full, goatee=np.maximum.reduce([tash, chin, link]), moustache=tash, full=full)[kind], 5)


def main():
    L, n = hairs(); cv2.imwrite(TO + "/beard-hairs.png", np.vstack([a for a in L[::-1]])[::-1], [9, 9]); tiles = []
    for k in OWN + CUTS:
        f = os.path.join(skin.WORK, f"beard-{k}.npy")
        import place
        if k in OWN and not place.solved(k): tiles.append(cut("shadow")); print(k, "is not solved yet: the plain map stands in"); continue
        if k in OWN and "fresh" in sys.argv or not os.path.exists(f): np.save(f, (grown(k) if k in OWN else cut(k)).astype("f"))
        tiles.append(np.load(f)); t = tiles[-1]; print("%-10s covers %4.1f%%, thickest %.2f" % (k, 100 * (t > .1).mean(), t.max()))
    cv2.imwrite(TO + "/beard-maps.png", (np.clip(np.vstack([cv2.resize(t.astype("f4"), (MW, MH), interpolation=cv2.INTER_AREA) for t in tiles[::-1]]), 0, 1) * 255).astype("u1")[::-1]); print("BEARD", n, "hairs,", round(sum(os.path.getsize(f"{TO}/beard-{q}.png") for q in ("hairs", "maps")) / 1e6, 2), "MB"); return L, tiles


WORN = {"none": ("shadow", .14, 0.), "stubble": ("shadow", 1., .10), "moustache": ("moustache", .95, .8), "goatee": ("goatee", .92, .7), "short_beard": ("full", .95, .8), "full_beard": ("full", 1., 1.)}
CAST = {"bank": ("bank", 1., .25), "lek": ("lek", 1., .12), "ton": ("ton", 1., .10), "theo": ("theo", 1., .75)}


def worn(n, p):
    """what somebody has on their chin when we meet them: (map, how much, how long, how grey). Only a starting point: the game may change any of it at any time"""
    if p["gender"] == "woman" and p["beard"] == "none": return [0, 0, 0, 0]
    k, much, long_ = CAST.get(n) or WORN[p["beard"]]
    if n not in CAST and p["beard"] == "stubble": r = np.random.default_rng(sum(map(ord, n)) * 7); k = ("bank", "lek", "shadow", "ton")[int(r.integers(4))]; much = float(r.uniform(.6, 1.)); long_ = float(r.uniform(.05, .35))
    return [(OWN + CUTS).index(k), round(much, 2), round(long_, 2), round(float(np.clip((p["age"] - 42) / 30, 0, .8)), 2)]


if __name__ == "__main__":
    L, T = main()
    if "show" in sys.argv: cv2.imwrite(sys.argv[sys.argv.index("show") + 1], np.vstack([np.hstack([(cv2.resize(t.astype("f4"), (384, 192))[::-1] * 255).astype("u1") for t in T[i:i + 4]]) for i in (0, 4)] + [cv2.resize(255 - L[0][::-1, :, 2], (1536, 768))]))
