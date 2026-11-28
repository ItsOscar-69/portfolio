import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { piPoints, PI_PALETTE } from '../../src/stage/shapes/pi.ts';
import { mulberry32 } from '../../src/lib/rng.js';

// Two unit cubes; the second is scaled by sqrt(3), so its surface area is 3x the first.
const scene = () => {
  const root = new THREE.Group();
  const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  a.position.set(-5, 0, 0);
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  b.scale.setScalar(Math.sqrt(3));
  b.position.set(5, 0, 0);
  root.add(a, b);
  root.updateMatrixWorld(true);
  return root;
};

describe('piPoints', () => {
  it('splits points by surface area and keeps them inside the boxes', () => {
    const s = piPoints(scene(), 8000, mulberry32(1));
    expect(s.count).toBe(8000);
    let left = 0, right = 0;
    const h = Math.sqrt(3) / 2;
    for (let i = 0; i < 8000; i++) {
      const x = s.positions[i * 3]!, y = s.positions[i * 3 + 1]!, z = s.positions[i * 3 + 2]!;
      if (x < 0) {
        left++;
        expect(Math.abs(x + 5)).toBeLessThanOrEqual(0.5 + 1e-6);
        expect(Math.abs(y)).toBeLessThanOrEqual(0.5 + 1e-6);
        expect(Math.abs(z)).toBeLessThanOrEqual(0.5 + 1e-6);
      } else {
        right++;
        expect(Math.abs(x - 5)).toBeLessThanOrEqual(h + 1e-6);
        expect(Math.abs(y)).toBeLessThanOrEqual(h + 1e-6);
        expect(Math.abs(z)).toBeLessThanOrEqual(h + 1e-6);
      }
    }
    expect(left).toBe(2000);
    expect(right).toBe(6000);
  });
  it('is deterministic per seed and uses palette colours', () => {
    const a = piPoints(scene(), 400, mulberry32(4));
    const b = piPoints(scene(), 400, mulberry32(4));
    const c = piPoints(scene(), 400, mulberry32(5));
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.positions)).not.toEqual(Array.from(c.positions));
    expect(PI_PALETTE[0]![0]).toBe('#8dff9e');
    expect(a.colors.length).toBe(1200);
  });
});
