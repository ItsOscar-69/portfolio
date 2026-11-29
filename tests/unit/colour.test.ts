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
  it("tintAt reaches a tall last section's tint when its top reaches the top of the screen", () => {
    const tall: SectionBox[] = [...three.slice(0, 2), { id: 'c', top: 1800, height: 2700 }];
    expect(tintAt(1800, 900, tall, tints)).toBe('#0000ff');
    expect(tintAt(1350, 900, tall, tints)).toBe('#800080');
  });
  it('stripColour', () => {
    expect(stripColour([[0, 0, 0], [200, 0, 0], [0, 0, 100]])).toBe('#ff0080');
    expect(stripColour([[0, 0, 0], [10, 20, 24]])).toBeNull();
    expect(stripColour([])).toBeNull();
  });
});

describe('colour robustness', () => {
  it('tintAt with no sections gives the first tint, or a fallback', () => {
    expect(tintAt(100, 900, [], tints)).toBe('#000000');
    expect(tintAt(100, 900, [], [])).toBe('#000000');
    expect(tintAt(100, 900, three, [])).toBe('#000000');
  });
  it('tintAt with fewer tints than sections never throws', () => {
    const two = ['#000000', '#ff0000'];
    for (const y of [-100, 0, 450, 900, 1350, 1800, 5000]) {
      expect(tintAt(y, 900, three, two)).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(tintAt(1800, 900, three, two)).toBe('#ff0000');
  });
  it('blendHex rejects anything but #rrggbb', () => {
    expect(() => blendHex('#fff', '#000000', 0.5)).toThrow(/#fff/);
    expect(() => blendHex('nope', '#000000', 0.5)).toThrow(/nope/);
    expect(() => blendHex('#000000', '#12345g', 0.5)).toThrow(/#12345g/);
    expect(blendHex('#FF0000', '#00FF00', 0)).toBe('#ff0000');
  });
  it('blendHex clamps t', () => {
    expect(blendHex('#102030', '#a0b0c0', -1)).toBe('#102030');
    expect(blendHex('#102030', '#a0b0c0', 2)).toBe('#a0b0c0');
  });
});
