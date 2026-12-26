// The whole city under your fingers: drag it, pinch it, tap somewhere to go. It opens round you, close enough to read.
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { sheet, hit, layout, limits, nameless, OPENING, reveal, settle, toCity, zoomAt, doorOf, type Frame, type Placed, type Pt, type View, type Want } from './chart';
import { drawChart, ground, labelFont, type Ground, type MapView } from './map';
import { toStage, type Stage } from './stage';
import type { Say } from './words';
import type { Place, Street, World } from './world';

const grounds = new WeakMap<World, Promise<Ground>>();
/** the dots under the map, made once while you are still on the title */
export const makeGround = (w: World) => { let g = grounds.get(w); if (!g) { g = document.fonts.ready.then(() => ground(w)); grounds.set(w, g); } return g; };

export interface CityMapHandle { /** the whole city, or back to you */ fit: () => void }
interface Props { ref?: Ref<CityMapHandle>; world: World; places: Place[]; word: (id: string) => Say; now: () => MapView; stage: () => Stage; picked: string | null; /** the best way to the one you picked */ path: Street[]; onPick: (id: string | null) => void; still: boolean }
export function CityMap({ ref, world, places, word, now, stage, picked, path, onPick, still }: Props) {
  const cv = useRef<HTMLCanvasElement>(null), props = useRef({ picked, path, onPick, now, stage, still }), move = useRef<{ fit: () => void; show: (path: Street[], to: Place) => void } | null>(null);
  useEffect(() => { props.current = { picked, path, onPick, now, stage, still }; });
  useImperativeHandle(ref, () => ({ fit: () => move.current?.fit() }));
  useEffect(() => { const p = places.find((q) => q.id === picked); if (p && path.length) move.current?.show(path, p); }, [picked, path, places]);

  useEffect(() => {
    const roads: Pt[] = world.streets.filter((s) => s.dir > 0).flatMap((s) => Array.from({ length: Math.floor(s.L / 14) }, (_, i): Pt => { const p = s.at(i * 14 + 7); return [p.x, p.z]; }));
    const c = cv.current!, g = c.getContext('2d')!, edge = sheet(world), items: (Want & { thai: string; roman: string; cx: number; cz: number })[] = []; let raf = 0, dead = false, base: Ground | null = null, up = 0, last = performance.now(), time = 0, view: View = { x: 0, z: 0, k: 0 }, goal: View | null = null, slide = { x: 0, z: 0 }, slots = new Map<string, number>(), spots = new Map<string, Placed>(), shape = '';
    let frame: Frame = { w: 0, h: 0, top: 0, bottom: 0 }, fresh = true; const roomy = () => frame.w > 700 && frame.h > 560;
    void makeGround(world).then((v) => { if (!dead) base = v; }, () => {});
    const size = () => {
      const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return false; const d = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
      if (frame.w === w && frame.h === h) return true; const first = !frame.w, was = frame; frame = { w, h, top: 0, bottom: 0 }; const m = props.current.now(); if (first) view = settle({ x: m.x, z: m.z, k: Math.max(0.56, limits(edge, frame).least) }, edge, frame); else view = settle({ ...view, k: view.k * Math.min(1.4, Math.max(0.7, Math.sqrt((w * h) / (was.w * was.h)))) }, edge, frame); goal = null; return true;
    };
    const words = () => { g.save(); const F = labelFont(1, roomy()); items.length = 0; for (const p of places) { const s = word(p.id), q = doorOf(p); g.font = F.thai; const a = g.measureText(s.thai).width; g.font = F.roman; const b = g.measureText(s.roman).width; items.push({ id: p.id, thai: s.thai, roman: s.roman, w: Math.ceil(Math.max(a, b)) + 14, h: F.h, x: 0, y: 0, cx: q.x, cz: q.z }); } g.restore(); };
    /** labels are worked out for the city, not for the frame, so dragging never moves them */
    const label = () => { const key = `${view.k.toFixed(3)}|${roomy()}|${props.current.picked}|${props.current.now().dest?.id}`; if (key !== shape) { if (!items.length || shape.split('|')[1] !== String(roomy())) words(); shape = key; for (const i of items) { i.x = i.cx * view.k; i.y = -i.cz * view.k; } const m = props.current.now(), o = layout(items, slots, [props.current.picked, props.current.now().dest?.id].filter((v) => !!v) as string[], [{ x: m.x * view.k - 13, y: -m.z * view.k - 13, w: 26, h: 26 }], roads.map(([x, z]) => [x * view.k, -z * view.k]), { x: edge[0] * view.k - 24, y: -edge[3] * view.k - 10, w: (edge[1] - edge[0]) * view.k + 48, h: (edge[3] - edge[2]) * view.k + 20 }, view.k > 0.45); slots = new Map([...o].map(([id, p]) => [id, p.slot])); spots = o; } };
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; time += dt; if (!size()) return; const pr = props.current; if (base) up = pr.still ? 1 : Math.min(1, up + dt * 2.4);
      if (goal) { const k = pr.still ? 1 : 1 - Math.exp(-dt * 9); view = { x: view.x + (goal.x - view.x) * k, z: view.z + (goal.z - view.z) * k, k: view.k * Math.pow(goal.k / view.k, k) }; if (Math.abs(view.k / goal.k - 1) < 0.002 && Math.hypot(view.x - goal.x, view.z - goal.z) * view.k < 0.4) { view = goal; goal = null; } }
      else if (!down.size && Math.hypot(slide.x, slide.z) * view.k > 8 && !pr.still) { view = settle({ ...view, x: view.x + slide.x * dt, z: view.z + slide.z * dt }, edge, frame); const f = Math.exp(-dt * 5); slide.x *= f; slide.z *= f; }
      label(); if (fresh && items.length) { fresh = false; const now = pr.now(), k = view.k, least = limits(edge, frame).least; let best = view, few = 1e9;
        for (const by of OPENING) { const q = Math.max(least, k * by); view = settle({ x: now.x, z: now.z, k: q }, edge, frame); label(); view = reveal(view, edge, frame, items, spots, [now.x, now.z]); const n = nameless(view, frame, items, spots).length; if (n < few) { few = n; best = view; } if (!n) break; } // a touch further out rather than a dot without its name
        view = best; label(); } const ox = frame.w / 2 - view.x * view.k, oy = frame.h / 2 + view.z * view.k, at = new Map([...spots].map(([id, p]) => [id, { ...p, x: p.x + ox, y: p.y + oy }])); shown = { list: items.map((i) => ({ ...i, x: i.x + ox, y: i.y + oy })), at };
      const m = pr.now(), p = places.find((q) => q.id === pr.picked); drawChart(g, c.width / frame.w, { ...m, time, dest: p ?? m.dest, path: p ? pr.path : m.path }, { view, frame, ground: base, up, items: shown.list, at, picked: pr.picked, still: pr.still }, roomy());
    };
    let shown: { list: typeof items; at: Map<string, Placed> } = { list: [], at: new Map() };

    // fingers. The map can be turned with the game, so every touch goes through the stage first
    const down = new Map<number, { x: number; y: number }>(); let far = 0, tapAt = 0, tapX = 0, tapY = 0, gap = 0, moved = 0;
    const spot = (e: { clientX: number; clientY: number }) => { const s = pr().stage(), p = toStage(s, e.clientX, e.clientY), r = c.getBoundingClientRect(), a = toStage(s, r.left, r.top), b = toStage(s, r.right, r.bottom); return { x: p.x - Math.min(a.x, b.x), y: p.y - Math.min(a.y, b.y) }; }, pr = () => props.current;
    const pair = () => { const [a, b] = [...down.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) }; };
    const press = (e: PointerEvent) => { if (down.size > 1) return; c.setPointerCapture(e.pointerId); down.set(e.pointerId, spot(e)); goal = null; slide = { x: 0, z: 0 }; moved = e.timeStamp; if (down.size === 1) far = 0; else { far = 99; gap = pair().d; } };
    const drag = (e: PointerEvent) => {
      const f = down.get(e.pointerId); if (!f) return; const p = spot(e); if (down.size === 1) { const dx = p.x - f.x, dy = p.y - f.y; far += Math.hypot(dx, dy); if (far > 9) { view = settle({ ...view, x: view.x - dx / view.k, z: view.z + dy / view.k }, edge, frame); const dt = Math.max(0.008, (e.timeStamp - moved) / 1000); slide = { x: slide.x * 0.6 - (dx / view.k / dt) * 0.4, z: slide.z * 0.6 + (dy / view.k / dt) * 0.4 }; } moved = e.timeStamp; down.set(e.pointerId, p); return; }
      const a = pair(); down.set(e.pointerId, p); const b = pair(), { least, most } = limits(edge, frame), k = Math.min(most, Math.max(least, (view.k * b.d) / gap)); gap = b.d; const v = zoomAt(view, frame, a.x, a.y, k); view = settle({ k, x: v.x - (b.x - a.x) / k, z: v.z + (b.y - a.y) / k }, edge, frame);
    };
    const lift = (e: PointerEvent) => {
      if (!down.has(e.pointerId)) return; const p = down.get(e.pointerId)!; down.delete(e.pointerId); if (e.timeStamp - moved > 60) slide = { x: 0, z: 0 }; if (e.type !== 'pointerup' || down.size || far > 9) return;
      const id = hit(p.x, p.y, shown.list, shown.at); if (id) { pr().onPick(id); return; } const twice = e.timeStamp - tapAt < 320 && Math.hypot(p.x - tapX, p.y - tapY) < 34; tapAt = twice ? 0 : e.timeStamp; tapX = p.x; tapY = p.y; if (twice) goal = settle(zoomAt(view, frame, p.x, p.y, view.k * 1.8), edge, frame);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); goal = null; const p = spot(e); view = settle(zoomAt(view, frame, p.x, p.y, Math.min(limits(edge, frame).most, Math.max(limits(edge, frame).least, view.k * Math.exp(-e.deltaY * 0.0016)))), edge, frame); };
    c.addEventListener('pointerdown', press); c.addEventListener('pointermove', drag); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) c.addEventListener(n, lift); c.addEventListener('wheel', wheel, { passive: false });
    move.current = {
      fit: () => { slide = { x: 0, z: 0 }; const { least } = limits(edge, frame), m = pr().now(); goal = settle(view.k > least * 1.06 ? { x: (edge[0] + edge[1]) / 2, z: (edge[2] + edge[3]) / 2, k: least } : { x: m.x, z: m.z, k: Math.max(0.62, least * 1.5) }, edge, frame); },
      /** bring the whole of the best way into view */
      show: (streets, to) => { if (!size()) return; const m = pr().now(), pts = [{ x: m.x, z: m.z }, doorOf(to)]; streets.forEach((s, i) => { const a = i ? 0 : m.s, b = i === streets.length - 1 ? to.s : s.L; for (let q = 0; q <= 6; q++) pts.push(s.at(a + ((b - a) * q) / 6)); }); const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), { least } = limits(edge, frame); slide = { x: 0, z: 0 }; goal = settle({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, k: Math.max(least, Math.min(0.9, (frame.w - 150) / Math.max(1, x1 - x0), (frame.h - 110) / Math.max(1, z1 - z0))) }, edge, frame); },
    };
    if (import.meta.env.DEV) (window as unknown as { __map: unknown }).__map = { get view() { return view; }, get frame() { return frame; }, get shown() { return shown; }, get busy() { return !!goal; }, city: (x: number, y: number) => toCity(view, frame, x, y) };
    raf = requestAnimationFrame(loop); return () => { dead = true; cancelAnimationFrame(raf); c.width = c.height = 0; };
    // one map for as long as it is open: what changes comes in through `props`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, places]);

  return <><canvas ref={cv} className="nr-chart" aria-hidden="true" /><div className="nr-hidden">{places.map((p) => { const s = word(p.id); return <button key={p.id} aria-pressed={picked === p.id} onClick={() => onPick(p.id)}><span lang="th">{s.thai}</span> {s.roman}, {s.en}</button>; })}</div></>;
}
