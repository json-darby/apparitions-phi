"""Good looks, measured. Reads the finished head of everybody and compares the proportions people find attractive with the nine whose faces came from a portrait.
leng.py [name...]   A number far outside what is normal for their sex is printed; the rest is quiet."""
import glob, json, os, sys
import numpy as np, skin, face_rig as fr
S = np.nan_to_num(np.load(skin.WORK + "/std.npz")["co"]); wt = np.load(skin.WORK + "/std.npz", allow_pickle=True); G = list(wt["groups"]); ear = wt["wt"][:, G.index("ears")] > .3
at = lambda z, h=.004, y=-.030: np.flatnonzero((np.abs(S[:, 2] - z) < h) & (S[:, 1] < y) & ~ear & (S[:, 2] > 1.28))
near = lambda p: int(np.argmin(np.linalg.norm(S - p, axis=1)))
def wide(c, i): return c[i, 0].max() - c[i, 0].min()


def measure(n):
    c = np.load(f"{skin.WORK}/out/{n}-co.npy")[:len(S)].astype(float); L = fr.RINGS[0]; up, lo, _ = fr.lid("l"); e = np.r_[up, lo]; lip = c[fr.RINGS[2]]; chin = c[at(1.30, .006, -.10), 2].min() if len(at(1.30, .006, -.10)) else 0
    chin = c[(S[:, 2] > 1.283) & (S[:, 2] < 1.30) & (np.abs(S[:, 0]) < .012) & (S[:, 1] < -.115), 2].min(); mouth = c[fr.RINGS[8], 2].mean(); base = c[near((0, -.140, 1.3555)), 2]; brow = c[near((.028, -.135, 1.4165)), 2]; wing = np.flatnonzero((np.abs(S[:, 2] - 1.361) < .007) & (np.abs(S[:, 0]) < .022) & (S[:, 1] < -.122))
    cheek, jaw, low = wide(c, at(1.378)), wide(c, at(1.334)), wide(c, at(1.308, .004, -.075)); ew = c[e, 0].max() - c[e, 0].min(); gap = 2 * c[e, 0].min(); eh = np.interp(c[e, 0].mean(), *(lambda q: (q[:, 0], q[:, 2]))(c[up][np.argsort(c[up, 0])])) - np.interp(c[e, 0].mean(), *(lambda q: (q[:, 0], q[:, 2]))(c[lo][np.argsort(c[lo, 0])])); y = fr.angle
    return dict(face=(brow - chin) / cheek, jaw=jaw / cheek, chin=low / cheek, eyes=ew / cheek, open=eh / ew, apart=gap / ew, nose=wide(c, wing) / gap, mouth=(lip[:, 0].max() - lip[:, 0].min()) / wide(c, wing), lips=(lip[:, 2].max() - lip[:, 2].min()) / (lip[:, 0].max() - lip[:, 0].min()), thirds=(brow - base) / (base - chin), lipnose=(base - mouth) / (mouth - chin), tilt=np.degrees(np.arctan2(c[e[c[e, 0].argmax()], 2] - c[e[c[e, 0].argmin()], 2], ew)))


if __name__ == "__main__":
    A = {}; who = {}
    for f in sorted(glob.glob(skin.WORK + "/out/*-who.json")):
        n = os.path.basename(f)[:-9]
        try: A[n] = measure(n); who[n] = json.load(open(f))
        except Exception as x: print(n, x)
    import cast; K = list(next(iter(A.values())))
    print(" " * 9, *(k.rjust(7) for k in K))
    for n in sorted(A, key=lambda n: (who[n]["gender"], n not in cast.CAST)): print(n.ljust(9), *(f"{A[n][k]:7.2f}" for k in K), who[n]["gender"], "PORTRAIT" if n in cast.CAST else "")
