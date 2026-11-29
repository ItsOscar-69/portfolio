import { describe, it, expect } from 'vitest';
import { currentIndex, restIndex, segmentAt, stopTarget, mountedSections, sectionCentres, handOffCentres } from '../../src/lib/home-scroll.ts';
import type { SectionBox } from '../../src/lib/home-scroll.ts';

const VH = 900;
const three: SectionBox[] = [
  { id: 'a', top: 0, height: 900 },
  { id: 'b', top: 900, height: 900 },
  { id: 'c', top: 1800, height: 900 },
];

describe('home scroll model', () => {
  it('centres', () => expect(sectionCentres(three)).toEqual([450, 1350, 2250]));
  it('at the top', () => {
    expect(currentIndex(0, VH, three)).toBe(0);
    expect(restIndex(0, VH, three)).toBe(0);
    expect(segmentAt(0, VH, three)).toEqual({ from: 0, to: 1, t: 0 });
  });
  it('halfway between rests', () => {
    const s = segmentAt(450, VH, three);
    expect(s.from).toBe(0);
    expect(s.to).toBe(1);
    expect(s.t).toBeCloseTo(0.5, 6);
  });
  it('rest windows', () => {
    expect(restIndex(900, VH, three)).toBe(1);
    expect(restIndex(1000, VH, three)).toBe(1);
    expect(restIndex(1100, VH, three)).toBe(-1);
  });
  it('the hand-off reverses', () => {
    const down = segmentAt(600, VH, three);
    segmentAt(1500, VH, three);
    expect(segmentAt(600, VH, three)).toEqual(down);
  });
  it('stopTarget', () => {
    expect(stopTarget(0, VH, three, 1)).toBe(900);
    expect(stopTarget(900, VH, three, -1)).toBe(0);
    expect(stopTarget(1800, VH, three, 1)).toBeNull();
    expect(stopTarget(0, VH, three, -1)).toBeNull();
  });
  it('a last section taller than the screen finishes its hand-off when its top reaches the top of the screen', () => {
    const tall: SectionBox[] = [...three.slice(0, 2), { id: 'c', top: 1800, height: 2700 }];
    expect(handOffCentres(tall, VH)).toEqual([450, 1350, 2250]);
    expect(segmentAt(1800, VH, tall)).toEqual({ from: 1, to: 2, t: 1 });
    expect(segmentAt(1350, VH, tall).t).toBeCloseTo(0.5, 6);
    // Its rest window still sits on its centre, and a screen-tall last section is unchanged.
    expect(restIndex(1800, VH, tall)).toBe(-1);
    expect(restIndex(2700, VH, tall)).toBe(2);
    expect(handOffCentres(three, VH)).toEqual(sectionCentres(three));
  });
  it('mountedSections', () => {
    expect(mountedSections(450, VH, three)).toEqual([0, 1]);
    expect(mountedSections(900, VH, three)).toEqual([1]);
    const short: SectionBox[] = [0, 1, 2, 3, 4, 5].map((i) => ({ id: String(i), top: i * 810, height: 810 }));
    for (let y = 0; y <= 6 * 810 - VH; y += 10) {
      expect(mountedSections(y, VH, short).length).toBeLessThanOrEqual(2);
    }
  });
});
