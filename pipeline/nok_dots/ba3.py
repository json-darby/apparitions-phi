import numpy as np; from scipy.optimize import least_squares; from scipy.spatial.transform import Rotation as R
D=np.load('pipeline/work/nok-dots/ba2.npz'); X0=D['X'].copy(); Q=[*D['Q']]; L=np.load('pipeline/work/nok-dots/lm.npz'); N=L['neutral']; u=np.linalg.norm(N[33,:2]-N[263,:2]); Xm=(N-N[[33,263]].mean(0))/u
pts={1:(208,508),2:(243,541),0:(228,588),291:(285,608),17:(233,630),18:(245,652),175:(246,695),152:(285,723),168:(256,420),263:(318,432),9:(252,385)}
O=[L[v][:,:2] for v in('neutral','rfront','turn','rthree')]+[np.zeros((478,2))]; W=[np.full(478,a) for a in(1,.5,1,.8)]+[np.zeros(478)]
for k,v in pts.items(): O[4][k]=v; W[4][k]=6.
cam=lambda q,X:R.from_euler('yxz',q[1:4]).apply(X)[:,:2]*q[0]+q[4:]
# neighbours keep the shape smooth: x = prior + smooth offset
d=np.linalg.norm(Xm[:,None]-Xm[None],axis=2); K=np.exp(-(d/.22)**2); K/=K.sum(1,keepdims=True); Lp=np.eye(478)-K; X=X0
for it in range(80):
    A=np.zeros((478*3,478*3)); b=np.zeros(478*3)
    for ax,lam in((0,.05),(1,.05),(2,.02)):
        A[ax::3,ax::3]+=np.eye(478)*lam*.02+Lp.T@Lp*6*lam/.05*(.3 if ax==2 else .1); b[ax::3]+=Xm[:,ax]*lam*.02+Lp.T@(Lp@Xm[:,ax])*6*lam/.05*(.3 if ax==2 else .1)
    for q,o,w in zip(Q,O,W):
        M=R.from_euler('yxz',q[1:4]).as_matrix()[:2]; y=(o-q[4:])/q[0]; G=M.T@M
        for i in np.nonzero(w)[0]: A[3*i:3*i+3,3*i:3*i+3]+=w[i]*G; b[3*i:3*i+3]+=w[i]*(y[i]@M)
    X=np.linalg.solve(A,b).reshape(-1,3); Q=[Q[0]]+[least_squares(lambda q:((cam(q,X)-o)*w[:,None]).ravel()/100,q).x for q,o,w in zip(Q[1:],O[1:],W[1:])]
for q,o,w in zip(Q,O,W): m=w>0; print(np.round([q[0],*np.degrees(q[1:4]),*q[4:]],1),'rms %.4f'%(np.sqrt(((cam(q,X)-o)[m]**2).sum(1).mean())/q[0]))
i=list(pts); print(dict(zip(i,(cam(Q[4],X[i])-O[4][i]).round(1).tolist()))); print(X[1],X[152],X[234],X[454]); np.savez('pipeline/work/nok-dots/ba2.npz',X=X,Q=np.array(Q))
