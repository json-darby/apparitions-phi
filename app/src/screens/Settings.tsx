// Settings: speaking identity, daily minutes, trip date, 18+, motion,
// romanisation, desktop drills. Plus backup, reset and the 30-day simulator.

import { load as loadTale, save as saveTale } from '../night/story/kept';
import { useEffect, useState } from 'react';
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { useApp } from '../app/context';
import { keepSpelling, spelling, type Spelling } from '../content/spelling';
import { Link } from '../app/router';
import { SaveFiles } from './settings/SaveFiles';
import { ResetProgress } from './settings/ResetProgress';
import { formatSim, simulate } from '../engine/simulator';
import { planWords } from '../path/pathway';
import { checkNow, type Checked } from '../app/update';
import { Line, Label, Screen, SectionHead, Seg, Toggle, TopBar } from '../ui/kit';
import { fullscreenSupported, isStandalone } from '../app/fullscreen';
import { SoundSettings } from '../audio/SoundSettings';
import { LiveSettings } from '../live/LiveSettings';
import { FACE_COLOURS, faceColourLabel } from '../anim/tint';
import { promptInstall, useInstall } from '../app/install';

function fmtDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
}

/** A date as plain words and a chevron, over the browser's own date picker. */
function DateValue({ value, onChange, label, empty = 'Not set' }: { value: string | null; onChange: (v: string) => void; label: string; empty?: string }) {
  return (
    <span className="date-value">
      <span>{value ? fmtDate(value) : empty}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      <input
        type="date"
        value={value ?? ''}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            // a browser without showPicker opens its own picker
          }
        }}
      />
    </span>
  );
}

interface Credit {
  what?: string;
  creator?: string;
  license?: string;
  licensed?: boolean;
  source_url?: string;
  ai_generated?: boolean;
  changes?: string;
}

/** Image credits for the packs, read from packs/credits.json at runtime. */
function ImageCredits() {
  const [list, setList] = useState<Credit[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    fetch(`${import.meta.env.BASE_URL}packs/credits.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { images?: Credit[]; note?: string; people_note?: string } | null) => {
        if (!on) return;
        setList(Array.isArray(j?.images) ? j.images : []);
        setNotes([j?.note, j?.people_note].filter((x): x is string => typeof x === 'string' && x.length > 0));
      })
      .catch(() => on && setList([]));
    return () => {
      on = false;
    };
  }, []);
  if (!list || list.length === 0) return null;
  return (
    <details>
      <summary style={{ cursor: 'pointer' }}>Image credits ({list.length})</summary>
      <div className="stack gap-2" style={{ marginTop: 8 }}>
        {(notes.length ? notes : ['All images are AI-generated for this app.']).map((n) => (
          <p key={n} style={{ margin: 0 }}>{n}</p>
        ))}
        {list.map((c, i) => (
          <p key={i} style={{ margin: 0, overflowWrap: 'anywhere' }}>
            {c.what ?? 'Image'}
            {c.ai_generated ? ' (AI-generated)' : ''} · {c.creator || 'unknown author'} · {c.license || 'licence unknown'}
            {c.licensed === false ? ' (not licensed for this use)' : ''}
            {c.changes ? ` · ${c.changes}` : ''}
            {c.source_url ? <span style={{ display: 'block', opacity: 0.7 }}>{c.source_url}</span> : null}
          </p>
        ))}
      </div>
    </details>
  );
}

/** Install as an app: a button where the browser offers it, otherwise how to do it by hand. */
function InstallLine() {
  const st = useInstall();
  const note =
    st === 'installed'
      ? 'Installed. It opens full screen from your home screen and works offline.'
      : st === 'ready'
        ? 'Puts it on your home screen. It opens full screen, with no address bar, and works offline.'
        : st === 'ios'
          ? 'In Safari: the Share button, then Add to Home Screen. Open it from the new icon: full screen, and it works offline.'
          : 'In Chrome or Edge: the menu (⋮), then Add to Home screen or Install app. It then opens full screen and works offline.';
  return (
    <Line title="Install as an app" note={note}>
      {st === 'ready' && <button className="pill small" onClick={() => void promptInstall()}>Install</button>}
    </Line>
  );
}

/** The version you have, and a way to ask for a newer one without touching anything you have learnt. */
function UpdateLine() {
  const [at, setAt] = useState<Checked | 'asking' | null>(null);
  const built = new Date(`${__BUILD__.replace(' ', 'T')}Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const note = {
    asking: 'Checking…',
    fetching: 'Getting the new version. The app restarts by itself.',
    newest: 'You have the newest version.',
    offline: 'No connection. Try again when you are online.',
    failed: 'That did not finish. Try again.',
  };
  const busy = at === 'asking' || at === 'fetching';
  return (
    <Line title="Updates" note={<span role="status">{at ? note[at] : `Yours is from ${built}. Updating keeps your progress.`}</span>}>
      <button className="pill small" disabled={busy} onClick={() => { setAt('asking'); void checkNow(setAt); }}>Check for updates</button>
    </Line>
  );
}

export default function Settings() {
  const { settings: s, updateSettings: set, store } = useApp();
  // the spelling is read once, as the app starts: save everything, then start again on this same screen
  const respellApp = async (v: Spelling) => {
    if (v === spelling() || !keepSpelling(v)) return;
    set({ spelling: v });
    await store.flush();
    location.reload();
  };
  const [sim, setSim] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const runSim = async (track: 30 | 60) => {
    setBusy(true);
    setSim(null);
    const SQL = await initSqlJs({ locateFile: () => wasmUrl });
    const r = await simulate({ days: 30, track, seed: 11 }, undefined, SQL);
    const over = r.days.filter((d) => d.plannedReviewMin > d.capacityMin + 1e-9 || d.actualMin > d.budgetMin * 1.1).length;
    setSim(`${formatSim(r)}\n\n${over === 0 ? 'Every day inside budget.' : `${over} day(s) over budget.`}`);
    setBusy(false);
  };

  return (
    <Screen top={<TopBar mid="Settings" parent="/" />} narrow className="settings">
      <div className="page-head" style={{ marginBottom: 20 }}>
        <h1 className="h-page">Settings</h1>
      </div>

      <SectionHead title="You" />
      <Line title="Speaking" note="You hear both">
        <Seg label="Speaking identity" value={s.identity} onChange={(v) => set({ identity: v })} options={[{ v: 'm', label: 'Male' }, { v: 'f', label: 'Female' }]} />
      </Line>
      <Line title="Trip date" note="Nothing is scheduled past it">
        <DateValue label="Trip date" value={s.tripDate} onChange={(v) => set({ tripDate: v || null })} />
      </Line>
      <Line title="Name in The Street">
        <input type="text" className="line-input" value={s.name} placeholder="You" onChange={(e) => set({ name: e.target.value })} aria-label="Name" />
      </Line>

      <SoundSettings />
      <LiveSettings />

      <SectionHead title="Content" />
      <Line title="18+ content" note="After Hours and nightlife words, non-explicit">
        <Toggle label="18+ content" on={s.adult} onChange={(v) => set({ adult: v })} />
      </Line>
      <WhoYouMeet />
      <Line title="Fading romanisation" note="Fades as each word gets stronger. Tap to see it">
        <Toggle label="Fading romanisation" on={s.romanFade} onChange={(v) => set({ romanFade: v })} />
      </Line>
      <Line title="Spelling" note={`How Thai looks in English letters. ${s.spelling === 'sounded' ? 'Sounded out reads the way you would say it: kòrp-koon krúp.' : 'Exact gives every sound its own letters: kɔ̀ɔp-kun kráp.'} The app restarts to change it.`}>
        <Seg label="Spelling" value={s.spelling ?? 'exact'} onChange={(v) => void respellApp(v)} options={[{ v: 'exact', label: 'Exact' }, { v: 'sounded', label: 'Sounded out' }]} />
      </Line>
      <Line title="Word breaks" note="Faint gaps between words in the Thai script. Fade narrows them as the words get stronger.">
        <Seg label="Word breaks" value={s.wordBreaks ?? 'fade'} onChange={(v) => set({ wordBreaks: v })} options={[{ v: 'fade', label: 'Fade' }, { v: 'on', label: 'Always' }, { v: 'off', label: 'Off' }]} />
      </Line>
      <Line title="Review ratings" note="Simple is three buttons: didn’t know, hard, knew it. Auto keeps it simple for your first 14 days, then shows all six.">
        <Seg label="Review ratings" value={s.ratings ?? 'auto'} onChange={(v) => set({ ratings: v })} options={[{ v: 'auto', label: 'Auto' }, { v: 'simple', label: 'Simple' }, { v: 'detailed', label: 'Detailed' }]} />
      </Line>
      <Line title="Arcade on desktop" note="Off keeps the arcade to phone and tablet.">
        <Toggle label="Arcade on desktop" on={s.desktopDrills} onChange={(v) => set({ desktopDrills: v })} />
      </Line>
      <InstallLine />
      <Line
        title="Full screen"
        note={
          fullscreenSupported()
            ? 'Hides the address bar. The button in the top bar (or the side rail) turns it on and off; Esc also leaves. With this on, the app goes full screen on your first tap each time it opens.'
            : isStandalone()
              ? 'Already open as an installed app, with no address bar.'
              : 'This browser cannot hide its address bar for a page. On iPhone and iPad: Share, then Add to Home Screen, and open it from there. On Android: the menu, then Add to Home screen or Install app.'
        }
      >
        {fullscreenSupported() && !isStandalone() && <Toggle label="Open full screen" on={s.fullscreen} onChange={(v) => set({ fullscreen: v })} />}
      </Line>
      <div className="row line" style={{ cursor: 'default' }}>
        <span className="line-text">
          <span>Face colour</span>
          <span className="small">{faceColourLabel(s.faceColour ?? 'own')} · or double-tap any face</span>
        </span>
        <div className="swatches line-control" role="group" aria-label="Face colour">
          {FACE_COLOURS.map((c) => (
            <button key={c.id} type="button" className="swatch" aria-pressed={(s.faceColour ?? 'own') === c.id} aria-label={c.label} title={c.label} onClick={() => set({ faceColour: c.id })}>
              <i className={c.hex ? undefined : 'own'} style={c.hex ? { background: c.hex } : undefined} />
            </button>
          ))}
        </div>
      </div>
      <Line title="Reduced motion" note="Shows still dotted images instead of animation.">
        <Seg label="Reduced motion" value={s.reducedMotion} onChange={(v) => set({ reducedMotion: v })} options={[{ v: 'auto', label: 'Auto' }, { v: 'on', label: 'On' }, { v: 'off', label: 'Off' }]} />
      </Line>

      <SectionHead title="Day-by-day plan" note="The first version, kept in Explore" />
      <Line title="Daily minutes">
        <Seg label="Daily minutes" value={s.minutes} onChange={(v) => set({ minutes: v })} options={[{ v: 60, label: '60' }, { v: 30, label: '30' }]} />
      </Line>
      <Line title="Course length" note={`Sixty goes further: about ${planWords(60, s.minutes)} words${s.minutes === 60 ? ' and reading' : ''}. Progress stays if you switch.`}>
        <Seg label="Course length" value={s.courseDays} onChange={(v) => set({ courseDays: v })} options={[{ v: 30, label: '30 d' }, { v: 60, label: '60 d' }]} />
      </Line>
      <Line title="Day 1 was" note="Moves you along the course">
        <DateValue label="Start date" value={s.startDate} onChange={(v) => v && set({ startDate: v })} />
      </Line>

      <SectionHead title="Your progress" note="Kept on this device" />
      <SaveFiles />
      <ResetProgress />
      <Line title="Set-up questions again">
        <button className="pill small" onClick={() => { set({ onboarded: false }); }}>Open</button>
      </Line>

      <SectionHead title="Checks" />
      <Line title="30-day simulator" note="Runs 30 synthetic days of reviews through the real engine.">
        <span className="hrow">
          <button className="pill small" disabled={busy} onClick={() => void runSim(60)}>60 min</button>
          <button className="pill small" disabled={busy} onClick={() => void runSim(30)}>30 min</button>
        </span>
      </Line>
      {busy && <p className="small">Running…</p>}
      {sim && (
        <pre className="card" style={{ fontSize: 11, lineHeight: 1.5, overflowX: 'auto', whiteSpace: 'pre', marginTop: 12 }}>
          {sim}
        </pre>
      )}
      <Line title="Animation catalogue" note="Every animation placement, for checking on this device.">
        <Link to="/anim" className="pill small" style={{ textDecoration: 'none' }}>Open</Link>
      </Line>

      <SectionHead title="About" />
      <UpdateLine />
      <div className="stack gap-3 small" style={{ paddingTop: 16, paddingBottom: 40 }}>
        <p style={{ margin: 0 }}>
          The Thai text and audio are made and checked by machine: rule checks on spelling, tones and taught words, a
          second AI model, and every clip transcribed back. No native speaker has reviewed them yet, and the letter stroke
          orders are drafts.
        </p>
        <p style={{ margin: 0 }}>All people shown are AI-generated or drawn in code. No real person is depicted.</p>
        <ImageCredits />
        <Label>APPARITIONS: PHI · build {__BUILD__}</Label>
      </div>
    </Screen>
  );
}

/** The story in the ride: who it introduces you to. Only once it has begun; before that it asks you itself */
function WhoYouMeet() {
  const { store } = useApp();
  const [k, setK] = useState(() => loadTale(store));
  if (!k) return null;
  const now = k.choice.friends ? 'x' : k.choice.meet;
  const pick = (v: string) => { const n = { ...k, choice: { ...k.choice, meet: v === 'm' ? 'm' as const : v === 'f' ? 'f' as const : k.choice.meet, friends: v === 'x' } }; saveTale(store, n); setK(n); };
  return (
    <Line title="Two nights: who you meet" note="The story in the night ride. Everybody in it is made up">
      <Seg label="Who you meet" value={now} onChange={pick} options={[{ v: 'f', label: 'A woman' }, { v: 'm', label: 'A man' }, { v: 'x', label: 'Friends' }]} />
    </Line>
  );
}
