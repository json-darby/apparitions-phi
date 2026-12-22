import { describe, expect, it } from 'vitest';
import { goesOn } from './gl/engine';

const inst = (o = {}) => ({ visible: true, dirty: false, animating: false, still: false, ...o });

describe('the dot engine keeps drawing', () => {
  it('goes on when a scene started moving during the frame (its picture had just arrived)', () => {
    expect(goesOn([inst({ animating: true })], false)).toBe(true);
  });
  it('rests when nothing on screen moves or needs drawing', () => {
    expect(goesOn([inst(), inst({ visible: false, dirty: true, animating: true })], false)).toBe(false);
  });
  it('rests on still pictures, and draws one again when it changes', () => {
    expect(goesOn([inst({ animating: true, still: true })], false)).toBe(false);
    expect(goesOn([inst({ animating: true })], true)).toBe(false);
    expect(goesOn([inst({ still: true, dirty: true })], true)).toBe(true);
  });
});
