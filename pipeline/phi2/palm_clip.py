"""Fah's palm on the glass, made on this PC for free from generated/keys/palm/.

    python -m phi2.palm_clip [preview]      # -> app/public/packs/seq/palm.webp and the manifest (preview: a sheet only)

Her hand is one picture of a hand all the way through (k3), on its own layer, moved the way a hand moves: each finger keeps its
length and turns at its knuckle, and the palm follows. Nothing is ever blended between two hands, so no finger can break up or
show twice. Where the fingers end up was measured on the picture of the open hand (k4). Her face goes from one picture to the
next by its landmarks, so eyes and mouth move there rather than fade over each other.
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
from phi2.portrait_moves import PACKS, put  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
KEYS = ROOT / "generated/keys/palm"
S, TILE, FPS, COLS = 1024, 384, 24, 8
X0, Y0, SIDE = 40, 24, 1000  # the part of the picture that is kept (it runs past the right and bottom edges, which are black)
A = lambda *p: np.array(p, np.float32)

# each finger: knuckle and tip on the raised hand (k3), and on the open one (k4)
FINGERS = {
    "index": (A(794, 598), A(801, 385), A(749, 678), A(717, 463)),
    "middle": (A(847, 594), A(844, 355), A(818, 666), A(820, 427)),
    "ring": (A(896, 600), A(888, 386), A(876, 680), A(895, 463)),
    "pinky": (A(945, 616), A(943, 458), A(936, 710), A(985, 555)),
    "thumb": (A(737, 722), A(713, 563), A(683, 813), A(600, 675)),
}
HALF = {"index": 27, "middle": 23, "ring": 23, "pinky": 21, "thumb": 27}
# the gaps where one finger lies against the next (k3): the only edges the picture itself does not give
GAPS = {
    "im": [(823, 350), (820.5, 400), (820.5, 440), (820.5, 520), (821.5, 560), (822, 598)],
    "mr": [(866, 350), (866.5, 400), (867.5, 440), (869, 520), (870.5, 560), (871.5, 594)],
    "rp": [(915, 440), (921, 500), (921, 560), (921.5, 616)],
    "tp": [(730, 555), (746, 580), (753, 602), (757.5, 625), (757.5, 645), (759, 662), (763.5, 692), (790, 722)],
    "il": [(794, 380), (781, 398), (771, 440), (766, 500), (764, 560), (761, 600), (761, 640)],
}
SIDES = {"index": ("il", "im"), "middle": ("im", "mr"), "ring": ("mr", "rp"), "pinky": ("rp", None), "thumb": (None, "tp")}
PALM = np.array([  # the rest of the hand and the wrist, on k3 and on k4
    (712, 750, 663, 838), (740, 795, 695, 890), (770, 835, 735, 930), (822, 870, 778, 957), (850, 915, 800, 992), (888, 1015, 838, 1075),
    (970, 640, 956, 735), (976, 690, 951, 790), (974, 740, 945, 840), (966, 790, 935, 885), (960, 818, 927, 915), (975, 860, 943, 965),
    (1005, 930, 972, 1030), (1024, 985, 990, 1085), (870, 720, 822, 795), (890, 800, 850, 882), (764, 692, 704, 783), (800, 660, 752, 738),
    (820, 594, 782, 668), (871, 590, 849, 665), (921, 613, 907, 698)], np.float32)
SMALL, SLIM, LIFT = 0.77, 0.94, 58
OUT = np.array([(763, 604), (792, 594), (820, 596), (846, 588), (871, 592), (896, 594), (921, 615), (946, 612), (969, 616), (984, 690), (982, 760), (968, 812), (1040, 960), (1040, 1040), (880, 1040), (840, 920), (818, 880), (766, 840), (700, 760), (704, 742), (764, 690)], np.int32)

soft = lambda x: (lambda u: u * u * u * (u * (u * 6 - 15) + 10))(np.clip(x, 0, 1))
step = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))


def grey(name: str) -> np.ndarray:
    return cv2.cvtColor(cv2.imread(str(KEYS / f"{name}.png")), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255


bl = lambda q, k: cv2.GaussianBlur(q, (0, 0), k)


class Hand:
    def __init__(self) -> None:
        g = grey("k3")
        # the hand alone: far brighter than the hair, the shirt and the wall behind it
        m = np.clip((cv2.GaussianBlur(g, (0, 0), 0.8) - 0.2 + 0.075 * step(770, 850, np.mgrid[0:S, 0:S][0])) / 0.12, 0, 1)  # the wrist lies in shade
        near = np.zeros((S, S), np.uint8)
        cv2.fillPoly(near, [OUT], 1)
        for n, (b, t, _, _) in FINGERS.items():
            ax = (t - b) / np.linalg.norm(t - b)
            cv2.line(near, tuple(int(v) for v in b), tuple(int(v) for v in t - ax * 14), 1, HALF[n] * 2 + 13)
        m = m * cv2.GaussianBlur(cv2.dilate(near, np.ones((5, 5))).astype(np.float32), (0, 0), 1)
        for q in ("im", "mr", "rp", "tp"):  # fingers that touch are still two fingers
            line = np.array(GAPS[q][3:-1] if q == "tp" else [(x, y - 9 * (y > 590)) for x, y in GAPS[q]])
            cv2.polylines(m, [np.round(line * 16).astype(np.int32)], False, 0.0, 2, cv2.LINE_AA, 4)
        # stray hairs and the rim of the shirt are not the hand; creases inside it are not holes
        opened = cv2.morphologyEx((m > 0.5).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
        m = m * np.clip(bl(cv2.dilate(opened, np.ones((3, 3))).astype(np.float32), 0.7) * 1.3, 0, 1)
        cs, _ = cv2.findContours(opened, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        solid = cv2.drawContours(np.zeros_like(opened), [max(cs, key=cv2.contourArea)], -1, 1, -1)
        _, lab, st, _ = cv2.connectedComponentsWithStats(solid)
        m = m * cv2.dilate((lab == 1 + st[1:, 4].argmax()).astype(np.uint8), np.ones((5, 5)))
        # creases inside the hand are not gaps in it
        self.m = np.maximum(m, cv2.GaussianBlur(cv2.erode(solid, np.ones((7, 7))).astype(np.float32), (0, 0), 1.2))
        # the edge pixels take the skin beside them, not the dark behind
        core = cv2.erode(solid, np.ones((7, 7)))
        far, lb = cv2.distanceTransformWithLabels(1 - core, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        at = np.zeros(lb.max() + 1, np.float32)
        at[lb[core > 0]] = g[core > 0]
        edge = cv2.GaussianBlur(at[lb], (0, 0), 1)
        self.g = np.where(core > 0, g, np.maximum(g, edge * np.clip(1 - 0.035 * far, 0.7, 1)))
        p = np.zeros((S, S), np.uint8)
        cv2.fillPoly(p, [OUT], 1)
        self.palm = cv2.GaussianBlur(p.astype(np.float32), (0, 0), 1.2)
        self.z = None

    def pose(self, open_: float, press: float, dx: float, dy: float, turn: float, size: float):
        """The hand on a full frame: brightness, matte, and where each pixel came from. The picture's hand is a big one for her: it is drawn
        at SMALL of its size and a touch slimmer (SLIM), which on the glass, nearer than her face, makes it a woman's hand."""
        ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
        # undo the move of the whole hand first: it turns and grows about the wrist
        c = A(850, 960)
        ca, sa = float(np.cos(-turn)), float(np.sin(-turn))
        qx, qy = xs - c[0] - dx, ys - c[1] - dy
        qy = qy + LIFT
        x, y = (qx * ca - qy * sa) / (size * SMALL * SLIM) + c[0], (qx * sa + qy * ca) / (size * SMALL) + c[1]
        shift = A(-46, 80)
        src, dst, bones = [PALM[:, :2]], [(PALM[:, :2] + shift) * (1 - open_) + PALM[:, 2:] * open_], []
        for name, (b, t, b1, t1) in FINGERS.items():
            v0, v1 = t - b, t1 - b1
            a0, a1 = np.arctan2(v0[1], v0[0]), np.arctan2(v1[1], v1[0])
            ln = np.linalg.norm(v0) * (1 - open_) + np.linalg.norm(v1) * open_
            an = a0 + (a1 - a0) * open_
            nb = (b + shift) * (1 - open_) + b1 * open_
            k, r = ln / np.linalg.norm(v0), an - a0
            M = k * np.array([[np.cos(r), -np.sin(r)], [np.sin(r), np.cos(r)]], np.float32)
            bones.append((name, b, v0, nb, np.linalg.inv(M).astype(np.float32)))
            ax = v0 / np.linalg.norm(v0)
            n = A(-ax[1], ax[0])
            for s in (0.02, 0.15, 0.3):
                wd = HALF[name]
                for side in (-1, 0, 1):
                    q = b + v0 * s + n * side * wd
                    src.append(q[None]), dst.append(((M @ (q - b)) + nb)[None])
        s, d = np.concatenate(src), np.concatenate(dst)
        G = 80
        gy, gx = np.mgrid[0:G, 0:G].astype(np.float32) * (1500 / (G - 1)) - 100
        f = RBFInterpolator(d, s - d, smoothing=2.0)(np.stack([gx.ravel(), gy.ravel()], 1)).reshape(G, G, 2).astype(np.float32)
        x, y = x.astype(np.float32), y.astype(np.float32)
        u, v = (x + 100) / 1500 * (G - 1), (y + 100) / 1500 * (G - 1)
        off = cv2.remap(f, u, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        px, py = x + off[..., 0], y + off[..., 1]
        R = lambda q, a, b, e=0.0: cv2.remap(q, a.astype(np.float32), b.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=e)
        # below the picture the forearm goes on
        py = np.minimum(py, S - 2)
        al = np.clip(R(self.m, px, py) * R(self.palm, px, py), 0, 1)
        lum, sx, sy = R(self.g, px, py), px, py
        for name, b, v0, nb, Mi in bones:
            ux, uy = x - nb[0], y - nb[1]
            rx, ry = Mi[0, 0] * ux + Mi[0, 1] * uy + b[0], Mi[1, 0] * ux + Mi[1, 1] * uy + b[1]
            L = float(np.linalg.norm(v0))
            ax = v0 / L
            along = lambda a_, b_: ((a_ - b[0]) * ax[0] + (b_ - b[1]) * ax[1]) / L
            k = step(0.0, 0.26, along(rx, ry))
            fx, fy = px * (1 - k) + rx * k, py * (1 - k) + ry * k
            s_ = along(fx, fy)
            off_ = np.abs((fx - b[0]) * -ax[1] + (fy - b[1]) * ax[0])
            left, right = SIDES[name]
            lim = lambda q: np.interp(fy, [v[1] for v in GAPS[q]], [v[0] for v in GAPS[q]])
            fa = np.clip(R(self.m, fx, fy), 0, 1) * step(-0.1, 0.02, s_) * (off_ < HALF[name] + 14) * (s_ < 1.1)
            if left:
                fa = fa * np.clip(fx - lim(left) + 0.5, 0, 1)
            if right:
                fa = fa * np.clip(lim(right) - fx + 0.5, 0, 1)
            fl = R(self.g, fx, fy)
            # pressed on the glass the tips go a little pale, softly
            fl = fl * (1 + 0.1 * press * np.exp(-(((s_ - 0.88) / 0.11) ** 2) - (off_ / 15) ** 2))
            lum = lum * (1 - fa) + fl * fa
            sx, sy = np.where(fa > 0.5, fx, sx), np.where(fa > 0.5, fy, sy)
            al = al * (1 - fa) + fa
        return lum, al, (sx, sy)


class Body:
    """Her head and shoulders: neutral, sad, and looking down, by landmarks."""

    def __init__(self) -> None:
        from phi_depth import Engine, Face, Matter

        face, eng, mat = Face(), Engine(), Matter()
        rgb = {k: cv2.cvtColor(cv2.imread(str(KEYS / f"{k}.png")), cv2.COLOR_BGR2RGB) for k in ("k0", "k1", "k5", "k3")}
        self.g = {k: cv2.cvtColor(v, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255 for k, v in rgb.items()}
        self.p = {k: np.asarray(face.landmarks(v.astype(np.float32) / 255)[0], np.float32)[:, :2] for k, v in rgb.items()}
        kept = ROOT / "pipeline/work/palm_depth.npz"
        z = lambda k: cv2.resize(np.asarray(eng.da._run(rgb[k].astype(np.float32) / 255, 518)[0], np.float32), (S, S), interpolation=cv2.INTER_CUBIC)
        if not kept.exists():
            np.savez_compressed(kept, a=np.maximum(mat.alpha(rgb["k1"].astype(np.float32) / 255, "portrait"), 0), z=z("k1"), zh=z("k3"))
        q = np.load(kept)
        self.a, self.z, self.zh = q["a"], q["z"], q["zh"]
        # only the face of the last picture is used: the hand in it is a different one
        m = np.zeros((S, S), np.uint8)
        cv2.fillConvexPoly(m, cv2.convexHull(self.p["k5"].astype(np.int32)), 1)
        self.face = cv2.GaussianBlur(cv2.erode(m, np.ones((31, 31))).astype(np.float32), (0, 0), 9)

    def field(self, a: str, b: str) -> np.ndarray:
        pa, pb = self.p[a], self.p[b]
        ring = np.array([(x, y) for x in np.linspace(0, S, 9) for y in np.linspace(0, S, 9) if x in (0, S) or y in (0, S) or y > 760], np.float32)
        s, d = np.concatenate([pa[:468], ring]), np.concatenate([pb[:468] - pa[:468], 0 * ring])
        G = 128
        gy, gx = np.mgrid[0:G, 0:G].astype(np.float32) * (S / (G - 1))
        f = RBFInterpolator(s, d, smoothing=4.0)(np.stack([gx.ravel(), gy.ravel()], 1)).reshape(G, G, 2).astype(np.float32)
        return cv2.resize(f, (S, S), interpolation=cv2.INTER_CUBIC)

    def morph(self, a: str, b: str, t: float, only: np.ndarray | None = None) -> np.ndarray:
        if not hasattr(self, "f"):
            self.f = {}
        f = self.f.setdefault((a, b), None)
        if f is None:
            f = self.f[(a, b)] = self.field(a, b)
        ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
        ux, uy = xs.copy(), ys.copy()
        for _ in range(8):
            q = cv2.remap(f, ux, uy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            ux, uy = xs - q[..., 0] * t, ys - q[..., 1] * t
        q = cv2.remap(f, ux, uy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        A_ = cv2.remap(self.g[a], ux, uy, cv2.INTER_CUBIC)
        B_ = cv2.remap(self.g[b], ux + q[..., 0], uy + q[..., 1], cv2.INTER_CUBIC)
        w = t if only is None else t * only
        return A_ * (1 - w) + B_ * w


def timeline() -> list[tuple]:
    """(face from, to, how far, hand or None) for every frame."""
    out = []
    n = {"calm": 12, "sad": 16, "wait": 5, "rise": 30, "hold": 24, "down": 14, "end": 28}
    for _ in range(n["calm"]):
        out.append(("k0", "k1", 0.0, None))
    for i in range(n["sad"]):
        out.append(("k0", "k1", float(soft((i + 1) / n["sad"])), None))
    for _ in range(n["wait"]):
        out.append(("k0", "k1", 1.0, None))
    for i in range(n["rise"]):
        u = (i + 1) / n["rise"]
        up = 1 - (1 - min(1, u / 0.86)) ** 2.4 if u < 0.86 else 1.0  # quick from below, slowing to a stop at the glass
        up = up * step(-0.12, 0.2, u)
        out.append(("k0", "k1", 1.0, (float(soft((u - 0.42) / 0.56)), float(step(0.8, 1, u)), 26 * (1 - up), 700 * (1 - up), 0.16 * (1 - up), 0.94 + 0.06 * float(soft((u - 0.3) / 0.7)))))
    rest = (1.0, 1.0, 0.0, 0.0, 0.0, 1.0)
    for _ in range(n["hold"]):
        out.append(("k0", "k1", 1.0, rest))
    for i in range(n["down"]):
        out.append(("k1", "k5", float(soft((i + 1) / n["down"])), rest))
    for _ in range(n["end"]):
        out.append(("k1", "k5", 1.0, rest))
    return out


def fill(q: np.ndarray, ok: np.ndarray) -> np.ndarray:
    _, lab = cv2.distanceTransformWithLabels(1 - ok.astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    at = np.zeros(lab.max() + 1, np.float32)
    at[lab[ok]] = q[ok]
    return np.where(ok, q, at[lab]).astype(np.float32)


def edges(lum: np.ndarray, shape: np.ndarray, al: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """One small picture's light and matte, ready to pack: the matte alone draws the outline, two or three pixels soft, and the light runs on
    past it, so an edge is a smooth line in the dots and is never darkened twice."""
    near = bl(lum, 1.6) / np.maximum(bl(shape, 1.6), 0.02)
    k = np.clip((shape - 0.6) / 0.38, 0, 1)
    return np.clip(lum * k + near * (1 - k) * (bl(shape, 1.6) > 0.02), 0, 1), np.clip(bl(al, 0.85), 0, 1)


def main(preview: bool) -> None:
    tl = timeline()
    first: dict = {}
    order = [first.setdefault(t if t[2] not in (0.0,) else ("k0", "k1", 0.0, t[3]), len(first)) for t in tl]
    order = [first[t] if t in first else o for t, o in zip(tl, order)]
    B, H = Body(), Hand()
    body = bl(cv2.erode(B.a, np.ones((5, 5))), 1.5)
    ok = cv2.erode((B.a > 0.9).astype(np.uint8), np.ones((9, 9))) > 0
    lo, hi = np.percentile(B.z[ok], [1, 99])
    zb = bl(fill(np.clip((B.z - lo) / (hi - lo), 0, 1.1), ok), 4) * 0.21 + 0.35
    hm = cv2.erode((H.m > 0.9).astype(np.uint8), np.ones((7, 7))) > 0
    zh = bl(fill(B.zh, hm), 5)
    lo, hi = np.percentile(zh[hm], [3, 97])
    # the hand is only a little nearer than she is: it already grows as it comes, and a deep step would tear a black strip open beside it
    # (packs.ts takes everything nearer than 0.6 for the hand, which stays a moment longer than she does)
    zh = 0.64 + 0.07 * np.clip((zh - lo) / (hi - lo), 0, 1)
    ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)

    def cut(q: np.ndarray, edge: float = 0.0) -> np.ndarray:
        big = cv2.copyMakeBorder(q.astype(np.float32), 0, 64, 0, 64, cv2.BORDER_CONSTANT if edge == 0 else cv2.BORDER_REPLICATE)
        return cv2.resize(big[Y0 : Y0 + SIDE, X0 : X0 + SIDE], (TILE, TILE), interpolation=cv2.INTER_AREA)

    keys = sorted(first, key=first.get)
    rows = -(-len(keys) // COLS)
    At, De = np.zeros((rows * TILE, COLS * TILE, 4), np.uint8), np.full((rows * TILE, COLS * TILE), 128, np.uint8)
    low = np.clip((1010 - ys) / 170, 0, 1) ** 1.2 * np.clip((xs - 44) / 70, 0, 1) * np.clip((1024 - xs) / 60, 0, 1)
    # her throat goes into the dark by itself: at full light it ended in a hard bright curve at the collar, which hardly shows
    throat = 1 - 0.86 * step(0, 1, ((ys - 690) / 165 + 0.25 * ((xs - 512) / 130) ** 2) * (ys > 660))
    for i, (a, b, t, hand) in enumerate(keys):
        g = B.morph(a, b, t, B.face if b == "k5" else None)
        det = g - bl(g, 7)
        face = np.clip(1.5 * np.power(np.clip(g, 0, 1), 1.05) + 0.55 * det + 0.02, 0, 1)
        out, al, d, shape = face * body * low * throat, body * low, zb.copy(), body
        if hand:
            lum, ha, (sx, sy) = H.pose(*hand)
            hd = lum - bl(lum * ha, 7) / np.maximum(bl(ha, 7), 1e-3)
            hl = np.clip(1.28 * np.power(np.clip(lum, 0, 1), 1.0) + 1.1 * hd * ha, 0, 1)
            end = np.clip((1020 - ys) / 130, 0, 1) ** 1.2  # the forearm goes into the dark at the bottom, not at a line
            shade = 1 - 0.6 * np.clip(1.4 * bl(np.roll(ha, (8, -6), (0, 1)), 16), 0, 0.85)
            out = out * shade * (1 - ha) + hl * ha * end
            al = np.maximum(al * (1 - ha), ha * end)
            shape = np.maximum(body, ha)
            near = bl(cv2.dilate(ha, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))), 5)
            hz = cv2.remap(zh, sx.astype(np.float32), sy.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            hz = fill(hz, ha > 0.6) if (ha > 0.6).any() else hz
            d = d * (1 - near) + bl(hz, 4) * near
        y, x = (i // COLS) * TILE, (i % COLS) * TILE
        li, ma = edges(cut(out), cut(shape), cut(al))
        At[y : y + TILE, x : x + TILE, :3] = (li * 255)[..., None].astype(np.uint8)
        At[y : y + TILE, x : x + TILE, 3] = (ma * 255).astype(np.uint8)
        De[y : y + TILE, x : x + TILE] = np.clip(cut(d, 1) * 255, 0, 255).astype(np.uint8)
    if preview:
        cv2.imwrite(str(ROOT / "pipeline/work/palm-preview.png"), At[..., 0])
        cv2.imwrite(str(ROOT / "pipeline/work/palm-preview-depth.png"), De)
        return print(len(tl), "frames,", len(keys), "pictures")
    put(Image.fromarray(At), PACKS / "seq/palm.webp", quality=88, method=4, exact=True)
    put(Image.fromarray(De), PACKS / "seq/palm.depth.webp", lossless=True, quality=100, method=6)
    mp = PACKS / "manifest.json"
    m = json.loads(mp.read_text(encoding="utf-8"))
    m["sequences"]["palm"] = {"image": "seq/palm.webp", "depth": "seq/palm.depth.webp", "credit": "AI-generated (image model), depth by Depth Anything V2. Not real people.",
                              "who": "fah", "fps": float(FPS), "frames": len(tl), "cols": COLS, "rows": rows, "tile": [TILE, TILE], "depth_map": {"offset": 0.5, "scale": 0.7},
                              "key_frame": 75, "linger": "near", "end_fade": 0.4, "rows_of_dots": 256, "whole_frames": True, "order": order}
    mp.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(tl), "frames", len(keys), "pictures", [round((PACKS / "seq" / n).stat().st_size / 1024) for n in ("palm.webp", "palm.depth.webp")], "kB")


if __name__ == "__main__":
    main("preview" in sys.argv)
