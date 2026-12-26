"""Ploy's hands coming together, made from two real moments: 3 (palms apart) and 4 (palms joined).

An in-between tool cannot do this move: it turns one hand into both and melts the other into her sleeve. So each hand is cut out
of moment 4 and carried back to where it is in moment 3, over the cloth that is really behind it (seen in the other moments),
while the cuffs and sleeves follow. Points were read off the pictures by hand, in the 768 px lined-up frame."""

from __future__ import annotations

import cv2
import numpy as np
from scipy.interpolate import RBFInterpolator

# tip, three down the outer edge, wrist (outer, lower, inner), heel of the palm, inner edge, thumb tip, thumb web
L3 = [(322, 489), (302, 522), (291, 563), (287, 604), (265, 633), (274, 668), (310, 652), (330, 626), (347, 593), (345, 513), (325, 563)]
L4 = [(373, 429), (355, 485), (340, 535), (330, 581), (306, 609), (320, 644), (350, 622), (376, 611), (380, 578), (379, 505), (372, 545)]
R3 = [(450, 488), (463, 515), (478, 559), (482, 596), (500, 630), (494, 668), (452, 644), (437, 626), (424, 589), (430, 512), (439, 563)]
R4 = [(388, 429), (408, 485), (420, 535), (443, 581), (453, 606), (443, 644), (413, 622), (387, 611), (383, 578), (383, 505), (390, 545)]
CUFF3 = [(285, 603), (306, 667), (274, 681), (485, 602), (461, 655), (467, 683)]
CUFF4 = [(331, 581), (344, 644), (326, 659), (446, 581), (417, 643), (433, 661)]
# what does not move: the elbows, the outline of her body, the sash above and the belt below
STILL = [(0, 0), (767, 0), (0, 767), (767, 767), (383, 330), (200, 330), (560, 330), (130, 640), (640, 640), (170, 560), (600, 560), (383, 740), (240, 740), (530, 740), (0, 400), (767, 400)]
# her forearms in moment 4, cuff to elbow: they follow her wrists, and the cloth behind them stays where it is
SLEEVES = [[(311, 580), (318, 600), (322, 630), (322, 643), (332, 640), (341, 636), (346, 648), (340, 658), (318, 668), (250, 692), (180, 716), (155, 714), (134, 690), (122, 650), (124, 622), (140, 606), (180, 603), (228, 602), (262, 591)],
           [(443, 576), (445, 600), (446, 630), (443, 645), (428, 634), (417, 632), (414, 645), (424, 660), (450, 668), (520, 694), (590, 714), (615, 710), (634, 690), (642, 655), (638, 618), (600, 606), (540, 600), (490, 587)]]
# outlines to start the cut-outs from
OUT = {
    "l3": [(322, 486), (334, 500), (333, 520), (338, 513), (347, 511), (353, 520), (351, 545), (350, 595), (333, 628), (312, 652), (276, 672), (264, 634), (286, 600), (287, 560), (300, 520), (312, 495)],
    "r3": [(449, 485), (437, 498), (438, 516), (430, 510), (421, 520), (423, 590), (436, 628), (453, 648), (495, 672), (503, 630), (483, 597), (481, 555), (466, 512), (456, 490)],
    "l4": [(373, 425), (382, 432), (382, 600), (374, 614), (350, 624), (321, 648), (304, 609), (331, 580), (338, 530), (352, 480), (364, 440)],
    "r4": [(388, 425), (380, 432), (380, 600), (388, 614), (414, 624), (444, 648), (456, 606), (441, 578), (428, 552), (415, 510), (404, 460), (396, 435)],
}


def cut(im: np.ndarray, poly: list, bar: list | None = None) -> np.ndarray:
    """The hand inside a rough outline, 0..1."""
    m = np.zeros(im.shape[:2], np.uint8)
    cv2.fillPoly(m, [np.array(poly, np.int32)], 1)
    wide, core = cv2.dilate(m, np.ones((11, 11))), cv2.erode(m, np.ones((13, 13)))
    gc = np.where(core > 0, cv2.GC_FGD, np.where(m > 0, cv2.GC_PR_FGD, np.where(wide > 0, cv2.GC_PR_BGD, cv2.GC_BGD))).astype(np.uint8)
    if bar:  # the other hand is not this one
        o = np.zeros_like(m)
        cv2.fillPoly(o, [np.array(bar, np.int32)], 1)
        gc[(o > 0) & (m == 0)] = cv2.GC_BGD
    cv2.grabCut(im, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    k = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(k)
    k = (lab == 1 + int(np.argmax(st[1:, 4]))).astype(np.uint8)
    k = cv2.morphologyEx(k, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    return cv2.GaussianBlur(k.astype(np.float32), (0, 0), 1.0)


def trim(al: np.ndarray, im: np.ndarray, side: int) -> np.ndarray:
    """The hand without the dark crack between the joined palms, which came away with it as a black, nicked edge. side 1 = her palm is on the right."""
    g = cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), (0, 0), 0.8).astype(np.float32)
    n = al.shape[0]
    x = np.arange(n, dtype=np.float32)
    rows = np.where((al > 0.5).any(1))[0]
    edge = np.full(n, np.nan, np.float32)
    for y in rows:
        c = np.where(al[y] > 0.5)[0]
        end = c[-1] if side > 0 else c[0]
        near = np.arange(end - 14, end + 1) if side > 0 else np.arange(end + 14, end - 1, -1)
        dark = np.where(g[y, near] < 0.62 * np.median(g[y, near[:6]]))[0]
        edge[y] = near[dark[0]] - side if len(dark) and y < 612 else end
    e = edge[rows]
    e = np.array([np.median(e[max(0, i - 9) : i + 10]) for i in range(len(e))], np.float32)
    e = cv2.GaussianBlur(e[:, None], (0, 0), 3, borderType=cv2.BORDER_REPLICATE)[:, 0]
    out = al.copy()
    out[rows] = np.minimum(al[rows], np.clip((e[:, None] - x[None]) * side / 2 + 0.5, 0, 1))
    return out


def carry(im: np.ndarray, src: np.ndarray, dst: np.ndarray, smooth: float = 4.0) -> np.ndarray:
    """Bend a picture so that the points `src` land on `dst`."""
    n = im.shape[0]
    g = np.arange(0, n + 7, 8)
    gx, gy = np.meshgrid(g, g)
    q = np.stack([gx.ravel(), gy.ravel()], 1).astype(np.float64)
    f = RBFInterpolator(dst, src - dst, smoothing=smooth, kernel="thin_plate_spline")(q).reshape(len(g), len(g), 2).astype(np.float32)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    f = cv2.remap(f, x / 8, y / 8, cv2.INTER_LINEAR)
    return cv2.remap(im, x + f[..., 0], y + f[..., 1], cv2.INTER_CUBIC if im.ndim == 3 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


class Join:
    """One pair of hands (moment 4's) over one body (moment 4's), so nothing is ever two pictures at once: no see-through fingertip,
    no doubled sleeve. They begin apart where moment 3 has them, and the cloth behind them is the real cloth from the other moments."""

    def __init__(self, ks: list[np.ndarray]):
        a, b, plain = ks[2], ks[3], ks[0]
        self.b = b.astype(np.float32)
        self.hands = [(cut(b, OUT["l4"], OUT["r4"]), np.array(L4, float), np.array(L3, float), CUFF4[:3]), (cut(b, OUT["r4"], OUT["l4"]), np.array(R4, float), np.array(R3, float), CUFF4[3:])]
        self.clean = [trim(self.hands[0][0], b, 1), trim(self.hands[1][0], b, -1)]
        grow = lambda m, k, s: cv2.GaussianBlur(cv2.dilate(m, np.ones((k, k))), (0, 0), s)[..., None]
        ma = grow(np.maximum(cut(a, OUT["l3"], OUT["r3"]), cut(a, OUT["r3"], OUT["l3"])), 17, 3)
        hands = np.maximum(self.hands[0][0], self.hands[1][0])
        self.sleeve = np.zeros(b.shape[:2], np.float32)
        for q in SLEEVES:
            cv2.fillPoly(self.sleeve, [np.array(q, np.int32)], 1.0, cv2.LINE_AA)
        self.sleeve = cv2.GaussianBlur(self.sleeve, (0, 0), 1.0)
        # only the ends of the sleeves ever uncover anything
        ends = self.sleeve * np.clip((215 - np.abs(np.arange(b.shape[1]) - 382.0)) / 20, 0, 1)[None].astype(np.float32)
        fa, fp = a.astype(np.float32), plain.astype(np.float32)
        clean = fa * (1 - ma) + fp * ma
        plate = lambda m: self.b * (1 - m) + clean * m
        # apart they throw no shadow on her middle; joined, they do
        dark = np.zeros(b.shape[:2], np.float32)
        cv2.fillPoly(dark, [np.array([(384, 470), (425, 470), (448, 575), (425, 625), (405, 660), (352, 660), (345, 625), (360, 600)], np.int32)], 1.0)
        self.near, self.far = plate(grow(np.maximum(hands, ends), 11, 3)), plate(np.maximum(grow(np.maximum(hands, ends), 11, 3), cv2.GaussianBlur(dark, (0, 0), 6)[..., None]))

    def at(self, t: float) -> tuple[np.ndarray, np.ndarray]:
        """The picture and where her hands are in it. t 0 = apart, 1 = moment 4."""
        e = t * t * (3 - 2 * t)
        n = self.b.shape[0]
        where, moves, cuffs = np.zeros((n, n), np.float32), [], []
        near = np.clip((e - 0.86) / 0.14, 0, 1)  # the crack is only there once the palms meet
        for (al, p4, p3, cuff), bare in zip(self.hands, self.clean):
            al = bare * (1 - near) + al * near
            k = [0, 1, 4, 5, 6]  # the tip and the wrist say how the whole hand is turned; it keeps its shape
            c4, c3 = p4[k].mean(0), p3[k].mean(0)
            u, v = p4[k] - c4, p3[k] - c3
            turn = np.arctan2((u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]).sum(), (u * v).sum()) * (1 - e)
            R = np.array([[np.cos(turn), -np.sin(turn)], [np.sin(turn), np.cos(turn)]])
            M = np.concatenate([R, (c4 + (c3 - c4) * (1 - e) - R @ c4)[:, None]], 1)
            moves.append((al, M))
            cuffs.append(np.array(cuff, float) @ R.T + M[:, 2])
        src = np.array(CUFF4 + STILL, float)
        dst = np.concatenate(cuffs + [np.array(STILL, float)])
        out = self.far * (1 - e) + self.near * e
        q = np.clip(carry(self.sleeve, src, dst), 0, 1)[..., None]
        out = out * (1 - q) + carry(self.b, src, dst) * q
        for al, M in moves:
            q = np.clip(cv2.warpAffine(al, M, (n, n), flags=cv2.INTER_CUBIC), 0, 1)
            h = cv2.warpAffine(self.b, M, (n, n), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            out = out * (1 - q[..., None]) + h * q[..., None]
            where = np.maximum(where, q)
        return np.clip(out, 0, 255).astype(np.uint8), where


def joined(im: np.ndarray, ref: np.ndarray) -> np.ndarray:
    """Where the joined hands are in another moment: moment 4's outline, moved to where they are now."""
    g, r = (cv2.cvtColor(q, cv2.COLOR_BGR2GRAY) for q in (im, ref))
    _, _, _, at = cv2.minMaxLoc(cv2.matchTemplate(g[390:690, 260:500], r[425:650, 300:462], cv2.TM_CCOEFF_NORMED))
    dx, dy = at[0] + 260 - 300, at[1] + 390 - 425
    move = lambda k: [(x + dx, y + dy) for x, y in OUT[k]]
    return np.maximum(cut(im, move("l4"), move("r4")), cut(im, move("r4"), move("l4")))
