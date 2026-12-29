"""How flesh moves. Meta's human model (MHR, Apache-2.0: 127 joints, twist spread along each limb, 3,000 bending shapes) posed like one of our own people,
so that shoulder, armpit, elbow, wrist, hip, knee and neck take the shape a body takes. NumPy only.
  Man().pose({...}) -> joints, skin        like(names, turns) -> the same pose as one of our skeletons        carry(person) -> what our skin must add in that pose"""
import os, numpy as np
W = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../work/people")) + "/"
def qm(a, b): ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0); return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def qr(q, v): u, w = q[..., :3], q[..., 3:]; t = 2 * np.cross(u, v); return v + w * t + np.cross(u, t)
def qi(q): return q * [-1, -1, -1, 1]
def mat(q): x, y, z, w = np.moveaxis(q, -1, 0); return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)
def euler(r):  # turn about x, then y, then z, as the model counts
    h = r / 2; c, s = np.cos(h), np.sin(h); cx, cy, cz, sx, sy, sz = c[..., 0], c[..., 1], c[..., 2], s[..., 0], s[..., 1], s[..., 2]
    return np.stack([sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz], -1)
def six(r):
    c, s = np.cos(r), np.sin(r); cx, cy, cz, sx, sy, sz = c[:, 0], c[:, 1], c[:, 2], s[:, 0], s[:, 1], s[:, 2]
    return np.stack([cy * cz - 1, cy * sz, -sy, -cx * sz + sx * sy * cz, cx * cz + sx * sy * sz - 1, sx * cy], 1).ravel()
class Man:
    def __init__(s):
        M = np.load(W + "mhr/mini.npz"); B = np.load(W + "mhr/bend.npz"); s.names = [str(x) for x in M["rig.joint_names"]]; s.at = {n: i for i, n in enumerate(s.names)}; s.par = M["rig.joint_parents"].astype(int); s.off = M["rig.joint_offsets"].astype("f8"); s.pre = M["rig.joint_prerotations"].astype("f8"); s.pn = {str(x): i for i, x in enumerate(M["rig.parameter_names"])}; s.T = M["rig.parameter_transform"].astype("f8"); s.rest = M["lod.base_shape"].astype("f8"); s.S = M["lod.shape_vectors"]; s.F = M["lod.faces"].astype(int); s.wi, s.ww = M["lod.skin_indices"].astype(int), M["lod.skin_weights"].astype("f8")
        ib = M["rig.inverse_bind_pose"].astype("f8"); s.it, s.iq, s.is_ = ib[:, :3], ib[:, 3:7], ib[:, 7:]; i = M["rig.0.sparse_indices"].astype(int); s.net = np.zeros((3000, 750), "f4"); s.net[i[0], i[1]] = M["rig.0.sparse_weight"]; s.row, s.pt, s.val = B["row"].astype(int), B["pt"].astype(int), B["val"]
    def joints(s, p):
        x = np.zeros(s.T.shape[1])
        for k, v in p.items(): x[s.pn[k]] = v
        j = (s.T @ x).reshape(-1, 7); q = qm(s.pre, euler(j[:, 3:6])); t = j[:, :3] + s.off; sc = 2. ** j[:, 6]; Q, P, C = q.copy(), t.copy(), sc.copy()
        for i in range(len(q)):
            a = s.par[i]
            if a >= 0: Q[i] = qm(Q[a], q[i]); P[i] = P[a] + qr(Q[a], t[i] * C[a]); C[i] = C[a] * sc[i]
        return Q, P, C, j[:, 3:6]
    def bend(s, r): a = np.maximum(s.net @ six(r[2:]).astype("f4"), 0); v = s.val * a[s.row][:, None]; return np.stack([np.bincount(s.pt, v[:, k], len(s.rest)) for k in range(3)], 1)
    def skin(s, J, shape=None, flesh=True):
        Q, P, C, r = J; v = s.rest if shape is None else shape; v = v + (s.bend(r) if flesh else 0); q = qm(Q, s.iq); R = mat(q) * (C[:, None, None] * s.is_[:, :, None]); t = P + C[:, None] * qr(Q, s.it); return np.einsum("ni,nijk,nk->nj", s.ww, R[s.wi], v) + np.einsum("ni,nij->nj", s.ww, t[s.wi])
if __name__ == "__main__":
    import time; t = time.time(); m = Man(); J = m.joints({}); V = m.skin(J, flesh=False); print("loaded in %.1f s; at rest the skin lies on the stored shape within %.4f cm" % (time.time() - t, np.abs(V - m.rest).max())); print("bending shapes at rest", np.abs(m.bend(J[3])).max())
    for p in ({"l_uparm_rz": .8}, {"l_uparm_ry": .8}, {"l_uparm_twist": .8}, {"l_clavicle_ry": .3}, {"l_clavicle_rz": .3}, {"l_elbow_bend": 1.2}, {"l_lowarm_twist": 1.}):
        t = time.time(); J1 = m.joints(p); b = m.bend(J1[3]); d = lambda a, b_: (J1[1][m.at[b_]] - J1[1][m.at[a]]) / np.linalg.norm(J1[1][m.at[b_]] - J1[1][m.at[a]]); print(p, "upper arm points", d("l_uparm", "l_lowarm").round(2), "forearm", d("l_lowarm", "l_wrist").round(2), "flesh moves up to %.2f cm, %d points over 2 mm, %.2f s" % (np.linalg.norm(b, axis=1).max(), (np.linalg.norm(b, axis=1) > .2).sum(), time.time() - t))
