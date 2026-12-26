"""The character engine, part 2a: a recipe becomes a real body with a skeleton. Runs inside Blender."""
from __future__ import annotations

import os
import random

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

import recipe as R

TARGETS = LocationService.get_mpfb_data("targets")


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _age(years: float) -> float:
    """The body maker's own scale: 0.5 is 25 years, 1.0 is 90. Below 0.5 is a child, and is never used."""
    assert years >= R.AGE_MIN, "adults only"
    return max(0.5, min(1.0, 0.5 + 0.5 * (years - 25) / 65))


# features that read as feminine when positive. Added on top of the person's own sliders, in proportion to how far
# their face leans away from their frame, so a face can be softer or stronger than the skeleton under it.
FACE_LEAN = dict(jaw=-0.75, chin_width=-0.6, chin_height=-0.4, brow_height=0.55, nose_width=-0.45, nose_hump=-0.4, eye_size=0.4, lip_upper=0.2, lip_lower=0.2, cheekbones=0.35, cheek_full=0.1, ear_size=-0.3)


# how far each slider may really go: some of the body maker's shapes are caricatures at full strength
STRENGTH = dict(lip_upper=0.22, lip_lower=0.22, cheek_full=0.22, mouth_width=0.6, cupids_bow=0.5, face_fat=0.4, eye_size=0.6, nose_width=0.7, nose_hump=0.6, ear_size=0.6, ear_out=0.6, chin_out=0.6, head_width=0.5, mouth_corners=0.5, brow_angle=0.6, eye_tilt=0.7, eye_apart=0.6)


def _slide(obj, pair, value, lop, r):
    if abs(value) < 0.02:
        return
    path = pair[0] if value < 0 else pair[1]
    for side in ("l", "r") if "*" in path else ("",):
        full = os.path.join(TARGETS, path.replace("*", side) + ".target.gz")
        TargetService.load_target(obj, full, weight=abs(value) * (1 + (r.uniform(-lop, lop) * 2 if side else 0)))


def make(p: dict):
    """Returns (mesh with every helper still on it, armature, joints {name: Vector})."""
    r = random.Random(p["seed"] * 7 + 1)
    b = p["build"]
    macro = dict(gender=1.0 - p["lean"]["frame"], age=_age(p["age"]), muscle=b["muscle"], weight=b["weight"], height=b["height"],
                 proportions=b["proportions"], cupsize=b["bust"] * (0.35 + 0.65 * p["lean"]["style"]), firmness=max(0.3, 0.75 - 0.4 * (p["age"] - 25) / 55), race=dict(p["race"]))
    o = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
    away = p["lean"]["face"] - p["lean"]["frame"]
    for path, w in p.get("fit", ()):  # a face measured from a portrait: see fit.py
        TargetService.load_target(o, os.path.join(TARGETS, path + ".target.gz"), weight=w)
    for k, v in ({} if "fit" in p else p["face"]).items():
        _slide(o, R.FACE[k], max(-1.0, min(1.0, v + away * FACE_LEAN.get(k, 0))) * STRENGTH.get(k, 0.8), p["lopsided"], r)
    for k, v in p["body"].items():
        _slide(o, R.BODY[k], v, p["lopsided"], r)
    if "fit" not in p:
        TargetService.load_target(o, os.path.join(TARGETS, p["head"]["shape"] + ".target.gz"), weight=p["head"]["amount"])
    # settle all the sliders into the mesh itself
    o.shape_key_add(name="all", from_mix=True)
    co = np.empty(len(o.data.vertices) * 3, "f")
    o.data.shape_keys.key_blocks["all"].data.foreach_get("co", co)
    o.shape_key_clear()
    co = co.reshape(-1, 3)
    if p.get("finish"): import face3d_field; co += face3d_field.field(p["finish"])  # solved on both portraits (face3d.py): the last fraction of a millimetre
    elif p.get("true"): import true; co += true.field(*p["true"])  # the last millimetres, measured in the game against the portrait
    if p.get("finish"): import form; co = form.neck(co, p["gender"] == "woman", .55 if p["gender"] == "woman" else 1.).astype("f")
    elif p["gender"] in ("woman", "man"): import form; co = form.give(co, p["gender"] == "woman", own="true" in p and len(p["true"][0]) == 1 and p["true"][0][0][1] == 1.0).astype("f")
    skin = ids(o, "body")
    co[:, 2] -= co[skin, 2].min()
    _scale[0] = p["cm"] / 100 / co[skin, 2].max()
    co *= _scale[0]
    o.data.vertices.foreach_set("co", co.ravel())
    o.data.update()
    joints = {g.name[6:]: Vector(co[ids(o, g.name)].mean(0)) for g in o.vertex_groups if g.name.startswith("joint-")}
    rig = HumanService.add_builtin_rig(o, "game_engine")
    _groups.clear()
    o["scale"] = float(_scale[0])
    return o, rig, joints


_groups: dict = {}
_scale = [1.0]


def ids(o, name):
    """vertex numbers in a group"""
    k = (o.name, len(o.data.vertices))
    if k not in _groups:
        g = {x.index: [] for x in o.vertex_groups}
        for v in o.data.vertices:
            for w in v.groups:
                g[w.group].append(v.index)
        _groups.clear()
        _groups[k] = {x.name: np.array(g[x.index], int) for x in o.vertex_groups}
    return _groups[k].get(name, np.array([], int))


def part(o, name, keep):
    """a copy of the body that holds only the vertices in `keep`"""
    c = o.copy()
    c.data = o.data.copy()
    c.name = c.data.name = name
    c.hide_render = False
    bpy.context.collection.objects.link(c)
    bm = bmesh.new()
    bm.from_mesh(c.data)
    k = set(int(i) for i in keep)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in k], context="VERTS")
    bm.to_mesh(c.data)
    bm.free()
    for f in c.data.polygons:
        f.use_smooth = True
    return c
