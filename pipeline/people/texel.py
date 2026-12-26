"""Once only: where every pixel of the skin picture sits on the body. The layout is the same for everyone, so faces are
painted on one standard head and fit every person. Saves work/people/texel.npz"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import bpy, numpy as np, recipe, body

for x in list(bpy.data.objects): bpy.data.objects.remove(x)
p = recipe.person(1, role="local", sex="f", age=28, ancestry="thai"); p["face"] = {k: 0 for k in p["face"]}; p["body"] = {k: 0 for k in p["body"]}; p["head"]["amount"] = 0
p["build"].update(weight=.5, muscle=.5, height=.5, proportions=.5, bust=.4)
# the standard head never changes: every painted feature is measured on it
p.update(cm=149.525, race=dict(asian=1.0, caucasian=0.0, african=0.0), lean=dict(frame=1.0, face=1.0, style=1.0, move=1.0), age=28)
o, rig, J = body.make(p); me = o.data
co = np.array([v.co[:] for v in me.vertices], "f"); no = np.array([v.normal[:] for v in me.vertices], "f"); uv = np.array([l.uv[:] for l in me.uv_layers[0].data], "f")
isb = np.zeros(len(co), bool); isb[body.ids(o, "body")] = True
G = ["lips", "ears", "scalp", "fingernails", "toenails", "nipple", "Left"]; wt = np.zeros((len(co), len(G)), "f")
for k, g in enumerate(G): wt[body.ids(o, g), k] = 1
me.calc_loop_triangles(); T = np.array([t.vertices[:] for t in me.loop_triangles]); L = np.array([t.loops[:] for t in me.loop_triangles]); ok = isb[T].all(1); T, L = T[ok], L[ok]
print("UVRANGE", uv[L].reshape(-1, 2).min(0), uv[L].reshape(-1, 2).max(0), "tris", len(T))
hz = J["neck"].z; head = co[T][:, :, 2].min(1) > hz - .02; hu = uv[L[head]].reshape(-1, 2); print("HEADUV", hu.min(0), hu.max(0), head.sum())
S = 2048; pos = np.zeros((S, S, 3), "f"); nor = np.zeros((S, S, 3), "f"); msk = np.zeros((S, S, len(G)), "f"); hit = np.zeros((S, S), bool); ti = np.zeros((S, S, 3), 'i4'); tw = np.zeros((S, S, 3), 'f2')
for t, l in zip(T, L):
    q = uv[l] * S - .5; a, b = np.floor(q.min(0)).astype(int), np.ceil(q.max(0)).astype(int) + 1; a = np.maximum(a, 0); b = np.minimum(b, S)
    if (b <= a).any(): continue
    X, Y = np.meshgrid(np.arange(a[0], b[0]), np.arange(a[1], b[1])); d = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
    if abs(d) < 1e-9: continue
    u = ((X - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (Y - q[0, 1])) / d; v = ((q[1, 0] - q[0, 0]) * (Y - q[0, 1]) - (X - q[0, 0]) * (q[1, 1] - q[0, 1])) / d; m = (u > -.02) & (v > -.02) & (u + v < 1.02)
    if not m.any(): continue
    w = np.stack([1 - u - v, u, v], -1)[m]; y, x = Y[m], X[m]; pos[y, x] = w @ co[t]; nor[y, x] = w @ no[t]; msk[y, x] = w @ wt[t]; hit[y, x] = True; ti[y, x] = t; tw[y, x] = w
np.savez_compressed(sys.argv[-1] + "/../texel.npz", pos=pos.astype("f2"), nor=nor.astype("f2"), msk=(msk * 255).astype("u1"), hit=hit, ti=ti, tw=tw, joints=np.array([[*J[k]] for k in sorted(J)]), names=np.array(sorted(J)), groups=np.array(G))
print("JOINTS", {k: tuple(round(x, 3) for x in J[k]) for k in J if not any(z in k for z in ("finger", "toe", "foot"))})
assert abs(J["l-eye"].z - 1.397) < .003 and abs(J["mouth"].z - 1.367) < .003, "the standard head moved"
import collections; e = body.ids(o, "helper-l-eye"); print("EYE", co[e].min(0), co[e].max(0)); print("HIT", hit.mean())
lp = body.ids(o, "lips"); print("LIPS", co[lp].min(0), co[lp].max(0)); sc = body.ids(o, "scalp"); print("SCALP", co[sc].min(0), co[sc].max(0))
