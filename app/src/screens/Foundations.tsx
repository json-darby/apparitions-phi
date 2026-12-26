// Foundations: how Thai works, all of it open from the first day. The five-minute start (tones, romanisation, polite
// endings) comes first, then the short lessons in the order they build on one another. Nothing here is locked, timed or scored.

import { useMemo } from 'react';
import { useApp } from '../app/context';
import { LESSON_SHELF, lessonFor } from '../content/lessons';
import { FUNDAMENTALS } from '../phi2/fundamentals';
import { ListHead, Row, Screen, TopBar } from '../ui/kit';

export default function Foundations() {
  const { settings } = useApp();
  const shelf = useMemo(() => LESSON_SHELF.map((g) => ({ title: g.title, lessons: Array.from({ length: g.to - g.from + 1 }, (_, i) => lessonFor(g.from + i)).filter((l) => !!l) })), []);
  return (
    <Screen top={<TopBar mid="Foundations" parent="/" />} narrow>
      <h1 className="h-l">Foundations</h1>
      <p className="small" style={{ marginTop: 8 }}>How Thai works. Everything is open, so start anywhere and come back as often as you like.</p>
      <section style={{ marginTop: 24 }}>
        <ListHead title="Start here" />
        <Row to="/primer" right={settings.primerDone ? 'Done · replay' : 'Five minutes'}>How Thai works</Row>
        <Row to="/tone-pairs" right="Your ear">The five tones, by ear</Row>
        <Row to="/letters" right="Read the signs">Letters</Row>
        <div className="rows-end" />
      </section>
      <section style={{ marginTop: 28 }}>
        <ListHead title="Always useful" />
        {FUNDAMENTALS.map((f) => <Row key={f.topic} to={`/topic/${f.topic}`}>{f.title}</Row>)}
        <div className="rows-end" />
      </section>
      {shelf.map((g) => (
        <section key={g.title} style={{ marginTop: 28 }}>
          <ListHead title={g.title} note={`${g.lessons.length} short lessons`} />
          {g.lessons.map((l) => <Row key={l.day} to={`/lesson?day=${l.day}&from=foundations`}>{l.title}</Row>)}
          <div className="rows-end" />
        </section>
      ))}
    </Screen>
  );
}
