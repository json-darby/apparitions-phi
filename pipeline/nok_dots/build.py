"""Nok for the dot clips: the street model's body and bones, dressed as in her portrait (apron, straps, ties), with the head from head.py.

Everything, in order, from the phi-project folder with pipeline/.venv/Scripts/python (work files land in pipeline/work/nok-dots, which git ignores):
  front.py  lm.py  ba.py  side.py  ba3.py  mat.py (a few minutes)  head.py  build.py  morph.py <check.jpg>  flow.py
then, with the dev server on 5175 and a test browser open for remote debugging, PORT=<file whose first line is its port>:
  node pipeline/nok_dots/film.mjs turnsRound dots <out.mp4>      (or walksAway; grey instead of dots shows her without dots)"""
import sys,os; sys.path.insert(0,os.path.dirname(__file__))
import numpy as np,json,cv2; from scipy.spatial.transform import Rotation as R; from scipy.spatial import cKDTree; from scipy.ndimage import gaussian_filter,gaussian_filter1d
from a import load
W='pipeline/work/nok-dots/'; h,p,ao,n,k,uv,col,B,w,I=load(); names=[b['name'] for b in h['bones']]; bi={a:i for i,a in enumerate(names)}
B=B.astype(int); w=w/w.sum(1,keepdims=True); smooth=lambda x:(lambda t:t*t*(3-2*t))(np.clip(x,0,1))
# ---- her build: a woman of 58 who stands at a stall, not a mannequin's waist
trunk=[i for i,a in enumerate(names) if a in('pelvis','spine_01','spine_02','spine_03')]; thigh=[bi['thigh_l'],bi['thigh_r']]
tw=(w*np.isin(B,trunk)).sum(1)+(w*np.isin(B,thigh)).sum(1)*smooth((p[:,2]-.72)/.14)
z=p[:,2]; bell=lambda c,s:np.exp(-((z-c)/s)**2); fx=1+tw*(.17*bell(1.075,.085)+.05*bell(.95,.10)); 
fy=1+tw*.12*bell(1.05,.10); y0=-.035; body=np.isin(k,(0,2,3,8)); q=p.copy(); q[:,0]=np.where(body,p[:,0]*fx,p[:,0]); q[:,1]=np.where(body,y0+(p[:,1]-y0)*fy-tw*.012*bell(1.02,.09)*(p[:,1]<y0),p[:,1]); p=q
_n=(k==0)&(p[:,2]>1.335)&(np.abs(p[:,0])<.09); p[_n,1]=np.maximum(p[_n,1],-.072+.35*np.maximum(p[_n,2]-1.35,0))   # the street model's own chin goes, only its neck stays
keep=np.isin(k,(0,2,3,8)); T=I[keep[I].all(1)]; T=T[~((k[T]==0).all(1)&(p[T][:,:,2].min(1)>1.415))]   # the head is her own
# directions again, from the shape as it now is, one for points that share a place
def normals(P,T,like=None):
    f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); key=np.round(P*2e4).astype(np.int64); _,j=np.unique(key,axis=0,return_inverse=True); j=j.ravel(); N=np.zeros((j.max()+1,3)); [np.add.at(N,j[T[:,i]],f) for i in range(3)]; N=N[j]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    if like is not None: N*=np.where((N*like).sum(1,keepdims=True)<0,-1,1)
    return N
nb=n.copy(); ch=np.abs(p-load()[1]).max(1)>1e-4; nn=normals(p,T,n); nb[ch]=nn[ch]
V=[dict(p=p,n=nb,uv=np.zeros((len(p),2)),k=k.astype(float),ao=ao,b=B,w=w)]; TT=[T]; count=len(p)
def add(P,N,UV,K,AO,BB,WW,tri):
    global count; V.append(dict(p=P,n=N,uv=UV,k=np.full(len(P),float(K)),ao=AO,b=BB,w=WW)); TT.append(tri+count); count+=len(P)
def quads(a,b,wrap=False):
    i=np.arange(a*b).reshape(a,b); r=np.roll(i,-1,1) if wrap else None; A=i[:-1] if wrap else i[:-1,:-1]; C=i[1:] if wrap else i[1:,:-1]; D=(r[1:] if wrap else i[1:,1:]); E=(r[:-1] if wrap else i[:-1,1:]); return np.r_[np.c_[A.ravel(),C.ravel(),D.ravel()],np.c_[A.ravel(),D.ravel(),E.ravel()]]
# ---- the head
H=np.load(W+'head.npz'); P=H['P']; sc,Rm,t=H['sc'],H['Rm'],H['t']; NT,NP=P.shape[:2]; Xh=P.reshape(-1,3); Ph=(Xh@Rm.T)*sc+t; BIG,PIV=1.09,np.array([0,-.035,1.372]); Ph=PIV+(Ph-PIV)*BIG; Th=quads(NT,NP,True)
def relax(P,T,wt,n,l=.5):   # hair lies smooth over the crown: each point drawn towards its neighbours, by wt
    from scipy.sparse import coo_matrix
    e=np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]; e=np.r_[e,e[:,::-1]]; A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(P),)*2).tocsr(); d=np.asarray(A.sum(1)).ravel(); P=P.copy(); c0=P.mean(0)
    for _ in range(n): P+=wt[:,None]*l*(A@P/d[:,None]-P)
    return P
hair=(1-H['wf']).ravel()*smooth((1.35-H['TH'].ravel())/.5)*smooth((Ph[:,1]+.075)/.07); Ph=relax(Ph,Th,hair,60); Nh=normals(Ph,Th); cen=PIV+(H['c']@Rm.T*sc+t-PIV)*BIG; Nh*=np.sign((Nh*(Ph-cen)).sum())
hb=np.zeros((len(Ph),4),int); hw=np.zeros((len(Ph),4)); hb[:,0]=bi['head']; hb[:,1]=bi['neck_01']; low=smooth((1.352-Ph[:,2])/.05)*0; hw[:,0]=1-low; hw[:,1]=low
add(Ph,Nh,np.c_[H['TH'].ravel(),H['PH'].ravel()],1,np.ones(len(Ph)),hb,hw,Th)
print('head z',Ph[:,2].min(),Ph[:,2].max(),'was top',1.584,'chin',(H['P'][:,0]@Rm.T*sc+t)[:,2].min())
# ---- the dressed trunk as a table: how far out it is, by angle and height
AX=np.array([0,-.03]); A0=np.linspace(-np.pi,np.pi,181)[:-1]; Zs=np.linspace(.40,1.40,201)
use=np.isin(k,(0,2,8))&~np.isin(B[np.arange(len(B)),w.argmax(1)],[i for i,a in enumerate(names) if any(s in a for s in('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb'))])
def table(sel):
    tab=np.zeros((len(Zs),180)); pts=p[sel]; tri=p[T[sel[T].all(1)]]; m=tri.reshape(-1,3,3); s=np.concatenate([m.mean(1),*(m[:,a]*(1-f)+m[:,b]*f for a,b in((0,1),(1,2),(2,0)) for f in(0,.25,.5,.75))]); a=np.arctan2(s[:,0],-(s[:,1]-AX[1])); r=np.hypot(s[:,0],s[:,1]-AX[1]); i=((s[:,2]-.40)/.005).round().astype(int); j=((a+np.pi)/(2*np.pi)*180).round().astype(int)%180; ok=(i>=0)&(i<201); np.maximum.at(tab,(i[ok],j[ok]),r[ok]); return tab
tab=table(use)
for i in range(201):   # cloth goes straight across a hollow: the outline of each slice without its dents
    r=tab[i]; g=r>0
    if g.sum()<8: continue
    r=np.interp(np.arange(180),np.arange(540)[np.tile(g,3)]-180,np.tile(r,3)[np.tile(g,3)]) if not g.all() else r; x,y=r*np.sin(A0),-r*np.cos(A0); hull=cv2.convexHull(np.c_[x,y].astype('f4'))[:,0]; m=np.arange(len(hull)); a=np.arctan2(hull[:,0],-hull[:,1]); e=np.roll(hull,-1,0)-hull; best=np.full(180,1e9)
    for s,d in zip(hull,e): # ray from the middle to each edge
        nx,ny=d[1],-d[0]; c=s[0]*nx+s[1]*ny; dn=np.sin(A0)*nx-np.cos(A0)*ny; tt=np.where(np.abs(dn)>1e-9,c/np.where(dn==0,1,dn),1e9); best=np.where((tt>0)&(tt<best),tt,best)
    tab[i]=best*.85+r*.15 if i<100 else best*.6+r*.4; tab[i]=np.maximum(tab[i],r)
full=gaussian_filter(tab,(2.2,1.6),mode=('nearest','wrap')); soft=gaussian_filter(tab,(9,4),mode=('nearest','wrap')); mixz=smooth((1.00-Zs)/.06)[:,None]; full=full*(1-mixz)+soft*mixz
# her own clothes hang straight: a shirt and trousers do not follow every hollow of a body
from scipy.ndimage import map_coordinates
a=np.arctan2(p[:,0],-(p[:,1]-AX[1])); r=np.hypot(p[:,0],p[:,1]-AX[1]); lie=np.minimum(gaussian_filter(tab,(7,5),mode=('nearest','wrap')),1.); front=smooth((np.cos(a)+.1)/.5); back=smooth((-np.cos(a)+.1)/.5)
flatb=np.array([np.interp(zz,[.40,.80,.92,1.05,1.12,1.18,1.25,1.40],[9,9,.170,.160,.150,.142,.128,9]) for zz in p[:,2]])   # how far the front stands out from the middle, at most
want=map_coordinates(lie,[np.clip((p[:,2]-.40)/.005,0,200),(a+np.pi)/(2*np.pi)*180],order=1,mode='grid-wrap'); arm=np.isin(B,[i for i,q_ in enumerate(names) if any(s_ in q_ for s_ in('upperarm','lowerarm','hand','clavicle','index','middle','ring','pinky','thumb'))]); aw=(w*arm).sum(1)
g2=(k==2)*smooth((1.24-p[:,2])/.08)*(1-smooth(aw/.35)); g8=(k==8)*smooth((p[:,2]-.70)/.12)*back; g=np.maximum(g2,g8)*.92; r2=r+(want-r)*g; fr_=np.abs(r2*np.cos(a)); lim=np.where((k==2)&(front>0),np.minimum(1,flatb/np.maximum(fr_,1e-6)),1); lim=1-(1-lim)*front*(1-smooth(aw/.35)); 
p0=p.copy(); moved=np.isin(k,(0,2,8))&(aw<.6); under=(k==0)&(p[:,2]>.5)&(p[:,2]<1.27)&(aw<.5); r3=np.where(under,r*.90,r2*lim); r3=np.where(moved,r3,r); r3=np.where(k==8,r3-.012*smooth((p[:,2]-.785)/.03),r3); p=p.copy(); p[:,0]=r3*np.sin(a); p[:,1]=AX[1]-r3*np.cos(a); nn=normals(p,T,n); ch=np.abs(r3-r)>1e-4; nb[ch]=nn[ch]; V[0]['p']=p; V[0]['n']=nb
T=T[~((k[T]==8).all(1)&(p[T][:,:,2].min(1)>.87))]; c_=p0[T].mean(1); rad=np.stack([c_[:,0],c_[:,1]-AX[1]],-1); rad/=np.linalg.norm(rad,axis=1,keepdims=True); fc=np.cross(p0[T[:,1]]-p0[T[:,0]],p0[T[:,2]]-p0[T[:,0]]); fc/=np.linalg.norm(fc,axis=1,keepdims=True)+1e-12; T=T[~((k[T]==2).all(1)&(c_[:,2]<.90)&((fc[:,:2]*rad).sum(1)<.25))]; TT[0]=T   # nor the inside of its hem; nothing of the trousers under the shirt
tab=np.maximum(table(use&(k!=0)),0)
for i in range(201):
    r_=tab[i]; g_=r_>0
    if g_.sum()<8: tab[i]=full[i]; continue
    tab[i]=np.where(g_,r_,full[i])
f2=gaussian_filter(tab,(2.2,1.6),mode=('nearest','wrap')); full=np.where(Zs[:,None]>.93,f2,np.maximum(full,f2)); full=gaussian_filter(full,(1.5,1),mode=('nearest','wrap'))
def surf(a,zz,off):
    from scipy.ndimage import map_coordinates
    r=map_coordinates(full,[np.clip((zz-.40)/.005,0,200),(a+np.pi)/(2*np.pi)*180],order=1,mode='grid-wrap')+off; return np.stack([r*np.sin(a),AX[1]-r*np.cos(a),zz],-1)
tree=cKDTree(p[(k==2)|(k==8)]); tb,tww=B[(k==2)|(k==8)],w[(k==2)|(k==8)]
def skinof(P,m=6):
    d,i=tree.query(P,k=m); f=1/(d+.004)**2; f/=f.sum(1,keepdims=True); full_=np.zeros((len(P),len(names))); [np.add.at(full_,(np.arange(len(P)),tb[i[:,a],b]),f[:,a]*tww[i[:,a],b]) for a in range(m) for b in range(4)]; return full_
def pack(M): i=np.argsort(-M,1)[:,:4]; v=np.take_along_axis(M,i,1); return i,v/v.sum(1,keepdims=True)
def sheet(a,zz,off,K,uvs,weights=None,wrap=False,out=1):
    P=surf(a,zz,off); s=P.shape; tri=quads(*s[:2]); P=P.reshape(-1,3); N=normals(P,tri); c=np.c_[P[:,0]*0,P[:,0]*0+AX[1],P[:,2]]; N*=np.sign((N*(P-c)).sum()); M=skinof(P) if weights is None else weights(P); b,ww=pack(M); add(P,N,uvs.reshape(-1,2),K,np.ones(len(P)),b,ww,tri); return P
# apron: the bib, then the skirt that wraps to the sides
def apron_w(P):
    M=np.zeros((len(P),len(names))); d=smooth((.93-P[:,2])/.20); s=smooth(P[:,0]/.20*.5+.5); f=.46; M[:,bi['pelvis']]=1-d*f; M[:,bi['thigh_l']]=d*f*s; M[:,bi['thigh_r']]=d*f*(1-s); up=smooth((P[:,2]-.93)/.05)[:,None]; return M*(1-up)+skinof(P)*up
WAIST=1.015; ARCA=np.linspace(-2.3,2.3,461); _q=surf(ARCA,np.full(461,WAIST),.010); ARC=np.r_[0,np.cumsum(np.linalg.norm(np.diff(_q,axis=0),axis=1))]; ARC-=ARC[230]; u=np.linspace(-1,1,61); v=np.linspace(0,1,49); VV,UU=np.meshgrid(v,u,indexing='ij'); zz=WAIST-.475*VV; aa=UU*(1.95+.12*VV); P=sheet(aa,zz,.010+.018*VV,5,np.stack([np.interp(aa,ARCA,ARC),zz],-1),apron_w)
v=np.linspace(0,1,24); VV,UU=np.meshgrid(v,np.linspace(-1,1,41),indexing='ij'); zz=WAIST+.225*VV; hx=.150-.035*VV
from scipy.optimize import brentq
rr=surf(UU*.5,zz,0); aa=UU*.7
for _ in range(30): P=surf(aa,zz,.009); aa=aa+(UU*hx-P[...,0])*4
_p=surf(aa,zz,.009); _s=np.c_[np.zeros(len(_p)),np.cumsum(np.linalg.norm(np.diff(_p,axis=1),axis=2),1)]; _s-=_s[:,20:21]; sheet(aa,zz,.009,5,np.stack([_s,zz],-1))
# ribbons that lie on her: neck strap, waist tie
def ribbon(path,width,off,K,nseg=80,surfp=None,flat=None,weights=None):
    pa=np.array(path,float); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pa,axis=0),axis=1))]; g=np.linspace(0,s[-1],nseg); c=np.stack([np.interp(g,s,pa[:,i]) for i in range(3)],-1); c=gaussian_filter1d(c,2.,axis=0,mode='nearest'); return c,g
allp=p[np.isin(k,(0,2))]; alln=nb[np.isin(k,(0,2))]; at=cKDTree(allp)
def lay(c,off,m=12):
    d,i=at.query(c,k=m); f=1/(d+.006)**2; f/=f.sum(1,keepdims=True); N=(alln[i]*f[...,None]).sum(1); N/=np.linalg.norm(N,axis=1,keepdims=True); h_=((allp[i]-c[:,None])*N[:,None]).sum(-1); return c+N*(h_.max(1)*.5+(h_*f).sum(1)*.5+off)[:,None],N
def lace(c,width,off,K,weights=None,thick=3):
    for _ in range(4): c,N=lay(c,off); c=gaussian_filter1d(c,1.2,axis=0,mode='nearest')
    N=gaussian_filter1d(N,3,axis=0,mode='nearest'); N/=np.linalg.norm(N,axis=1,keepdims=True); tg=np.gradient(c,axis=0); tg/=np.linalg.norm(tg,axis=1,keepdims=True); sd=np.cross(tg,N); sd/=np.linalg.norm(sd,axis=1,keepdims=True); e=np.linspace(-1,1,5); P=(c[:,None]+sd[:,None]*(e*width/2)[None,:,None]-N[:,None]*(.0015*(e**2))[None,:,None]); s=P.shape; Pf=P.reshape(-1,3); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))]; uvs=np.stack(np.broadcast_arrays(e[None],L[:,None]),-1).reshape(-1,2); src=allp; d,i=at.query(np.repeat(c,5,0),k=6); f=1/(d+.004)**2; f/=f.sum(1,keepdims=True); bb,wb=B[np.isin(k,(0,2))],w[np.isin(k,(0,2))]; M=np.zeros((len(Pf),len(names))); [np.add.at(M,(np.arange(len(Pf)),bb[i[:,a],b]),f[:,a]*wb[i[:,a],b]) for a in range(6) for b in range(4)]; b4,w4=pack(M); add(Pf,np.repeat(N,5,0),uvs,K,np.ones(len(Pf)),b4,w4,quads(*s[:2])); return c
def dense(pa,n): pa=np.array(pa,float); from scipy.interpolate import CubicSpline; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pa,axis=0),axis=1))]; return CubicSpline(s,pa)(np.linspace(0,s[-1],n))
strap=[(.108,-.17,1.232),(.102,-.155,1.27),(.092,-.115,1.325),(.080,-.06,1.360),(.062,-.012,1.372),(.030,.018,1.372),(0,.026,1.370)]; full_=strap+[(-x,y,z_) for x,y,z_ in strap[-2::-1]]
c=lace(dense(full_,120),.027,.0095,6); print('strap nape',c[60])
ang=np.linspace(1.80,2*np.pi-1.80,90); c0=surf(ang,np.full(90,WAIST-.012),.004); c=lace(c0,.024,.004,6); print('tie back',c[45])
# the bow: two loops and two tails, hung on the back of the waist
o=c[45]+[0,.006,0]; pel=np.zeros((1,len(names))); pel[0,bi['pelvis']]=.6; pel[0,bi['spine_01']]=.4
def free(c,width,K,ref,sway):
    tg=np.gradient(c,axis=0); tg/=np.linalg.norm(tg,axis=1,keepdims=True); sd=np.cross(tg,ref); sd/=np.linalg.norm(sd,axis=1,keepdims=True)+1e-9; N=np.cross(sd,tg); e=np.linspace(-1,1,5); P=c[:,None]+sd[:,None]*(e[None,:]*np.broadcast_to(width,(len(c),))[:,None]/2)[...,None]; Pf=P.reshape(-1,3); L=np.linspace(0,1,len(c)); uvs=np.stack(np.broadcast_arrays(e[None],L[:,None]*(1 if sway else 0)),-1).reshape(-1,2); M=np.repeat(pel,len(Pf),0); b4,w4=pack(M); NN=np.repeat(N,5,0); NN*=np.where(NN[:,1:2]<0,-1,1); add(Pf,NN,uvs,7 if sway else 6,np.ones(len(Pf)),b4,w4,quads(*P.shape[:2]))
for g in(1,-1):
    a=np.linspace(0,1,26); loop=np.stack([o[0]+g*.062*np.sin(np.pi*a)**.8,o[1]+.004+.016*np.sin(np.pi*a)*(1.2-a),o[2]+.030*np.sin(2*np.pi*a)*-.8-.012*np.sin(np.pi*a)],-1); free(loop,.020*(.55+.45*np.sin(np.pi*a)),6,np.array([0,1,.0]),False)
    tz=o[2]-.215*(1 if g>0 else .86)*a; tx=o[0]+g*(.004+.030*a+.012*a*a); tail=np.stack([tx,np.maximum(surf(np.full(26,np.pi)-tx/.16,tz,.012)[:,1],o[1]+.004*a),tz],-1); free(tail,.021*(.7+.3*np.clip(a*5,0,1)),7,np.array([0,1,0]),True)
a=np.linspace(0,1,8); knot=np.stack([np.zeros(8)+o[0],o[1]+.012+.004*np.sin(np.pi*a),o[2]+.013-.026*a],-1); free(knot,.022,6,np.array([0,1,0]),False)
# ---- pack
cat=lambda s:np.concatenate([v[s] for v in V]); P,N,UV,K,AO,BB,WW=(cat(s) for s in('p','n','uv','k','ao','b','w')); T=np.concatenate(TT); used=np.unique(T); re=np.full(len(P),-1); re[used]=np.arange(len(used)); T=re[T]; P,N,UV,K,AO,BB,WW=(x[used] for x in(P,N,UV,K,AO,BB,WW)); Wq=np.round(WW*255); Wq[:,0]+=255-Wq.sum(1)
rec=np.zeros(len(P),dtype=[('p','<f4',3),('n','<f4',3),('uv','<f4',2),('ka','<f4',2),('b','u1',4),('w','u1',4)]); rec['p']=P; rec['n']=N; rec['uv']=UV; rec['ka']=np.c_[K,AO]; rec['b']=BB; rec['w']=np.clip(Wq,0,255)
cams=[]
for i,nm in((0,'neutral'),(2,'turn'),(3,'rthree'),(4,'rside')):
    q=H['Q'][i]; M=R.from_euler('yxz',q[1:4]).as_matrix(); inv=np.linalg.inv(Rm)/sc  # rest place -> portrait units -> picture
    G=M@inv/BIG; t2=PIV+(t-PIV)*BIG; cams.append(dict(name=nm,u=[*(G[0]*q[0]),float(-(G[0]@t2)*q[0]+q[4])],v=[*(G[1]*q[0]),float(-(G[1]@t2)*q[0]+q[5])],d=[*(-(M[2]@Rm.T))],yaw=float(q[1])))
hd=dict(nv=len(P),ni=int(T.size),bones=h['bones'],person=h['person'],head=h['head'],tall=h['tall'],cams=cams,cen=cen.tolist()); js=json.dumps(hd,default=float).encode(); js+=b' '*(-len(js)%4)
open(W+'nok.fig','wb').write(np.uint32(len(js)).tobytes()+js+rec.tobytes()+T.astype('<u4').tobytes()); print(len(P),len(T),os.path.getsize(W+'nok.fig'))
# ---- the pictures: light only, and past her outline the nearest of her, so no background ever shows on an edge
from scipy.ndimage import distance_transform_edt
for nm in('neutral','turn','rthree','rside','smile','closed'):
    a=cv2.imread(W+f'p-{nm}.png',-1).astype('f4')/255; L=a[...,:3]@np.array([.114,.587,.299],'f4'); m=a[...,3]>.93; m=cv2.erode(m.astype('u1'),np.ones((7,7)))>0; i=distance_transform_edt(~m,return_distances=False,return_indices=True); F=L[i[0],i[1]]; F=np.where(m,L,cv2.GaussianBlur(F,(0,0),4)); o=np.zeros((1536,1024),'f4'); F=F[:1536,:1024]; o[:F.shape[0],:F.shape[1]]=F; cv2.imwrite(W+f'l-{nm}.png',(o*255).clip(0,255).astype('u1'))
