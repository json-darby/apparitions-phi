// The nine things as photographs cut from the street's own picture (packs/soi, made by pipeline/phi2/soi_things.py): four
// frames each, played there and back, so a bell swings, candles flicker and a scale sways, the way the people on the first
// street breathe and turn. And the clock's hands, which show the real time.

export interface ThingArt {
  frames: number;
  things: Record<string, { x: number; foot: number; h: number; aspect: number }>;
  image(id: string): Promise<HTMLImageElement | null>;
}

const at = (rel: string) => `${import.meta.env.BASE_URL}packs/soi/${rel}`;

export async function loadThings(): Promise<ThingArt | null> {
  try {
    const r = await fetch(at('index.json'));
    if (!r.ok) return null;
    const ix = (await r.json()) as Pick<ThingArt, 'frames' | 'things'>;
    return {
      ...ix,
      image: (id) => new Promise((res) => {
        const im = new Image();
        im.decoding = 'async';
        im.onload = () => (im.decode ? im.decode().then(() => res(im), () => res(im)) : res(im));
        im.onerror = () => res(null);
        im.src = at(`${id}.webp`);
      }),
    };
  } catch {
    return null;
  }
}

/** Seconds for one there-and-back. Music is quick; cloth and bells are slow. */
const PERIOD: Record<string, number> = { shrine: 2.6, clock: 4, calendar: 5.2, money: 4.4, scales: 3.4, clothes: 4.8, radio: 0.92, phone: 5, map: 1.6 };

/** The two frames to blend and how far between them, `t` seconds in. */
export function frameAt(id: string, t: number, frames: number): { i: number; j: number; mix: number } {
  const p = (0.5 + 0.5 * Math.sin((t / (PERIOD[id] ?? 4)) * Math.PI * 2)) * (frames - 1);
  const i = Math.min(frames - 2, Math.floor(p));
  return { i, j: i + 1, mix: p - i };
}

/** Where the hands point, in turns clockwise from twelve. */
export function handTurns(d: Date): { hour: number; minute: number; second: number } {
  const s = d.getSeconds(), m = d.getMinutes() + s / 60;
  return { hour: ((d.getHours() % 12) + m / 60) / 12, minute: m / 60, second: s / 60 };
}

let hands: HTMLCanvasElement | null = null;

export function drawHands(d: Date, seconds: boolean): ImageData | null {
  const n = 192;
  hands ??= Object.assign(document.createElement('canvas'), { width: n, height: n });
  const g = hands.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.clearRect(0, 0, n, n);
  g.lineCap = 'round';
  const c = n / 2, h = handTurns(d);
  const hand = (turn: number, len: number, tail: number, w: number, colour: string) => {
    const a = turn * Math.PI * 2, x = Math.sin(a), y = -Math.cos(a);
    g.strokeStyle = colour;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(c - x * tail * c, c - y * tail * c);
    g.lineTo(c + x * len * c, c + y * len * c);
    g.stroke();
  };
  hand(h.hour, 0.46, 0.08, 13, '#14120f');
  hand(h.minute, 0.7, 0.1, 9, '#14120f');
  if (seconds) hand(h.second, 0.74, 0.16, 4, '#b3261e');
  g.fillStyle = '#14120f';
  g.beginPath();
  g.arc(c, c, 9, 0, Math.PI * 2);
  g.fill();
  return g.getImageData(0, 0, n, n);
}
