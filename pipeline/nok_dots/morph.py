"""Between two portraits taken from different sides an ear or an eye lands in slightly different places on the head. Measured here, so one turns into the
other instead of showing twice: m-01, m-12, m-23.png hold, for each place on the head (theta down, phi across), picture offsets: r g for the first, b a for the second, +-48 px."""
import sys; import numpy as np,cv2,json; from scipy.ndimage import gaussian_filter
W='pipeline/work/nok-dots/'; H=np.load(W+'head.npz'); raw=open(W+'nok.fig','rb').read(); n=int(np.frombuffer(raw[:4],'<u4')[0]); hd=json.loads(raw[4:4+n]); D=np.dtype([('p','<f4',3),('n','<f4',3),('uv','<f4',2),('ka','<f4',2),('b','u1',4),('w','u1',4)]); V=np.frombuffer(raw,D,hd['nv'],4+n); q=V[V['ka'][:,0]==1]; NT,NP=H['TH'].shape; assert len(q)==NT*NP
P=q['p'].reshape(NT,NP,3); N=q['n'].reshape(NT,NP,3); TH,PH=H['TH'],H['PH']; h,w=768,1024; t=np.linspace(0,np.pi,h); f=np.linspace(-np.pi,np.pi,w,endpoint=False)
def at(A,T,F):   # grid value at angles
    y=(T-TH[0,0])/(TH[-1,0]-TH[0,0])*(NT-1); x=(F+np.pi)/(2*np.pi)*NP; B=np.concatenate([A,A[:,:1]],1).astype('f4'); return cv2.remap(B,(x%NP).astype('f4'),np.clip(y,0,NT-1).astype('f4'),1)
T,F=np.meshgrid(t,f,indexing='ij'); C=hd['cams']; pic=[cv2.imread(W+f"l-{c['name']}.png",0).astype('f4')/255 for c in C]
def px(i,p): c=C[i]; e=np.concatenate([p,np.ones(p.shape[:2]+(1,),p.dtype)],-1); return np.stack([e@np.array(c['u']),e@np.array(c['v'])],-1).astype('f4')
show=[]
for a,b in((0,1),(1,2),(2,3)):
    p=at(P,T,F); nn=at(N,T,F); nn/=np.linalg.norm(nn,axis=-1,keepdims=True); A,B=(cv2.remap(pic[i],px(i,p),None,1) for i in(a,b)); see=np.minimum(nn@np.array(C[a]['d']),nn@np.array(C[b]['d'])); ok=np.clip((see-.10)/.25,0,1)
    eq=lambda I:cv2.createCLAHE(3,(8,8)).apply((np.clip(I,0,1)**.6*255).astype('u1')); m=(ok>0); A8,B8=(np.where(m,eq(I),0).astype('u1') for I in(A,B)); dis=cv2.DISOpticalFlow_create(2); dis.setFinestScale(1); dis.setVariationalRefinementAlpha(40.); fl=dis.calc(A8,B8,None); bk=dis.calc(B8,A8,None)
    y,x=np.mgrid[0:h,0:w].astype('f4'); back=cv2.remap(bk,x+fl[...,0],y+fl[...,1],1); err=np.hypot(*(fl+back).transpose(2,0,1)); g=np.exp(-(err/4)**2)*ok*(np.hypot(*fl.transpose(2,0,1))<45); s=5; fl=np.stack([gaussian_filter(fl[...,k]*g,s)/(gaussian_filter(g,s)+.03) for k in(0,1)],-1)*gaussian_filter(ok,4)[...,None]
    dF=fl[...,0]*2*np.pi/w; dT=fl[...,1]*np.pi/(h-1); pd=at(P,np.clip(T+dT,0,np.pi),F+dF); pm=at(P,np.clip(T-dT,0,np.pi),F-dF); oA=px(a,pm)-px(a,p); oB=px(b,pd)-px(b,p)
    o=np.concatenate([oA,oB],-1); print(C[a]['name'],C[b]['name'],'most',np.abs(o).max(),'difference before %.4f'%(np.abs(A-B)*ok).sum().__truediv__(ok.sum()),end=' '); A2=cv2.remap(pic[a],px(a,p)+oA*.5,None,1); B2=cv2.remap(pic[b],px(b,p)+oB*.5,None,1); print('after %.4f'%((np.abs(A2-B2)*ok).sum()/ok.sum()))
    e=(o.clip(-48,48)/96*255+128).clip(0,255).astype('u1'); cv2.imwrite(W+f'm-{a}{b}.png',cv2.resize(e,(1024,1536),interpolation=1)[...,[2,1,0,3]]); show.append(np.hstack([(A+B)/2,(A2+B2)/2])[150:560,:])
cv2.imwrite(sys.argv[1],np.vstack(show)**.7*255)
