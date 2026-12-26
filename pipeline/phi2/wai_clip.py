"""The wai as a clip for the dot renderer, made on this PC for free from the eight moments in generated/keys/wai/sheet-a.png.

    python -m phi2.wai_clip frames     # cut, line up, fill in between (RIFE) -> generated/frames/wai/
    python -m phi2.wai_clip hands      # only the hands coming together again, over those frames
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
from phi2.wai_join import Join, joined  # noqa: E402
from tween_keys import mid  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SHEET, FR = ROOT / "generated/keys/wai/sheet-a.png", ROOT / "generated/frames/wai"
PACKS, HANDS = ROOT / "app/public/packs", ROOT / "generated/frames/wai-hands"
S, TILE, FPS, COLS = 768, 384, 24, 8
CROP = (46, 14, 690)  # x, y, side of what is kept, in the lined-up frame: the crown of her head to under her forearms, so her hands have arms
# (from, to, frames between them): numbers are the eight moments; a pair of the same moment is a hold
MOVE = [(3, 3, 12), (3, 4, 18), (4, 5, 6), (5, 5, 4), (5, 6, 9), (6, 7, 8), (7, 7, 9), (7, 6, 8), (6, 8, 9), (8, 8, 32)]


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


def frames() -> None:
    ks = cells()
    join = Join(ks)
    shutil.rmtree(FR, ignore_errors=True)
    shutil.rmtree(HANDS, ignore_errors=True)
    FR.mkdir(parents=True)
    HANDS.mkdir(parents=True)
    grey = lambda a: np.repeat((np.clip(a, 0, 1) * 255).astype(np.uint8)[..., None], 3, 2)
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        for i, k in enumerate(ks, 1):
            cv2.imwrite(str(tmp / f"k{i}.png"), k)
            if i >= 3:
                cv2.imwrite(str(tmp / f"m{i}.png"), grey(join.at(0)[1] if i == 3 else joined(k, ks[3])))
        jobs, n = [], 0
        for a, b, steps in MOVE:
            for s in range(steps):
                n += 1
                t = s / steps
                jobs.append((tmp / f"k{a}.png", tmp / f"k{b}.png", t, FR / f"{n:04d}.png"))

        def one(j: tuple) -> None:
            a, b, t, out = j
            if a.stem == "k3":  # the hands coming together: carried, never faded from one picture into another
                pic, where = join.at(0.0 if b.stem == "k3" else t)
                cv2.imwrite(str(out), pic)
                cv2.imwrite(str(HANDS / out.name), grey(where))
                return
            ma, mb, mo = (a.with_name(a.name.replace("k", "m")), b.with_name(b.name.replace("k", "m")), HANDS / out.name)
            shutil.copy2(a, out) if t == 0 or a == b else mid(a, b, t, out)
            shutil.copy2(ma, mo) if t == 0 or a == b else mid(ma, mb, t, mo)

        with ThreadPoolExecutor(2) as ex:
            list(ex.map(one, jobs))
    print(n, "frames,", round(n / FPS, 1), "s")


def hands() -> None:
    """Only the hands coming together, over the frames already made: they need no in-between tool."""
    join, n = Join(cells()), 0
    for a, b, steps in MOVE:
        for s in range(steps):
            n += 1
            if a == 3:
                pic, where = join.at(0.0 if b == 3 else s / steps)
                cv2.imwrite(str(FR / f"{n:04d}.png"), pic)
                cv2.imwrite(str(HANDS / f"{n:04d}.png"), np.repeat((np.clip(where, 0, 1) * 255).astype(np.uint8)[..., None], 3, 2))


def relight(im: np.ndarray, hands: np.ndarray, jaw: np.ndarray) -> np.ndarray:
    """Her picture nearly as it was lit, since the dots carry real shading: skin a step up, her white clothes well down so that her
    face and hands are what you look at, lace and folds kept, and her black hair just off the black."""
    x = im.astype(np.float32) / 255
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    s1 = lambda q, k: cv2.GaussianBlur(q, (0, 0), k)
    y = np.arange(S)[:, None].astype(np.float32)
    b, gr, r = cv2.split(s1(x, 2))
    sat = (r - b) / np.maximum(r, 0.05)
    # her head is the piece above her white collar that holds her face, hair and all, so nothing has an edge drawn round it
    white = cv2.morphologyEx(((s1(g, 1.5) > 0.42) & (sat < 0.27) & (y > 235)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((13, 13)))
    white = cv2.morphologyEx(white, cv2.MORPH_OPEN, np.ones((7, 7)))
    bright = cv2.morphologyEx((s1(g, 3) > 0.13).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9)))
    part = ((white == 0) & ((y < 235) | (bright > 0)) & (y < 400)).astype(np.uint8)
    part = cv2.morphologyEx(part, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    _, lab = cv2.connectedComponents(part)
    cs, _ = cv2.findContours((lab == lab[190, 383]).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    face = cv2.drawContours(np.zeros((S, S), np.uint8), cs, -1, 1, -1)  # no holes: earrings and all
    # nothing bitten out of her cheek by an ear or an earring either; her neck and collar keep their own edge
    ear = cv2.morphologyEx(face, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))
    head = s1(np.where((y < 300) & (white == 0), ear, face).astype(np.float32), 1.6)
    # the pale rim light on her cheek looks like white cloth: whatever is inside the outline of her face is her face
    hull = cv2.fillConvexPoly(np.zeros((S, S), np.uint8), cv2.convexHull(np.round(jaw * 16).astype(np.int32)), 1, cv2.LINE_8, 4)
    head = np.maximum(head, s1(hull.astype(np.float32), 1.6))
    skin = np.maximum(head, hands)
    detail = g - s1(g, 7)
    flesh = np.clip(1.5 * np.power(g, 1.05) + 0.7 * detail + 0.045, 0, 1)
    hand = np.clip(0.16 + 1.25 * np.power(g, 0.8) + 1.3 * detail, 0, 1)
    cloth = np.clip(0.03 + 0.4 * np.power(g, 1.25) + 0.75 * detail, 0, 0.62)
    shade = 1 - 0.5 * np.clip(1.5 * s1(hands, 16), 0, 0.8)  # wide and soft: the hands throw it on her chest
    return np.clip(np.maximum(flesh * head, hand * hands) / np.maximum(skin, 1e-3) * skin + cloth * shade * (1 - skin), 0, 1).astype(np.float32)


def pack(only: list[int] | None = None) -> None:
    import phi_depth as P

    eng = None
    fs = sorted(FR.glob("*.png"))
    first: dict[str, int] = {}
    order = [first.setdefault(P.sha(f.read_bytes()), len(first)) for f in fs]
    rows = -(-len(first) // COLS)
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
    face = P.Face()
    jaws: dict[str, np.ndarray] = {}
    for f in fs:
        k = P.sha(f.read_bytes())
        if k not in jaws:
            jaws[k] = np.asarray(face.landmarks(cv2.cvtColor(cv2.imread(str(f)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255)[0], np.float32)[:468, :2]
    raw = [np.median(raw[max(0, i - 1) : i + 2], 0) for i in range(len(raw))]  # no flicker from frame to frame
    for n, f in enumerate(fs):
        i = order[n]
        if i in order[:n] or (only and n not in only):
            continue
        im = cv2.imread(str(f))
        g = relight(im, cv2.imread(str(HANDS / f.name), 0).astype(np.float32) / 255, jaws[P.sha(f.read_bytes())])
        body = cv2.morphologyEx((cv2.GaussianBlur(im, (0, 0), 3).max(2) > 62).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((41, 41)))
        z = raw[n]
        lo, hi = np.percentile(np.concatenate([q[::16, ::16][body[::16, ::16] > 0] for q in raw[:1]]), [2, 98])
        d = np.clip((z - lo) / (hi - lo), 0, 1.25) / 1.25
        # her hair is as black as the studio: her depth says where it is
        zn = cv2.GaussianBlur((z - np.percentile(z, 1)).astype(np.float32), (0, 0), 2)
        crown = (zn > 0.55 * np.median(zn[150:230, 340:430])) & (np.arange(S)[:, None] < 260)
        body = cv2.morphologyEx(np.maximum(body, crown).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9)))
        cs, _ = cv2.findContours(body, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        body = cv2.drawContours(np.zeros_like(body), [max(cs, key=cv2.contourArea)], -1, 1, -1)  # no holes in her hair
        # beyond her outline the depth carries on from her edge, so no dots pile up there in a bright line
        _, lab = cv2.distanceTransformWithLabels(1 - cv2.erode(body, np.ones((9, 9))), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        at = np.zeros(lab.max() + 1, np.float32)
        keep = cv2.erode(body, np.ones((9, 9))) > 0
        at[lab[keep]] = d[keep]
        d = np.where(keep, d, at[lab])
        head = np.clip((390 - np.arange(S)) / 40, 0, 1)[:, None].astype(np.float32)
        d = d.astype(np.float32)
        # the dark beside her neck reads as a deep pit, and the pit tears the dots off her jaw: filled level with what is round it
        pit = cv2.morphologyEx(cv2.resize(d, (S // 4, S // 4), interpolation=cv2.INTER_AREA), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)))
        d = np.maximum(d, cv2.GaussianBlur(cv2.resize(pit, (S, S)), (0, 0), 6) * head + d * (1 - head))
        d = cv2.GaussianBlur(d, (0, 0), 9) * head + cv2.GaussianBlur(d, (0, 0), 6) * (1 - head)
        # her hands lie on her, they do not float: the step from chest to hands is a third of what it was, inside her outline only
        chest = cv2.GaussianBlur(d, (0, 0), 38)
        eased = cv2.GaussianBlur(chest + 0.3 * (d - chest), (0, 0), 5)
        w = np.clip((np.arange(S) - 330) / 50, 0, 1)[:, None].astype(np.float32)
        d = d * (1 - w) + eased * w
        foot = np.clip((CROP[1] + CROP[2] - 6 - np.arange(S)) / 84, 0, 1)[:, None].astype(np.float32) ** 1.2  # she fades into the fog at the waist, below her cuffs: hands need arms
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

    Image.fromarray(A).save(PACKS / "seq/wai.webp", quality=88, method=4, exact=True)
    Image.fromarray(D).save(PACKS / "seq/wai.depth.webp", lossless=True, quality=100, method=6)
    mp = PACKS / "manifest.json"
    m = json.loads(mp.read_text(encoding="utf-8"))
    m["sequences"]["wai"] = {"image": "seq/wai.webp", "depth": "seq/wai.depth.webp", "credit": "AI-generated (image model), depth by Depth Anything V2. Not real people.",
                             "who": "ploy", "fps": float(FPS), "frames": len(fs), "cols": COLS, "rows": rows, "tile": [TILE, TILE], "depth_map": {"offset": 0.5, "scale": 0.7},
                             "key_frame": 38, "linger": None, "end_fade": 0.3, "rows_of_dots": 256, "whole_frames": True, "order": order}
    mp.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(fs), "frames", A.shape, [round((PACKS / "seq" / n).stat().st_size / 1024) for n in ("wai.webp", "wai.depth.webp")], "kB")


if __name__ == "__main__":
    {"frames": frames, "hands": hands, "pack": pack}[sys.argv[1]]()
