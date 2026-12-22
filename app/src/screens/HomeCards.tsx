// The small cards a home screen shows only when there is something to say: this device can't play the recordings, the
// app can be installed, or it is time to keep a save file.

import { useApp, useStoreVersion } from '../app/context';
import { promptInstall, useInstall } from '../app/install';
import { clipsPlayable } from '../audio/AudioSound';
import { addDays, localDate } from '../core/dates';
import { canShareFiles, downloadSave, lastSave, shareSave } from '../db/saveDevice';
import { saveDue } from '../db/saveFile';
import { savedAgo } from './settings/SaveFiles';

export function NoClips() {
  if (clipsPlayable()) return null;
  return (
    <p className="card small" role="status" style={{ margin: '0 0 16px' }}>
      This device cannot play the app’s recordings, so the Thai shows as text only. Update to iOS or iPadOS 18.4 or
      later (or open the app in a current Chrome, Edge or Firefox) to hear every word.
    </p>
  );
}

/** After a week without a save file (once there is something worth keeping), one line and one button. */
export function SaveReminder({ day }: { day: number }) {
  const { store } = useApp();
  useStoreVersion();
  const today = localDate(Date.now());
  const last = lastSave(store);
  const studied = store.activity().filter((a) => a.ms > 0).length;
  if (!saveDue(last, today, studied)) return null;
  const ago = savedAgo(last, today);
  const save = () => void (canShareFiles() ? shareSave(store, day) : downloadSave(store, day));
  return (
    <section className="card" style={{ margin: '4px 0 16px' }} aria-label="Save your progress">
      <div className="hrow between wrap" style={{ gap: 10 }}>
        <p className="small" style={{ margin: 0, color: 'var(--fg-2)', maxWidth: '46ch' }}>
          {ago ? `Your last save file was ${ago}.` : 'Your progress lives only on this device.'} A save file keeps a copy you can load anywhere.
        </p>
        <button type="button" className="pill small" onClick={save}>Save a file</button>
      </div>
    </section>
  );
}

/**
 * The browser's install offer, as one line and one button (taking the offer
 * hides the browser's own banner, so this is where it lives). "Not now" hides
 * it for two weeks.
 */
export function InstallCard() {
  const { store } = useApp();
  useStoreVersion();
  const st = useInstall();
  const today = localDate(Date.now());
  const until = store.get<string | null>('install_hidden_until', null);
  if (st !== 'ready' || (until && until > today)) return null;
  return (
    <section className="card" style={{ margin: '4px 0 16px' }} aria-label="Install the app">
      <div className="hrow between wrap" style={{ gap: 10 }}>
        <p className="small" style={{ margin: 0, color: 'var(--fg-2)', maxWidth: '46ch' }}>
          Put APPARITIONS: PHI on your home screen: full screen, no address bar, and it works offline.
        </p>
        <span className="hrow" style={{ gap: 8 }}>
          <button type="button" className="pill small" onClick={() => store.set('install_hidden_until', addDays(today, 14))}>Not now</button>
          <button type="button" className="pill small solid" onClick={() => void promptInstall()}>Install</button>
        </span>
      </div>
    </section>
  );
}
