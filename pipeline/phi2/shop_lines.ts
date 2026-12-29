// every line that can be spoken across a counter, as data: theirs, and yours. Bundled and run by city_voices.py
import { COFFEE, LINES, SHOPS } from '../../app/src/night/exchange';
import { HELP, replies } from '../../app/src/night/counter';
import { begin, follow, type Talk } from '../../app/src/night/exchange';
const theirs = new Map<string, unknown>(), yours = new Map<string, unknown>();
for (const s of SHOPS) {
  // everything they can say, by walking every way through the talk
  const seen = new Set<string>(), q: { t: Talk; can: string[] }[] = [{ t: begin(), can: [] }];
  while (q.length) { const { t, can } = q.pop()!, k = JSON.stringify([t.order, t.greeted, t.checked, t.all, t.priced, t.paid, t.given, t.over, t.about]); if (seen.has(k) || t.over) continue; seen.add(k);
    for (let p = 0; p < (replies(s, t, can).more ? 3 : 1); p++) for (const r of [...replies(s, t, can, p).list, ...(t.last.length ? HELP : [])]) { yours.set(r.line[0], { shop: s.id, line: r.line }); const a = follow(s, t, r.is); for (const l of a.say) theirs.set(l[0], { shop: s.id, line: l }); q.push({ t: a.talk, can: a.can }); } }
}
theirs.set(LINES.sorry[0], { shop: COFFEE.id, line: LINES.sorry });
console.log(JSON.stringify({ theirs: [...theirs.values()], yours: [...yours.values()] }));
