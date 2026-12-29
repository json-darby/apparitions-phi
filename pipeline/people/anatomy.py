"""Are these the measures of a person? Builds a body from its recipe and from variations of it, and measures joints, breadths and girths.
  blender.sh anatomy.py jonas try.json     try.json: {"name of the try": {"build": {}, "body": {}, "fit": {"group/target": weight}}}"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np


def hull(P):
    P = sorted(map(tuple, P.round(6).tolist()))
    out = []
    for Q in (P, P[::-1]):
        h = []
        for q in Q:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (q[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (q[0] - h[-2][0]) <= 0: h.pop()
            h.append(q)
        out += h[:-1]
    h = np.array(out); return np.linalg.norm(h - np.roll(h, -1, 0), axis=1).sum()


def measure(B, own, H, J):
    """B: skin points, own: the bone each follows most, H: where each bone begins, J: named joints. Metres. Slices are cut through the edges-free cloud, two centimetres deep"""
    top, low = B[:, 2].max(), B[:, 2].min(); arm = np.char.startswith(own, ("upperarm")) | np.char.startswith(own, "lowerarm") | np.char.startswith(own, "hand"); fing = np.zeros(len(own), bool)
    for q in ("thumb", "index", "middle", "ring", "pinky"): fing |= np.char.startswith(own, q)
    tor = ~(arm | fing); at = lambda z, m, t=.010: B[m & (np.abs(B[:, 2] - z) < t)]; hip, sh = J["l-upper-leg"][2], J["l-shoulder"][2]; zs = np.linspace(hip - .06, sh, 70); W = np.array([np.ptp(at(z, tor)[:, 0]) for z in zs]); D = np.array([np.ptp(at(z, tor)[:, 1]) for z in zs]); mid = (zs > hip + .06) & (zs < sh - .25); w = np.flatnonzero(mid)[W[mid].argmin()]
    zw = low + .597 * (top - low); belt = at(zw, tor, .008); necks = [hull(q[:, :2]) for z in np.linspace(J["neck"][2] + .015, J["neck"][2] + .085, 9) if len(q := at(z, tor & (B[:, 1] > B[hd_][:, 1].min() + .055) if (hd_ := own == "head").any() else tor, .006)) > 8]
    u = H["middle_01_l"] - H["hand_l"]; u /= np.linalg.norm(u); t = (B[(np.char.endswith(own, "_l")) & (fing | np.char.startswith(own, "hand"))] - H["hand_l"]) @ u
    def ring(a, b, s, who): v = b - a; L = np.linalg.norm(v); v = v / L; q = B[who & (np.abs((B - a) @ v / L - s) < .04)] - a; e = np.cross(v, [0, 1., 0]); e /= np.linalg.norm(e); f = np.cross(v, e); return hull(np.c_[q @ e, q @ f])
    d = np.linalg.norm; k = lambda n: np.char.startswith(own, n) & np.char.endswith(own, "_l"); hd = own == "head"
    return dict(tall=top - low, joints=d(H["upperarm_l"] - H["upperarm_r"]), across=max(np.ptp(at(z, ~fing, .008)[:, 0]) if 0 else np.ptp(B[(np.abs(B[:, 2] - z) < .008) & (tor | np.char.startswith(own, "upperarm")) & (np.abs(B[:, 0]) < abs(J["l-shoulder"][0]) + .06)][:, 0]) for z in np.linspace(sh - .02, sh + .02, 3)), jointz=H["upperarm_l"][2] - low, neckz=J["neck"][2] - low, waist=np.ptp(belt[:, 0]), waistd=np.ptp(belt[:, 1]), hips=W[zs < hip + .05].max(), chestd=D[zs > sh - .20].max(), uparm=d(H["lowerarm_l"] - H["upperarm_l"]), fore=d(H["hand_l"] - H["lowerarm_l"]), hand=t.max(), leg=hip - low, chin=top - B[hd & (np.abs(B[:, 0]) < .012) & (B[:, 1] < B[hd][:, 1].min() + .06)][:, 2].min(), neck=min(necks), knee=J["l-knee"][2] - low, crotch=B[(np.abs(B[:, 0]) < .012) & tor][:, 2].min() - low, bicep=ring(H["upperarm_l"], H["lowerarm_l"], .55, k("upperarm")), forearm=max(ring(H["lowerarm_l"], H["hand_l"], q, k("lowerarm")) for q in (.12, .17, .22, .27)), wrist=ring(H["lowerarm_l"], H["hand_l"], .94, k("lowerarm") | k("hand")), thigh=ring(np.array(J["l-upper-leg"]), np.array(J["l-knee"]), .25, k("thigh")), calf=ring(np.array(J["l-knee"]), np.array(J["l-ankle"]), .3, k("calf")))


if __name__ == "__main__":
    import bpy, story, export, body
    a = sys.argv[sys.argv.index("--") + 1:]; n = a[0]; tries = json.load(open(a[1])); rows = {}; heads = {}
    for name, t in tries.items():
        for x in list(bpy.data.objects): bpy.data.objects.remove(x)
        p = story.person(n)[0]; story.NOW_[0] = n; p["build"].update(t.get("build", {})); p["body"].update(t.get("body", {})); fit = dict(p["fit"]); fit.update(t.get("fit", {})); p["fit"] = [(k, v) for k, v in fit.items() if v > 0]; o, rig, J = body.make(p); names = [b.name for b in rig.data.bones]; g = {v.index: v.name for v in o.vertex_groups}; ids = body.ids(o, "body"); V = o.data.vertices; own = np.array([max(((w.weight, g[w.group]) for w in V[int(i)].groups if g[w.group] in names), default=(0, "none"))[1] for i in ids]); B = np.array([V[int(i)].co[:] for i in ids]); rows[name] = measure(B, own, {b.name: np.array(b.head_local[:]) for b in rig.data.bones}, {k: np.array(v[:]) for k, v in J.items()}); m = own == "head"; heads[name] = B[m]
    keys = list(next(iter(rows.values()))); print("ANAT", n.ljust(12), " ".join(k[:7].rjust(7) for k in keys))
    for name, r in rows.items(): print("ANAT", name.ljust(12), " ".join(("%.1f" % (r[k] * 100)).rjust(7) for k in keys)); 
    for name, h in heads.items():
        f = heads[next(iter(heads))]
        if len(h) == len(f): a_, b_ = h - h.mean(0), f - f.mean(0); s = (a_ * b_).sum() / (a_ * a_).sum(); print("ANAT head", name, "size x%.3f, shape apart %.1f mm" % (1 / s, np.linalg.norm(a_ * s - b_, axis=1).max() * 1e3))
