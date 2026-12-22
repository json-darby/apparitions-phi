// The phrasebook without a signal. The app itself is kept on the device, but a clip is only kept once it has been
// fetched, so opening /trip online quietly saves the clips it uses: the learner's own form and voice, nothing else.

import { useEffect, useState } from 'react';
import { AUDIO_CACHE, AudioSound, clipsPlayable } from '../../audio/AudioSound';
import type { PlayRequest, SoundService } from '../../audio/sound';
import type { Content } from '../../content/repo';

/** Every clip these phrases play, normal and slow, each once. */
export function clipUrls(content: Content, sound: SoundService, reqs: PlayRequest[]): string[] {
  if (!(sound instanceof AudioSound)) return [];
  const out = new Set<string>();
  for (const req of reqs) {
    const audio = req.ref?.startsWith('item:') ? content.item(req.ref)?.media?.audio : content.lines.get(req.ref?.slice(5) ?? '')?.audio;
    if (!audio) continue;
    for (const speed of ['normal', 'slow'] as const) {
      const clip = sound.pickClip({ audio, pitch: null, texts: new Set() }, { ...req, speed });
      if (clip) out.add(clip.url);
    }
  }
  return [...out];
}

export type Saved = { state: 'off' | 'saving' | 'ready' | 'waiting' | 'saver'; have: number; total: number };

const saver = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const AT_ONCE = 2;

/** Saves the clips while the phrasebook is open, two at a time, into the cache the app already plays from. */
export function useSavedClips(urls: string[], on: boolean): Saved & { save: () => void } {
  const [s, set] = useState<Saved>({ state: 'off', have: 0, total: urls.length });
  // asked for by hand: a tap on Save goes ahead on data saver, and tries again after a failure
  const [asked, ask] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const f = () => setOnline(navigator.onLine);
    window.addEventListener('online', f);
    window.addEventListener('offline', f);
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
  }, []);
  useEffect(() => {
    if (!on || !urls.length || typeof caches === 'undefined' || !clipsPlayable()) { set({ state: 'off', have: 0, total: urls.length }); return; }
    const stop = new AbortController();
    const total = urls.length;
    const put = (state: Saved['state'], have: number) => { if (!stop.signal.aborted) set({ state, have, total }); };
    void (async () => {
      const cache = await caches.open(AUDIO_CACHE);
      const kept = new Set((await cache.keys()).map((r) => r.url));
      const todo = urls.filter((u) => !kept.has(u));
      let have = total - todo.length;
      if (!todo.length) return put('ready', have);
      if (!online) return put('waiting', have);
      if (saver() && !asked) return put('saver', have);
      put('saving', have);
      const worker = async () => {
        for (let u = todo.shift(); u && !stop.signal.aborted; u = todo.shift()) {
          try {
            const res = await fetch(u, { signal: stop.signal });
            if (!res.ok) continue;
            await cache.put(u, res);
            put('saving', ++have);
          } catch { /* left out of the count, so the line below says so */ }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
      put(have === total ? 'ready' : 'waiting', have);
    })().catch(() => put('waiting', 0));
    return () => stop.abort();
  }, [urls, on, online, asked]);
  return { ...s, save: () => ask((n) => n + 1) };
}
