// Before the first night: who you'd like to meet. Asked once, in plain words, and changed any time in Settings.
import { useState } from 'react';
import type { Choice } from './run';

export function Meet({ you, name, adult, go, back }: { you: 'm' | 'f'; name: string; adult: boolean; go: (c: Choice) => void; back: () => void }) {
  const [n, setN] = useState(name), pick = (meet: 'f' | 'm', friends: boolean) => go({ meet, friends, adult, you, name: n.trim() || 'Sam' });
  return <div className="nr-panel nr-story" data-step="meet"><p className="nr-tag">Two nights in Krung Phi</p><h1>Who would you like to meet?</h1>
    <label className="nr-name-in"><span>What should they call you?</span><input value={n} maxLength={16} autoComplete="off" onChange={(e) => setN(e.target.value)} /></label>
    <div className="nr-sreps"><button className="nr-reply" onClick={() => pick('f', false)}><b>A woman</b></button><button className="nr-reply" onClick={() => pick('m', false)}><b>A man</b></button><button className="nr-reply" onClick={() => pick('f', true)}><b>Just friends</b></button></div>
    <p>Everybody in it is made up, and an adult. You can change this in Settings.</p><div className="nr-row"><button className="nr-ghost" onClick={back}>Not now</button></div></div>;
}
