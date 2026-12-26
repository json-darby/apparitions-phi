"""Pictures of what we made, lit like a street at night (or flat, to see the shape)."""
import math

import bpy
from mathutils import Vector


def mat(name, colour, rough=0.6, **k):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    for n, v in k.items():
        b.inputs[n].default_value = v
    return m


def lights(kind="studio"):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.055, 0.07, 1)
    rows = [((-2.2, -3.2, 3.2), 190, (1, 0.93, 0.85), 1.4), ((2.8, -1.6, 2.0), 60, (0.75, 0.85, 1), 1.6), ((1.2, 2.8, 2.8), 160, (1, 0.9, 0.95), 1.0)]
    if kind == "night":
        rows = [((-2.2, -2.4, 2.6), 130, (1, 0.25, 0.6), 1.0), ((2.6, -2.0, 2.2), 110, (1, 0.72, 0.42), 1.0), ((0.8, 2.8, 2.6), 170, (0.35, 0.6, 1), 1.0)]
    for at, power, colour, size in rows:
        d = bpy.data.lights.new("l", "AREA")
        d.energy, d.color, d.size = power, colour, size
        o = bpy.data.objects.new("l", d)
        o.location = at
        o.rotation_euler = (Vector((0, 0, 1.0)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(o)


def shot(path, target=(0, 0, 0.82), turn=0.0, dist=4.2, lens=70, size=(420, 820), samples=24):
    s = bpy.context.scene
    c = s.camera
    if c is None:
        c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        bpy.context.collection.objects.link(c)
        s.camera = c
    a, t = math.radians(turn), Vector(target)
    c.location = t + Vector((math.sin(a) * dist, -math.cos(a) * dist, dist * 0.04))
    c.rotation_euler = (t - c.location).to_track_quat("-Z", "Y").to_euler()
    c.data.lens = lens
    setup(size, samples)
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def setup(size, samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = samples, True, 4
    s.cycles.transparent_max_bounces = 12
    s.render.resolution_x, s.render.resolution_y, s.render.threads_mode, s.render.threads = *size, "FIXED", 3
    s.view_settings.view_transform = "AgX"
