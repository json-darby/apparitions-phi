import { expect, it } from 'vitest';
import { DRINKS, poured } from './drinks';
import { COFFEE } from './exchange';
it('has the drink you ordered on the counter, whatever it is', () => { const seen = new Set<string>(); for (const drink of COFFEE.slots[0].is) for (const temp of ['hot', 'cold']) { const d = poured({ drink, temp }); expect(d, `${drink} ${temp}`).toBeTruthy(); seen.add(d!.id); } expect(seen.size).toBe(DRINKS.length); expect(poured({ drink: 'latte', temp: 'cold' })!.id).toBe('iced-latte'); expect(poured({ drink: 'latte', temp: 'hot' })!.id).toBe('latte'); });
