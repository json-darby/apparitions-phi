// The night ride. You are on the bike; the map shows the best way and you say it in Thai. Beat the map, follow the
// voice, or just ride. It writes no progress to the course: only best times and how you like to hold it, on this device.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app/context';
import { back } from '../app/router';
import { eyeOf } from './camera';
import { CityMap, makeGround, type CityMapHandle } from './CityMap';
import { Controls } from './controls';
import { RideGL, loadArt, type Frame, type Word } from './gl';
import { clock, drawMap, drawPanel, type MapView, type Ground } from './map';
import { Listener, micState } from './mic';
import { Ride } from './ride';
import { framing, stageOf, toStage, type Stage } from './stage';
import { ARROW, script, word, type Say } from './words';
import { World, type Place, type Street, type Way } from './world';
import { airSpot, boardAt, signsFor } from './chart';
import { taskById } from '../content/street-seed';
import { lips } from './people/lips';
import type { Sound as Mouthful } from './people/face';
import { Scene } from './scene';
import { Counter } from './AtCounter';
import { counterOf, orders } from './counter';
import type { Shop as Till } from './exchange';
import { VisitPanel, type Talking } from './Visit';
import { VISITS } from './visits';
import { FACE_TO_FACE, TWO_NIGHTS } from './unfinished';
import { StoryPanel, type World as Telling } from './story/Story';
import { Phone } from './story/Phone';
import { Meet } from './story/Meet';
import { begin, STORY, unread, type Choice, type Kept } from './story/run';
import { after, Backdrop, HEARD, SCENES, setOf, type Set as Backing } from './story/sets';
import { keepPhoto, load as loadTale, photosOf, ready, save as saveTale, waits } from './story/kept';
import { endingToAdd } from '../content/polite';
import { sp } from '../content/spelling';
import { SaidRoman, SaidThai } from '../screens/learn/parts/Said';
import type { Content } from '../content/repo';
import { DRINKS, poured, onCounter, type Drink } from './drinks';
import { Indoors } from './indoors';
import { floorOf, floorPlan, JOBS, Staff } from './staff';
import type { At } from './rooms/draw';
import type { Gem } from './gem';
import { SHOP, kindOf } from './shops';
import type { Emitter, RideSound as Sound, SoundFrame, ZoneSound } from '../ride/sound';
import type { Noise } from './city';
import './night.css';

type Mode = 'map' | 'voice' | 'free';
type Phase = 'load' | 'title' | 'words' | 'mic' | 'hello' | 'where' | 'ride' | 'done' | 'visit' | 'inside' | 'meet' | 'story' | 'phone';
interface Pick { id: string; path: Street[]; time: number }
interface Hud {
  phase: Phase; mode: Mode; /** the ways you can go at the junction ahead, while it is time to choose */ ask: Way[] | null; stop: boolean; /** turning round is the quick way out of this */ turnBack: false | 'behind' | 'quicker'; /** in a free ride: there is room to turn round here */ room: boolean;
  best: Way | null; /** on the clock, as it is shown */ left: string; you: number; map: number; behind: number; place: Say | null; heard: { say: Say; ok: boolean } | null; note: string; mic: 'off' | 'wait' | 'on' | 'blocked'; paused: boolean; picks: Place[]; met: number; /** you have been off the bike here */ been: boolean; sheet: boolean; pick: Pick | null; calls: number; right: number; hint: boolean; hand: 'right' | 'left'; /** you want to be heard */ ears: boolean; /** what you say this moment counts */ keen: boolean; /** the song that has just come on, for a moment */ playing: { thai: string; roman: string; en: string } | null; /** a shop you could go into from here, and the one you are in */ /** in the coffee shop; the drink you are bent over; what you would add to it */ cafe: boolean; /** the talk you can have at this counter, and who you are having it with */ till: Till | null; order: { name: string; them: 'm' | 'f'; first: boolean } | null; drink: Drink | null; extra: string[]; door: Say | null; shop: Say | null; walked: boolean;
}
interface Memory { met: string[]; said: Record<string, number>; best: Record<string, number>; mic?: 'yes' | 'no'; hand?: 'left'; steered?: boolean; /** course words shown on a card at a place, and the last conversation at each */ words?: string[]; talks?: Record<string, string>; /** you have found out how to walk about in a shop */ walked?: boolean; /** the counters you have ordered at */ tills?: string[] }
const KEY = 'phi-night-ride'; const recall = (): Memory => { try { return { met: [], said: {}, best: {}, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { met: [], said: {}, best: {} }; } };
const WAYS: Way[] = ['left', 'straight', 'right']; const CALLS = 8;
const EN: Record<string, string> = { left: 'Turn left', right: 'Turn right', straight: 'Go straight on', stop: 'Stop here' };
const SQUARE = 'M7 7 H17 V17 H7 Z', CROSS = 'M6 6 L18 18 M18 6 L6 18', ROUND = 'M8 20 V9 a4.5 4.5 0 0 1 9 0 V17 M13.5 13.5 L17 17 L20.5 13.5', TIP = 'M4.5 11.5 H14.5 a2 2 0 0 1 2 2 V18.5 a2 2 0 0 1 -2 2 H4.5 a2 2 0 0 1 -2 -2 V13.5 a2 2 0 0 1 2 -2 Z M11 4 C16.5 4 20.5 7.5 20.5 13 M17.8 10.6 L20.5 13.4 L23 10.6', WHOLE = 'M4 9 V4 H9 M15 4 H20 V9 M20 15 V20 H15 M9 20 H4 V15';

/** the radio's own memory: which song, and whether it is on. Never part of the ride's older record */
const RADIO = 'phi-night-ride-radio'; interface RadioMemory { song: string; on: boolean } const radio = (): RadioMemory => { try { return { song: 'heart', on: true, ...JSON.parse(localStorage.getItem(RADIO) ?? '{}') }; } catch { return { song: 'heart', on: true }; } };
const MIC = 'M12 3.5 a3 3 0 0 1 3 3 v5 a3 3 0 0 1 -6 0 v-5 a3 3 0 0 1 3 -3 M5.5 11 a6.5 6.5 0 0 0 13 0 M12 17.5 V20.5', NO_MIC = `${MIC} M4.5 3.5 L19.5 20.5`;
function Glyph({ d }: { d: string }) { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
const Line = ({ s, big }: { s: Say; big?: boolean }) => <span className={`nr-line${big ? ' big' : ''}`}><b lang="th">{s.thai}</b><i>{s.roman}</i><small>{s.en}</small></span>;
/** the same, for a word whose recording says the ending too: what you read is what you hear */
const SaidLine = ({ s, c }: { s: Say; c: Content }) => { const it = c.items.find((q) => q.thai === s.thai && q.roman === s.roman); return it ? <span className="nr-line big"><b lang="th"><SaidThai it={it} /></b><i><SaidRoman it={it} /></i><small>{s.en}</small></span> : <Line s={s} big />; };

const VOWEL = /^[aeiou]/i;
/** how you would ask for it, with what you have chosen: the course's own ขอ and its own words, put together */
function asking(d: Drink, extra: string[], c: Content, sex: 'm' | 'f') { const w = extra.map((id) => c.items.find((q) => q.id === id)!), hot = w.find((q) => q.id === 'hot'), rest = w.filter((q) => q.id !== 'hot'), k = c.items.find((q) => q.id === 'khaw')!, end = endingToAdd('', sex)!, name = `${hot ? 'hot ' : ''}${d.en}`; return { thai: `ขอ${d.thai}${hot ? 'ร้อน' : ''}${rest.map((q) => ` ${q.thai}`).join('')}`, roman: [k.roman, sp(d.roman), ...(hot ? [hot.roman] : []), ...rest.map((q) => q.roman)].join(' '), en: `Can I have ${VOWEL.test(name) ? 'an' : 'a'} ${name}${rest.map((q) => `, ${q.en}`).join('')}?`, end }; }

/** one drink, close up: what it is called, what is in it, and how you would ask for it */
function Pouring({ d, extra, c, sex, hear, add, to }: { d: Drink; extra: string[]; c: Content; sex: 'm' | 'f'; hear: (s: Say) => void; add: (id: string) => void; to: (d: Drink | null) => void }) {
  const k = DRINKS.indexOf(d), n = DRINKS.length, q = asking(d, extra, c, sex), name = d.item ? word(c, d.item, sex) : null, L = { id: d.id, thai: d.thai, roman: sp(d.roman), en: d.en, clips: [] };
  return <div className="nr-drink">
    <div className="nr-dname">{name ? <button onClick={() => hear(name)} aria-label={`Hear ${name.en}`}><Line s={name} big /></button> : <Line s={L} big />}<div className="nr-dgo"><button className="nr-icon" onClick={() => to(DRINKS[(k + n - 1) % n])} aria-label="The drink before"><Glyph d="M15 5l-7 7 7 7" /></button><button className="nr-icon" onClick={() => to(DRINKS[(k + 1) % n])} aria-label="The next drink"><Glyph d="M9 5l7 7-7 7" /></button></div></div>
    <p className="nr-dwhat">{d.what}</p>
    <div className="nr-dsay" role="group" aria-label="How you want it">{d.say.map((id) => { const w = c.items.find((q) => q.id === id)!; return <button key={id} aria-pressed={extra.includes(id)} onClick={() => add(id)}><b lang="th"><SaidThai it={w} /></b><i><SaidRoman it={w} /></i><small>{w.en}</small></button>; })}</div>
    <div className="nr-dask" aria-live="polite"><b lang="th">{q.thai} <span>({q.end.thai})</span></b><i>{q.roman} <span>({q.end.roman})</span></i><small>{q.en}</small></div>
    <button className="nr-go" onClick={() => to(null)}>Done looking</button>
  </div>;
}

export default function Night() {
  const { content, settings, reducedMotion, engine, store } = useApp(), sex = settings.identity === 'f' ? 'f' : 'm';
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), mapCv = useRef<HTMLCanvasElement>(null), ring = useRef<HTMLSpanElement>(null), micRing = useRef<HTMLButtonElement>(null), thumb = useRef<HTMLDivElement>(null), big = useRef<CityMapHandle>(null), [err, setErr] = useState('');
  const [hud, setHud] = useState<Hud>({ phase: 'load', mode: 'map', ask: null, stop: false, turnBack: false, room: false, best: null, left: '', you: 0, map: 0, behind: 0, place: null, heard: null, note: '', mic: 'off', paused: false, picks: [], met: 0, been: false, sheet: false, pick: null, calls: 0, right: 0, hint: false, hand: 'right', ears: true, keen: false, playing: null, door: null, shop: null, walked: false, cafe: false, till: null, order: null, drink: null, extra: [] });
  const hudRef = useRef(hud); const put = useCallback((p: Partial<Hud>) => { const n = { ...hudRef.current, ...p }; if ((Object.keys(p) as (keyof Hud)[]).every((k) => n[k] === hudRef.current[k])) return; hudRef.current = n; setHud(n); }, []);
  const game = useRef<ReturnType<typeof makeGame> | null>(null);
  // the two nights: kept beside everything else, on this device
  const [held, setTale] = useState<Kept | null>(() => loadTale(store)), /* how you speak and the 18+ setting are the app's own, as they are now */ tale = useMemo(() => held && { ...held, choice: { ...held.choice, adult: settings.adult, you: sex as 'm' | 'f' } }, [held, settings.adult, sex]), keepTale = useCallback((k: Kept) => { setTale(k); saveTale(store, k); }, [store]), knows = useCallback((i: string) => engine.isIntroduced(`item:${i}`) || !!game.current?.mem.words?.includes(i), [engine]);

  // the screen: upright, sideways, or sideways inside an upright page
  const [stage, setStage] = useState<Stage>(() => stageOf(innerWidth, innerHeight, false)), stageRef = useRef(stage), sideways = useRef(false), way = useRef<1 | -1>(1), touchy = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const measure = useCallback(() => { const r = root.current; if (!r) return; const s = stageOf(r.clientWidth, r.clientHeight, sideways.current, way.current), o = stageRef.current; if (!s.w || !s.h || (o.vw === s.vw && o.vh === s.vh && o.turn === s.turn)) return; const flipped = o.w > o.h !== s.w > s.h || o.turn !== s.turn; stageRef.current = s; setStage(s); game.current?.steady(flipped); }, []);
  useEffect(() => { measure(); const o = new ResizeObserver(measure); if (root.current) o.observe(root.current); return () => o.disconnect(); }, [measure]);
  const tip = () => { sideways.current = !sideways.current; way.current = 1; measure(); };
  // held the other way round? Only where the phone tells us without being asked for a permission
  useEffect(() => {
    if (!stage.turn) return; const D = window.DeviceMotionEvent as unknown as { requestPermission?: unknown } | undefined; if (!D || D.requestPermission) return; let since = 0;
    const feel = (e: DeviceMotionEvent) => { const x = e.accelerationIncludingGravity?.x ?? 0, want = x > 6.5 ? 1 : x < -6.5 ? -1 : 0; if (!want || want === way.current) { since = 0; return; } if (!since) since = e.timeStamp; else if (e.timeStamp - since > 450) { since = 0; way.current = want; measure(); } };
    addEventListener('devicemotion', feel); return () => removeEventListener('devicemotion', feel);
  }, [stage.turn, measure]);

  useEffect(() => {
    let dead = false; void loadArt(import.meta.env.BASE_URL).then((art) => { if (dead || !cv.current) return; const g = makeGame(cv.current, art); game.current = g; put({ phase: 'title', hand: g.mem.hand ?? 'right', ears: g.mem.mic !== 'no' }); }).catch((e) => setErr(String(e instanceof Error ? e.message : e)));
    return () => { dead = true; game.current?.close(); game.current = null; };
    // the city is built once for the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function makeGame(canvas: HTMLCanvasElement, art: Awaited<ReturnType<typeof loadArt>>) {
    const world = new World(), gl = new RideGL(canvas, art, world), mem = recall(), keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* private window */ } };
    const all = new Ride(world, { st: world.streets[0], s: 60 }).places, at = (id: string) => all.find((p) => p.id === id)!, words = script(content, sex, (id) => at(id).item);
    const ride = new Ride(world, { st: at('spa').street, s: at('spa').s }, (Date.now() % 9973) + 1), hands = new Controls();
    const panel = document.createElement('canvas'); panel.width = panel.height = 512; const pg = panel.getContext('2d')!; gl.panel = panel;
    let dest: Place | null = null, path = [ride.st], lead = { dist: 0, time: 0 }, bendT: { dist: number; time: number } | null = null, allow = 0, clockOn = false, you = 0, raf = 0, last = performance.now(), slow = 0, scale = 1, quick = 10, haze = [...ride.st.zone.haze] as [number, number, number], sayWord: Word | null = null, wordAt = 0, wordOut = 0, goal: Word | null = null, asked = '', fade = 0, hudT = 0, mapT = 0, call: Way | null = null, steerCall: Way | null = null, boardFor = '', stopAsked = false, hist: number[] = [], film = false;
    let ctx: AudioContext | null = null, sound: Sound | null = null, ear: Listener | null = null, lock: WakeLockSentinel | null = null, tuned = radio(), /** nothing moves while this is short of 1: a ride picks up gently after a stop */ pace = 1, still = 0, off = false, mapOdd = false, /** the street the map would take next, kept from before the junction */ meant: Street | undefined, noteT = 0, heardT = 0, hearing = false, opening = false, guard = false, talk = 0, closed = false;
    const noise = import('../ride/sound'); noise.catch(() => {}); let under: Ground | null = null; setTimeout(() => { if (!closed) void makeGround(world).then((v) => { under = v; }, () => {}); }, 1200);
    const frozen = () => hudRef.current.paused || hudRef.current.sheet, live = () => hudRef.current.phase === 'ride' && !frozen(), tell = (note: string) => { noteT = 2.6; put({ note }); };
    const met = (id: string) => mem.met.includes(id), learn = (id: string) => { if (!met(id)) { mem.met.push(id); keep(); } };
    let shut = 0; const speak = (s: Say) => { const u = s.clips[0], k = shut; if (!u || !sound) return Promise.resolve(0); ear?.hold(2.4); return sound.say(u, () => k === shut).then((d) => { ear?.hold(d + 0.25); return d; }, () => 0); };
    /** words form in the air ahead of you */
    const hang = (s: Say, tone: number) => {
      gl.say(s.thai, s.roman, ''); const st = ride.st, z = ride.s + 24 + Math.min(14, ride.v), size = framing(canvas.clientWidth, canvas.clientHeight).word, spot = airSpot(ride.s, z > st.L + 6 ? st.L + 6 : z, st.zone.id === 'tunnel' ? null : boardAt(st), size);
      sayWord = { tex: 'say', on: st.base, z: st.z(spot.z), x: (ride.x + 0.6) * st.dir, y: spot.y, in: 0.001, out: 0, tone, size: spot.size, face: st.dir }; wordAt = ride.time; wordOut = 0; };
    const route = () => { if (!dest) { path = [ride.st]; lead = { dist: 0, time: 0 }; return; } const r = world.lead(ride.st, ride.s, dest.street, dest.s); path = r.path; lead = r; };
    const bestWay = (): Way | null => (dest && path.length > 1 ? world.way(path[0], path[1]) : null);
    // somebody waits at the places you can get off at, from the moment you head there
    const scenes = new Map<string, Scene>(); let scene: Scene | null = null;
    const visitable = (p: Place | null) => FACE_TO_FACE && !!p && !!VISITS[p.id] && !!content.person(VISITS[p.id].who) && VISITS[p.id].tasks.every((t) => { const q = taskById(t, settings.identity); return !!q && (!q.adult || settings.adult); });
    const wait = (p: Place) => { let s = scenes.get(p.id); if (!s) { s = new Scene(gl.folk, p, VISITS[p.id]); scenes.set(p.id, s); } return s; };
    const setDest = (p: Place | null) => { dest = p; if (visitable(p)) wait(p!); stopAsked = false; off = false; ride.soft = null; if (ride.halt !== null && !ride.stopped) ride.halt = null; route(); if (p) { const w = words.place(p.id); gl.say(w.thai, w.roman, '', 'goal'); const b = p.street.base, z = p.street.z(p.s); goal = { tex: 'goal', on: b, z, x: -(p.street.half + 0.6) * p.street.dir, y: 6.6, in: 1, out: 0, tone: 1, size: 9, face: p.street.dir }; } else goal = null; put({ place: p ? words.place(p.id) : null, stop: false }); };
    const FIT = 'phi-night-ride-fit', LEAST = 0.42, fit = () => { const less = scale < 0.6; gl.detail = less ? 60 : 100; gl.samples = less ? 2 : 4; }; let kept = 0;
    try { const k = Number(localStorage.getItem(FIT)); if (k >= LEAST && k < 1) { scale = kept = k; fit(); } } catch { /* private window */ }
    const saveFit = () => { if (Math.abs(scale - kept) < 0.04) return; kept = scale; try { localStorage.setItem(FIT, String(Math.round(scale * 100) / 100)); } catch { /* private window */ } };
    const saveRadio = () => { try { localStorage.setItem(RADIO, JSON.stringify(tuned)); } catch { /* private window */ } }, tunedTo = () => ({ on: tuned.on, title: sound?.songs.find((c) => c.id === tuned.song)?.title ?? null }); let playing = 0;
    const awake = () => { if (!lock || lock.released) navigator.wakeLock?.request('screen').then((l) => { if (closed) void l.release(); else lock = l; }, () => {}); };
    const audio = async () => {
      if (!ctx) { ctx = new AudioContext({ latencyHint: 'interactive' }); try { const m = await noise; sound = new m.RideSound(ctx, { tune: tuned.on ? tuned.song : null }); sound.onSong = (c) => { if (hudRef.current.phase === 'ride') { playing = 3.4; put({ playing: c.title }); } tuned.song = c.id; saveRadio(); }; sound.on(true); sound.ready.catch(() => {}); } catch (e) { sound = null; if (import.meta.env.DEV) console.warn('ride sound', e); } } if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
      awake();
    };
    // the microphone: asked for once, on its own page, never while you are riding. It lets go whenever the ride is not on screen
    let asked_ = false; const micOff = () => { ear?.close(); ear = null; if (hudRef.current.mic === 'on') put({ mic: 'off' }); };
    const micOn = (answered: () => void = () => {}) => {
      if (ear || opening || !ctx || document.hidden) { answered(); return; } opening = true; put({ mic: 'wait' });
      Listener.open(ctx, answered).then((l) => { opening = false; if (closed || document.hidden || mem.mic === 'no') { l.close(); if (!closed) put({ mic: 'off' }); return; } ear = l; l.onLost = () => { if (ear === l) micOff(); }; l.onHeard = (h) => { if (h.id && h.sure) order(h.id, true); else if (h.score > 0.3 || h.id) { tell('Say that again'); sound?.moment('huh'); } }; put({ mic: 'on' }); if (asked_) tell('Microphone on'); asked_ = false; }, (e: unknown) => { opening = false; if (asked_ && !closed) tell('The browser is blocking the microphone'); asked_ = false; const no = e instanceof DOMException && ['NotAllowedError', 'NotFoundError', 'SecurityError'].includes(e.name); if (!closed) put({ mic: no || !navigator.mediaDevices ? 'blocked' : 'off' }); answered(); });
    };
    /** the button under Pause: on or off at any moment. If the browser is going to ask, the ride waits while it does */
    const tapMic = () => {
      if (hudRef.current.mic === 'on' || hudRef.current.mic === 'wait') { useMic(false); tell('Microphone off. Tap the turns'); return; }
      void micState().then((s) => { if (closed) return; if (s === 'prompt') api.pause(); else asked_ = true; useMic(true); });
    };
    const useMic = (yes: boolean) => { mem.mic = yes ? 'yes' : 'no'; keep(); put({ ears: yes }); if (yes) micOn(); else { micOff(); put({ mic: 'off' }); } };

    /** you said it (or tapped it) */
    const order = (id: string, voice: boolean) => {
      const h = hudRef.current; if (h.sheet || h.phase === 'where') { const p = all.find((q) => q.id === id); if (p && !(h.phase === 'where' && h.heard)) choose(p, voice); return; }
      if (h.paused || h.phase !== 'ride') { if (h.phase === 'hello' && id === 'hello') greet(); return; }
      if (id === 'stop') { if (!dest || !h.stop || ride.halt !== null) return; ride.halt = dest.s; mem.said.stop = (mem.said.stop ?? 0) + 1; keep(); hang(words.stop, 0); sound?.moment('heard'); put({ stop: false, note: '' }); if (!voice) void speak(words.stop); return; }
      const w = id as Way; if (!WAYS.includes(w) || (h.mode === 'voice' && !call)) return; if (ride.late && (w !== 'straight' || ride.turn)) { tell('Too late for that one'); return; } if (!ride.ways.includes(w)) { sound?.moment('huh'); tell('No road that way'); return; }
      if (ride.next === w) return; ride.around = false; ride.next = w; const right = h.mode === 'voice' ? w === call : !dest || w === bestWay(); if (h.mode === 'voice') steerCall = w; else { mem.said[w] = (mem.said[w] ?? 0) + 1; keep(); hang(words[w], right ? 0 : 1); if (!voice) void speak(words[w]); }
      sound?.moment(right || h.mode === 'voice' ? 'heard' : 'wrong'); put({ ask: null, turnBack: false, note: '' }); if (!right && h.mode !== 'voice') tell('Not the best way, but it’s your bike');
    };
    /** just riding: lean hard at a junction and that is the way you go. Lean the other way and you have changed your mind */
    const lean = (steer: number, dt: number) => {
      const h = hudRef.current; if (h.mode !== 'free' || h.stop || ride.turn || ride.late || ride.ahead > 48 || Math.abs(steer) < 0.7) { leaning = 0; return; }
      const side: Way = steer < 0 ? 'left' : 'right'; leaning = Math.sign(steer) === Math.sign(leaning) ? leaning + Math.sign(steer) * dt : Math.sign(steer) * dt; if (Math.abs(leaning) < 0.28 || ride.next === side) return;
      if (ride.ways.includes(side)) order(side, false); else if (ride.next && ride.ways.includes('straight')) order('straight', false); leaning = 0;
    };
    let leaning = 0;
    const turnBack = () => { if (live() && ride.turnBack()) { put({ turnBack: false, note: '' }); sound?.moment('heard'); } };
    const start = async (mode: Mode) => {
      const mine = ++talk; await audio(); if (closed || mine !== talk) return; setDest(null); call = steerCall = null; ride.near = 0; ride.free = mode === 'free'; ride.cruise = 0.6; put({ mode, calls: 0, right: 0, heard: null, note: '', picks: [] });
      if (WAYS.some((w) => !met(w))) { put({ phase: 'words', met: 0 }); void speak(words.left); return; } await afterWords();
    };
    const afterWords = async () => {
      for (const w of WAYS) learn(w); learn('stop'); if (hudRef.current.mode === 'voice') { begin(); return; }
      const mine = talk, s = await micState(); if (closed || mine !== talk) return; if (s === 'none' || s === 'denied') put({ mic: 'blocked' }); else if (mem.mic === 'no') put({ mic: 'off' }); else if (s === 'prompt' && !ear) { put({ phase: 'mic' }); return; } else micOn();
      begin();
    };
    /** the answer on the microphone page: ride on as soon as the browser has had its say */
    const answer = (yes: boolean) => { if (yes && hudRef.current.mic === 'wait') return; mem.mic = yes ? 'yes' : 'no'; keep(); put({ ears: yes }); const mine = talk, on = () => { if (!closed && mine === talk && hudRef.current.phase === 'mic') begin(); }; if (yes) micOn(on); else on(); };
    const begin = () => { if (hudRef.current.mode !== 'map') { setDest(null); go(); return; } put({ phase: 'hello' }); void speak(words.ton.hello); };
    const greet = () => { if (hudRef.current.phase !== 'hello') return; put({ phase: 'where', picks: offer(), heard: null, note: '' }); void speak(words.ton.where); };
    /** a few places worth riding to from here: at least three junctions, not half an hour away. The bay side is most of the
     *  city's nights, so it gets most of the asking: three of the four, when there are three */
    const offer = () => {
      const c = all.map((p) => ({ p, r: world.lead(ride.st, ride.s, p.street, p.s) })).filter(({ p, r }) => p.id !== 'hospital' && r.path.length >= 4 && r.time > 45).sort((x, y) => (x.r.time < 130 ? 0 : 1) - (y.r.time < 130 ? 0 : 1) || (['hotel', 'market', 'beach', 'temple'].includes(x.p.id) ? 0 : 1) - (['hotel', 'market', 'beach', 'temple'].includes(y.p.id) ? 0 : 1) || Math.random() - 0.5).map((q) => q.p);
      const bay = (p: Place) => p.street.a.x < 430, a = [...c.filter(bay).slice(0, 3)]; for (const p of [...c.filter((q) => !bay(q)), ...c]) if (a.length < 4 && !a.includes(p)) a.push(p); for (const p of all) if (a.length < 4 && !a.includes(p) && p.street !== ride.st) a.push(p); return a;
    };
    const choose = (p: Place, voice: boolean) => {
      const h = hudRef.current, mine = ++talk; learn(p.id); setDest(p); sound?.moment('goal'); const line = words.go(p.id);
      if (h.phase === 'ride') { you = 0; allow = lead.time * 0.86 + 2; clockOn = true; put({ sheet: false, pick: null, note: '', left: clock(allow) }); gentle(); if (!voice) void speak(line); return; }
      put({ heard: { say: line, ok: true }, note: '' });
      void (async () => { if (!voice) { const d = await speak(line); await new Promise((r) => setTimeout(r, d * 1000 + 250)); } if (mine !== talk || closed) return; const d = await speak(words.ton.go); await new Promise((r) => setTimeout(r, Math.max(500, d * 1000 - 500))); if (mine === talk && !closed && hudRef.current.phase === 'where') go(); })();
    };
    const go = () => { ride.go(); hands.release(); if (!guard && !film) { guard = true; history.pushState({ night: 1 }, '', location.href); } you = 0; route(); allow = dest ? lead.time * 0.86 + 2 : 0; clockOn = true; asked = ''; off = false; put({ phase: 'ride', left: clock(allow), heard: null, note: '', ask: null, stop: false, turnBack: false, paused: false, sheet: false, pick: null }); sound?.moment('start'); if (document.hidden) pause(true); };
    const arrive = () => { clockOn = false; hands.release(); const h = hudRef.current; sound?.moment('arrive'); if (dest) { sound?.place(dest.kind === 'pier' ? 'beach' : dest.kind === 'restaurant' ? 'market' : dest.kind === 'hospital' ? 'pharmacy' : dest.kind); const b = mem.best[dest.id]; if (h.mode === 'map' && (!b || you < b)) { mem.best[dest.id] = Math.round(you * 10) / 10; keep(); } } put({ phase: 'done', you, map: allow, ask: null, stop: false, turnBack: false, hint: false, been: false }); if (dest) void speak(words.place(dest.id)); };

    // the two nights. The city stands still behind them; each place takes its turn in the picture as it is built
    /** the sound of where the story is. The ride's own street is only heard when you stand in it */
    const listen = (s: Backing) => { const h = HEARD[s.in]; sound?.solo(!h.city); sound?.place(h.room); sound?.tune(h.music ? 'echo' : null); };
    const behind = new Backdrop(gl, world, `${import.meta.env.BASE_URL}packs/people/`, reducedMotion); let wantPhoto: string | null = null; const telling: Telling = {
      go: (s) => { behind.show(SCENES[s.id], after(STORY.scenes, s.id)); listen(SCENES[s.id]); }, shot: (s) => { behind.show(setOf(s)); listen(setOf(s)); }, who: () => {}, utter: (s) => utter(s, false), glow: (v) => { canvas.style.setProperty('--glow', String(reducedMotion ? 0 : v)); canvas.dataset.glow = v > 0.02 && !reducedMotion ? '1' : ''; }, photo: (id) => { wantPhoto = id; },
      met: (i) => knows(i), learn: (i) => { if (!mem.words?.includes(i)) { mem.words = [...(mem.words ?? []), i]; keep(); } } };
    /** the picture as it is, small: only straight after it is drawn */
    const snap = () => { if (!wantPhoto) return; const id = wantPhoto, w = 560, h = Math.round((w * canvas.height) / canvas.width), c = document.createElement('canvas'); wantPhoto = null; c.width = w; c.height = h; c.getContext('2d')!.drawImage(canvas, 0, 0, w, h); keepPhoto(store, id, c.toDataURL('image/jpeg', 0.8)); };

    // off the bike
    const mouths = new Map<string, Mouthful[]>(), rest = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000));
    /** you walk off: whoever is speaking stops, and nothing still on its way is said after you have gone */ let said = 0, left: Scene | null = null; const silence = () => { said++; shut++; sound?.quiet(); };
    const utter = async (s: Say, theirs: boolean) => {
      const u = s.clips[0], c = ctx, snd = sound, on = scene, my = ++said; if (left && left === on) { await rest(0.3); return; } if (!u || !snd || !c) { await rest(1.3); return; }
      try { let m = mouths.get(u); if (theirs && !m) { const b = await snd.load(u); m = lips(s.roman, b.getChannelData(0), b.sampleRate); mouths.set(u, m); } const d = await snd.say(u, () => my === said && on === scene), from = c.currentTime + 0.1 + (c.outputLatency || 0); if (theirs && m && d && on === scene) on?.say(m, () => c.currentTime - from); await rest(d || 1.3); } catch { await rest(1.3); }
    };
    const talking = (s: Scene): Talking => ({ scene: s, utter, ready: (l) => { for (const q of l) if (q.clips[0]) sound?.load(q.clips[0]).catch(() => {}); }, met: (i) => !!mem.words?.includes(i), learn: (i) => { if (!mem.words?.includes(i)) { mem.words = [...(mem.words ?? []), i]; keep(); } }, last: () => mem.talks?.[s.place.id], talked: (t) => { mem.talks = { ...mem.talks, [s.place.id]: t }; keep(); put({ been: true }); }, back: () => remount() });
    let visit: Talking | null = null;
    const dismount = () => { if (scene || room || !visitable(dest) || hudRef.current.phase !== 'done') return; const s = wait(dest!); scene = s; left = null; visit = talking(s); s.cut(true, () => { if (scene === s) put({ phase: 'visit' }); }); };
    const remount = () => { const s = scene; if (!s || !s.on) return; left = s; silence(); s.cut(false, () => { if (scene !== s) return; scene = null; visit = null; put({ phase: 'done' }); }); };

    // into a shop and out again. A lotus hangs at every door that opens, and the nearest one is offered by name once you ride slowly
    let room: Indoors | null = null, cameFrom: Phase = 'ride', doorAt: At | null = null, lastF: Frame | null = null, near: At[] = [], nearT = 0; const staff = new Staff(gl.folk, gl.city, (z, r, lo, hi) => gl.rooms.doors(z, r, lo, hi)); const grown = new Map<At, number>(), named = new Map<string, Say>();
    const nameOf = (key: string): Say => { const k = kindOf(key); let n = named.get(k); if (!n) { const q = SHOP[k]; n = q.item && content.items.some((i) => i.id === q.item) ? word(content, q.item, sex) : { id: k, thai: q.thai ?? '', roman: sp(q.roman ?? ''), en: q.en ?? '', clips: [] }; named.set(k, n); } return n; };
    const doors = () => { const st = ride.st, b = st.base; return ride.turn ? [] : gl.rooms.doors(st.z(ride.s), 34, b.z0, b.z0 + b.L); };
    /** the door of the place you have ridden to */
    const doorHere = (): At | null => { if (!dest || ride.st !== dest.street) return null; const z = dest.street.z(dest.s), side = dest.street.dir > 0 ? -1 : 1; return doors().find((t) => t.side === side && Math.abs(t.z - z) < (t.key[0] === 't' ? 7 : 2.6)) ?? null; };
    const gems = (dt: number): Gem[] => {
      const h = hudRef.current, on = (h.phase === 'ride' && h.mode === 'free') || h.phase === 'done'; nearT -= dt; if (nearT <= 0) { nearT = 0.2; const own = h.phase === 'done' ? doorHere() : null; near = on ? (h.phase === 'done' ? (own ? [own] : []) : doors()) : []; }
      const st = ride.st, b = st.base, z0 = st.z(ride.s), out: Gem[] = []; for (const t of near) if (!grown.has(t)) grown.set(t, 0);
      for (const [t, g] of grown) { const d = Math.abs(t.z - z0), want = on && near.includes(t) ? Math.min(1, Math.max(0, (32 - d) / 10)) : 0, k = g + (want - g) * (1 - Math.exp(-dt * 5)); if (k < 0.01 && !want) { grown.delete(t); continue; } grown.set(t, k); const big = t.key[0] === 't', a = t.z * 1.7; out.push({ on: b, x: t.side * (t.x - (big ? 1.7 : 1.15)), y: (big ? 2.7 : 2.5) + (reducedMotion ? 0 : Math.sin(ride.time * 1.5 + a) * 0.045), z: t.z, size: k * (big ? 0.74 : 0.52), spin: a + (reducedMotion ? 0 : ride.time * 0.7), c: SHOP[kindOf(t.key)].c, near: t === doorAt ? (reducedMotion ? 0.7 : 0.5 + 0.5 * Math.sin(ride.time * 4)) : 0 }); } return out;
    };
    /** slow enough to pull up at a door, m/s */ const SLOW = 7;
    const offerDoor = () => { const h = hudRef.current; let best: At | null = null; if (h.phase === 'done') best = doorHere(); else if (h.phase === 'ride' && h.mode === 'free' && !frozen() && !h.ask && !h.stop && !ride.turn && ride.v < SLOW) { let c0 = 1e9; for (const t of doors()) { const d = (t.z - ride.st.z(ride.s)) * ride.st.dir, mine = t.side === (ride.st.dir > 0 ? -1 : 1), c = Math.abs(d - 4) + (mine ? 0 : 7) - (t === doorAt ? 1.5 : 0); if (d > -3 && d < 17 && c < c0) { c0 = c; best = t; } } } doorAt = best; put({ door: best ? nameOf(best.key) : null }); };
    const goIn = (t: At | null = doorAt) => {
      const h = hudRef.current, o = t && gl.rooms.walk(t), w = t && o && floorPlan(t.key, o); if (!t || !w || room || scene || (h.phase !== 'ride' && h.phase !== 'done') || frozen()) return; hands.release(); cameFrom = h.phase; const r = new Indoors(t, ride.st.base, w, floorOf(t), reducedMotion), say = nameOf(t.key); room = r; sound?.moment('heard');
      r.cut(true, () => { if (room !== r) return; if (frozen()) { sound?.solo(false); sound?.on(!document.hidden); } put({ phase: 'inside', paused: false, sheet: false, pick: null, shop: say, cafe: kindOf(t.key) === 'house5', till: counterOf[kindOf(t.key)] ?? null, order: null, drink: null, extra: [], door: null, ask: null, stop: false, turnBack: false, note: '', walked: !!mem.walked }); const hum = SHOP[kindOf(t.key)].hum; if (hum) sound?.place(hum); void speak(say); });
    };
    const goOut = () => { const r = room; if (!r || !r.on || r.busy) return; silence(); r.cut(false, () => { if (room !== r) return; room = null; fade = 0; nearT = 0; if (cameFrom === 'ride') sound?.place(null); put({ phase: cameFrom, shop: null, cafe: false, till: null, order: null, drink: null }); asked = ''; gentle(); wake(); }); };
    /** a clean tap on the picture: on a lotus, and you go in */
    const tapped = (x: number, y: number) => { const f = lastF; if (!f?.gems || !live() || ride.v >= SLOW) return; const q = stageRef.current, up = Math.tan(f.fov / 2), c = f.cam, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch); let best: At | null = null, d0 = 44; for (const [t] of grown) { const g = f.gems.find((v) => v.z === t.z && Math.sign(v.x) === t.side); if (!g) continue; const w = g.on.world(g.x, g.y, g.z - g.on.z0), dx = w.x - c.x, dy = w.y - c.y, dz = w.z - c.z, a = dx * cy - dz * sy, l = dx * sy + dz * cy, e = l * cp + dy * sp, u = dy * cp - l * sp; if (e < 1) continue; const px = (a / e / (up * (q.w / q.h)) * 0.5 + 0.5) * q.w, py = (0.5 - (u / e / up) * 0.5) * q.h, d = Math.hypot(px - x, py - y) - (g.size / e / up) * q.h * 0.25; if (d < d0) { d0 = d; best = t; } } if (best) goIn(best); };
    /** bend down to a drink on the counter, go along to another, or stand up again */
    const sip = (d: Drink | null) => { if (!room?.on || room.busy || hudRef.current.order) return; if (!d) { room.bend(null); put({ drink: null, extra: [] }); return; } room.bend(onCounter(d.at, room.at.row), d.tilt, d.far); put({ drink: d, extra: [] }); sound?.moment('heard'); if (d.item) void speak(word(content, d.item, sex)); };
    /** up to the counter, face to face with whoever works there; and a step back from it again */
    const order_ = (on: boolean, stay = false) => {
      const r = room, h = hudRef.current; if (!r?.on || r.busy) return; if (!on) { if (h.order) { if (!stay) r.bend(null); put({ order: null }); } return; }
      const who = staff.who(r.at)?.[0], p = gl.folk.cast.find((c) => c.name === who), j = JOBS[kindOf(r.at.key)]; if (!p || !j || !h.till) return; hands.release(); silence();
      r.bend([j.at[0], floorOf(r.at) + 1.5, j.at[1]], 0.12, 1.45, true); sound?.moment('heard'); put({ order: { name: content.person(p.name)?.name ?? p.name.charAt(0).toUpperCase() + p.name.slice(1), them: p.person.gender === 'man' ? 'm' : 'f', first: !mem.tills?.includes(h.till.id) }, drink: null, extra: [] });
    };
    const ordered = () => { const id = hudRef.current.till?.id; if (id && !mem.tills?.includes(id)) { mem.tills = [...(mem.tills ?? []), id]; keep(); } };
    const extra = (id: string) => { const h = hudRef.current; if (!h.drink) return; const on = h.extra.includes(id), clash = id === 'no-sugar' ? 'less-sweet' : id === 'less-sweet' ? 'no-sugar' : ''; put({ extra: on ? h.extra.filter((q) => q !== id) : [...h.extra.filter((q) => q !== clash), id] }); if (!on) void speak(word(content, id, sex)); };
    /** did the finger land on one of them? */
    const onDrink = (x: number, y: number): Drink | null => { const f = lastF, r = room; if (!f || !r || !hudRef.current.cafe) return null; const q = stageRef.current, up = Math.tan(f.fov / 2), c = f.cam, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp_ = Math.sin(c.pitch), t = r.at; let best: Drink | null = null, d0 = Math.max(26, q.h * 0.035); for (const d of DRINKS) { const w = r.st.world(t.side * (t.x - d.at[2]), onCounter(d.at, t.row)[1], t.z - t.side * d.at[0] * t.row[9] - r.st.z0), dx = w.x - c.x, dy = w.y - c.y, dz = w.z - c.z, a = dx * cy - dz * sy, l = dx * sy + dz * cy, e = l * cp + dy * sp_, u = dy * cp - l * sp_; if (e < 0.1 || e > 6) continue; const px = (a / e / (up * (q.w / q.h)) * 0.5 + 0.5) * q.w, py = (0.5 - (u / e / up) * 0.5) * q.h, m = Math.hypot(px - x, py - y) - (0.05 / e / up) * q.h * 0.5; if (m < d0) { d0 = m; best = d; } } return best; };
    const inside = { get on() { return !!room?.on; }, look: (dx: number, dy: number) => { const q = stageRef.current; room?.look(dx, dy, q.w, q.h, room.fov(q.w, q.h)); }, off: () => room?.letGo(), tap: (x: number, y: number) => { const q = stageRef.current; if (!room) return; const d = onDrink(x, y); if (d) { if (d !== hudRef.current.drink) sip(d); return; } if (room.bent) return; room.tap((x / q.w) * 2 - 1, 1 - (y / q.h) * 2, q.w, q.h, room.fov(q.w, q.h)); if (!mem.walked) { mem.walked = true; keep(); put({ walked: true }); } } };

    const think = (dt: number) => {
      const h = hudRef.current; if (h.phase !== 'ride') return; if (clockOn) you += dt;
      for (const e of ride.events) {
        if (e.t === 'enter') {
          route(); off = !!dest && !!meant && e.to !== meant && e.to !== ride.st.rev; meant = undefined; stopAsked = false; asked = ''; put({ ask: null, note: '', heard: null, turnBack: false });
          // told to go straight and you did: that is right, with nothing to tap
          if (h.mode === 'voice' && call) { const ok = (steerCall ?? 'straight') === call; heardT = 2.4; put({ calls: h.calls + 1, right: h.right + (ok ? 1 : 0), heard: { say: words[call], ok } }); if (!ok || !steerCall) sound?.moment(ok ? 'heard' : 'wrong'); if (h.calls + 1 >= CALLS) { ride.halt = Math.min(ride.st.L - 40, Math.max(60, ride.s + 45)); clockOn = false; } call = steerCall = null; }
        }
        if (e.t === 'stopped') { if (dest && Math.abs(ride.s - dest.s) < 3 && ride.st === dest.street) arrive(); else if (h.mode === 'voice' && hudRef.current.calls >= CALLS) { sound?.moment('arrive'); hands.release(); put({ phase: 'done', ask: null, heard: null, hint: false }); } else ride.go(); }
        if (e.t === 'near' || e.t === 'hit' || e.t === 'scrape' || e.t === 'joint' || e.t === 'bump' || e.t === 'horn') sound?.moment(e.t, { side: e.side, speed: e.speed }); if (e.t === 'node' && e.way !== 'straight') sound?.moment('turn', { side: e.way === 'left' ? -1 : 1 });
      }
      if (hudRef.current.phase !== 'ride' || (h.mode === 'voice' && hudRef.current.calls >= CALLS)) return;
      const key = `${ride.st.index}`, near = ride.ahead < Math.max(105, ride.v * 8.5), here = dest && ride.st === dest.street && ride.s <= dest.s + 4 && !ride.turn; // the last street: no more turns, say when to stop
      if (here) {
        if (h.ask) put({ ask: null }); const d = dest!.s - ride.s; ride.soft = d < 75 ? dest!.s : null;
        if (d < 75 && d > 5 && ride.halt === null) { if (!h.stop) put({ stop: true, note: '', turnBack: false }); if (!stopAsked) { stopAsked = true; sound?.moment('ask'); } }
        if (d <= 5 && ride.halt === null) { put({ stop: false }); if (stopAsked) tell('You rode past it'); stopAsked = false; ride.soft = null; if (d < 0) { off = true; route(); } }
      } else {
        if (hudRef.current.stop) put({ stop: false }); if (near && asked !== key && !ride.turn && !ride.next && !ride.around) { asked = key; const w = ride.ways; if (h.mode === 'voice') { call = w[Math.floor(Math.random() * w.length)]; steerCall = null; put({ ask: w, heard: null }); void speak(words[call]); } else { put({ ask: w, turnBack: false }); sound?.moment('ask'); } } if (ride.turn && h.ask) put({ ask: null });
      }
    };
    /** is turning round the quick way out? The map never thinks of it: that part is up to you */
    const worthTurning = (): false | 'behind' | 'quicker' => {
      if (!dest || !ride.canTurnBack || hudRef.current.ask || hudRef.current.stop) return false; const st = ride.st, d = dest.s - (st.L - ride.s); if (st === dest.street) return ride.s > dest.s + 4 && 'behind'; if (st.rev === dest.street && d > 45) return 'behind';
      return off && world.lead(st.rev, Math.min(st.L - 1, st.L - ride.s + 6), dest.street, dest.s).time + 7 < lead.time && 'quicker';
    };
    const paint = (dt: number) => {
      const p = ride.pose(), h = hudRef.current, z = ride.st.zone, k = Math.min(1, dt * 1.6); for (let i = 0; i < 3; i++) haze[i] += (z.haze[i] - haze[i]) * k; const view = framing(canvas.clientWidth, canvas.clientHeight), calm = reducedMotion ? 0.35 : 1;
      const e = eyeOf(ride, view, calm);
      fade += ((h.paused ? 0.45 : 1) - fade) * Math.min(1, dt * 3.5);
      const list: Word[] = []; if (sayWord) { const t = ride.time - wordAt, far = Math.abs(sayWord.z - ride.st.z(ride.s)); sayWord.in = Math.min(1, t / 0.55); if (t > 1.5 || (sayWord.on === ride.st.base && far < 21)) wordOut += dt * 1.5; sayWord.out = Math.min(1, wordOut); if (wordOut >= 1) sayWord = null; else list.push(sayWord); } if (goal && dest) list.push(goal);
      const end = ride.st.dir > 0 ? 1 : 0, bk = `${ride.st.index}`; if (boardFor !== bk) { boardFor = bk; gl.board(signsFor(world, all, ride.st).map(({ way: w, place }) => { const q = words.place(place.id); return { way: w, thai: q.thai, roman: q.roman }; })); }
      const f: Frame = { time: ride.time, dt, cam: e, on: ride.st, s: p.s, x: p.off + e.side, fov: e.fov, bike: { x: p.x, z: p.z, yaw: p.yaw, s: p.s, off: p.off }, speed: ride.v, rush: ride.rush * calm, cars: ride.cars, trains: ride.trains, signals: ride.signals, words: list, board: ride.ahead < 120 && ride.st.zone.id !== 'tunnel' ? { on: ride.st.base, end } : undefined, haze,
        cockpit: { on: true, eye: view.eye, turn: ride.bars.p, roll: e.rest + ride.sway.p * 0.5, bob: ride.bob.p * 0.6 + e.buzz * 3, kmh: ride.v * 3.6, gas: ride.gas, brake: ride.brake, look: ride.look.p * view.look * (canvas.clientHeight > canvas.clientWidth ? 0.47 : 0.6), dive: ride.dive.p * 0.5 }, hit: ride.hit * calm, fade: Math.min(1, fade), rain: 0.55 };
      if (!film) mapT -= dt; if (mapT <= 0 || film) {
        mapT = 0.031; mapOdd = !mapOdd; const m: MapView = { ...now(), yaw: p.yaw + ride.look.p * 0.2 }, b = ride.next === 'left' ? -1 : ride.next === 'right' ? 1 : 0; if (mapOdd || film) { drawPanel(pg, m, ride.v * 3.6, dest && h.phase === 'ride' && h.mode === 'map' ? allow - you : null, b && ride.time % 0.7 < 0.4 ? b : 0, '01:29'); gl.panelNew = true; }
        const c = mapCv.current; if (c && h.phase === 'ride' && h.mode !== 'voice') { const d = Math.min(2, devicePixelRatio), w = Math.round(c.clientWidth * d), hh = Math.round(c.clientHeight * d); if (w && hh) { if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; } const g = c.getContext('2d')!; g.clearRect(0, 0, w, hh); drawMap(g, w, hh, m, { r: 175 + Math.min(1, ride.v / 20) * 95, thick: (d * Math.min(180, c.clientWidth)) / 136, bg: '#08090b', still: reducedMotion, rich: true, ground: under, places: all }); } }
      }
      const px = Math.min(2.83, devicePixelRatio * 1.415, Math.sqrt(3.4e6 / Math.max(1, canvas.clientWidth * canvas.clientHeight))) * scale; /* twice the dots of the screen's own two-times grid, up to 3.4 million; a phone that cannot keep up steps down by itself */ if (!film || !gl.w) gl.resize(canvas.clientWidth * px, canvas.clientHeight * px); { const q = stageRef.current, size = { w: q.w, h: q.h, shape: q.shape }; for (const s of scenes.values()) s.glance(f, size); scene?.frame(f, size); if (!room?.on) f.gems = gems(dt); room?.frame(f, q.w, q.h); staff.frame(dt, f, q.w, q.h, room); if (behind.on) behind.frame(dt, f, q.w / q.h); } lastF = f; gl.draw(f); snap(); return f;
    };
    /** where you are, for any map */
    const now = (): MapView => { const p = ride.pose(); return { world, x: p.x, z: p.z, yaw: p.yaw, path, s: ride.turn ? Math.min(ride.st.L, p.s) : ride.s, dest: hudRef.current.mode === 'voice' ? null : dest, time: ride.time, bend: bendOf() }; };
    /** the first junction on the best way where you do not carry straight on, or the door itself */
    const bendOf = () => { if (!dest || hudRef.current.mode === 'voice' || ride.turn || path[0] !== ride.st) return null; let d = -ride.s; for (let i = 0; i < path.length; i++) { if (i === path.length - 1) return dest.s + d > 0 ? { way: 'straight' as Way, dist: dest.s + d } : null; d += path[i].L; const w = world.way(path[i], path[i + 1]); if (w && w !== 'straight') return { way: w, dist: d }; } return null; };
    const hear = (dt: number): SoundFrame => {
      const p = ride.pose(), h = hudRef.current, st = ride.st, z0 = st.z(ride.s), cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), list: (Emitter & { d: number })[] = [], push = (id: number, kind: Emitter['kind'], w: { x: number; y: number; z: number }, vx: number, vz: number, seed: number, size?: number) => { const dx = w.x - p.x, dz = w.z - p.z, x = dx * cs - dz * sn, z = dx * sn + dz * cs, d = Math.hypot(x, z); if (d < 75) list.push({ id, kind, x, y: w.y - p.y, z, vx: vx * cs - vz * sn, vz: vx * sn + vz * cs - ride.v, seed, size, d }); };
      for (const c of ride.cars) if (c.burst <= 0) { const w = c.on.world(c.x, 0.6, c.z - c.on.z0), y = w.yaw + c.yaw; push(c.id, c.kind.model as Emitter['kind'], w, Math.sin(y) * c.v, Math.cos(y) * c.v, c.seed); }
      const N = gl.city.noises, here = (b: typeof st, from: number, to: number) => { let i = 0, j = N.length; while (i < j) { const m = (i + j) >> 1; if (N[m].z < from) i = m + 1; else j = m; } for (; i < N.length && N[i].z < to; i++) { const n: Noise = N[i], w = b.world(n.x, n.y, n.z - b.z0); push(100000 + i, n.kind, w, 0, 0, n.seed, n.size); } };
      const b = st.base; here(b, z0 - 45, z0 + 60); for (const q of ride.ahead < 60 ? st.b.arms : ride.s < 45 ? st.a.arms : []) if (q && q.base !== b) here(q.base, q.dir > 0 ? q.z0 : q.z(60), q.dir > 0 ? q.z(60) : q.z0 + q.L); for (const t of ride.trains) push(99999, 'train', t.on.world(0, 11, t.z - t.on.z0), 0, 13, 0.4);
      list.sort((x, y) => x.d - y.d); const e = Math.min(ride.s, st.L - ride.s), tube = st.zone.id === 'tunnel' ? Math.min(1, Math.max(0, (e - 100) / 24)) : 0, zone = (({ river: 'temple', canal: 'temple', express: 'bridge', hill: 'beach', soi: 'street', milk: 'neon', heat: 'neon' } as Record<string, string>)[st.zone.id] ?? st.zone.id) as ZoneSound, zones: Partial<Record<ZoneSound, number>> = st.zone.id === 'tunnel' ? { tunnel: tube, street: 1 - tube } : { [zone]: 1 }, wall = st.zone.id === 'bridge' || st.zone.id === 'express' ? 40 : st.zone.id === 'tunnel' ? 8.2 : st.half + 1.2;
      return { t: ride.time, dt, v: ride.v, gas: ride.gas, brake: ride.brake, lean: ride.lean.p, wet: st.zone.wet, zones, walls: [Math.max(0.4, wall + ride.x), Math.max(0.4, wall - ride.x)], rush: ride.rush, pressure: h.mode === 'map' && dest && allow > 0 ? Math.min(1, Math.max(0, 1 - (allow - you - lead.time * 0.78) / 12)) : 0, paused: frozen(), emitters: list.slice(0, 40) };
    };
    const step = (dt: number, draw = true): Frame | null => {
      const h = hudRef.current; if (!frozen()) {
        const on = h.phase === 'ride', i = hands.read(on ? dt : 0), clear = !ride.turn && ride.ahead > 24 && ride.s > 22; // off the clock the bike rolls to a stop, but never in the middle of a junction. While you are in a shop it waits where you left it
        if (path[0] === ride.st) meant = path[1]; if (on) lean(i.steer, dt); ride.step(dt, on && !room ? i : { steer: 0, gas: 0, brake: clear || (room && !ride.turn) ? 1 : 0 }); if (dest) { const was = lead, q = ride.turn; if (!q) { lead = world.lead(ride.st, Math.min(ride.st.L, ride.s), dest.street, dest.s); bendT = null; } else { if (!bendT) bendT = was; const k = Math.min(1, q.u / q.len), z = world.lead(q.to, q.out, dest.street, dest.s); lead = { dist: bendT.dist + (z.dist - bendT.dist) * k, time: bendT.time + (z.time - bendT.time) * k }; } } /* the time a corner is given runs out along the corner, never all at once at its end */ if (dest && !ride.turn && path[0] !== ride.st) route(); think(dt);
        if (noteT > 0 && (noteT -= dt) <= 0) put({ note: '' }); if (playing > 0 && (playing -= dt) <= 0) put({ playing: null }); if (heardT > 0 && (heardT -= dt) <= 0 && on) put({ heard: null }); if (on && !mem.steered && hands.used > 0.9) { mem.steered = true; keep(); }
      } else ride.events.length = 0;
      for (const s of scenes.values()) s.watch(ride, s.place === dest && (hudRef.current.phase === 'done' || hudRef.current.phase === 'visit'), dt); scene?.step(dt); room?.step(dt);
      const f = draw ? paint(dt) : null; if (draw) sound?.frame(hear(dt));
      hudT -= dt; if (hudT <= 0) {
        hudT = 0.12; offerDoor(); const h2 = hudRef.current; if (h2.phase === 'ride' && !frozen()) { const worth = h2.mode === 'voice' ? false as const : worthTurning(); put({ left: clock(allow - you), behind: Math.round(you + lead.time * 0.82 - allow), best: bestWay(), turnBack: worth, room: h2.mode === 'free' && !dest && ride.canTurnBack, hint: !mem.steered && !h2.ask && !h2.stop && !worth }); }
        if (ear) { const want = h2.paused ? [] : h2.phase === 'where' ? (h2.heard ? [] : h2.picks.map((q) => q.id)) : h2.phase !== 'ride' ? [] : h2.sheet ? all.map((q) => q.id) : h2.stop ? ['stop'] : h2.mode !== 'voice' && !ride.turn && !ride.late && ride.ahead < 150 ? ride.ways : []; ear.want(want); if (h2.keen !== want.length > 0) put({ keen: want.length > 0 }); hearing = want.length > 0 && ear.speaking; sound?.listen(hearing); } else { if (h2.keen) put({ keen: false }); if (hearing) { hearing = false; sound?.listen(false); } }
      }
      if (ear) { const lv = String(Math.min(1, ear.level * 9)); ring.current?.style.setProperty('--lv', lv); micRing.current?.style.setProperty('--lv', lv); } return f;
    };
    let shownW = 0, shownH = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); if (film) return; const dt = Math.max(0, Math.min(0.1, (t - last) / 1000)); last = t; feel(); pace = Math.min(1, pace + dt / 0.9); const w = canvas.clientWidth, hh = canvas.clientHeight, same = w === shownW && hh === shownH; shownW = w; shownH = hh;
      // nothing to redraw behind a menu once it has settled: the phone can rest
      still = frozen() && same ? still + dt : 0; if (still > 1.2 || (still > 0 && hudRef.current.sheet)) { step(dt, false); sound?.frame(hear(dt)); return; }
      step(dt * (hudRef.current.phase === 'ride' ? pace * pace * (3 - 2 * pace) : 1));
      // a machine that cannot keep up draws fewer dots: found out in the first second or two, and remembered for the next ride
      if (dt > 0) hist.push(dt); if (hist.length >= (quick > 0 ? 18 : 50)) { const m = hist.sort((a, b) => a - b)[hist.length >> 1]; hist = []; quick--; if (m > 0.0225 && scale > LEAST) { slow++; if (slow > 1 || quick > 0) { scale = Math.max(LEAST, scale * (m > 0.034 ? 0.72 : 0.86)); fit(); slow = 0; } } else if (m < 0.0172 && scale < 1) { slow--; if (slow < -4) { scale = Math.min(1, scale * 1.08); fit(); slow = 0; } } else slow = 0; if (quick <= 0) saveFit(); }
    };
    raf = requestAnimationFrame(loop);
    /** the ring under your thumb: only there while you steer */
    const feel = () => { const el = thumb.current; if (!el) return; const f = live() ? hands.stick.fingers[0] : undefined; if (!f) { if (el.dataset.on) delete el.dataset.on; return; } el.dataset.on = '1'; el.style.transform = `translate(${f.x0}px, ${f.y0}px)`; (el.firstElementChild as HTMLElement).style.transform = `translate(${f.x - f.x0}px, ${f.y - f.y0}px)`; };
    const gentle = () => { pace = 0; hands.release(); };
    /** the screen changed shape under you: let go of everything, and pick up again softly */
    const steady = (flipped: boolean) => { hands.release(); const s = stageRef.current; hands.stick.reach = Math.min(84, Math.max(62, Math.min(s.w, s.h) * 0.19)); if (flipped) pace = 0; };
    steady(false);
    const pause = (v = !hudRef.current.paused) => { const h = hudRef.current; if (h.phase !== 'ride' || h.paused === v) return; if (v) { hands.release(); micOff(); put({ paused: true, sheet: false, pick: null }); sound?.on(false); } else { gentle(); put({ paused: false }); sound?.solo(false); sound?.on(true); wake(); } };
    /** back from anywhere: the sound, the screen lock and the microphone all have to be asked for again */
    const wake = () => { if (document.hidden || closed) return; if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {}); if (ctx) awake(); const h = hudRef.current; if (mem.mic === 'yes' && h.mode !== 'voice' && !h.paused && ['hello', 'where', 'ride'].includes(h.phase) && h.mic === 'off') void micState().then((s) => { if (s === 'granted' && !closed && !hudRef.current.paused) micOn(); }); };
    const sheet = (v: boolean) => { const h = hudRef.current; if (h.phase !== 'ride' || h.mode === 'voice' || h.sheet === v) return; if (v) { hands.release(); if (h.paused) { put({ paused: false }); sound?.solo(false); sound?.on(true); wake(); } put({ sheet: true, pick: null, note: '' }); } else { gentle(); put({ sheet: false, pick: null, note: '' }); } };
    const pick = (id: string | null) => { if (!id) { put({ pick: null }); return; } const p = at(id), r = world.lead(ride.st, Math.min(ride.st.L, ride.s), p.street, p.s); learn(id); put({ pick: { id, path: r.path, time: r.time } }); void speak(words.place(id)); };
    const title = () => { if (behind.on) sound?.tune(tuned.on ? tuned.song ?? 'heart' : null); behind.end(); telling.glow(0); talk++; if (scene || room) silence(); scene?.reset(); scene = null; visit = null; room = null; doorAt = null; sound?.place(null); hands.release(); ride.halt = null; ride.next = null; call = steerCall = null; setDest(null); micOff(); sound?.solo(false); sound?.on(true); if (guard) { guard = false; history.back(); } put({ phase: 'title', heard: null, note: '', paused: false, sheet: false, pick: null, ask: null, stop: false, turnBack: false, hint: false, door: null, shop: null }); };

    const key = (e: KeyboardEvent, down: boolean) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (room?.on) { if (!down) { room.key(k, false); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; if (k === 'Escape') { if (!e.repeat) (room.bent ? sip(null) : goOut()); } else if (room.key(k, true)) e.preventDefault(); return; } if (!down) { hands.key(k, false); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; const h = hudRef.current;
      if (h.phase !== 'ride') return; if (k === 'Escape' || k === 'p') { if (!e.repeat) { if (h.sheet) sheet(false); else pause(); } return; } if (k === 'm' && !e.repeat) { sheet(!h.sheet); return; } if (frozen()) return; // in a menu the keys belong to the menu
      if (hands.key(k, true)) { e.preventDefault(); return; } if (e.repeat) return; if (k === 'q' || k === '1') order('left', false); else if (k === '2') order('straight', false); else if (k === 'e' || k === '3') order('right', false); else if (k === ' ') { e.preventDefault(); if (h.mode === 'voice') { if (call) void speak(words[call]); } else order('stop', false); } else if (k === 'u') turnBack(); else if (k === 'Enter' && doorAt && !(e.target as Element).closest?.('button')) goIn();
    }, kd = (e: KeyboardEvent) => key(e, true), ku = (e: KeyboardEvent) => key(e, false); addEventListener('keydown', kd); addEventListener('keyup', ku);
    // a call, another app, a locked screen: let go of the bars and wait
    const hidden = () => { if (document.hidden) { hands.release(); room?.release(); pause(true); micOff(); sound?.on(false); } else { if (!hudRef.current.paused) sound?.on(true); wake(); } }, blur = () => { hands.release(); room?.release(); if (!film) pause(true); }, touched = () => { if (ctx && ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {}); };
    /** the phone's own back button or swipe: first it pauses, and only then does it end the ride */
    const popped = () => { if (!guard) return; const h = hudRef.current; if (h.phase === 'visit') { history.pushState({ night: 1 }, '', location.href); remount(); return; } if (h.phase === 'inside') { history.pushState({ night: 1 }, '', location.href); if (h.drink) sip(null); else if (h.order) order_(false); else goOut(); return; } if (h.phase === 'ride' && !h.paused) { history.pushState({ night: 1 }, '', location.href); if (h.sheet) sheet(false); else pause(true); } else { guard = false; title(); } };
    document.addEventListener('visibilitychange', hidden); addEventListener('blur', blur); addEventListener('pagehide', blur); addEventListener('popstate', popped); addEventListener('pointerdown', touched, true);
    const leave = () => { talk++; if (guard) { guard = false; addEventListener('popstate', () => back('/explore'), { once: true }); history.back(); } else back('/explore'); };
    const api = { telling, world, ride, gl, all, words, hands, mem, content, start, order, choose, speak, pause, sheet, pick, turnBack, step, hear, afterWords, answer, useMic, tapMic, greet, micOn, steady, leave, title, now, live, dismount, remount, goIn, goOut, tapped, inside, sip, extra, order_, ordered, staff, get room() { return room; }, doors, doorHere, canVisit: () => visitable(dest), get visit() { return visit; }, get scene() { return scene; }, place: () => dest,
      hand: () => { mem.hand = mem.hand ? undefined : 'left'; keep(); put({ hand: mem.hand ?? 'right' }); },
      again: () => { if (scene || room) return; sound?.place(null); talk++; put({ phase: 'where', picks: offer(), place: null, heard: null, note: '' }); setDest(null); void speak(words.ton.where); }, on: () => { if (scene || room) return; sound?.place(null); setDest(null); put({ mode: 'free' }); go(); }, drop: () => { setDest(null); sheet(false); },
      repeat: () => { if (call) void speak(words[call]); }, radio: (step: -1 | 0 | 1) => { const L = sound?.songs ?? []; if (step === 0) tuned.on = !tuned.on; else if (L.length) { tuned.on = true; const k = L.findIndex((c) => c.id === tuned.song); tuned.song = L[(k + step + L.length) % L.length].id; } saveRadio(); sound?.tune(tuned.on ? tuned.song : null); if (hudRef.current.paused) sound?.solo(tuned.on); return tunedTo(); }, tunedTo: () => tunedTo(), film: (v: boolean) => { film = v; pace = 1; }, audioCtx: () => ctx, wire: (r: Sound | null) => { sound = r; }, micShown: () => put({ mic: 'on' }), get dest() { return dest; }, setDest, go, steerable: () => !ride.stopped,
      close: () => { closed = true; cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', ku); document.removeEventListener('visibilitychange', hidden); removeEventListener('blur', blur); removeEventListener('pagehide', blur); removeEventListener('popstate', popped); removeEventListener('pointerdown', touched, true); ear?.close(); sound?.dispose(); void ctx?.close(); void lock?.release().catch(() => {}); gl.dispose(); } };
    if (import.meta.env.DEV) (window as unknown as { __night: unknown }).__night = { ...api, lead: () => lead, get dest() { return dest; }, get scene() { return scene; }, get visit() { return visit; }, get room() { return room; } }; return api;
  }

  // Fingers. A slide is always steering, wherever it starts; only a clean tap presses a button. The taps are ours, not the
  // browser's: with one thumb already down, a phone never sends a click for the other.
  const taps = useRef(new Map<number, { x: number; y: number; b: HTMLElement }>()), mute = useRef(0), chipsAt = useRef(0); const chipsUp = !!(hud.ask || hud.stop || hud.turnBack); useEffect(() => { if (chipsUp) chipsAt.current = performance.now(); }, [chipsUp]);
  const spot = (e: React.PointerEvent) => toStage(stageRef.current, e.clientX, e.clientY), grab = (e: React.PointerEvent) => { try { root.current?.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ } };
  const eyes = useRef<{ id: number; x: number; y: number; x0: number; y0: number; t: number; moved: boolean } | null>(null), press = useRef<{ id: number; x: number; y: number; t: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    const g = game.current; if (g?.inside.on) { if (e.button > 0 || eyes.current || (e.target as Element).closest('button')) return; const p = spot(e); eyes.current = { id: e.pointerId, ...p, x0: p.x, y0: p.y, t: performance.now(), moved: false }; grab(e); return; } if (!g?.live() || e.button > 0) return; const b = (e.target as Element).closest('button'), p = spot(e);
    if (b && !(b.closest('.nr-ask') && performance.now() - chipsAt.current < 260)) { taps.current.set(e.pointerId, { ...p, b }); return; } if (b) mute.current = Infinity; // it slid in under a thumb that was already on its way down
    press.current = { id: e.pointerId, ...p, t: performance.now() }; g.hands.stick.down(e.pointerId, p.x, p.y); grab(e);
  };
  const move = (e: React.PointerEvent) => { const g = game.current; if (!g) return; const p = spot(e), v = eyes.current; if (v?.id === e.pointerId) { if (!v.moved && Math.hypot(p.x - v.x0, p.y - v.y0) > 9) { v.moved = true; v.x = p.x; v.y = p.y; } if (v.moved) { g.inside.look(p.x - v.x, p.y - v.y); v.x = p.x; v.y = p.y; } return; } const m = taps.current.get(e.pointerId); if (m) { if (Math.hypot(p.x - m.x, p.y - m.y) < 13) return; taps.current.delete(e.pointerId); mute.current = Infinity; if (g.live()) { g.hands.stick.down(e.pointerId, m.x, m.y); grab(e); } } g.hands.stick.move(e.pointerId, p.x, p.y); };
  const lift = (e: React.PointerEvent) => { const v = eyes.current; if (v?.id === e.pointerId) { eyes.current = null; const g = game.current; g?.inside.off(); if (!v.moved && e.type === 'pointerup' && performance.now() - v.t < 450) g?.inside.tap(v.x0, v.y0); return; } const q = press.current; if (q?.id === e.pointerId) { press.current = null; const p = spot(e); if (e.type === 'pointerup' && performance.now() - q.t < 320 && Math.hypot(p.x - q.x, p.y - q.y) < 11) game.current?.tapped(q.x, q.y); } const m = taps.current.get(e.pointerId); taps.current.delete(e.pointerId); game.current?.hands.stick.up(e.pointerId); if (m && e.type === 'pointerup' && m.b.isConnected) { mute.current = 0; m.b.click(); mute.current = performance.now() + 350; } else if (mute.current === Infinity) mute.current = performance.now() + 350; };
  const none = (e: React.TouchEvent) => { if (!e.touches.length) { taps.current.clear(); game.current?.hands.stick.clear(); } }; // no finger on the glass, nothing held: whatever the browser forgot to say
  useEffect(() => { const r = root.current!; const stop = (e: Event) => e.preventDefault(), slide = (e: TouchEvent) => { if (e.cancelable && !(e.target as Element).closest('[data-scroll]')) e.preventDefault(); }; r.addEventListener('touchmove', slide, { passive: false }); for (const n of ['gesturestart', 'contextmenu', 'dragstart', 'selectstart']) r.addEventListener(n, stop); return () => { r.removeEventListener('touchmove', slide); for (const n of ['gesturestart', 'contextmenu', 'dragstart', 'selectstart']) r.removeEventListener(n, stop); }; }, []);

  const g = game.current, say = g?.words, [, setTuned] = useState(0), tuned = hud.paused ? g?.tunedTo() : undefined;
  const span = (n: number) => (n < 60 ? `${n}s` : clock(n)), lead = hud.behind > 0 ? `${span(hud.behind)} behind` : hud.behind < 0 ? `${span(-hud.behind)} ahead` : 'level', hot = hud.mic === 'on' && <span ref={ring} className="nr-mic" />, picked = hud.pick && g?.all.find((p) => p.id === hud.pick!.id);
  const canTip = touchy && stage.vw < stage.vh && stage.vw < 700, panel = !['load', 'ride', 'meet', 'story', 'phone'].includes(hud.phase);
  const box: React.CSSProperties = { width: stage.w, height: stage.h, transform: stage.turn === 1 ? `translateX(${stage.vw}px) rotate(90deg)` : stage.turn === -1 ? `translateY(${stage.vh}px) rotate(-90deg)` : undefined, ['--u' as string]: `${stage.w / 100}px` };
  return (
    <div ref={root} className="nr" onPointerDown={down} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift} onLostPointerCapture={(e) => { if (e.target === root.current) lift(e); }} onTouchEnd={none} onTouchCancel={none} onClickCapture={(e) => { if (performance.now() < mute.current && e.detail > 0) { e.stopPropagation(); e.preventDefault(); } }}>
    <div className={`nr-stage ${hud.phase}`} data-shape={stage.shape} data-turn={stage.turn} data-hand={hud.hand} style={box}>
      <canvas ref={cv} className="nr-view" role="img" aria-label="The road ahead" />
      {err && <div className="nr-panel"><h1>{err === 'webgl2' ? 'This one needs a newer browser' : 'The city didn’t load'}</h1><p>{err === 'webgl2' ? 'The ride is drawn in 3D and this device can’t open it.' : 'It needs a connection the first time. After that it works offline.'}</p><div className="nr-row">{err !== 'webgl2' && <button className="nr-go" onClick={() => location.reload()}>Try again</button>}<button className="nr-go" onClick={() => back('/explore')}>Back</button></div></div>}
      {hud.phase === 'load' && !err && <div className="nr-wait"><span>Starting the bike</span></div>}

      {hud.phase === 'title' && <div className="nr-panel nr-title">
        <p className="nr-tag">01:29, down by the bay</p><h1 className="nr-name" lang="th">ขี่รถกลางคืน</h1><p className="nr-say"><i>kìi rót glaang-kʉʉn</i>Night ride</p>
        <div className="nr-modes">
          <button onClick={() => void g!.start('map')}><b>Beat the map</b><small>The map shows the best way. Say it in Thai and the bike goes there.</small></button>
          <button onClick={() => void g!.start('voice')}><b>Follow the voice</b><small>No map. Listen, and turn where you’re told.</small></button>
          <button onClick={() => void g!.start('free')}><b>Just ride</b><small>The whole city. Slow down where a lotus hangs, and go inside.</small></button>
          {TWO_NIGHTS && (() => { const one = ready(1, knows), new2 = tale ? unread(tale).length : 0, held = tale && !tale.ended && waits(tale, knows) ? ready(2, knows) : null, shut = !tale && !one.open ? one : held; return <button disabled={!!shut} onClick={() => put({ phase: !tale ? 'meet' : tale.ended ? 'phone' : 'story' })}><b>{tale?.ended ? 'Your phone' : 'Two nights'}{new2 > 0 && <em className="nr-new">{new2} new</em>}</b><small>{shut ? `${tale ? 'The second night opens' : 'Opens'} when you know a few more words: ${shut.known} of ${Math.ceil(shut.of * 0.7)}.` : !tale ? 'A story. Two nights out, two people, and what you say decides how it goes.' : tale.ended ? 'Messages from the people you met.' : 'Carry on where you left off.'}</small></button>; })()}
        </div>
      </div>}
      {hud.phase === 'meet' && <Meet you={sex} name="" adult={settings.adult} go={(c: Choice) => { keepTale(begin(c)); put({ phase: 'story' }); }} back={() => put({ phase: 'title' })} />}
      {hud.phase === 'story' && tale && <StoryPanel world={g!.telling} kept={tale} save={keepTale} stage={stage} leave={() => g!.title()} done={() => { g!.title(); put({ phase: 'phone' }); }} />}
      {hud.phase === 'phone' && tale && <Phone kept={tale} save={keepTale} photo={(id) => photosOf(store)[id]} close={() => put({ phase: 'title' })} />}

      {hud.phase === 'words' && say && (() => { const four = [say.left, say.straight, say.right, say.stop], s = four[hud.met], done = hud.met === 3; return <div className="nr-panel nr-words">
        <p className="nr-tag">Four things to say, {hud.met + 1} of 4</p>
        <button className="nr-card" onClick={() => void g!.speak(s)} aria-label={`Hear ${s.en}`}><span className="nr-arrow"><Glyph d={done ? SQUARE : ARROW[WAYS[hud.met]]} /></span><Line s={s} big /></button>
        <div className="nr-row"><button className="nr-ghost" onClick={() => void g!.speak(s)}>Hear it again</button><button className="nr-go" onClick={() => { if (done) void g!.afterWords(); else { put({ met: hud.met + 1 }); void g!.speak(four[hud.met + 1]); } }}>{done ? 'Got it' : 'Next'}</button></div>
      </div>; })()}

      {hud.phase === 'mic' && <div className="nr-panel"><p className="nr-tag">Your microphone</p><h1>Say it out loud</h1><p>The bike turns when it hears you say the way in Thai. Your voice stays on this device and nothing is kept.</p><div className="nr-row"><button className="nr-ghost" onClick={() => g!.answer(false)}>Tap instead</button><button className="nr-go" onClick={() => g!.answer(true)}>Use the microphone</button></div></div>}

      {hud.phase === 'hello' && say && <div className="nr-panel nr-talk"><p className="nr-who">Ton</p><button className="nr-card" onClick={() => void g!.speak(say.ton.hello)}><Line s={say.ton.hello} big /></button><button className="nr-reply" onClick={() => { void g!.speak(say.hello).then((t) => setTimeout(() => g!.greet(), t * 1000 + 300)); }}><Line s={say.hello} /></button></div>}
      {hud.phase === 'where' && say && <div className="nr-panel nr-talk"><p className="nr-who">Ton</p><button className="nr-card" onClick={() => void g!.speak(say.ton.where)}><Line s={say.ton.where} big /></button>
        <p className="nr-tag">{hud.note && !hud.heard ? hud.note : hud.mic === 'on' ? 'Say one, or tap it' : 'Tap one'}{hot}</p>
        <div className="nr-picks">{hud.picks.map((p) => <button key={p.id} className="nr-reply" disabled={!!hud.heard} data-on={hud.heard?.say.id === p.id || undefined} onClick={() => g!.choose(p, false)}><Line s={say.go(p.id)} /></button>)}</div></div>}

      {hud.phase === 'ride' && say && <div className="nr-hud" inert={hud.paused || hud.sheet}>
        <div className="nr-top">
          <div className="nr-left"><div className="nr-pair"><button className="nr-icon" onClick={() => g!.pause()} aria-label="Pause"><Glyph d="M9 6 V18 M15 6 V18" /></button>
            {hud.mode !== 'voice' && <button ref={micRing} className="nr-icon nr-ear" data-mic={hud.mic === 'on' ? (hud.keen ? 'now' : 'on') : hud.mic === 'wait' ? 'wait' : 'off'} onClick={() => g!.tapMic()} aria-pressed={hud.mic === 'on'} aria-label="Microphone"><Glyph d={hud.mic === 'on' || hud.mic === 'wait' ? MIC : NO_MIC} /></button>}</div>
            {hud.mode === 'map' && <div className="nr-time"><b>{hud.left}</b><span data-bad={hud.behind > 0 || undefined}>{lead}</span></div>}
            {hud.mode === 'voice' && <div className="nr-time"><b>{hud.right}<em>/{CALLS}</em></b><span>correct</span></div>}
            {hud.mode === 'free' && !hud.place && <button className="nr-icon" aria-disabled={!hud.room} onClick={() => g!.turnBack()} aria-label="Turn round"><Glyph d={ROUND} /></button>}</div>
          {hud.mode !== 'voice' && <button className="nr-map" onClick={() => g!.sheet(true)} aria-label={hud.place ? `Map. Going to ${hud.place.en}` : 'Map. Where to?'}><canvas ref={mapCv} /><span>{hud.place ? <><b lang="th">{hud.place.thai}</b><i>{hud.place.roman}</i></> : <i>Where to?</i>}</span></button>}
        </div>
        {(hud.ask || hud.stop || hud.turnBack) && <div className="nr-ask" data-one={!hud.ask || undefined}>
          {hud.ask && hud.mode === 'voice' ? <button className="nr-again" onClick={() => g!.repeat()}>Listen, then turn. Tap to hear it again</button> : <p>{hud.note || (hud.stop ? (hud.mic === 'on' ? 'Nearly there. Say it' : 'Nearly there') : hud.ask ? (hud.mic === 'on' ? 'Which way? Say it' : 'Which way?') : hud.turnBack === 'behind' ? 'It’s behind you' : 'Quicker the other way')}{!hud.turnBack && hot}</p>}
          <div className="nr-chips">{hud.stop ? <button className="best" onClick={() => g!.order('stop', false)}><Glyph d={SQUARE} /><span><b lang="th">{say.stop.thai}</b><i>{say.stop.roman}</i></span></button> : hud.ask ? WAYS.map((w) => !hud.ask!.includes(w) ? <i key={w} className="nr-gap" /> : <button key={w} className={hud.mode === 'map' && hud.best === w ? 'best' : ''} aria-label={EN[w]} onClick={() => g!.order(w, false)}><Glyph d={ARROW[w]} />{hud.mode !== 'voice' && <span><b lang="th">{say[w].thai}</b><i>{say[w].roman}</i></span>}</button>) : <button onClick={() => g!.turnBack()}><Glyph d={ROUND} /><span>Turn round</span></button>}</div>
        </div>}
        {hud.heard && !hud.ask && hud.mode === 'voice' && <p className="nr-low" data-ok={hud.heard.ok || undefined}><Glyph d={ARROW[hud.heard.say.id as Way]} /><b lang="th">{hud.heard.say.thai}</b><i>{hud.heard.say.roman}</i></p>}
        {hud.door && !chipsUp && !hud.note && <div className="nr-door"><button onClick={() => g!.goIn()} aria-label={`Go inside: ${hud.door.en}`}><small>Go inside</small><b lang="th">{hud.door.thai}</b><i>{hud.door.roman}</i></button></div>}
        {hud.note && !chipsUp && <p className="nr-low" role="status">{hud.note}</p>}
        {hud.playing && !hud.note && !hud.heard && !hud.hint && !chipsUp && !hud.door && <p className="nr-low nr-song"><b lang="th">{hud.playing.thai}</b><i>{hud.playing.roman}</i><small>{hud.playing.en}</small></p>}
        {hud.hint && !hud.note && !hud.heard && !chipsUp && !hud.door && <p className="nr-low">{touchy ? 'Slide to steer. Up is faster, down brakes.' : 'Arrow keys steer, speed up and brake.'}{hud.mode === 'free' && ' Lean into a turn to take it.'}</p>}
      </div>}
      <div ref={thumb} className="nr-thumb" aria-hidden="true"><i /></div>

      {hud.phase === 'ride' && say && hud.sheet && <div className="nr-sheet" role="dialog" aria-label="Map">
        <div className="nr-sheet-map"><CityMap ref={big} world={g!.world} places={g!.all} word={say.place} now={g!.now} stage={() => stageRef.current} picked={hud.pick?.id ?? null} path={hud.pick?.path ?? NOWHERE} onPick={g!.pick} still={reducedMotion} />
          <button className="nr-icon nr-fit" onClick={() => big.current?.fit()} aria-label="The whole city, or back to you"><Glyph d={WHOLE} /></button></div>
        <div className="nr-foot">
          {picked ? <><button className="nr-card" onClick={() => void g!.speak(say.place(picked.id))} aria-label={`Hear ${say.place(picked.id).en}`}><Line s={say.place(picked.id)} /></button>{g!.dest === picked ? <button className="nr-ghost" onClick={() => g!.drop()}>Don’t go there</button> : <button className="nr-go" onClick={() => g!.choose(picked, false)}>Ride there</button>}<p className="nr-far">{hud.pick!.time < 50 ? 'Under a minute away' : `About ${Math.round(hud.pick!.time / 60) || 1} min away`}</p></>
            : <><p>{hud.note || (hud.mic === 'on' ? 'Say where, or tap it' : 'Tap somewhere to go')}{hot}</p>{hud.place && <p className="nr-far">Going to <b lang="th">{hud.place.thai}</b> {hud.place.roman}</p>}</>}
        </div>
      </div>}

      {hud.phase === 'ride' && hud.paused && <div className="nr-panel nr-pause" role="dialog" aria-label="Paused"><h1>Paused</h1>
        <div className="nr-rows">
          {hud.mode !== 'voice' && <button onClick={() => g!.sheet(true)}><b>Map</b></button>}
          <div className="nr-radio"><button onClick={() => { g!.radio(0); setTuned((n) => n + 1); }} aria-label={tuned?.on ? 'Turn the music off' : 'Turn the music on'}><b>Music</b><span>{!tuned?.on ? 'Off' : tuned.title ? <><i lang="th">{tuned.title.thai}</i> {tuned.title.roman}<small>{tuned.title.en}</small></> : 'On'}</span></button><button onClick={() => { g!.radio(-1); setTuned((n) => n + 1); }} aria-label="Previous song"><Glyph d="M15 5l-7 7 7 7" /></button><button onClick={() => { g!.radio(1); setTuned((n) => n + 1); }} aria-label="Next song"><Glyph d="M9 5l7 7-7 7" /></button></div>
          {hud.mode !== 'voice' && <button disabled={hud.mic === 'blocked'} onClick={() => g!.useMic(!hud.ears)}><b>Microphone</b><span>{hud.mic === 'blocked' ? 'Blocked by the browser' : hud.mic === 'wait' ? 'Starting' : hud.ears ? 'On' : 'Off'}</span></button>}
          <button onClick={() => g!.hand()}><b>Buttons</b><span>{hud.hand === 'left' ? 'For the left hand' : 'For the right hand'}</span></button>
          {canTip && <button onClick={tip}><b>Screen</b><span>{stage.turn ? 'Sideways' : 'Upright'}</span></button>}
        </div>
        <div className="nr-row"><button className="nr-ghost" onClick={() => g!.title()}>End the ride</button><button className="nr-go" onClick={() => g!.pause(false)}>Ride on</button></div></div>}

      {hud.phase === 'inside' && hud.order && hud.till && <Counter key={hud.till.id} shop={hud.till} stage={stage} name={hud.order.name} them={hud.order.them} you={sex} first={hud.order.first} done={() => g!.ordered()} back={() => g!.goOut()} look={hud.cafe ? (o) => { const d = poured(o); if (d) { g!.order_(false, true); g!.sip(d); } } : undefined} />}
      {hud.phase === 'inside' && hud.shop && !hud.order && <div className="nr-in" data-near={hud.drink ? '' : undefined} data-side={stage.w > stage.h * 1.05 ? '' : undefined} data-low={stage.h < (stage.w > stage.h ? 345 : 600) ? '' : undefined}>
        {hud.drink ? <i /> : hud.shop.clips.length ? <button className="nr-card" onClick={() => void g!.speak(hud.shop!)} aria-label={`Hear ${hud.shop.en}`}><SaidLine s={hud.shop} c={content!} /></button> : <div className="nr-card"><Line s={hud.shop} big /></div>}
        {hud.drink ? <Pouring d={hud.drink} extra={hud.extra} c={content!} sex={sex} hear={(say) => void g!.speak(say)} add={(id) => g!.extra(id)} to={(d) => g!.sip(d)} /> : <div className="nr-infoot"><p data-off={hud.walked || undefined}>{touchy ? 'Tap the floor to walk there. Drag to look around.' : 'Click the floor to walk there. Drag to look around.'}</p><div className="nr-two">{hud.till && <button className="nr-go" onClick={() => g!.order_(true)}>{orders(hud.till) ? 'Order something' : 'Say hello'}</button>}{hud.cafe && <button className="nr-ghost" onClick={() => g!.sip(DRINKS[0])}>See the drinks</button>}{!hud.cafe && <button className={hud.till ? 'nr-ghost' : 'nr-go'} onClick={() => g!.goOut()}>Back outside</button>}</div></div>}
      </div>}

      {hud.phase === 'done' && say && <div className="nr-panel nr-done">
        {hud.mode === 'voice' ? <><p className="nr-tag">Follow the voice</p><h1>{hud.right} of {CALLS}</h1><p>{hud.right === CALLS ? 'Every turn, by ear alone.' : hud.right > 5 ? 'Nearly all of them, by ear alone.' : 'Ride it again: the three words come quickly.'}</p></> : <><p className="nr-tag">You’re there</p>{hud.place && <button className="nr-card" onClick={() => g!.dest && void g!.speak(say.place(g!.dest.id))}><SaidLine s={hud.place} c={content} /></button>}{hud.mode === 'map' && <div className="nr-score"><div><b>{clock(hud.you)}</b><span>You</span></div><div><b>{clock(hud.map)}</b><span>The map</span></div></div>}{hud.mode === 'map' && <p>{hud.you < hud.map ? `You beat it by ${count(hud.map - hud.you)}.` : `The map had you by ${count(hud.you - hud.map)}.`}</p>}</>}
        {hud.mode !== 'voice' && !hud.been && g!.canVisit() && <button className="nr-go nr-off" onClick={() => g!.dismount()}>Get off and talk to {content.person(VISITS[g!.dest!.id].who)!.name}</button>}
        {hud.mode !== 'voice' && hud.door && <button className="nr-ghost nr-off" onClick={() => g!.goIn()}>Go inside</button>}
        <div className="nr-row"><button className="nr-ghost" onClick={() => g!.title()}>Menu</button>{hud.mode === 'voice' ? <button className="nr-go" onClick={() => void g!.start('voice')}>Ride again</button> : <button className={!hud.been && g!.canVisit() ? 'nr-ghost' : 'nr-go'} onClick={() => (hud.mode === 'map' ? g!.again() : g!.on())}>{hud.mode === 'map' ? 'Where next?' : 'Ride on'}</button>}</div>
      </div>}

      {hud.phase === 'visit' && g?.visit && <VisitPanel talk={g.visit} visit={VISITS[g.visit.scene.place.id]} stage={stage} />}
      {panel && !err && <div className="nr-bar">{canTip && hud.phase !== 'visit' && hud.phase !== 'inside' ? <button className="nr-icon nr-tip" onClick={tip} aria-label={stage.turn ? 'Play upright' : 'Play sideways'}><Glyph d={TIP} />{!stage.turn && <span>Play sideways</span>}</button> : <i />}<button className="nr-icon" onClick={() => (hud.phase === 'title' || hud.phase === 'load' ? g!.leave() : hud.phase === 'visit' ? g!.remount() : hud.phase === 'inside' ? (hud.order ? g!.order_(false) : g!.goOut()) : g!.title())} aria-label={hud.phase === 'title' ? 'Leave' : hud.phase === 'inside' ? 'Back outside' : hud.phase === 'visit' ? 'Back on the bike' : 'Back to the menu'}><Glyph d={CROSS} /></button></div>}
      {hud.sheet && <div className="nr-bar"><i /><button className="nr-icon" onClick={() => g!.sheet(false)} aria-label="Close the map"><Glyph d={CROSS} /></button></div>}
      {(hud.phase === 'load' || err) && <div className="nr-bar"><i /><button className="nr-icon" onClick={() => back('/explore')} aria-label="Leave"><Glyph d={CROSS} /></button></div>}
    </div></div>
  );
}
const NOWHERE: Street[] = [];
const count = (s: number) => { const n = Math.max(1, Math.round(s)); return n > 59 ? clock(n) : `${n} second${n === 1 ? '' : 's'}`; };
