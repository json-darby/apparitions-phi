// The two nights on the screen: who is speaking, what they say, what you say back, the montages and the photo.
// The rules are run.ts, the picture behind is whatever the ride gives us (World). As with a visit, every box keeps one
// size, so nothing moves while you read; and nothing here is timed except a montage, which can be tapped past.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../app/context';
import { FitText } from '../../ui/FitText';
import { ThaiLine } from '../../ui/ThaiLine';
import { SaidRoman, SaidThai } from '../../screens/learn/parts/Said';
import type { Stage } from '../stage';
import { word, type Say } from '../words';
import { answer, glow, here, nameOf, offered, on, put, STORY, type Kept, type Reply, type SceneOf, type Shot, type Step, type Who } from './run';
import './story.css';

/** what the city does for the story */
export interface World {
  /** dark, somewhere else, light again */ go(scene: SceneOf): void;
  /** one steady picture of a montage */ shot(s: Shot): void;
  /** whoever is speaking turns to you; null and nobody is */ who(w: Who | null, feel?: string): void;
  /** a recording, where the course has one */ utter(s: Say): Promise<void>;
  /** how soft the picture is, 0..1 */ glow(v: number): void;
  /** keep the picture on the screen now, as a small image */ photo(id: string): void;
  met(item: string): boolean; learn(item: string): void;
}

const JOB: Partial<Record<Who, string>> = { driver: 'Tuk-tuk driver', waiter: 'Waiter', desk: 'Front desk', cab: 'Taxi driver', till: 'Shop' };

export function StoryPanel({ world, kept, save, stage, leave, done }: { world: World; kept: Kept; save: (k: Kept) => void; stage: Stage; leave: () => void; done: () => void }) {
  const { content, settings } = useApp(), c = kept.choice, h = here(kept), sex = settings.identity === 'f' ? 'f' : 'm';
  const [en, setEn] = useState(false), [note, setNote] = useState<{ text: string; good: boolean; then?: Kept } | null>(null), [wrong, setWrong] = useState<Reply[]>([]);
  /** what was said last stays up while you answer it */ const last = useRef<Step | null>(null);
  const scene = h?.scene, step = h?.step;
  // words you haven't met come first, each on its own card, before the scene that needs them
  const [cards, setCards] = useState<string[]>([]), told = useRef('');
  useEffect(() => { if (!scene) { done(); return; } if (told.current === scene.id) return; told.current = scene.id; last.current = null; world.go(scene); setCards(scene.words.filter((w) => !world.met(w) && (w in STORY.own || content.items.some((i) => i.id === w)))); }, [scene]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { world.glow(glow(kept)); if (!step || cards.length) return; setEn(false); setWrong([]); if (step.do === 'say') { last.current = step; world.who(step.who ?? null, step.feel); } else if (step.do === 'tell') { last.current = null; world.who(null); } else if (step.do === 'photo') world.photo(step.id!); }, [step, cards.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = useCallback(() => { if (note?.then) { const k = note.then; setNote(null); save(k); return; } save(on(kept)); }, [kept, note, save]);
  const said = useMemo(() => new Map(content.items.map((i) => [i.thai, i.id])), [content]);
  const choose = (o: Reply) => {
    if (note?.then) return; const a = answer(kept, o), id = o.thai && said.get(o.thai.replace(/\{[kq]\}/g, '')); if (id) void world.utter(word(content, id, sex));
    const fill = (s: string) => put(s, 'you', c, 'en');
    if (!a.fits) { setWrong((w) => [...w, o]); setNote({ text: fill(a.note ?? 'Not quite.'), good: false }); return; }
    if (a.note) setNote({ text: fill(a.note), good: true, then: a.kept }); else { setNote(null); save(a.kept); }
  };
  const replies = useMemo(() => (step?.do === 'ask' ? offered(step, kept) : []), [step, kept]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !step || cards.length) return; const n = Number(e.key); if (step.do === 'ask' && !note?.then) { if (n >= 1 && n <= replies.length && !wrong.includes(replies[n - 1])) { e.preventDefault(); choose(replies[n - 1]); } } else if (e.key === 'Enter' && step.do !== 'montage' && !(e.target as Element).closest?.('button')) next(); if (e.key === 'g') setEn((v) => !v); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  if (!scene || !step) return null;
  const below = (stage.shape !== 'wide' && stage.w <= stage.h) || undefined, head = <div className="nr-vhead"><p className="nr-tag">{scene.night < 3 ? `Night ${scene.night === 1 ? 'one' : 'two'}` : 'The morning'} · {scene.title}</p><button className="nr-ghost" onClick={leave}>Leave</button></div>;

  if (cards.length) { const it = content.items.find((i) => i.id === cards[0]), own = STORY.own[cards[0]]; return <div className="nr-panel nr-visit nr-story" data-below={below} data-step="word">
    {head}<p className="nr-tag">{cards.length > 1 ? `You’ll need these. ${cards.length} to go` : 'You’ll need this'}</p>
    <button className="nr-card" onClick={() => { if (it) void world.utter(word(content, it.id, sex)); }} aria-label={it ? `Hear ${it.en}` : own.en}><span className="nr-line big"><FitText as="b" lang="th" min={22}>{it ? <SaidThai it={it} /> : own.thai}</FitText><i>{it ? <SaidRoman it={it} /> : own.roman}</i><small>{it ? it.en : own.en}</small></span></button>
    <div className="nr-row"><button className="nr-go" onClick={() => { world.learn(cards[0]); setCards(cards.slice(1)); }}>{cards.length > 1 ? 'Next' : 'Go on'}</button></div>
  </div>; }
  if (step.do === 'montage') return <Montage key={step.id} shots={STORY.montage[step.id!]} world={world} tame={!c.adult || c.friends || kept.flags.includes('home')} done={next} />;

  const q = step.do === 'say' ? step : step.do === 'ask' ? last.current : null, who = q?.who, name = who ? nameOf(who, c)[0] || JOB[who] : '', met = who !== 'shy' && who !== 'bold' ? true : who === 'shy' ? kept.scene > 1 || (scene.id === 'walk' && kept.step > 1) : !['meet'].includes(scene.id);
  // a line too fast to catch has no words on the screen: that is the point of it, and the phone brings it back
  const lost = !!q?.fast, sure = !!q?.thai && !q.hide;
  return <div className="nr-panel nr-visit nr-story" data-below={below} data-step={step.do}>
    {head}
    {step.do === 'tell' && <p className="nr-tell">{put(step.en!, 'you', c, 'en')}</p>}
    {step.do === 'photo' && <p className="nr-tell">Got it. It’s on your phone.</p>}
    {q && <div className="nr-said">
      <div className="nr-vhead"><p className="nr-who">{met ? name : 'Somebody'}</p>{sure && <button className="nr-ghost" aria-pressed={en} aria-label="English" onClick={() => setEn((v) => !v)}>EN</button>}</div>
      {lost ? <p className="nr-tell">Fast, warm and far too quick. You don’t catch a word of it.</p>
        : q.thai ? <div className="nr-vline" data-loud={q.loud || undefined}><FitText as="b" lang="th" min={18} valign="bottom"><ThaiLine thai={put(q.thai, who!, c, 'thai')} /></FitText><FitText as="span" className="rom" min={11}>{put(q.roman!, who!, c, 'roman')}</FitText><FitText as="span" className={`eng ${en && sure ? '' : 'off'}`} min={11}>{put(q.en!, who!, c, 'en')}</FitText></div>
          : <p className="nr-tell">“{put(q.en!, who!, c, 'en')}”</p>}
    </div>}
    {step.do === 'ask' && <><p className="nr-want" data-bad={(note && !note.good) || undefined} aria-live="polite">{note?.text ?? put(step.want!, 'you', c, 'en')}</p>
      <div className="nr-sreps" data-en={en || undefined} role="group" aria-label="Your reply">{replies.map((o, i) => <button key={i} className="nr-reply" data-off={(!!note?.then) || undefined} disabled={wrong.includes(o) || !!note?.then} onClick={() => choose(o)}>
        {o.thai ? <><b lang="th"><ThaiLine thai={put(o.thai, 'you', c, 'thai')} /></b><span className="rom">{put(o.roman!, 'you', c, 'roman')}</span><span className={`eng ${en || !!o.hint ? '' : 'off'}`}>{put(o.en, 'you', c, 'en')}{o.hint ? ` · ${o.hint}` : ''}</span></> : <b>{put(o.en, 'you', c, 'en')}</b>}
      </button>)}</div></>}
    {(step.do !== 'ask' || note?.then) && <div className="nr-row"><button className="nr-go" onClick={next}>Go on</button></div>}
  </div>;
}

/** Steady shots, one word on each. It plays by itself; a tap goes to the next, and Skip goes past it all */
export function Montage({ shots, world, tame, done }: { shots: Shot[]; world: World; tame: boolean; done: () => void }) {
  const { content } = useApp(), list = shots, [i, setI] = useState(0), s = list[i], end = useRef(done); end.current = done;
  useEffect(() => { if (!s) { end.current(); return; } world.who(null); world.shot(s); if (s.photo) world.photo(s.photo); const t = setTimeout(() => setI((n) => n + 1), s.s * 1000); return () => clearTimeout(t); }, [s, world]);
  if (!s) return null; const it = content.items.find((q) => q.id === s.word);
  return <div className="nr-montage" onClick={() => setI((n) => n + 1)}>
    <button className="nr-ghost" onClick={(e) => { e.stopPropagation(); setI(list.length); }}>Skip</button>
    {it && <p key={i} className="nr-mword"><b lang="th">{it.thai}</b><i><SaidRoman it={{ ...it, polite: undefined }} /></i><small>{tame && s.tame ? s.tame : s.see}</small></p>}
  </div>;
}
