import json,zlib,struct,numpy as np
def load(n='nok'):
    b=zlib.decompress(open(f'app/public/packs/people/{n}.bin','rb').read(),-15); m=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+m]); at=4+m; l=h['lod'][0]
    V=np.frombuffer(b,np.uint8,l['nv']*28,at+l['v']).reshape(-1,28).copy(); I=np.frombuffer(b,np.uint16,l['ni'],at+l['i']).reshape(-1,3).copy()
    p=V[:,:8].copy().view('<i2').reshape(-1,4)/32767.; n=V[:,8:12].copy().view('i1'); u=V[:,12:16].copy().view('<u2').reshape(-1,2)/65535.; return h,p[:,:3]*2.2,p[:,3],n[:,:3]/127.,n[:,3],u*4-2,V[:,16:20],V[:,20:24],V[:,24:28]/255.,I
if __name__=='__main__':
    h,p,ao,n,k,u,c,B,w,I=load(); 
    for m in np.unique(k):
        q=k==m; t=(k[I[:,0]]==m).sum(); print(m,q.sum(),'tris',t,'min',p[q].min(0).round(3),'max',p[q].max(0).round(3),'col',c[q].mean(0).round(),'u',u[q].min(0).round(2),u[q].max(0).round(2))
