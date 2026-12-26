// Trip mode (/trip): a phrasebook for when you are standing there. Pick the place, tap the line: it plays, and the Thai fills
// the screen to hold up. Teaches nothing, scores nothing. The voices are saved for use without a signal (offline.ts).

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../app/context';
import { Link, navigate, useRoute } from '../../app/router';
import { PlayIcon, useSoundState } from '../../audio/SoundLayer';
import type { PlayRequest } from '../../audio/sound';
import type { Content } from '../../content/repo';
import { myVoiceFor, type Settings } from '../../core/settings';
import type { VoiceId } from '../../content/types';
import { endingToAdd } from '../../content/polite';
import { clipVoices, isFemale, listenForm } from '../../screens/learn/parts/common';
import { Ending } from '../../screens/learn/parts/Said';
import { FitText } from '../../ui/FitText';
import { Label, ListHead, Row, Screen, Sheet, TopBar } from '../../ui/kit';
import { ThaiLine } from '../../ui/ThaiLine';
import { clipUrls, useSavedClips } from './offline';
import { CITIES, englishOf, PLACES } from './phrases';
import './trip.css';

export interface Phrase { ref: string; thai: string; roman: string; en: string; req: PlayRequest; /** the polite ending the recording leaves out */ add: { thai: string; roman: string } | null }

const EVERY = [...new Set([...PLACES.flatMap((p) => p.refs), ...CITIES.flatMap((c) => c.notes.flatMap((n) => n.say ?? []))])];

/** You speak as yourself here: the chosen voice when it is of your own sex, or else the first voice that is. */
export function tripVoice(s: Pick<Settings, 'myVoice' | 'identity'>): VoiceId {
  const v = myVoiceFor(s);
  return isFemale(v) === (s.identity === 'f') ? v : s.identity === 'f' ? 'f1' : 'm1';
}

/** A phrase in the learner's own form and voice, or null when the course does not have it. */
export function phraseOf(content: Content, ref: string, voice: VoiceId): Phrase | null {
  const g = isFemale(voice) ? 'f' : 'm';
  if (ref.startsWith('item:')) {
    const it = content.item(ref);
    if (!it) return null;
    // a word one sex says is still said by you: your own voice first, then the other of your sex
    const own = clipVoices(it).find((v) => v === voice) ?? clipVoices(it).find((v) => isFemale(v) === isFemale(voice)) ?? voice;
    const req = listenForm(it, own);
    return { ref, thai: req.thai, roman: req.roman ?? '', en: englishOf(ref, it.en), req, add: ref === 'item:thief' ? null : endingToAdd(req.thai, it.speaker ?? g) };
  }
  const l = content.lines.get(ref.slice(5));
  if (!l) return null;
  const f = l.forms?.[g] ?? l;
  const roman = f.roman ?? l.roman ?? '';
  return { ref, thai: f.thai, roman, en: l.en ?? '', req: { ref, thai: f.thai, roman, en: l.en, voice }, add: endingToAdd(f.thai, g) };
}

const KEY = 'phi.trip.used';
const today = () => new Date().toDateString();
function usedToday(): string[] {
  try { const u = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { day: string; refs: string[] } | null; return u?.day === today() ? u.refs : []; } catch { return []; }
}
function use(ref: string) {
  try { localStorage.setItem(KEY, JSON.stringify({ day: today(), refs: [ref, ...usedToday().filter((r) => r !== ref)].slice(0, 30) })); } catch { /* only today's list is lost */ }
}

export default function Trip() {
  const { query } = useRoute();
  const { content, settings, sound } = useApp();
  const [open, setOpen] = useState<Phrase | null>(null);
  const p = query.get('p');
  const voice = tripVoice(settings);
  const urls = useMemo(() => clipUrls(content, sound, EVERY.map((r) => phraseOf(content, r, voice)?.req).filter((r) => !!r)), [content, sound, voice]);
  const saved = useSavedClips(urls, sound.mode === 'audio');
  // a line whose clip did not play: said above the Thai, never over it
  const { caption } = useSoundState();
  const [silent, setSilent] = useState(false);
  useEffect(() => { if (caption) setSilent(caption.source !== 'audio'); }, [caption]);
  const place = p === 'used' ? { title: 'Used today', note: 'Go over them once before bed', refs: usedToday() } : PLACES.find((x) => x.id === p);
  const city = CITIES.find((x) => x.id === p);
  const list = (rs: string[]) => rs.map((r) => phraseOf(content, r, voice)).filter((x): x is Phrase => !!x);
  const play = (x: Phrase, slow = false) => void sound.play({ ...x.req, speed: slow ? 'slow' : 'normal' });
  const show = (x: Phrase) => { use(x.ref); setOpen(x); play(x); };
  const line = (x: Phrase) => (
    <button key={x.ref} type="button" className="pb-line" onClick={() => show(x)}>
      <span className="pb-play" aria-hidden="true"><PlayIcon size={14} /></span>
      <span className="pb-words"><b>{x.en}</b><span className="thai" lang="th"><ThaiLine thai={x.thai} />{x.add && <Ending text={x.add.thai} thai />}</span><span className="roman">{x.roman}{x.add && <Ending text={x.add.roman} />}</span></span>
    </button>
  );
  const close = () => { sound.stop(); setOpen(null); };
  const sheet = open && (
    <Sheet label={open.en} onClose={close}>
      <div className="pb-show">
        <div role="status"><Label>{!silent ? 'Hold it up, or say it with the voice' : sound.mode === 'captions' ? 'Sound is off in Settings' : navigator.onLine ? 'The voice could not play just now' : 'No signal, voice not saved yet'}</Label></div>
        <p className="thai pb-big" lang="th"><ThaiLine thai={open.thai} />{open.add && <Ending text={open.add.thai} thai />}</p>
        <FitText className="roman" min={12} lines={2}>{open.roman}{open.add && <Ending text={open.add.roman} />}</FitText>
        <p className="body">{open.en}</p>
        <div className="btn-row">
          <button type="button" className="pill" onClick={() => play(open, true)}>Slow</button>
          <button type="button" className="pill solid" onClick={() => play(open)}><PlayIcon size={14} /> Play</button>
        </div>
        <button type="button" className="pill text" onClick={close}>Close</button>
      </div>
    </Sheet>
  );

  if (place) {
    const ls = list(place.refs);
    return (
      <Screen top={<TopBar mid="Trip" parent="/trip" />} className="pb-screen">
        <div className="page-head">
          <h1 className="h-page">{place.title}</h1>
          {'calls' in place && place.calls
            ? <div className="pb-calls">{place.calls.map((c) => <a key={c.n} href={`tel:${c.n}`} className="pill small"><span>{c.who}</span> <b>{c.n}</b></a>)}</div>
            : <p className="body" style={{ margin: 0 }}>{place.note}</p>}
        </div>
        <div className="pb-chips" role="navigation" aria-label="Other places">
          {PLACES.filter((x) => x.id !== p).map((x) => <button key={x.id} type="button" className="pill small" onClick={() => navigate(`/trip?p=${x.id}`, true)}>{x.title}</button>)}
        </div>
        {ls.length ? <div className="pb-lines">{ls.map(line)}</div> : <p className="body">Nothing yet. Every line you play on the trip is kept here until midnight.</p>}
        {sheet}
      </Screen>
    );
  }
  if (city) {
    return (
      <Screen top={<TopBar mid="Trip" parent="/trip" />} className="pb-screen">
        <div className="page-head">
          <h1 className="h-page">{city.title}</h1>
          <p className="body" style={{ margin: 0 }}>{city.note}. Checked December 2026; prices move.</p>
        </div>
        <div className="pb-notes">
          {city.notes.map((n) => (
            <section key={n.title}>
              <h2>{n.title}</h2>
              <p>{n.body}</p>
              {n.say && <div className="pb-lines">{list(n.say).map(line)}</div>}
            </section>
          ))}
        </div>
        {sheet}
      </Screen>
    );
  }
  const used = usedToday().length;
  return (
    <Screen top={<TopBar mid="Trip" parent="/path" />} className="pb-screen">
      <div className="page-head">
        <h1 className="h-page">Phrasebook</h1>
        <p className="body" style={{ margin: 0 }}>Where are you? Tap a line and it plays.</p>
        {saved.state !== 'off' && (
          <p className="small pb-saved">
            {saved.state === 'ready' ? 'Saved on this device: it works with no signal.'
              : saved.state === 'saving' ? `Saving the voices for when you have no signal: ${saved.have} of ${saved.total}.`
                : saved.state === 'saver' ? 'Data saver is on, so the voices need a signal.'
                  : navigator.onLine ? `${saved.have} of ${saved.total} voices saved. The rest need a signal.` : `No signal. ${saved.have} of ${saved.total} voices are saved, and the Thai always shows.`}
            {' '}
            {(saved.state === 'saver' || (saved.state === 'waiting' && navigator.onLine)) && <button type="button" className="link" onClick={saved.save}>{saved.state === 'saver' ? 'Save them now' : 'Try again'}</button>}
          </p>
        )}
      </div>
      <div className="pb-places">
        {PLACES.map((x) => (
          <Link key={x.id} to={`/trip?p=${x.id}`} className={`pb-place ${x.id}`}><b>{x.title}</b><span className="small">{x.note}</span></Link>
        ))}
      </div>
      <section style={{ marginTop: 28 }}>
        <ListHead title="Tools" />
        <Row to="/numbers" right="Type it, read it out">Any number or price</Row>
        <Row to="/trip?p=used" right={used ? `${used} so far` : 'None yet'}>Used today</Row>
        <div className="rows-end" />
      </section>
      <section style={{ marginTop: 28 }}>
        <ListHead title="Good to know" />
        {CITIES.map((x) => <Row key={x.id} to={`/trip?p=${x.id}`} right={x.note}>{x.title}</Row>)}
        <div className="rows-end" />
      </section>
      {sheet}
    </Screen>
  );
}
