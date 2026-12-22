"""The wai as a clip for the dot renderer, made on this PC for free from the eight moments in generated/keys/wai/sheet-a.png.

    python -m phi2.wai_clip frames     # cut, line up, fill in between (RIFE) -> generated/frames/wai/
    python -m phi2.wai_clip pack       # relight, depth, atlas -> app/public/packs/seq/wai.webp and the manifest

The relight is what makes it read in dots: her white clothes are lifted off the black but kept soft, so her face and her
joined hands are the brightest things in the picture.
"""

from __future__ import annotations

import json
import shutil
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tween_keys import mid  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SHEET, FR = ROOT / "generated/keys/wai/sheet-a.png", ROOT / "generated/frames/wai"
PACKS = ROOT / "app/public/packs"
S, TILE, FPS, COLS = 768, 256, 12, 7
CROP = (76, 10, 620)  # x, y, side of what is kept, in the lined-up frame: the crown of her head to just under her wrists
# (from, to, frames between them): numbers are the eight moments; a pair of the same moment is a hold
MOVE = [(1, 1, 4), (1, 2, 4), (2, 3, 6), (3, 4, 5), (4, 5, 4), (5, 5, 2), (5, 6, 4), (6, 7, 4), (7, 7, 4), (7, 6, 3), (6, 8, 4), (8, 8, 5)]


def cells() -> list[np.ndarray]:
    im = cv2.imread(str(SHEET))
    h, w = im.shape[0] // 2, im.shape[1] // 4
    cs = [im[r * h + 50 : r * h + 50 + w, c * w : (c + 1) * w] for r in range(2) for c in range(4)]
    cs = [cv2.resize(c, (S, S), interpolation=cv2.INTER_AREA) for c in cs]
    # line every moment up on the first by the shoulder of the sash and the skirt, which do not move
    ref = cv2.cvtColor(cs[0], cv2.COLOR_BGR2GRAY)
    m = np.zeros((S, S), np.uint8)
    m[330:520, 330:640] = 255
    out = [cs[0]]
    for i, c in enumerate(cs[1:], 2):
        M = np.eye(2, 3, dtype=np.float32)
        cc, M = cv2.findTransformECC(ref, cv2.cvtColor(c, cv2.COLOR_BGR2GRAY), M, cv2.MOTION_EUCLIDEAN, (3, 200, 1e-6), m, 5)
        print(f"moment {i}: match {cc:.3f}, moved {M[0, 2]:.1f}, {M[1, 2]:.1f} px")
        out.append(cv2.warpAffine(c, M, (S, S), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE))
    return out


def rise(a: np.ndarray, b: np.ndarray, t: float) -> np.ndarray:
    """From moment 2 to 3 the hands turn over, which blending smears into ghosts. So the real hands are slid instead: moment 2's
    upwards for the first half, moment 3's from below for the second, the sleeves and the cloth stretching with them."""
    im, dy = (a, -108 * t) if t < 0.5 else (b, 108 * (1 - t))
    cy = (455 if t < 0.5 else 385) * S / 500 + dy
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    w = np.zeros((S, S), np.float32)
    for cx in (200, 293):
        r = np.hypot((x - cx * S / 500) / 1.0, (y - cy) / 1.05)
        w = np.maximum(w, np.clip((190 - r) / 110, 0, 1))
    w = w * w * (3 - 2 * w)
    return cv2.remap(im, x, y - dy * w, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


def frames() -> None:
    ks = cells()
    shutil.rmtree(FR, ignore_errors=True)
    FR.mkdir(parents=True)
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        for i, k in enumerate(ks, 1):
            cv2.imwrite(str(tmp / f"k{i}.png"), k)
        jobs, n = [], 0
        for a, b, steps in MOVE:
            for s in range(steps):
                n += 1
                t = s / steps
                jobs.append((tmp / f"k{a}.png", tmp / f"k{b}.png", t, FR / f"{n:04d}.png"))

        def one(j: tuple) -> None:
            a, b, t, out = j
            if (a.stem, b.stem) == ("k2", "k3") and t > 0:
                cv2.imwrite(str(out), rise(ks[1], ks[2], t * t * (3 - 2 * t)))
                return
            shutil.copy2(a, out) if t == 0 or a == b else mid(a, b, t, out)

        with ThreadPoolExecutor(2) as ex:
            list(ex.map(one, jobs))
    print(n, "frames,", round(n / FPS, 1), "s")


def relight(im: np.ndarray) -> np.ndarray:
    x = im.astype(np.float32) / 255
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    b, gr, r = cv2.split(cv2.GaussianBlur(x, (0, 0), 2))
    sat = (r - b) / np.maximum(r, 0.05)
    skin = np.clip((sat - 0.26) / 0.12, 0, 1) * np.clip((r - 0.22) / 0.1, 0, 1) * np.maximum(np.clip(((r - gr) / np.maximum(r, 0.05) - 0.15) / 0.06, 0, 1), (np.arange(S) < 250)[:, None])
    skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((7, 7)))
    # shine on her forehead and cheeks is as pale as the cloth: the face is one piece, so its holes are filled
    n, lab, st, _ = cv2.connectedComponentsWithStats((cv2.morphologyEx(skin, cv2.MORPH_CLOSE, np.ones((9, 9))) > 0.4).astype(np.uint8))
    top = [i for i in range(1, n) if st[i, 1] < 0.24 * S and st[i, 4] > 1500]
    if top:
        i = max(top, key=lambda k: st[k, 4])
        cs, _ = cv2.findContours((lab == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        f = np.zeros((S, S), np.uint8)
        cv2.drawContours(f, cs, -1, 1, -1)
        big = cv2.morphologyEx(cv2.copyMakeBorder(f, 80, 80, 80, 80, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (71, 71)))[80:-80, 80:-80]
        big[int(st[i, 1] + st[i, 3] * 0.8):] = f[int(st[i, 1] + st[i, 3] * 0.8):]  # not across the collar
        skin = np.maximum(skin, big.astype(np.float32))
    skin = cv2.GaussianBlur(skin, (0, 0), 1.5)
    local = cv2.createCLAHE(2.2, (6, 6)).apply((g * 255).astype(np.uint8)).astype(np.float32) / 255
    fine = np.clip(local + 0.8 * (local - cv2.GaussianBlur(local, (0, 0), 9)), 0, 1)
    face = np.clip(0.12 + 1.15 * g + 0.3 * (fine - 0.5), 0, 1)
    # her hands are half in shadow: both are lifted, and the lines between the fingers kept
    hand = np.clip(0.42 + 0.75 * np.sqrt(np.clip(g, 0, 1)) + 1.6 * (g - cv2.GaussianBlur(g, (0, 0), 7)) - 0.12, 0.2, 1)
    low = np.clip((np.arange(S) - 268) / 14, 0, 1)[:, None].astype(np.float32)
    skin_y = face * (1 - low) + hand * low
    # the clothes: lace quiet, the silk of the sash a step brighter with its folds, its gold edge brightest, so its line reads
    s1 = lambda q, k: cv2.GaussianBlur(q, (0, 0), k)
    lum, soft = s1(g, 1.6), s1(g, 5)
    rough = np.sqrt(s1((g - soft) ** 2, 7))
    silk = np.clip((soft - 0.62) / 0.12, 0, 1) * np.clip((0.075 - rough) / 0.03, 0, 1)
    silk = s1(cv2.morphologyEx(silk, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45))), 3)
    gold = s1(np.clip((sat - 0.2) / 0.1, 0, 1) * np.clip((g - 0.3) / 0.15, 0, 1), 4)
    cloth = 0.30 * np.clip(soft / 0.6, 0, 1) + 0.16 * silk + 0.55 * (lum - soft) + 0.9 * silk * (s1(g, 3) - s1(g, 14)) + 0.34 * np.clip(gold * 1.9, 0, 1)
    cloth = np.clip(cloth, 0, 0.74) * np.clip((soft - 0.12) / 0.12, 0, 1)
    # a dark rim where the hands meet the clothes, so the fingers keep their edge
    rim = cv2.GaussianBlur(skin, (0, 0), 6) * (1 - skin)
    return np.clip(skin_y * skin + cloth * (1 - skin) * (1 - 1.15 * np.clip(rim, 0, 0.8)), 0, 1)


def with_hair(g: np.ndarray, im: np.ndarray, d: np.ndarray) -> np.ndarray:
    """Black hair on black leaves no dots, so she would look bald: her depth says where her head is, and the hair gets a faint
    glow of its own, brighter at its edge, with the strands kept. The bright line of her parting is taken down to match."""
    near = np.median(d[:250][g[:250] > 0.55])
    head = (cv2.GaussianBlur(d, (0, 0), 2) > 0.62 * near).astype(np.uint8)
    head[262:] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats(head)
    if n < 2:
        return g
    head = (lab == 1 + int(np.argmax(st[1:, 4]))).astype(np.uint8)
    face = cv2.morphologyEx((g > 0.3).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    face = cv2.GaussianBlur(cv2.dilate(face, np.ones((7, 7))).astype(np.float32), (0, 0), 2)
    y = np.arange(S)[:, None]
    m = cv2.GaussianBlur(head.astype(np.float32), (0, 0), 1.5) * (1 - face) * np.clip((222 - y) / 24, 0, 1)
    lum = im.max(2).astype(np.float32) / 255
    strands = np.clip((lum - cv2.GaussianBlur(lum, (0, 0), 6)) * 6, -0.1, 0.22)
    inside = cv2.distanceTransform(head, cv2.DIST_L2, 5)
    rim = np.exp(-((inside - 5) / 5) ** 2)
    return np.clip(g * (1 - m) + m * (0.27 + strands + 0.24 * rim), 0, 1).astype(np.float32)


def pack() -> None:
    import phi_depth as P

    eng = None
    fs = sorted(FR.glob("*.png"))
    rows = -(-len(fs) // COLS)
    A = np.zeros((rows * TILE, COLS * TILE, 4), np.uint8)
    D = np.full((rows * TILE, COLS * TILE), 128, np.uint8)
    cache = Path(__file__).resolve().parents[1] / "work/wai_depth.npz"
    seen: dict[str, np.ndarray] = dict(np.load(cache)) if cache.exists() else {}
    raw = []
    for f in fs:
        k = P.sha(f.read_bytes())
        if k not in seen:
            rgb = cv2.cvtColor(cv2.imread(str(f)), cv2.COLOR_BGR2RGB)
            eng = eng or P.Engine()
            z, _, _ = eng.da._run(rgb.astype(np.float32) / 255, 308)
            seen[k] = cv2.resize(np.asarray(z, np.float32), (S, S), interpolation=cv2.INTER_CUBIC)
        raw.append(seen[k])
    np.savez_compressed(cache, **{k: v.astype(np.float16) for k, v in seen.items()})
    print(len(seen), "depth maps")
    raw = [np.median(raw[max(0, i - 1) : i + 2], 0) for i in range(len(raw))]  # no flicker from frame to frame
    for i, f in enumerate(fs):
        im = cv2.imread(str(f))
        g = relight(im)
        body = cv2.morphologyEx((cv2.GaussianBlur(im, (0, 0), 3).max(2) > 62).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((41, 41)))
        z = raw[i]
        lo, hi = np.percentile(np.concatenate([q[::16, ::16][body[::16, ::16] > 0] for q in raw[:1]]), [2, 98])
        d = np.clip((z - lo) / (hi - lo), 0, 1.25) / 1.25
        g = with_hair(g, im, (z - np.percentile(z, 1)).astype(np.float32))
        body = np.maximum(body, (np.arange(S)[:, None] < 240) & (g > 0.2)).astype(np.uint8)
        d = np.where(body > 0, d, 0.35)
        d = cv2.GaussianBlur(d.astype(np.float32), (0, 0), 2)
        foot = np.clip((CROP[1] + CROP[2] - np.arange(S)) / 60, 0, 1)[:, None].astype(np.float32)  # she fades into the fog at the waist
        side = np.clip(np.minimum(np.arange(S) - CROP[0], CROP[0] + CROP[2] - np.arange(S)) / 50, 0, 1)[None].astype(np.float32)
        foot = foot * side
        a = cv2.GaussianBlur(cv2.dilate(body, np.ones((9, 9))).astype(np.float32), (0, 0), 3) * foot
        cx, cy, cs = CROP
        t = lambda q: cv2.resize(q[cy : cy + cs, cx : cx + cs].astype(np.float32), (TILE, TILE), interpolation=cv2.INTER_AREA)
        y, x = (i // COLS) * TILE, (i % COLS) * TILE
        A[y : y + TILE, x : x + TILE, :3] = (t(g * foot) * 255)[..., None].astype(np.uint8)
        A[y : y + TILE, x : x + TILE, 3] = (t(a) * 255).astype(np.uint8)
        D[y : y + TILE, x : x + TILE] = (t(d) * 255).astype(np.uint8)
    from PIL import Image

    Image.fromarray(A).save(PACKS / "seq/wai.webp", quality=84, method=6)
    Image.fromarray(D).save(PACKS / "seq/wai.depth.webp", quality=80, method=6)
    mp = PACKS / "manifest.json"
    m = json.loads(mp.read_text(encoding="utf-8"))
    m["sequences"]["wai"] = {"image": "seq/wai.webp", "depth": "seq/wai.depth.webp", "credit": "AI-generated (image model), depth by Depth Anything V2. Not real people.",
                             "who": "ploy", "fps": float(FPS), "frames": len(fs), "cols": COLS, "rows": rows, "tile": [TILE, TILE], "depth_map": {"offset": 0.5, "scale": 0.9},
                             "key_frame": 25, "linger": None, "end_fade": 0.3, "rows_of_dots": 150}
    mp.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(fs), "frames", A.shape, [round((PACKS / "seq" / n).stat().st_size / 1024) for n in ("wai.webp", "wai.depth.webp")], "kB")


if __name__ == "__main__":
    {"frames": frames, "pack": pack}[sys.argv[1]]()
