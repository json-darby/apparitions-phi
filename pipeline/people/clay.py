"""A head in plain grey, bald, seen as a portrait camera sees it: the only fair way to judge or measure a shape.
blender.sh clay.py mode name...   mode: any of s (sliders only), t (and true.py's push), f (and form.py), n (face3d.py, both portraits in real depth). Writes out/clay-<name>-<mode>-<view>.png and .npz"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(__file__)); import bpy, numpy as np, body, face3d_field, cast, look, form, export, features
from mathutils import Vector
OUT = sys.argv[-1]; a = sys.argv[sys.argv.index("--") + 1:-1]; give = form.give; DIST = float(os.environ.get("DIST", 1.5)); N = int(os.environ.get("PX", 480)); LIP = int(os.environ.get("LIP", 1)); LIDS = os.environ.get("LIDS", "1") == "1"; FRAME = .34  # metres of the head's plane across the picture
VIEWS = dict(front=0, turn=float(os.environ.get("TURN", 32)), side=88)


def inside(q, R):
    a, b = R, np.roll(R, -1, 0); up = (a[:, 1] > q[1]) != (b[:, 1] > q[1]); return bool((up & (q[0] < (b[:, 0] - a[:, 0]) * (q[1] - a[:, 1]) / np.where(up, b[:, 1] - a[:, 1], 1) + a[:, 0])).sum() % 2)


def light(at, power, size, col=(1, 1, 1), to=(0, 0, 0)):
    d = bpy.data.lights.new("l", "AREA"); d.energy, d.size, d.color = power, size, col; o = bpy.data.objects.new("l", d); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler(); bpy.context.collection.objects.link(o)


for n in a[1:]:
    for mode in a[0]:
        for x in list(bpy.data.objects): bpy.data.objects.remove(x)
        p = cast.person(n); p["beard"] = "none"
        features.give(p, n)
        if mode in "tf": p["true"] = ([(n, 1.0)], ())
        if mode == "n": p["fit"] = face3d_field.shape(n); p["finish"] = n; p.pop("true", None)
        form.give = give if mode == "f" else (lambda co, w, own=False, k=1.: co)
        o, rig, J = body.make(p); export.eyelids(o, features.eye_curve(p, n)) if LIDS else None; export.sockets(o) if LIDS else None; b = body.part(o, "b", body.ids(o, "body")); b.parent = None; b.modifiers.clear(); b.data.materials.clear(); b.data.materials.append(look.mat("clay", (.42, .42, .42), .62))
        rim = np.array([[*q.co] for q in o.data.vertices])[export.RINGS[LIP]]; cx = rim.mean(0); m = b.data.materials; m.append(look.mat("lip", (.23, .16, .16), .5))
        for g in b.data.polygons:
            c = np.mean([b.data.vertices[i].co[:] for i in g.vertices], 0)
            if c[1] < rim[:, 1].max() + .004 and inside(c[[0, 2]], rim[:, [0, 2]]): g.material_index = 1
        s = b.modifiers.new("s", "SUBSURF"); s.render_levels = 1; bpy.context.view_layer.objects.active = b; b.select_set(True); bpy.ops.object.shade_smooth()
        for q in "lr":
            v = np.array([o.data.vertices[i].co[:] for i in body.ids(o, f"helper-{q}-eye")]); c = (v.min(0) + v.max(0)) / 2; R = (v.max(0) - v.min(0))[0] / 2; bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=R, location=c); e = bpy.context.object; bpy.ops.object.shade_smooth(); e.data.materials.append(look.mat("eye", (.75, .75, .75), .15))
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=R * .46, location=c + np.array([0, -R * .905, 0])); e = bpy.context.object; bpy.ops.object.shade_smooth(); e.data.materials.append(look.mat("iris", (.03, .03, .03), .15))
        o.hide_render = True; sc = o["scale"]; z = (J["head"].z + J["head-2"].z) / 2; t = Vector((0, -.03 * sc / .1 * .1, z)); w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.16, .16, .17, 1)
        for k, ang in VIEWS.items():
            for l in [x for x in bpy.data.objects if x.type in ("LIGHT", "CAMERA")]: bpy.data.objects.remove(l)
            r = math.radians(ang); d = Vector((math.sin(r), -math.cos(r), 0)); side = Vector((math.cos(r), math.sin(r), 0)); light(t + d * 1.3 - side * .8 + Vector((0, 0, .75)), 15, .7, to=t); light(t + d * 1.0 + side * 1.2, 3, 1.2, to=t)
            c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); bpy.context.collection.objects.link(c); bpy.context.scene.camera = c; c.location = t + d * DIST; c.rotation_euler = (t - c.location).to_track_quat("-Z", "Y").to_euler(); c.data.sensor_width = 36; c.data.lens = 36 * DIST / FRAME
            look.setup((N, N), 12); bpy.context.scene.view_settings.view_transform = "Standard"; bpy.context.scene.render.filepath = f"{OUT}/clay-{n}-{mode}-{k}.png"; bpy.ops.render.render(write_still=True)
        np.savez(f"{OUT}/clay-{n}-{mode}.npz", co=np.array([v.co[:] for v in o.data.vertices], "f"), no=np.array([v.normal[:] for v in o.data.vertices], "f"), body=body.ids(o, "body"), t=np.array(t), dist=DIST, frame=FRAME, scale=sc, turn=VIEWS["turn"]); print("CLAY", n, mode)
