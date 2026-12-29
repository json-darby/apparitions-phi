"""Measures a FINISHED person against their portrait. Exit 1 if anything is outside its limit.
  final_check.py portrait.png close.png [--whole whole.png CROWN_Y SOLE_Y CM]
Run on pictures drawn in plain neutral light, facing front, with hair, make-up, clothes and body on.
CROWN_Y and SOLE_Y are pixel rows in whole.png: top of the hair, bottom of the shoe. A pass here is not enough: always look beside the portrait too."""
import cv2, numpy as np, mediapipe as mp, sys
from mediapipe.tasks.python import BaseOptions, vision
P = str(__import__("pathlib").Path(__file__).resolve().parents[2])
FL = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_buffer=open(P + "/pipeline/work/models/face_landmarker.task", "rb").read()), num_faces=1, min_face_detection_confidence=.2))
def pts(i, name):
    r = FL.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(i, cv2.COLOR_BGR2RGB).copy()))
    if not r.face_landmarks: sys.exit("no face found in " + name)
    return np.array([[p.x * i.shape[1], p.y * i.shape[0]] for p in r.face_landmarks[0]])
def load(f):
    i = cv2.imread(f)
    if i is None: sys.exit("cannot open " + f)
    return i
def measure(f):
    i = load(f); L = pts(i, f); d = lambda a, b: np.linalg.norm(L[a] - L[b]); I = np.linalg.norm(L[468] - L[473]); lab = cv2.cvtColor(i, cv2.COLOR_BGR2LAB).astype(float)
    roll = np.degrees(np.arctan2(L[473][1] - L[468][1], L[473][0] - L[468][0])); slant = lambda o, n: np.degrees(np.arctan2(L[n][1] - L[o][1], abs(L[n][0] - L[o][0])))
    sk = np.median([lab[int(L[k][1]) - 4:int(L[k][1]) + 5, int(L[k][0]) - 4:int(L[k][0]) + 5].reshape(-1, 3).mean(0) for k in (50, 280, 101, 330)], 0)
    return {"cheek width": d(234, 454) / I, "jaw width": d(172, 397) / I, "chin width": d(149, 378) / I, "eyes to chin": np.linalg.norm((L[468] + L[473]) / 2 - L[152]) / I, "eye width": (d(33, 133) + d(263, 362)) / 2 / I, "eye openness": (d(159, 145) + d(386, 374)) / 2 / I,
            "eye slant": (slant(33, 133) + roll + slant(263, 362) - roll) / 2, "nose width": d(129, 358) / I, "nose length": d(168, 2) / I, "mouth width": d(61, 291) / I, "upper lip": d(0, 13) / I, "lower lip": d(14, 17) / I, "skin lightness": sk[0] / 2.55, "skin redness": sk[1] - 128, "skin warmth": sk[2] - 128}
PLAIN = {"eye slant": 1.5, "skin lightness": 3, "skin redness": 2, "skin warmth": 2}; PCT = {"eye openness": 5, "upper lip": 5, "lower lip": 5}
a, b = measure(sys.argv[1]), measure(sys.argv[2]); bad = 0
for k in a:
    v = b[k] - a[k] if k in PLAIN else 100 * (b[k] / a[k] - 1); lim = PLAIN.get(k, PCT.get(k, 3)); out = abs(v) > lim; bad += out
    print(f"{'FAIL' if out else 'ok  '} {k:15s} {v:+6.1f}{'' if k in PLAIN else '%'}   limit {lim}")
if "--whole" in sys.argv:
    j = sys.argv.index("--whole"); w = load(sys.argv[j + 1]); top, sole, cm = map(float, sys.argv[j + 2:j + 5]); H = sole - top; y0, y1 = max(0, int(top - .02 * H)), int(top + .16 * H); half = int(.10 * H); got = []
    for cx in range(half, w.shape[1] - half + 1, max(1, half // 3)):                       # tight windows on the head only: a wide one misreads the chin
        c = cv2.resize(w[y0:y1, cx - half:cx + half], None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC); r = FL.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(c, cv2.COLOR_BGR2RGB).copy()))
        if r.face_landmarks: g = r.face_landmarks[0]; got.append((abs(g[1].x - .5), y0 + g[152].y * (y1 - y0)))
    if not got: sys.exit("no face found in the whole view")
    got = sorted(got)[:3]; chin = float(np.median([q[1] for q in got])); spread = max(q[1] for q in got) - min(q[1] for q in got)
    if spread > .012 * H: sys.exit(f"height NOT measured: the chin readings differ by {spread:.0f} px. Measure on the 3D body.")
    heads = H / (chin - top); out = not 7.0 <= heads <= 7.9; bad += out
    print(f"{'FAIL' if out else 'ok  '} heads tall      {heads:6.1f}    limit 7.0 to 7.9 (hair and shoes on); should be {cm:.0f} cm: confirm on the 3D body itself")
print("OUTSIDE LIMITS:", bad); sys.exit(1 if bad else 0)
