"""temporary: walk the edge loops of the lips"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__)); import bpy, bmesh, numpy as np, body, cast, recipe
for x in list(bpy.data.objects): bpy.data.objects.remove(x)
p = cast.person("ploy", False); p["fit"] = []; o, rig, J = body.make(p); S = set(int(i) for i in body.ids(o, "body")); bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
def walk(v0, sgn):
    v = bm.verts[v0]; e = max((e for e in v.link_edges if e.other_vert(v).index in S), key=lambda e: sgn * (e.other_vert(v).co.x - v.co.x)); out = []
    while len(out) < 40:
        v = e.other_vert(v); out.append(v.index)
        if len(v.link_edges) != 4: break
        fs = set(e.link_faces); n = [x for x in v.link_edges if x is not e and not (set(x.link_faces) & fs)]
        if len(n) != 1 or v.index == v0: break
        e = n[0]
    return out
for v in (362, 455, 466, 467, 509, 468, 474, 520, 537, 540, 523, 493, 494, 513, 495, 496, 492):
    w = walk(v, 1); print("LOOP", v, len(w), w, [tuple((np.array(bm.verts[i].co) * 1000).round(1)) for i in w[-3:]])
import json; json.dump([walk(v, 1) for v in (362, 455, 466, 467, 509, 468, 474, 520, 537)], open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "lips.json"), "w"))
