// Everything beside the path, always open and never part of a level: what is due, the phrasebook, the night ride, how Thai works,
// letters, listening, and the four tools (counting, money, the time, the days), which show how far they reach today.

import { useMemo } from 'react';
import { useApp, useStoreVersion } from '../app/context';
import { Link } from '../app/router';
import { sp } from '../content/spelling';
import { Roman } from './Roman';
import { FUNDAMENTALS, knownNow, reachOf } from './fundamentals';

/** `ride`: with the night ride as a picture on top. `onGo`: how to leave (from a sheet). */
export function Tools({ ride, onGo }: { ride?: boolean; onGo?: (href: string) => void }) {
  const { store, engine, content, settings } = useApp();
  const version = useStoreVersion();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const known = useMemo(() => knownNow(store, engine), [store, engine, version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const letters = useMemo(() => [...engine.introducedRefs()].filter((r) => r.startsWith('letter:')).length, [engine, version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const due = useMemo(() => engine.dueNow().length, [engine, version]);
  const list: { to: string; name: string; note: string }[] = [
    { to: '/review', name: 'Review', note: due ? `${due} to refresh` : 'Nothing due' },
    { to: '/trip', name: 'Phrasebook', note: 'For your trip' },
    ...(ride ? [] : [{ to: '/night-ride', name: 'Night ride', note: 'The city after dark' }]),
    { to: settings.primerDone ? '/foundations' : '/primer', name: 'How Thai works', note: settings.primerDone ? '60 short lessons' : 'Five minutes' },
    ...FUNDAMENTALS.map((f) => {
      const n = reachOf(f, known);
      return { to: `/topic/${f.topic}`, name: f.title, note: n ? `As far as ${f.rungs[n - 1].label.toLowerCase()}` : 'Not started' };
    }),
    { to: '/letters', name: 'Letters', note: letters ? `${letters} of ${content.letters.length} met` : 'Read the signs' },
    { to: '/ears', name: 'By ear', note: 'Two minutes' },
  ];
  const go = (to: string) => ({ to, onClick: onGo && ((e: { preventDefault(): void }) => { e.preventDefault(); onGo(to); }) });
  return (
    <section className="tools" aria-label="Tools">
      {!ride && <h2 className="t-head">Tools</h2>}
      {ride && (
        <Link {...go('/night-ride')} className="tools-ride" aria-label="Night ride, a scooter and the whole city after dark">
          <img src={`${import.meta.env.BASE_URL}packs/ride/card.webp`} alt="" width={960} height={420} decoding="async" />
          <span><strong>Night ride</strong><span lang="th">ขี่รถกลางคืน</span> <Roman>{sp('kìi rót glaang-kʉʉn')}</Roman></span>
        </Link>
      )}
      <ul>
        {list.map((x) => <li key={x.to}><Link {...go(x.to)} className="tool"><span className="tool-name">{x.name}</span><span className="t-note">{x.note}</span></Link></li>)}
      </ul>
    </section>
  );
}
