// Makes the sounds off the main thread, so the road never stutters while the city learns to hum.
import { make } from './bank';
const me = self as unknown as { onmessage: (e: MessageEvent<{ names: string[]; sr: number }>) => void; postMessage(m: unknown, t?: Transferable[]): void };
me.onmessage = (e) => { for (const name of e.data.names) { const m = make(name, e.data.sr); me.postMessage({ name, ...m }, m.ch.map((c) => c.buffer as ArrayBuffer)); } me.postMessage(null); };
