import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { hexToRgb } from '../../lib/shapes.ts';
import type { PointSet } from '../../lib/shapes.ts';

export const PI_PALETTE: [string, number][] = [['#8dff9e', 0.7], ['#7fe9ff', 0.1], ['#ff9ad8', 0.1], ['#ffd36e', 0.1]];

const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();

// World-space surface area of a mesh.
function worldArea(mesh: THREE.Mesh): number {
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position');
  const idx = geo.index;
  const faces = idx ? idx.count / 3 : pos.count / 3;
  let area = 0;
  for (let f = 0; f < faces; f++) {
    for (let k = 0; k < 3; k++) {
      const v = idx ? idx.getX(f * 3 + k) : f * 3 + k;
      tri[k]!.fromBufferAttribute(pos, v).applyMatrix4(mesh.matrixWorld);
    }
    e1.subVectors(tri[1]!, tri[0]!);
    e2.subVectors(tri[2]!, tri[0]!);
    area += e1.cross(e2).length() / 2;
  }
  return area;
}

// Splits `count` across `weights` in proportion; floors, then gives the remainder to the largest.
function split(count: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  const counts = weights.map((w) => Math.floor((count * w) / total));
  let largest = 0;
  weights.forEach((w, i) => { if (w > weights[largest]!) largest = i; });
  counts[largest]! += count - counts.reduce((a, b) => a + b, 0);
  return counts;
}

function pickColour(palette: [string, number][], rgb: [number, number, number][], u: number): [number, number, number] {
  const total = palette.reduce((a, [, w]) => a + w, 0);
  let acc = 0;
  for (let i = 0; i < palette.length; i++) {
    acc += palette[i]![1] / total;
    if (u < acc) return rgb[i]!;
  }
  return rgb[rgb.length - 1]!;
}

// Samples `count` points over every mesh under `root`, in world space, in proportion to surface area.
export function piPoints(root: THREE.Object3D, count: number, rng: () => number, palette: [string, number][] = PI_PALETTE): PointSet {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  if (!meshes.length) throw new Error('piPoints: no meshes');
  const counts = split(count, meshes.map(worldArea));
  const rgb = palette.map(([hex]) => hexToRgb(hex));
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const p = new THREE.Vector3();
  let at = 0;
  meshes.forEach((mesh, m) => {
    const n = counts[m]!;
    if (!n) return;
    // setRandomGenerator exists in three 0.185 but is missing from @types/three.
    const sampler = new MeshSurfaceSampler(mesh) as MeshSurfaceSampler & { setRandomGenerator(fn: () => number): MeshSurfaceSampler };
    sampler.setRandomGenerator(rng).build();
    for (let i = 0; i < n; i++, at++) {
      sampler.sample(p);
      p.applyMatrix4(mesh.matrixWorld);
      positions.set([p.x, p.y, p.z], at * 3);
      colors.set(pickColour(palette, rgb, rng()), at * 3);
    }
  });
  return { positions, colors, count, alpha: 1 };
}
