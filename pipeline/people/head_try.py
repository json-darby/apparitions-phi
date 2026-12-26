import sys, os, time
sys.path.insert(0, os.path.dirname(__file__)); import bpy, numpy as np, recipe, body, look, skin
from mathutils import Vector
def image(name, rgb, data=False):
    h,w=rgb.shape[:2]; i=bpy.data.images.new(name,w,h,float_buffer=True,is_data=data); a=np.ones((h,w,4),'f'); a[...,:3]=rgb if rgb.ndim==3 else rgb[...,None]; i.pixels.foreach_set(a.ravel()); return i
def skin_mat(p):
    c,r=skin.paint(p); m=look.mat('skin',(1,1,1),.5); n=m.node_tree; b=n.nodes['Principled BSDF']
    for k,(a,s) in enumerate(((c,'Base Color'),(r,'Roughness'))): t=n.nodes.new('ShaderNodeTexImage'); t.image=image(s,a,True); n.links.new(t.outputs[0],b.inputs[s])
    b.inputs['Subsurface Weight'].default_value=.12; b.inputs['Subsurface Radius'].default_value=(.012,.004,.002); b.inputs['Specular IOR Level'].default_value=.4; return m
def eyes(p,J,o):
    m=look.mat('eye',(1,1,1),.06); t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=image('eye',skin.eye(p),True); m.node_tree.links.new(t.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    for s in 'lr':
        v=np.array([o.data.vertices[i].co[:] for i in body.ids(o,f'helper-{s}-eye')]); c=(v.min(0)+v.max(0))/2; R=(v.max(0)-v.min(0))[0]/2
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=20,radius=R,location=c); e=bpy.context.object; e.data.materials.append(m); bpy.ops.object.shade_smooth()
        u=e.data.uv_layers[0]; q=np.array([e.data.vertices[l.vertex_index].co[:] for l in e.data.loops])/R; uv=np.stack([q[:,0]*.5+.5,q[:,2]*.5+.5],-1); u.data.foreach_set('uv',uv.astype('f').ravel())
if __name__=='__main__':
    import json
    OUT=sys.argv[-1]; which=sys.argv[sys.argv.index('--')+1:-1]; todo=dict(a=dict(seed=11,role='bar_host',gender='woman',ancestry='thai',age=27),b=dict(seed=12,role='local',gender='man',ancestry='thai',age=46),c=dict(seed=13,role='bar_host',gender='trans_woman',ancestry='thai',age=30),d=dict(seed=14,role='tourist',gender='man',ancestry='european',age=58),e=dict(seed=15,role='tourist',gender='woman',ancestry='african',age=33))
    for k in which:
        for x in list(bpy.data.objects): bpy.data.objects.remove(x)
        t=time.time(); q=dict(todo[k]); p=recipe.person(q.pop('seed'),**q); o,rig,J=body.make(p); json.dump(dict(cm=p['cm'],lean=p['lean'],bones=[dict(name=x.name,parent=x.parent.name if x.parent else None,head=[round(v,4) for v in x.head_local],tail=[round(v,4) for v in x.tail_local]) for x in rig.data.bones]),open(f'{OUT}/../skeleton-{k}.json','w')); b=body.part(o,'body',body.ids(o,'body')); b.parent=None; b.modifiers.clear(); b.data.materials.clear(); b.data.materials.append(skin_mat(p)); s=b.modifiers.new('s','SUBSURF'); s.render_levels=1; eyes(p,J,o); o.hide_render=True; look.lights()
        look.shot(f'{OUT}/head-{k}.png',(0,0,(J['head'].z+J['head-2'].z)/2+.005),18,1.15,125,(400,480),20); print('HEAD',k,p['cm'],p['lean'],p['hair'],p['beard'],p['makeup'],round(time.time()-t,1))
