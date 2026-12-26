"""Rebuild the cut-out of every turned head (packs/<who>/turn.webp and its depth) from the picture it was made from.

The old cut-out lost the far side of the face: its depth ran away there, and the matte was cut from the depth. The pictures
themselves are whole. Here the old pack is only used to find the framing; the matte comes from the picture (person against a
plain dark studio), the neck ends in the same soft rounded cut as the front-on faces, and the lost depth is rounded off from
the good side. Nothing is generated.

    pipeline/.venv/Scripts/python.exe pipeline/turned_heads.py [--preview sheet.png]
"""
from __future__ import annotations

import argparse
import shutil
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from clean_busts import BACKUP, CHIN, JAW_L, JAW_R, PACKS, PEOPLE, ROOT, TOP, largest

SRC = ROOT.parent / "generated" / "portraits"


def framed(src: np.ndarray, pack: np.ndarray, good: np.ndarray) -> np.ndarray:
    """The picture in the pack's own framing: a scale and a shift, found on the side of the head that came out whole."""
    best = None
    n = pack.shape[0]
    ys, xs = np.where(good)
    y0, y1, x0, x1 = ys.min() + 8, int(np.percentile(ys, 80)), int(np.percentile(xs, 25)), xs.max() - 6
    tpl = pack[y0:y1, x0:x1]
    for s in np.arange(0.24, 0.62, 0.004):
        im = cv2.resize(src, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        if im.shape[0] < tpl.shape[0] or im.shape[1] < tpl.shape[1]:
            continue
        _, v, _, at = cv2.minMaxLoc(cv2.matchTemplate(im, tpl, cv2.TM_CCOEFF_NORMED))
        if best is None or v > best[0]:
            best = (v, s, at[0] - x0, at[1] - y0)
    v, s, dx, dy = best
    print(f"  match {v:.3f} scale {s:.3f}")
    if v < 0.85:
        raise SystemExit("framing not found")
    M = np.array([[s, 0, -dx], [0, s, -dy]], np.float32)
    big = cv2.warpAffine(cv2.GaussianBlur(src, (0, 0), 0.35 / s), M, (n, n), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return big


def head(face, who: str) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    bk = BACKUP / who
    old = np.array(Image.open((bk if (bk / "turn.webp").exists() else PACKS / who) / "turn.webp"))
    dep = np.array(Image.open((bk if (bk / "turn.depth.webp").exists() else PACKS / who) / "turn.depth.webp").convert("L")).astype(np.float32)
    a0 = old[..., 3] / 255.0
    src = np.array(Image.open(SRC / who / "turn.png").convert("L"))
    lum = framed(src, old[..., 0], a0 > 0.9)
    n = lum.shape[0]
    # the person: what the old cut-out kept, and anything brighter than the studio joined to it, with holes filled
    bg = np.percentile(lum[: n // 8], 40)
    lit = cv2.GaussianBlur(lum.astype(np.float32), (0, 0), 1.2) > bg + 16
    m = ((a0 > 0.5) | lit).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    m = cv2.drawContours(np.zeros_like(m), [max(cs, key=cv2.contourArea)], -1, 1, -1)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    soft = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.3)
    # the same light as the rest of the pack: the curve that takes this picture's greys to the old cut-out's, on the good side
    g = cv2.erode((a0 > 0.9).astype(np.uint8), np.ones((9, 9))) > 0
    q = np.linspace(0, 100, 60)
    toned = np.interp(lum.astype(np.float32), np.maximum.accumulate(np.percentile(lum[g], q) + q * 1e-4), np.percentile(old[..., 0][g], q)).astype(np.float32)
    # the neck
    rgb = np.ascontiguousarray(np.repeat(lum[..., None], 3, 2))
    res = face.lm.detect(face.mp.Image(image_format=face.mp.ImageFormat.SRGB, data=cv2.resize(rgb, (768, 768), interpolation=cv2.INTER_CUBIC)))
    p = np.array([[q.x * n, q.y * n] for q in res.face_landmarks[0]])
    fh, jaw = p[CHIN][1] - p[TOP][1], abs(p[JAW_R][0] - p[JAW_L][0])
    ys, xs = np.mgrid[0:n, 0:n].astype(np.float32)
    # turned: the neck sits behind the chin, on the side the face looks away from
    away = np.sign((p[JAW_L][0] + p[JAW_R][0]) / 2 - p[1][0]) or 1
    cx = p[CHIN][0] + away * 0.24 * jaw
    half = 0.42 * jaw
    d = np.abs(xs - cx)
    bottom = p[CHIN][1] + 0.17 * fh - 0.03 * fh * np.minimum(d / half, 1) ** 2
    side = max(p[JAW_L][1], p[JAW_R][1]) + 0.1 * fh
    k = np.clip((d - half) / (0.22 * jaw), 0, 1)
    k = k * k * (3 - 2 * k)
    edge = bottom * (1 - k) + side * k
    # a pale collar beside the shaded neck would be left as loose specks: below the mouth, off the face, only skin in shadow stays
    skin = np.median(toned[int(p[1][1]) : int(p[CHIN][1]), int(min(p[1][0], cx)) : int(max(p[1][0], cx)) + 1])
    hull = cv2.fillConvexPoly(np.zeros((n, n), np.uint8), cv2.convexHull(p[:468].astype(np.int32)), 1)
    collar = ((ys > p[14][1]) & (cv2.dilate(hull, np.ones((5, 5))) == 0) & (toned > 0.8 * skin)).astype(np.uint8)
    soft = soft * (1 - cv2.GaussianBlur(cv2.dilate(collar, np.ones((9, 9))).astype(np.float32), (0, 0), 1.5))
    # the neck fades out over a hand's breadth in one smooth curve, whatever the collar was like
    fade = np.clip((edge - ys) / 5 + 0.5, 0, 1)
    under = np.clip((ys - (p[CHIN][1] - 0.02 * fh)) / (0.17 * fh), 0, 1)
    off = cv2.GaussianBlur(cv2.dilate(hull, np.ones((3, 3))).astype(np.float32), (0, 0), 3)
    low = cv2.GaussianBlur(soft * fade, (0, 0), 6) * (1 - under) ** 1.3
    below = np.clip((ys - p[14][1]) / (0.12 * fh), 0, 1) * (1 - off)
    alpha = largest(soft * fade * (1 - below) + np.minimum(low, soft * fade) * below)
    # depth: keep the good side; the lost side falls away from its edge as a cheek does
    lost = (cv2.erode((a0 > 0.9).astype(np.uint8), np.ones((7, 7))) == 0) & (alpha > 0.02)
    keep = (~lost) & (a0 > 0.9)
    small = cv2.inpaint(np.where(keep, dep, 0).astype(np.uint8), (~keep).astype(np.uint8), 5, cv2.INPAINT_TELEA).astype(np.float32)
    far = cv2.distanceTransform((~keep).astype(np.uint8), cv2.DIST_L2, 5)
    round_off = np.where(lost, 26 * np.clip(far / 34, 0, 1.4) ** 1.7, 0)
    depth = cv2.GaussianBlur(small - round_off, (0, 0), 1.6)
    depth = np.where(keep & (far == 0) & (cv2.erode(keep.astype(np.uint8), np.ones((5, 5))) > 0), dep, depth)
    return toned, alpha, np.clip(depth, 0, 255), old


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--who", default=",".join(PEOPLE))
    ap.add_argument("--preview")
    a = ap.parse_args()
    from phi_depth import Face

    face = Face()
    rows = []
    for who in a.who.split(","):
        print(who)
        lum, alpha, depth, old = head(face, who)
        if a.preview:
            rows.append(np.hstack([old[..., 0] * (old[..., 3] / 255), lum * alpha, alpha * 255, depth]))
            continue
        for f in ("turn.webp", "turn.depth.webp"):
            if not (BACKUP / who / f).exists():
                (BACKUP / who).mkdir(parents=True, exist_ok=True)
                shutil.copy2(PACKS / who / f, BACKUP / who / f)
        L = Image.fromarray(lum.astype(np.uint8))
        Image.merge("RGBA", (L, L, L, Image.fromarray(np.round(alpha * 255).astype(np.uint8)))).save(PACKS / who / "turn.webp", "WEBP", quality=92, method=6, alpha_quality=100, exact=True)
        Image.fromarray(np.round(depth).astype(np.uint8)).save(PACKS / who / "turn.depth.webp", "WEBP", lossless=True, quality=100, method=6)
    if a.preview:
        Image.fromarray(np.vstack(rows).astype(np.uint8)).save(a.preview)


if __name__ == "__main__":
    main()
