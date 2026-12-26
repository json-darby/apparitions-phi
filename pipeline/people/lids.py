"""The character engine, part 2d: the map of an eye. For every point of the shared head: how far it is along the skin from the edge of the
lid, in metres (out over the face is plus, in towards the eyeball is minus), whether it belongs to the upper or the lower lid, and how far
along the eye it lies (0 at the nose, 1 at the temple). It is made of the points themselves, so what is painted by it stays on the lid
on every face, in every expression and with the eye shut."""
import heapq, os
import numpy as np
import skin


def field():
    f = os.path.join(skin.WORK, "lids.npz")
    if os.path.exists(f): q = np.load(f); return q["d"], q["up"], q["t"]
    z = np.load(os.path.join(skin.WORK, "std.npz")); co, no = z["co"], z["no"]; T = np.load(os.path.join(skin.WORK, "planes.npz"))["T"]; T = T[(co[T][:, :, 2] > 1.27).all(1)]
    near = {}
    for t in T:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): l = float(np.linalg.norm(co[a] - co[b])); near.setdefault(int(a), {})[int(b)] = l; near.setdefault(int(b), {})[int(a)] = l
    d, up, t = np.full(len(co), .2, "f"), np.zeros(len(co), "f"), np.zeros(len(co), "f")
    for s in (1, -1):
        x = co[:, 0] * s; j = [k for k, n in enumerate(z["names"]) if str(n) == ("l-eye" if s > 0 else "r-eye")][0]; c = z["joints"][j]; r = co - c; far = np.linalg.norm(r, axis=1); r = r / np.maximum(far, 1e-9)[:, None]
        box = [i for i in near if far[i] < .030 and x[i] > .004]; in_ = {i for i in box if (no[i] * r[i]).sum() < .10}
        back = max(in_, key=lambda i: co[i, 1]); hole, todo = set(), [back]  # only the lining that hangs together with the back of the socket
        while todo:
            i = todo.pop()
            if i in hole: continue
            hole.add(i); todo += [k for k in near[i] if k in in_]
        rim = [i for i in box if i not in hole and any(k in hole for k in near[i])]; got = {}; q = [(0., i) for i in rim]; heapq.heapify(q)
        while q:
            l, i = heapq.heappop(q)
            if i in got: continue
            got[i] = l
            if l < .035: [heapq.heappush(q, (l + e, k)) for k, e in near[i].items() if k not in got]
        R = co[rim]; a, b = R[np.argmin(R[:, 0] * s)], R[np.argmax(R[:, 0] * s)]
        for i, l in got.items():
            if l >= abs(d[i]): continue  # a point belongs to the eye it is nearest to
            u = ((co[i] - a) @ (b - a)) / ((b - a) @ (b - a)); d[i] = -l if i in hole else l; t[i] = u; m = a + (b - a) * u; up[i] = co[i, 2] - m[2]
        print("eye", s, "rim points", len(rim), "opening mm", round(float(np.linalg.norm(b - a)) * 1000, 1), "high", round(float(np.ptp(R[:, 2])) * 1000, 1))
    np.savez(f, d=d, up=up, t=t); return d, up, t


if __name__ == "__main__":
    f = os.path.join(skin.WORK, "lids.npz")
    if os.path.exists(f): os.remove(f)
    d, up, t = field(); print("points within 12 mm outside", int(((d >= 0) & (d < .012)).sum()), "lining", int((d < 0).sum()))
