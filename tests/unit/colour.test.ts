import { describe, it, expect } from 'vitest';
import { blendHex, tintAt, stripColour } from '../../src/lib/colour.ts';
import type { SectionBox } from '../../src/lib/home-scroll.ts';

const three: SectionBox[] = [
  { id: 'a', top: 0, height: 900 },
  { id: 'b', top: 900, height: 900 },
  { id: 'c', top: 1800, height: 900 },
];
const tints = ['#000000', '#ff0000', '#0000ff'];

describe('colour', () => {
  it('blendHex', () => expect(blendHex('#000000', '#ffffff', 0.5)).toBe('#808080'));
  it('tintAt at a centre gives that tint', () => {
    expect(tintAt(0, 900, three, tints)).toBe('#000000');
    expect(tintAt(900, 900, three, tints)).toBe('#ff0000');
    expect(tintAt(1800, 900, three, tints)).toBe('#0000ff');
  });
  it('tintAt blends between centres and clamps at the ends', () => {
    expect(tintAt(450, 900, three, tints)).toBe('#800000');
    expect(tintAt(-500, 900, three, tints)).toBe('#000000');
    expect(tintAt(5000, 900, three, tints)).toBe('#0000ff');
  });
  it('stripColour', () => {
    expect(stripColour([[0, 0, 0], [200, 0, 0], [0, 0, 100]])).toBe('#ff0080');
    expect(stripColour([[0, 0, 0], [10, 20, 24]])).toBeNull();
    expect(stripColour([])).toBeNull();
  });
});
