"""What lets a portrait move without a jump, made from the portraits themselves (nothing is generated).

    pipeline/.venv/Scripts/python.exe pipeline/phi2/portrait_moves.py mend [who,who]   # whole outlines, the one broken cut-out, the turned heads' depth
    pipeline/.venv/Scripts/python.exe pipeline/phi2/portrait_moves.py necks [who,who]  # after mend: necks that fade out softly
    pipeline/.venv/Scripts/python.exe pipeline/phi2/portrait_moves.py moves    # packs/<who>/moves.png for everyone

`moves.png` is a strip of 64 px tiles. The first five say, for each point of the neutral face, where that same point is in the
closed, puzzled, sad, smile and turned pictures (red across, green down, 128 is "same place", times the range in the manifest;
the row below holds the finer half of each number). The last tile is the eyes, for the blink: see eyes().
"""
from __future__ import annotations

import json
import shutil
import sys
import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.interpolate import RBFInterpolator

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from clean_busts import CHIN, PACKS, PEOPLE, TOP, landmarks  # noqa: E402

KEEP = ROOT / "work/moves-before"
SRC = ROOT.parent / "generated/portraits"
WHO = sys.argv[2].split(",") if len(sys.argv) > 2 else PEOPLE
EXPR = ["closed", "puzzled", "sad", "smile", "turn"]
N, G = 256, 64
UP = {"r": [246, 161, 160, 159, 158, 157, 173], "l": [466, 388, 387, 386, 385, 384, 398]}
LOW = {"r": [7, 163, 144, 145, 153, 154, 155], "l": [249, 390, 373, 374, 380, 381, 382]}
ENDS = {"r": [33, 133], "l": [263, 362]}
IRIS = list(range(468, 478))


def first(who: str, name: str) -> Path:
    """The picture as it was before this script ever touched it, so a re-run starts from the same place."""
    return KEEP / who / name if (KEEP / who / name).exists() else PACKS / who / name


def read(who: str, e: str, orig: bool = False) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    at = (lambda n: first(who, n)) if orig else (lambda n: PACKS / who / n)
    im = np.array(Image.open(at(f"{e}.webp")).convert("RGBA"))
    return im[..., 0], im[..., 3].astype(np.float32) / 255, np.array(Image.open(at(f"{e}.depth.webp")).convert("L")).astype(np.float32)


def save(who: str, e: str, lum=None, alpha=None, depth=None) -> None:
    for name in (f"{e}.webp", f"{e}.depth.webp"):
        if not (KEEP / who / name).exists():
            (KEEP / who).mkdir(parents=True, exist_ok=True)
            shutil.copy2(PACKS / who / name, KEEP / who / name)
    b = lambda q: np.clip(np.round(q), 0, 255).astype(np.uint8)
    if lum is not None:
        put(Image.fromarray(np.dstack([b(lum)] * 3 + [b(alpha * 255)]), "RGBA"), PACKS / who / f"{e}.webp", quality=94, method=6, alpha_quality=100, exact=True)
    if depth is not None:
        put(Image.fromarray(b(depth)), PACKS / who / f"{e}.depth.webp", lossless=True, method=6)


def put(im: Image.Image, to: Path, **how) -> None:
    """Save, waiting out a program (the dev server) that has the file open for a moment."""
    for i in range(20):
        try:
            return im.save(to, **how)
        except OSError:
            if i == 19:
                raise
            time.sleep(0.4)


def outline(a: np.ndarray, y0: float, y1: float, k: int = 9) -> list[tuple[float, float, float]]:
    """(height 0..1, left edge, right edge) of the head between two rows."""
    out = []
    for h in np.linspace(0, 1, k):
        row = np.where(a[int(np.clip(round(y0 + h * (y1 - y0)), 0, N - 1))] > 0.5)[0]
        if len(row) > 8:
            out.append((h, float(row[0]), float(row[-1])))
    return out


def field(pn: np.ndarray, pe: np.ndarray, an: np.ndarray, ae: np.ndarray, turned: bool) -> np.ndarray:
    """Where each point of the neutral picture is in the other one, as an offset in pixels, on a G x G grid."""
    use = [i for i in range(0, 468)]
    src, dst = [pn[use]], [pe[use]]
    if turned:  # the outline of the head turns with it: the ear that comes round, the far cheek that goes
        for lo, hi in [(lambda p: 0.06 * N, lambda p: p[TOP][1]), (lambda p: p[TOP][1], lambda p: p[CHIN][1])]:
            for (h, l0, r0), (_, l1, r1) in zip(outline(an, lo(pn), hi(pn), 6), outline(ae, lo(pe), hi(pe), 6)):
                y0, y1 = lo(pn) + h * (hi(pn) - lo(pn)), lo(pe) + h * (hi(pe) - lo(pe))
                src.append(np.array([[l0, y0], [r0, y0]])), dst.append(np.array([[l1, y1], [r1, y1]]))
    ring = np.array([[x, y] for x in np.linspace(0, N, 7) for y in np.linspace(0, N, 7) if x in (0, N) or y in (0, N)])
    src.append(ring), dst.append(ring)
    s, d = np.concatenate(src), np.concatenate(dst)
    g = (np.mgrid[0:G, 0:G].reshape(2, -1).T[:, ::-1] + 0.5) * N / G
    f = RBFInterpolator(s, d - s, smoothing=3.0 if turned else 1.0, kernel="thin_plate_spline")(g).reshape(G, G, 2)
    f = cv2.GaussianBlur(f.astype(np.float32), (0, 0), 1.0)
    if turned:  # outward from the nose no point may cross over its neighbour, or the far cheek shows twice
        c, st = int(pn[4][0] / N * G), N / G
        x = f[..., 0] + (np.arange(G)[None] + 0.5) * st
        for i in range(c + 1, G):
            x[:, i] = np.clip(x[:, i], x[:, i - 1] + 0.45 * st, x[:, i - 1] + 1.9 * st)
        for i in range(c - 1, -1, -1):
            x[:, i] = np.clip(x[:, i], x[:, i + 1] - 1.9 * st, x[:, i + 1] - 0.45 * st)
        y = f[..., 1] + (np.arange(G)[:, None] + 0.5) * st  # and none over the one below it: the neck stays under the chin
        r = int(pn[4][1] / N * G)
        for i in range(r + 1, G):
            y[i] = np.clip(y[i], y[i - 1] + 0.5 * st, y[i - 1] + 1.7 * st)
        for i in range(r - 1, -1, -1):
            y[i] = np.clip(y[i], y[i + 1] - 1.7 * st, y[i + 1] - 0.5 * st)
        f[..., 1] = y - (np.arange(G)[:, None] + 0.5) * st
        f[..., 0] = x - (np.arange(G)[None] + 0.5) * st
        f = cv2.GaussianBlur(f, (0, 0), 1.6)
    return f


def lookup(q: np.ndarray, f: np.ndarray) -> np.ndarray:
    """The other picture seen from the neutral one's points."""
    big = cv2.resize(f.astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC)
    ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
    return cv2.remap(q.astype(np.float32), xs + big[..., 0], ys + big[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def eyes(p: np.ndarray, shut: np.ndarray) -> np.ndarray:
    """Tile for the blink: where it may touch the picture; how far down the lid's path each point is (0 the open lid, 1 where the
    lashes rest when shut, over 1.5); and how long that path is (times 4 over the picture's height). `shut` is the closed lid's
    edge, in the neutral picture's place."""
    ys, xs = (np.mgrid[0:G, 0:G].astype(np.float32) + 0.5) * N / G
    big = 8
    mask, down, long = np.zeros((G * big, G * big), np.float32), np.zeros((G, G), np.float32), np.zeros((G, G), np.float32)
    for s in "rl":
        a, b = p[ENDS[s][0]], p[ENDS[s][1]]
        w = np.hypot(*(b - a))
        up, low = p[UP[s]], p[LOW[s]]
        pts = np.concatenate([up + [0, -0.2 * w], low + [0, 0.12 * w], [a + (a - b) * 0.1, b + (b - a) * 0.08]])
        cv2.fillConvexPoly(mask, cv2.convexHull((pts * G * big / N).astype(np.int32)), 1.0)
        o = np.argsort(up[:, 0])
        top = np.interp(xs, up[o, 0], up[o, 1]) - 0.03 * w
        q = shut[s]
        o = np.argsort(q[:, 0])
        bot = np.maximum(np.interp(xs, q[o, 0], q[o, 1]), top + 0.05 * w)
        near = np.abs(xs - (a[0] + b[0]) / 2) < 0.8 * w
        down = np.where(near, np.clip((ys - top) / (bot - top), 0, 1.5) / 1.5, down)
        long = np.where(near, np.clip((bot - top) / N * 4, 0, 1), long)
    m = cv2.resize(cv2.GaussianBlur(mask, (0, 0), 9), (G, G), interpolation=cv2.INTER_AREA)
    return np.dstack([m, down, long])


def crown(a: np.ndarray, p: np.ndarray) -> np.ndarray:
    """The outline of the head with no scooped top, no horns and no nicks: smooth all round, rounded over the crown."""
    m = cv2.resize(a, (N * 4, N * 4), interpolation=cv2.INTER_CUBIC) > 0.5
    m = np.pad(m.astype(np.uint8), 80)
    disc = lambda k: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    m = cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_OPEN, disc(61)), cv2.MORPH_CLOSE, disc(41))
    brow = int((p[105][1] * 0.55 + p[TOP][1] * 0.45) * 4) + 80
    ys, xs = np.where(m[:brow] > 0)
    hull = cv2.fillConvexPoly(np.zeros_like(m), cv2.convexHull(np.stack([xs, ys], 1).astype(np.int32)), 1)
    # a dome over the flat: as wide as the head at the brow line, as high as a head is
    x0, x1 = xs.min(), xs.max()
    top = max(8, min(ys.min() - 80, int(p[TOP][1] * 4)) - 14) + 80
    dome = cv2.ellipse(np.zeros_like(m), (int((x0 + x1) / 2), brow), (int((x1 - x0) / 2), brow - top), 0, 180, 360, 1, -1)
    m = np.maximum(m, np.maximum(hull, dome))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, disc(41))
    s = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 9)
    s = cv2.GaussianBlur((s > 0.5).astype(np.float32), (0, 0), 5)[80:-80, 80:-80]
    return cv2.resize(s, (N, N), interpolation=cv2.INTER_AREA)


def refill(lum: np.ndarray, a: np.ndarray, src: np.ndarray, chin: float, whole: bool = True) -> np.ndarray:
    """The pack's own picture, with the original photo-like picture (same tones) wherever the old cut-out had taken something away."""
    ok = cv2.erode((a > 0.95).astype(np.uint8), np.ones((9, 9))) > 0
    q = np.linspace(0, 100, 60)
    toned = np.interp(src.astype(np.float32), np.maximum.accumulate(np.percentile(src[ok], q) + q * 1e-4), np.percentile(lum[ok], q))
    # what lies outside the old outline is hair or the wall behind it: hair is dark, so a light wall is not let in
    far = cv2.distanceTransform((a < 0.5).astype(np.uint8), cv2.DIST_L2, 5)
    if whole:
        toned = np.minimum(toned, np.maximum(np.where(far > 0, 90 - 26 * far, 255), 14))
    lost = np.where(a > 0.98, 0, 1).astype(np.float32)
    lost = np.maximum(cv2.GaussianBlur(cv2.dilate(lost, np.ones((5, 5))), (0, 0), 2.5), lost)
    # below the chin is the collar: nothing is brought back there
    ys = np.mgrid[0:N, 0:N][0]
    lost = lost * np.clip((chin + 2 - ys) / 10, 0, 1)
    return (lum * (1 - lost) + toned * lost).astype(np.float32)


def fit(src: np.ndarray, lum: np.ndarray, good: np.ndarray) -> np.ndarray:
    from turned_heads import framed

    if np.where(good)[1].max() > N - 10 or not good[:, N // 2 :].any():
        return framed(src, lum, good)
    return framed(src, lum, good)


def grid_inverse(f: np.ndarray) -> np.ndarray:
    """From a field "neutral point -> other point" (px, N x N) to "other point -> neutral point"."""
    ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
    pts = np.stack([(xs + f[..., 0]).ravel(), (ys + f[..., 1]).ravel()], 1)[::3]
    val = -f.reshape(-1, 2)[::3]
    from scipy.interpolate import griddata

    lin = griddata(pts, val, (xs, ys), method="linear")
    near = griddata(pts, val, (xs, ys), method="nearest")
    return cv2.GaussianBlur(np.where(np.isnan(lin), near, lin).astype(np.float32), (0, 0), 1.2)


def neckless(a: np.ndarray, p: np.ndarray) -> np.ndarray:
    """A turned head's matte with the neck let go along the jaw. The pictures were cut out with half a neck, ragged in front, and as a
    head turned back to the front that tore a dark bite under the chin; now the front picture's whole neck simply fades in or out."""
    hull = cv2.fillConvexPoly(np.zeros((N, N), np.uint8), cv2.convexHull(np.round(p[:468] * 16).astype(np.int32)), 1, cv2.LINE_8, 4)
    d = cv2.distanceTransform(1 - hull, cv2.DIST_L2, 5)
    s = lambda q, lo, hi: (lambda k: k * k * (3 - 2 * k))(np.clip((q - lo) / (hi - lo), 0, 1))
    ys = np.mgrid[0:N, 0:N][0].astype(np.float32)
    under = s(ys, p[CHIN][1] - 0.13 * N, p[CHIN][1] - 0.03 * N)
    return a * (1 - under * s(d, 1.0, 0.06 * N))


# half the width of the throat that shows, and how far above the chin it begins, in jaw widths: a pale collar stands close to his
COLLAR = {"ton": (0.36, 0.44)}


def soft_neck(l: np.ndarray, a: np.ndarray, src: np.ndarray, p: np.ndarray, wide: float = 0.46, top: float = 0.3, turned: bool = False) -> tuple[np.ndarray, np.ndarray]:
    """A front-on picture whose neck is a neck: the photo's own throat, carried on down past the old cut and going into the dark by itself,
    so there is no line across it and no corner beside it. Face, jaw, ears and hair are not touched."""
    ok = cv2.erode((a > 0.95).astype(np.uint8), np.ones((9, 9))) > 0
    q = np.linspace(0, 100, 60)
    photo = fit(src, l.astype(np.uint8), ok)
    photo = np.interp(photo.astype(np.float32), np.maximum.accumulate(np.percentile(photo[ok], q) + q * 1e-4), np.percentile(l[ok], q)).astype(np.float32)
    hull = cv2.fillConvexPoly(np.zeros((N, N), np.uint8), cv2.convexHull(np.round(p[:468] * 16).astype(np.int32)), 1, cv2.LINE_8, 4)
    d = cv2.distanceTransform(1 - hull, cv2.DIST_L2, 5)
    s = lambda v, lo, hi: (lambda k: k * k * k * (k * (k * 6 - 15) + 10))(np.clip((v - lo) / (hi - lo), 0, 1))
    ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
    cx, cy = p[CHIN]
    jaw = abs(p[397][0] - p[172][0])
    if turned:  # the chin whole again (the old cut had bitten two notches out of it), and the neck stands behind the chin, on the side the face looks away from
        a = np.maximum(a, cv2.GaussianBlur(hull.astype(np.float32), (0, 0), 0.7) * s(ys, cy - 0.3 * jaw, cy - 0.2 * jaw))
        cx += 0.34 * jaw * (np.sign((p[172][0] + p[397][0]) / 2 - p[1][0]) or 1)
    dx = np.abs(xs - cx) / jaw
    here = s(ys, cy - top * jaw, cy - (top - 0.18) * jaw) * s(d, 0.0, 2.0 if turned else 4.0) * (1 - s(dx, 0.62, 0.72))  # under the jaw and between its corners
    down = (ys - cy) / (N - 4 - cy) + 0.9 * dx**2  # rounded: it goes sooner at the sides
    # the app cuts a thin matte off short and shades by light, so it is the light that goes; the matte ends where there is none left
    light = (1 - s(dx, wide - 0.1, wide + 0.12)) * (1 - s(down, 0.0, 1.25))
    neck = 1 - s(dx, wide + 0.1, wide + 0.2)
    calm = np.minimum(photo, cv2.GaussianBlur(cv2.morphologyEx(photo, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))), (0, 0), 1.5) + 8)
    was = cv2.GaussianBlur(cv2.erode((a > 0.95).astype(np.float32), np.ones((9, 9))), (0, 0), 2)  # her own shading under the chin stays
    calm = l * was + calm * (1 - was)
    return l * (1 - here) + calm * light * here, a * (1 - here) + neck * here


def necks() -> None:
    """The soft neck, for `who` (Ton and Fah unless named), from the pictures as mend() left them (kept in work/necks-before)."""
    from phi_depth import Face

    face, keep = Face(), ROOT / "work/necks-before"
    for who in WHO if len(sys.argv) > 2 else ["ton", "fah"]:
        for e in ["neutral", "smile", "puzzled", "sad", "closed", "turn"]:
            to, was = PACKS / who / f"{e}.webp", keep / who / f"{e}.webp"
            if not was.exists():
                was.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(to, was)
            im = np.array(Image.open(was).convert("RGBA"))
            src = np.array(Image.open(SRC / who / f"{e}.png").convert("L"))
            l, a = soft_neck(im[..., 0].astype(np.float32), im[..., 3].astype(np.float32) / 255, src, landmarks(face, im[..., 0]), *COLLAR.get(who, (0.46, 0.3)), e == "turn")
            b = lambda v: np.clip(np.round(v), 0, 255).astype(np.uint8)
            put(Image.fromarray(np.dstack([b(l)] * 3 + [b(a * 255)]), "RGBA"), to, quality=94, method=6, alpha_quality=100, exact=True)
            # the depth of the throat carries on level past the old cut: a step there would show as a bright rim
            if e == "turn":  # its depth was made with a neck
                continue
            to, was = PACKS / who / f"{e}.depth.webp", keep / who / f"{e}.depth.webp"
            if not was.exists():
                shutil.copy2(to, was)
            d = np.array(Image.open(was).convert("L")).astype(np.float32)
            core = cv2.erode((im[..., 3] > 240).astype(np.uint8), np.ones((9, 9)))
            _, lab = cv2.distanceTransformWithLabels(1 - core, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
            at = np.zeros(lab.max() + 1, np.float32)
            at[lab[core > 0]] = d[core > 0]
            chin = landmarks(face, im[..., 0])[CHIN][1]
            k = cv2.GaussianBlur(core.astype(np.float32), (0, 0), 2)
            k = 1 - (1 - k) * np.clip((np.mgrid[0:N, 0:N][0] - chin + 6) / 10, 0, 1)
            d = d * k + cv2.GaussianBlur(at[lab], (0, 0), 4) * (1 - k)
            put(Image.fromarray(b(d)), to, lossless=True, method=6)
        print(who, "neck")


def mend(turn_only: bool = False) -> None:
    from phi_depth import Face

    face = Face()
    scale = json.loads((PACKS / "manifest.json").read_text(encoding="utf-8"))["people"]
    ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
    big = lambda f: cv2.resize(f.astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC)
    for who in WHO:
        nl0, na0, nd = read(who, "neutral", True)
        pn = landmarks(face, nl0)
        na = crown(na0, pn)
        # the neck keeps the soft end it had
        low = np.clip((ys - pn[CHIN][1] + 14) / 10, 0, 1)
        na = na * (1 - low) + na0 * low
        # past the outline the depth carries on level from the edge
        core = cv2.erode((na0 > 0.9).astype(np.uint8), np.ones((9, 9)))
        _, lab = cv2.distanceTransformWithLabels(1 - core, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        at = np.zeros(lab.max() + 1, np.float32)
        at[lab[core > 0]] = nd[core > 0]
        flat = cv2.GaussianBlur(at[lab], (0, 0), 3)
        k = cv2.GaussianBlur(core.astype(np.float32), (0, 0), 1.5)
        nd2 = nd * k + flat * (1 - k)
        for e in [] if turn_only else ["neutral", "smile", "puzzled", "sad", "closed"]:
            l, a, d = read(who, e, True)
            src = np.array(Image.open(SRC / who / f"{e}.png").convert("L"))
            flip = (who, e) == ("ploy", "puzzled")  # the framing is found on the side that is whole
            good = (a > 0.9) & ((xs < 125) if flip else True)
            chin = landmarks(face, l)[CHIN][1]
            lum = refill(l, a, fit(src[:, ::-1].copy(), l[:, ::-1].copy(), good[:, ::-1])[:, ::-1] if flip else fit(src, l, good), chin, not flip)
            # a collar or a chain catching the light at the cut of the neck reads as a scratch
            calm = cv2.GaussianBlur(cv2.morphologyEx(lum, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))), (0, 0), 1.5)
            under = np.clip((ys - chin - 2 + 0.0016 * (xs - N / 2) ** 2) / 6, 0, 1)
            lum = np.minimum(lum, calm + 8) * under + lum * (1 - under)
            p = landmarks(face, np.clip(lum, 0, 255).astype(np.uint8))
            back = big(field(p, pn, na, na, False))
            al, dn = (lookup(na, back), lookup(nd2, back)) if e != "neutral" else (na, nd2)
            low = np.clip((ys - chin + 4) / 10, 0, 1)  # the neck: never more than its own cut-out held
            al = np.minimum(al, a * low + (1 - low))
            own = cv2.erode(((a > 0.9) & (np.abs(d - dn) < 26)).astype(np.uint8), np.ones((9, 9))).astype(np.float32)
            own = cv2.GaussianBlur(own, (0, 0), 4) if not flip else own * 0
            save(who, e, lum, al, d * own + cv2.GaussianBlur(dn, (0, 0), 1.2) * (1 - own))
        # the turned head's depth: her or his own front-on depth, turned. One clean surface, no patched creases
        l, a, old = read(who, "turn", True)
        p = landmarks(face, l)
        inv = grid_inverse(big(field(pn, p, na, a, True)))
        z = (cv2.remap(nd2, xs + inv[..., 0], ys + inv[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) / 255 - 0.5) * scale[who]["depth"]["scale"]
        x0 = ((xs + inv[..., 0]) / N - 0.5) * 2
        ins = cv2.erode((a > 0.95).astype(np.uint8), np.ones((15, 15))) > 0
        best = None
        for yaw in np.arange(-0.6, 0.61, 0.05):
            q = (-x0 * np.sin(yaw) + z * np.cos(yaw)) / scale[who]["depth"]["scale"] * 255
            q = q + np.median((old - q)[ins])
            err = float(np.median(np.abs(q - old)[ins]))
            if best is None or err < best[0]:
                best = (err, yaw, q)
        err, yaw, q = best
        q = cv2.GaussianBlur(q.astype(np.float32), (0, 0), 2.2)
        print(f"{who}: turned depth at {yaw:.2f} rad, {err:.1f} levels from the old one")
        # the studio wall that came along round the hair: it goes into the dark towards the edge; skin (an ear at the edge) stays
        far = cv2.GaussianBlur(cv2.distanceTransform((a > 0.5).astype(np.uint8), cv2.DIST_L2, 5), (0, 0), 1.5)
        hull = cv2.fillConvexPoly(np.zeros((N, N), np.uint8), cv2.convexHull(np.round(p[:468]).astype(np.int32)), 1)
        wall = np.clip((14 - far) / 8, 0, 1) * np.clip((125 - cv2.GaussianBlur(l.astype(np.float32), (0, 0), 1.2)) / 25, 0, 1) * (1 - cv2.GaussianBlur(hull.astype(np.float32), (0, 0), 2))
        save(who, "turn", lum=l * (1 - 0.85 * wall), alpha=neckless(a, p), depth=q)


def moves() -> None:
    from phi_depth import Face

    face = Face()
    mp = PACKS / "manifest.json"
    m = json.loads(mp.read_text(encoding="utf-8"))
    for who in PEOPLE:
        nl, na, _ = read(who, "neutral")
        pn = landmarks(face, nl)
        fs, pc = [], None
        for e in EXPR:
            l, a, _ = read(who, e)
            if e == "turn":  # the outline of the whole head, neck and all
                a = read(who, e, True)[1]
            p = landmarks(face, l)
            if e == "closed":  # a blink lines up on the face round the eyes; the lids themselves are what changes
                pc = p.copy()
                lids = [i for s in "rl" for i in UP[s] + LOW[s]]
                q, r = np.delete(np.arange(468), lids), p
                f0 = RBFInterpolator(pn[q], r[q] - pn[q], smoothing=2.0)(pn[lids])
                p = p.copy()
                moved = f0
                p[lids] = pn[lids] + f0
            f = field(pn, p, na, a, e == "turn")
            fs.append(f)
            seen, was = lookup(l, f), l.astype(np.float32)
            print(f"{who} {e}: moves up to {np.abs(f).max():.1f} px")
        rng = [float(np.abs(f).max() / N * 1.02) for f in fs]
        strip = np.full((G * 2, G * 6, 3), 128, np.uint8)
        for i, f in enumerate(fs):
            v = np.clip(128 + f / N / rng[i] * 127, 0, 255.99)
            strip[:G, i * G : (i + 1) * G, :2] = np.floor(v)
            strip[G:, i * G : (i + 1) * G, :2] = np.floor((v - np.floor(v)) * 256)
        shut = {s: pc[UP[s]] - moved[[lids.index(i) for i in UP[s]]] for s in "rl"}
        strip[:G, 5 * G :] = np.round(eyes(pn, shut) * 255)
        put(Image.fromarray(strip), PACKS / who / "moves.png", optimize=True)
        m["people"][who]["moves"] = {"image": f"{who}/moves.png", "range": {e: round(r, 5) for e, r in zip(EXPR, rng)}}
    mp.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    {"mend": mend, "necks": necks, "turns": lambda: mend(True), "moves": moves}[sys.argv[1]]()
