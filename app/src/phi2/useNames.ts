// How the names beside the footprints wrap: measured in the page's own type at the size it really has (a larger text setting
// included), so the trail can be laid out round them before anything is drawn.

import { useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react';

export interface Wrapped { w: number; h: number; lines: string[] }

export const LINE = 1.25;

let pen: CanvasRenderingContext2D | null = null;
const wide = (font: string, tracking: number, s: string) => {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return s.length * 9;
  pen.font = font;
  return pen.measureText(s).width + tracking * s.length;
};

/** Words in as few lines as fit, then as even as they can be. */
export function balance(words: string[], width: number, size: (s: string) => number): string[] {
  const fill = (max: number) => {
    const out: string[] = [];
    for (const x of words) {
      const longer = out.length ? `${out[out.length - 1]} ${x}` : x;
      if (out.length && size(longer) <= max) out[out.length - 1] = longer;
      else out.push(x);
    }
    return out;
  };
  const best = fill(width);
  let lo = 0, hi = width;
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    if (fill(mid).length > best.length || words.some((x) => size(x) > mid)) lo = mid; else hi = mid;
  }
  return fill(hi);
}

export function useNames(root: RefObject<HTMLElement | null>) {
  const [text, setText] = useState(14);
  const [ready, setReady] = useState(() => typeof document === 'undefined' || !document.fonts || document.fonts.check("500 14px 'Inter Variable'"));
  useLayoutEffect(() => {
    // a letter in the names' own size says how large the device really draws them
    const probe = document.createElement('span');
    probe.className = 'path-words';
    probe.style.cssText = 'position:absolute;visibility:hidden';
    probe.textContent = 'M';
    root.current?.append(probe);
    const px = parseFloat(getComputedStyle(probe).fontSize) || 14;
    probe.remove();
    setText((was) => (Math.abs(was - px) > 0.2 ? px : was));
  });
  useEffect(() => { if (!ready) void document.fonts.load("500 14px 'Inter Variable'").then(() => setReady(true), () => setReady(true)); }, [ready]);
  const wrap = useMemo(() => {
    const fam = "'Inter Variable', Inter, system-ui, sans-serif";
    const font = `500 ${text}px ${fam}`, seen = new Map<string, Wrapped>();
    return (name: string, width: number): Wrapped => {
      const key = `${name}|${Math.round(width * 2)}`;
      let r = seen.get(key);
      if (!r) {
        const lines = balance(name.split(' '), width, (s) => wide(font, 0, s));
        r = { lines, w: Math.ceil(Math.max(...lines.map((l) => wide(font, 0, l)))) + 1, h: Math.ceil(lines.length * text * LINE) };
        seen.set(key, r);
      }
      return r;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, ready]);
  return { wrap, text };
}
