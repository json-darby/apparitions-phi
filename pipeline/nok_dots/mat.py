import os,sys; os.environ['HF_HUB_OFFLINE']='1'; os.environ['TRANSFORMERS_OFFLINE']='1'; sys.path.insert(0,'pipeline')
import numpy as np,cv2; from phi_depth import Matter
M=Matter(); ref=cv2.imread('generated/refs/nok.png'); P='generated/portraits/nok/'
ims={k:cv2.imread(P+k+'.png') for k in('neutral','turn','smile','closed')}
for k,(a,b) in {'rthree':(0,460),'rfront':(455,915),'rside':(920,1376)}.items(): ims[k]=cv2.resize(ref[:,a:b],None,fx=2,fy=2,interpolation=3)
for k,i in ims.items():
    a=M.alpha(i[:,:,::-1].astype('f4')/255.); a=cv2.resize(a,(i.shape[1],i.shape[0])); cv2.imwrite(f'pipeline/work/nok-dots/p-{k}.png',np.dstack([i,(a*255).clip(0,255).astype('u1')])); print(k,a.shape,flush=True)
