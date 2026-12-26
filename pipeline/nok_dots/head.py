"""Nok's head as one closed round surface, shaped by her own portraits: face marks from four views, outlines from four views."""
import sys,os; sys.path.insert(0,os.path.dirname(__file__))
import numpy as np,cv2; from scipy.spatial.transform import Rotation as R; from scipy.ndimage import gaussian_filter,map_coordinates
from a import load
W='pipeline/work/nok-dots/'; D=np.load(W+'ba2.npz'); X=D['X']; Q=D['Q']; V=['neutral','rfront','turn','rthree','rside']
L=np.load(W+'lm.npz')['model']; F=np.load(W+'m-front.npz'); pos,kk=F['pos'],F['k']
q=L[:,:2].round().astype(int); ok=(q[:,0]>0)&(q[:,0]<900)&(q[:,1]<1000); ok&=kk[q[:,1].clip(0,999),q[:,0].clip(0,899)]==1; Y=pos[q[:,1].clip(0,999),q[:,0].clip(0,899)]
A,B=X[ok],Y[ok]; a,b=A.mean(0),B.mean(0); U,S,Vt=np.linalg.svd((B-b).T@(A-a)); E=np.diag([1,1,np.linalg.det(U@Vt)]); Rm=U@E@Vt; sc=(S*np.diag(E)).sum()/((A-a)**2).sum()
eul=R.from_matrix(Rm@np.array([[1,0,0],[0,0,1],[0,-1,0]])).as_euler('xyz',degrees=True) if 0 else None
# keep her upright: only turn about the ear-to-ear line
base=np.array([[1,0,0],[0,0,1],[0,-1,0]],float); d=Rm@base.T; ang=np.arctan2(d[2,1]-d[1,2],d[1,1]+d[2,2]); Rm=R.from_euler('x',ang).as_matrix()@base; t=b-sc*(Rm@a); t[0]=0
print('metres an eye-width',sc,'nod',np.degrees(ang),'fit mm',1000*np.sqrt(((A@Rm.T*sc+t-B)**2).sum(1).mean()))
# grid round the middle of the skull, in portrait units (x right in the picture, y down, z away)
c=np.array([0,.10,.62]); NT,NP=150,240; th=np.linspace(.02,np.pi-.35,NT); ph=np.linspace(-np.pi,np.pi,NP,endpoint=False); TH,PH=np.meshgrid(th,ph,indexing='ij')
dirs=np.stack([np.sin(TH)*np.sin(PH),-np.cos(TH),-np.sin(TH)*np.cos(PH)],-1)   # ph 0 looks out of the face, + to the picture's right (her left)
cam=lambda q,P:P@R.from_euler('yxz',q[1:4]).as_matrix().T[:,:2]*q[0]+q[4:]
# marks: where the face is
m=X-c; mr=np.linalg.norm(m,axis=1); md=m/mr[:,None]; mt=np.arccos(-md[:,1]); mp=np.arctan2(md[:,0],-md[:,2])
front=np.abs(mp)<1.25; from scipy.interpolate import griddata,RBFInterpolator
rb=RBFInterpolator(np.c_[mt,mp][front],mr[front],smoothing=2e-5,neighbors=60,kernel='thin_plate_spline'); rf=rb(np.c_[TH.ravel(),PH.ravel()]).reshape(TH.shape)
from scipy.spatial import cKDTree
dd=cKDTree(np.c_[mt,mp][front]).query(np.c_[TH.ravel(),PH.ravel()])[0].reshape(TH.shape); wf=np.clip(1-(dd-.02)/.26,0,1); wf=wf*wf*(3-2*wf)
r=np.where(True,1/np.sqrt((dirs[...,0]/.98)**2+(dirs[...,1]/1.25)**2+(dirs[...,2]/1.08)**2),0); r=r*(1-wf)+rf*wf
# outlines
def outline(name,q):
    a=cv2.imread(W+f'p-{name}.png',-1)[:,:,3]; m=(a>110).astype('u1'); n,lab,st,_=cv2.connectedComponentsWithStats(m); m=(lab==1+st[1:,4].argmax()); m=cv2.morphologyEx(m.astype('u1'),cv2.MORPH_OPEN,np.ones((9,9)))>0
    o=(c@R.from_euler('yxz',q[1:4]).as_matrix().T)[:2]*q[0]+q[4:]; al=np.linspace(-np.pi,np.pi,360,endpoint=False); rho=np.zeros(360); s=np.arange(5,900)
    for i,g in enumerate(al):
        x=(o[0]+np.cos(g)*s); y=(o[1]+np.sin(g)*s); ins=(x>=0)&(y>=0)&(x<m.shape[1]-1)&(y<m.shape[0]-1); v=np.zeros(len(s),bool); v[ins]=m[y[ins].astype(int),x[ins].astype(int)]; z=np.nonzero(~v)[0]; rho[i]=s[z[0]] if len(z) else 900
    return o,rho/q[0]
# down to which angle each outline is head and not shoulder (picture angle, 90 = straight down), left and right
low={'neutral':(58,122),'rfront':(60,120),'turn':(56,124),'rthree':(52,126),'rside':(50,104)}
O={n:outline(n,Q[i]) for i,n in enumerate(V)}
def project(r,q): P=c+dirs*r[...,None]; return cam(q,P)
al=np.linspace(-180,180,360,endpoint=False)
for it in range(260):
    f=np.zeros_like(r); fw=np.zeros_like(r)
    for i,n in enumerate(V):
        o,rho=O[n]; q=Q[i]; p=(project(r,q)-o)/q[0]; g=np.degrees(np.arctan2(p[...,1],p[...,0])); rr=np.hypot(p[...,0],p[...,1]); lo,hi=low[n]; use=~((g>lo)&(g<hi)); j=np.floor((g+180)%360).astype(int); tgt=rho[j]; e=rr/tgt
        top=np.zeros(360); np.maximum.at(top,j.ravel(),(e*(rr>.3)).ravel()); top=np.maximum(top,np.maximum(np.roll(top,1),np.roll(top,-1)))
        over=use&(e>1); w=1. if n!='rfront' else .3; f+=np.where(over,(1/np.maximum(e,.5)-1)*3*w,0); fw+=np.where(over,3*w,0)
        near=use&(top[j]<1)&(e>top[j]-.012)&(rr>.3); f+=np.where(near,(1/np.maximum(top[j],.6)-1)*w,0); fw+=np.where(near,w,0)
    st=np.where(fw>0,f/np.maximum(fw,1e-6),0); k=max(1.6,9*(1-it/200)); n0=gaussian_filter((fw>0)*1.,(k,k*1.3),mode=('nearest','wrap')); st=gaussian_filter(st,(k,k*1.3),mode=('nearest','wrap'))/np.maximum(n0,.12); r=r*(1+.5*st)
    s=1.5; rs=gaussian_filter(r,(s,s),mode=('nearest','wrap')); r=rs*(1-wf)+(rf*.9+r*.1)*wf if it<259 else rs*(1-wf)+rf*wf
for i,n in enumerate(V):
    o,rho=O[n]; q=Q[i]; p=(project(r,q)-o)/q[0]; g=np.degrees(np.arctan2(p[...,1],p[...,0])); rr=np.hypot(p[...,0],p[...,1]); lo,hi=low[n]; top=np.zeros(120); np.maximum.at(top,np.floor((g+180)%360/3).astype(int).ravel(),rr.ravel()); tg=rho.reshape(120,3).mean(1); aa=-180+3*np.arange(120)+1.5; u=~((aa>lo)&(aa<hi)); print(n,'outline off, mean abs %.3f max %.3f at %.0f'%(np.abs(top-tg)[u].mean(),np.abs(top-tg)[u].max(),aa[u][np.abs(top-tg)[u].argmax()]))
P=c+dirs*r[...,None]; np.savez(W+'head.npz',P=P,r=r,c=c,sc=sc,Rm=Rm,t=t,Q=Q,TH=TH,PH=PH,wf=wf)
# look at it over the pictures
from ras import raster
idx=np.arange(NT*NP).reshape(NT,NP); a0=idx[:-1]; a1=idx[1:]; T=np.r_[np.c_[a0.ravel(),a1.ravel(),np.roll(a1,-1,1).ravel()],np.c_[a0.ravel(),np.roll(a1,-1,1).ravel(),np.roll(a0,-1,1).ravel()]]
Pv=P.reshape(-1,3); fn=np.cross(Pv[T[:,1]]-Pv[T[:,0]],Pv[T[:,2]]-Pv[T[:,0]]); nv=np.zeros_like(Pv); [np.add.at(nv,T[:,k],fn) for k in range(3)]; nv/=np.linalg.norm(nv,axis=1,keepdims=True); nv*=np.sign((nv*(Pv-c)).sum(1).mean())
rows=[]
for i,n in enumerate(V):
    if n=='rfront': continue
    im=cv2.imread(W+f'p-{n}.png'); M=R.from_euler('yxz',Q[i][1:4]).as_matrix(); C=Pv@M.T; xy=C[:,:2]*Q[i][0]+Q[i][4:]; nn=nv@M.T; img,idb,_=raster(xy,-C[:,2],T,im.shape[1],im.shape[0],nn); sh=np.clip(-img[...,2]*.8-img[...,1]*.3-img[...,0]*.3+.1,0,1)*255; o=im.copy(); o[idb>=0]=sh[idb>=0][:,None]; mix=im//2+o//2; h=760; y0=0 if n in('neutral','turn') else 60; rows+= [cv2.resize(np.hstack([o[y0:y0+800,:900],mix[y0:y0+800,:900]]),None,fx=.55,fy=.55)]
cv2.imwrite(W+'head.jpg',np.vstack([np.hstack(rows[:2]),np.hstack(rows[2:])]) if rows[0].shape==rows[2].shape else rows[0]); [cv2.imwrite(W+f'head{i}.jpg',x) for i,x in enumerate(rows)]
