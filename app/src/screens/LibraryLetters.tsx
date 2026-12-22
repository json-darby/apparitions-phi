// The Library's letters: every letter in both shapes (the looped textbook shape and the loopless sign style seen on
// shop signs, menus and screens), sorted the ways that help reading: course order, class, sound, look-alikes, ending.

import { useMemo, useState } from 'react';
import { Link } from '../app/router';
import type { Letter } from '../content/types';
import { setOf } from '../phi2/letters/sets';
import { Label, Seg } from '../ui/kit';

export type LetterSort = 'course' | 'class' | 'sound' | 'alike' | 'final';
export type LetterShape = 'looped' | 'sign';

const SORTS: { v: LetterSort; label: string }[] = [
  { v: 'course', label: 'Course' },
  { v: 'class', label: 'Class' },
  { v: 'sound', label: 'Sound' },
  { v: 'alike', label: 'Similar' },
  { v: 'final', label: 'Ending' },
];

const CLASS_GROUPS: { cls: Letter['cls']; title: string; note: string }[] = [
  { cls: 'mid', title: 'Mid class', note: 'No mark: mid tone. Every tone mark works on these.' },
  { cls: 'high', title: 'High class', note: 'No mark: rising tone on a live syllable.' },
  { cls: 'low', title: 'Low class', note: 'No mark: mid tone. Pairs with the high class for the same sounds.' },
  { cls: 'vowel', title: 'Vowels', note: 'Written before, after, above or below the consonant.' },
  { cls: 'tonemark', title: 'Tone marks', note: 'Sit above the consonant; what they do depends on its class.' },
];

// endings in the order they are taught: the stopped ones, then the live ones
const FINAL_ORDER = ['k', 't', 'p', 'n', 'm', 'ng', 'i', 'o'];
const FINAL_NOTE: Record<string, string> = {
  k: 'Stopped, cut short at the back.',
  t: 'Stopped: many letters end as t.',
  p: 'Stopped, lips closed.',
  n: 'Live: ร, ล and ญ all end as n.',
  m: 'Live.',
  ng: 'Live.',
  i: 'Live: written i in romanisation.',
  o: 'Live: written o in romanisation.',
};

interface Group { key: string; title: string; note?: string; thai?: string; letters: Letter[] }

const SHAPE_KEY = 'phi.letterShape';
function readShape(): LetterShape {
  try { return localStorage.getItem(SHAPE_KEY) === 'sign' ? 'sign' : 'looped'; } catch { return 'looped'; }
}
function saveShape(s: LetterShape) {
  try { localStorage.setItem(SHAPE_KEY, s); } catch { /* the choice just isn't remembered */ }
}

export function groupLetters(letters: Letter[], sort: LetterSort): Group[] {
  const consonants = letters.filter((l) => l.cls === 'mid' || l.cls === 'high' || l.cls === 'low');
  switch (sort) {
    case 'course':
      return [{ key: 'all', title: '', letters: [...letters].sort((a, b) => a.day - b.day) }];
    case 'class':
      return CLASS_GROUPS.map((g) => ({ key: g.cls, title: g.title, note: g.note, letters: letters.filter((l) => l.cls === g.cls) })).filter((g) => g.letters.length);
    case 'sound': {
      const by = new Map<string, Letter[]>();
      for (const l of consonants) by.set(l.initial, [...(by.get(l.initial) ?? []), l]);
      return [...by.entries()]
        .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
        .map(([s, ls]) => ({ key: s, title: s === '(silent)' ? 'Silent, carries a vowel' : `Starts “${s}”`, note: ls.length > 1 ? `${ls.length} letters, one sound` : undefined, letters: ls }));
    }
    case 'alike': {
      // letters joined by look-alike links, each cluster once
      const byId = new Map(letters.map((l) => [l.id, l]));
      const seen = new Set<string>();
      const out: Group[] = [];
      for (const l of letters) {
        if (seen.has(l.id) || !l.lookalikes.length) continue;
        const cluster: Letter[] = [];
        const todo = [l.id];
        while (todo.length) {
          const id = todo.pop()!;
          if (seen.has(id) || !byId.has(id)) continue;
          seen.add(id);
          const x = byId.get(id)!;
          cluster.push(x);
          todo.push(...x.lookalikes);
          for (const o of letters) if (o.lookalikes.includes(id)) todo.push(o.id);
        }
        if (cluster.length > 1) out.push({ key: l.id, title: 'Easy to mix up', thai: cluster.sort((a, b) => a.day - b.day).map((c) => c.char).join('  '), letters: cluster.sort((a, b) => a.day - b.day) });
      }
      return out;
    }
    case 'final': {
      const groups: Group[] = FINAL_ORDER.map((f) => ({ key: f, title: `Ends “${f}”`, note: FINAL_NOTE[f], letters: consonants.filter((l) => l.final === f) }));
      groups.push({ key: 'none', title: 'Never at the end', letters: consonants.filter((l) => !l.final) });
      return groups.filter((g) => g.letters.length);
    }
  }
}

export function LibraryLetters({ letters, met, strengthOf }: { letters: Letter[]; met: Set<string>; strengthOf: (ref: string) => number }) {
  const [sort, setSort] = useState<LetterSort>('course');
  const [shape, setShapeState] = useState<LetterShape>(readShape);
  const setShape = (s: LetterShape) => { setShapeState(s); saveShape(s); };
  const groups = useMemo(() => groupLetters(letters, sort), [letters, sort]);
  const main = shape === 'sign' ? 'thai thai-sign' : 'thai';
  const other = shape === 'sign' ? 'thai' : 'thai thai-sign';

  return (
    <section style={{ marginTop: 16 }}>
      <div className="letters-controls">
        <Seg label="Sort letters" value={sort} onChange={setSort} options={SORTS} />
        <Seg label="Letter shape" value={shape} onChange={setShape} options={[{ v: 'looped', label: 'Looped' }, { v: 'sign', label: 'Sign style' }]} />
      </div>
      <p className="small" style={{ margin: '10px 0 0' }}>
        {shape === 'looped'
          ? 'The textbook shapes, with their little loops. The small one in the corner is how signs and menus write it.'
          : 'How shop signs, menus and screens write it: no loops. The small one in the corner is the textbook shape.'}
      </p>
      {groups.map((g) => (
        <div key={g.key} style={{ marginTop: g.title ? 20 : 14 }}>
          {g.title && (
            <div className="letters-group-head">
              <Label fg>{g.title}</Label>
              {g.thai && <span className={main} lang="th" style={{ fontSize: 20 }}>{g.thai}</span>}
              {g.note && <span className="small">{g.note}</span>}
            </div>
          )}
          <div className="letters-grid">
            {g.letters.map((l) => {
              const isMet = met.has(`letter:${l.id}`);
              return (
                <Link
                  key={l.id}
                  to={`/writing?letter=${l.id}&mode=${isMet ? 'memory' : 'watch'}`}
                  className={`card letter-card${isMet ? '' : ' unmet'}`}
                  aria-label={`${l.char}, ${l.name}, ${l.keyword}${isMet ? '' : `, set ${setOf(l).n}`}`}
                >
                  <span className={`letter-alt ${other}`} lang="th" aria-hidden="true">{l.char}</span>
                  <span className={`letter-char ${main}`} lang="th">{l.char}</span>
                  <span className="small letter-name">{l.name}</span>
                  <span className="label letter-meta">
                    {sort === 'final' && l.final ? `ends ${l.final}` : sort === 'sound' || sort === 'alike' ? `${l.cls === 'vowel' || l.cls === 'tonemark' ? l.initial || l.keyword : `${l.cls} · ${l.initial}`}` : isMet ? `${Math.round(strengthOf(`letter:${l.id}`) * 100)}%` : `Set ${setOf(l).n}`}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
