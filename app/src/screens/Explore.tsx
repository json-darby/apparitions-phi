// Explore: everything beside the path, one line each. Nothing here is needed for a level; it is where you go for more.

import { useApp, useStoreVersion } from '../app/context';
import { useDevice } from '../app/device';
import { chapterReady } from '../street/state';
import { DRILLS, STREET, type ChapterId } from '../path/pathway';
import { SCHOOL } from '../school/names';
import { schoolDueCount } from '../school/reviews';
import { ListHead, Row, Screen, TopBar } from '../ui/kit';

const DRILL_NOTE: Record<string, string> = {
  'night-market': 'Slice the word you hear', 'heat-check': 'Serve what was ordered', 'last-orders': 'Stack a sentence',
  'ink-run': 'Catch the letters', 'tone-climb': 'Climb by tone',
};

export default function Explore() {
  const { settings, store, content } = useApp();
  useStoreVersion();
  const { device } = useDevice();
  const due = schoolDueCount(store);
  const chapters = STREET.filter((s) => (s.id === 'street' || chapterReady(s.id as ChapterId, content)) && (!s.adult || settings.adult));
  return (
    <Screen top={<TopBar mid="Explore" parent="/" />} narrow>
      <div className="page-head" style={{ marginBottom: 20 }}>
        <h1 className="h-page">Explore</h1>
        <p className="body" style={{ margin: 0 }}>All optional. The path has everything a level needs.</p>
      </div>
      <section>
        <ListHead title="Out and about" note="Two streets to walk" />
        {chapters.map((s) => <Row key={s.id} to={s.id === 'street' ? '/street' : `/street/${s.id}`} right={s.id === 'street' ? '9 people' : s.adult ? '18+' : 'Story'}>{s.title}</Row>)}
        <Row to="/soi" right="9 things">The street of things</Row>
        <Row to="/cast" right="Who’s who">Cast</Row>
        <div className="rows-end" />
      </section>
      <section style={{ marginTop: 28 }}>
        <ListHead title="Arcade" note="3 to 5 minutes" />
        {device === 'desktop' && !settings.desktopDrills
          ? <p className="small">Set to phone and tablet only. Settings, Arcade on desktop, turns it back on.</p>
          : DRILLS.map((d) => <Row key={d.id} to={`/drill/${d.id}`} right={DRILL_NOTE[d.id]}>{d.title}</Row>)}
        <div className="rows-end" />
      </section>
      <section style={{ marginTop: 28 }}>
        <ListHead title="Practise" />
        <Row to="/ears" right="Random listening">By ear</Row>
        <Row to="/numbers" right="Any number, said">Numbers</Row>
        <Row to="/tone-pairs" right="Your ear">Tone lab</Row>
        <Row to="/listen" right="Out loud">Listen and repeat</Row>
        <Row to="/letters" right="Five sets">Letters</Row>
        <Row to="/writing" right="Letters by hand">Writing studio</Row>
        <Row to="/school" right={due ? `${due} due` : 'Spoken lessons'}>
          <span style={{ display: 'block' }}>{SCHOOL.name}</span>
          <span className="small thai" lang="th" style={{ display: 'block' }}>{SCHOOL.thai}</span>
        </Row>
        <div className="rows-end" />
      </section>
      <section style={{ marginTop: 28 }}>
        <ListHead title="More" />
        <Row to="/trip" right="For when you are there">Phrasebook</Row>
        <Row to="/primer" right="Five minutes">How Thai works</Row>
        <Row to="/extras" right="Beside the course">Extras</Row>
        <Row to="/today" right="The first version">Day-by-day plan</Row>
        <div className="rows-end" />
      </section>
    </Screen>
  );
}
