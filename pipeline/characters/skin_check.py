"""Skin consistency on one picture (plain neutral light).
  skin_check.py picture.png patch NAME:X,Y NAME:X,Y ...   the first patch is the cheek; the others are compared with it
  skin_check.py picture.png line X1,Y1 X2,Y2              looks for a join along a line, e.g. beside the nose to the ear
Always run the same places on the portrait too, and compare the two results: real skin also varies."""
import cv2, numpy as np, sys
i = cv2.imread(sys.argv[1])
if i is None: sys.exit("cannot open " + sys.argv[1])
lab = cv2.cvtColor(i.astype(np.float32) / 255, cv2.COLOR_BGR2LAB); L = lab[..., 0]; h, w = L.shape; r = max(4, w // 90); fine = L - cv2.GaussianBlur(L, (0, 0), max(1.2, w / 450))
xy = lambda s: tuple(int(float(q)) for q in s.split(","))
if sys.argv[2] == "patch":
    base = None
    for a in sys.argv[3:]:
        n, p = a.rsplit(":", 1); x, y = xy(p); b = (slice(y - r, y + r + 1), slice(x - r, x + r + 1)); c = np.median(lab[b].reshape(-1, 3), 0); t = float(fine[b].std())
        if base is None: base = (c, t); print(f"{n:12s} light {c[0]:5.1f} red {c[1]:5.1f} yellow {c[2]:5.1f} texture {t:.2f}  (compared with this)"); continue
        d = c - base[0]; print(f"{n:12s} light {d[0]:+5.1f} red {d[1]:+5.1f} yellow {d[2]:+5.1f} texture x{t / max(base[1], 1e-3):.2f}")
else:
    a, b = np.array(xy(sys.argv[3]), float), np.array(xy(sys.argv[4]), float); n = 200; u = (b - a) / np.linalg.norm(b - a); v = np.array([-u[1], u[0]]); half = np.linalg.norm(b - a) * .10
    P = a + np.linspace(0, 1, n)[:, None] * (b - a); Q = P[:, None] + np.linspace(-half, half, 41)[None, :, None] * v; m = Q.astype(np.float32)
    s = np.median(np.stack([cv2.remap(lab[..., k], m[..., 0], m[..., 1], cv2.INTER_LINEAR) for k in range(3)], -1), 1); s = np.stack([np.convolve(np.pad(s[:, k], 4, mode="edge"), np.ones(9) / 9, "valid") for k in range(3)], 1)
    g = 8; st = np.linalg.norm(s[g:] - s[:-g], axis=1); wide = np.linalg.norm(s[3 * g:] - s[:-3 * g], axis=1); k = int(st.argmax()); typ = float(np.median(st)); f = np.abs(cv2.remap(fine, m[..., 0], m[..., 1], cv2.INTER_LINEAR)).mean(1); e = np.array_split(f, 5)
    print(f"sharpest step {st[k]:.1f} at {100 * (k + g / 2) / n:.0f}% of the way, usual {typ:.1f}, {st[k] / max(typ, .2):.1f} times the usual | texture along the line " + " ".join(f"{q.mean():.2f}" for q in e))
