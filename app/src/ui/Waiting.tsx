// The face that keeps an empty screen company: a page with nothing on it yet is a quiet room with someone in it,
// not a black hole. Fills what is left between the words and the buttons, and gives way when there is little.

import { Apparition, personName } from '../anim';
import { useApp } from '../app/context';
import './steps.css';

export function Waiting({ who = 'pim' }: { who?: string }) {
  const { reducedMotion } = useApp();
  return (
    <div className="waiting" aria-hidden="true">
      <div><Apparition who={who} mode={reducedMotion ? 'still' : 'idle'} colour="#E8E8E8" clarity={0.8} label={personName(who)} /></div>
    </div>
  );
}
