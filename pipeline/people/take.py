"""A recorded or animated movement, put on our skeleton: python -I take.py list <file> | make <name> <file> [clip] [--from s --to s --loop] | all | cmu
Reads a .glb (Quaternius), a pair of .asf + .amc or a .bvh (Carnegie Mellon). `cmu` cuts every recording the game uses, see CUTS and MOVES. Every bone is kept as its turn, in model space, from
ONE standing pose that both skeletons can be put in: upright, arms straight out, palms down, thumbs forward, feet forward.
Because it is a turn and not a place, long and short people get the same joint directions. app/src/night/people/takes.ts reads
the result. Model space is ours: Z up, facing -Y, their left is +X. 30 a second.

The file: 'PTK1', u16 frames, u8 loops, u8 bones, f32 metres from hip joint to ankle of whoever moved, then for each bone u16 keys,
u16 frame of each, 3 x i16 of each (the three smaller parts of the turn; which one is left out is in the lowest bits of the first
two), then the same for the hips' travel, in that leg's length: 3 x i16, 1/8000 of a leg."""
import sys, os, json, struct, re
import numpy as np
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
HZ = 30
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
OUT = os.path.join(ROOT, 'app', 'public', 'packs', 'people', 'takes'); WORK = os.path.join(ROOT, 'pipeline', 'work', 'people', 'moves')
TO = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # y up, facing +z -> z up, facing -y

# ---- turns ----
def mat(q):
    x, y, z, w = np.moveaxis(np.asarray(q, float), -1, 0)
    return np.stack([np.stack([1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], -1), np.stack([2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], -1), np.stack([2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)], -1)], -2)
def quat(m):
    m = np.asarray(m, float); t = np.stack([1+m[..., 0, 0]-m[..., 1, 1]-m[..., 2, 2], 1-m[..., 0, 0]+m[..., 1, 1]-m[..., 2, 2], 1-m[..., 0, 0]-m[..., 1, 1]+m[..., 2, 2], 1+m[..., 0, 0]+m[..., 1, 1]+m[..., 2, 2]], -1)
    a, b, c = m[..., 2, 1]-m[..., 1, 2], m[..., 0, 2]-m[..., 2, 0], m[..., 1, 0]-m[..., 0, 1]; d, e, f = m[..., 1, 0]+m[..., 0, 1], m[..., 0, 2]+m[..., 2, 0], m[..., 2, 1]+m[..., 1, 2]
    c4 = np.stack([np.stack([t[..., 0], d, e, a], -1), np.stack([d, t[..., 1], f, b], -1), np.stack([e, f, t[..., 2], c], -1), np.stack([a, b, c, t[..., 3]], -1)], -2)
    q = np.take_along_axis(c4, np.argmax(t, -1)[..., None, None], -2)[..., 0, :]; return q / np.linalg.norm(q, axis=-1, keepdims=True)
def steady(q):  # no sign flips from one frame to the next
    q = q.copy()
    for i in range(1, len(q)):
        if np.dot(q[i], q[i-1]) < 0: q[i] = -q[i]
    return q
def swing(a, b):  # the shortest turn from direction a to direction b
    a, b = np.asarray(a, float), np.asarray(b, float); a = a/np.linalg.norm(a); b = b/np.linalg.norm(b); v = np.cross(a, b); c = a @ b; k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3)+k+k@k/(1+c)

# ---- .glb ----
def glb(path):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20+n]); b = d[20+n+8:]; T = {5126: ('<f4', 4), 5123: ('<u2', 2), 5121: ('u1', 1), 5122: ('<i2', 2)}; W = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; w = W[a['type']]; return np.frombuffer(b, T[a['componentType']][0], a['count']*w, v.get('byteOffset', 0)+a.get('byteOffset', 0)).reshape(a['count'], w).astype(float)
    return j, acc
NEXT = {'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot'}
def from_glb(path, clip):
    j, acc = glb(path); N = j['nodes']; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; sk = j['skins'][0]; at = {N[i]['name'].lower(): i for i in sk['joints']}
    bind = {i: np.linalg.inv(m) for i, m in zip(sk['joints'], acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1))}
    a = next(x for x in j['animations'] if x['name'] == clip); ch = {(c['target']['node'], c['target']['path']): (acc(a['samplers'][c['sampler']]['input'])[:, 0], acc(a['samplers'][c['sampler']]['output'])) for c in a['channels']}
    end = max(v[0][-1] for v in ch.values()); t = np.arange(round(end*HZ)+1)/HZ; M = {}
    def val(i, p, d):
        if (i, p) not in ch: return np.tile(np.array(N[i].get(p, d), float), (len(t), 1))
        k, v = ch[(i, p)]; v = steady(v) if p == 'rotation' else v; o = np.stack([np.interp(t, k, v[:, q]) for q in range(v.shape[1])], -1); return o/np.linalg.norm(o, axis=-1, keepdims=True) if p == 'rotation' else o
    def world(i):
        if i not in M:
            m = np.tile(np.eye(4), (len(t), 1, 1)); m[:, :3, :3] = mat(val(i, 'rotation', [0, 0, 0, 1])) * val(i, 'scale', [1, 1, 1])[:, None, :]; m[:, :3, 3] = val(i, 'translation', [0, 0, 0]); M[i] = world(par[i]) @ m if i in par else m
        return M[i]
    turn = {}
    for b in BONES:
        i = at[b]; R = world(i)[:, :3, :3]; R = R/np.linalg.norm(R, axis=1, keepdims=True); B = bind[i][:3, :3]; B = B/np.linalg.norm(B, axis=0); A = np.eye(3)
        if b[:-2] in NEXT: A = swing([-1 if b[-1] == 'r' else 1, 0, 0] if 'arm' in b else [0, -1, 0], bind[at[NEXT[b[:-2]]+b[-2:]]][:3, 3]-bind[i][:3, 3])  # their rest is not quite straight either
        turn[b] = TO @ (R @ B.T @ A) @ TO.T
    p = world(at['pelvis'])[:, :3, 3]; leg = sum(np.linalg.norm(bind[at[x]][:3, 3]-bind[at[y]][:3, 3]) for x, y in (('thigh_l', 'calf_l'), ('calf_l', 'foot_l')))
    joints = {b: world(at[b])[:, :3, 3] @ TO.T for b in BONES}; return turn, (p-bind[at['pelvis']][:3, 3]) @ TO.T / leg, leg, joints

# ---- .asf and .amc ----
CMU = {'pelvis': 'root', 'spine_01': 'lowerback', 'spine_02': 'upperback', 'spine_03': 'thorax', 'neck_01': 'lowerneck', 'head': 'head', 'clavicle_l': 'lclavicle', 'upperarm_l': 'lhumerus', 'lowerarm_l': 'lradius', 'hand_l': 'lhand', 'thigh_l': 'lfemur', 'calf_l': 'ltibia', 'foot_l': 'lfoot', 'ball_l': 'ltoes'}
CMU.update({k[:-1]+'r': 'r'+v[1:] for k, v in list(CMU.items()) if k.endswith('_l')})
STRAIGHT = {'arm': [1, 0, 0], 'leg': [0, -1, 0]}  # the pose above, in their axes (y up, facing +z), left side
def rot(ax, deg): a = np.radians(np.asarray(deg, float)); c, s = np.cos(a), np.sin(a); o, l = np.zeros_like(a), np.ones_like(a); r = {'x': [[l, o, o], [o, c, -s], [o, s, c]], 'y': [[c, o, s], [o, l, o], [-s, o, c]], 'z': [[c, -s, o], [s, c, o], [o, o, l]]}[ax]; return np.stack([np.stack(q, -1) for q in r], -2)
def asf(path):
    B = {}; cur = None; kids = {}; mode = ''; unit = 1.0; root = {}
    for line in open(path, encoding='latin1'):
        w = line.split()
        if not w or w[0].startswith('#'): continue
        if w[0].startswith(':'): mode = w[0]; continue
        if mode == ':units' and w[0] == 'length': unit = float(w[1])
        elif mode == ':root' and w[0] in ('order', 'axis', 'orientation', 'position'): root[w[0]] = w[1:]
        elif mode == ':bonedata':
            if w[0] == 'begin': cur = {'dof': []}
            elif w[0] == 'end': B[cur['name']] = cur
            elif w[0] == 'name': cur['name'] = w[1]
            elif w[0] == 'direction': cur['dir'] = np.array(w[1:4], float)
            elif w[0] == 'length': cur['len'] = float(w[1])
            elif w[0] == 'axis': cur['axis'] = np.array(w[1:4], float)
            elif w[0] == 'dof': cur['dof'] = w[1:]
        elif mode == ':hierarchy' and w[0] not in ('begin', 'end'): kids[w[0]] = w[1:]
    return B, {c: p for p, cs in kids.items() for c in cs}, 0.0254/unit, root
def from_asf(skel, amc, fps=120, t0=0.0, t1=None):
    B, par, m, root = asf(skel); F = []
    for line in open(amc, encoding='latin1'):
        w = line.split()
        if not w or w[0][0] in '#:': continue
        if len(w) == 1 and w[0].isdigit(): F.append({})
        elif F: F[-1][w[0]] = [float(x) for x in w[1:]]
    F = F[int(t0*fps):None if t1 is None else int(t1*fps)+1]; n = len(F); G = {}; P = {}
    r = np.array([f['root'] for f in F]); G['root'] = rot('z', r[:, 5]) @ rot('y', r[:, 4]) @ rot('x', r[:, 3]); P['root'] = r[:, :3]*m; end = {'root': P['root']}
    def go(b):
        if b in G: return
        p = par[b]; go(p); q = B[b]; C = rot('z', q['axis'][2]) @ rot('y', q['axis'][1]) @ rot('x', q['axis'][0]); v = {d: np.array([f.get(b, [0]*len(q['dof']))[i] for f in F]) for i, d in enumerate(q['dof'])}; z = np.zeros(n)
        M = rot('z', v.get('rz', z)) @ rot('y', v.get('ry', z)) @ rot('x', v.get('rx', z)); G[b] = G[p] @ C @ M @ C.T; P[b] = end[p]; end[b] = P[b] + (G[b] @ (q['dir']*q['len']))*m
    for b in B: go(b)
    turn = {}
    for b, c in CMU.items(): # their arms and legs are not quite straight at nought: make them so first
        s = -1 if b.endswith('_r') else 1; A = np.eye(3)
        if re.match('upperarm|lowerarm|hand', b): A = swing([s, 0, 0], B[c]['dir'])
        elif re.match('thigh|calf', b): A = swing([0, -1, 0], B[c]['dir'])
        turn[b] = TO @ (G[c] @ A) @ TO.T
    leg = (B['lfemur']['len']+B['ltibia']['len'])*m; joints = {b: P[c] @ TO.T for b, c in CMU.items()}; step = fps/HZ; k = np.arange(int((n-1)/step)+1)*step
    def res(x): lo = np.floor(k).astype(int); f = (k-lo)[(...,)+(None,)*(x.ndim-1)]; return x[lo]*(1-f)+x[np.minimum(lo+1, n-1)]*f
    out = {}
    for b in BONES: q = res(steady(quat(turn[b]))); out[b] = mat(q/np.linalg.norm(q, axis=-1, keepdims=True))
    p = res(P['root']) @ TO.T; stand = np.linalg.norm(B['lhipjoint']['dir']*B['lhipjoint']['len']*[0, 1, 0])*m; return out, (p-np.array([p[0, 0], p[0, 1], leg+stand]))/leg, leg, {b: res(v) for b, v in joints.items()}

# ---- .bvh (the public copy of Carnegie Mellon's library: y up, facing +z, its first frame a made-up T-pose) ----
BVH = {'pelvis': 'Hips', 'spine_01': 'LowerBack', 'spine_02': 'Spine', 'spine_03': 'Spine1', 'neck_01': 'Neck', 'head': 'Head', 'clavicle_l': 'LeftShoulder', 'upperarm_l': 'LeftArm', 'lowerarm_l': 'LeftForeArm', 'hand_l': 'LeftHand', 'thigh_l': 'LeftUpLeg', 'calf_l': 'LeftLeg', 'foot_l': 'LeftFoot', 'ball_l': 'LeftToeBase'}
BVH.update({k[:-1]+'r': 'Right'+v[4:] for k, v in list(BVH.items()) if k.endswith('_l')})
INCH = 0.0254/0.45  # their unit, in metres
def bvh(path):
    """every joint's turn and place at every frame, in their axes, metres; frame 0 is the T-pose"""
    head, body = open(path, encoding='latin1').read().split('MOTION'); par, off, ch, stack, cur = {}, {}, {}, [], None; order = []
    for line in head.splitlines():
        w = line.split()
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): cur = w[1]; par[cur] = stack[-1] if stack else None; order.append(cur)
        elif w[0] == 'End': cur = None
        elif w[0] == '{': stack.append(cur)
        elif w[0] == '}': stack.pop()
        elif w[0] == 'OFFSET' and stack[-1]: off[stack[-1]] = np.array(w[1:4], float)*INCH
        elif w[0] == 'CHANNELS': ch[stack[-1]] = w[2:]
    rows = body.split('\n', 3); fps = round(1/float(rows[2].split()[-1])); D = np.array([l.split() for l in rows[3].splitlines() if l.strip()], float); assert len(D) == int(rows[1].split()[-1]) and D.shape[1] == sum(map(len, ch.values())); at = 0; G, P = {}, {}
    for b in order:
        M = np.tile(np.eye(3), (len(D), 1, 1)); t = np.tile(off[b], (len(D), 1))
        for i, c in enumerate(ch[b]):
            v = D[:, at+i]
            if c.endswith('position'): t[:, 'XYZ'.index(c[0])] += v*INCH
            else: M = M @ rot(c[0].lower(), v)
        at += len(ch[b]); p = par[b]; G[b] = M if p is None else G[p] @ M; P[b] = t if p is None else P[p]+(G[p] @ t[..., None])[..., 0]
    return G, P, fps
def from_bvh(path, t0=0.0, t1=None):
    G, P, fps = bvh(path); first = 1+int(round(t0*fps)); last = len(P['Hips']) if t1 is None else min(len(P['Hips']), 2+int(round(t1*fps))); n = last-first; step = fps/HZ; k = np.arange(int((n-1)/step)+1)*step; Tp = lambda a, b: P[b][0]-P[a][0]; turn = {}
    def res(x): lo = np.floor(k).astype(int); f = (k-lo)[(...,)+(None,)*(x.ndim-1)]; return x[lo]*(1-f)+x[np.minimum(lo+1, n-1)]*f
    for b, c in BVH.items():
        A = np.eye(3)
        if b[:-2] in NEXT: A = swing([-1 if b[-1] == 'r' else 1, 0, 0] if 'arm' in b else [0, -1, 0], Tp(c, BVH[NEXT[b[:-2]]+b[-2:]]))
        elif b[:-2] == 'hand': A = swing([-1 if b[-1] == 'r' else 1, 0, 0], Tp(BVH['lowerarm'+b[-2:]], c))
        q = res(steady(quat((TO @ (G[c][first:last] @ G[c][0].T @ A) @ TO.T)))); turn[b] = mat(q/np.linalg.norm(q, axis=-1, keepdims=True))
    leg = float(np.linalg.norm(Tp('LeftUpLeg', 'LeftLeg'))+np.linalg.norm(Tp('LeftLeg', 'LeftFoot'))); p = res(P['Hips'][first:last]) @ TO.T; up = float((P['Hips'][0]-(P['LeftUpLeg'][0]+P['RightUpLeg'][0])/2)[1])
    floor = min(P[x][first:last, 1].min() for x in ('LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'))
    return turn, (p-np.array([p[0, 0], p[0, 1], leg+up]))/leg, leg, {b: res(P[c][first:last]) @ TO.T for b, c in BVH.items()}

# ---- keys: only as many as it takes ----
def between(k, v, f):
    """a smooth line through the keys, the same sums as in takes.ts"""
    k = np.asarray(k, float); f = np.asarray(f, float)
    if len(k) == 1: return np.repeat(v[:1], len(f), 0)
    d = np.diff(v, axis=0)/np.diff(k)[:, None]; s = np.zeros_like(v); s[0], s[-1] = d[0], d[-1]
    if len(k) > 2: h = np.diff(k)[:, None]; s[1:-1] = (d[:-1]*h[1:]+d[1:]*h[:-1])/(h[:-1]+h[1:])
    i = np.clip(np.searchsorted(k, f, 'right')-1, 0, len(k)-2); h = (k[i+1]-k[i])[:, None]; u = ((f-k[i])/(k[i+1]-k[i]))[:, None]; u2, u3 = u*u, u*u*u
    return v[i]*(2*u3-3*u2+1)+s[i]*h*(u3-2*u2+u)+v[i+1]*(3*u2-2*u3)+s[i+1]*h*(u3-u2)
def reduce(v, most, off):
    n = len(v); keys = [0, n-1] if n > 1 else [0]; f = np.arange(n)
    if off(v, np.repeat(v[:1], n, 0)).max() <= most: return [0]
    while len(keys) < n:
        e = off(v, between(keys, v[keys], f)); e[keys] = 0
        if e.max() <= most: break
        for a, b in list(zip(keys[:-1], keys[1:])): # the worst place of every stretch that is still off
            w = e[a:b+1]
            if w.max() > most: keys.append(a+int(w.argmax()))
        keys = sorted(set(keys))
    return keys
angle = lambda a, b: np.degrees(2*np.arccos(np.clip(np.abs((a*b/np.linalg.norm(b, axis=-1, keepdims=True)).sum(-1)), 0, 1)))
def close(q, p, over=8):
    """make a loop meet itself in place and in speed: what is left over at the seam is given back over the last stretch, never cut"""
    n = len(p); k = min(over, n-1); u = np.arange(1, k+1)/k; w = np.zeros((n, 1)); w[-k:, 0] = u*u*u*(u*(u*6-15)+10); out = {}
    for b, v in q.items(): y = v+((v[0] if v[0] @ v[-1] >= 0 else -v[0])-v[-1])*w; out[b] = y/np.linalg.norm(y, axis=-1, keepdims=True)
    return out, p+(p[0]-p[-1])*w
def write(name, turn, travel, leg, loop, out=OUT, near=0.12):
    q = {b: steady(quat(turn[b])) for b in BONES}; seam = max(angle(q[b][:1], q[b][-1:]).max() for b in BONES)
    if loop: q, travel = close(q, travel, 8 if seam < 2 else 24)
    o = bytearray(b'PTK1')+struct.pack('<HBBf', len(travel), int(loop), len(BONES), leg); worst = 0; keys = 0
    for b in BONES:
        v = q[b]; k = reduce(v, near, angle); k = sorted({*k, 1, 2, len(v)-3, len(v)-2}) if loop and len(k) > 1 else k; keys += len(k); o += struct.pack('<H', len(k))+np.array(k, '<u2').tobytes()
        for x in v[k]:
            i = int(np.abs(x).argmax()); y = np.delete(x*np.sign(x[i]), i)*32767*0.999*2**0.5; y = np.round(y).astype(int); y[0] = (y[0] & ~1) | (i & 1); y[1] = (y[1] & ~1) | (i >> 1); o += y.astype('<i2').tobytes()
        worst = max(worst, angle(v, between(k, v[k], np.arange(len(v)))).max())
    k = reduce(travel, 0.0008*near/0.12, lambda a, b: np.linalg.norm(a-b, axis=-1)); o += struct.pack('<H', len(k))+np.array(k, '<u2').tobytes()+np.clip(np.round(travel[k]*8000), -32767, 32767).astype('<i2').tobytes()
    os.makedirs(out, exist_ok=True); open(os.path.join(out, name+'.bin'), 'wb').write(o); s = len(travel)/HZ; print(f'{name}: {s:.2f} s, {len(o)/1024:.1f} KB ({len(o)/1024/s*10:.0f} KB for 10 s), {keys} keys of {len(BONES)*len(travel)}, off by {worst:.2f} deg at most, seam was {seam:.2f} deg'); return q
def check(name, joints):
    """what the file is held against: the joints of the source at eight moments, in our axes"""
    n = len(joints['pelvis']); pick = [round(i*(n-1)/8) for i in range(8)]; return {'name': name, 'frames': pick, 'joints': {b: [[round(float(x), 5) for x in joints[b][i]] for i in pick] for b in BONES}}
# ---- the recordings the game uses ----
FLIP = np.diag([-1.0, 1, 1])
def other(b): return b[:-1]+{'l': 'r', 'r': 'l'}[b[-1]] if b[-2:] in ('_l', '_r') else b
def mirrored(turn, p, joints): return {b: FLIP @ turn[other(b)] @ FLIP for b in turn}, p @ FLIP, {b: joints[other(b)] @ FLIP for b in joints}
def faced(turn, p, joints):
    """turned so that, over the clip, the hips face straight ahead"""
    x = turn['pelvis'][:, :, 0].mean(0); a = -np.arctan2(x[1], x[0]); c, s = np.cos(a), np.sin(a); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); return {b: R @ v for b, v in turn.items()}, p @ R.T, {b: v @ R.T for b, v in joints.items()}
FADE = 18
def joined(v, i, j, n=FADE):
    """frames i .. j as a loop: over the last of them it goes over into what led up to frame i, so it comes round in place and in speed"""
    o = v[i:j+1].copy(); u = np.arange(n+1)/n; w = (u*u*u*(u*(u*6-15)+10))[:, None]; a, b = o[-n-1:], v[i-n:i+1]; b = b*np.where((a*b).sum(-1, keepdims=True) < 0, -1, 1) if v.shape[1] == 4 else b; x = a*(1-w)+b*w; o[-n-1:] = x/np.linalg.norm(x, axis=-1, keepdims=True) if v.shape[1] == 4 else x; return o
def round_(turn, bones, least=8.0):
    """the longest stretch, of at least so many seconds, whose ends are most alike in place and speed"""
    Q = [steady(quat(turn[b])) for b in bones]; n = len(Q[0]); best = (1e9, 0, n-1)
    for i in range(FADE, n-int(least*HZ)-1, 2):
        for j in range(i+int(least*HZ), n-1, 2):
            e = sum(angle(q[i:i+1], q[j:j+1])[0]+4*angle(q[i+1:i+2], q[j+1:j+2])[0]*0.5 for q in Q)-1.2*(j-i)/HZ
            if e < best[0]: best = (e, i, j)
    return best[1], best[2]
#        recording, from, to, mirrored, loop
CUTS = {'sip_m': ('13_07', 3.0, 7.2, False, False), 'sip_f': ('14_37', 0.0, 3.8, True, False), 'laugh_m': ('13_14', 8.8, 12.5, False, False), 'laugh_f': ('14_18', 13.9, 16.8, False, False), 'tell': ('18_08', 0.0, None, False, True), 'hear': ('19_08', 0.0, None, False, True)}
#        recording, hand, look for its quickest moment between, and which end of it is at the lips
MOVES = {'lift_m': ('13_07', 'r', 3.2, 3.9, 'to'), 'lift_f': ('14_37', 'l', 0.4, 1.1, 'to'), 'down_m': ('13_07', 'r', 6.1, 6.8, 'from'), 'down_f': ('14_37', 'l', 2.6, 3.3, 'from'), 'out_m': ('22_13', 'l', 0.0, 0.8, ''), 'out_f': ('23_13', 'r', 1.7, 2.3, '')}
WALKS = {'walk_a': '07_01', 'walk_b': '08_01', 'walk_c': '12_01', 'walk_d': '16_15', 'walk_e': '02_01', 'turn_left': '16_17'}
def soft(q, loop, sec=None):
    q = np.concatenate([q[-7:-1]*np.sign(q[-1] @ q[0]), q, q[1:7]*np.sign(q[-1] @ q[0])]) if loop else q; x = fair(q, HZ, sec or (0.25 if loop else 0.10)); x = x[6:-6] if loop else x; return x/np.linalg.norm(x, axis=-1, keepdims=True)  # the tremble of the markers
def stride(name, near):
    """one whole stride, from the left heel landing to its next landing, `near` seconds into the recording: a loop to be read by how far somebody has walked. The way forward is taken out"""
    path = os.path.join(WORK, 'cmu-bvh', name+'.bvh'); t, p, leg, J = from_bvh(path); go = J['pelvis'][-1]-J['pelvis'][0]; a = -np.pi/2-np.arctan2(go[1], go[0]); c, s = np.cos(a), np.sin(a); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); t = {b: R @ v for b, v in t.items()}; J = {b: v @ R.T for b, v in J.items()}; p = p @ R.T
    G, P, fps = bvh(path); P = {k: fair(v[1:], fps, .05) for k, v in P.items()}; v = np.linalg.norm(np.gradient(P['LeftToeBase'], axis=0), axis=1)*fps; up = P['LeftToeBase'][:, 1]-P['LeftFoot'][:, 1]; land = []
    for i in range(1, len(v)):
        if v[i] < 0.25 <= v[i-1] and i > 0.25*fps: k = i-int(0.25*fps); land.append((k+int(up[k:i].argmax()))/fps)
    a0 = min(land, key=lambda x: abs(x-near)); a1 = min(x for x in land if x > a0+0.6); i, j = round(a0*HZ), round(a1*HZ); e = min(10, i); way = np.linalg.norm((J['pelvis'][j]-J['pelvis'][i])[:2]); held = {s: float((np.linalg.norm(np.gradient(P[s+'ToeBase'], axis=0), axis=1)*fps < 0.25)[int(a0*fps):int(a1*fps)].mean()) for s in ('Left', 'Right')}
    t = {b: mat(soft(joined(steady(quat(x)), i, j, e), True, 0.10)) for b, x in t.items()}; n = j-i; q = p[i-e:j+1]-(np.arange(-e, n+1)/n)[:, None]*(p[j]-p[i]); q = joined(q, e, e+n, e); q = q-q.mean(0)*[1, 1, 0]
    flat = v[int(a0*fps):int(a1*fps)] < 0.25; T0 = bvh(path)[1]
    here = J['pelvis'][i:j+1, 2].mean()-P['LeftFoot'][int(a0*fps):int(a1*fps), 1][flat].mean(); stands = float((T0['Hips'][0]-T0['LeftFoot'][0])[1]); q[:, 2] += (here-stands)/leg-q[:, 2].mean()  # against standing straight
    return t, q, leg, {'secs': a1-a0, 'way': way, 'speed': way/(a1-a0), 'stride/leg': way/leg, 'hips up and down': float(np.ptp(q[:, 2])*leg), 'lower than standing': float((stands-here)), 'flat': held}
STRIDES = {'stroll_a': ('16_15', 1.2), 'stroll_b': ('12_01', 0.95), 'stroll_c': ('07_01', 0.6)}
def fair(x, fps, sec=0.10): w = np.hanning((int(sec*fps) | 1)+2)[1:-1]; w /= w.sum(); k = len(w)//2; return np.stack([np.convolve(np.pad(x[:, i], (k, k), 'edge'), w, 'valid') for i in range(x.shape[1])], 1)
def hand_move(name, side, a, b, lips):
    """one move of one hand: when it sets off and is there (8% of its top speed), its length, and how far along it is after each 32nd of its time. At the lips the hand goes on moving as the drink is tipped, so a lift ends as the head begins to go back (5 degrees), a return starts as the hand leaves the head, and the speed there is let out over a sixth"""
    G, P, fps = bvh(os.path.join(WORK, 'cmu-bvh', name+'.bvh')); h = {'l': 'Left', 'r': 'Right'}[side]; W = fair(P[h+'Hand'][1:], fps, 0.2); near = np.linalg.norm(W-fair(P['Head'][1:], fps), axis=1); back = np.degrees(np.arcsin(np.clip(-(G['Head'][1:]@G['Head'][0].T)[:, 1, 2], -1, 1))); v = np.linalg.norm(np.gradient(W, axis=0), axis=1)*fps; i, j = int(a*fps), min(int(b*fps), len(v)-1); q = i+int(v[i:j].argmax()); s = e = q
    goes = lambda i, d: v[i] > 0.08*v[q] and not (v[i] < 0.2*v[q] and v[i+d] > v[i])  # it has stopped, or it is off somewhere else
    while s > 0 and goes(s, -1): s -= 1
    while e < len(v)-1 and goes(e, 1): e += 1
    m = near[max(0, q-fps):q+fps].min()+0.012
    if lips == 'to': e = q+int(np.argmax(back[q:] < -5))
    if v[s] > 0.1*v[q] or s == 0: s = max(0, q-int(0.9*fps)); s += int(v[s:q].argmin())
    top = float(v[q])
    if lips == 'from': s = q-int(np.argmax(near[q::-1] < m))
    v = v.copy(); k = (e-s)//6; u = np.arange(k+1)/k; w = u*u*(3-2*u)
    v[e-k:e+1] *= np.maximum(w[::-1], 0 if v[e] > 0.1*top else 1); v[s:s+k+1] *= np.maximum(w, 0 if v[s] > 0.1*top else 1)
    d = np.concatenate([[0], np.cumsum((v[s+1:e+1]+v[s:e])/2)]); d /= d[-1]; at = np.interp(np.linspace(0, len(d)-1, 33), np.arange(len(d)), d); return {'from': s/fps, 'T': (e-s)/fps, 'far': float(np.linalg.norm(W[e]-W[s])), 'top': top, 'peak': (q-s)/(e-s), 'along': [int(round(x*10000)) for x in at]}
UAL = os.path.join(WORK, 'quaternius', 'UAL1_Standard.glb')
CLIPS = {'sit': ('Sitting_Idle_Loop', True), 'chat': ('Sitting_Talking_Loop', True), 'stand': ('Idle_Loop', True), 'stand_chat': ('Idle_Talking_Loop', True), 'walk': ('Walk_Loop', True)}
SHIPS = ('sit',)  # the ones the game asks for; the rest stay in pipeline/work until somebody uses them
if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['list']: j, acc = glb(a[1]); [print(x['name'], round(max(acc(s['input'])[-1, 0] for s in x['samplers']), 2), 's') for x in j['animations']]
    elif a[:1] == ['all']:
        proof = []
        for name, (clip, loop) in CLIPS.items(): t, p, l, J = from_glb(UAL, clip); write(name, t, p, l, loop, OUT if name in SHIPS else os.path.join(WORK, 'takes')); proof.append(check(name, J))
        json.dump(proof, open(os.path.join(WORK, 'quaternius', 'proof.json'), 'w'))
    elif a[:1] == ['make']: # make drink 13_09.asf 13_09.amc --from 1 --to 6
        opt = lambda k, d: float(a[a.index(k)+1]) if k in a else d; t, p, l, J = from_asf(a[2], a[3], 120, opt('--from', 0.0), opt('--to', None)) if a[2].endswith('.asf') else from_glb(a[2], a[3]); write(a[1], t, p, l, '--loop' in a); json.dump([check(a[1], J)], open(os.path.join(WORK, a[1]+'.proof.json'), 'w'))
    elif a[:1] == ['cmu']:
        proof = []; src = lambda n: os.path.join(WORK, 'cmu-bvh', n+'.bvh')
        for name, (n, t0, t1, flip, loop) in CUTS.items():
            t, p, l, J = from_bvh(src(n), t0, t1)
            if loop: i, j = round_(t, ('spine_03', 'head', 'clavicle_l', 'clavicle_r')+(('upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r') if name == 'tell' else ())); print(f'  {name}: {i/HZ:.1f} .. {j/HZ:.1f} s of it'); t, p, J = {b: mat(joined(steady(quat(v)), i, j)) for b, v in t.items()}, joined(p, i, j), {b: v[i:j+1] for b, v in J.items()}
            t, p, J = faced(t, p, J); t = {b: mat(soft(steady(quat(v)), loop)) for b, v in t.items()}
            if flip: t, p, J = mirrored(t, p, J)
            write(name, t, p-[p[0, 0], p[0, 1], 0], l, loop, OUT, 0.4); proof.append(check(name, J))
        for name, n in WALKS.items(): t, p, l, J = from_bvh(src(n)); write(name, t, p, l, False, os.path.join(WORK, 'takes')); proof.append(check(name, J))
        for name, (n, near) in STRIDES.items(): t, p, l, of = stride(n, near); write(name, t, p, l, True, OUT, 0.25); print('  ', name, of)
        json.dump(proof, open(os.path.join(WORK, 'cmu-bvh', 'proof.json'), 'w'))
        for name, m in MOVES.items(): g = hand_move(*m); print(f"  {name}: {{ T: {g['T']:.2f}, far: {g['far']:.3f}, top: {g['top']:.2f}, peak: {g['peak']:.2f}, from: '{m[0]}', at: {g['from']:.2f}, along: {g['along']} }},")
    else: print(__doc__)
