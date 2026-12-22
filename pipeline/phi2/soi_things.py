"""Cut the nine things out of the second street's photograph, so on the street of things (/soi) they stand among the dots as
crisp photographs with a little life in them, the way the people do on the first street. Free: BiRefNet runs on this PC.

    python -m phi2.soi_things     # writes app/public/packs/soi/<id>.webp and index.json, and work/soi-sheet.jpg to look at

Each file is four frames side by side. The app plays them there and back, blending neighbours, so every movement is a gentle
to-and-fro: a bell swings, candles flicker, a scale sways, speakers push.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import phi_depth as P  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "generated/street-two/street-two-final.png"
OUT = ROOT / "app/public/packs/soi"
WORK = ROOT / "pipeline/work"
K = 2048 / 6122  # photo px to world px; the pack cuts TOP rows
TOP = 9
SCALE = 2.4  # stored px per world px
N = 4

# box: photo px. mattes: crops cut out and joined (default: the whole box). moves, all in photo px:
#   swing (x0, y0, x1, y1, pivot y, px at the bottom)   hangs and sways
#   push  (cx, cy, r, amount)                            a speaker cone
#   glow  (cx, cy, rx, ry, gain, phase)                  a light that rises and falls
THINGS: dict[str, dict] = {
    "shrine": {"box": (40, 1430, 770, 2160), "swing": [(570, 1680, 665, 1920, 1685, 9), (285, 1650, 355, 1900, 1650, 3), (150, 1660, 200, 1760, 1655, 3), (365, 1650, 410, 1760, 1655, 3)],
               "glow": [(425, 1890, 46, 70, 0.5, 0.0), (475, 1875, 70, 60, 0.55, 1.7), (525, 1880, 46, 70, 0.5, 3.1), (310, 1760, 190, 130, 0.12, 0.8)]},
    "clock": {"box": (880, 1060, 1190, 2180), "glow": [(1024, 1254, 104, 104, 0.05, 0.0)]},
    "calendar": {"box": (1530, 1490, 1880, 2170), "swing": [(1560, 1590, 1850, 1936, 1585, 3)]},
    "money": {"box": (2130, 1540, 2650, 2150), "glow": [(2390, 1630, 260, 60, 0.12, 0.0), (2560, 1800, 90, 70, 0.3, 1.2), (2230, 1850, 90, 50, 0.3, 2.6), (2390, 1720, 150, 90, 0.22, 4.0)]},
    "scales": {"box": (2690, 1480, 3480, 2150), "swing": [(2875, 1590, 3030, 1800, 1580, 5), (3270, 1590, 3430, 1720, 1585, 4), (2790, 1590, 2900, 1715, 1585, 3)],
               "glow": [(2937, 1565, 70, 70, 0.22, 0.3), (3236, 1568, 70, 70, 0.22, 2.2)]},
    "clothes": {"box": (3430, 1480, 4050, 2120), "mattes": [(3430, 1660, 3650, 2120), (3890, 1650, 4050, 2090)],
                "glow": [(3530, 1880, 60, 200, 0.35, 0.0), (3965, 1800, 70, 120, 0.12, 2.0)]},
    "radio": {"box": (4230, 1650, 4660, 2170), "push": [(4362, 2038, 64, 0.045), (4530, 2038, 64, 0.045), (4342, 1952, 26, 0.05), (4506, 1952, 26, 0.05)],
              "glow": [(4436, 1828, 160, 34, 0.45, 0.0), (4520, 1730, 26, 26, 0.6, 1.0)]},
    "phone": {"box": (4860, 1570, 5330, 2060), "mattes": [(4860, 1780, 5330, 2060), (4990, 1580, 5150, 1810)],
              "glow": [(5078, 1700, 60, 105, 0.7, 0.0), (4990, 1890, 70, 50, 0.4, 1.5), (5110, 1890, 70, 50, 0.4, 3.0), (5230, 1890, 70, 50, 0.4, 4.5)]},
    "map": {"box": (5480, 1660, 6122, 2270), "glow": [(5535, 1978, 60, 60, 0.35, 0.0), (5668, 1992, 60, 60, 0.35, 0.4)]},
}


def frame(rgba: np.ndarray, t: dict, k: int) -> np.ndarray:
    """One of N frames, from one end of the movement (-1) to the other (1). Premultiplied in and out."""
    v = -1 + 2 * k / (N - 1)
    h, w = rgba.shape[:2]
    bx, by = t["box"][:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    X, Y = x + bx, y + by
    dx, dy = np.zeros_like(x), np.zeros_like(y)
    soft = lambda d, r: np.clip(d / r, 0, 1) ** 2 * (3 - 2 * np.clip(d / r, 0, 1))
    for x0, y0, x1, y1, py, amp in t.get("swing", []):
        e = 0.16 * (x1 - x0)
        inside = soft(X - x0, e) * soft(x1 - X, e) * soft(y1 - Y, 0.12 * (y1 - y0)) * (Y > py)
        dx += v * amp * np.clip((Y - py) / (y1 - py), 0, 1) * inside
    for cx, cy, r, amt in t.get("push", []):
        d = np.hypot(X - cx, Y - cy)
        g = np.clip(1 - (d / r) ** 2, 0, 1) * v * amt
        dx += (X - cx) * g
        dy += (Y - cy) * g
    out = cv2.remap(rgba, x - dx, y - dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    gain = np.ones_like(x)
    for cx, cy, rx, ry, g, ph in t.get("glow", []):
        d2 = ((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2
        gain += g * np.sin(v * np.pi / 2 + ph) * np.exp(-1.6 * d2)
    out[..., :3] = np.minimum(out[..., :3] * gain[..., None], out[..., 3:])
    return out


def main() -> None:
    im = cv2.cvtColor(cv2.imread(str(SRC)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    eng = P.Engine()
    OUT.mkdir(parents=True, exist_ok=True)
    index, sheet = {}, []
    for name, t in THINGS.items():
        x0, y0, x1, y1 = t["box"]
        a = np.zeros((y1 - y0, x1 - x0), np.float32)
        for mx0, my0, mx1, my1 in t.get("mattes", [t["box"]]):
            m = eng.matter.alpha(np.ascontiguousarray(im[my0:my1, mx0:mx1]), "general")
            w = a[my0 - y0:my1 - y0, mx0 - x0:mx1 - x0]
            np.maximum(w, m, out=w)
        # scraps the matte caught on their own (a bit of beam, a bracket) go
        n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.3).astype(np.uint8))
        for q in range(1, n):
            if st[q, cv2.CC_STAT_AREA] < 0.006 * a.size:
                a[lab == q] = 0
        rgba = np.dstack([im[y0:y1, x0:x1] * a[..., None], a])
        tw, th = round((x1 - x0) * K * SCALE), round((y1 - y0) * K * SCALE)
        tiles = []
        for k in range(N):
            f = cv2.resize(frame(rgba, t, k), (tw, th), interpolation=cv2.INTER_AREA)
            al = f[..., 3:]
            tiles.append(np.dstack([np.where(al > 0.004, f[..., :3] / np.maximum(al, 0.004), 0), al]))
        u8 = (np.clip(np.concatenate(tiles, 1), 0, 1) * 255 + 0.5).astype(np.uint8)
        Image.fromarray(u8, "RGBA").save(OUT / f"{name}.webp", quality=88, method=6)
        index[name] = {"x": round((x0 + x1) / 2 * K, 1), "foot": round(y1 * K - TOP, 1), "h": round((y1 - y0) * K, 1), "aspect": round(tw / th, 4)}
        bg = Image.new("RGB", (tw, th), (150, 0, 150))
        bg.paste(Image.fromarray(u8[:, :tw], "RGBA"), (0, 0), Image.fromarray(u8[:, :tw, 3]))
        sheet.append(bg)
        print(name, tw, th, (OUT / f"{name}.webp").stat().st_size // 1024, "KB", flush=True)
    (OUT / "index.json").write_text(json.dumps({"frames": N, "credit": "AI-generated (image model); matte by BiRefNet (MIT)", "things": index}, indent=1), encoding="utf-8")
    W = sum(i.width + 6 for i in sheet)
    s = Image.new("RGB", (W, max(i.height for i in sheet)))
    x = 0
    for i in sheet:
        s.paste(i, (x, 0))
        x += i.width + 6
    s.save(WORK / "soi-sheet.jpg", quality=92)


if __name__ == "__main__":
    main()
