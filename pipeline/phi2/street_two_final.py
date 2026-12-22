"""The second street's finished photograph, free: take c (every shop open and fitting) with the three things it lost put back
from take b, which is lined up with it: the calendar on its easel, the big radio on its speakers and the big phone.

    python -m phi2.street_two_final      # reads take-c.png and take-b-even.png, writes street-two-final.png
"""

import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import phi_depth as P  # noqa: E402

D = Path(__file__).resolve().parents[2] / "generated" / "street-two"
# crops of take b, photo px, and where the pavement shadow falls under each
BACK = {"calendar": (1530, 1490, 1880, 2170), "radio": (4230, 1650, 4660, 2170), "phone": (4990, 1580, 5150, 1810)}
SHADOW = {"calendar": (1702, 2142, 150, 12), "radio": (4436, 2122, 190, 16)}


# small things painted out: a figure in the clock shop, faces in the studio's frames, letters on the tuk-tuk, a poster, box labels
# (x0, y0, x1, y1): "in" is filled from around it, "flat" keeps its own colour
OUT_IN = [(1056, 1806, 1112, 1866)]
OUT_FLAT = [(1447, 1598, 1466, 1660), (1445, 1690, 1466, 1748), (5648, 1746, 5706, 1774), (5590, 1914, 5668, 1958), (1262, 1712, 1306, 1782),
            (4922, 1752, 4962, 1792), (4806, 1745, 4850, 1790)]


def tidy(im: np.ndarray) -> np.ndarray:
    u = np.clip(im, 0, 255).astype(np.uint8)
    for x0, y0, x1, y1 in OUT_IN:
        m = np.zeros(u.shape[:2], np.uint8)
        cv2.ellipse(m, ((x0 + x1) // 2, (y0 + y1) // 2), ((x1 - x0) // 2, (y1 - y0) // 2), 0, 0, 360, 255, -1)
        X0, X1, Y0, Y1 = x0 - 40, x1 + 40, y0 - 40, y1 + 40
        u[Y0:Y1, X0:X1] = cv2.inpaint(u[Y0:Y1, X0:X1], m[Y0:Y1, X0:X1], 7, cv2.INPAINT_TELEA)
    for x0, y0, x1, y1 in OUT_FLAT:
        h, w = y1 - y0, x1 - x0
        k = max(3, min(31, (min(h, w) // 2) * 2 + 1))
        flat = cv2.GaussianBlur(cv2.medianBlur(u[y0:y1, x0:x1], k), (0, 0), 3)
        m = np.zeros((h, w), np.float32)
        m[2:-2, 2:-2] = 1
        m = cv2.GaussianBlur(m, (0, 0), 1.5)[..., None]
        u[y0:y1, x0:x1] = u[y0:y1, x0:x1] * (1 - m) + flat * m
    return u.astype(np.float32)


def main() -> None:
    c = cv2.imread(str(D / "take-c.png")).astype(np.float32)
    c = tidy(c)
    b = cv2.imread(str(D / "take-b-even.png")).astype(np.float32)
    eng = P.Engine()
    for x, y, rx, ry in SHADOW.values():
        m = np.zeros(c.shape[:2], np.float32)
        cv2.ellipse(m, (x, y), (rx, ry), 0, 0, 360, 1, -1)
        c *= 1 - 0.5 * cv2.GaussianBlur(m, (0, 0), 12)[..., None]
    for name, (x0, y0, x1, y1) in BACK.items():
        crop = b[y0:y1, x0:x1]
        a = eng.matter.alpha(np.ascontiguousarray(crop[..., ::-1]) / 255, "general")
        np.save(D.parents[1] / f"pipeline/work/soi-b-{name}.npy", a)
        a = np.clip((a - 0.15) / 0.7, 0, 1)[..., None]
        c[y0:y1, x0:x1] = c[y0:y1, x0:x1] * (1 - a) + crop * a
    cv2.imwrite(str(D / "street-two-final.png"), np.clip(c, 0, 255).astype(np.uint8))
    print("written")


if __name__ == "__main__":
    main()
