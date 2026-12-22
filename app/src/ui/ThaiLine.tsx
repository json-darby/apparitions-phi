// A line of Thai script with faint word breaks for a new reader. Thai is written without spaces, so the breaks come
// from the course data (`breaks`, worked out in the pipeline from the romanised words, never guessed here). They are
// a help, not the script: the gap narrows as the line's words get stronger and is gone once they are known.

import type { CSSProperties } from 'react';
import { useApp } from '../app/context';
import { breaksOf } from '../content/breaks';

/** How wide the break is (in em) at a given strength 0..1: full for new words, gone by 0.85. */
export function breakWidth(strength: number): number {
  const s = Math.max(0, Math.min(1, strength));
  return s >= 0.85 ? 0 : 0.2 * (1 - s / 0.85);
}

/** The line cut at its breaks. Offsets outside the text, or out of order, are ignored. */
export function splitAt(thai: string, breaks: readonly number[] | undefined): string[] {
  if (!breaks?.length) return [thai];
  const out: string[] = [];
  let prev = 0;
  for (const b of breaks) {
    if (!Number.isInteger(b) || b <= prev || b >= thai.length) continue;
    out.push(thai.slice(prev, b));
    prev = b;
  }
  out.push(thai.slice(prev));
  return out;
}

export function ThaiLine({ thai, breaks, refId, strength, className, style }: {
  thai: string;
  breaks?: readonly number[];
  /** the card this line belongs to: its strength fades the breaks */
  refId?: string;
  /** or the strength directly */
  strength?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const { settings, engine } = useApp();
  const mode = settings.wordBreaks ?? 'fade';
  const s = mode === 'on' ? 0 : strength ?? (refId ? engine.strengthOf(refId) : 0);
  const w = mode === 'off' ? 0 : breakWidth(s);
  const parts = w > 0 ? splitAt(thai, breaks ?? breaksOf(thai)) : [thai];
  return (
    <span className={className} style={style} lang="th">
      {parts.length === 1 ? thai : parts.map((p, i) => (
        <span key={i} style={i ? { marginLeft: `${w}em` } : undefined}>{p}</span>
      ))}
    </span>
  );
}
