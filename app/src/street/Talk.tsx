// The Street: talk. Face above and replies below on a phone; face left and
// replies right on tablet and desktop, with number keys for replies. Any task
// can be opened here, done or not: a replay logs every answer but pays nothing.
// "Talk live" (Gemini Live through the app's local server) is offered only when the
// server answers /health; scripted is the default and the permanent offline mode.

import { useMemo, useState } from 'react';
import { useApp } from '../app/context';
import { Link, navigate, useRoute } from '../app/router';
import { GRID } from '../phi2/grid.data';
import { finishScenePart, finishStep, partHref, scenePartsOf, topicStepFrom } from '../phi2/session';
import { PLACES } from '../content/seed';
import { taskById, type StreetNode } from '../content/street-seed';
import type { Expression } from '../anim';
import { KeyHints, Label, Note, Screen, Seg, StepRail, TopBar } from '../ui/kit';
import { LivePanel, liveOffered, useLiveHealth } from '../live/LivePanel';
import { LiveRun } from '../live/tools';
import { DialogueRun, type ChoiceResult, type Outcome } from './dialogue';
import { DialoguePanel } from './parts/DialoguePanel';
import { Face } from './parts/Face';
import { RepStars } from './parts/RepStars';
import { SequenceOverlay, placeColour, useStreet } from './parts/common';
import { applyRun, clarityFor, repOf, REP_MAX } from './state';
import type { SequenceName } from '../anim';
import './street.css';

export default function Talk({ params }: { params: Record<string, string> }) {
  const { engine, settings, content, store } = useApp();
  // ?topic=&step=scene (a Phi 2 topic's scene) or ?level=N (a level scene): passing the conversation records it
  const { query } = useRoute();
  const topicScene = (() => { const t = topicStepFrom(query); return t?.step === 'scene' ? t : null; })();
  const task = useMemo(() => taskById(params.task, settings.identity), [params.task, settings.identity]);
  const levelScene = (() => {
    const n = Number(query.get('level'));
    const level = GRID.levels.find((l) => l.num === n);
    if (!level) return null;
    const parts = scenePartsOf(n, settings.adult, (id) => !!taskById(id, settings.identity)?.adult);
    const at = parts.indexOf(params.task);
    return at < 0 ? null : { n, title: level.scene.title, parts, at, last: at === parts.length - 1 };
  })();
  const home = topicScene ? `/topic/${topicScene.topic.id}` : levelScene ? '/' : '/street';
  const [street, update] = useStreet();
  const [run, setRun] = useState(() => (task ? new DialogueRun(task, engine) : null));
  const [firstMeeting] = useState(() => !!task && !street.met?.includes(task.person));
  const [replay, setReplay] = useState(() => !!task && street.done.includes(task.id));
  const [seq, setSeq] = useState<{ name: SequenceName; then: 'start' | 'end' } | null>(() =>
    task?.id === 'hotel-hello' && !street.seen?.includes('wai') ? { name: 'wai', then: 'start' } : null,
  );
  const [speaking, setSpeaking] = useState(false);
  const [expr, setExpr] = useState<Expression>('neutral');
  const [cue, setCue] = useState(0);
  const [runKey, setRunKey] = useState(0);
  const [node, setNode] = useState<StreetNode | null>(null);
  const [end, setEnd] = useState<{ outcome: Outcome | 'quit'; paid: { baht: number; rep: number }; replay: boolean } | null>(null);
  const health = useLiveHealth();
  const [mode, setMode] = useState<'scripted' | 'live'>('scripted');
  const [liveRun, setLiveRun] = useState<LiveRun | null>(null);
  const [, bump] = useState(0);

  if (!task || !run)
    return (
      <Screen top={<TopBar mid="The Street" parent="/street" />}>
        <h1 className="h-l">Nobody here</h1>
        <p className="body">That conversation does not exist.</p>
        <Link to="/street" className="pill" style={{ alignSelf: 'flex-start' }}>Back to the street</Link>
      </Screen>
    );
  if (task.adult && !settings.adult) return <AdultOff />;

  const place = PLACES.find((p) => p.id === task.place)!;
  const person = content.person(task.person)!;
  const colour = placeColour(task.place);
  const rep = repOf(street, task.person);

  const onResult = (r: ChoiceResult) => {
    setExpr(r.expression);
    setCue((c) => c + 1);
  };

  const live = mode === 'live' && liveRun ? liveRun : null;
  const active = live ?? run;

  const finish = (outcome: Outcome | 'quit') => {
    let paid = { baht: 0, rep: 0 };
    update((s) => {
      const res = applyRun(s, { taskId: task.id, person: task.person, outcome, baht: active.baht, rep: active.rep, reward: task.reward });
      paid = res.paid;
      return res.state;
    });
    setEnd({ outcome, paid, replay });
    if (outcome === 'done') {
      if (topicScene) finishStep(store, engine, settings.adult, topicScene, 1);
      if (levelScene) finishScenePart(store, engine, settings.adult, levelScene.n, levelScene.at, levelScene.parts.length);
    }
    if (outcome === 'done' && !task.where && (task.place === 'food' || task.place === 'market')) setSeq({ name: 'handover', then: 'end' });
    else if (outcome === 'failed') setSeq({ name: 'walkaway', then: 'end' });
  };

  const seqDone = () => {
    if (seq?.name === 'wai') update((s) => ({ ...s, seen: [...(s.seen ?? []), 'wai'] }));
    setSeq(null);
  };

  const again = (m: 'scripted' | 'live' = mode) => {
    setEnd(null);
    setExpr('neutral');
    setMode(m);
    if (m === 'live') setLiveRun(new LiveRun(task, engine));
    else setRun(new DialogueRun(task, engine));
    setRunKey((k) => k + 1);
    setReplay(street.done.includes(task.id));
  };

  const showMode = !end && (mode === 'live' || liveOffered(health, task, settings.adult));

  const started = !(seq && seq.then === 'start');

  return (
    <Screen top={<TopBar mid={task.where ?? place.name} parent={home} />}>
      <div className="street-talk" data-rows={Math.max(...Object.values(task.nodes).map((n) => n.options.length))}>
        <div className="talk-face">
          <Face
            who={task.person}
            colour={colour}
            clarity={clarityFor(rep)}
            speaking={speaking}
            tones={node?.tones}
            expression={expr}
            firstMeeting={firstMeeting}
            cue={cue}
            className="talk-app"
          />
          <RepStars rep={rep} name={person.name} colour={colour} style={{ top: '14%', right: '22%' }} />
          <div className="talk-name">
            <Label>
              {task.where ?? <>The Street · <span lang="th">{place.thaiSign}</span></>}
            </Label>
            <h1 className="h-l">{person.name}</h1>
          </div>
        </div>
        <div className="talk-main">
          <div className="hrow between wrap talk-title">
            <Label fg>{levelScene ? `${levelScene.title} · ${levelScene.at + 1} of ${levelScene.parts.length}` : task.title}</Label>
            {replay && !levelScene && <span className="label">Replay · no reward</span>}
          </div>
          <StepRail steps={task.steps} at={end ? task.steps.length : active.step} />
          {showMode && (
            <Seg
              label="Conversation mode"
              value={mode}
              options={[{ v: 'scripted', label: 'Scripted' }, { v: 'live', label: 'Talk live' }]}
              onChange={(m) => m !== mode && again(m)}
            />
          )}
          <hr className="rule" />
          {end ? (
            <TalkEnd
              outcome={end.outcome}
              name={person.name}
              paid={end.paid}
              replay={end.replay}
              accuracy={active.accuracy()}
              onAgain={() => again()}
              scene={levelScene && { title: levelScene.title, last: levelScene.last, level: levelScene.n }}
              back={levelScene && !levelScene.last && end.outcome === 'done'
                ? { to: partHref(levelScene.parts[levelScene.at + 1], levelScene.n), label: `Next: ${PLACES.find((p) => p.id === taskById(levelScene.parts[levelScene.at + 1], settings.identity)?.place)?.name ?? 'carry on'}` }
                : { to: home, label: topicScene ? 'Back to the topic' : levelScene ? 'Back to the path' : 'Back to the street' }}
            />
          ) : started && live ? (
            <LivePanel key={runKey} run={live} onEnd={finish} onFallback={() => again('scripted')} onChange={() => bump((n) => n + 1)} onSpeaking={setSpeaking} />
          ) : started ? (
            <DialoguePanel
              key={runKey}
              run={run}
              onResult={onResult}
              onEnd={finish}
              onSpeaking={setSpeaking}
              onNode={(n) => {
                setNode(n);
                setExpr(n.expression ?? 'neutral');
              }}
            />
          ) : null}
          <div className="talk-foot">
            <span className="small num">
              ฿{street.baht} · rep {rep}/{REP_MAX}
              {!live && run.patience < run.startPatience && !end ? ` · patience ${run.patience}/${run.startPatience}` : ''}
            </span>
            {!end && (
              <button type="button" className="pill small" onClick={() => (active.history.length ? finish('quit') : navigate(home))}>
                Walk away
              </button>
            )}
          </div>
          <KeyHints hints={live ? [['Space (hold)', 'talk'], ['R', 'hear again'], ['T', 'try again'], ['G', 'English']] : [['1–5', 'reply'], ['Space', 'hear again'], ['G', 'English']]} />
          {task.note && <Note>{task.note}</Note>}
        </div>
      </div>
      {seq && <SequenceOverlay name={seq.name} who={task.person} colour={colour} onDone={seqDone} />}
    </Screen>
  );
}

function TalkEnd({ outcome, name, paid, replay, accuracy, onAgain, back, scene }: { scene?: { title: string; last: boolean; level: number } | null; outcome: Outcome | 'quit'; name: string; paid: { baht: number; rep: number }; replay: boolean; accuracy: number; onAgain: () => void; back: { to: string; label: string } }) {
  const head =
    outcome === 'done' ? (scene?.last ? `${scene.title}. Done.` : 'Done.') : outcome === 'failed' ? `${name} has stopped listening.` : outcome === 'left' ? `${name} left.` : 'You walked away.';
  const sub =
    outcome === 'done'
      ? scene ? (scene.last ? (scene.level < GRID.levels.length ? `All of it, in Thai. Level ${scene.level + 1} is open.` : 'All of it, in Thai. That was the last level.') : 'On to the next. You can stop here and pick it up later.')
        : replay
        ? 'A replay. Every answer was logged; baht and reputation stay as they were.'
        : `${paid.baht >= 0 ? '+' : '−'}฿${Math.abs(paid.baht)} · ${paid.rep >= 0 ? '+' : '−'}${Math.abs(paid.rep)} rep with ${name}.`
      : outcome === 'quit'
        ? 'No harm done. The task is still open.'
        : 'Come back later. The task is still open.';
  return (
    <div className="stack gap-4 fade-in" style={{ padding: '8px 0 16px' }}>
      <h2 className="h-m">{head}</h2>
      <p className="body" style={{ margin: 0 }}>{sub}</p>
      {outcome !== 'quit' && <p className="small" style={{ margin: 0 }}>First-try accuracy {Math.round(accuracy * 100)}%.</p>}
      <div className="hrow wrap">
        <Link to={back.to} className="pill solid">{back.label}</Link>
        <button type="button" className="pill" onClick={onAgain}>Play it again</button>
      </div>
    </div>
  );
}

export function AdultOff() {
  return (
    <Screen top={<TopBar mid="After Hours" parent="/" />} narrow>
      <Label className="lead-label">18+ · Off</Label>
      <h1 className="h-l" style={{ marginTop: 10 }}>After Hours is off</h1>
      <p className="body" style={{ maxWidth: '52ch' }}>
        This chapter is for adults: bar conversation, a little flirting, saying no and hearing one. It stays non-explicit.
        Turn on 18+ content in Settings to open it.
      </p>
      <Link to="/settings" className="pill" style={{ alignSelf: 'flex-start' }}>Settings</Link>
    </Screen>
  );
}
