"""Once only: the head's own map. Everybody shares one body, point for point, so one layout fits all.
 1  unwraps the head round a ball, with the most room for the face: 0.25 mm a dot instead of 0.8
 2  lays out the planes of the head the way a sculptor blocks one in: they follow brow, cheekbone, nose, lip and jaw, both
    sides match, small round the features and broad on forehead, cheek and skull. The points underneath are all kept.
Saves texel-head.npz (same shape as texel.npz) and planes.npz. Run std.py in Blender first."""
import heapq, json, os, sys
import cv2, numpy as np
import net, skin
W = skin.WORK; S = 1536; MID = np.array([0, -.045, 1.372])


def unwrap(P):
    q = P - MID; r = np.linalg.norm(q, axis=-1); a = np.arctan2(q[..., 0], -q[..., 1]) / np.pi; f = np.arcsin(np.clip(q[..., 2] / r, -1, 1)) / (np.pi / 2); return np.stack([.5 + .5 * (1.5 * a - .5 * a ** 3), .5 + .5 * (1.25 * f - .25 * f ** 3)], -1)


def main():
    d = np.load(f"{W}/std.npz"); co, T, wt, G = d["co"], d["T"], d["wt"], [str(x) for x in d["groups"]]; C = co[T].mean(1); n = np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]); A = np.linalg.norm(n, axis=1) / 2; n /= np.maximum(2 * A, 1e-12)[:, None]
    q = C - MID; out = (n * q).sum(1) / np.linalg.norm(q, axis=1); r = np.linalg.norm(q, axis=1); x, y, z = np.abs(C[:, 0]), C[:, 1], C[:, 2]; ear = wt[T, G.index("ears")].min(1) > 0; neck = (z < 1.293) & (y > -.085) | (z < 1.318) & (y > -.045) | (z < 1.27)
    use = (out > .12) & ~ear & ~neck & (r > .055) & (z > 1.27); u = unwrap(co); use &= (np.ptp(u[T][..., 0], axis=1) < .5)  # never across the back seam
    ball = use.copy(); ub = u.copy(); seam = np.ptp(u[T][..., 0], axis=1) >= .5; head = (co[T][:, :, 2] > 1.27).all(1); back, over, mid = net.lips(co, T, head); want = head & ~neck & ~seam & ~back; T1 = np.r_[T, over]; k = len(over); u, done = net.opened(np.r_[co, mid[None]], T1, np.r_[ball & ~back, np.zeros(k, bool)], np.r_[want, np.ones(k, bool)], np.r_[u, unwrap(mid[None])]); u = u[:-1]; use = done[:-k] & want; print("room for", int(use.sum()), "of", int(want.sum())); assert (use == want).all(), "some of the head has no room on the map"
    H = np.flatnonzero(use); print("HEAD triangles", len(H)); pos = np.zeros((S, S, 3), "f"); nor = np.zeros((S, S, 3), "f"); msk = np.zeros((S, S, len(G)), "f"); hit = np.zeros((S, S), bool); ti = np.zeros((S, S, 3), "i4"); tw = np.zeros((S, S, 3), "f4"); tri = np.full((S, S), -1)
    for h in H:
        t = T[h]; q = u[t] * S - .5; a, b = np.maximum(np.floor(q.min(0)).astype(int), 0), np.minimum(np.ceil(q.max(0)).astype(int) + 1, S)
        if (b <= a).any(): continue
        X, Y = np.meshgrid(np.arange(a[0], b[0]), np.arange(a[1], b[1])); D = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
        if abs(D) < 1e-9: continue
        s = ((X - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (Y - q[0, 1])) / D; v = ((q[1, 0] - q[0, 0]) * (Y - q[0, 1]) - (X - q[0, 0]) * (q[1, 1] - q[0, 1])) / D; m = (s > -.02) & (v > -.02) & (s + v < 1.02)
        if m.any(): w = np.stack([1 - s - v, s, v], -1)[m]; yy, xx = Y[m], X[m]; pos[yy, xx] = w @ co[t]; nor[yy, xx] = w @ d["no"][t]; msk[yy, xx] = w @ wt[t]; hit[yy, xx] = True; ti[yy, xx] = t; tw[yy, xx] = w; tri[yy, xx] = h
    # ---- the planes ----
    sel = np.flatnonzero(ball & (C[:, 0] > -1e-5)); at = {h: i for i, h in enumerate(sel)}; edge = {}; nb = [[] for _ in sel]
    for i, h in enumerate(sel):
        for a, b in ((0, 1), (1, 2), (2, 0)): e = tuple(sorted((T[h, a], T[h, b]))); j = edge.get(e); edge[e] = i; (j is not None) and (nb[i].append(j), nb[j].append(i))
    c, nn, ar = C[sel], n[sel].copy(), A[sel]
    for _ in range(3): nn = np.stack([nn[i] + .6 * nn[nb[i]].sum(0) if nb[i] else nn[i] for i in range(len(sel))]); nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    g = lambda p, s: np.exp(-(((c - np.array(p)) / np.array(s)) ** 2).sum(1)); care = 1 + 5 * g((.030, -.12, 1.398), (.022, .04, .014)) + 6 * g((0, -.14, 1.360), (.020, .03, .014)) + 6 * g((0, -.13, 1.334), (.028, .03, .013)) + 2 * g((0, -.13, 1.385), (.014, .03, .03)) + 1.5 * g((0, -.12, 1.302), (.03, .03, .012)); scalp = wt[T[sel], G.index("scalp")].mean(1); care *= 1 - .75 * scalp
    K = 92; rng = np.random.default_rng(4); p = ar * care ** 1.4; seeds = [int(np.argmax(g((.0, -.14, 1.365), (.01, .01, .01))))]; far = np.full(len(sel), 9.)
    for _ in range(K - 1): far = np.minimum(far, np.linalg.norm(c - c[seeds[-1]], axis=1) * care ** .55 + .02 * np.linalg.norm(nn - nn[seeds[-1]], axis=1)); seeds.append(int(np.argmax(far)))
    for it in range(28):
        PN, PC = nn[seeds], c[seeds]
        if it: PN = np.stack([(nn[lab == k] * ar[lab == k, None]).sum(0) for k in range(K)]); PN /= np.linalg.norm(PN, axis=1, keepdims=True); PC = np.stack([np.average(c[lab == k], axis=0, weights=ar[lab == k]) for k in range(K)]); err = ((nn - PN[lab]) ** 2).sum(1) + 60 * care * ((c - PC[lab]) ** 2).sum(1); seeds = [int(np.flatnonzero(lab == k)[np.argmin(err[lab == k])]) for k in range(K)]
        lab = np.full(len(sel), -1); Q = [(0., s, k) for k, s in enumerate(seeds)]; heapq.heapify(Q)
        while Q:
            e, i, k = heapq.heappop(Q)
            if lab[i] >= 0: continue
            lab[i] = k
            for j in nb[i]:
                if lab[j] < 0: heapq.heappush(Q, (((nn[j] - PN[k]) ** 2).sum() + 60 * care[j] * ((c[j] - PC[k]) ** 2).sum(), j, k))
        for k in np.flatnonzero(np.bincount(np.maximum(lab, 0), minlength=K) == 0): i = int(np.argmax(rng.random(len(sel)))); lab[i] = k
    full = np.full(len(T), -1); full[sel] = lab; from scipy.spatial import cKDTree; tree = cKDTree(c); other = np.flatnonzero(ball & (C[:, 0] <= -1e-5)); _, j = tree.query(C[other] * [-1, 1, 1]); full[other] = lab[j] + K
    for k in range(K):  # planes on the middle line are one plane, not two halves
        m = lab == k
        if (np.abs(c[m, 0]).min() < .004) and abs(np.average(nn[m, 0], weights=ar[m])) < .20: full[full == k + K] = k
    lost = np.flatnonzero(use & (full < 0)); seen_ = np.flatnonzero(full >= 0); _, j = cKDTree(C[seen_]).query(C[lost]); full[lost] = full[seen_[j]]  # a fold belongs to the plane it folds away from
    L = np.where(tri >= 0, full[tri], -1).astype("i4"); best = np.zeros((S, S), "f"); smooth = np.full((S, S), -1, "i4")
    for k in np.unique(L[L >= 0]):  # straighten the borders between planes
        m = (L == k).astype("f"); s = float(np.clip(np.sqrt(m.sum()) * .11, 2.6, 20)); b = cv2.GaussianBlur(m, (0, 0), s); up = b > best; smooth[up] = k; best[up] = b[up]
    J = d["joints"]; np.savez_compressed(f"{W}/texel-head.npz", pos=pos.astype("f4"), nor=nor.astype("f2"), msk=(np.clip(msk, 0, 1) * 255).astype("u1"), hit=hit, ti=ti, tw=tw.astype("f2"), joints=J, names=d["names"], groups=d["groups"]); np.savez_compressed(f"{W}/planes.npz", label=smooth, face=full, uv=u.astype("f"), use=use, T=T)
    r = np.random.default_rng(2); pal = r.integers(70, 255, (2 * K, 3)); im = np.where((smooth >= 0)[..., None], pal[np.maximum(smooth % K, 0)], 0) * (.55 + .45 * np.clip(-nor[..., 1:2] * .7 + nor[..., 2:3] * .5, 0, 1)); cv2.imwrite(sys.argv[1] if len(sys.argv) > 1 else f"{W}/planes.png", im[::-1].astype("u1")); print("PLANES", len(np.unique(L)) - 1, "covered", hit.mean().round(3))


if __name__ == "__main__": main()
