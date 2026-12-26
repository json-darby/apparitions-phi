import cv2,numpy as np,mediapipe as mp
from mediapipe.tasks.python import BaseOptions, vision
mesh=vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_buffer=open('pipeline/work/models/face_landmarker.task','rb').read()),num_faces=1,min_face_detection_confidence=.1,min_face_presence_confidence=.1,output_facial_transformation_matrixes=True))
ref=cv2.imread('generated/refs/nok.png'); P='generated/portraits/nok/'
ims={'neutral':cv2.imread(P+'neutral.png'),'turn':cv2.imread(P+'turn.png'),'smile':cv2.imread(P+'smile.png'),'closed':cv2.imread(P+'closed.png'),'rthree':cv2.resize(ref[:,0:460],None,fx=2,fy=2,interpolation=3),'rfront':cv2.resize(ref[:,455:915],None,fx=2,fy=2,interpolation=3),'rside':cv2.resize(ref[:,920:1376],None,fx=2,fy=2,interpolation=3),'model':cv2.imread('pipeline/work/nok-dots/m-front.png')}
out={}
for n,i in ims.items():
    r=mesh.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(i,cv2.COLOR_BGR2RGB)))
    if not r.face_landmarks: print(n,'none',i.shape); continue
    h,w=i.shape[:2]; q=np.array([[a.x*w,a.y*h,a.z*w] for a in r.face_landmarks[0]]); out[n]=q; M=r.facial_transformation_matrixes[0][:3,:3]
    print(n,i.shape,'yaw %.1f pitch %.1f'%(np.degrees(np.arctan2(M[0,2],M[2,2])),np.degrees(np.arcsin(-M[1,2]))),'nose',q[1].round(),'chin',q[152].round(),'eyes',q[33].round()[:2],q[263].round()[:2])
    d=i.copy(); [cv2.circle(d,(int(a),int(b)),1,(0,255,0),-1) for a,b,_ in q]; cv2.imwrite(f'pipeline/work/nok-dots/lm-{n}.jpg',d)
np.savez('pipeline/work/nok-dots/lm.npz',**out)
