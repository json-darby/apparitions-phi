// The day dial: 24 hours round one ring, noon at the top, midnight at the foot, and the sky inside it drawn in dots. The sun
// crosses by day and the moon by night. The ring is coloured by the stretches Thai cuts the day into, and can carry the
// number Thai says at each hour, so 7 p.m. reads as 1. Drag round the ring (or use the arrow keys) to set a time.

import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/context';
import { BLOCKS, blockOf, countOf, digital, english } from './hours';

const TAU = Math.PI * 2;
const DAY = 1440;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const RING = Array.from({ length: 24 }, (_, h) => rgb(blockOf(h).colour));
/** Minutes of the day to an angle on the canvas: noon up, 6 p.m. right. */
const angleOf = (t: number) => -Math.PI / 2 + ((t - 720) / DAY) * TAU;
const mix = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i] - x) * k);
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** A steady pseudo-random number for a dot, so the stars never jump. */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

function draw(c: CanvasRenderingContext2D, S: number, t: number, time: number, o: { counts: boolean; lit: number[] | null; knob: boolean }) {
  c.clearRect(0, 0, S, S);
  const mid = S / 2;
  const R = S * 0.352; // the sky
  const ringR = S * 0.418;
  const a = angleOf(t);
  const alt = -Math.sin(a); // 1 at noon, -1 at midnight
  const day = clamp((alt + 0.12) / 0.5);
  const dusk = clamp(1 - Math.abs(alt) / 0.42);
  // by night the moon rides where the sun would be twelve hours on
  const up = alt >= -0.04;
  const la = up ? a : a + Math.PI;
  const lx = mid + Math.cos(la) * R * 0.7;
  const ly = mid + Math.sin(la) * R * 0.7;
  const step = Math.max(4.6, S / 66);
  const light = up ? mix([255, 176, 90], [255, 244, 222], clamp(alt * 1.4)) : [206, 216, 255];
  const night = [84, 92, 224], noon = [92, 158, 246], glow = [255, 104, 58];
  const n = Math.ceil(R / step);
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const x = mid + i * step, y = mid + j * step;
      const d = Math.hypot(x - mid, y - mid);
      if (d > R) continue;
      const edge = clamp((R - d) / (step * 2.2));
      const r0 = hash(i, j);
      const dl = Math.hypot(x - lx, y - ly) / R;
      let col: number[], al: number, size = step * 0.2;
      if (j < 0) {
        // the sky: deeper overhead, warm by the horizon at dawn and dusk
        const high = clamp((mid - y) / R);
        col = mix(night, noon, day);
        al = 0.17 + 0.24 * day * (1 - high * 0.35) + (1 - day) * 0.1 * (1 - high);
        const warm = dusk * (1 - high) * (1 - high) * clamp(1.5 - dl);
        col = mix(col, glow, clamp(warm * 1.3));
        al += warm * 0.7;
        if (day < 0.5 && r0 > 0.955) {
          al = Math.max(al, (0.5 - day) * (1.1 + 0.7 * Math.sin(time / 700 + r0 * 900)));
          col = [235, 238, 255];
          size = step * 0.24;
        }
        const disc = up ? 0.17 : 0.14;
        if (dl < disc) {
          // the moon is full, with a couple of its seas
          const sea = !up && (Math.hypot(x - lx + R * 0.045, y - ly + R * 0.03) < R * 0.05 || Math.hypot(x - lx - R * 0.05, y - ly - R * 0.045) < R * 0.035);
          col = light; al = sea ? 0.6 : 0.97; size = step * 0.42;
        }
        else { const g = Math.exp(-(dl - disc) * (up ? 5 : 8)); al += g * (up ? 0.5 : 0.22); col = mix(col, light, clamp(g * 1.2)); size += g * step * 0.12; }
      } else {
        // the ground: still water, with the light lying on it
        const depth = j / n;
        const path = Math.exp(-Math.abs(x - lx) / (R * (0.05 + depth * 0.22)));
        const wave = 0.5 + 0.5 * Math.sin(j * 1.9 + time / 900 + i * 0.35);
        col = mix(mix([58, 68, 190], [60, 130, 200], day), glow, dusk * (1 - depth) * 0.7);
        col = mix(col, light, clamp(path * 1.1));
        al = (0.15 + 0.07 * day) * (1 - depth * 0.55) + dusk * (1 - depth) * 0.12 + path * wave * 0.55 * (1 - depth * 0.7);
      }
      c.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${(clamp(al) * edge).toFixed(3)})`;
      c.beginPath(); c.arc(x, y, size, 0, TAU); c.fill();
    }
  }
  // the ring: each hour starts at its own mark and runs to the next
  const per = 5;
  for (let h = 0; h < 24; h++) {
    const on = !o.lit || o.lit.includes(h);
    for (let k = 0; k < per; k++) {
      const ang = angleOf(h * 60 + (k / per) * 60);
      const near = Math.abs(((h * 60 + k * 12 - t + DAY * 1.5) % DAY) - DAY / 2) / 60;
      const [r, g, b] = RING[h];
      const al = (on ? 0.5 : 0.13) + (on ? clamp(1 - near) * 0.5 : 0);
      c.fillStyle = `rgba(${r},${g},${b},${al.toFixed(3)})`;
      c.beginPath(); c.arc(mid + Math.cos(ang) * ringR, mid + Math.sin(ang) * ringR, (k ? 0.24 : 0.4) * step, 0, TAU); c.fill();
    }
  }
  // the numbers Thai says round the outside, or only the four corners of the day
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let h = 0; h < 24; h++) {
    const num = countOf(h);
    const label = o.counts ? (num == null ? '•' : String(num)) : h % 6 ? null : String(h || 24);
    if (!label) continue;
    const ang = angleOf(h * 60), rr = S * 0.468;
    const on = !o.lit || o.lit.includes(h);
    const [r, g, b] = o.counts ? RING[h] : [170, 174, 186];
    const now = Math.floor(((t + 0.5) % DAY) / 60) === h; // the hour you say, right up to the next one: 22:43 is still four
    c.font = `${now && o.counts ? 700 : 500} ${Math.max(11, S * (now && o.counts ? 0.046 : 0.036))}px Inter, sans-serif`;
    c.fillStyle = `rgba(${r},${g},${b},${on ? (now ? 1 : 0.8) : 0.25})`;
    c.fillText(label, mid + Math.cos(ang) * rr, mid + Math.sin(ang) * rr + 1);
  }
  if (o.knob) {
    const x = mid + Math.cos(a) * ringR, y = mid + Math.sin(a) * ringR;
    const g = c.createRadialGradient(x, y, 0, x, y, step * 3.4);
    g.addColorStop(0, `rgba(${light.map((v) => v | 0).join(',')},0.75)`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, step * 3.4, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, step * 1.05, 0, TAU); c.fill();
  }
}

export function Dial({ h, m = 0, counts = false, lit = null, onSet, step = 60, hideTime = false, className = '', label }: {
  h: number; m?: number;
  /** show the number Thai says at each hour */
  counts?: boolean;
  /** light only these hours of the ring */
  lit?: number[] | null;
  /** makes it a control: called with the hour and minute chosen */
  onSet?: (h: number, m: number) => void;
  /** minutes between stops when dragging */
  step?: number;
  hideTime?: boolean;
  className?: string;
  label?: string;
}) {
  const { reducedMotion } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [S, setS] = useState(0);
  const target = h * 60 + m;
  const shown = useRef(target);
  const props = useRef({ counts, lit, target, knob: true });
  props.current = { counts, lit, target, knob: true };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setS(Math.floor(Math.min(el.clientWidth, el.clientHeight, 460))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || S < 40) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = S * dpr; cv.height = S * dpr;
    const c = cv.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0, last = 0;
    const paint = (now: number, dt = 33) => {
      const p = props.current;
      // glide the short way round to the time asked for
      const d = ((p.target - shown.current + DAY * 1.5) % DAY) - DAY / 2;
      shown.current = reducedMotion || Math.abs(d) < 0.6 ? p.target : (shown.current + d * (1 - Math.exp(-dt / 120)) + DAY) % DAY;
      draw(c, S, shown.current, reducedMotion ? 0 : now, p);
    };
    if (reducedMotion) { paint(0); return; }
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return;
      const dt = now - last; // by time, not frames: it lands even when the browser slows drawing
      last = now;
      paint(now, dt);
    };
    paint(0);
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, reducedMotion, ...(reducedMotion ? [target, counts, lit] : [])]);

  const put = (t: number) => { const v = ((Math.round(t / step) * step) % DAY + DAY) % DAY; onSet?.(Math.floor(v / 60), v % 60); };
  const drag = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
    put(((a + Math.PI / 2) / TAU) * DAY + 720);
  };
  return (
    <div ref={box} className={`dial ${onSet ? 'live' : ''} ${className}`}>
      <div className="dial-in" style={{ width: S, height: S }}
        {...(onSet ? {
          role: 'slider', tabIndex: 0, 'aria-label': label ?? 'Set the time', 'aria-valuemin': 0, 'aria-valuemax': DAY - step, 'aria-valuenow': target, 'aria-valuetext': english(h, m),
          onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); },
          onPointerMove: (e: React.PointerEvent) => { if (e.buttons) drag(e); },
          onKeyDown: (e: React.KeyboardEvent) => {
            const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0;
            if (by) { e.preventDefault(); e.stopPropagation(); put(target + by); }
          },
        } : { role: 'img', 'aria-label': label ?? (hideTime ? 'The day' : `${english(h, m)}`) })}>
        <canvas ref={canvas} aria-hidden="true" />
        {!hideTime && S > 0 && (
          <div className="dial-time" aria-hidden="true" style={{ fontSize: S * 0.13 }}><b className="num">{digital(h, m)}</b><span>{english(h, m)}</span></div>
        )}
      </div>
    </div>
  );
}

/** What each colour of the ring is called. */
export function RingKey() {
  return (
    <ul className="dial-key">
      {BLOCKS.filter((b) => b.hours.length > 1).map((b) => <li key={b.id}><i style={{ background: b.colour }} /><span className="roman">{b.word.roman}</span></li>)}
    </ul>
  );
}
