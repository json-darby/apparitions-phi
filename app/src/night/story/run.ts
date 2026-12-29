// Two nights: the story as rules, with nothing drawn, so a test can walk every way through it.
// The script is data (two-nights.json, written by pipeline/phi2/two_nights.py). Here: which step comes next, what a reply
// changes, what is remembered, and which messages reach the phone afterwards. No score and no clock: a reply that doesn't
// fit gets a nudge and another go, and nothing is ever lost.
import script from './two-nights.json';

export type Who = 'shy' | 'bold' | 'jonas' | 'kaew' | 'fern' | 'driver' | 'waiter' | 'desk' | 'cab' | 'till';
interface When { needs?: string; unless?: string; /** only with the 18+ setting on, and never as just friends */ adult?: boolean; /** the other version of an adult step */ tame?: boolean }
export interface Reply extends When { thai?: string; roman?: string; en: string; back?: string | null; sets?: string; /** it doesn't fit here: what to say about it */ wrong?: string; hint?: string; /** said to a woman, or to a man */ for_?: 'f' | 'm' }
export interface Step extends When { do: 'say' | 'ask' | 'tell' | 'montage' | 'photo'; who?: Who; thai?: string; roman?: string; en?: string; want?: string; options?: Reply[]; feel?: string; fact?: string; /** no English until you have worked it out */ hide?: boolean; loud?: boolean; fast?: boolean; trick?: string; id?: string }
export interface SceneOf { id: string; night: number; place: string; title: string; steps: Step[]; /** the words it needs: course ids, or own:… */ words: string[] }
export type After = 'hour' | 'evening' | 'day' | 'days' | 'weeks' | 'level';
export interface Message extends When { id: string; after: After; who: Who; photo?: string; call?: boolean; thai?: string; roman?: string; en: string; alt?: { thai: string; roman: string; en: string; needs: string }; replies: Reply[] }
export interface Shot { place: string; s: number; word: string; see: string; photo?: string; drop?: boolean; tame?: string }
/** a word only the story uses */
export interface Own { thai: string; roman: string; en: string }
export const STORY = script as unknown as { own: Record<string, Own>; scenes: SceneOf[]; phone: Message[]; montage: Record<string, Shot[]>; cast: Record<string, unknown> };

export interface Choice { /** who you meet */ meet: 'f' | 'm'; friends: boolean; /** the 18+ setting */ adult: boolean; /** how you speak */ you: 'm' | 'f'; name: string }
export interface Kept { scene: number; step: number; /** what you did and what you noticed */ flags: string[]; photos: string[]; /** when the story was finished, ms */ ended?: number; /** messages answered, and with what */ sent: Record<string, number>; /** who you have asked out, and what you settled on */ plan?: { who: 'shy' | 'bold'; day: string; place: string; time: string }; choice: Choice }
export const begin = (choice: Choice): Kept => ({ scene: 0, step: 0, flags: [], photos: [], sent: {}, choice });

export function open(x: When, k: Pick<Kept, 'flags' | 'choice'>): boolean {
  const grown = k.choice.adult && !k.choice.friends; if (x.adult && !grown) return false; if (x.tame && grown && !k.flags.includes('home')) return false;
  return (!x.needs || k.flags.includes(x.needs)) && (!x.unless || !k.flags.includes(x.unless));
}
/** the replies you are offered. One that needs something you remember is only there if you do */
export const offered = (s: Step, k: Kept): Reply[] => (s.options ?? []).filter((o) => open(o, k) && (!o.for_ || o.for_ === k.choice.meet));
/** where you are, or null once it is over */
export const here = (k: Kept): { scene: SceneOf; step: Step } | null => { const scene = STORY.scenes[k.scene]; return scene ? { scene, step: scene.steps[k.step] } : null; };

const settle = (k: Kept, now: number): Kept => {
  let { scene, step } = k; for (;;) { const s = STORY.scenes[scene]; if (!s) return { ...k, scene, step: 0, ended: k.ended ?? now }; if (step >= s.steps.length) { scene++; step = 0; continue; } if (open(s.steps[step], k)) return { ...k, scene, step }; step++; }
};
const add = (l: string[], ...x: (string | undefined)[]) => [...new Set([...l, ...x.filter((v): v is string => !!v)])];
/** on past something they said, a picture or a montage */
export function on(k: Kept, now = Date.now()): Kept {
  const h = here(k); if (!h || h.step.do === 'ask') return k; const s = h.step, shots = s.do === 'montage' ? STORY.montage[s.id!].map((q) => q.photo) : [];
  return settle({ ...k, step: k.step + 1, flags: add(k.flags, s.fact), photos: add(k.photos, s.do === 'photo' ? s.id : undefined, ...shots) }, now);
}
/** you say something. A reply that doesn't fit leaves you where you are */
export function answer(k: Kept, reply: Reply, now = Date.now()): { kept: Kept; note: string | null; fits: boolean } {
  const h = here(k); if (!h || h.step.do !== 'ask' || !offered(h.step, k).includes(reply)) return { kept: k, note: null, fits: false };
  if (reply.wrong) return { kept: k, note: reply.wrong, fits: false };
  return { kept: settle({ ...k, step: k.step + 1, flags: add(k.flags, reply.sets) }, now), note: reply.back ?? null, fits: true };
}

const HOUR = 3600e3, WAIT: Record<After, number> = { hour: HOUR, evening: 7 * HOUR, day: 24 * HOUR, days: 4 * 24 * HOUR, weeks: 10 * 24 * HOUR, level: Infinity };
/** the messages that have come by now, oldest first. The next only comes once the last is a while old, so they never pile up */
export const arrived = (k: Kept, now = Date.now()): Message[] => (k.ended === undefined ? [] : STORY.phone.filter((m) => open(m, k) && now - k.ended! >= WAIT[m.after]));
export const unread = (k: Kept, now = Date.now()): Message[] => arrived(k, now).filter((m) => k.sent[m.id] === undefined);
/** what the message says to somebody who played it your way */
export const saying = (m: Message, k: Kept) => (m.alt && k.flags.includes(m.alt.needs) ? m.alt : m);
export function text(k: Kept, m: Message, i: number): Kept { const q = m.replies[i]; return !q || k.sent[m.id] !== undefined || !open(q, k) ? k : { ...k, sent: { ...k.sent, [m.id]: i }, flags: add(k.flags, q.sets) }; }

const END = { m: { '{k}': ['ครับ', 'kráp'], '{q}': ['ครับ', 'kráp'] }, f: { '{k}': ['ค่ะ', 'kâ'], '{q}': ['คะ', 'ká'] } } as const;
const MEN: Who[] = ['driver', 'waiter', 'cab', 'jonas'], WOMEN: Who[] = ['kaew', 'fern', 'desk', 'till'];
export const sexOf = (who: Who | 'you', c: Choice): 'm' | 'f' => (who === 'you' ? c.you : MEN.includes(who) ? 'm' : WOMEN.includes(who) ? 'f' : c.meet);
export const nameOf = (who: Who, c: Choice): [string, string] => { const q = STORY.cast[who] as Record<string, [string, string]> | [string, string] | undefined; return !q ? ['', ''] : Array.isArray(q) ? (q as [string, string]) : q[c.meet]; };
/** a line as it is really said: the right endings for whoever says it, and the names filled in */
export function put(s: string, who: Who | 'you', c: Choice, script: 'thai' | 'roman' | 'en'): string {
  const e = END[sexOf(who, c)], i = script === 'thai' ? 0 : 1, n = (w: Who) => nameOf(w, c)[script === 'thai' ? 1 : 0];
  return s.replaceAll('{k}', e['{k}'][i]).replaceAll('{q}', e['{q}'][i]).replaceAll('{name}', c.name).replaceAll('{shy}', n('shy')).replaceAll('{bold}', n('bold')).replaceAll('{partner}', c.meet === 'f' ? 'girlfriend' : 'boyfriend');
}

/** How much the evening has gone to your head, 0..1. It builds over the long table, water takes most of it away, and the
 *  morning has none. Only ever a softness in the picture: words and buttons never move, and the setting turns it off */
export function glow(k: Kept): number {
  const h = here(k); if (!h || h.scene.night !== 2) return 0; const at = k.step / Math.max(1, h.scene.steps.length - 1), dry = k.flags.includes('water') ? 0.45 : 0.8;
  return h.scene.id === 'drink' ? 0.12 * at : h.scene.id === 'meet' ? 0.12 + 0.2 * at : h.scene.id === 'talk' ? 0.32 + 0.6 * at : h.scene.id === 'cab' ? dry * (1 - 0.35 * at) : 0;
}
