// The songs are made here, off the main thread, a few bars ahead of the needle.
import { cards, press } from './press';
import type { Ask } from './radio';
const me = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage(m: unknown, t?: Transferable[]): void };
me.onmessage = (e) => { for (const b of press(e.data)) me.postMessage(b, [...new Set(b.layers.flatMap(([, x, y]) => [x.buffer as ArrayBuffer, y.buffer as ArrayBuffer]))]); };
me.postMessage(cards());
