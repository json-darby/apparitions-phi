// Off the bike: you and somebody, face to face. New words first, each on its own card; then what they say, and your
// reply. The conversations, what counts as a review and what is saved are the street's own (street/dialogue.ts,
// street/state.ts); this is the same talk with a person in front of you.
//
// Nothing here moves once it is on the screen: the line, what you have come for and every reply have one fixed box each,
// with room for the longest, and the English has its line kept free while it is off.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app/context';
import { ENDING_IDS, taskById, type StreetNode, type StreetTaskBuilt } from '../content/street-seed';
import { shuffle } from '../games/shared/drill';
import { SaidRoman, SaidThai } from '../screens/learn/parts/Said';
import { DialogueRun, type Outcome } from '../street/dialogue';
import { applyRun, loadStreet, updateStreet } from '../street/state';
import { FitText } from '../ui/FitText';
import { ThaiLine } from '../ui/ThaiLine';
import { reach } from './reach';
import type { Scene } from './scene';
import type { Stage } from './stage';
import { following, mostReplies, newWords, nextTask, spoken, type Visit } from './visits';
import { LEARNER, line, word, type Say } from './words';

/** what the ride does for a conversation */
export interface Talking {
  scene: Scene;
  /** play a line; when it is theirs, their mouth says it. Resolves as it ends */
  utter(s: Say, theirs: boolean): Promise<void>;
  /** have these ready, so that nothing waits for the network in the middle of a sentence */
  ready(s: Say[]): void;
  met(item: string): boolean; learn(item: string): void;
  last(): string | undefined; talked(task: string): void;
  back(): void;
}

/** no clip in the course is as long as this, ms: whatever happens to the sound, the replies come back */
const LONGEST = 9000;
type Step = 'word' | 'line' | 'end';
interface End { outcome: Outcome; baht: number; rep: number; replay: boolean }
interface State { step: Step; cards: string[]; card: number; node: StreetNode | null; order: number[]; wrong: number[]; picked: number; right: boolean; note: string; busy: boolean; end: End | null }
const START: State = { step: 'line', cards: [], card: 0, node: null, order: [], wrong: [], picked: -1, right: false, note: '', busy: true, end: null };

export function VisitPanel({ talk, visit, stage }: { talk: Talking; visit: Visit; stage: Stage }) {
  const { content, engine, settings, store } = useApp(), sex = settings.identity === 'f' ? 'f' : 'm', person = content.person(visit.who)!;
  const [task, setTask] = useState<StreetTaskBuilt>(() => taskById(nextTask(visit, loadStreet(store).done, talk.last()), settings.identity)!);
  const run = useMemo(() => new DialogueRun(task, engine), [task, engine]), rows = mostReplies(task);
  const [s, setS] = useState<State>(START), now = useRef(s), set = useCallback((p: Partial<State>) => { now.current = { ...now.current, ...p }; setS(now.current); }, []);
  const [en, setEn] = useState(false), turn = useRef(0), t0 = useRef(0), { scene } = talk;
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  /** play it, once it is here and if nothing has been said since. Without a signal the talk goes on without its sound, and no reply is ever held for more than a few seconds */
  const say = async (q: Say, them: boolean, my: number) => { const u = q.clips[0], got = !u || (await reach(u)); if (my !== turn.current || !got) return; await Promise.race([talk.utter(q, them), wait(LONGEST)]); };
  const theirs = (n: StreetNode): Say => ({ ...line(content, `${task.id}.${n.id}`, [visit.who]), thai: n.thai, roman: spoken(n.roman) });
  // the reply in the learner's own voice, and in no other
  const mine = (n: StreetNode, i: number): Say => ({ ...line(content, `${task.id}.${n.id}.${i}`, LEARNER[sex]), thai: n.options[i].thai, roman: n.options[i].roman });
  const card = (id: string): Say => word(content, id, sex);

  /** on to this line: first the words in it that are new, each on its own */
  const enter = (n: StreetNode) => {
    const cards = newWords(n, (i) => talk.met(i) || engine.isIntroduced(`item:${i}`), ENDING_IDS).filter((i) => content.items.some((q) => q.id === i));
    if (!cards.length) { void speak(n); return; } set({ step: 'word', cards, card: 0, node: n, note: '', picked: -1, busy: false }); scene.feel('smile'); void say(card(cards[0]), false, ++turn.current);
  };
  const next = () => { const { cards, card: k, node } = now.current; talk.learn(cards[k]); if (k + 1 < cards.length) { set({ card: k + 1 }); void say(card(cards[k + 1]), false, ++turn.current); } else void speak(node!); };
  const speak = async (n: StreetNode) => {
    const my = ++turn.current, beat = visit.beats[`${task.id}.${n.id}`]; set({ step: 'line', node: n, order: shuffle(n.options.map((_, i) => i)), wrong: [], picked: -1, right: false, note: '', busy: false }); t0.current = performance.now();
    scene.feel(n.expression === 'smile' ? 'smile' : 'plain'); if (beat?.act) scene.do(beat.act, beat.drink); if (beat?.after) await wait(beat.after * 1000); if (my !== turn.current) return; await say(theirs(n), true, my); if (my === turn.current) scene.feel('listen');
  };
  const again = () => { const { step, node, cards, card: k, busy } = now.current; if (step === 'word') { void say(card(cards[k]), false, ++turn.current); return; } if (busy || !node) return; const my = ++turn.current; void say(theirs(node), true, my).then(() => { if (my === turn.current) scene.feel('listen'); }); };
  const choose = async (i: number) => {
    const { node, busy, wrong } = now.current; if (busy || !node || run.ended || wrong.includes(i)) return; const my = ++turn.current, ms = performance.now() - t0.current, glossShown = en, off = () => my !== turn.current;
    set({ busy: true, picked: i, note: '', right: false }); scene.hush(); scene.feel('listen'); await say(mine(node, i), false, my); if (off()) return;
    const r = run.choose(i, { glossShown, ms }), end = r.outcome ? save(r.outcome) : null; // kept the moment it is won: leaving during the goodbye loses nothing
    talk.scene.feel(r.correct ? (r.outcome ? 'glad' : 'smile') : r.expression === 'sad' ? 'sad' : 'puzzled');
    if (r.correct) { scene.nod(2); set({ right: true, note: r.feedback ?? '' }); await wait(r.outcome ? 1100 : 850); if (off()) return; if (end) finish(end); else enter(run.current!); return; }
    set({ wrong: [...wrong, i], note: r.feedback ?? 'Not quite.' }); await wait(r.outcome ? 1700 : 1000); if (off()) return; if (end) { finish(end); return; }
    set({ busy: false, picked: -1 }); t0.current = performance.now(); await wait(700); if (off()) return; scene.feel('plain'); await say(theirs(node), true, my); if (!off()) scene.feel('listen');
  };
  const save = (outcome: Outcome): End => {
    let paid = { baht: 0, rep: 0 }; const replay = loadStreet(store).done.includes(task.id); updateStreet(store, (q) => { const r = applyRun(q, { taskId: task.id, person: task.person, outcome, baht: run.baht, rep: run.rep, reward: task.reward }); paid = r.paid; return r.state; });
    talk.talked(task.id); return { outcome, ...paid, replay };
  };
  const finish = (end: End) => { if (end.outcome === 'done') scene.do('wai'); set({ step: 'end', busy: false, note: '', end }); };
  const more = () => { const t = taskById(following(visit, loadStreet(store).done, task.id, now.current.end?.outcome), settings.identity)!; now.current = START; setS(START); if (t.id === task.id) setTask({ ...t }); else setTask(t); };

  useEffect(() => { talk.ready([...Object.values(task.nodes).flatMap((n) => [theirs(n), ...n.options.map((_, i) => mine(n, i))])]); enter(run.current!); return () => { turn.current++; scene.hush(); }; /* a new conversation, and only then */ }, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const keys = useRef({ choose, again, next }); keys.current = { choose, again, next };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const q = now.current, n = Number(e.key); if (q.step === 'line' && n >= 1 && n <= q.order.length) { e.preventDefault(); void keys.current.choose(q.order[n - 1]); } else if (e.key === ' ' && !(e.target as Element).closest?.('button')) { e.preventDefault(); keys.current.again(); } else if (e.key === 'g') setEn((v) => !v); else if (e.key === 'Escape') talk.back(); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [talk]);

  // after a reply the keyboard, and a screen reader with it, goes to what comes next; the very first line is read out where you are
  const front = useRef<HTMLButtonElement>(null), begun = useRef(false), [spokenTo, setSpokenTo] = useState('');
  useEffect(() => { if (s.step === 'end' || !s.node) return; if (begun.current) { front.current?.focus({ preventScroll: true }); setSpokenTo(''); } else { begun.current = true; if (s.step === 'line') setSpokenTo(s.node.thai); } }, [s.step, s.node, s.card]);

  // how tall a reply can be: they share what the picture and the line leave them
  const two = stage.shape === 'wide', lines = two ? Math.ceil(rows / 2) : rows, room = stage.shape === 'tall' ? stage.h * 0.62 - 212 : two ? stage.h - 212 : 280, high = Math.round(Math.max(50, Math.min(two ? 62 : 68, room / lines - 8))), tight = high < 60;
  const style = { ['--row' as string]: `${high}px`, ['--rows' as string]: lines }, { node } = s, below = stage.shape !== 'wide' && stage.w <= stage.h || undefined, want = node && visit.beats[`${task.id}.${node.id}`]?.want;
  if (s.step === 'word') { const it = content.items.find((q) => q.id === s.cards[s.card])!; return <div className="nr-panel nr-visit" data-below={below} data-step="word">
    <p className="nr-tag">{s.cards.length > 1 ? `New words, ${s.card + 1} of ${s.cards.length}` : 'A new word'}</p>
    <button ref={front} className="nr-card" onClick={again} aria-label={`Hear ${it.en}`}><span className="nr-line big"><FitText as="b" lang="th" min={22}><SaidThai it={it} /></FitText><i><SaidRoman it={it} /></i><small>{it.en}</small></span></button>
    <div className="nr-row"><button className="nr-ghost" onClick={again}>Hear it again</button><button className="nr-go" onClick={next}>{s.card + 1 < s.cards.length ? 'Next' : 'Got it'}</button></div>
  </div>; }
  if (s.step === 'end' && s.end) { const e = s.end, done = e.outcome === 'done', left = visit.tasks.find((t) => !loadStreet(store).done.includes(t) && t !== task.id); return <div className="nr-panel nr-visit" data-below={below} data-step="end">
    <p className="nr-tag">{person.name}</p><h1>{done ? visit.got[task.id] : `${person.name} has stopped listening`}</h1>
    <p>{!done ? 'No harm done. Listen again, and take your time.' : e.replay ? `All in Thai. ${Math.round(run.accuracy() * 100)}% right first time.` : `All in Thai. ${e.baht >= 0 ? '+' : '−'}฿${Math.abs(e.baht)}, and ${person.name} knows you a little better.`}</p>
    <div className="nr-row"><button className="nr-ghost" onClick={more}>{!done ? 'Try again' : left ? 'Talk some more' : 'Talk again'}</button><button className="nr-go" onClick={talk.back}>Back on the bike</button></div>
  </div>; }
  return <div className="nr-panel nr-visit" data-below={below} data-step="line" style={style}>
    <div className="nr-vhead"><p className="nr-who">{person.name}</p><button className="nr-ghost" onClick={again}>Again</button><button className="nr-ghost" aria-pressed={en} aria-label="English" onClick={() => setEn((v) => !v)}>EN</button></div>
    <p className="sr-only" lang="th" aria-live="polite">{spokenTo}</p>
    <button ref={front} className="nr-vline" onClick={again} title="Hear it again">{node && <><FitText as="b" lang="th" min={18} valign="bottom"><ThaiLine thai={node.thai} /></FitText><FitText as="span" className="rom" min={11}>{node.roman}</FitText><FitText as="span" className={`eng ${en ? '' : 'off'}`} min={11}>{node.en}</FitText></>}</button>
    <p className="nr-want" data-bad={(!!s.note && !s.right) || undefined} aria-live="polite">{s.note || want}</p>
    <div className="nr-vreps" data-en={en || undefined} role="group" aria-label="Your reply">{node && s.order.map((i) => { const o = node.options[i], off = s.wrong.includes(i); return <button key={`${node.id}${i}`} className="nr-reply" data-tight={tight || undefined} data-on={s.picked === i && !off ? '' : undefined} data-right={s.right && s.picked === i ? '' : undefined} disabled={off} onClick={() => void choose(i)}>
      <FitText as="b" lang="th" min={13}><ThaiLine thai={o.thai} /></FitText><FitText as="span" className="rom" min={10}>{tight && en ? `${o.roman} · ${o.en}` : o.roman}</FitText>{!tight && <FitText as="span" className={`eng ${en ? '' : 'off'}`} min={10}>{o.en}</FitText>}</button>; })}</div>
  </div>;
}
