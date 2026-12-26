"""Once only: the standard head as numbers, for the head map (headmap.py). Same body as texel.py."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import bpy, numpy as np, recipe, body
for x in list(bpy.data.objects): bpy.data.objects.remove(x)
p = recipe.person(1, role="local", sex="f", age=28, ancestry="thai"); p["face"] = {k: 0 for k in p["face"]}; p["body"] = {k: 0 for k in p["body"]}; p["head"]["amount"] = 0
p["build"].update(weight=.5, muscle=.5, height=.5, proportions=.5, bust=.4); p.update(cm=149.525, race=dict(asian=1.0, caucasian=0.0, african=0.0), lean=dict(frame=1.0, face=1.0, style=1.0, move=1.0), age=28)
o, rig, J = body.make(p); me = o.data; co = np.array([v.co[:] for v in me.vertices], "f"); no = np.array([v.normal[:] for v in me.vertices], "f"); isb = np.zeros(len(co), bool); isb[body.ids(o, "body")] = True
G = ["lips", "ears", "scalp", "fingernails", "toenails", "nipple", "Left"]; wt = np.zeros((len(co), len(G)), "f")
for k, g in enumerate(G): wt[body.ids(o, g), k] = 1
me.calc_loop_triangles(); T = np.array([t.vertices[:] for t in me.loop_triangles]); T = T[isb[T].all(1)]
assert abs(J["l-eye"].z - 1.397) < .003, "the standard head moved"
np.savez_compressed(sys.argv[-1] + "/../std.npz", co=co, no=no, T=T, wt=wt, groups=np.array(G), neck=J["neck"].z, joints=np.array([[*J[k]] for k in sorted(J)]), names=np.array(sorted(J))); print("STD", len(co), len(T))
