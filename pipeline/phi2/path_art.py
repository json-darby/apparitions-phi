"""The street things that stand in the gaps of the footprint trail (Home, app/src/phi2/PathArt.tsx), ready for the dot renderer:
brightness + matte, and depth. Made from the object pictures already in generated/objects, on this PC, for free (BiRefNet and
Depth Anything). They are cut again from the 1024 px originals because packs/objects holds 256 px copies whose depth warp
leaves wedges out of them; these are 512 px, with more local contrast so the carving reads in few dots.

    python -m phi2.path_art              # every thing -> app/public/packs/path/<id>.webp + <id>.depth.webp
    python -m phi2.path_art tuktuk       # just one

Depth is stored as 0.5 = the middle of the thing, white = near; the app multiplies it by the thing's own depth (PathArt.tsx,
which also needs the aspect printed here).

Tried and left out, because they do not read in dots this small: the street clock (a lollipop), the map and arrow signs, the
hanging scale. The garland and the radio from the street photograph do read, and could stand on a later level.
"""

from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import phi_depth as P  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "generated/objects"
OUT = ROOT / "app/public/packs/path"
LONG = 512  # the longer side of what is stored

# foot: rows (0..1) over which it fades out at the bottom, for a thing the picture cuts off
THINGS: dict[str, dict] = {
    "tuktuk": {},
    "stall": {},
    "spirithouse": {},
    "temple": {"foot": (0.9, 1.0)},
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    eng = P.Engine()
    for name in sys.argv[1:] or list(THINGS):
        t = THINGS[name]
        im = cv2.cvtColor(cv2.imread(str(SRC / f"{name}.png")), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
        h, w = im.shape[:2]
        a = eng.matter.alpha(im, "general")
        # depth: near parts forward of the middle, smoothed along the picture's own edges
        disp = eng.da.predict(im, weight=a)
        conf = np.clip((a - 0.5) / 0.45, 0, 1) ** 2
        D = P.weighted_guided(disp.d, im, conf, max(3, round(min(h, w) / 90)), 2e-3)
        core = a > 0.6
        d2, d50, d98 = (float(np.percentile(D[core], q)) for q in (2, 50, 98))
        Z = np.clip((D - d50) / max(d98 - d2, 1e-6), -0.75, 0.75)
        Z = P.push_pull(Z.astype(np.float32), core.astype(np.float32))
        # one tonal shape for all of them, then local contrast and a crisp edge
        g = P.tone(P.luma(im), (a > 0.9).astype(np.float32), 1, 50, 99.5, 0.36, 1.0)
        c = cv2.createCLAHE(2.5, (6, 6)).apply((g * 255).astype(np.uint8)).astype(np.float32) / 255
        g = 0.5 * g + 0.5 * c
        g = np.clip(g + 0.9 * (g - cv2.GaussianBlur(g, (0, 0), max(h, w) / 90)), 0, 1)
        # crop to the thing, with a margin the renderer's edge test needs
        ys, xs = np.nonzero(a > 0.5)
        pad = round(0.03 * max(xs.max() - xs.min(), ys.max() - ys.min()))
        M = np.array([[1, 0, pad - xs.min()], [0, 1, pad - ys.min()]], np.float32)
        cw, ch = int(xs.max() - xs.min() + 1 + 2 * pad), int(ys.max() - ys.min() + 1 + 2 * pad)
        g, a = cv2.warpAffine(g, M, (cw, ch)), cv2.warpAffine(a, M, (cw, ch))
        Z = cv2.warpAffine(Z, M, (cw, ch), borderMode=cv2.BORDER_REPLICATE)
        if "foot" in t:
            f0, f1 = t["foot"]
            a = a * np.clip((f1 - np.linspace(0, 1, ch)) / (f1 - f0), 0, 1)[:, None].astype(np.float32)
        k = LONG / max(cw, ch)
        ow, oh = round(cw * k), round(ch * k)
        rgba, dimg = P.to_images(*(lambda g3, a3, z3: (g3, a3, 0.5 + z3 / 1.5))(*P.downsample(g, a, Z, ow, oh)))
        rgba.save(OUT / f"{name}.webp", quality=88, method=6)
        dimg.save(OUT / f"{name}.depth.webp", quality=85, method=6)
        kb = sum((OUT / f).stat().st_size for f in (f"{name}.webp", f"{name}.depth.webp")) / 1024
        print(f"{name}: {ow} x {oh}, aspect {ow / oh:.4f}, {kb:.0f} kB", flush=True)


if __name__ == "__main__":
    main()
