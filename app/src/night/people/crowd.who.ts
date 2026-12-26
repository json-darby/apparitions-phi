// Who is out tonight: the same people pipeline/people/recipe.py makes, in as many numbers as the street needs, and the
// one thing about each of them that nobody is told. Everybody is an adult: 25 is the floor, as it is in the recipe.
import { hash } from './style';
import { rng } from '../city';
import type { ZoneId } from '../world';
import type { Person } from './style';

export type Role = 'moto_taxi' | 'vendor' | 'masseuse' | 'bar_host' | 'office' | 'local' | 'tourist' | 'expat' | 'guard';
export interface Traits { energy: number; warmth: number; nerve: number; patience: number; curiosity: number }
export interface Who extends Person { role: Role; ancestry: string; gender: string; traits: Traits; build: { weight: number; muscle: number }; clothes: { outfit: string; legs: string } }

/** What is going on with them. Never said, never shown as words: it only bends what they do.
 *  road    keeps checking the road for somebody              seat    is keeping the seat beside them for somebody
 *  twice   walks past the same bar again, and again          slow    does not want to get home
 *  sea     goes quiet and looks at the water                 late    laughs a moment after everyone else, and longer
 *  watch   sees somebody safely along the street             avoid   crosses the road rather than meet one person
 *  line    is practising what they are going to say          you     took you for somebody else, for a second
 *  after   always lets others go first                       shoes   those are new shoes
 *  close   would like to pack up and go home                 call    has a message they have not answered
 *  Being seen changes it: once you and they have really looked at each other, `seen` is set and they let it go. */
export type Secret = 'road' | 'seat' | 'twice' | 'slow' | 'sea' | 'late' | 'watch' | 'avoid' | 'line' | 'you' | 'after' | 'shoes' | 'close' | 'call';

const AGE: Record<Role, [number, number]> = { moto_taxi: [26, 60], vendor: [32, 70], masseuse: [28, 55], bar_host: [25, 40], office: [25, 55], local: [25, 75], tourist: [25, 72], expat: [45, 75], guard: [30, 62] };
const OUTFIT: Record<Role, string> = { moto_taxi: 'vest', vendor: 'apron', masseuse: 'spa', bar_host: 'night', office: 'office', local: 'casual', tourist: 'holiday', expat: 'holiday', guard: 'uniform' };
const FROM: [string, number][] = [['european', 0.47], ['south_asian', 0.2], ['african', 0.13], ['middle_east', 0.1], ['east_asian', 0.1]], CM: Record<string, [number, number]> = { thai: [170, 158], luk_khrueng: [174, 163], european: [179, 166], south_asian: [170, 157], african: [175, 163], middle_east: [175, 162], east_asian: [173, 161] };
/** share, frame, style, move: the four sliders of the recipe, as mean and spread */
const GENDER: [string, number, number, number, number, number, number, number][] = [['woman', 0.47, 0.95, 0.06, 0.82, 0.16, 0.8, 0.14], ['man', 0.44, 0.05, 0.06, 0.12, 0.12, 0.18, 0.13]];
const { min, max, sqrt, log, cos, PI } = Math, in01 = (v: number) => min(1, max(0, v));

export function who(seed: number, role: Role): Who {
  const r = rng(seed * 7919 + 11), bell = (m: number, s: number) => m + s * sqrt(-2 * log(1 - r() * 0.9999)) * cos(2 * PI * r()), of = <T extends [unknown, number, ...unknown[]]>(t: T[]) => { let q = r() * t.reduce((a, b) => a + b[1], 0); for (const k of t) if ((q -= k[1]) < 0) return k; return t[0]; };
  const ancestry = role === 'expat' ? 'european' : role === 'tourist' ? of(FROM)[0] : role === 'local' && r() < 0.06 ? 'luk_khrueng' : 'thai', f = role === 'masseuse', m = role === 'moto_taxi' || role === 'guard';
  const g = of(GENDER.filter((k) => (!f && !m) || (k[0] === 'woman') === f)), frame = in01(bell(g[2], g[3])), style = in01(bell(g[4], g[5])), move = in01(bell(g[6], g[7])), [lo, hi] = AGE[role], c = 0.35, u = r();
  const age = Math.round(max(25, u < c ? lo + (hi - lo) * sqrt(u * c) : hi - (hi - lo) * sqrt((1 - u) * (1 - c)))), older = (age - 25) / 50, [tall, small] = CM[ancestry], t = () => min(0.95, max(0.05, bell(0.5, 0.2)));
  return { seed, role, ancestry, gender: g[0], age, cm: min(200, max(145, tall + (small - tall) * frame + max(-1.9, min(1.9, bell(0, 1))) * 5.5)), lean: { move, frame, style }, build: { weight: min(0.95, max(0.12, bell(0.42 + 0.16 * older + (ancestry === 'european' ? 0.08 : 0), 0.13))), muscle: min(0.9, max(0.2, bell(0.52 - 0.12 * older, 0.12))) },
    clothes: { outfit: OUTFIT[role], legs: ['vest', 'uniform', 'office', 'spa'].includes(OUTFIT[role]) ? 'trousers' : style > 0.6 && r() < 0.4 ? 'skirt' : r() < 0.5 ? 'shorts' : 'trousers' }, traits: { energy: t(), warmth: t(), nerve: t(), patience: t(), curiosity: t() } };
}
/** their own easy pace and their quickest walk, m/s: the same sum the body does (style.ts), without needing the bones */
export function pace(p: Person): [number, number] {
  const t = p.traits!, old = min(1.1, max(0, (p.age - 38) / 37)) ** 1.3, fat = min(1.1, max(0, (p.build.weight - 0.46) / 0.42)), up = min(0.6, max(-0.7, t.energy - 0.5)), q = p.seed * 97, own = (hash(q) + hash(q + 1) + hash(q + 2) - 1.5) * 0.82, root = sqrt(9.81 * 0.00478 * p.cm);
  return [min(0.52, max(0.2, (0.385 + 0.16 * up + 0.05 * (0.5 - t.patience)) * (1 - 0.24 * old) * (1 - 0.13 * fat) * (1 + 0.18 * own) * 0.96)) * root, 0.58 * root];
}

/** who walks where: how many people to 100 m of street (both pavements), and what they are */
export const STREET: Record<ZoneId, { walk: number; post: number; who: Partial<Record<Role, number>>; /** the street's own hurry */ hurry: number; /** how often people are out with somebody */ pairs: number }> = {
  street: { walk: 18, post: 16, who: { local: 7, office: 3, tourist: 0.8, expat: 0.2 }, hurry: 1, pairs: 0.3 }, skytrain: { walk: 26, post: 15, who: { office: 6, local: 5, tourist: 0.6 }, hurry: 1.12, pairs: 0.24 },
  market: { walk: 32, post: 34, who: { local: 8, tourist: 1, office: 1.6, expat: 0.2 }, hurry: 0.86, pairs: 0.45 }, neon: { walk: 34, post: 34, who: { local: 7, tourist: 1.6, expat: 0.4, office: 1.4 }, hurry: 0.94, pairs: 0.45 },
  beach: { walk: 26, post: 16, who: { local: 7, tourist: 1.6, expat: 0.4 }, hurry: 0.82, pairs: 0.6 }, river: { walk: 14, post: 12, who: { local: 6, tourist: 0.8, office: 1 }, hurry: 0.86, pairs: 0.4 },
  milk: { walk: 17, post: 22, who: { local: 6, tourist: 1.2, expat: 0.3 }, hurry: 0.76, pairs: 0.55 }, heat: { walk: 52, post: 48, who: { local: 7, tourist: 1.8, expat: 0.5 }, hurry: 1.06, pairs: 0.5 },
  soi: { walk: 10, post: 10, who: { local: 7, office: 1.5, expat: 0.2 }, hurry: 0.92, pairs: 0.25 }, canal: { walk: 2.6, post: 3.4, who: { local: 6, tourist: 0.4 }, hurry: 0.84, pairs: 0.3 }, hill: { walk: 2.4, post: 2, who: { local: 4, tourist: 0.8 }, hurry: 0.9, pairs: 0.5 },
  tunnel: { walk: 0.8, post: 1, who: { local: 3, office: 1 }, hurry: 1.1, pairs: 0 }, bridge: { walk: 0.6, post: 0.8, who: { local: 3, tourist: 1 }, hurry: 1, pairs: 0.2 }, express: { walk: 0.4, post: 0.6, who: { local: 1 }, hurry: 1, pairs: 0 },
};
/** which secrets a person like this could have */
const FOR: Record<'walk' | 'post' | 'seat', [Secret, number][]> = {
  walk: [['twice', 1.6], ['slow', 1.5], ['sea', 1], ['late', 1], ['watch', 0.8], ['avoid', 1], ['line', 1], ['you', 0.9], ['after', 1.2], ['shoes', 0.9], ['call', 1.2], ['road', 0.5]],
  post: [['road', 2], ['late', 1], ['watch', 1], ['line', 0.7], ['you', 1.2], ['close', 1.6], ['call', 1.3], ['shoes', 0.7]], seat: [['seat', 3], ['road', 1.2], ['late', 1], ['call', 1.2], ['you', 0.8]],
};
export function secret(kind: keyof typeof FOR, v: number): Secret { const t = FOR[kind]; let q = v * t.reduce((a, b) => a + b[1], 0); for (const [k, w] of t) if ((q -= w) < 0) return k; return t[0][0]; }

/** WHO IS OUT TONIGHT (the owner, 25 Dec): a Thai city, with some Black faces and a very small dash of white. Women and men, clearly either.
 *  The one place this is decided, whatever the street */
export const TONIGHT = { trans: 0, african: 0.10, european: 0.02 };
const LOCAL_WORK = new Set<Role>(['moto_taxi', 'vendor', 'masseuse', 'guard']);
export interface Kin { thai: number[]; african: number[]; european: number[]; trans: number[] }
export function groups(cast: { gender?: string; ancestry?: string }[]): Kin {
  const k: Kin = { thai: [], african: [], european: [], trans: [] }; cast.forEach((c, i) => (c.gender === 'trans_woman' ? k.trans : c.ancestry === 'african' ? k.african : c.ancestry === 'european' ? k.european : k.thai).push(i)); if (!k.thai.length) k.thai = cast.map((_, i) => i); return k;
}
/** which of the cast may play this part, for a throw `u` of 0..1. The street jobs are always done by Thai people, so the rest make up the share */
export function draw(k: Kin, role: Role, u: number): number[] {
  if (LOCAL_WORK.has(role)) return k.thai; const up = 1.95, a = TONIGHT.trans * up, b = a + TONIGHT.african * up, c = b + TONIGHT.european * up; const g = u < a ? k.trans : u < b ? k.african : u < c ? k.european : k.thai; return g.length ? g : k.thai;
}
