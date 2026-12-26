"""Where every fold of the head gets its own room. A ball cannot see behind a nostril, under a lid or between the lips, so those places are
opened out: the skin round each fold is laid flat like a net pulled tight by its edge, which can never lie over itself. opened() proves it:
it only accepts a layout in which every single triangle keeps its right side up."""
import json, os
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve
import skin


def area(u, T):
    a, b, c = u[T[:,0]],u[T[:,1]],u[T[:,2]]; return ((b-a)[:,0]*(c-a)[:,1]-(b-a)[:,1]*(c-a)[:,0])*.5*1536**2

def opened(co, T, good, want, u, say=print):
    """co points, T all triangles of the head, good the ones the ball map serves well, want the ones that must have room. Returns uv and which triangles now have it"""
    u=u.astype('f8'); n=len(co); sign=np.sign(np.median(area(u,T[good]))); done=good.copy()
    bad=np.flatnonzero(want&~good); vt=[[] for _ in range(n)]
    for i in np.flatnonzero(want|good):
        for v in T[i]: vt[v].append(i)
    A=coo_matrix((np.ones(len(bad)*3),(np.repeat(bad,3),T[bad].ravel())),shape=(len(T),n)).tocsr(); k,lab=connected_components(A@A.T,directed=False); groups={}
    for i in bad: groups.setdefault(lab[i],set()).add(int(i))
    todo=sorted(groups.values(),key=len)
    while todo:
        g=todo.pop(0); s=set(g)
        for ring in range(1,16):
            vs={int(v) for i in s for v in T[i]}; s=s|{i for v in vs for i in vt[v]}; hit=[q for q in todo if q&s]
            if hit: todo=[q for q in todo if not q&s]; [s.update(q) for q in hit]; g=set(s); continue
            t=T[sorted(s)]; e={}
            for a in t:
                for x,y in ((a[0],a[1]),(a[1],a[2]),(a[2],a[0])): q=(min(x,y),max(x,y)); e[q]=e.get(q,0)+1
            edge={int(v) for q,c in e.items() if c==1 for v in q}; edge|={int(v) for v in np.unique(t) if any(i not in s for i in vt[v])}; free=[int(v) for v in np.unique(t) if int(v) not in edge]
            if not free: continue
            at={v:i for i,v in enumerate(free)}; R,C,W=[],[],[]; B=np.zeros((len(free),2)); D=np.zeros(len(free))
            for (x,y) in e:
                w=1/max(np.linalg.norm(co[x]-co[y]),4e-4)
                for a,b in ((x,y),(y,x)):
                    if a in at:
                        D[at[a]]+=w
                        if b in at: R.append(at[a]);C.append(at[b]);W.append(-w)
                        else: B[at[a]]+=w*u[b]
            M=coo_matrix((W+D.tolist(),(R+list(range(len(free))),C+list(range(len(free))))),shape=(len(free),)*2).tocsc(); v=u.copy(); v[free]=np.stack([spsolve(M,B[:,k]) for k in (0,1)],1); ar=area(v,t)*sign
            if (ar>0).all(): u=v; done[sorted(s)]=True; say('opened',len(g),'folded, grown to',len(s),'rings',ring,'smallest',f'{ar.min():.1e}','middle',co[np.unique(t)].mean(0).round(3)); break
        else: say('NOT OPENED',len(g),'flipped',int((ar<=0).sum()),co[T[sorted(g)]].mean((0,1)).round(3))
    return u,done


def lips(co, T, head):
    """the triangles behind the line where the lips meet, and a lid over that opening so the skin round it is one closed sheet"""
    R = json.load(open(os.path.join(skin.HERE, "lips.json"))); rim = {int(v) for v in R[-1]}; nb = {}
    for t in T[head]:
        for a in t: nb.setdefault(int(a), set()).update(int(b) for b in t)
    q = [v for v in nb if v not in rim and abs(co[v, 0]) < .01 and -.115 < co[v, 1] < -.05 and 1.30 < co[v, 2] < 1.36]; got = set()
    while q:
        v = q.pop()
        if v not in got: got.add(v); q += [k for k in nb[v] if k not in rim and k not in got]
    assert 100 < len(got) < 1500, "the mouth leaks"; i, r = np.zeros(len(co), bool), np.zeros(len(co), bool); i[list(got)] = True; r[list(rim)] = True; back = i[T].any(1) & (i | r)[T].all(1); e = {}
    for t in T[head & ~back]:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if r[a] and r[b]: e[int(a), int(b)] = 1
    return back, np.array([(b, a, len(co)) for a, b in e if (b, a) not in e]), co[list(rim)].mean(0)
