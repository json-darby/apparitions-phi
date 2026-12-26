import numpy as np,cv2
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as R
L=np.load('pipeline/work/nok-dots/lm.npz'); N=L['neutral']; u=np.linalg.norm(N[33,:2]-N[263,:2]); X0=(N-N[[33,263]].mean(0))/u   # image axes: x right, y down, z away
views=['neutral','rfront','turn','rthree','rside']; w=[1,.7,1,.7,.35]
O=[L[v][:,:2] for v in views]; 
def cam(q,X): s,a,b,c,tx,ty=q; Y=R.from_euler('yxz',[a,b,c]).apply(X); return Y[:,:2]*s+[tx,ty]
yaw0=[0,0,.3,.7,1.4]
def init(v,a):
    best=None
    for sg in (1,-1):
        f=lambda q:(cam(q,X0)-O[v]).ravel()/100; r=least_squares(f,[u if v in(0,2) else np.ptp(O[v][:,1])/np.ptp(X0[:,1]),sg*a,0,0,*O[v].mean(0)])
        if best is None or r.cost<best.cost: best=r
    return best.x
Q=[init(i,yaw0[i]) for i in range(5)]; [print(v,np.round([q[0],*np.degrees(q[1:4]),*q[4:]],1)) for v,q in zip(views,Q)]
vis=[np.ones(478),np.ones(478),np.ones(478),np.ones(478),np.ones(478)]
for it in range(60):
    # points given cameras: linear
    A=np.zeros((478,3,3)); b=np.zeros((478,3)); P=np.diag([.02,.02,.004]); A+=P; b+=X0@P
    for i,q in enumerate(Q):
        M=R.from_euler('yxz',q[1:4]).as_matrix()[:2]; y=(O[i]-q[4:])/q[0]; Rz=R.from_euler('yxz',q[1:4]).as_matrix()
        ww=w[i]*np.ones(478)
        if i>=2: # far side of the face is guessed by the finder: trust it less
            side=X0[:,0]*np.sign(np.sin(q[1])); ww*=np.clip(1-(1.6 if i==2 else 3)*np.clip((-side if False else side)*0,0,1),.05,1)
        A+=ww[:,None,None]*(M.T@M); b+=ww[:,None]*(y@M)
    X=np.linalg.solve(A,b[...,None])[...,0]
    Q=[least_squares(lambda q:(cam(q,X)-O[i]).ravel()/100,Q[i]).x if i else np.r_[u,0,0,0,N[[33,263],:2].mean(0)] for i in range(5)]
for i,(v,q) in enumerate(zip(views,Q)): print(v,np.round([q[0],*np.degrees(q[1:4]),*q[4:]],1),'rms px/eye %.4f'%(np.sqrt(((cam(q,X)-O[i])**2).sum(1).mean())/q[0]))
print('z range nose tip',X[1],'ear edge',X[234],X[454],'was',X0[1],X0[234]); np.savez('pipeline/work/nok-dots/ba.npz',X=X,Q=np.array(Q))
