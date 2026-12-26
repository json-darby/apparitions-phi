// A word or phrase as it is said aloud. The polite ending the voice adds is part of the text, in a quieter grey, so what you
// read is what you hear. An ending the recording leaves out, but you would add for a person, stands in brackets.
import { useApp } from '../../../app/context';
import { endingToAdd, SAY_TO } from '../../../content/polite';
import { sayForm, type Identity } from '../../../content/repo';
import type { Item } from '../../../content/types';
import { ThaiLine } from '../../../ui/ThaiLine';

export interface SaidParts { thai: string; roman: string; end: { thai: string; roman: string } | null; /** the voice says the ending; otherwise it is yours to add */ voiced: boolean }

export function saidParts(it: Item, identity: Identity): SaidParts {
  const bare = sayForm({ ...it, polite: undefined }, identity);
  if (!it.polite) return { ...bare, end: SAY_TO.has(it.id) ? endingToAdd(bare.thai, identity) : null, voiced: false };
  const full = sayForm(it, identity);
  return { ...bare, end: { thai: full.thai.slice(bare.thai.length), roman: full.roman.slice(bare.roman.length).trim() }, voiced: true };
}

/** `sex`: whose words, when a voice has just said them; the learner's own otherwise. */
export function SaidThai({ it, sex, refId, strength }: { it: Item; sex?: Identity; refId?: string; strength?: number }) {
  const { settings } = useApp();
  const p = saidParts(it, sex ?? settings.identity);
  return <><ThaiLine thai={p.thai} refId={refId} strength={strength} />{p.end && <Ending text={p.end.thai} voiced={p.voiced} thai />}</>;
}
export function SaidRoman({ it, sex }: { it: Item; sex?: Identity }) {
  const { settings } = useApp();
  const p = saidParts(it, sex ?? settings.identity);
  return <>{p.roman}{p.end && <Ending text={p.end.roman} voiced={p.voiced} />}</>;
}
export function Ending({ text, voiced, thai }: { text: string; voiced?: boolean; thai?: boolean }) {
  return <>{thai && voiced ? '' : ' '}<span className={`said-end ${thai ? '' : 'rom'}`} lang={thai ? 'th' : undefined}>{voiced ? text : `(${text})`}</span></>;
}
