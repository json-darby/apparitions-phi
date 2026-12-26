"""What cannot be heard is measured: loudness, tone balance, layers, clicks, repeats, and the notes against the chords.

    python check.py <folder from render.mjs> <song id> [--mp3 out.mp3]
"""
import json, subprocess, sys, os
import numpy as np
from scipy import signal
SR = 48000
LAYERS = ['kick', 'heart', 'sub', 'tops', 'perc', 'stab', 'air']
TUNE = 'stab'
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
nm = lambda m: f"{NAMES[m % 12]}{m // 12 - 1}"
FF = __import__("imageio_ffmpeg").get_ffmpeg_exe()

def kweight(x):
    b1 = [1.53512485958697, -2.69169618940638, 1.19839281085285]; a1 = [1, -1.69065929318241, 0.73248077421585]
    b2 = [1.0, -2.0, 1.0]; a2 = [1, -1.99004745483398, 0.99007225036621]
    return signal.lfilter(b2, a2, signal.lfilter(b1, a1, x, axis=0), axis=0)
def blocks(x, win=0.4, hop=0.1):
    k = kweight(x); c = np.vstack([np.zeros((1, 2)), np.cumsum(k.astype(np.float64) ** 2, axis=0)]); w, h = int(win * SR), int(hop * SR); i = np.arange(0, max(1, len(x) - w), h); return ((c[np.minimum(i + w, len(x))] - c[i]) / w).sum(axis=1)
def lufs(x):
    z = blocks(x); l = -0.691 + 10 * np.log10(z + 1e-12); z = z[l > -70]
    if not len(z): return -99.0
    r = -0.691 + 10 * np.log10(z.mean()) - 10; z2 = z[-0.691 + 10 * np.log10(z) > r]; return float(-0.691 + 10 * np.log10(z2.mean()))
def lra(x):
    z = blocks(x, 3, 1); l = -0.691 + 10 * np.log10(z + 1e-12); l = l[l > -70]; g = 10 * np.log10(np.mean(10 ** (l / 10))) - 20; l = l[l > g]; return float(np.percentile(l, 95) - np.percentile(l, 10))
def truepeak(x):
    p = 0; top = np.abs(x).max(axis=1); big = np.where(top > top.max() * 0.7)[0]; x = np.concatenate([x[max(0, i - 32):i + 32] for i in big[np.r_[True, np.diff(big) > 32]]][:4000]) if len(big) else x
    for i in range(0, len(x), SR * 10): p = max(p, np.abs(signal.resample_poly(x[i:i + SR * 10], 4, 1, axis=0)).max())
    return 20 * np.log10(p + 1e-9)
BANDS = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
def octaves(x):
    f, p = signal.welch(x.mean(axis=1), SR, nperseg=16384); o = [10 * np.log10(p[(f >= c / 2 ** .5) & (f < c * 2 ** .5)].sum() + 1e-14) for c in BANDS]; return np.array(o) - max(o)
AIM = np.array([-9, 0, -1, -4, -6, -8, -11, -14, -18, -26])
def limit(x, ceil=10 ** (-2 / 20), look=0.004, rel=0.12):
    a = np.abs(signal.resample_poly(x, 2, 1, axis=0)).max(axis=1); a = np.maximum(a[0::2], a[1::2])[:len(x)]; need = np.minimum(1, ceil / np.maximum(a, 1e-9)); w = int(look * SR)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = minimum_filter1d(need, 2 * w + 1); k = np.exp(-1 / (rel * SR)); step = 16; gg = g[::step].copy(); kk = k ** step
    for i in range(1, len(gg)): gg[i] = min(gg[i], 1 - (1 - gg[i - 1]) * kk)
    g = np.minimum(g, np.interp(np.arange(len(x)), np.arange(len(gg)) * step, gg)); g = np.minimum(uniform_filter1d(g, w), 1); return x * g[:, None], float(20 * np.log10(g.min()))
def clicks(x):
    """a click is a jump far bigger than anything its own neighbourhood does, with nothing happening around it"""
    m = x.mean(axis=1); h = signal.sosfilt(signal.butter(4, 9000, 'hp', fs=SR, output='sos'), m); a = np.abs(h); w = int(0.002 * SR); e = np.sqrt(signal.fftconvolve(h * h, np.ones(int(0.05 * SR)) / int(0.05 * SR), 'same') + 1e-12); short = np.sqrt(signal.fftconvolve(h * h, np.ones(9) / 9, 'same') + 1e-12); r = short / e; i = np.where((r > 13) & (a > 0.004))[0]; out = []
    for j in i:
        if not out or j - out[-1] > w * 10: out.append(j)
    return [round(float(j) / SR, 2) for j in out]

def end_of(x):
    """where the last of the sound has died, 50 dB under the song, and a breath after it"""
    w = int(0.05 * SR); e = np.sqrt((x[:len(x) // w * w] ** 2).sum(axis=1).reshape(-1, w).mean(axis=1)); on = np.where(20 * np.log10(e + 1e-9) > 20 * np.log10(np.sqrt((x ** 2).sum(axis=1).mean())) - 50)[0]; return min(len(x), (on[-1] + 1) * w + int(0.3 * SR))
SPEAKER = signal.butter(4, 250, 'hp', fs=SR, output='sos')
def share(x):
    f, p = signal.welch(x.mean(axis=1), SR, nperseg=8192); t = p.sum(); return [100 * p[(f >= a) & (f < b)].sum() / t for a, b in ((0, 200), (200, 2000), (2000, 24000))]
def phone(S, mix):
    """a phone has nothing under 250 Hz: does the tune still stand up, and is the beat still there?"""
    y = signal.sosfilt(SPEAKER, mix, axis=0); L = {l: signal.sosfilt(SPEAKER, S[l], axis=0) for l in LAYERS}; I = lufs(y); a, b, c = share(mix); band = signal.butter(2, [500, 4000], 'bp', fs=SR, output='sos'); le = signal.sosfilt(band, S[TUNE], axis=0); re = signal.sosfilt(band, mix - S[TUNE], axis=0); w = int(SR * 0.5); n = len(mix) // w; q = lambda z: 10 * np.log10((z[:n * w] ** 2).sum(axis=1).reshape(n, w).mean(axis=1) + 1e-12); u, v = q(le), q(re); on = u > u.max() - 14
    print(f'energy  {a:.0f}% under 200 Hz, {b:.0f}% to 2 kHz, {c:.1f}% above'); print(f"phone   {I:.1f} LUFS through a small speaker ({I - lufs(mix):+.1f}); layers against that whole: " + '  '.join(f'{l} {lufs(L[l]) - I:+.0f}' for l in LAYERS)); print(f'phone   the chord against everything else, 500 Hz to 4 kHz, while it plays: median {np.median((u - v)[on]):+.1f} dB, worst tenth {np.percentile((u - v)[on], 10):+.1f} dB')

def picture(mix, S, J, bar, out):
    """the whole song to look at: every pitch against time, the loudness of each layer, and the parts marked"""
    from PIL import Image, ImageDraw
    W, H = 1600, 560; m = mix.mean(axis=1); f, t, z = signal.stft(m, SR, nperseg=8192, noverlap=8192 - max(2048, min(8000, len(m) // W))); p = 20 * np.log10(np.abs(z) + 1e-7); y = np.geomspace(30, 16000, H)[::-1]; k = np.clip(np.searchsorted(f, y), 1, len(f) - 1); g = np.clip((p[k] + 100 + 3 * np.log2(y / 1000)[:, None]) / 72, 0, 1); im = Image.fromarray((g * 255).astype(np.uint8)).resize((W, H)); full = Image.new('RGB', (W, H + 30 * len(LAYERS) + 20), (8, 8, 10)); full.paste(im.convert('RGB'), (0, 0)); dr = ImageDraw.Draw(full); T = len(mix) / SR
    for q, l in enumerate(LAYERS):
        e = S[l]; n = len(e) // W; r = 20 * np.log10(np.sqrt((e[:n * W] ** 2).sum(axis=1).reshape(W, n).mean(axis=1)) + 1e-6); base = H + 30 * (q + 1) - 2
        for i in range(W): dr.line([(i, base), (i, base - max(0, (r[i] + 60) * 26 / 50))], fill=(120, 170, 220))
        dr.text((4, base - 26), l, fill=(255, 220, 120))
    b = 0
    for name, n in J['form']: xx = int(b * bar / T * W); dr.line([(xx, 0), (xx, H + 30 * len(LAYERS))], fill=(255, 90, 60)); dr.text((xx + 4, 4), name, fill=(255, 230, 120)); b += n
    for v in (50, 100, 200, 500, 1000, 2000, 5000, 10000): yy = int(np.argmin(np.abs(y - v))); dr.text((W - 40, yy - 6), str(v), fill=(140, 255, 160))
    full.save(out)
def main():
    d, sid = sys.argv[1], sys.argv[2]; J = json.load(open(f'{d}/{sid}.json', encoding='utf8')); rd = lambda q: np.fromfile(f'{d}/{sid}.{q}.s16', dtype=np.int16).reshape(-1, 2).astype(np.float32) / 32767 * 2; mix = rd('mix'); bar = J['barLen']; cut = end_of(mix); mix = mix[:cut]; S = {l: np.repeat(rd(l), 2, axis=0)[:cut] for l in LAYERS}
    print(f"== {sid}  {J['title']['thai']} / {J['title']['en']}  {J['bpm']} bpm, {len(mix) / SR:.1f} s")
    I = lufs(mix); tp = truepeak(mix); print(f"loudness {I:.1f} LUFS, range {lra(mix):.1f} LU, true peak {tp:.1f} dBTP, crest {tp - I:.1f}")
    print('layers  ' + '  '.join(f'{l} {lufs(S[l]):.1f}' for l in LAYERS))
    o = octaves(mix); print('octaves ' + '  '.join(f'{b}:{v:.0f}({v - a:+.0f})' for b, v, a in zip(BANDS, o, AIM)))
    c = np.corrcoef(mix[:, 0], mix[:, 1])[0, 1]; lo = signal.sosfilt(signal.butter(4, 120, 'lp', fs=SR, output='sos'), mix, axis=0); print(f'stereo  whole {c:.2f}, below 120 Hz {np.corrcoef(lo[:, 0], lo[:, 1])[0, 1]:.2f}; mono sum loses {20 * np.log10(np.sqrt((mix ** 2).mean()) / (np.sqrt((mix.mean(axis=1) ** 2).mean()) + 1e-9)):.1f} dB; dc {mix.mean():.5f}')
    phone(S, mix)
    t = 0; row = []
    for name, n in J['form']: seg = mix[int(t * bar * SR):int((t + n) * bar * SR)]; row.append(f'{name} {t * bar:.0f}s {lufs(seg):.1f}'); t += n
    print('parts   ' + ' | '.join(row)); q = clicks(mix); print(f'clicks  {len(q)} {q[:12]}')
    # every bar as pitch classes and tone: which parts repeat, which differ
    F, T, Z = signal.stft(mix.mean(axis=1)[:int(J['bars'] * bar * SR)], SR, nperseg=8192, noverlap=4096); P = np.abs(Z) ** 2; ok = (F > 55) & (F < 2000); pc = (np.round(12 * np.log2(np.maximum(F, 1) / 440)) + 69).astype(int) % 12; C = np.array([P[ok & (pc == k)].sum(axis=0) for k in range(12)]); E = np.array([P[(F >= b / 1.414) & (F < b * 1.414)].sum(axis=0) for b in BANDS]); nb = J['bars']; idx = np.minimum((T / bar).astype(int), nb - 1); feat = []
    for b in range(nb):
        k = idx == b; v = C[:, k].sum(axis=1); v = v / (np.linalg.norm(v) + 1e-9); e = 10 * np.log10(E[:, k].mean(axis=1) + 1e-9); feat.append((v, e))
    t = 0; secs = []
    for name, n in J['form']: secs.append((name, np.mean([feat[b][0] for b in range(t, t + n)], axis=0), np.mean([feat[b][1] for b in range(t, t + n)], axis=0))); t += n
    if '--long' in sys.argv: print('parts differ by (dB across the octaves):')
    names = [s[0][:8] for s in secs]; '--long' in sys.argv and print('          ' + ' '.join(f'{x:>8}' for x in names))
    near = min(((np.sqrt(np.mean((np.clip(a[2], -60, 99) - np.clip(b[2], -60, 99)) ** 2)), a[0], b[0]) for i, a in enumerate(secs) for b in secs[:i]), key=lambda x: x[0]); print(f'parts nearest to each other: {near[1]} and {near[2]}, {near[0]:.1f} dB apart')
    for a in secs if '--long' in sys.argv else []: print(f'{a[0][:9]:>9} ' + ' '.join(f"{np.sqrt(np.mean((np.clip(a[2], -60, 99) - np.clip(b[2], -60, 99)) ** 2)):8.1f}" for b in secs))
    notes(J)
    if '--png' in sys.argv: picture(mix, S, J, bar, sys.argv[sys.argv.index('--png') + 1])
    if '--mp3' in sys.argv:
        out = sys.argv[sys.argv.index('--mp3') + 1]; y = mix * 10 ** ((-14 - I) / 20); y, gr = limit(y); n = len(y); f = int(0.3 * SR); y[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5; raw = out + '.s16'; (np.clip(y, -1, 1) * 32767).astype(np.int16).tofile(raw); ti = J['title']
        subprocess.run([FF, '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', raw, '-c:a', 'libmp3lame', '-b:a', '256k', '-metadata', f"title={ti['thai']} ({ti['en']})", '-metadata', 'artist=Apparitions: Phi', '-metadata', 'album=Night ride radio', out], check=True); os.remove(raw)
        z = subprocess.run([FF, '-loglevel', 'error', '-i', out, '-f', 's16le', '-ar', str(SR), '-ac', '2', '-'], capture_output=True, check=True).stdout; z = np.frombuffer(z, dtype=np.int16).reshape(-1, 2) / 32767; print(f'mp3     {len(z) / SR:.1f} s, {lufs(z):.1f} LUFS, {truepeak(z):.1f} dBTP, limiter at most {gr:.1f} dB, {os.path.getsize(out) / 1e6:.1f} MB')

def notes(J):
    ink = J['ink']; beats = J['beats']; form = []; t = 0
    for name, n in J['form']: form += [name] * n
    har = [q for q in ink if q['layer'] in ('stab', 'air')]; mel = [q for q in ink if q['layer'] in ('sub', 'perc')]; pcs = {}
    for q in ink: pcs[q['m'] % 12] = pcs.get(q['m'] % 12, 0) + q['len']
    tot = sum(pcs.values()); print('notes used ' + ' '.join(f'{NAMES[k]} {v / tot * 100:.0f}%' for k, v in sorted(pcs.items(), key=lambda x: -x[1]))); bad = {}
    for q in mel:
        if q['len'] < 0.95: continue
        for h in har:
            a, b = max(q['at'], h['at']), min(q['at'] + q['len'], h['at'] + h['len'])
            if b - a < 0.9 or h['m'] == q['m']: continue
            iv = q['m'] - h['m']
            if iv in (1, 13, 25, -1): bad.setdefault((nm(q['m']), nm(h['m']), form[min(len(form) - 1, int(q['at'] // beats))]), []).append(int(q['at'] // beats))
    print('held clashes (a semitone or minor ninth over a chord note for a beat or more): ' + ('none' if not bad else '; '.join(f'{k[0]} over {k[1]} in {k[2]} bars {sorted(set(v))[:6]}' for k, v in bad.items())))
    m = [q['m'] for q in mel if q['layer'] == 'sub']
    if m: st = np.abs(np.diff(m)); print(f'sub: {nm(min(m))} to {nm(max(m))}, steps of a second or less {np.mean(st <= 2) * 100:.0f}%, leaps over an octave {np.sum(st > 12)}, {len(m)} notes')
if __name__ == '__main__': main()
