// Your phone, afterwards: a missed call, a picture, a message days later. They come in their own time and wait as long as
// you like. Everything is kept, so the whole evening can be scrolled back through.
import { useEffect, useRef, useState } from 'react';
import { ThaiLine } from '../../ui/ThaiLine';
import { ask, canAsk, choices, planOf, send, type Asking } from './date';
import { arrived, nameOf, open, put, saying, text, unread, type Kept, type Message } from './run';
import './story.css';

export function Phone({ kept, save, photo, close, now = Date.now() }: { kept: Kept; save: (k: Kept) => void; /** the picture kept under this name, if there is one */ photo: (id: string) => string | undefined; close: () => void; now?: number }) {
  const all = arrived(kept, now), c = kept.choice, people = [...new Set(all.map((m) => m.who))], [who, setWho] = useState(unread(kept, now)[0]?.who ?? people[0]), [en, setEn] = useState<string[]>([]), foot = useRef<HTMLDivElement>(null), [asking, setAsking] = useState<Asking | null>(null);
  const mine = all.filter((m) => m.who === who), waiting = mine.find((m) => kept.sent[m.id] === undefined), shown = waiting ? mine.slice(0, mine.indexOf(waiting) + 1) : mine;
  useEffect(() => { foot.current?.scrollIntoView({ block: 'end' }); }, [who, shown.length, kept.sent, asking]);
  const guest = who === 'shy' || who === 'bold' ? who : null, talk = asking && asking.who === who ? asking : null, can = !waiting && guest && !kept.plan && canAsk(kept, guest);
  const say = (i: number) => { if (!talk) return; const a = send(talk, i, kept); setAsking(a); const plan = planOf(a); if (plan) save({ ...kept, plan }); };
  const line = (m: Message) => { const q = saying(m, kept), seen = en.includes(m.id); return <button className="ph-in" onClick={() => setEn((l) => (seen ? l.filter((x) => x !== m.id) : [...l, m.id]))} aria-label="Show or hide the English">
    {m.call && <small className="ph-call">Voice message</small>}{m.photo && (photo(m.photo) ? <img src={photo(m.photo)} alt="" /> : null)}
    {q.thai ? <><b lang="th"><ThaiLine thai={put(q.thai, m.who, c, 'thai')} /></b><i>{put(q.roman!, m.who, c, 'roman')}</i><small className={seen ? '' : 'off'}>{put(q.en, m.who, c, 'en')}</small></> : <b>{put(q.en, m.who, c, 'en')}</b>}</button>; };
  return <div className="ph" role="dialog" aria-label="Your phone">
    <header><div className="ph-tabs" role="tablist">{people.map((p) => <button key={p} role="tab" aria-selected={p === who} onClick={() => setWho(p)}>{nameOf(p, c)[0]}{all.some((m) => m.who === p && kept.sent[m.id] === undefined) && <span className="ph-dot" aria-label="new" />}</button>)}</div><button className="nr-ghost" onClick={close}>Close</button></header>
    <div className="ph-list">{!all.length && <p className="ph-none">Nothing yet.</p>}
      {shown.map((m) => { const n = kept.sent[m.id], r = n === undefined ? null : m.replies[n]; return <div key={m.id} className="ph-turn">{line(m)}{r && <p className="ph-out">{r.thai ? <><b lang="th">{put(r.thai, 'you', c, 'thai')}</b><i>{put(r.roman!, 'you', c, 'roman')}</i></> : <b>{r.en}</b>}</p>}{r?.back && <p className="ph-in"><b>{r.back}</b></p>}</div>; })}{talk?.said.map((t, i) => <p key={i} className={t.from === 'you' ? 'ph-out' : 'ph-in'}><b lang="th">{put(t.line.thai, t.from === 'you' ? 'you' : who, c, 'thai')}</b><i>{put(t.line.roman, t.from === 'you' ? 'you' : who, c, 'roman')}</i>{t.from === 'them' && <small>{t.line.en}</small>}</p>)}<div ref={foot} /></div>
    {can && !talk && <footer><button className="nr-go" onClick={() => setAsking(ask(guest))}>{c.friends ? 'Ask them to come out' : 'Ask them out'}</button></footer>}
    {talk && !planOf(talk) && <footer>{choices(talk).map((l, i) => <button key={l.thai} className="nr-reply" onClick={() => say(i)}><b lang="th">{put(l.thai, 'you', c, 'thai')}</b><span className="rom">{put(l.roman, 'you', c, 'roman')}</span><span className="eng">{l.en}</span></button>)}</footer>}
    {waiting && <footer>{waiting.replies.map((r, i) => open(r, kept) && <button key={i} className="nr-reply" onClick={() => save(text(kept, waiting, i))}>{r.thai ? <><b lang="th">{put(r.thai, 'you', c, 'thai')}</b><span className="rom">{put(r.roman!, 'you', c, 'roman')}</span><span className="eng">{r.en}</span></> : <b>{r.en}</b>}</button>)}</footer>}
  </div>;
}
