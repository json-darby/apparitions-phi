"""Finish the second street's photograph by hand, free. Reads take-b.png, writes take-b-even.png (the take is never changed).

1. the made-up writing goes; the calendar gets an empty month;
2. the street clock is turned to face you: a true circle with twelve ticks, its hands left for the app to draw at the real time;
3. the shopfronts are set to exactly one ninth of the width each. They come within 7 px of it (at 2048 wide), so only bare wall
   and shutter between the things is stretched, never a thing itself.

    python -m phi2.street_two_clean
"""

from pathlib import Path

import cv2
import numpy as np

D = Path(__file__).resolve().parents[2] / "generated" / "street-two"
# the clock face in take b, photo px
FACE = (1034, 1255, 97)
BEZEL = 119

# labels and notices: each keeps its own colour and loses its letters
PAPER = [(2322, 1455, 2376, 1469), (2566, 1448, 2652, 1484), (2242, 1460, 2270, 1490), (2199, 1686, 2258, 1752), (5760, 1588, 5850, 1613),
         (5602, 1908, 5674, 1950), (4668, 1440, 4712, 1478), (4040, 1505, 4086, 1534)]

# (left, right, shift) in px of the picture 2576 wide: runs that move whole; between them the wall stretches
S = 6122 / 2576
RIGID = [(0, 318, 0), (388, 472, -5), (526, 574, 10.4), (658, 777, -1), (828, 848, 20.7), (906, 1106, -1), (1134, 1142, 6.9), (1426, 1434, 1), (1704, 1712, 9.2),
         (1803, 1952, -12), (1988, 1998, 10.3), (2050, 2236, 3), (2278, 2292, 4.8), (2318, 2575, 1)]


def notices(im: np.ndarray) -> None:
    for x0, y0, x1, y1 in PAPER:
        h, w = y1 - y0, x1 - x0
        k = min(31, (min(h, w) // 2) * 2 + 1)
        flat = cv2.GaussianBlur(cv2.medianBlur(im[y0:y1, x0:x1], max(3, k)), (0, 0), 4)
        m = np.zeros((h, w), np.float32)
        m[3:-3, 3:-3] = 1
        m = cv2.GaussianBlur(m, (0, 0), 2)[..., None]
        im[y0:y1, x0:x1] = im[y0:y1, x0:x1] * (1 - m) + flat * m


def calendar(im: np.ndarray) -> None:
    left = lambda y: 1583 - 16 * (y - 1590) / 345
    right = lambda y: 1842 - 7 * (y - 1592) / 343
    top, bottom = 1764, 1932
    rng = np.random.default_rng(3)
    # the paper itself: each row's own bright paper, smoothed down the page
    rows_ = np.array([np.percentile(im[y, round(left(y)) + 12:round(right(y)) - 12], 72, axis=0) for y in range(top, bottom)], np.float32)
    rows_ = cv2.GaussianBlur(cv2.medianBlur(rows_[:, None], 5) if len(rows_) % 2 else rows_[:, None], (0, 0), 14)[:, 0]
    for y in range(top, bottom):
        x0, x1 = round(left(y)) + 4, round(right(y)) - 4
        im[y, x0:x1] = np.clip(rows_[y - top] * 1.06 + rng.normal(0, 2.2, (x1 - x0, 1)), 0, 255)
    ink = (112, 104, 108)
    rows = [1794, 1819, 1844, 1869, 1894, 1919]
    X = lambda c, y: left(y) + 14 + c * (right(y) - left(y) - 28) / 7
    band = np.array([[X(0, 1780), 1778], [X(7, 1780), 1778], [X(7, 1792), 1790], [X(0, 1792), 1790]], np.int32)
    cv2.fillPoly(im, [band], (70, 66, 190), cv2.LINE_AA)
    for y in rows:
        cv2.line(im, (round(X(0, y)), y), (round(X(7, y)), y), ink, 1, cv2.LINE_AA)
    for c in range(8):
        cv2.line(im, (round(X(c, rows[0])), rows[0]), (round(X(c, rows[-1])), rows[-1]), ink, 1, cv2.LINE_AA)


def clock(im: np.ndarray) -> None:
    cx, cy, r = FACE
    K, R = 4, BEZEL + 8
    n = 2 * R * K
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    dx, dy = (xx - R * K) / K, (yy - R * K) / K
    rad, ang = np.hypot(dx, dy), np.arctan2(dy, dx)
    rng = np.random.default_rng(5)
    # brass ring (BGR): a rounded profile lit warm from the left bulb and by the face itself from inside
    prof = np.clip((rad - r) / (BEZEL - r), 0, 1)
    round_ = np.sin(np.pi * prof) ** 0.7
    side = 0.62 + 0.38 * np.cos(ang - np.deg2rad(200)) + 0.3 * np.clip(np.cos(ang - np.deg2rad(205)), 0, 1) ** 10
    lit = (0.24 + 0.76 * round_) * side
    brass = np.stack([34 * lit, 84 * lit, 142 * lit], -1)
    rim = np.exp(-(((rad - r - 2.5) / 2.2) ** 2))[..., None] * np.array([150, 172, 176]) * 0.6
    brass += rim
    wear = cv2.GaussianBlur(rng.normal(0, 1, (n // 8, n // 8)).astype(np.float32), (0, 0), 1.2)
    brass *= 1 + 0.32 * cv2.resize(wear, (n, n), interpolation=cv2.INTER_CUBIC)[..., None]
    for g in (0.3, 0.74):
        brass *= 1 - 0.55 * np.exp(-(((prof - g) / 0.05) ** 2))[..., None]
    # the face: lit from behind, a little darker to the edge
    f = np.clip(rad / r, 0, 1)
    face = np.stack([250 - 30 * f**3, 252 - 32 * f**3, 246 - 44 * f**3], -1)
    face *= (1 - 0.35 * np.clip((f - 0.94) / 0.06, 0, 1))[..., None]
    out = np.where((rad < r)[..., None], face, brass)
    out = np.clip(out, 0, 255).astype(np.uint8).copy()
    for i in range(12):
        a = i * np.pi / 6
        big = i % 3 == 0
        p = lambda q: (round((R + q * r * np.sin(a)) * K), round((R - q * r * np.cos(a)) * K))
        cv2.line(out, p(0.72 if big else 0.78), p(0.9), (58, 50, 44), (5 if big else 3) * K, cv2.LINE_AA)
    cov = (rad < BEZEL).astype(np.float32)
    small = cv2.GaussianBlur(cv2.resize(out, (2 * R, 2 * R), interpolation=cv2.INTER_AREA), (0, 0), 0.7).astype(np.float32)
    a = cv2.GaussianBlur(cv2.resize(cov, (2 * R, 2 * R), interpolation=cv2.INTER_AREA), (0, 0), 0.8)[..., None]
    small += rng.normal(0, 3, small.shape[:2])[..., None]
    w = im[cy - R:cy + R, cx - R:cx + R]
    w[:] = np.clip(w * (1 - a) + small * a, 0, 255)
    # its glow on the wall round it
    H = 330
    y0, x0 = cy - H, cx - H
    y, x = np.mgrid[0:2 * H, 0:2 * H]
    d = np.hypot(x - H, y - H)
    glow = np.where(d > BEZEL, np.exp(-(d - BEZEL) / 60) * 26, 0) * np.clip((H - d) / 60, 0, 1)
    p = im[y0:y0 + 2 * H, x0:x0 + 2 * H].astype(np.float32)
    im[y0:y0 + 2 * H, x0:x0 + 2 * H] = np.clip(p + glow[..., None] * np.array([1.0, 1.0, 0.95]), 0, 255)


def even(im: np.ndarray) -> np.ndarray:
    src, dst = [], []
    for a, b, s in RIGID:
        src += [a * S, b * S]
        dst += [(a + s) * S, (b + s) * S]
    dst[-1], src[-1] = im.shape[1], im.shape[1]
    assert all(b > a for a, b in zip(dst, dst[1:])), "the runs overlap"
    xs = np.interp(np.arange(im.shape[1]), dst, src).astype(np.float32)
    # ease the joins, so no pattern changes its pitch abruptly
    xs = cv2.GaussianBlur(xs[None], (0, 0), 5, borderType=cv2.BORDER_REPLICATE)[0]
    mx = np.repeat(xs[None], im.shape[0], 0)
    my = np.repeat(np.arange(im.shape[0], dtype=np.float32)[:, None], im.shape[1], 1)
    return cv2.remap(im, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def main() -> None:
    im = cv2.imread(str(D / "take-b.png"))
    notices(im)
    calendar(im)
    clock(im)
    im = even(im)
    cv2.imwrite(str(D / "take-b-even.png"), im)
    print(im.shape)


if __name__ == "__main__":
    main()
