"""Where a smile moves each point of her face, and where the lids are: picture 6 for figure.ts"""
import numpy as np,cv2; from scipy.interpolate import RBFInterpolator
W='pipeline/work/nok-dots/'; L=np.load(W+'lm.npz'); a,b,c=(L[k][:,:2] for k in('neutral','smile','closed'))
oval=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
d=b-a; mid=(a+0*d); ring=a[oval]; cen=ring.mean(0); far=cen+(ring-cen)*1.35; pts=np.r_[mid,far]; val=np.r_[d,np.zeros((len(far),2))]
g=np.stack(np.meshgrid(np.arange(0,1024,8),np.arange(0,1536,8)),-1).reshape(-1,2); f=RBFInterpolator(pts,val,smoothing=3,neighbors=40)(g).reshape(192,128,2); r=np.hypot(*(g-cen).T).reshape(192,128); f*=np.clip((330-r)/60,0,1)[...,None]; f=cv2.resize(f.astype('f4'),(1024,1536),interpolation=1)
o=np.full((1536,1024,3),128,'f4'); o[...,2]=(f[...,0]/80*255+128); o[...,1]=(f[...,1]/80*255+128)   # b g r on disk
m=np.zeros((1536,1024),'f4')
for e in([33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246],[263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]):
    q=a[e]; k=q.mean(0); q=k+(q-k)*[1.35,2.6]; cv2.fillPoly(m,[cv2.convexHull(q.astype('i4'))],1.)
o[...,0]=cv2.GaussianBlur(m,(0,0),7)*255; cv2.imwrite(W+'l-flow.png',o.clip(0,255).astype('u1')); print(np.abs(d).max(0))
