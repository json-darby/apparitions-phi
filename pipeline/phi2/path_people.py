"""Small figures for the gaps of the footprint trail: a preview only, until the owner says yes. Made on this PC, for free, from
the full-length pictures already in generated/bodies (no new images). Nothing in the app reads these.

    python -m phi2.path_people [nok ploy ...]    -> pipeline/work/path-figures-preview/packs/<who>.webp + <who>.depth.webp
"""
from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import phi_depth as P  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SRC, OUT = ROOT / "generated/bodies", ROOT / "pipeline/work/path-figures-preview/packs"
TALL = 660  # twice the rows it is drawn in, or a little over, so no row lands between two pixels and flickers
CUT = 0.6  # how far down the body the picture goes
PEOPLE = {"nok": "greet", "ploy": "greet", "mai": "greet", "fah": "greet-jacket", "bank": "greet"}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    eng = None
    for who in sys.argv[1:] or list(PEOPLE):
        im = cv2.cvtColor(cv2.imread(str(SRC / who / f"{PEOPLE[who]}.png")), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
        h, w = im.shape[:2]
        kept = OUT.parent / f"{who}-{PEOPLE[who]}.npz"  # the matte and the depth take a minute each, the light a moment
        if not kept.exists():
            eng = eng or P.Engine()
            a = eng.matter.alpha(im, "portrait")
            n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.35).astype(np.uint8))
            a = a * cv2.dilate((lab == 1 + int(np.argmax(st[1:, 4]))).astype(np.uint8), np.ones((5, 5)))
            disp = eng.da.predict(im, weight=a)
            D = P.weighted_guided(disp.d, im, np.clip((a - 0.5) / 0.45, 0, 1) ** 2, 9, 2e-3)
            core = a > 0.6
            d2, d50, d98 = (float(np.percentile(D[core], q)) for q in (2, 50, 98))
            Z = P.push_pull(np.clip((D - d50) / max(d98 - d2, 1e-6), -0.75, 0.75).astype(np.float32), core.astype(np.float32))
            np.savez_compressed(kept, a=a.astype(np.float32), Z=Z.astype(np.float32))
        q = np.load(kept)
        a, Z = q["a"], q["Z"]
        Y = P.luma(im)
        r, b = im[..., 0], im[..., 2]
        skin = cv2.GaussianBlur((((r - b) > 0.09) & (Y > 0.16)).astype(np.float32), (0, 0), 2.5)
        lit = np.clip(Y, 0, 1)
        # Dark clothes are lifted until their folds are seen; white cloth is held under the skin. A face is thirty rows of dots here: it is
        # kept well short of white, and its brows, eyes, nose and mouth are deepened a little, or it is a blank oval
        cloth = 0.1 + 0.6 * np.power(lit, 0.62)
        cloth = cloth + 0.9 * (cloth - cv2.GaussianBlur(cloth, (0, 0), 5)) + 0.5 * (cloth - cv2.GaussianBlur(cloth, (0, 0), 1.6))
        ref = float(np.percentile(lit[(skin > 0.8) & (a > 0.9)], 85))
        tone = np.clip(lit / ref, 0, 1.1)
        near, wide = cv2.GaussianBlur(tone, (0, 0), 1.1), cv2.GaussianBlur(tone, (0, 0), 7)
        face = 0.82 * np.power(near, 0.9) + 0.45 * (near - wide)
        face = np.clip(face, 0.12, 0.92)
        # the head whole, hair line and all, so eyes and brows (not skin coloured) take the same light as the face round them
        ys, xs = np.nonzero(a > 0.5)
        top, tall = ys.min(), ys.max() - ys.min()
        head = np.zeros_like(skin)
        head[top : top + round(0.15 * tall)] = 1
        full = cv2.morphologyEx((skin > 0.5).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))).astype(np.float32)
        skin = np.maximum(skin, cv2.GaussianBlur(full * head, (0, 0), 1.5) * head)
        g = np.clip(face * skin + cloth * (1 - skin), 0, 1)
        ys, xs = np.nonzero(a > 0.5)
        pad = round(0.02 * (ys.max() - ys.min()))
        x0, y0, x1, y1 = xs.min() - pad, ys.min() - pad, xs.max() + 1 + pad, ys.max() + 1 + pad
        # down to the thigh, sinking into the fog: whole, their faces were too few dots to be anyone
        y1 = round(y0 + CUT * (y1 - y0))
        fog = np.clip((y1 - 2 - np.arange(h, dtype=np.float32)) / (0.34 * (y1 - y0)), 0, 1)[:, None]
        fog = fog * fog * (3 - 2 * fog)
        g, a = g * (0.15 + 0.85 * fog), a * np.clip(fog * 2.2, 0, 1)
        band = np.nonzero((a[y0:y1] > 0.3).any(0))[0]
        x0, x1 = int(band.min()) - pad, int(band.max()) + 1 + pad
        M = np.array([[1, 0, -x0], [0, 1, -y0]], np.float32)
        cw, ch = int(x1 - x0), int(y1 - y0)
        g, a = cv2.warpAffine(g, M, (cw, ch)), cv2.warpAffine(a, M, (cw, ch))
        Z = cv2.warpAffine(Z, M, (cw, ch), borderMode=cv2.BORDER_REPLICATE)
        k = min(1.0, TALL / ch)
        ow, oh = round(cw * k), round(ch * k)
        rgba, dimg = P.to_images(*(lambda g3, a3, z3: (g3, a3, 0.5 + z3 / 1.5))(*P.downsample(g, a, Z, ow, oh)))
        rgba.save(OUT / f"{who}.webp", quality=90, method=6)
        dimg.save(OUT / f"{who}.depth.webp", quality=85, method=6)
        print(f"{who}: {ow} x {oh}, aspect {ow / oh:.4f}, {sum((OUT / f).stat().st_size for f in (f'{who}.webp', f'{who}.depth.webp')) / 1024:.0f} kB", flush=True)


if __name__ == "__main__":
    main()
