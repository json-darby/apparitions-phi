"""Makes app/src/ride/command.model.json: the small listener that turns a spoken Thai direction into a turn.

Everything runs on this machine: the course's own recordings, English accents spoken by the voices that come with Windows
(they are only used to fit and test, never shipped), made-up noise, and a tiny network fitted with torch on the CPU.

  python ride_orders.py speak   <work>            English-accent sayings and English words, by the Windows voices
  python ride_orders.py gather  <work>            every usable clip as 16 kHz sound, with who says it and what it is
  python ride_orders.py people  <work>            the same clips as other people would say them
  (the ride's own sounds as noise: node --experimental-transform-types tools/ride-orders.mts loops <dir>, then RIDE_LOOPS=<dir>)
  python ride_orders.py pool    <work> <k> <n>    many altered copies of each, as features (part k of n)
  python ride_orders.py merge   <work>            the parts as one file on disk (fitting then needs about 0.5 GB)
  python ride_orders.py fit     <work> <turns|places> <fold> <seed> [epochs]   fold 0-5 leaves one course voice out, "all" is what ships
  python ride_orders.py export  <work> <fold> <out.json> <seed> [seed...]
  python ride_orders.py tests   <work> <fold>     the left-out voice, in quiet and in noise, for command.ts to be measured on
"""
import base64, collections, glob, hashlib, json, os, random, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(HERE, '..', '..', 'app', 'public')
IDS = ['left', 'right', 'straight', 'stop', 'hotel', 'market', 'beach', 'temple', 'airport', 'coffee', 'bar', 'spa', 'pharmacy', 'home', 'pier', 'restaurant', 'hospital']
# two separate listeners, so that adding a place can never change how a turn is heard
GROUPS = {'turns': IDS[:4], 'places': IDS[4:]}
OTHER = len(IDS)
COURSE = ['f1', 'm1', 'f2', 'm2', 'x1', 'x2']
ENGLISH = ['George', 'Hazel', 'Susan', 'Zira']
R = 16000


def h(s, n):
    return int(hashlib.md5(s.encode()).hexdigest(), 16) % n


# ------------------------------------------------------------------ the sound picture (the same sums as command.ts)
BANDS, FFT, WIN, HOP, MAXF = 32, 512, 400, 160, 300
_hann = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(WIN) / (WIN - 1))).astype(np.float32)


def _mel():
    m = lambda f: 2595 * np.log10(1 + f / 700)
    z = lambda q: 700 * (10 ** (q / 2595) - 1)
    at = z(m(100) + (m(7400) - m(100)) * np.arange(BANDS + 2) / (BANDS + 1)) * FFT / R
    M = np.zeros((BANDS, FFT // 2 + 1), np.float32)
    for b in range(BANDS):
        for k in range(FFT // 2 + 1):
            if at[b] <= k < at[b + 1]: M[b, k] = (k - at[b]) / (at[b + 1] - at[b])
            elif at[b + 1] <= k < at[b + 2]: M[b, k] = (at[b + 2] - k) / (at[b + 2] - at[b + 1])
    return M


MEL = _mel()


def picture(x):
    """frames x BANDS: loudness in each band, relative to the speech's own average colour"""
    x = np.asarray(x, np.float32)
    if len(x) < WIN: x = np.pad(x, (0, WIN - len(x)))
    y = x.copy(); y[1:] -= 0.97 * x[:-1]
    n = (len(y) - WIN) // HOP + 1
    f = np.lib.stride_tricks.sliding_window_view(y, WIN)[::HOP][:n] * _hann
    p = np.abs(np.fft.rfft(f, FFT)) ** 2
    e = np.log(p @ MEL.T + 1e-10)[-MAXF:]
    e = np.maximum(e, e.max() - 9)
    fm = e.mean(1); lo, hi = fm.min(), fm.max()
    w = ((fm - lo) / (hi - lo + 1e-6)) ** 2 + 1e-3
    return ((e - (w[:, None] * e).sum(0) / w.sum()) / 3).astype(np.float32)


# ------------------------------------------------------------------ English voices
SAY_PS = r"""param($list,$out)
# list: lines of id<TAB>voice<TAB>ssml-body<TAB>rate%<TAB>pitch%
Add-Type -AssemblyName System.Speech; Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime] | Out-Null
$ext=[System.WindowsRuntimeSystemExtensions]
$asTask=($ext.GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Wait-Op($op,$t){ $k=$asTask.MakeGenericMethod($t).Invoke($null,@($op)); $k.Wait(-1)|Out-Null; $k.Result }
$one=New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer; $all=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
$zira=New-Object System.Speech.Synthesis.SpeechSynthesizer; $zira.SelectVoice('Microsoft Zira Desktop')
$bad=0
foreach($l in [IO.File]::ReadAllLines($list,[Text.Encoding]::UTF8)){
  $p=$l.Split("`t"); if($p.Count -lt 5){continue}; $f=Join-Path $out ($p[0]+'.wav'); if(Test-Path $f){continue}
  $lang= if($p[1] -eq 'Zira'){'en-US'}else{'en-GB'}
  $x="<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='$lang'><prosody rate='$($p[3])' pitch='$($p[4])'>$($p[2])</prosody></speak>"
  try{
    if($p[1] -eq 'Zira'){ $zira.SetOutputToWaveFile($f); $zira.SpeakSsml($x); $zira.SetOutputToNull() }
    else { $one.Voice=($all | ? {$_.DisplayName -eq "Microsoft $($p[1])"})[0]; $s=Wait-Op ($one.SynthesizeSsmlToStreamAsync($x)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]); $r=$ext.Assembly.GetType('System.IO.WindowsRuntimeStreamExtensions').GetMethod('AsStreamForRead',[type[]]@([Windows.Storage.Streams.IInputStream])).Invoke($null,@($s)); $fs=[IO.File]::Create($f); $r.CopyTo($fs); $fs.Close() }
  }catch{ $bad++; if($bad -lt 6){ Write-Output ($l+' '+$_.Exception.InnerException.Message+$_.Exception.Message) } }
}
"bad $bad"
"""


def speak(work):
    """What a beginner may say: the orders in English sounds (written as phonemes, and as English respellings), and plain English
    words that are not orders. Spoken by the voices installed with Windows, on this machine."""
    V=ENGLISH; rnd=random.Random(5)
    sai=['saɪ','saːɪ','sɑːɪ','saɪ','tsaɪ']; liao=['liːaʊ','lɪaʊ','liːəʊ','ljaʊ','liːaː','riːaʊ']; kwa=['kwɑː','kwaː','kwɑːr','kuːwɑː','kəwɑː','kwɔː']
    trong=['trɒŋ','dɒŋ','tɒŋ','drɒŋ','trɔːŋ','trɒn','tlɒŋ']; bai=['baɪ','paɪ','bpaɪ','baːɪ']
    jot=['dʒɔːt','dʒɒt','tʃɔːt','dʒɔːd']; ti=['tiː','tɪ']; ni=['niː']; noi=['nɔɪ','nɔːɪ']; kr=['krʌp','kʌp','kræp','kæp','krɑːp']; ka=['kɑː','kaː','kæ']
    roong=['rɔːŋ','rəʊŋ','lɔːŋ','rɒŋ','ruːŋ']; raem=['rɛːm','ræm','reəm','lɛːm','reɪm']; ta=['tə','də','tæ','tɑː']; lat=['lɑːt','læt','lɑːd','rɑːt']
    chaai=['tʃaɪ','tʃaːɪ','ʃaɪ']; haat=['hɑːt','hæt','hɑːd']; wat=['wɒt','wæt','wʌt','wɑːt']; sa=['sə','sæ']; nam=['nɑːm','næm','nʌm']; bin=['bɪn','biːn']
    T={'left':([[sai],[liao,sai],[liao,sai],[liao,sai,kr],[sai,ka],[sai,kr],[liao,sai,ka]],['sigh','leeow sigh','lee ow sigh, krap','leeow sigh ka','sigh krap']),
'right':([[kwa],[kwa],[liao,kwa],[liao,kwa],[liao,kwa,kr],[liao,kwa,noi,kr],[kwa,kr]],['kwah','leeow kwah','lee ow kwar','kwah krap','leeow kwah noy krap']),
'straight':([[trong,bai],[trong,bai],[trong,bai,kr],[trong,bai,noi],[trong,bai,ka]],['trong by','dong by','trong pie','trong by krap','drong by noy']),
'stop':([[jot,ti,ni],[jot,ti,ni],[jot,ti,ni,kr],[jot,ti,ni,noi,kr]],['jot tee nee','jawt tee nee','jot tee nee krap','jort tee nee noy']),
'hotel':([[roong,raem],[bai,roong,raem],[bai,roong,raem,kr]],['rong ram','rohng rairm','by rohng ram','by rong ram krap']),
'market':([[ta,lat],[bai,ta,lat],[bai,ta,lat,kr]],['ta lart','da laht','by ta lart','by ta lart krap']),
'beach':([[chaai,haat],[chaai,haat],[chaai,haat,kr]],['chai hart','chy hat','chai hart krap']),
'temple':([[wat],[wat],[bai,wat],[wat,kr]],['wat','wot','by wat']),
'airport':([[sa,nam,bin],[bai,sa,nam,bin],[bai,sa,nam,bin,kr]],['sa narm bin','by sa narm bin','sanam bin krap'])}
    T.update({
'coffee':([[['ɡɑː','ɡaː','kɑː','ɡə'],['feɪ','fɛː','fæ']],[['ɡɑː','ɡaː','kɑː'],['feɪ','fɛː']],[['ɡɑː','ɡaː'],['feɪ','fɛː','fæ'],kr],[bai,['ɡɑː','ɡaː'],['feɪ','fɛː']]],['gah fay','gar fair','gah feh krap']),
'bar':([[['bɑː','baː','bɑːr']],[['bɑː','baː']],[bai,['bɑː','baː']],[['bɑː','baː'],kr],[bai,['bɑː','baː'],kr]],['bar','bah','by bar','bar krap']),
'spa':([[['nuːət','nʊət','nuːæt','nuːɑːt','nuːəd']],[['nuːət','nʊət','nuːæt'],kr],[bai,['nuːət','nʊət']],[['nʊət','nuːɑːt']]],['noo at','nooat','noo ert krap']),
'pharmacy':([[['rɑːn','ræn','lɑːn'],['kaɪ','kaːɪ'],['jɑː','jaː','jæ']],[['rɑːn','ræn','lɑːn'],['kaɪ','kaːɪ'],['jɑː','jaː'],kr],[bai,['rɑːn'],['kaɪ'],['jɑː']]],['rahn kai yah','ran kye yah','rahn kye yah krap']),
'home':([[['klæp','ɡlæp','klɑːp','klʌp','ɡlʌp','ɡæp'],['bɑːn','baːn','bæn']],[['klæp','ɡlæp','klʌp','ɡlʌp'],['bɑːn','baːn'],kr]],['glap barn','klap bahn','glup barn krap']),
'pier':([[['tɑː','taː','tæ'],['rɜːə','rʊə','ruːə','rɜː','lʊə','rɪə']],[['tɑː','taː'],['rɜːə','rʊə','ruːə','lʊə'],kr],[bai,['tɑː'],['rʊə','ruːə']]],['tar roo er','tah rua','tar rer krap']),
'restaurant':([[['rɑːn','ræn','lɑːn'],['ɑː','aː','æ'],['hɑːn','haːn','hæn']],[['rɑːn','ræn','lɑːn'],['ɑː','aː'],['hɑːn','haːn'],kr],[bai,['rɑːn'],['ɑː'],['hɑːn']]],['rahn ah harn','ran ah hahn','rahn ar harn krap']),
'hospital':([[roong,['pə','pɑː','pæ'],['jɑː','jə','jæ'],['bɑːn','baːn','bæn']],[roong,['pə','pɑː'],['jɑː','jə'],['bɑːn','baːn'],kr],[bai,roong,['pə'],['jɑː'],['bɑːn']]],['rong pa yah barn','rohng pie a bahn','rong pya barn krap'])})
    rows=[];meta={}
    def put(id,v,body,cls,txt):
        r=rnd.choice(['-25%','-10%','0%','0%','+15%']); p=rnd.choice(['-12%','-5%','+0%','+0%','+8%','+15%'])
        rows.append(f'{id}\t{v}\t{body}\t{r}\t{p}'); meta[id]=[cls,v,txt]
    half=[[liao],[liao],[liao],[liao],[trong],[trong],[jot],[jot,ti],[bai],[['kwə','kw','k']],[liao,['k','kw','s']],[liao,['ə','ʌ','m','n']],[roong],[['rɑːn','ræn']],[ta],[['tʃaɪ']],[sa,nam]]
    for v in ENGLISH[:3]:      # half of an order is not an order
        for i in range(68):
            ph=[rnd.choice(q) for q in half[i%len(half)]]; put(f'h_{v}_{i}',v,' '.join(f"<phoneme alphabet='ipa' ph='{x}'>x</phoneme>" for x in ph),'other','half '+' '.join(ph))
    for v in ENGLISH:
        for i,w in enumerate(['leeow','lee ow','leow','trong','jot','leeow uh','leeow um']*2): put(f'hw_{v}_{i}',v,w,'other','half '+w)
    for cls,(pats,resp) in T.items():
        for v in V:
            if v!='Zira':
                for i in range(40 if cls in IDS[:4] else 26):
                    pat=pats[i%len(pats)]; ph=[rnd.choice(s) for s in pat]
                    body=' '.join(f"<phoneme alphabet='ipa' ph='{x}'>x</phoneme>" for x in ph)
                    put(f'p_{cls}_{v}_{i}',v,body,cls,' '.join(ph))
            for j in range(3 if v!='Zira' else 5):
                for k,w in enumerate(resp): put(f'r_{cls}_{v}_{k}_{j}',v,w,cls,w)
    EN='''left|right|straight|straight on|go straight|turn left|turn right|stop|stop here|hotel|market|beach|temple|airport|go to the hotel|the beach please|yes|no|okay|hello|thank you|please|sorry|wait|what the|oh no|go|slow down|faster|come on|where|here|there|that way|this way|back|forward|up|down|erm|um|uh|ah|oh|hmm|ha ha|whoa|wow|nice|cool|damn|bloody hell|my god|good|bad|why|when|who|how|I don't know|I forgot|what was it|say it again|help|one|two|three|four|five|six|seven|eight|nine|ten|red light|traffic|motorbike|taxi|Bangkok|Pattaya|Thailand|water|coffee|beer|food|chicken|rice|money|car|far|star|bus|train|road|street|bridge|river|shop|bank|police|phone|music|louder|quiet|pause|game|play|start|exit|menu|next|again|continue|skip|high|low|fly|time|mine|light|night|tired|quickly|corner|junction|roundabout|traffic lights|at the lights|second left|first right|not that way|the other way|wrong way|he said go|let me think|hang on|one second|look at that|watch out|careful|mind the car|I can't hear you|is it on|testing testing|mum|dad|dinner is ready|what are you doing|I'm learning Thai|table|chair|window|door|quarter|water bottle|lion|leo|quiet please|quack|squash|wrong|song|long|bong|dollar|lotto|salad|ballad|chocolate|jaw|jot|teeny|knee|key|tree|swim|ring|ram|drum|room|roam|coffee|massage|pharmacy|home|go home|pier|restaurant|hospital|spa|a coffee please|take me home|to the bar|the pub|a cafe|barn|ban|noah|glad|clap|run|ran away|pay|pair|cafe latte|new|knew it|nowhere|tour|tarot|gaff|golf|bat|bath|part|long pier|I need a hospital|I'm hungry|food please|where to|anywhere|somewhere nice|I want to go to|let's go to the'''.split('|')
    for w in EN:
        for v in V: put(f'n_{len(rows)}_{v}',v,w,'other',w)
    os.makedirs(work + '/en', exist_ok=True); open(work + '/en.tsv', 'w', encoding='utf-8').write('\n'.join(rows)); open(work + '/say.ps1', 'w', encoding='utf-8').write(SAY_PS); json.dump(meta, open(work + '/en.json', 'w', encoding='utf-8'), ensure_ascii=False)
    subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', work + '/say.ps1', '-list', work + '/en.tsv', '-out', work + '/en'], check=True); print(len(rows), 'sayings')


# ------------------------------------------------------------------ gathering
KEYS = [('ซ้าย', 0), ('ขวา', 1), ('ตรงไป', 2), ('จอด', 3), ('โรงแรม', 4), ('ตลาด', 5), ('หาด', 6), ('วัด', 7), ('สนามบิน', 8), ('กาแฟ', 9), ('บาร์', 10), ('นวด', 11), ('ร้านขายยา', 12), ('กลับบ้าน', 13), ('ท่าเรือ', 14), ('ร้านอาหาร', 15), ('โรงพยาบาล', 16)]
SAY = {0: ['ซ้าย', 'เลี้ยวซ้าย'], 1: ['ขวา', 'เลี้ยวขวา'], 2: ['ตรงไป'], 3: ['จอดที่นี่'], 4: ['โรงแรม', 'ไปโรงแรม'], 5: ['ตลาด', 'ไปตลาด'], 6: ['ชายหาด'], 7: ['วัด'], 8: ['สนามบิน', 'ไปสนามบิน'],
       9: ['กาแฟ', 'ขอกาแฟ', 'เอากาแฟ'], 10: ['บาร์', 'ไปบาร์'], 11: ['นวด'], 12: ['ร้านขายยา'], 13: ['กลับบ้าน'], 14: ['ท่าเรือ', 'ไปท่าเรือ'], 15: ['ร้านอาหาร'], 16: ['โรงพยาบาล']}
# these differ from an order only by tone, breath or length, which must not decide: neither an order nor "something else"
TWINS = ['สาย', 'ทราย', 'กว่า', 'กวา', 'ขวาน', 'ซาย', 'ใส่', 'ใส', 'ไซ', 'วาด', 'หวัด', 'ตรง', 'กวาง', 'บ้า', 'ป้า', 'ปลา', 'บา', 'พา', 'บ้าน', 'เรือ', 'อาหาร', 'คาเฟ่']
_text = {a + b + c: k for k, v in SAY.items() for a in v for b in ['', 'หน่อย'] for c in ['', 'ครับ', 'ค่ะ', 'คะ']}


BARE = [('จอดที่นี่' if q == 'จอด' else 'ชายหาด' if q == 'หาด' else q) for q, _ in KEYS]


def load(path):
    import soundfile as sf, soxr
    x, r = sf.read(path, dtype='float32')
    if x.ndim > 1: x = x.mean(1)
    if r != R: x = soxr.resample(x, r, R)
    return x


def trim(x, down=38, keep=0.02):
    n = len(x) // 160
    if n < 3: return x
    e = np.sqrt((x[:n * 160].reshape(n, 160) ** 2).mean(1)); on = np.where(e > e.max() * 10 ** (-down / 20))[0]
    a, b = max(0, on[0] * 160 - int(keep * R)), min(len(x), (on[-1] + 1) * 160 + int(keep * R))
    return x[a:b] * (0.1 / (np.sqrt((x[a:b] ** 2).mean()) + 1e-9))


def join(parts, gap=0, fade=160):
    out = parts[0].copy()
    for p in parts[1:]:
        if gap: out = np.concatenate([out, np.zeros(gap, np.float32), p]); continue
        w = np.linspace(0, 1, fade, dtype=np.float32)
        out = np.concatenate([out[:-fade], out[-fade:] * (1 - w) + p[:fade] * w, p[fade:]])
    return out


def bend(x, rnd, kind=None):
    """the same words with other tones and another pace: flat, squashed, wandering or upside down"""
    import parselmouth
    from parselmouth.praat import call
    kind = kind or rnd.choice(['flat', 'flat', 'squash', 'wander', 'upside', 'keep'])
    try:
        s = parselmouth.Sound(x.astype(np.float64), R); man = call(s, 'To Manipulation', 0.01, 65, 500); t = call(man, 'Extract pitch tier'); n = int(call(t, 'Get number of points'))
        if n > 4 and kind != 'keep':
            pts = [(call(t, 'Get time from index', i + 1), call(t, 'Get value at index', i + 1)) for i in range(n)]; mid = float(np.median([v for _, v in pts])); a, b = rnd.uniform(-5, 5), rnd.uniform(-4, 4)
            call(t, 'Remove points between', 0, s.duration)
            for i, (q, v) in enumerate(pts):
                st = 12 * np.log2(v / mid); u = i / n
                st = {'flat': rnd.uniform(-.2, .2) - 2 * u, 'squash': st * .3, 'upside': -st * .8, 'wander': a * np.sin(2 * u * 3.1 + b) + b * (u - .5)}[kind]
                call(t, 'Add point', q, mid * 2 ** (np.clip(st, -9, 9) / 12))
            call([t, man], 'Replace pitch tier')
        d = call('Create DurationTier', 'd', 0, s.duration); call(d, 'Add point', s.duration / 2, float(np.exp(rnd.uniform(np.log(.72), np.log(1.4))))); call([d, man], 'Replace duration tier')
        return np.asarray(call(man, 'Get resynthesis (overlap-add)').values[0], np.float32)
    except Exception:
        return x


def gather(work):
    c = json.load(open(os.path.join(PUBLIC, 'content', 'course.json'), encoding='utf-8')); clips = {}
    for i in c['items']:
        for k, p in (i['media'].get('audio') or {}).items():
            if p: clips[p] = (i['thai'], k)
    for l in c['lines'].values():
        for k, p in (l.get('audio') or {}).items():
            if p: clips[p] = (l['thai'], k)
    src, parts = [], collections.defaultdict(list)   # src: (cls, voice, saying, kind, sound)
    out = open(work + '/sound.pcm', 'wb'); at = [0]
    def add(q):     # straight to disk: only what each sound is stays in memory
        x = (np.clip(q[4][:3 * R], -1, 1) * 32767).astype(np.int16); out.write(x.tobytes()); src.append(q[:4]); at.append(at[-1] + len(x))
    for p, (t, k) in clips.items():
        f = os.path.join(PUBLIC, p)
        if not os.path.exists(f): continue
        v = k.split('.')[0]; t = t.strip(); cls = _text.get(t)
        if cls is None:
            if any(q in t for q, _ in KEYS) or any(t == q + e for q in TWINS for e in ('', 'ครับ', 'ค่ะ')): continue
            if len(t) > 9 and h(p, 10) >= 5 and v in COURSE: continue       # half of the long sentences will do
            x = trim(load(f)); add((OTHER, v, t, 'thai', x))
            if t in ('เลี้ยว', 'ไป', 'หน่อย', 'ครับ', 'ค่ะ') and len(x) < R: parts[v, t].append(x)
        else:
            x = trim(load(f)); add((cls, v, t, 'course', x))
            if t in BARE: parts[v, t].append(x)
    rnd = random.Random(3)
    for v in COURSE:      # the longer sayings, put together from the same voice's words
        end = parts[v, 'ครับ'] + parts[v, 'ค่ะ']; nice = parts[v, 'หน่อย']
        for t, cls, lead in [*((q, c, 'ไป') for q, c in KEYS[9:13]), ('กลับบ้าน', 13, None), *((q, c, 'ไป') for q, c in KEYS[14:]), ('ซ้าย', 0, 'เลี้ยว'), ('ขวา', 1, 'เลี้ยว'), ('ตรงไป', 2, None), ('จอดที่นี่', 3, None), ('โรงแรม', 4, 'ไป'), ('ตลาด', 5, 'ไป'), ('ชายหาด', 6, 'ไป'), ('วัด', 7, 'ไป'), ('สนามบิน', 8, 'ไป')]:
            base = parts[v, t]
            for i in range(12 if base else 0):
                a = ([rnd.choice(parts[v, lead])] if lead and parts[v, lead] and i % 4 else []) + [rnd.choice(base)] + ([rnd.choice(nice)] if nice and i % 5 == 0 else []) + ([rnd.choice(end)] if end and i % 2 else [])
                if len(a) > 1: add((cls, v, t + '+', 'joined', join(a, rnd.choice([0, 0, 0, 800, 2400, 4000]))))
        for i in range(40):     # two different orders in one breath, and half-said ones: not an order
            a, b = rnd.sample(['ซ้าย', 'ขวา', 'ตรงไป', 'จอดที่นี่'], 2)
            if i >= 28: a, b = rnd.sample(BARE[4:], 2)
            if parts[v, a] and parts[v, b]: add((OTHER, v, a + b, 'both', join([rnd.choice(parts[v, a]), rnd.choice(parts[v, b])], rnd.choice([800, 2400, 5000]))))
        for w in parts[v, 'เลี้ยว']:      # "เลี้ยว" and then something unclear
            for t in ['ซ้าย', 'ขวา', 'ไป', 'หน่อย']:
                for x in parts[v, t][:2]: add((OTHER, v, 'เลี้ยว-' + t, 'half', join([w, x[:int(len(x) * (.25 if t in ('ซ้าย', 'ขวา') else 1))]], 0 if t != 'หน่อย' else 800)))
        for t in BARE:
            for x in parts[v, t]: add((OTHER, v, t + '-', 'half', trim(x[:int(len(x) * .33)])))
    meta = json.load(open(work + '/en.json', encoding='utf-8'))
    for i, (cls, v, t) in meta.items():
        f = f'{work}/en/{i}.wav'
        if os.path.exists(f): add((OTHER if cls == 'other' else IDS.index(cls), v, t, ('half' if t.startswith('half') else 'english') if cls == 'other' else 'accent', trim(load(f))))
    out.flush(); done = np.memmap(work + '/sound.pcm', np.int16, 'r'); n = len(src)
    for i in range(n):          # orders again, with their tones bent
        cls, v, t, kind = src[i]
        if cls != OTHER and kind in ('course', 'joined'):
            x = done[at[i]:at[i + 1]].astype(np.float32) / 32767
            for q in range(5 if kind == 'course' else 2): add((cls, v, t, 'bent', bend(x, rnd)))
    out.close(); json.dump({'at': at, 'rows': src}, open(work + '/src.json', 'w', encoding='utf-8'), ensure_ascii=False); count(src)


def count(src):
    print(len(src), collections.Counter((s[3], 'x' if s[0] == OTHER else 'o') for s in src)); print(collections.Counter((IDS + ['other'])[s[0]] for s in src)); print(collections.Counter(s[1] for s in src))


def person(x, rnd):
    """the same words by somebody else: a longer or shorter throat, and a deeper or higher voice to go with it, livelier or flatter"""
    import parselmouth
    from parselmouth.praat import call
    k = float(np.exp(rnd.uniform(np.log(.76), np.log(1.26)))); mid = float(np.clip(150 * k ** 2.2 * np.exp(rnd.gauss(0, .22)), 72, 330))
    try: return np.asarray(call(parselmouth.Sound(x.astype(np.float64), R), 'Change gender', 65, 500, k, mid, rnd.uniform(.15, 1.3), rnd.uniform(.8, 1.3)).values[0], np.float32)
    except Exception: return None


# other people for every source: many for the few orders, some for the rest, so that the change itself says nothing
PEOPLE = {'course': 5, 'joined': 2, 'bent': .4, 'accent': 3, 'thai': .45, 'both': .5, 'half': 2, 'english': 2}


def people(work):
    j = json.load(open(work + '/src.json', encoding='utf-8')); src, at = j['rows'], j['at']; n = len(src); rnd = random.Random(8); out = open(work + '/sound.pcm', 'ab'); done = np.memmap(work + '/sound.pcm', np.int16, 'r')
    if any(q[3] == 'person' for q in src): raise SystemExit('already there')
    for i in range(n):
        cls, v, t, kind = src[i]; x = done[at[i]:at[i + 1]].astype(np.float32) / 32767; c = PEOPLE[kind]
        for _ in range(int(c) + (rnd.random() < c % 1)):
            y = person(x, rnd) if len(x) > .15 * R else None
            if y is None or not np.isfinite(y).all(): continue
            y = (np.clip(trim(y)[:3 * R], -1, 1) * 32767).astype(np.int16); out.write(y.tobytes()); src.append((cls, v, t, 'half' if kind == 'half' else 'person')); at.append(at[-1] + len(y))
    out.close(); json.dump({'at': at, 'rows': src}, open(work + '/src.json', 'w', encoding='utf-8'), ensure_ascii=False); count(src)


def sources(work):
    x = np.memmap(work + '/sound.pcm', np.int16, 'r'); j = json.load(open(work + '/src.json', encoding='utf-8'))
    return x, j['at'], j['rows']


# ------------------------------------------------------------------ the street, and the phone
def _filt(kind, f, q=.7):
    w = 2 * np.pi * min(f, R * .49) / R; al = np.sin(w) / 2 / q; c = np.cos(w)
    b = {'lowpass': [(1 - c) / 2, 1 - c, (1 - c) / 2], 'highpass': [(1 + c) / 2, -1 - c, (1 + c) / 2], 'bandpass': [al, 0, -al]}[kind]
    a = [1 + al, -2 * c, 1 - al]
    return np.array(b) / a[0], np.array(a) / a[0]


def filt(x, kind, f, q=.7):
    from scipy.signal import lfilter
    b, a = _filt(kind, f, q); return lfilter(b, a, x).astype(np.float32)


def ride_noise(r, sec):
    """the ride's own sound as sound.ts makes it: engine, wind, wet road, slow bass and broken chords; at a steady or changing speed"""
    n = int(sec * R); t = np.arange(n) / R; v = np.clip(np.interp(t, np.linspace(0, sec, 4), r.uniform(.1, 1, 4)) if r.random() < .6 else np.full(n, r.uniform(.15, 1)), 0, 1)
    f = 38 + (.2 + .8 * v) * 86; ph = np.cumsum(f) / R; saw = lambda p: 2 * (p % 1) - 1
    eng = .32 * saw(ph) + .16 * np.sign(saw(ph * 2.01)) + .6 * (2 * abs(saw(ph * .5)) - 1)
    eng = filt(eng, 'lowpass', 170 + 700 * v.mean(), 1.2); w = r.standard_normal(n).astype(np.float32) * .58
    wind = filt(w, 'bandpass', 260 + 900 * v.mean(), .5) * (.7 + .3 * np.sin(2 * np.pi * r.uniform(.2, .8) * t + r.uniform(0, 6))); wet = filt(w, 'highpass', 3800, .4)
    mus = np.zeros(n); ch = [[45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]][r.integers(4)]; st = 60 / 96 / 4
    for s in range(int(sec / st)):
        i = int(s * st * R); m = min(n - i, int(.5 * R)); q = np.arange(m) / R; hz = lambda k: 440 * 2 ** ((k - 69) / 12)
        if s % 2 == 0: mus[i:i + m] += .34 * saw(hz(ch[0] - 12) * q) * np.exp(-q * 14)
        if s % 16 in (0, 3, 6, 10, 12): mus[i:i + m] += .13 * (2 * abs(saw(hz(ch[1 + s * 7 % 4] + 12) * q)) - 1) * np.exp(-q * 8)
    mus = filt(mus, 'lowpass', 320 + 900 * v.mean(), .8); k = v.mean()
    x = eng * (.05 + .1 * k) * r.uniform(.5, 1.6) + wind * k * k * .3 * r.uniform(.5, 1.6) + wet * (.008 + k * .035) * r.uniform(.5, 1.6) + mus * .24 * r.uniform(0, 1.3)
    if r.random() < .7: x = np.tanh(filt(filt(x, 'highpass', r.uniform(180, 600)), 'lowpass', r.uniform(4000, 7500)) * 6) / 6     # out of a phone's speaker
    return x.astype(np.float32)


_loops = {}


def loop_noise(r, sec, test=False):
    """a random mix of the ride's own sounds (rendered by command `loops`), at random speeds, echoed and filtered at random, so that no
    one version of the mix is learned. A third of the sounds is never fitted on, only tested on."""
    if not _loops:
        for f in glob.glob(os.environ.get('RIDE_LOOPS', '') + '/*.f32'): _loops[os.path.basename(f)[:-4]] = np.fromfile(f, np.float32)
    names = [q for q in sorted(_loops) if (h(q, 3) == 0) == test]; n = int(sec * R); x = np.zeros(n, np.float32); long = [q for q in names if len(_loops[q]) > 2.5 * R]; short = [q for q in names if len(_loops[q]) <= 2.5 * R]
    for q in r.choice(long, min(len(long), int(r.integers(1, 5))), replace=False):
        a = _loops[q]; k = r.uniform(.7, 1.3); i = (np.arange(n) * k + r.uniform(0, len(a))) % (len(a) - 1); y = a[i.astype(int)]; x += y / (np.sqrt((y ** 2).mean()) + 1e-6) * r.uniform(.1, 1)
    for q in r.choice(short, min(len(short), int(r.integers(0, 5)))):     # hits and stabs, again and again, into a long echo
        a = _loops[q]; k = r.uniform(.6, 1.2); y = a[(np.arange(int((len(a) - 1) / k)) * k).astype(int)]; y = y / (np.abs(y).max() + 1e-6) * r.uniform(.3, 2.5); gap = int(r.uniform(.3, 2.2) * R); d = int(r.uniform(.25, .6) * R)
        for t in range(int(r.integers(0, gap)), n, gap):
            for e in range(4):
                o = t + e * d; m = min(n - o, len(y))
                if m > 0: x[o:o + m] += y[:m] * .55 ** e
    t = np.arange(n) / R; beat = 60 / r.uniform(55, 135); x += r.uniform(0, 2) * np.sin(2 * np.pi * r.uniform(38, 75) * t) * np.exp(-((t + r.uniform(0, 2)) % beat) * r.uniform(5, 14)) + r.uniform(0, .3) * ride_noise(r, sec) / .05
    if r.random() < .4: x = filt(x, 'lowpass', r.uniform(500, 5000))
    if r.random() < .7: x = filt(filt(x, 'highpass', r.uniform(180, 600)), 'lowpass', r.uniform(4000, 7500)); x = np.tanh(x / (np.sqrt((x ** 2).mean()) + 1e-6)) 
    return x.astype(np.float32)


def other_noise(r, sec):
    n = int(sec * R); k = r.integers(4); w = r.standard_normal(n)
    if k < 2:       # room, road, fan
        s = np.fft.rfft(w); f = np.arange(len(s)) + 20; x = np.fft.irfft(s / f ** r.uniform(.2, 1), n)
        if r.random() < .5: x *= 1 + .7 * np.sin(np.cumsum(r.uniform(.5, 7, n)) / R * 6)
    elif k == 2:    # real street outside: pulses of traffic, a horn
        x = filt(w, 'lowpass', r.uniform(300, 1500)) * (1.2 + np.sin(2 * np.pi * r.uniform(.1, .6) * np.arange(n) / R)); a = int(r.uniform(0, n * .7)); m = min(n - a, int(r.uniform(.1, .6) * R)); q = np.arange(m) / R
        x[a:a + m] += sum(np.sign(np.sin(2 * np.pi * g * q)) for g in (r.uniform(350, 500), r.uniform(400, 620))) * r.uniform(.02, .3)
    else:           # hum and whine
        t = np.arange(n) / R; x = sum(r.uniform(.1, 1) * np.sin(2 * np.pi * r.uniform(60, 1500) * t + r.uniform(0, 6)) for _ in range(5)) + .3 * w
    return x.astype(np.float32)


def not_speech(r):
    """coughs, breaths, clicks, knocks, hums, claps"""
    k = r.integers(6); n = int(r.uniform(.05, .7) * R); w = r.standard_normal(n).astype(np.float32); t = np.arange(n) / R
    if k == 0:      # cough: one to three bursts through a throat
        out = []
        for _ in range(r.integers(1, 4)):
            m = int(r.uniform(.12, .3) * R); q = np.arange(m) / R; b = r.standard_normal(m) + 1.5 * np.sign(np.sin(2 * np.pi * r.uniform(90, 260) * q)) * (q > .04); y = sum(filt(b, 'bandpass', f * r.uniform(.8, 1.2), 4) * a for f, a in ((600, 1), (1200, .8), (2600, .5))); out += [y * np.exp(-q * r.uniform(8, 18)) * np.minimum(1, q / .008), np.zeros(int(r.uniform(.03, .25) * R))]
        x = np.concatenate(out)
    elif k == 1: x = filt(w, 'bandpass', r.uniform(500, 3500), r.uniform(.4, 2)) * np.sin(np.pi * np.arange(n) / n) ** 2
    elif k == 2:
        x = np.zeros(int(r.uniform(.2, 1) * R))
        for _ in range(r.integers(1, 5)): i = r.integers(0, len(x) - 900); x[i:i + 800] += r.standard_normal(800) * np.exp(-np.arange(800) / r.uniform(15, 250))
    elif k == 3:    # hum, "mmm", "uhh": a voice with no word in it
        f = r.uniform(85, 280) * (1 + .15 * np.sin(2 * np.pi * r.uniform(.3, 2) * t)); s = 2 * (np.cumsum(f) / R % 1) - 1; F = [(300, 1000, 2300), (650, 1100, 2500), (520, 1500, 2500), (480, 850, 2500)][r.integers(4)]; x = sum(filt(s, 'bandpass', g * r.uniform(.85, 1.2), 7) * a for g, a in zip(F, (1, .6, .3))) * np.minimum(1, np.minimum(t, t[-1] - t) / .05)
    elif k == 4: x = np.sin(2 * np.pi * np.cumsum(np.interp(t, [0, t[-1]], r.uniform(400, 2500, 2))) / R)
    else: x = w * np.exp(-t * r.uniform(3, 40))
    return trim(np.asarray(x, np.float32))


def room(x, r):
    from scipy.signal import fftconvolve
    rt = r.uniform(.08, .5); n = int(rt * R); ir = r.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n); ir /= np.sqrt((ir ** 2).sum()); y = fftconvolve(x, ir)[:len(x) + n // 3]; z = np.zeros(len(y), np.float32); z[:len(x)] = x
    return (z + r.uniform(.1, .7) * y).astype(np.float32)


def suppress(x, r):
    """roughly what a phone's noise suppression does: turns quiet cells down, leaves a few holes"""
    from scipy.signal import stft, istft
    _, _, Z = stft(x, R, nperseg=512); a = abs(Z); fl = np.quantile(a, r.uniform(.1, .35), axis=1, keepdims=True); g = np.clip(1 - r.uniform(1, 2.2) * fl / (a + 1e-9), r.uniform(.05, .3), 1); return istft(Z * g, R, nperseg=512)[1].astype(np.float32)[:len(x)]


def stretch_body(x, k):
    """a longer or shorter throat: everything up or down together"""
    n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), filt(x, 'lowpass', 7000 / k) if k > 1.02 else x).astype(np.float32)


def mix(x, noise, snr, r, pre, post):
    x = np.concatenate([np.zeros(pre, np.float32), x, np.zeros(post, np.float32)]); e = np.sqrt((x[pre:len(x) - post or None] ** 2).mean()) + 1e-9
    if noise is None: return x + r.standard_normal(len(x)).astype(np.float32) * e * 10 ** (-r.uniform(35, 60) / 20)
    i = r.integers(0, max(1, len(noise) - len(x))); q = noise[i:i + len(x)]
    if len(q) < len(x): q = np.resize(q, len(x))
    return x + q * (e / (np.sqrt((q ** 2).mean()) + 1e-9)) * 10 ** (-snr / 20)


def alter(x, cls, r, bank):
    x = np.asarray(x, np.float32).copy()
    if len(x) > 2.6 * R: i = r.integers(0, int(len(x) - 2.6 * R)); x = x[i:i + int(2.6 * R)]
    x = stretch_body(x, r.uniform(.82, 1.24))
    if cls in (3, 5, 6, 7, 11) and r.random() < .15:       # a final t let go, the English way
        m = int(r.uniform(.02, .05) * R); x = np.concatenate([x, np.zeros(int(r.uniform(.02, .08) * R), np.float32), filt(r.standard_normal(m), 'highpass', 2500).astype(np.float32) * np.exp(-np.arange(m) / m * 3).astype(np.float32) * .05])
    if r.random() < .15: x = x[int(r.uniform(0, .035) * R):]
    if r.random() < .5: x = room(x, r)
    if r.random() < .5: x = x + r.uniform(-.6, 1.5) * filt(x, 'highpass', r.uniform(800, 3000))
    p = r.random(); noise = None if p < .15 else bank[r.integers(len(bank))]; x = mix(x, noise, r.uniform(-1, 22), r, int(r.uniform(0, .35) * R), int(r.uniform(0, .45) * R))
    if r.random() < .3: x = filt(x, 'highpass', r.uniform(120, 420))
    if r.random() < .3: x = filt(filt(x, 'lowpass', r.uniform(3300, 7000)), 'lowpass', 7000)
    if r.random() < .3: x = suppress(x, r)
    if r.random() < .15: x = np.tanh(x * r.uniform(4, 12))
    return picture(x)


# copies per source: orders are few and precious, other speech is plentiful
COPIES = {'course': 16, 'joined': 5, 'bent': 4, 'accent': 4, 'thai': 1.4, 'both': 4, 'half': 4, 'english': 3, 'person': 0}


def pool(work, k, n):
    x, at, rows = sources(work); r = np.random.default_rng(1000 + k)
    bank = [ride_noise(r, 6) for _ in range(35)] + [loop_noise(r, 6) for _ in range(60)] + [other_noise(r, 6) for _ in range(35)]
    F, L, I, C = [], [], [], []
    q8 = lambda p: np.clip(np.round(p * 40 + 160), 0, 255).astype(np.uint8)
    for i in range(k, len(rows), n):
        cls, v, t, kind = rows[i]; s = x[at[i]:at[i + 1]].astype(np.float32) / 32768
        if len(s) < 800: continue
        c = COPIES[kind] or (4 if cls != OTHER else 1.4)
        for _ in range(int(c) + (r.random() < c % 1)): p = q8(alter(s, cls, r, bank)); F.append(p); L.append(len(p)); I.append(i); C.append(cls)
    for j in range(7000 // n):
        s = not_speech(r) if j % 2 else np.concatenate([b[:int(r.uniform(.3, 2) * R)] for b in [bank[r.integers(len(bank))]]]); p = q8(alter(s, OTHER, r, bank)); F.append(p); L.append(len(p)); I.append(-1); C.append(OTHER)
    np.save(f'{work}/pool{k}.f.npy', np.concatenate(F)); np.savez(f'{work}/pool{k}.idx.npz', l=np.array(L), i=np.array(I), c=np.array(C)); print(k, len(F), np.bincount(C))


# ------------------------------------------------------------------ the network
def net(outs, C=64, words=0):
    import torch, torch.nn as nn, torch.nn.functional as fn
    class Net(nn.Module):
        KS = (7, 9, 11, 11)
        def __init__(s):
            super().__init__(); s.a = nn.Conv1d(BANDS, C, 5, 2, 2); s.an = nn.BatchNorm1d(C)
            s.d = nn.ModuleList(nn.Conv1d(C, C, k, padding=k // 2, groups=C) for k in s.KS); s.p = nn.ModuleList(nn.Conv1d(C, C, 1) for _ in s.KS); s.n = nn.ModuleList(nn.BatchNorm1d(C) for _ in s.KS)
            s.w = nn.Conv1d(C, 1, 1); s.o = nn.Linear(2 * C, outs); s.dr = nn.Dropout(.3); s.words = nn.Linear(2 * C, words) if words else None
        def forward(s, x, m):       # x: batch, bands, frames; m: 1 where there is sound
            m2 = m[:, :, ::2]; x = fn.relu(s.an(s.a(x * m))) * m2
            for d, p, n in zip(s.d, s.p, s.n): x = (x + fn.relu(n(p(d(x) * m2)))) * m2
            a = torch.softmax(s.w(x).masked_fill(m2 == 0, -1e4), 2)
            z = s.dr(torch.cat([(x * a).sum(2), x.masked_fill(m2 == 0, -1e4).amax(2)], 1))
            return (s.o(z), s.words(z)) if s.words and s.training else s.o(z)
    return Net()


def held(fold):
    """who and what is left out: a course voice, an English voice, and a quarter of the other words"""
    if fold == 'all': return lambda row: False
    f = int(fold); v = {COURSE[f], ENGLISH[f % 4]} | ({'ton', 'fah', 'ploy'} if f % 2 else {'lek', 'nok', 'mai', 'bank'})
    return lambda row: row[1] in v or (row[0] == OTHER and row[3] in ('thai', 'english', 'person') and h(row[2], 6) == f)


def merge(work):
    """the parts of the pool as one file that is read from disk as needed, so fitting stays small in memory"""
    parts = [np.load(f, mmap_mode='r') for f in sorted(glob.glob(work + '/pool*.f.npy'))]; out = np.lib.format.open_memmap(work + '/pool.npy', 'w+', np.uint8, (sum(len(q) for q in parts), BANDS)); at = 0
    for q in parts:
        for i in range(0, len(q), 1 << 20): c = q[i:i + (1 << 20)]; out[at:at + len(c)] = c; at += len(c)


def other_speaker(q, g):
    """another mouth and another microphone: the bands slid and stretched, the pace changed, a smooth change of colour"""
    n = len(q); b = np.clip(np.arange(BANDS) * g.uniform(.9, 1.1) + g.uniform(-1.5, 1.5), 0, BANDS - 1.001); i = b.astype(int); f = (b - i).astype(np.float32); q = q[:, i] * (1 - f) + q[:, i + 1] * f
    m = max(12, int(n * g.uniform(.85, 1.18))); t = np.linspace(0, n - 1.001, m); i = t.astype(int); f = (t - i).astype(np.float32)[:, None]; q = q[i] * (1 - f) + q[np.minimum(i + 1, n - 1)] * f
    return q + np.interp(np.arange(BANDS), np.linspace(0, BANDS - 1, 5), g.normal(0, .15, 5)).astype(np.float32)


def fit(work, group, fold, seed, epochs=8):
    import torch, torch.nn.functional as fn
    torch.set_num_threads(5); torch.manual_seed(seed); g = np.random.default_rng(seed)
    P = [np.load(f) for f in sorted(glob.glob(work + '/pool*.idx.npz'))]; F = np.load(work + '/pool.npy', mmap_mode='r'); L = np.concatenate([p['l'] for p in P]).astype(np.int64); I = np.concatenate([p['i'] for p in P]); Y = np.concatenate([p['c'] for p in P]); A = np.concatenate([[0], np.cumsum(L)])[:-1]; names = GROUPS[group]; N = len(names)
    foreign = (Y != OTHER) & ~np.isin(Y, [IDS.index(q) for q in names]); lut = np.array([names.index(q) if q in names else N for q in IDS] + [N]); Y = lut[Y]
    rows = json.load(open(work + '/src.json', encoding='utf-8'))['rows']; out = held(fold); bad = np.array([out(r) for r in rows] + [False]); use = np.where(~bad[I])[0]
    y = Y[use]; cnt = np.bincount(y, minlength=N + 1); w = 1 / cnt[y]
    # every order counts the same; all other speech and noise together as much as half of the orders, a quarter of that the other group's orders
    z = y == N; k = foreign[use]; half = np.array([r[3] == 'half' for r in rows] + [False])[I[use]] & z & ~k; rest = z & ~k & ~half; big = max(4, N / 2)
    w[rest] = .65 * big / rest.sum(); w[half] = .15 * big / half.sum(); w[k] = .2 * big / k.sum(); w /= w.sum()
    # while fitting it must also tell some 900 course words and English words apart, whoever says them: that teaches it sounds, not
    # voices. This second answer is thrown away afterwards.
    said = collections.defaultdict(set)
    for q, r in zip(bad, rows):
        if not q and r[3] in ('thai', 'course', 'english', 'accent'): said[r[2]].add(r[1])
    word = {t: k for k, t in enumerate(sorted(t for t, v in said.items() if len(v) > 2))}; W = np.array([word.get(r[2], -1) if r[3] in ('thai', 'course', 'english', 'accent', 'person', 'bent') else -1 for r in rows] + [-1])
    m = net(N + 1, words=len(word)); print(len(word), 'words'); opt = torch.optim.AdamW(m.parameters(), 3e-3, weight_decay=2e-2); B, steps = 128, 480; sch = torch.optim.lr_scheduler.OneCycleLR(opt, 5e-3, epochs * steps, pct_start=.15); print(sum(p.numel() for p in m.parameters()), len(use), len(I), flush=True)

    def batch(b, soft=False):
        T = int(np.where((Y[b] == N) & soft, np.minimum(L[b], 200), L[b]).max()); X = np.zeros((len(b), T, BANDS), np.float32); M = np.zeros((len(b), 1, T), np.float32)
        for j, i in enumerate(b):
            q = (F[A[i]:A[i] + L[i]].astype(np.float32) - 160) / 40
            if soft and len(q) > 200 and Y[i] == N: k = g.integers(0, len(q) - 200); q = q[k:k + 200]      # a stretch of other talk will do
            if soft: q = other_speaker(q, g)[:T]
            X[j, :len(q)] = q; M[j, 0, :len(q)] = 1
            if soft and g.random() < .3: q = g.integers(0, BANDS - 5); X[j, :, q:q + g.integers(1, 6)] = 0      # hide some bands or a moment now and then
            if soft and g.random() < .2: q = g.integers(0, T - 8); X[j, q:q + g.integers(2, 8)] = 0
        return torch.from_numpy(X).transpose(1, 2), torch.from_numpy(M)
    for e in range(epochs):
        m.train(); tot = ok = 0; pick = g.choice(use, B * steps, p=w).reshape(-1, B * 8)       # sorted by length in eights: less empty room
        order = [q for c in pick for q in np.sort(L[c].astype(np.int64) * 10 ** 7 + c).reshape(8, B)[g.permutation(8)] % 10 ** 7]
        for b in order:
            Z, V = m(*batch(b, True)); t = torch.from_numpy(Y[b]); loss = fn.cross_entropy(Z, t, label_smoothing=.03) + .3 * fn.cross_entropy(V, torch.from_numpy(W[I[b]]), ignore_index=-1); opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 2.); opt.step(); sch.step(); tot += loss.item(); ok += (Z.argmax(1) == t).float().mean().item()
        m.eval(); te = np.where(bad[I])[0]; res = ''
        if len(te) and (e == epochs - 1 or e % 3 == 2):
            te = g.choice(te, min(len(te), 5000), replace=False); te = te[np.argsort(L[te])]
            with torch.no_grad(): pr = np.concatenate([m(*batch(te[q:q + 256])).argmax(1).numpy() for q in range(0, len(te), 256)])
            res = ' '.join(f"{n}:{(pr[Y[te] == c] == c).mean():.3f}" for c, n in enumerate(names + ['other']) if (Y[te] == c).any())
        print(group, fold, seed, e, round(tot / steps, 3), round(ok / steps, 3), res, flush=True)
    m.words = None; torch.save(m.state_dict(), f'{work}/net_{group}_{fold}_{seed}.pt')


def export(work, fold, out, seeds):
    import torch
    groups = []
    for group, ids in GROUPS.items():
        nets = []
        for seed in seeds:
            if not os.path.exists(f'{work}/net_{group}_{fold}_{seed}.pt'): continue
            q = {k: v.numpy() for k, v in torch.load(f'{work}/net_{group}_{fold}_{seed}.pt').items()}; T = []; K = net(2).KS
            def fold_in(w, b, n): k = q[n + '.weight'] / np.sqrt(q[n + '.running_var'] + 1e-5); return w * k.reshape(-1, *[1] * (w.ndim - 1)), (b - q[n + '.running_mean']) * k + q[n + '.bias']
            T.append(fold_in(q['a.weight'], q['a.bias'], 'an'))
            for i in range(len(K)): T += [(q[f'd.{i}.weight'], q[f'd.{i}.bias']), fold_in(q[f'p.{i}.weight'], q[f'p.{i}.bias'], f'n.{i}')]
            T += [(q['w.weight'], q['w.bias']), (q['o.weight'], q['o.bias'])]
            data, scale, bias = [], [], []
            for w, b in T:
                w = w.reshape(w.shape[0], -1); k = np.abs(w).max(1) / 127 + 1e-12; data.append(np.clip(np.round(w / k[:, None]), -127, 127).astype(np.int8).ravel()); scale += [float(f'{v:.4g}') for v in k]; bias += [float(f'{v:.4g}') for v in b]
            nets.append({'w': base64.b64encode(np.concatenate(data).tobytes()).decode(), 's': scale, 'b': bias})
        if nets: groups.append({'ids': ids, 'nets': nets})
    json.dump({'bands': BANDS, 'width': len(q['an.bias']), 'kernels': list(K), 'groups': groups}, open(out, 'w'), separators=(',', ':')); print(out, os.path.getsize(out))


def tests(work, fold):
    """a microphone's view of the left-out voices: road noise, then somebody says something, then road noise"""
    x, at, rows = sources(work); out = held(fold); r = np.random.default_rng(77 + int(fold)); bank = [ride_noise(r, 8) for _ in range(25)]; song = [loop_noise(r, 8, True) for _ in range(40)]; J, n = [], 0; out_f = open(f'{work}/test_{fold}.pcm', 'wb')
    pick = [i for i, w in enumerate(rows) if out(w)]; rnd = random.Random(int(fold)); rnd.shuffle(pick); cap = collections.Counter(); todo = []
    lim = {'thai': 200, 'english': 70, 'both': 24, 'half': 60, 'bent': 110, 'joined': 80, 'accent': 230, 'person': 0}
    for i in pick:
        k = rows[i][3]; cap[k] += 1
        if cap[k] <= lim.get(k, 1e9): todo += [(i, c) for c in range(2 if k == 'course' else 1)]
    todo += [(-1, c) for c in range(50)] + [(-2, c) for c in range(40)]
    for i, c in todo:
        cls, v, t, kind = rows[i] if i >= 0 else (OTHER, '', '', 'cough' if i == -1 else 'nothing')
        s = x[at[i]:at[i + 1]].astype(np.float32) / 32768 if i >= 0 else not_speech(r) if i == -1 else np.zeros(R // 2, np.float32)
        if len(s) > 3 * R: s = s[:3 * R]
        if c and i >= 0: s = stretch_body(s, r.uniform(.92, 1.09))
        if r.random() < .3: s = room(s, r)
        q0 = bank[r.integers(len(bank))]; pre, post = int(r.uniform(1, 2) * R), int(1.1 * R)
        for cond, snr in (('quiet', None), ('10dB', 10), ('5dB', 5), ('song', 8)):
            q = song[(n // 160) % len(song)] if cond == 'song' else q0
            if i == -2: y = mix(np.zeros(R // 2, np.float32) + 1e-3 * r.standard_normal(R // 2).astype(np.float32), None if snr is None else q, -10 if snr == 5 else -6, r, pre, post); y = y * .05 / (np.sqrt((y ** 2).mean()) + 1e-9) * (.02 if snr is None else 1)
            else: y = mix(s, None if snr is None else q, snr, r, pre, post)
            y = np.clip(y * .6 / max(.6, abs(y).max()), -1, 1); out_f.write((y * 32767).astype(np.int16).tobytes()); J.append([cls, v, t, kind, cond, n, len(y), pre, pre + len(s)]); n += len(y)
    out_f.close(); json.dump(J, open(f'{work}/test_{fold}.json', 'w', encoding='utf-8'), ensure_ascii=False); print(fold, len(J), round(n / R / 60, 1), 'minutes', collections.Counter(j[3] for j in J if j[4] == 'quiet'))


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'speak': speak(a[1])
    elif a[0] == 'gather': gather(a[1])
    elif a[0] == 'people': people(a[1])
    elif a[0] == 'pool': pool(a[1], int(a[2]), int(a[3]))
    elif a[0] == 'merge': merge(a[1])
    elif a[0] == 'fit': fit(a[1], a[2], a[3], int(a[4]), *(int(q) for q in a[5:]))
    elif a[0] == 'export': export(a[1], a[2], a[3], a[4:])
    elif a[0] == 'tests': tests(a[1], a[2])
