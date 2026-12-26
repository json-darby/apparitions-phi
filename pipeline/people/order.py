"""The order the triangles of a body are drawn in. A graphics chip remembers the last few points it worked out: when each triangle shares its points
with the one before, a body costs about half as much to draw. Only the order changes: every triangle keeps its points, and every point its number
(the face moves by number, face_rig.py). `order.py` alone goes over everybody already in the game"""
import glob, json, os, sys, zlib
import numpy as np
from numba import njit
HERE = os.path.dirname(os.path.abspath(__file__)); TO = HERE + "/../../app/public/packs/people"; SIZE = 16


@njit(cache=True)
def _fans(F, nv, size):
    """Tipsify (Sander, Nehab and Barczak 2007): go round one point at a time, next the one most lately worked out that still has triangles left"""
    nt = len(F); live = np.zeros(nv, np.int64)
    for t in range(nt):
        for k in range(3): live[F[t, k]] += 1
    first = np.zeros(nv + 1, np.int64); first[1:] = np.cumsum(live); fill = first[:-1].copy(); has = np.empty(nt * 3, np.int64)
    for t in range(nt):
        for k in range(3): v = F[t, k]; has[fill[v]] = t; fill[v] += 1
    when = np.zeros(nv, np.int64); done = np.zeros(nt, np.bool_); out = np.empty(nt, np.int64); dead = np.empty(nt * 3 + 1, np.int64); nd = 0; no = 0; clock = size + 1; cur = 0; f = F[0, 0] if nt else -1
    while f >= 0:
        n0 = nd
        for q in range(first[f], first[f + 1]):
            t = has[q]
            if done[t]: continue
            done[t] = True; out[no] = t; no += 1
            for k in range(3):
                v = F[t, k]; dead[nd] = v; nd += 1; live[v] -= 1
                if clock - when[v] > size: when[v] = clock; clock += 1
        best = -1; m = -1
        for q in range(n0, nd):
            v = dead[q]
            if live[v] > 0:
                p = clock - when[v] if clock - when[v] + 2 * live[v] <= size else 0
                if p > m: m = p; best = v
        while best < 0 and nd > 0:
            nd -= 1
            if live[dead[nd]] > 0: best = dead[nd]
        while best < 0 and cur < nv:
            if live[cur] > 0: best = cur
            cur += 1
        f = best
    return out[:no]


@njit(cache=True)
def work(F, nv, size=SIZE):
    """points worked out for each triangle, in this order: about .6 at best, 3 at worst"""
    when = np.full(nv, -10 ** 9, np.int64); c = 0
    for t in range(len(F)):
        for k in range(3):
            v = F[t, k]
            if c - when[v] >= size: when[v] = c; c += 1
    return c / max(1, len(F))


def sort(F, nv):
    """the same triangles, each still starting at the same point, in the cheaper order. Left alone if they are already as good"""
    A = np.asarray(F).reshape(-1, 3).astype(np.int64); o = _fans(A, nv, SIZE); assert len(o) == len(A) and len(np.unique(o)) == len(A); B = A[o]
    return np.asarray(F).reshape(-1, 3) if work(B, nv) >= work(A, nv) - .01 else B.astype(np.asarray(F).dtype)


def body(f):
    raw = bytearray(zlib.decompress(open(f, "rb").read(), -15)); n = int(np.frombuffer(bytes(raw[:4]), "<u4")[0]); h = json.loads(raw[4:4 + n]); a, b, hit = [], [], False
    for l in h["lod"]:
        p = 4 + n + l["i"]; F = np.frombuffer(bytes(raw[p:p + 2 * l["ni"]]), "<u2").reshape(-1, 3); G = sort(F, l["nv"]); a.append(work(F.astype(np.int64), l["nv"])); b.append(work(G.astype(np.int64), l["nv"]))
        if not np.array_equal(F, G): raw[p:p + 2 * l["ni"]] = G.astype("<u2").tobytes(); hit = True
    if hit:
        z = zlib.compressobj(9, zlib.DEFLATED, -15); s = z.compress(bytes(raw)) + z.flush(); open(f + ".new", "wb").write(s); os.replace(f + ".new", f)
    return a, b


def everybody():
    R = [body(f) for f in sorted(glob.glob(TO + "/*.bin"))]; print("ORDER of drawing, points worked out a triangle: before", np.mean([r[0] for r in R], 0).round(2), "now", np.mean([r[1] for r in R], 0).round(2))


def vehicles():
    """the same for everything on wheels, the bike you ride and your own hands. The stand of a parked scooter is the last piece of it and stays last"""
    f = TO + "/../ride/models.bin"; raw = bytearray(open(f, "rb").read()); n = int(np.frombuffer(bytes(raw[:4]), "<u4")[0]); h = json.loads(raw[4:4 + n]); a, b = [], []
    for m in h["meshes"]:
        p = 4 + n + m["i"]; F = np.frombuffer(bytes(raw[p:p + 2 * m["count"]]), "<u2").reshape(-1, 3); k = len(F) - m.get("stand", 0) // 3; nv = int(F.max()) + 1; G = np.concatenate([sort(F[:k], nv), F[k:]]); a.append(work(F.astype(np.int64), nv)); b.append(work(G.astype(np.int64), nv)); raw[p:p + 2 * m["count"]] = G.astype("<u2").tobytes()
    open(f + ".new", "wb").write(bytes(raw)); os.replace(f + ".new", f); print("ORDER vehicles: before", np.mean(a).round(2), "now", np.mean(b).round(2))


if __name__ == "__main__": everybody(); vehicles()
