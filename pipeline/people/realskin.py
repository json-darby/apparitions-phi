"""lays the real body shape (solved by realbody.py) on a person as they are made, so that skin, clothes and weights all follow. NOREAL switches it off"""
import os, numpy as np
from mathutils.kdtree import KDTree
W = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../work/people")) + "/"
def ready(n): return bool(n) and not os.environ.get("NOREAL") and os.path.exists(f"{W}real-{n}-move.npy")
def lay(o, n, ids):
    mv = np.load(f"{W}real-{n}-move.npy").astype("f8"); was = np.load(f"{W}body-{n}.npz")["bP"].astype("f8"); V = o.data.vertices; co = np.array([v.co[:] for v in V], "f8"); ids = np.array([int(i) for i in ids]); T = KDTree(len(was)); [T.insert(q, i) for i, q in enumerate(was.tolist())]; T.balance()
    if len(ids) != len(was): print("REAL", n, "NOT laid: another number of points"); return False
    at = np.linalg.norm(co[ids] - was, axis=1); low = np.linalg.norm(mv, axis=1) > .0005; off = float(np.percentile(at[low], 99)); print("REAL", n, "against the body that was solved: below the neck off by %.1f mm at most places, %.1f at worst; head %.1f" % (off * 1e3, at[low].max() * 1e3, at[~low].max() * 1e3))  # same numbering, point for point, so a head that was changed since does not matter
    if off > .003: print("REAL", n, "NOT laid: this body is not the one that was solved. Dump it and run realbody.py again"); return False
    d = np.zeros_like(co); d[ids] = mv; mine = np.zeros(len(co), bool); mine[ids] = True
    for i in np.flatnonzero(~mine):  # what clothes are cut from, eyes, teeth: they go along with the skin next to them
        near = T.find_n(co[i].tolist(), 5); w = np.array([1 / (h[2] + .004) ** 2 for h in near]); d[i] = (mv[[h[1] for h in near]] * w[:, None]).sum(0) / w.sum()
    for i, v in enumerate(V): v.co = (co[i] + d[i]).tolist()
    o.data.update(); print("REAL", n, "laid on the measured body, up to %.0f mm" % (np.linalg.norm(d, axis=1).max() * 1e3)); return True
