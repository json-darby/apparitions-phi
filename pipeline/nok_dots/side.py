import numpy as np; from scipy.optimize import least_squares; from scipy.spatial.transform import Rotation as R
D=np.load('pipeline/work/nok-dots/ba.npz'); X=D['X']; Q=D['Q']; L=np.load('pipeline/work/nok-dots/lm.npz')
pts={1:(208,508),2:(243,541),0:(228,588),291:(285,608),17:(233,630),18:(245,652),175:(246,695),152:(285,723),168:(256,420),263:(318,432),9:(252,385)}
i=list(pts); O=np.array([pts[k] for k in i],float)
cam=lambda q,X:R.from_euler('yxz',q[1:4]).apply(X)[:,:2]*q[0]+q[4:]
r=least_squares(lambda q:((cam(q,X[i])-O).ravel()/100),[220,1.5,0,0,*Q[4][4:]],loss='soft_l1',f_scale=.05); q=r.x; print(np.round([q[0],*np.degrees(q[1:4]),*q[4:]],1)); print(dict(zip(i,(cam(q,X[i])-O).round(1).tolist())))
Q[4]=q; np.savez('pipeline/work/nok-dots/ba2.npz',X=X,Q=Q)
