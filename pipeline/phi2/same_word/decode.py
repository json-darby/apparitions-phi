# every one-to-four-syllable word in all six recorded voices, and every clip of the real speakers: sound, Praat pitch, loudness and timbre
import json,sys,numpy as np,librosa,parselmouth,pickle
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
R=Path('C:/Users/I_NEE/Desktop/LEARN THAI/phi-project'); W=Path(sys.argv[1]); T=['mid','low','falling','high','rising']
def rows():
    c=json.load(open(R/'app/public/content/course.json',encoding='utf-8')); it=c['items']; it=it if isinstance(it,list) else list(it.values()); out=[]
    for i in it:
        if not 1<=len(i['tones'])<=3: continue
        for v in ('f1','f2','m1','m2','x1','x2'):
            u=(i.get('media') or {}).get('audio',{}).get(f'{v}.normal')
            if u: out.append(dict(set='app',id=i['id'],v=v,tones=i['tones'],thai=i['thai'],roman=i['roman'],path=str(R/'app/public'/u)))
    m=json.load(open(R/'pipeline/work/tapes_pitch/meta.json',encoding='utf-8'))
    for k,x in m.items():
        if len(x['tones'])<=4: out.append(dict(set='real',id=k,v='H'+x['who'],tones=x['tones'],thai=' '.join(x['syl']),roman='-'.join(x['roman']),path=str(R/f'pipeline/work/tapes_pitch/clips/{k}.mp3')))
    return out
def one(a):
    n,r=a
    try:
        x,sr=librosa.load(r['path'],sr=24000,mono=True); x=x.astype('<f4'); (np.clip(x,-1,1)*32767).astype('<i2').tofile(W/'pcm'/f'{n}.f32')
        s=parselmouth.Sound(x.astype(float),24000); fem=r['v'] in('f1','f2','x1','Hf')
        p=s.to_pitch_ac(time_step=.01,pitch_floor=120 if fem else 65,pitch_ceiling=450 if fem else 300,octave_jump_cost=.6,voicing_threshold=.4)
        t=np.arange(0.01,len(x)/24000-.01,.01); f=np.nan_to_num([p.get_value_at_time(q) for q in t]); I=s.to_intensity(80 if fem else 65,.01); db=np.nan_to_num([I.get_value(q) for q in t],nan=0.)
        mf=librosa.feature.mfcc(y=x,sr=24000,n_mfcc=13,hop_length=240,n_fft=600)[:,1:len(t)+1].T
        return n,dict(f=np.array(f,np.float32),db=np.array(db,np.float32),mf=mf.astype(np.float32))
    except Exception as e: return n,None
if __name__=='__main__':
    rs=rows(); json.dump([{**r,'n':n,'rate':24000,'f':f'{n}.f32'} for n,r in enumerate(rs)],open(W/'rows.json','w',encoding='utf-8'),ensure_ascii=False)
    with ProcessPoolExecutor(2) as ex: d=dict(ex.map(one,enumerate(rs),chunksize=40))
    pickle.dump(d,open(W/'praat.pkl','wb')); print(len(rs),'clips, failed',sum(v is None for v in d.values()),{s:sum(r['set']==s for r in rs) for s in('app','real')})
