import numpy as np
def raster(xy,z,tri,W,H,attr):
    """z: bigger is nearer. attr per vertex (n,c). returns image (H,W,c), id, z"""
    out=np.zeros((H,W,attr.shape[1]),np.float32); zb=np.full((H,W),-1e9,np.float32); idb=np.full((H,W),-1,np.int32)
    P=xy[tri]; A=(P[:,1,0]-P[:,0,0])*(P[:,2,1]-P[:,0,1])-(P[:,1,1]-P[:,0,1])*(P[:,2,0]-P[:,0,0])
    for t in np.nonzero(np.abs(A)>1e-9)[0]:
        q=P[t]; x0,y0=np.floor(q.min(0)).astype(int); x1,y1=np.ceil(q.max(0)).astype(int); x0=max(x0,0);y0=max(y0,0);x1=min(x1,W-1);y1=min(y1,H-1)
        if x1<x0 or y1<y0: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); 
        w0=((q[1,0]-gx)*(q[2,1]-gy)-(q[1,1]-gy)*(q[2,0]-gx))/A[t]; w1=((q[2,0]-gx)*(q[0,1]-gy)-(q[2,1]-gy)*(q[0,0]-gx))/A[t]; w2=1-w0-w1
        m=(w0>=-1e-6)&(w1>=-1e-6)&(w2>=-1e-6)
        if not m.any(): continue
        a,b,c=tri[t]; zz=w0*z[a]+w1*z[b]+w2*z[c]; s=zb[y0:y1+1,x0:x1+1]; m&=zz>s
        if not m.any(): continue
        s[m]=zz[m]; idb[y0:y1+1,x0:x1+1][m]=t; out[y0:y1+1,x0:x1+1][m]=(w0[...,None]*attr[a]+w1[...,None]*attr[b]+w2[...,None]*attr[c])[m]
    return out,idb,zb
