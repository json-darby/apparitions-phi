// One fixed ride, the same every time: the market, the bars, a stop at the lights, the street, the bridge. The sound is
// rendered from it and the film can be shot from it, second for second. It is run inside the ride's page (needs __night).
// Text of a page script: sets window.__scene(t, N), to be called before every N.step(1 / 60).
Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); const { Ride } = await import('/src/night/ride.ts'); const seed = window.SEED ?? 2, W = N.world, street = (a, b) => W.streets.find((s) => s.a.id === a && s.b.id === b);
N.mem.met = ['left', 'straight', 'right', 'stop']; N.mem.steered = true; N.setDest(null); Object.assign(N.ride, new Ride(W, { st: street('laneSouth', 'laneNorth'), s: 92 }, seed)); { const r = N.ride; r.place({ street: street('laneSouth', 'laneNorth'), s: 92 }); r.free = true; } N.on(); N.pause(false); N.ride.cruise = 0.05;
const IN = { steer: 0, gas: 0, brake: 0 }; N.hands.read = () => IN; let asked = '', waited = 0;
/** keeps to a clear line through the traffic */
const pilot = (r) => { const d = r.st.dir, z = r.st.z(r.s), h = r.st.half, c = r.cars.filter((c) => !c.gone && !c.burst && Math.abs(c.x * d) < 12).map((c) => ({ x: c.x * d, g: (c.z - z) * d, hw: c.kind.w / 2, hl: c.kind.l / 2, own: c.st === r.st, v: c.v })).filter((c) => c.g > -5 && c.g < 60); let best = -h * 0.46, bc = 1e9; for (let x = -h + 0.9; x <= -0.6; x += 0.2) { let k = Math.abs(x + h * 0.46) * 0.6 + Math.abs(x - r.x) * 0.9; for (const q of c) { const close = q.own ? r.v - q.v : r.v + q.v, tt = (q.g - q.hl - 1) / Math.max(2, close); if (q.g + q.hl < -1.2 || tt > 2.6) continue; const gap = Math.abs(x - q.x) - q.hw - 0.55; if (gap < 0.35) k += 60 * (0.35 - gap) + 20; } if (k < bc) { bc = k; best = x; } } return r.turn ? 0 : Math.max(-0.66, Math.min(0.66, (best - r.x) * 0.75 - r.vx * 0.32)); };
const WAY = { 'laneSouth>laneNorth': 'right', 'laneNorth>hotel': 'left', 'hotel>bridgeWest': 'right' };
window.__scene = (t, N) => {
  const r = N.ride, at = `${r.st.a.id}>${r.st.b.id}`; IN.steer = pilot(r); IN.brake = 0; IN.gas = t < 1.2 ? 0 : 0.7; if (r.v > (r.st.half < 5 ? 8.6 : r.st.zone.id === 'neon' ? 9 : 15.5) && r.st.zone.id !== 'bridge') IN.gas = 0;
  if (WAY[at] && asked !== at && r.ahead < 62 && !r.turn) { asked = at; N.order(WAY[at], false); }
  if (at === 'laneNorth>hotel' && waited < 4 && r.ahead < 31 && !r.turn) { IN.gas = 0; IN.brake = r.ahead < 26 ? Math.min(1, 0.35 + (26 - r.ahead) * 0.12) : 0.2; if (r.v < 0.4) { waited += 1 / 60; IN.brake = 0.6; } }
};
