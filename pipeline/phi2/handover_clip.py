"""Nok handing the food across, made on this PC for free from generated/keys/handover/.

    python -m phi2.handover_clip [preview]      # -> app/public/packs/seq/handover.webp and the manifest (preview: a sheet only)

She is one picture that stays; her arm and the bag are cut from one picture (k1) and carried to where they are in k3, by points
measured on both: the bag as one sheet coming nearer, the arm by its own outline, her fist closed over the handles. So the bag,
the handles and her fingers are the same ones in every frame. The bag hangs: it is held where the handles go into her fist, so it
follows a little late, swings on past when the arm stops, gives under its own weight and settles (see hang()). Between the handles
there is nothing: whatever is behind the bag shows there. (The older clip began from k0, which shows another bag and another grip: it changed on the way.)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.interpolate import RBFInterpolator

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from phi2.palm_clip import COLS, FPS, PACKS, ROOT, S, TILE, bl, edges, fill, soft, step  # noqa: E402
from phi2.portrait_moves import put  # noqa: E402

KEYS = ROOT / "generated/keys/handover"
X0, Y0, SIDE = 4, 24, 1000
# the same points on k1 and on k3
BAG = np.array([
    (338, 421, 320, 258), (373, 430, 363, 272), (398, 490, 395, 360), (440, 588, 455, 500), (470, 660, 492, 580), (500, 730, 527, 680), (512, 790, 540, 750), (518, 862, 546, 850),
    (517, 960, 546, 982), (470, 951, 470, 970), (390, 955, 390, 972), (300, 957, 285, 974), (235, 960, 190, 977), (180, 970, 113, 990), (174, 958, 106, 977), (170, 920, 97, 925),
    (168, 845, 100, 850), (178, 788, 110, 765), (215, 680, 155, 640), (240, 608, 200, 520), (258, 564, 236, 440), (210, 795, 130, 765), (470, 790, 480, 757), (210, 872, 135, 870),
    (475, 870, 480, 862), (300, 552, 298, 424), (302, 592, 298, 485), (322, 610, 316, 503), (352, 598, 334, 498), (358, 588, 339, 494), (348, 495, 331, 395), (355, 640, 322, 560), (330, 800, 303, 770), (325, 900, 300, 890)], np.float32)
ARM = np.array([
    (240, 407, 205, 237), (262, 404, 240, 231), (330, 412, 300, 240), (355, 404, 350, 223), (367, 418, 371, 245), (345, 462, 328, 325), (337, 498, 319, 372), (320, 530, 308, 405), (250, 562, 230, 432),
    (212, 450, 178, 292), (195, 482, 174, 345), (150, 560, 140, 430), (118, 640, 108, 500), (80, 700, 84, 550), (45, 780, 74, 612), (28, 860, 76, 655), (30, 900, 82, 680), (55, 940, 95, 703), (90, 947, 112, 716),
    (165, 922, 135, 726), (237, 590, 218, 468), (215, 640, 195, 520), (190, 730, 165, 610), (180, 775, 140, 680), (130, 780, 125, 610)], np.float32)
BAG_EDGE = [(256, 566), (240, 608), (215, 680), (192, 745), (178, 790), (168, 845), (168.5, 890), (172, 922), (181, 942), (198, 954), (235, 959), (300, 957), (400, 953), (470, 951), (492, 947), (506, 935), (514, 912), (518, 862), (512, 790), (500, 730),
            (470, 660), (440, 588), (415, 530), (396.5, 490), (380, 455), (373, 434), (362, 425.5), (350, 422), (342, 421.5), (345, 440), (349.5, 472), (343, 490), (333, 504), (324, 520), (317, 541), (308, 548), (299, 548), (290, 545.5), (280, 544), (270, 547), (259, 560)]
# the opening you see through: her smallest finger, the inside of the left handle, the lip of the back of the bag, the right handle
GAP = [(303.8, 540), (304, 575), (305, 592), (308.5, 603), (313, 608), (317, 609.3), (320.5, 607.5), (323, 603.5), (328, 601.5), (336, 600), (350, 599), (354.6, 600.5), (357.6, 590), (358, 575), (356.5, 555), (353.5, 530), (351, 505), (350, 490), (349.3, 474), (344.5, 469), (338, 485), (328, 500), (318, 515), (308, 530)]
ARM_EDGE = [(236, 400), (262, 398), (325, 403), (333, 409), (342, 404), (352, 401), (363, 402), (371, 414), (370, 427), (360, 424), (350, 421), (342, 420), (342, 430), (344.5, 450), (345.5, 470), (341, 494), (332, 503), (323, 519), (316, 540), (307, 547), (299, 547), (290, 544.5), (280, 543), (270, 546), (258, 557), (246, 578), (233, 588), (222, 600), (217, 620), (212, 650), (207, 680), (198, 725), (192, 745), (176, 800),
            (170, 922), (92, 954), (48, 946), (22, 905), (18, 860), (36, 778), (72, 694), (108, 636), (142, 552), (190, 470), (212, 436)]


def poly(p: list, up: int = 4) -> np.ndarray:
    m = np.zeros((S * up // 4, S * up // 4), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(p, np.float32) * up / 4 * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    return bl(m.astype(np.float32) / 255, 0.8)


# both handles go on up inside her fist, so neither of their ends ever shows
STRAP = [(258, 566), (300, 556), (304, 520), (285, 505), (262, 515)]
OVER = [(341, 445), (341, 412), (352, 409), (366, 413), (371.5, 430), (362, 445)]
FIST = [(236, 396), (262, 394), (325, 399), (333, 407), (342, 402), (352, 399), (365, 400), (374, 414), (372, 428), (360, 424), (350, 421), (342, 420), (342, 430), (344.5, 450), (345.5, 470), (341, 494), (332, 503), (323, 519), (316, 540), (307, 547), (299, 547), (290, 544.5), (280, 543), (270, 546), (256, 558), (225, 562), (190, 480)]


# the end of her fist, from the top of the first finger round the four finger ends to where the smallest one meets the palm
HAND = [(238, 409), (247, 406.4), (256, 405.5), (267, 404.8), (277, 405.6), (287, 406), (300, 406), (313, 407), (322, 409), (330.5, 412.7), (336, 416.2), (340.6, 420.8), (344, 427), (346.3, 433.5), (347.4, 440), (347.9, 449), (347, 458), (344.6, 465), (343.6, 470), (343.9, 477), (342.8, 485), (340.4, 491.6), (337, 497.4), (333.2, 501.6), (332.6, 505), (331, 509.4), (328.6, 514), (325, 518.6), (321, 522.6), (321.7, 528), (321.5, 534), (320, 539),
        (317, 543.4), (313, 546.8), (308.5, 548.7), (304, 549), (299, 548), (294, 546.6), (288, 545.5), (281, 545.6), (275, 547.4), (268, 551), (255, 556)]
# her thumb, on the far side of the first finger: its tip shows past the end of it. The handle hid its under side, which is rounded off here
THUMB = [(318, 418), (326, 415.5), (334, 412.3), (341, 409.2), (347, 406.3), (351.5, 404.4), (356, 403.9), (360.5, 405.2), (364.6, 408.4), (367.6, 412.8), (369.2, 418), (369, 423.5), (366.8, 428.6), (362.6, 432.6), (356.5, 435.2), (349, 436.4), (340, 436), (328, 432)]
THUMB_AT = (-12.0, 8.0)  # moved in against the finger, now that no handle is held between them
# the top of the fist, how far each part of it moves down: the first knuckle stands up, the finger falls away from it
SLOPE = [(205, 0), (216, 0.9), (228, 2.0), (239, 1.7), (249, -0.3), (259, -2.4), (269, -3.2), (282, -1.9), (298, 2), (314, 6.5), (330, 11), (345, 13), (380, 13)]
# with the thumb moved in, it is carried by the finger beside it: its own two points on k3 are of a thumb pushed out by the handle, and blew it up
ARM_IN = np.concatenate([np.delete(ARM, [3, 4], 0), np.array([(344, 412, 320, 245), (357, 427, 335, 266)], np.float32)])
CORNERS = {(343.6, 470), (333.2, 501.6), (321, 522.6)}  # where one finger goes behind the next: these stay sharp


def smooth_poly(p: list) -> np.ndarray:
    """a curve through the points (straight only at the corners), filled at 8 times the size: its edge is one pixel wide and never stepped"""
    from scipy.interpolate import CubicSpline

    runs, now = [], [p[0]]
    for q in p[1:] + [p[0]]:
        now.append(q)
        if q in CORNERS or q == p[0]:
            runs.append(now)
            now = [q]
    out = []
    for r in runs:
        r = np.array(r, float)
        u = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(r, axis=0).T) ** 0.5)])
        v = np.linspace(0, u[-1], 12 * len(r))
        out.append(CubicSpline(u, r)(v) if len(r) > 3 else np.stack([np.interp(v, u, r[:, k]) for k in (0, 1)], 1))
    q = np.concatenate(out)
    x0, y0 = np.floor(q.min(0)).astype(int) - 4
    w, h = np.ceil(q.max(0)).astype(int) + 4 - (x0, y0)
    big = np.zeros((h * 8, w * 8), np.uint8)
    cv2.fillPoly(big, [np.round((q - (x0, y0)) * 8).astype(np.int32)], 255)
    m = np.zeros((S, S), np.float32)
    m[y0 : y0 + h, x0 : x0 + w] = cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    return m


class Pieces:
    def __init__(self) -> None:
        im = {k: cv2.imread(str(KEYS / f"{k}.png")) for k in ("k1", "k3")}
        g = cv2.cvtColor(im["k1"], cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
        self.gap = poly(GAP)
        lit = np.clip((bl(g, 1) - 0.17) / 0.1, 0, 1)
        bag, arm = poly(BAG_EDGE) * (1 - self.gap), poly(ARM_EDGE)
        self.arm = arm * np.maximum(lit, cv2.erode(arm, np.ones((15, 15)))) * (1 - self.gap)
        sure = lambda m: cv2.erode((m > 0.95).astype(np.uint8), np.ones((5, 5))) > 0
        clean = lambda m: np.where(sure(m), g, bl(fill(g, sure(m)), 0.8))
        tip = poly([(327, 402), (345, 402), (345, 424), (331, 421)])  # a fold of the handle lies over the root of the thumb: skin there instead
        self.ga, self.gb = clean(self.arm * (1 - bag) * (1 - tip)), clean(bag)
        thumb = bl(poly([(334, 408), (342, 400), (365, 398), (376, 414), (374, 430), (342, 424)]), 2)  # and it is lit no brighter than the fingers
        self.ga = self.ga * (1 - thumb) + np.minimum(self.ga, 0.6) * 0.86 * thumb
        self.bag, self.fist = np.maximum(np.maximum(bag, poly(STRAP)), poly(OVER)), poly(FIST) * self.arm
        self.hand(g, bag)
        # her, without the arm: from k1; where that is covered from k3; behind both, her other shoulder, turned over
        x = np.arange(S)
        over = im["k1"][:, np.clip(1060 - x, 0, S - 1)]
        dark = np.clip((330 - x)[None] / 30, 0, 1) * np.clip((np.arange(S) - 840)[:, None] / 30, 0, 1)
        over = over * (1 - dark[..., None]) + 28 * dark[..., None]
        far = lambda m, k: bl(cv2.dilate((m > 0.02).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))).astype(np.float32), 2.5)[..., None]
        _, _, m3, gap3, _ = self.pose(1.0)
        corners = poly([(166, 900), (174, 962), (180, 974), (240, 966), (470, 957), (521, 966), (521, 900)])  # the loose corners of the bag, which are not drawn
        c1, c3 = far(np.maximum(np.maximum(bag, corners), self.arm), 19), far(np.maximum(m3, gap3), 45)
        self.plate = np.clip(im["k1"] * (1 - c1) + (im["k3"] * (1 - c3) + over * c3) * c1, 0, 255).astype(np.uint8)
        self.k1 = im["k1"]
        # the apron below where the old, wider bag hung: its stripes run on down
        ys = np.arange(S)
        run = self.plate[np.clip(np.where(ys > 948, 1896 - ys, ys), 0, S - 1)]
        w = (np.clip((ys - 944) / 8, 0, 1)[:, None] * np.clip((x - 300)[None] / 20, 0, 1) * np.clip((640 - x)[None] / 20, 0, 1))[..., None]
        self.plate = np.clip(self.plate * (1 - w) + run * w, 0, 255).astype(np.uint8)

    def hand(self, g: np.ndarray, bag: np.ndarray) -> None:
        """Her fist by its own outline (HAND, read off k1 at ten times its size). The handle that lay across her first finger is gone, so the strip of
        skin it hid, 4 px wide, is carried on from the skin beside it and turned into shade."""
        ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
        area = np.maximum(np.clip((xs - 262) / 6, 0, 1) * (ys < 551), np.clip((xs - 246) / 6, 0, 1) * (ys < 440)) * (ys > 390)
        hand = smooth_poly(HAND)
        self.whole = np.clip(np.where(area > 0, self.arm * (1 - area) + hand * area, self.arm), 0, 1)
        self.fist = np.where(area > 0, self.fist * (1 - area) + hand * area, self.fist)
        strap = cv2.dilate((smooth_poly([(341, 421), (352, 422.5), (361, 423.5), (371, 429), (384, 460), (400, 503), (349.5, 503), (348, 474), (344.8, 450), (342.5, 432)]) > 0.02).astype(np.uint8), np.ones((3, 3))) > 0
        solid = (cv2.erode((hand > 0.98).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))) > 0) & ~strap
        src = solid.astype(np.float32)
        got, w = np.zeros_like(g), np.zeros_like(g)
        for s in (1.0, 2.0, 4.0, 8.0):  # the nearest skin first, wider only where there is none near
            n = cv2.GaussianBlur(src, (0, 0), s)
            take = np.clip(n / 0.08, 0, 1) * (1 - w)
            got, w = got + cv2.GaussianBlur(g * src, (0, 0), s) / np.maximum(n, 1e-6) * take, w + take
        made = np.where(solid, bl(1 - src, 0.7), 1.0)
        skin = g * (1 - made) + got / np.maximum(w, 1e-6) * made
        inside = cv2.distanceTransform((hand > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
        new = bl(strap.astype(np.float32), 1.5)
        turn = 1 - 0.42 * (1 - np.clip(inside / 8, 0, 1)) ** 1.5  # skin turns away from the light at its edge
        skin = skin * (1 - new + new * turn)
        self.ga = np.clip(np.where(area > 0, self.ga * (1 - area) + skin * area, self.ga), 0, 1).astype(np.float32)
        self.top(g)

    def top(self, g: np.ndarray) -> None:
        """The top of her fist: held level in k1, it read as cut straight across. The knuckle is raised, the finger slopes away from it, and
        the tip of her thumb is back, behind the end of the finger."""
        from scipy.interpolate import PchipInterpolator

        ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
        sx, sy = np.array(SLOPE, float).T
        d = PchipInterpolator(sx, sy)(np.clip(np.arange(S), sx[0], sx[-1])).astype(np.float32)[None]
        v = ys.copy()
        for _ in range(8):  # full at the top edge, nothing left of it by the second finger
            v = ys - d * (1 - step(402, 452, v)).astype(np.float32)
        look = lambda q: np.clip(cv2.remap(q.astype(np.float32), xs, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 0, 1)
        self.ga, self.whole, self.fist = look(self.ga), look(self.whole), look(self.fist)
        # the thumb
        mt = smooth_poly(THUMB)
        inside = cv2.distanceTransform((mt > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
        seen = (inside > 2.5) & (ys < 419 + 0.42 * np.maximum(xs - 356, 0)) & (xs + 0.9 * (ys - 412) * -1 > 335)
        n = [(cv2.GaussianBlur(g * seen, (0, 0), s), cv2.GaussianBlur(seen.astype(np.float32), (0, 0), s)) for s in (2.0, 6.0)]
        w = np.clip(n[0][1] / 0.15, 0, 1)
        full = n[0][0] / np.maximum(n[0][1], 1e-6) * w + n[1][0] / np.maximum(n[1][1], 1e-6) * (1 - w)
        keep = bl(seen.astype(np.float32), 0.8) * seen
        skin = g * keep + full * (1 - keep)
        skin = skin * (1 - 0.34 * step(414, 437, ys)) * (1 - 0.3 * (1 - np.clip(inside / 7, 0, 1)) ** 1.5)  # rounded: it turns from the light below and at its edge
        M = np.float32([[1, 0, THUMB_AT[0]], [0, 1, THUMB_AT[1]]])
        skin, mt = (cv2.warpAffine(q.astype(np.float32), M, (S, S), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) for q in (skin, mt))
        mt = np.clip(mt, 0, 1)
        close = cv2.distanceTransform((self.whole < 0.5).astype(np.uint8), cv2.DIST_L2, 5)
        skin = skin * (1 - 0.5 * np.exp(-close / 3.2))  # the shade the finger throws on it
        front = np.where(xs > 300, self.whole, 1.0)
        self.ga = (self.ga * front + np.clip(skin, 0, 1) * (1 - front)).astype(np.float32)
        self.whole = np.where(xs > 300, self.whole + mt * (1 - self.whole), self.whole)
        self.fist = np.maximum(self.fist, np.where(xs > 300, mt, 0))

    def pose(self, t: float, swing: float = 0.0, fore: float = 0.0, load: float = 0.0):
        """Arm and bag on a full frame: arm's light, bag's light, the matte of both, the opening between the handles, the bag's share, where from.
        `swing` is how far the bag hangs to the side (radians), `fore` how far its bottom is towards us, `load` how much heavier it pulls than at rest."""
        lerp = lambda q: q[:, :2] * (1 - t) + q[:, 2:] * t
        ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
        # the bag: one flat sheet coming nearer, held at her fingers, and swinging about them
        top = BAG[[0, 1]]
        pts = np.concatenate([BAG] + [top] * 12)
        H, _ = cv2.findHomography(pts[:, :2], lerp(pts), 0)
        grip = lerp(np.array([(345, 440, 335, 280)], np.float32))[0]
        long = lerp(np.array([(0, 950, 0, 980)], np.float32))[0, 1] - grip[1]
        ux, uy = xs - grip[0], ys - grip[1]
        qx, qy = ux.copy(), uy.copy()
        for _ in range(4):  # undo the hanging: nothing moves in the grip, more the further down
            far = np.clip(qy / long, 0, 1.3)
            a = swing * step(0.1, 0.55, far) * (0.85 + 0.25 * far)
            k = 1 + 0.055 * fore * step(0.1, 1.0, far)
            give = long * (0.012 * load * step(0.1, 0.5, far) + 0.016 * fore * step(0.2, 1.0, far))
            vx, vy = ux / k, uy - give
            qx, qy = np.cos(a) * vx + np.sin(a) * vy, -np.sin(a) * vx + np.cos(a) * vy
        rx, ry = qx + grip[0], qy + grip[1]
        I = np.linalg.inv(H)
        w = I[2, 0] * rx + I[2, 1] * ry + I[2, 2]
        bx, by = (I[0, 0] * rx + I[0, 1] * ry + I[0, 2]) / w, (I[1, 0] * rx + I[1, 1] * ry + I[1, 2]) / w
        # the food pulls the middle of the bottom down, and the loose corners ride up
        by = by - step(730, 955, by) * (1 + 0.5 * load) * (11 - 19 * np.clip(np.abs(bx - 343) / 172, 0, 1.1) ** 2.2)
        bx, by = bx.astype(np.float32), by.astype(np.float32)
        d = lerp(ARM)
        G = 90
        gy, gx = np.mgrid[0:G, 0:G].astype(np.float32) * (S / (G - 1))
        f = RBFInterpolator(d, ARM[:, :2] - d, smoothing=30.0)(np.stack([gx.ravel(), gy.ravel()], 1)).reshape(G, G, 2).astype(np.float32)
        off = cv2.remap(f, xs / S * (G - 1), ys / S * (G - 1), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        ax, ay = xs + off[..., 0], ys + off[..., 1]
        R = lambda q, u, v: np.clip(cv2.remap(q.astype(np.float32), u, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0), 0, 1)
        arm, fist = R(self.arm, ax, ay), R(self.fist, ax, ay)
        bag = R(self.bag, bx, by) * (1 - fist)
        m = arm + bag - arm * bag
        share = bag / np.maximum(m, 1e-3)
        return R(self.ga, ax, ay), R(self.gb, bx, by), m, R(self.gap, bx, by), (share, np.where(share > 0.5, bx, ax), np.where(share > 0.5, by, ay))


# Both handles in one closed fist. In k1 only the left handle goes into the bottom of her fist; the right one ran up outside the
# fingers to the thumb, so it read as a bag held by one side. The bag is therefore redrawn from its own picture: the body hangs a
# little lower and straight under the fist, and the two handles, each kept in one piece, run up side by side into the fist under her
# smallest finger. Nothing passes in front of, behind or between the fingers.
GRIP1, GRIP3 = (290.0, 545.0), (277.0, 424.0)  # the middle of the underside of the fist, on k1 and on k3
SC, NECK_Y, TOP_Y = 0.88, 655.0, 520.0  # how big the body is drawn, where the handles part from it, and how far up they go, inside the fist
SPL = lambda pts: (lambda q: __import__("scipy.interpolate", fromlist=["PchipInterpolator"]).PchipInterpolator(q[:, 0], q[:, 1]))(np.array(sorted((y, x) for x, y in pts), float))
# edges of the handles on k1 (x at each height): left handle's outer and inner edge, right handle's inner and outer edge
OLD = [SPL(p) for p in ([(262, 556), (258, 566), (249, 585), (240, 609)], [(303, 556), (304, 575), (305.5, 592), (312, 609)], [(343, 430), (349, 474), (353, 505), (357, 555), (358.5, 575), (352, 609)], [(371, 430), (380, 455), (397, 490), (415, 530), (440, 588), (450, 609)])]
BODY = lambda x, y: (291 + (x - 345) * SC, NECK_Y + (y - 609) * SC)
UNBODY = lambda x, y: (345 + (x - 291) / SC, 609 + (y - NECK_Y) / SC)


class Both(Pieces):
    def __init__(self) -> None:
        super().__init__()  # her, the arm, and what is behind them
        n = lambda i: BODY(float(OLD[i](609)), 609)[0]
        new = [SPL(p) for p in ([(275, TOP_Y), (273, 548), (258, 570), (240, 595), (221, 620), (207, 640), (n(0), NECK_Y)], [(289.5, TOP_Y), (289.5, 562), (287, 590), (278, 625), (n(1), NECK_Y)],
                                [(290.5, TOP_Y), (290.5, 562), (293, 590), (296, 625), (n(2), NECK_Y)], [(305, TOP_Y), (307, 548), (321, 570), (339, 595), (359, 620), (374, 640), (n(3), NECK_Y)])]
        ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
        mx, my = (v.astype(np.float32) for v in UNBODY(xs, ys))
        up = np.clip((NECK_Y - ys) / (NECK_Y - TOP_Y), 0, 1)
        sd = 4
        shape = np.zeros((S, S), np.float32)
        row = np.arange(int(TOP_Y) * sd, int(NECK_Y) * sd + sd) / sd
        lay = []
        for (o0, o1, n0, n1), reach in zip(((0, 1, 0, 1), (2, 3, 2, 3)), (52.0, 165.0)):
            y_old = 609 - reach * np.clip(0.62 * up + 0.38 * up**2, 0, 1)
            a, b = new[n0](np.clip(ys, TOP_Y, NECK_Y)), new[n1](np.clip(ys, TOP_Y, NECK_Y))
            u = (xs - a) / np.maximum(b - a, 1)
            A, B = OLD[o0](y_old), OLD[o1](y_old)
            big = np.zeros((S * sd, S * sd), np.uint8)
            cv2.fillPoly(big, [np.round(np.concatenate([np.stack([new[n0](row), row], 1), np.stack([new[n1](row), row], 1)[::-1]]) * sd).astype(np.int32)], 255)
            m = cv2.resize(big, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
            lay.append((m, (A + np.clip(u, 0.04, 0.96) * (B - A)).astype(np.float32), y_old.astype(np.float32)))
        look = lambda q, x, y: cv2.remap(q.astype(np.float32), x, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        raw = cv2.cvtColor(self.k1, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
        lower = np.array([p for p in BAG_EDGE if p[1] >= 588], float)  # the body, from one shoulder round to the other
        body = np.zeros((S * sd, S * sd), np.uint8)
        ring = [BODY(x, y) for x, y in [(float(OLD[0](609)), 609)] + [tuple(p) for p in lower if p[1] > 612] + [(float(OLD[3](609)), 609), (float(OLD[2](609)), 609), (336, 601), (328, 602.5), (323, 604.5), (317, 610), (float(OLD[1](609)), 609)]]
        cv2.fillPoly(body, [np.round(np.array(ring) * sd).astype(np.int32)], 255)
        body = cv2.resize(body, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        light, sx, sy = look(self.gb, mx, my), mx.copy(), my.copy()
        join = np.clip((NECK_Y + 5 - ys) / 10, 0, 1)
        for m, x, y in lay:
            w = np.clip(cv2.dilate(m, np.ones((3, 3))) * 1.0, 0, 1) * join
            light = light * (1 - w) + look(raw, x, y) * w
            sx, sy = np.where(w > 0.5, x, sx), np.where(w > 0.5, y, sy)
            shape = np.maximum(shape, m)
        self.new_bag = bl(np.maximum(shape, body), 0.6)
        crease = np.exp(-(((xs - 290) / 2.2) ** 2)) * np.clip((585 - ys) / 25, 0, 1)  # where one handle lies against the other
        under = np.clip((590 - ys) / 42, 0, 1) ** 1.3  # and the shade her fist throws on them
        self.new_light = np.clip(light * (1 - 0.45 * crease) * (1 - 0.42 * under), 0, 1)
        self.sx, self.sy = sx, sy
        hole = np.concatenate([np.stack([new[1](row), row], 1), np.stack([new[2](row), row], 1)[::-1]])
        big = np.zeros((S * sd, S * sd), np.uint8)
        cv2.fillPoly(big, [np.round(hole * sd).astype(np.int32)], 255)
        self.new_gap = np.clip(cv2.resize(big, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255 - self.new_bag, 0, 1) * (ys > 562)

    def held(self, t: float, swing: float = 0.0, fore: float = 0.0, load: float = 0.0):
        """as pose(), for the bag held by both handles"""
        lerp = lambda q: q[:, :2] * (1 - t) + q[:, 2:] * t
        ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
        gx, gy = GRIP1[0] * (1 - t) + GRIP3[0] * t, GRIP1[1] * (1 - t) + GRIP3[1] * t
        k0 = 1 + 0.21 * t
        long = (961 - GRIP1[1]) * k0
        ux, uy = xs - gx, ys - gy
        qx, qy = ux.copy(), uy.copy()
        for _ in range(4):
            far = np.clip(qy / long, 0, 1.3)
            a = swing * step(0.0, 0.35, far) * (0.85 + 0.25 * far)
            k = 1 + 0.055 * fore * step(0.1, 1.0, far)
            give = long * (0.012 * load * step(0.1, 0.5, far) + 0.016 * fore * step(0.2, 1.0, far))
            vx, vy = ux / k, uy - give
            qx, qy = np.cos(a) * vx + np.sin(a) * vy, -np.sin(a) * vx + np.cos(a) * vy
        near = 1 + 0.05 * t * np.clip(qy / long, 0, 1.2)  # the bottom is nearest to us
        bx, by = (qx / (k0 * near) + GRIP1[0]).astype(np.float32), (qy / k0 + GRIP1[1]).astype(np.float32)
        by = (by - step(760, 958, by) * (1 + 0.5 * load) * (9 - 16 * np.clip(np.abs(bx - 291) / 152, 0, 1.1) ** 2.2)).astype(np.float32)
        d = lerp(ARM_IN)
        G = 90
        hy, hx = np.mgrid[0:G, 0:G].astype(np.float32) * (S / (G - 1))
        f = RBFInterpolator(d, ARM_IN[:, :2] - d, smoothing=30.0)(np.stack([hx.ravel(), hy.ravel()], 1)).reshape(G, G, 2).astype(np.float32)
        off = cv2.remap(f, xs / S * (G - 1), ys / S * (G - 1), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        ax, ay = xs + off[..., 0], ys + off[..., 1]
        R = lambda q, u, v: np.clip(cv2.remap(q.astype(np.float32), u, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0), 0, 1)
        arm, fist = R(self.whole, ax, ay), R(self.fist, ax, ay)
        bag = R(self.new_bag, bx, by) * (1 - fist)
        m = arm + bag - arm * bag
        share = bag / np.maximum(m, 1e-3)
        fx, fy = (cv2.remap(q, bx, by, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for q in (self.sx, self.sy))
        return R(self.ga, ax, ay), R(self.new_light, bx, by), m, R(self.new_gap, bx, by) * (1 - fist), (share, np.where(share > 0.5, fx, ax), np.where(share > 0.5, fy, ay))


def hang() -> list[tuple]:
    """(how far the arm is, swing, fore, load) for every frame. The bag is a weight on a line: the arm's own speeding up and slowing down
    drives it, so it hangs back as she sets off, carries on past when she stops, and dies away."""
    n = {"wait": 14, "give": 30, "settle": 38, "end": 18}
    sub, T = 20, n["give"] / FPS
    dt = 1 / FPS / sub
    s = lambda u: float(soft(np.clip(u / T, 0, 1)))
    out, th, om, fo, vf, lo, vl = [(0.0, 0.0, 0.0, 0.0)] * n["wait"], 0.0, 0.0, 0.0, 0.0, 0.0, 0.0
    total = n["give"] + n["settle"]
    for i in range(total):
        for k in range(sub):
            u = (i + k / sub) / FPS
            acc = (s(u + 0.01) - 2 * s(u) + s(u - 0.01)) / 1e-4 * T * T / 5.8  # about -1 to 1
            om += (-((2 * np.pi / 1.1) ** 2) * th - 4.0 * om + 1.15 * acc) * dt
            th += om * dt
            vf += (-((2 * np.pi / 1.0) ** 2) * fo - 4.0 * vf - 36.0 * acc) * dt
            fo += vf * dt
            vl += (-((2 * np.pi / 0.42) ** 2) * lo - 11.0 * vl + 200.0 * acc) * dt
            lo += vl * dt
        rest = 1 - float(step(total - 14, total - 1, i))
        out.append((s((i + 1) / FPS), *(round(float(v * rest), 5) for v in (th, fo, lo))))
    return out + [(1.0, 0.0, 0.0, 0.0)] * n["end"]


def main(preview: bool) -> None:
    from phi_depth import Engine, Matter

    P = Both()
    tl = hang()
    first: dict = {}
    order = [first.setdefault(t, len(first)) for t in tl]
    kept = ROOT / "pipeline/work/handover_depth.npz"
    if not kept.exists():
        eng, mat = Engine(), Matter()
        z = lambda q: cv2.resize(np.asarray(eng.da._run(cv2.cvtColor(q, cv2.COLOR_BGR2RGB).astype(np.float32) / 255, 518)[0], np.float32), (S, S), interpolation=cv2.INTER_CUBIC)
        np.savez_compressed(kept, a=mat.alpha(cv2.cvtColor(P.plate, cv2.COLOR_BGR2RGB).astype(np.float32) / 255, "portrait"), z=z(P.plate), z1=z(P.k1))
    q = np.load(kept)
    body = bl(cv2.erode(q["a"], np.ones((5, 5))), 1.5)
    ok = cv2.erode((q["a"] > 0.9).astype(np.uint8), np.ones((9, 9))) > 0
    lo, hi = np.percentile(q["z"][ok], [1, 99])
    zb = bl(fill(np.clip((q["z"] - lo) / (hi - lo), 0, 1.1), ok), 5) * 0.24 + 0.36
    hm = cv2.erode((np.maximum(P.arm, P.bag) > 0.9).astype(np.uint8), np.ones((7, 7))) > 0
    zl = bl(fill(q["z1"], hm), 6)
    lo, hi = np.percentile(zl[hm], [3, 97])
    zl = np.clip((zl - lo) / (hi - lo), 0, 1)
    ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
    # her: skin a step up, clothes kept down, the stripes of the apron softened so they do not beat against the rows of dots
    B, _, Rr = cv2.split(bl(P.plate.astype(np.float32) / 255, 2.5))
    g = cv2.cvtColor(P.plate, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    skin = bl(((Rr - B > 0.07) | (ys < 440)).astype(np.float32), 4)
    det = g - bl(g, 7)
    flesh = np.clip(1.5 * np.power(np.clip(g, 0, 1), 1.05) + 0.55 * det + 0.02, 0, 1)
    cloth = np.clip(0.03 + 1.25 * bl(g, 3.2), 0, 1)  # light enough that her shirt is seen through the opening of the bag, as it is in the picture
    her = flesh * skin + cloth * (1 - skin)
    # the lit ends of her hair stay dark: as dots they were loose specks beside the handle
    ends = bl((np.abs(Rr - B) < 0.06).astype(np.float32), 1.5) * step(300, 350, ys) * (ys < 480) * np.maximum(step(440, 425, xs), step(612, 627, xs))
    her = her * (1 - ends) + np.minimum(her, 0.1) * ends
    low = np.clip((1012 - ys) / 190, 0, 1) ** 1.2 * np.clip((1000 - xs) / 90, 0, 1)

    def cut(q_: np.ndarray, edge: int = 0) -> np.ndarray:
        big = cv2.copyMakeBorder(q_.astype(np.float32), 0, 64, 0, 64, cv2.BORDER_REPLICATE if edge else cv2.BORDER_CONSTANT)
        return cv2.resize(big[Y0 : Y0 + SIDE, X0 : X0 + SIDE], (TILE, TILE), interpolation=cv2.INTER_AREA)

    keys = sorted(first, key=first.get)
    rows = -(-len(keys) // COLS)
    At, De = np.zeros((rows * TILE, COLS * TILE, 4), np.uint8), np.full((rows * TILE, COLS * TILE), 128, np.uint8)
    for i, key in enumerate(keys):
        t = key[0]
        la, lb, m, gap, (bag, px, py) = P.held(*key)
        arm_l = np.clip(1.42 * np.power(la, 1.05) + 0.6 * (la - bl(la, 7)), 0, 1)
        bag_l = np.clip(1.02 * np.power(lb, 1.2) + 0.45 * (lb - bl(lb, 6)), 0, 0.92)  # white plastic, but never a blank white
        layer = arm_l * (1 - bag) + bag_l * bag
        shade = 1 - 0.55 * np.clip(1.4 * bl(np.roll(m, (8, 8), (0, 1)), 18), 0, 0.85)
        edge = np.clip((1016 - ys) / 60, 0, 1)
        out = her * body * low * shade
        out = out * (1 - m) + layer * m * edge
        # arm and bag are one shape, with no hairline where they meet. The opening keeps the light of what is behind it (her shirt, or nothing: no light, no
        # dots), so it is seen through, without a ragged little hole where her shoulder ends inside it
        whole = np.maximum(m, cv2.morphologyEx(np.maximum(m, gap), cv2.MORPH_CLOSE, np.ones((9, 9))))
        al = np.maximum(body * low, whole * edge)
        shape = np.maximum(body, whole)
        near = bl(cv2.dilate(np.maximum(m, gap), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))), 5)
        hz = 0.6 + 0.05 * t + 0.07 * cv2.remap(zl, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        inside = np.maximum(m, gap) > 0.6
        d = zb * (1 - near) + bl(fill(hz, inside), 4) * near  # only a little nearer than she is: a deep step tears a black strip open beside the bag
        y, x = (i // COLS) * TILE, (i % COLS) * TILE
        li, ma = edges(cut(out), cut(shape), cut(al))
        At[y : y + TILE, x : x + TILE, :3] = (li * 255)[..., None].astype(np.uint8)
        At[y : y + TILE, x : x + TILE, 3] = (ma * 255).astype(np.uint8)
        De[y : y + TILE, x : x + TILE] = np.clip(cut(d, 1) * 255, 0, 255).astype(np.uint8)
    if preview:
        print([tuple(round(v, 3) for v in k) for k in keys])
        cv2.imwrite(str(ROOT / "pipeline/work/handover-plate.png"), P.plate)
        cv2.imwrite(str(ROOT / "pipeline/work/handover-preview.png"), At[..., 0])
        cv2.imwrite(str(ROOT / "pipeline/work/handover-preview-depth.png"), De)
        return print(len(tl), "frames,", len(keys), "pictures")
    put(Image.fromarray(At), PACKS / "seq/handover.webp", quality=88, method=4, exact=True)
    put(Image.fromarray(De), PACKS / "seq/handover.depth.webp", lossless=True, quality=100, method=6)
    mp = PACKS / "manifest.json"
    man = json.loads(mp.read_text(encoding="utf-8"))
    man["sequences"]["handover"] = {"image": "seq/handover.webp", "depth": "seq/handover.depth.webp", "credit": "AI-generated (image model), depth by Depth Anything V2. Not real people.",
                                    "who": "nok", "fps": float(FPS), "frames": len(tl), "cols": COLS, "rows": rows, "tile": [TILE, TILE], "depth_map": {"offset": 0.5, "scale": 0.7},
                                    "key_frame": 70, "linger": None, "end_fade": 0.4, "rows_of_dots": 256, "whole_frames": True, "order": order}
    mp.write_text(json.dumps(man, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(tl), "frames", len(keys), "pictures", [round((PACKS / "seq" / n_).stat().st_size / 1024) for n_ in ("handover.webp", "handover.depth.webp")], "kB")


if __name__ == "__main__":
    main("preview" in sys.argv)
