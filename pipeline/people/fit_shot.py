"""front pictures of each cast head with a known camera, and where every point of it is, for fit.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__)); import bpy, numpy as np, body, cast, look, head_try
OUT = sys.argv[-1]
for n in sys.argv[sys.argv.index("--") + 1:-1]:
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    p = cast.person(n); p["beard"] = "none"; p["marks"]["freckles"] = 0; o, rig, J = body.make(p); b = body.part(o, "b", body.ids(o, "body")); b.parent = None; b.modifiers.clear(); b.data.materials.clear(); b.data.materials.append(head_try.skin_mat(p)); head_try.eyes(p, J, o); o.hide_render = True; look.lights()
    c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); bpy.context.collection.objects.link(c); bpy.context.scene.camera = c; z = (J["head"].z + J["head-2"].z) / 2; S = .30 * o["scale"]
    look.setup((512, 512), 6); bpy.context.scene.render.filepath = f"{OUT}/fit-{n}.png"; c.data.type = "ORTHO"; c.data.ortho_scale = S; c.location = (0, -2, z); c.rotation_euler = (1.5707963, 0, 0); bpy.ops.render.render(write_still=True)
    f = np.array([t.vertices[:] for t in o.data.loop_triangles]) if o.data.loop_triangles else np.zeros((0, 3), int); np.savez(f"{OUT}/fit-{n}.npz", co=np.array([v.co[:] for v in o.data.vertices], "f"), body=body.ids(o, "body"), z=z, S=S, scale=o["scale"]); print("FITSHOT", n)
