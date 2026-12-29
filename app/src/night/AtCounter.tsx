// Across the counter: they ask, you answer, all of it in Thai, from hello to goodbye. What is asked and what can be said is
// exchange.ts and counter.ts. Every box here has one size from start to end, so that nothing moves as you talk.
import { useEffect, useMemo, useRef, useState } from 'react';
import { FitText } from '../ui/FitText';
import { ThaiLine } from '../ui/ThaiLine';
import { got, HELP, orders, replies, ROWS, type Reply } from './counter';
import { begin, by, follow, type Answer, type Line, type Order, type Shop } from './exchange';
import type { Stage } from './stage';
import './counter.css';

export interface CounterProps {
  shop: Shop; stage: Stage; /** who is behind it */ name: string; them: 'm' | 'f'; you: 'm' | 'f';
  /** the first time in this shop the English is there from the start */ first: boolean;
  /** say a line aloud, where there is a recording of it. Resolves as it ends */ utter?(l: Line, theirs: boolean): Promise<void>;
  /** something is put in your hand */ gives?(): void; done(): void; back(): void; /** what you ordered can be looked at close up */ look?(o: Order): void;
}
interface State { a: Answer; /** what they said last, with what is on the screen */ heard: Line[]; slow: boolean; page: number; picked: string; asked: number }
const start = (): State => ({ a: { talk: begin(), say: [], show: false, can: [] }, heard: [], slow: false, page: 0, picked: '', asked: 0 });
/** a breath between your answer and theirs, ms */
const BREATH = 480;

export function Counter({ shop, stage, name, them, you, first, utter, gives, done, back, look }: CounterProps) {
  const [s, setS] = useState<State>(start), [en, setEn] = useState(first), turn = useRef(0), front = useRef<HTMLButtonElement>(null);
  const { talk, can } = s.a, { list, more } = useMemo(() => replies(shop, talk, can, s.page), [shop, talk, can, s.page]);
  useEffect(() => () => { turn.current++; }, []);

  const speak = async (lines: readonly Line[], my: number) => { for (const l of lines) { if (my !== turn.current) return; await utter?.(l, true); } };
  const choose = async (q: Reply) => {
    if (s.picked || talk.over) return; const my = ++turn.current, help = HELP.includes(q); setS((p) => ({ ...p, picked: q.is.join() }));
    await Promise.all([utter?.(q.line, false), new Promise((r) => setTimeout(r, BREATH))]); if (my !== turn.current) return;
    const a = follow(shop, talk, q.is); if (a.gives) gives?.(); if (a.talk.over) done();
    // when you hold it and have nothing left to be asked, what they said last stays on the screen
    setS((p) => ({ a, heard: a.say.length ? a.say : p.heard, slow: !!a.slow, page: 0, picked: '', asked: p.asked + (help ? 1 : 0) })); front.current?.focus({ preventScroll: true }); void speak(a.say, my);
  };
  const again = () => { if (!s.picked && s.heard.length) void speak(s.heard, ++turn.current); };
  const keys = useRef({ choose, again, list }); keys.current = { choose, again, list };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const n = Number(e.key), q = keys.current; if (n >= 1 && n <= q.list.length) { e.preventDefault(); void q.choose(q.list[n - 1]); } else if (e.key === ' ' && !(e.target as Element).closest?.('button')) { e.preventDefault(); q.again(); } else if (e.key === 'g') setEn((v) => !v); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);

  // the replies share what the picture and the two lines leave them, whatever the size of the screen
  const two = stage.shape === 'wide', lines = two ? ROWS / 2 : ROWS, roomy = stage.shape === 'roomy', room = stage.shape === 'tall' ? stage.h * 0.64 - 224 : two ? stage.h - 208 : stage.w > stage.h ? stage.h * 0.9 - 330 : stage.h * 0.62 - 262, high = Math.round(Math.max(44, Math.min(two ? 60 : roomy ? 88 : 66, room / lines - 7))), tight = high < (roomy ? 80 : 58);
  const style = { ['--row' as string]: `${high}px`, ['--rows' as string]: lines }, below = (!two && stage.w <= stage.h) || undefined, gloss = en || s.slow;
  if (talk.over) return <div className="nr-panel nr-visit nr-counter" data-below={below} data-step="end">
    <p className="nr-tag">{name}</p><h1>{got(shop, talk) || 'Just looking'}</h1>
    <p>{!got(shop, talk) ? 'Hello and goodbye, in Thai. Come back when you’re hungry.' : s.asked ? 'Hello to goodbye, all in Thai. Asking again is part of it.' : 'Hello to goodbye, all in Thai.'}</p>
    <div className="nr-row"><button className="nr-ghost" onClick={() => { turn.current++; setS(start()); }}>{orders(shop) ? 'Order again' : 'Talk again'}</button>{look && talk.order.drink ? <button className="nr-go" onClick={() => { turn.current++; look(talk.order); }}>See your drink</button> : <button className="nr-go" onClick={back}>Back outside</button>}</div>
  </div>;
  const shown = s.heard.slice(-2);
  return <div className="nr-panel nr-visit nr-counter" data-below={below} data-step="line" style={style}>
    <div className="nr-vhead"><p className="nr-who">{name}</p>
      {HELP.map((q) => { const l = by(q.line, you); return <button key={q.is[0]} className="nr-ghost nr-chelp" disabled={!talk.last.length} aria-label={l.en} onClick={() => void choose(q)}><b lang="th">{q.line[0].replace('{k}', '')}</b><i>{q.line[1].replace(' {k}', '')}</i></button>; })}
      <button className="nr-ghost" aria-pressed={en} aria-label="English" onClick={() => setEn((v) => !v)}>EN</button></div>
    <button ref={front} className="nr-cline" onClick={again} title="Hear it again" aria-live="polite">{shown.length ? shown.map((q, i) => { const l = by(q, them); return <span key={`${i}${l.thai}`} className="nr-csaid" data-last={i === shown.length - 1 || undefined}>
      <FitText as="b" lang="th" min={15}><ThaiLine thai={l.thai} /></FitText><FitText as="span" className="rom" min={10}>{l.roman}</FitText><FitText as="span" className={`eng ${gloss ? '' : 'off'}`} min={10}>{l.en}</FitText></span>; }) : <span className="nr-cyou">You go first.</span>}</button>
    <div className="nr-vreps" data-en={en || undefined} role="group" aria-label="Your reply">{list.map((q) => { const l = by(q.line, you), id = q.is.join(); return <button key={l.thai} className="nr-reply" data-tight={tight || undefined} data-on={s.picked === id ? '' : undefined} disabled={!!s.picked && s.picked !== id} onClick={() => void choose(q)}>
      <FitText as="b" lang="th" min={13}><ThaiLine thai={l.thai} /></FitText><FitText as="span" className="rom" min={10}>{tight && en ? `${l.roman} · ${l.en}` : l.roman}</FitText>{!tight && <FitText as="span" className={`eng ${en ? '' : 'off'}`} min={10}>{l.en}</FitText>}</button>; })}
      {more && <button className="nr-reply nr-cmore" disabled={!!s.picked} onClick={() => setS((p) => ({ ...p, page: p.page + 1 }))}>What else is there?</button>}</div>
  </div>;
}
