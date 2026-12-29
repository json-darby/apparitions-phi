// The story's screens over a plain dark ground, for looking at them without the city. Development only.
import { useEffect, useState } from 'react';
import { useApp } from '../../app/context';
import { stageOf } from '../stage';
import '../night.css';
import { Meet } from './Meet';
import { Phone } from './Phone';
import { begin, STORY, type Kept } from './run';
import { StoryPanel, type World } from './Story';

/** each address is a fresh start */
export default function Preview() { const [h, set] = useState(location.hash); useEffect(() => { const f = () => set(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []); return <One key={h} hash={h} />; }
function One({ hash }: { hash: string }) {
  const q = new URLSearchParams(hash.split('?')[1] ?? ''), num = (k: string) => Number(q.get(k) ?? 0);
  const { settings } = useApp(), you = settings.identity === 'f' ? 'f' : 'm', [, turn] = useState(0), stage = stageOf(innerWidth, innerHeight, false);
  const scene = q.get('scene') ? STORY.scenes.findIndex((s) => s.id === q.get('scene')) : 0;
  const [kept, save] = useState<Kept>(() => ({ ...begin({ meet: q.get('meet') === 'm' ? 'm' : 'f', friends: q.has('friends'), adult: q.has('adult'), you, name: 'Sam' }), scene, step: num('step'), flags: (q.get('flags') ?? '').split(',').filter(Boolean), ...(q.has('ended') ? { ended: Date.now() - num('ended') * 864e5, sent: q.has('sent') ? { 'p-us': 0, 'p-shy': 0, 'p-call': 0 } : {} } : {}) }));
  const [world] = useState<World>(() => { const met = new Set<string>(); return { go() {}, shot() {}, who() {}, utter: async () => {}, glow() {}, photo() {}, met: (i) => !q.has('cards') || met.has(i), learn: (i) => void met.add(i) }; });
  useEffect(() => { const f = () => turn((n) => n + 1); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return <div className="nr"><div className="nr-stage visit" data-shape={stage.shape} data-turn={0} style={{ width: stage.w, height: stage.h, ['--u' as string]: `${stage.w / 100}px`, background: 'linear-gradient(180deg, #2a1713, #0b0809 60%)' }}>
    {q.has('ended') ? <Phone kept={kept} save={save} photo={() => undefined} close={() => {}} /> : q.has('who') ? <Meet you={you} name="Sam" adult={false} go={() => {}} back={() => {}} /> : <StoryPanel world={world} kept={kept} save={save} stage={stage} leave={() => {}} done={() => {}} />}
  </div></div>;
}
