"""A whole person: whole.py name [name...]  or  whole.py seed:4"""
import sys, os, time
sys.path.insert(0, os.path.dirname(__file__)); import bpy, numpy as np, recipe, body, look, skin, dress, hair, cast, head_try


def cloth_mat(name, c, rough):
    m = look.mat(name, c, rough); b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Sheen Weight"].default_value = .15; return m


def hair_mat(p):
    m = look.mat("hair", (1, 1, 1), .38); n = m.node_tree; b = n.nodes["Principled BSDF"]; l, a = hair.strands(p); hc = np.array(skin.HAIR[p["hair"]["colour"]], "f"); h = l.shape[0]; px = np.ones((h, h, 4), "f"); px[..., :3] = np.clip(l[..., None] * hc * 1.5, 0, 1); px[..., 3] = a
    i = bpy.data.images.new("hair", h, h, alpha=True, float_buffer=True, is_data=True); i.pixels.foreach_set(px.ravel()); t = n.nodes.new("ShaderNodeTexImage"); t.image = i; v = n.nodes.new("ShaderNodeVertexColor"); v.layer_name = "tone"; x = n.nodes.new("ShaderNodeMix"); x.data_type, x.blend_type = "RGBA", "MULTIPLY"; x.inputs[0].default_value = 1
    n.links.new(t.outputs[0], x.inputs[6]); n.links.new(v.outputs[0], x.inputs[7]); n.links.new(x.outputs[2], b.inputs["Base Color"]); n.links.new(t.outputs[1], b.inputs["Alpha"]); b.inputs["Anisotropic"].default_value = .5; return m


def build(p, log=print):
    t = time.time(); o, rig, J = body.make(p); o.hide_render = True; solid = dress.shell(o); worn, cover = [], []; log("BODY", round(time.time() - t, 1))
    for kind, k, colour, rough in p["wear"]:
        t = time.time(); m = cloth_mat(kind, colour, rough)
        if kind == "shoes": g = dress.shoes(o, J, k, (m, look.mat("sole", (.5, .48, .44) if k == "sneaker" else (.03, .025, .02), .8)))
        else: g = [{"top": dress.top, "trousers": dress.legs, "skirt": dress.skirt}[kind](o, J, solid, **k)]
        for x in g:
            if kind != "shoes": x.data.materials.clear(); x.data.materials.append(m)
        worn += g; cover.append((kind, k)); log("WORE", kind, sum(len(x.data.polygons) for x in g), round(time.time() - t, 1))

    def hide(P, arm, sl, leg):
        h = np.zeros(len(P), bool); hip = J["l-upper-leg"].z
        for kind, k in cover:
            if kind == "top": h |= (sl < k["sleeve"] - .10) & (P[:, 2] > hip + .06) & (P[:, 2] < dress.neck_line(P, J, k.get("neck", 0), k.get("wide", .075), k.get("collar", 0)) - .025)
            if kind == "trousers": h |= (arm < .2) & (P[:, 2] < J["spine-4"].z - .01) & (leg < k.get("length", 1.93) - .10)
            if kind == "skirt": h |= (arm < .2) & (P[:, 2] < J["spine-4"].z - .01) & (P[:, 2] > hip - (hip - J["l-knee"].z) * k["length"] + .10)
            if kind == "shoes" and k != "sandal": h |= P[:, 2] < J["l-ankle"].z * .45
        return h
    s = dress.bare(o, J, hide); s.data.materials.clear(); s.data.materials.append(head_try.skin_mat(p)); q = s.modifiers.new("s", "SUBSURF"); q.levels, q.render_levels = 0, 1; head_try.eyes(p, J, o); t = time.time(); g = hair.grow(o, J, p, [x for x in worn if x.name.startswith("top")])
    if g: g.data.materials.append(hair_mat(p)); log("HAIR", len(g.data.polygons), round(time.time() - t, 1))
    solid.hide_render = True; return o, rig, J


if __name__ == "__main__":
    OUT = sys.argv[-1]
    for n in sys.argv[sys.argv.index("--") + 1:-1]:
        for x in list(bpy.data.objects): bpy.data.objects.remove(x)
        t = time.time(); p = cast.person(n); o, rig, J = build(p); look.lights(); H = p["cm"] / 100
        look.shot(f"{OUT}/{n}-full.png", (0, 0, H * .5), 20, 4.6, 80, (380, 780), 16); look.shot(f"{OUT}/{n}-head.png", (0, -.02, J["head"].z + .05), 24, 1.2, 82, (560, 780), 24); print("PERSON", n, round(time.time() - t, 1))
