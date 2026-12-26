"""After sculpt.py: every built person's planes turned to face the way their own head does, straight in the finished file. repal.py [name...]"""
import glob, json, os, sys, zlib
import numpy as np
import skin
W = skin.WORK; TO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../app/public/packs/people")


def turned(co):
    q = np.load(W + "/planes.npz"); T, f = q["T"], q["face"]; n = np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]); N = np.zeros((256, 3)); ok = f >= 0; np.add.at(N, f[ok], n[ok]); return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def calm(q, f, tall):
    """crease shade on bare skin: a point may be as dark as the skin round it, never a lone black mark (a ray that met the layer just behind it)"""
    P = q["p"][:, :3] / 32767 * 2.2; k = q["n"][:, 3]; skin_ = (k == 0) | ((k == 1) & (P[:, 2] < .885 * tall)); w = np.unique((P * 4000).round().astype(int), axis=0, return_inverse=True)[1].ravel(); m = w.max() + 1
    ao = np.zeros(m); np.maximum.at(ao, w, q["p"][:, 3] / 32767); f = np.asarray(f).reshape(-1, 3); f = w[f[(k[f] < 2).all(1)]]; e = np.unique(np.r_[f[:, [0, 1]], f[:, [1, 0]], f[:, [1, 2]], f[:, [2, 1]], f[:, [0, 2]], f[:, [2, 0]]], axis=0); e = e[e[:, 0] != e[:, 1]]; s = np.searchsorted(e[:, 0], np.arange(m + 1)); mine = np.zeros(m, bool); mine[w[skin_]] = True
    for _ in range(3):
        v = ao[e[:, 1]]; v = v[np.lexsort((v, e[:, 0]))]; n = np.diff(s); mid = np.where(n > 2, v[np.minimum(s[:-1] + n // 2, len(v) - 1)], 0) if len(v) else np.zeros(m); ao = np.where(mine, np.maximum(ao, mid - .08), ao)
    out = q["p"][:, 3].copy(); out[skin_] = np.maximum(out[skin_], (np.clip(ao[w[skin_]], 0, 1) * 32767).round()).astype("i2"); return out


V = np.dtype([("p", "<i2", 4), ("n", "i1", 4), ("u", "<u2", 2), ("c", "u1", 4), ("b", "u1", 4), ("w", "u1", 4)])


def one(n):
    raw = bytearray(zlib.decompress(open(f"{TO}/{n}.bin", "rb").read(), -15)); h = int(np.frombuffer(raw[:4], "<u4")[0]); H = json.loads(raw[4:4 + h]); was = bytes(raw)
    for L in H["lod"]:
        a = 4 + h + L["v"]; q = np.frombuffer(bytes(raw[a:a + 28 * L["nv"]]), V).copy(); q["p"][:, 3] = calm(q, np.frombuffer(bytes(raw), "<u2", L["ni"], 4 + h + L["i"]), H["tall"]); raw[a:a + 28 * L["nv"]] = q.tobytes()
    at = 4 + h + H["pal"]; new = np.c_[(turned(np.load(f"{W}/out/{n}-co.npy")) * 127).round(), np.zeros(256)].astype("i1").tobytes()
    raw[at:at + 1024] = new
    if bytes(raw) == was: return
    z = zlib.compressobj(9, zlib.DEFLATED, -15); out = z.compress(bytes(raw)) + z.flush(); open(f"{TO}/{n}.new", "wb").write(out); os.replace(f"{TO}/{n}.new", f"{TO}/{n}.bin"); print("PLANES", n)


if __name__ == "__main__":
    for n in sys.argv[1:] or sorted(os.path.basename(f)[:-4] for f in glob.glob(TO + "/*.bin")): one(n)
