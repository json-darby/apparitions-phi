// Which words a learner can be asked to read: only those whose every letter, and every vowel shape, they have met. Until
// then a word is always shown with its romanisation, and no step on the path tests its script alone.

import type { Engine } from '../engine/engine';
import type { Content } from '../content/repo';

const THAI = /[฀-๿]/g;
/** Marks that need no letter of their own: repeat (ๆ), silencer (์), abbreviation (ฯ), and Thai digits. */
const FREE = new Set(['ๆ', '์', 'ฯ', ...'๐๑๒๓๔๕๖๗๘๙']);

/** What a learner knows of the script: the single characters, and the letter forms they came from. */
export interface Known extends Set<string> {
  /** the forms met, as the course writes them: "ม", "-า", "เ-ีย" */
  forms?: ReadonlySet<string>;
  /** words whose reading card is already open: they keep the older, character-only rule, so none is ever taken away */
  open?: ReadonlySet<string>;
}

/** What a set of letter forms teaches ("เ-ีย" gives เ, ี and ย, and the shape itself). */
export function charsOf(forms: Iterable<string>): Known {
  const all = [...forms];
  const out: Known = new Set<string>();
  for (const f of all) for (const c of f.match(THAI) ?? []) out.add(c);
  out.forms = new Set(all);
  return out;
}

// ---- vowel shapes ----
// เ and า met apart do not make เ-า readable: it is another vowel. A word is cut into syllables, the cut with the fewest
// unwritten vowels winning, and each syllable names the form that teaches its vowel. A vowel that changes or
// disappears before another letter is taught with its full form: เดิน with เ-อ, สวย with -ัว, นม with โ-ะ, ตลาด with -ะ.

const C = '[ก-ฮ]';
/** One consonant, a true cluster, or a silent leader (หม, อย). */
const ON = '(?:[กขคปผพบฟ][รล]|[ตทด]ร|[กขค]ว|ห[งญนมยรลว]|อย|จร|[ซศส]ร|[ก-ฮ])';
/** What may close a syllable, silent letters included (บัตร, เกียรติ, เหตุ). */
const F = `(?:ร?ต[รุิ]|${C})?`;
/** Said as ɔɔn or an, by rules no letter here teaches. */
const NEVER = 'รร';
/** [the syllable, the forms it needs beyond its characters, its cost] */
const SYLLABLES: [RegExp, string[], number][] = ([
  [`เ${ON}ีย${F}`, ['เ-ีย'], 1], [`เ${ON}ือ${F}`, ['เ-ือ'], 1], [`${ON}ัว`, ['-ัว'], 1],
  [`เ${ON}าะ`, ['เ-าะ'], 1], [`เ${ON}า`, ['เ-า'], 1], [`เ${ON}อะ`, ['เ-อะ'], 1], [`เ${ON}อ${F}`, ['เ-อ'], 1],
  [`เ${ON}ิ${C}`, ['เ-อ'], 1], [`เ${ON}ย`, ['เ-อ'], 1],
  [`เ${ON}ะ`, ['เ-ะ'], 1], [`แ${ON}ะ`, ['แ-ะ'], 1], [`โ${ON}ะ`, ['โ-ะ'], 1],
  [`[เแ]${ON}็?${F}`, [], 1.1], [`โ${ON}${F}`, [], 1.1], [`[ไใ]${ON}ย?`, [], 1],
  [`${ON}ั(?:ต[รุิ]|${C})`, [], 1], [`${ON}[ะำ]`, [], 1], [`${ON}[าิีึุู]${F}`, [], 1], [`${ON}ื(?:อ|${C})`, [], 1],
  [`${ON}็อ${F}`, ['-อ'], 1], ['ก็', [], 1], [`ฤ${F}`, [], 1], [`${C}ฤ${F}`, [], 1],
  [`${ON}อ${F}`, ['-อ'], 1], [`${ON}ว${C}`, ['-ัว'], 1],
  [`${ON}รร${F}`, [NEVER], 1], [`${ON}ร`, [NEVER], 1.7],
  [`${ON}${C}`, ['โ-ะ'], 1.6], [C, ['-ะ'], 2],
] as [string, string[], number][]).map(([p, need, cost]) => [new RegExp(`^${p}`), need, cost]);

const cut = new Map<string, readonly string[]>();
/** The letter forms a word needs beyond its single characters. */
export function shapesOf(thai: string): readonly string[] {
  const had = cut.get(thai);
  if (had) return had;
  const out = new Set<string>();
  // tone marks, silenced letters and the marks above change nothing about the vowel
  const text = thai.replace(/[่-๋]/g, '').replace(/(?:[ทตด]ร|[ก-ฮ][ิุ]?)์/g, '');
  for (const part of text.split(/[^ก-ฮะ-ูเ-ไ็ฤ]+/).filter(Boolean)) {
    const best: ({ cost: number; need: string[] } | null)[] = Array(part.length + 1).fill(null);
    best[0] = { cost: 0, need: [] };
    for (let i = 0; i < part.length; i++) {
      const from = best[i];
      if (!from) continue;
      for (const [re, need, cost] of SYLLABLES) {
        let s = re.exec(part.slice(i))?.[0];
        // also try it shorter: its last letter may start the next syllable
        for (; s; s = s.length > 1 && re.exec(s.slice(0, -1))?.[0] === s.slice(0, -1) ? s.slice(0, -1) : undefined) {
          const j = i + s.length;
          if (!best[j] || from.cost + cost < best[j]!.cost) best[j] = { cost: from.cost + cost, need: [...from.need, ...need] };
        }
      }
    }
    for (const n of best[part.length]?.need ?? [NEVER]) out.add(n);
  }
  const r = [...out];
  cut.set(thai, r);
  return r;
}

export function readable(thai: string, known: ReadonlySet<string>): boolean {
  const chars = thai.match(THAI) ?? [];
  if (!chars.length || !chars.every((c) => FREE.has(c) || known.has(c))) return false;
  const { forms, open } = known as Known;
  return !forms || !!open?.has(thai) || shapesOf(thai).every((s) => forms.has(s));
}

/** The script this learner has met, from the letters in their memory engine. */
export function lettersMet(engine: Engine, content: Content): Known {
  const met = engine.introducedRefs();
  return charsOf(content.letters.filter((l) => met.has(`letter:${l.id}`)).map((l) => l.char));
}

/** The same, for deciding what to ask and open: a word whose reading or writing card is open already stays open. */
export function knownChars(engine: Engine, content: Content): Known {
  const known = lettersMet(engine, content);
  const open = new Set<string>();
  for (const c of engine.store.allCards()) {
    if ((c.skill !== 'read' && c.skill !== 'write') || !c.ref.startsWith('item:')) continue;
    const thai = content.item(c.ref)?.thai;
    if (thai) open.add(thai);
  }
  known.open = open;
  return known;
}
