import sys,os; sys.path.insert(0,os.path.dirname(__file__))
from a import load; from ras import raster; import numpy as np, cv2
h,p,ao,n,k,u,c,B,w,I=load(); head=np.isin(k,(1,4,5,6,7,10))|((k==0)&(p[:,2]>1.3)); T=I[head[I].all(1)]
tex=cv2.imread('app/public/packs/people/nok-head.jpg')[:,:,::-1]/255.; face=cv2.imread('app/public/packs/people/nok-face.jpg')[:,:,::-1]/255.
# colour per vertex is too coarse: draw uv + kind, then look the paint up
for name,yaw in (('front',0),):
    S=3600; W,H=900,1000; cy,sy=np.cos(yaw),np.sin(yaw); q=p-np.array([0,-.06,1.44]); x=q[:,0]*cy-q[:,1]*sy; y=q[:,0]*sy+q[:,1]*cy
    nx=n[:,0]*cy-n[:,1]*sy; ny=n[:,0]*sy+n[:,1]*cy
    xy=np.c_[W/2+x*S,H/2-q[:,2]*S]; img,idb,zb=raster(xy,-y,T,W,H,np.c_[u,nx,ny,n[:,2],c/255.,p]); kk=np.where(idb>=0,k[T[:,0]][idb],-1)
    U=(img[...,0:2]); uu=(U+0)  # u*4-2 for skin
    tx=np.clip(uu[...,0],0,1); ty=np.clip(uu[...,1],0,1); hd=tex[((1-ty)*319).astype(int),(tx*319).astype(int)]; fx=(tx-.2)/.6; fy=(ty-.17)/.68; ok=(fx>0)&(fx<1)&(fy>0)&(fy<1); fc=face[((1-np.clip(fy,0,1))*799).astype(int),(np.clip(fx,0,1)*703).astype(int)]; col=np.where(ok[...,None],fc,hd)
    L=np.clip(-img[...,3]*.75+img[...,4]*.35+.25-img[...,2]*.2,0.1,1.2)[...,None]
    o=np.zeros((H,W,3)); 
    for m,cc in ((0,(.6,.42,.32)),(4,(.12,.11,.1)),(5,(.12,.11,.1)),(6,(.1,.09,.08)),(10,(.1,.05,.05))): o[kk==m]=cc
    o[kk==1]=col[kk==1]; e=kk==7; r=np.hypot(uu[...,0],uu[...,1]); o[e]=np.where((r<.45)[e][:,None],.12,.7)
    o=o*L; cv2.imwrite(f'pipeline/work/nok-dots/m-{name}.png',(np.clip(o,0,1)**.8*255).astype('u1')[:,:,::-1]); np.savez_compressed(f'pipeline/work/nok-dots/m-{name}.npz',pos=img[...,9:12].astype('f4'),k=kk.astype('i1'))
