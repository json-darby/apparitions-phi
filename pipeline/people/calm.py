"""A T-shirt that hangs: takes what the cloth simulation gave in every arm place and keeps the folds a real one has (armpit, sleeve, waist), without the lumps.
The front and back fall evenly, the collar is one clean ring, and no thread lies inside the body. Used by drape.kept. python calm.py <name>: the numbers only"""
import os
import numpy as np
PIT = float(os.environ.get("PIT", .3)); FLAT_ = int(os.environ.get("FLATTEN", 40)); PUSH_ = float(os.environ.get("PUSHPIT", 1))
def ring_smooth(E, n): deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1)[:, None]; return lambda Q: (np.stack([np.bincount(E[:, 0], Q[E[:, 1], k], n) + np.bincount(E[:, 1], Q[E[:, 0], k], n) for k in range(Q.shape[1])], 1) / deg)
def nor(P, T): f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.stack([sum(np.bincount(T[:, i], f[:, k], len(P)) for i in range(3)) for k in range(3)], 1); return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def loops(T):
    """the open edges, each as an ordered ring of points"""
    e, c = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_counts=True); nb = {}
    for a, b in e[c == 1].tolist(): nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    out, left = [], set(nb)
    while left:
        r = [min(left)]; left.discard(r[0])
        while (g := [x for x in nb[r[-1]] if x in left]): r.append(g[0]); left.discard(g[0])
        out.append(np.array(r))
    return out
def even_ring(Q, keep):
    """a closed line without nicks: only its slow bends stay"""
    L = np.r_[0, np.cumsum(np.linalg.norm(np.roll(Q, -1, 0) - Q, axis=1))]; t = L[:-1] / L[-1] * 2 * np.pi; B = np.concatenate([np.ones((len(t), 1))] + [np.stack([np.cos(k * t), np.sin(k * t)], 1) for k in range(1, keep + 1)], 1); c, *_ = np.linalg.lstsq(B, Q, rcond=None); return B @ c
def collar(Q, keep=3):
    """the neck of a shirt: one ring round the neck, every point at its own even step round it, its height and its distance changing slowly"""
    c = Q.mean(0); a = np.unwrap(np.arctan2(Q[:, 1] - c[1], Q[:, 0] - c[0])); way = np.sign(a[-1] - a[0]) or 1.; n = len(Q); even = np.arange(n) * way * 2 * np.pi / n; even += np.mean(a - even)  # nobody overtakes anybody
    r = np.hypot(Q[:, 0] - c[0], Q[:, 1] - c[1]); fit = lambda at: np.concatenate([np.ones((n, 1))] + [np.stack([np.cos(k * at), np.sin(k * at)], 1) for k in range(1, keep + 1)], 1); B = fit(a); w = np.ones(n)
    for _ in range(4): cr = np.linalg.lstsq(B * w[:, None], r * w, rcond=None)[0]; cz = np.linalg.lstsq(B * w[:, None], Q[:, 2] * w, rcond=None)[0]; off = np.hypot(B @ cr - r, B @ cz - Q[:, 2]); w = 1 / (1 + (off / .006) ** 2)  # one stray point does not bend the whole ring
    A = fit(even); return np.stack([c[0] + A @ cr * np.cos(even), c[1] + A @ cr * np.sin(even), A @ cz], 1)
def calm(P, T, E, on_sleeve, fold=.30, sleeve=.50, rounds=28, body=None, gap=.004):
    """P: one place, on_sleeve 0..1 per point. fold / sleeve: how much of the folding stays on the trunk and on the sleeves"""
    n = len(P); mean = ring_smooth(E, n); rim = loops(T); keep = np.zeros(n, bool); Q = P.copy()
    top = max(range(len(rim)), key=lambda i: P[rim[i]][:, 2].mean() - 9 * on_sleeve[rim[i]].mean())
    for i, r in enumerate(rim): Q[r] = collar(P[r]) if i == top else even_ring(P[r], 4 if len(r) > 20 else 2); keep[r] = True
    near = keep.astype("f8")[:, None]  # the cloth beside an edge follows what the edge did
    D = (Q - P) * near; w = near.copy()
    for _ in range(40): D = np.where(near > 0, D, mean(D)); w = np.where(near > 0, w, mean(w))
    base = P + D; low = base.copy()
    for _ in range(rounds): low = np.where(keep[:, None], base, low + .6 * (mean(low) - low))
    pit = np.clip(4 * on_sleeve * (1 - on_sleeve) * 1.4, 0, 1)  # where sleeve and trunk meet, cloth bunches: what is left of it there
    for _ in range(6): pit = .5 * pit + .5 * mean(pit[:, None])[:, 0]
    N = nor(low, T); d = base - low; back = ((d * N).sum(1))[:, None]; slow = back.copy()
    for _ in range(rounds): slow = np.where(keep[:, None], 0, slow + .6 * (mean(slow) - slow))  # smoothing draws a round thing in: that much goes straight back out
    out = low + N * slow + (d - N * slow) * ((fold + (sleeve - fold) * on_sleeve) * (1 - (1 - PIT) * pit))[:, None]
    stay = keep[:, None]; easy = 1 - (1 - PUSH_) * np.clip(pit * 1.25, 0, 1)[:, None]
    def flatten(out, times):  # a face that lies folded against its neighbours is drawn flat, and what is round it with it
        for _ in range(times):
            f = np.cross(out[T[:, 1]] - out[T[:, 0]], out[T[:, 2]] - out[T[:, 0]]); bad = (f * nor(out, T)[T].mean(1)).sum(1) < .15 * np.linalg.norm(f, axis=1)
            if not bad.any(): break
            v = np.zeros((n, 1)); v[T[bad]] = 1
            for _ in range(2): v = np.maximum(v, .7 * mean(v))
            out = np.where(stay, out + .25 * v * (mean(out) - out), out + v * .7 * (mean(out) - out))
        return out
    out = flatten(out, FLAT_)
    if body is not None:
        near_, BP, BN = body
        for turn in range(3):  # clear of the skin, then flat, then clear again. In the fold between arm and chest nobody sees the skin, and there the cloth may lie as it likes
            for _ in range(6):
                i = near_(out); h = ((out - BP[i]) * BN[i]).sum(1); push = np.maximum(gap - h, 0).reshape(-1, 1) * (np.linalg.norm(out - BP[i], axis=1) < .06)[:, None] * easy; g = push * BN[i]
                if push.max() < .0003: break
                for _ in range(3): m = mean(g); g = np.where(np.linalg.norm(m, axis=1, keepdims=True) > np.linalg.norm(g, axis=1, keepdims=True), m, g)
                out = out + g
            out = flatten(out, FLAT_)
    return out
def bump(P, T, E, on): m = ring_smooth(E, len(P))(P) - P; return np.sqrt((np.einsum("ij,ij->i", m, nor(P, T))[on] ** 2).mean()) * 1e3
if __name__ == "__main__":
    import sys; W = "../work/people/"
    for n in sys.argv[1:]:
        F = dict(np.load(W + f"fall-{n}.npz")); D = np.load(W + f"drape-{n}.npz"); nm = [str(x) for x in F["names"]]; arm = np.array([x.startswith(("upperarm", "lowerarm")) for x in nm]); s = np.clip((arm[F["gi"]] * F["gw"]).sum(1) * 1.4, 0, 1); T, E = F["T"], F["E"]; tr = s < .1; print(n, "open edges", [len(r) for r in loops(T)])
        for k in range(6): a = calm(F["P"][k], T, E, s); L = lambda P: np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1); print("  place", k, "bumps on the trunk %.2f -> %.2f mm, sleeves %.2f -> %.2f; moved at most %.0f mm; threads x%.2f to x%.2f" % (bump(F["P"][k], T, E, tr), bump(a, T, E, tr), bump(F["P"][k], T, E, s > .6), bump(a, T, E, s > .6), np.linalg.norm(a - F["P"][k], axis=1).max() * 1e3, *np.percentile(L(a) / L(F["P"][k]), [1, 99])))
