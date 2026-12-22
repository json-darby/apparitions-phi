// Is there a recording of this? Screens ask before offering a play button: a line still waiting for its voice shows its
// words and no button, and is never read out by anything else.

import type { SoundService } from './sound';

export function hasClip(sound: SoundService, req: { ref?: string; thai: string }): boolean {
  const s = sound as SoundService & { hasClip?: (r: { ref?: string; thai: string }) => boolean };
  return s.hasClip ? s.hasClip(req) : false;
}
