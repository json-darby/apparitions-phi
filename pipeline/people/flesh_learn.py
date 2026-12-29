"""the shoulder and elbow shapes learned from many arm places at once, and tried on others. python flesh_learn.py name [save]
What the game knows is where the upper arm points as the chest sees it, and how far the elbow is bent. From those two every shape is mixed"""
import sys, numpy as np, fleshon as fo, drape as d
from fleshon import *
from flesh_test import spots
BEND = (0., 45., 90., 140.)
def draw(f, seed, n):
    """arm places with the elbow swung round as arms do -> controls, direction, bend"""
    r = np.random.default_rng(seed + 100); out = []
    for p in spots(f, seed, n):
        T = d.turns(f.D, p); tq = lambda q: np.r_[TO(q[:3]), q[3]]; u = qr(T["upperarm_l"], U(f.H["lowerarm_l"] - f.H["upperarm_l"])); w = qr(T["lowerarm_l"], U(f.H["hand_l"] - f.H["lowerarm_l"])); a = np.radians(r.normal(0, 22)) / 2; w = qr(np.r_[u * np.sin(a), np.cos(a)], w)
        x = arm({"l": (TO(u), TO(w), tq(T["clavicle_l"]))}); 
        if x["_l"] < 3 and abs(x["l_uparm_twist"]) < 1.6: out.append(({**f.x0, **{k: v for k, v in x.items() if k[0] != "_"}}, u, float(np.degrees(np.arccos(np.clip(u @ w, -1, 1))))))
    return out
def centres(dirs, k, seed=3):
    C = [U(np.array([.30, .02, -.95]))]  # the resting arm is always one of them
    while len(C) < k: C.append(dirs[np.argmax(np.min([np.arccos(np.clip(dirs @ c, -1, 1)) for c in C], 0))])
    C = np.array(C)
    for _ in range(12): g = np.argmax(dirs @ C.T, 1); C = np.array([C[0]] + [U(dirs[g == i].mean(0)) if (g == i).any() else C[i] for i in range(1, k)])
    return C
def mix(C, s, u): q = np.exp(-(np.arccos(np.clip(C @ u, -1, 1)) / s) ** 2); return q / q.sum()
def hat(g): B = BEND; g = min(max(g, 0), B[-1]); return np.array([max(0, 1 - abs(g - b) / (B[i] - B[i - 1] if g < b else B[i + 1] - B[i] if i + 1 < len(B) else 1)) for i, b in enumerate(B)])[1:]
def row(C, s, u, g): return np.r_[mix(C, s, u), hat(g)]
if __name__ == "__main__":
    n = sys.argv[1]; f = Fit(n); reg = np.array(rb.OWN).astype(str); area = np.flatnonzero((f.V0[:, 0] > -.02) & (np.isin(reg, ["upperarm_l", "clavicle_l", "lowerarm_l", "spine_03", "spine_02", "neck_01"])))
    def see(P):
        R, K = [], []
        for x, u, g in P: _, V, plain, r, Q, T = f.add(x); R.append(r[area]); K.append((V[area], Q, T))
        return np.array(R, "f4"), K
    A, Z = draw(f, 1, 190), draw(f, 77, 45); RA, _ = see(A); RZ, KZ = see(Z); print(n, len(A), "places learned from,", len(Z), "others to try", flush=True)
    dA = np.array([a[1] for a in A]); far = lambda D: np.linalg.norm(D, axis=2) * 1e3; act = np.sqrt((RA ** 2).sum(2).mean(0)) > .002; q = lambda E: (np.median(E[:, act]), np.percentile(E[:, act], 95), np.percentile(E[:, act], 95, 1).max()); print("  plain: usually %.1f mm, worst twentieth %.1f, worst place %.1f" % q(far(RZ))); s = .5; C = centres(dA, 12)
    X = np.array([row(C, s, a[1], a[2]) for a in A]); S = np.linalg.solve(X.T @ X + .15 * np.eye(X.shape[1]), X.T @ RA.reshape(len(A), -1)); Y = np.array([row(C, s, a[1], a[2]) for a in Z]); print("  shapes: usually %.1f mm, worst twentieth %.1f, worst place %.1f" % q(far((Y @ S).reshape(RZ.shape) - RZ)))
    S = S.reshape(-1, len(area), 3); full = np.zeros((len(S), len(f.V0), 3)); full[:, area] = S; i, w = f.toB; B = np.stack([(q_[i] * w[..., None]).sum(1) for q_ in full]) * f.k; armed = np.isin(np.array(f.names)[f.D['bi'][np.arange(len(f.B)), f.D['bw'].argmax(1)]], ['upperarm_l', 'lowerarm_l']); B = B * np.where(armed, 1 + f.limb, 1)[None, :, None]  # flesh moves as much as there is of it
    # evened over our own skin, and nothing on the head, the neck, the hands or the other arm
    import scipy.sparse as sp; e = np.unique(np.sort(np.concatenate([f.T[:, [0, 1]], f.T[:, [1, 2]], f.T[:, [2, 0]]]), 1), axis=0); m = len(f.B); L = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (m, m)).tocsr(); L = sp.diags(1 / np.maximum(np.asarray(L.sum(1)).ravel(), 1)) @ L; own = np.array(f.names)[f.D["bi"][np.arange(m), f.D["bw"].argmax(1)]]; stay = np.array([x in ("head", "neck_01") or x.startswith(("hand", "thumb", "index", "middle", "ring", "pinky")) for x in own]); keep = np.clip((f.B[:, 0] + .01) / .05, 0, 1) * ~stay
    for _ in range(10): keep = np.minimum(L @ keep, keep * .5 + (L @ keep) * .5) * ~stay
    keep = np.where(stay, 0, np.clip(keep * 1.35, 0, 1)); keep = keep * keep * (3 - 2 * keep); B = B * keep[None, :, None]
    for _ in range(4): B = np.stack([.5 * b + .5 * (L @ b) for b in B])
    M_ = f.B * [-1, 1, 1]; j, w2 = near(f.B, f.BN, M_, f.BN * [-1, 1, 1], 4); right = np.stack([(b[j] * w2[..., None]).sum(1) * [-1, 1, 1] for b in B])
    np.savez_compressed(f"{d.WORK}/flesh-{n}.npz", left=B.astype("f4"), right=right.astype("f4"), C=C, s=s, bend=np.array(BEND), I=f.I, W=f.W); print("  kept", B.shape, "largest step %.0f mm" % (np.linalg.norm(B, axis=2).max() * 1e3))
    import flesh_use as use; use.HELD.clear(); T = f.T; ed = np.linalg.norm(f.B[e[:, 0]] - f.B[e[:, 1]], axis=1); high = f.B[:, 2] > f.H["thigh_l"][2]; mid = high[e].all(1) & ~stay[e].any(1) & (ed > .003); N0 = d.facing(f.B, T); rows = []
    for v in spots(f, 31, 24):
        Q, Tr = d.bones_at(f.names, f.D["parent"], f.D["head"], d.turns(f.D, v)); one = d.go(f.B, *d.screw(f.D["bi"], f.D["bw"], Q, Tr)); two, rest = use.body(n, f.D, Q, Tr); o = []
        for G in (one, two): l = np.linalg.norm(G[e[mid][:, 0]] - G[e[mid][:, 1]], axis=1) / ed[mid]; fn = np.cross(G[T[:, 1]] - G[T[:, 0]], G[T[:, 2]] - G[T[:, 0]]); GN = d.facing(G, T); o += [np.percentile(l, 99.5), np.percentile(l, .5), ((fn * GN[T].mean(1)).sum(1) < 0).sum()]
        rows.append(o)
    R = np.array(rows); print("  on our own skin, 24 new places (stretch, squeeze, folded faces): before %.2f %.2f %.0f (worst %.0f), now %.2f %.2f %.0f (worst %.0f)" % (*R[:, :3].mean(0), R[:, 2].max(), *R[:, 3:].mean(0), R[:, 5].max()))
