// Word breaks for Thai script, looked up by the exact text. The pipeline (phi2/word_breaks.py) works them out from
// the romanised words and stores them as `breaks` on each line; this keeps every known line's breaks by its Thai, so
// a screen never needs to carry them and a changed or rebuilt line can never show another line's breaks.

const known = new Map<string, readonly number[]>();
// the endings screens add to a known line (ครับ / ค่ะ / คะ, and นะ before them)
const ENDINGS = ['ครับ', 'ค่ะ', 'คะ', 'นะครับ', 'นะคะ', 'นะ'];

function valid(thai: string, b: unknown): b is number[] {
  return Array.isArray(b) && b.every((x, i) => Number.isInteger(x) && x > 0 && x < thai.length && (i === 0 || x > b[i - 1]));
}

/** Learn every line in a course or school file (any object with `thai` and `breaks`). */
export function addBreaks(node: unknown, depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 12) return;
  if (Array.isArray(node)) {
    for (const v of node) addBreaks(v, depth + 1);
    return;
  }
  const o = node as Record<string, unknown>;
  if (typeof o.thai === 'string' && valid(o.thai, o.breaks)) known.set(o.thai, o.breaks);
  for (const v of Object.values(o)) if (v && typeof v === 'object') addBreaks(v, depth + 1);
}

/** The breaks for a line: its own, or a known line plus an ending added after it. Undefined when not known. */
export function breaksOf(thai: string): readonly number[] | undefined {
  const own = known.get(thai);
  if (own) return own;
  for (const end of ENDINGS) {
    if (!thai.endsWith(end) || thai.length === end.length) continue;
    const base = thai.slice(0, -end.length);
    const b = known.get(base);
    // the base must be a known line (with breaks, or a single word with none)
    if (b) return [...b, base.length];
    if (known.has(base)) return [base.length];
  }
  return undefined;
}

/** Forget everything (tests). */
export function clearBreaks() { known.clear(); }
