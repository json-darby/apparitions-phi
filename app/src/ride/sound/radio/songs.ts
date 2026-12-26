// Every song on the ride's radio, in the order it plays them: dub techno and dark, minimal techno, all of it ours. The first
// one has no end: it is played by the road.
import type { Song } from './desk';
import { echo } from './echo';
import { heart } from './ride';
export { LAYERS, Studio } from './desk';
export type { Layer, Song } from './desk';
export const SONGS: Song[] = [heart, echo];
