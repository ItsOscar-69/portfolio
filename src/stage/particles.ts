import * as THREE from 'three';
import { DRIFT, IDLE, SPREAD, waveDelay } from '../lib/handoff.ts';
import { PARTICLE_SIZE, STAGE_CAMERA } from '../lib/shapes.ts';
import type { PointSet } from '../lib/shapes.ts';
import { mulberry32 } from '../lib/rng.js';

// The stage's particles: one THREE.Points whose vertex shader blends every particle from one shape to the next.
// The CPU only uploads the two shapes when the pair changes; each frame it sets five uniforms.

// A TS constant as a GLSL float literal, so the shader can't drift from src/lib/handoff.ts.
const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

// How much the wave front is roughened: each particle's height in its shape is nudged by up to half this.
const WAVE_JITTER = 0.08;

const vertexShader = /* glsl */ `
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec3 aFromColor;
attribute vec3 aToColor;
attribute float aDelay;
attribute float aSeed;
uniform float uT;
uniform float uTime;
uniform float uSize;
uniform float uPixelRatio;
uniform float uIdle;
varying vec3 vColor;

const float PI = 3.141592653589793;
const float SPREAD = ${f(SPREAD)};
const float CURL = ${f(DRIFT.curl)};
const float FALL = ${f(DRIFT.fall)};
const float FREQUENCY = ${f(DRIFT.frequency)};
const float SPEED = ${f(DRIFT.speed)};
const float IDLE_AMPLITUDE = ${f(IDLE.amplitude)};
const float IDLE_SPEED = ${f(IDLE.speed)};
const float DISTANCE = ${f(STAGE_CAMERA.distance)};

// particleProgress, curlDrift, particleOffset and idleOffset mirror src/lib/handoff.ts line for line.
float particleProgress(float t, float delay) {
  float x = clamp((t - delay * SPREAD) / (1.0 - SPREAD), 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}

vec3 curlDrift(vec3 pos, float time) {
  vec3 q = pos * FREQUENCY;
  float s = time * SPEED;
  float c1 = cos(0.6 * q.x + 0.8 * q.y + 1.0 * s);
  float c2 = cos(0.6 * q.y + 0.8 * q.z + 1.7 * s + 2.1);
  float c3 = cos(0.8 * q.x + 0.6 * q.z + 2.3 * s + 4.2);
  return vec3(
    (-0.8 * c1 + 0.6 * c3) / 3.0,
    (0.6 * c1 - 0.8 * c2) / 3.0,
    (0.6 * c2 - 0.8 * c3) / 3.0);
}

vec3 particleOffset(float p, vec3 pos, float time) {
  float a = sin(PI * p);
  vec3 c = curlDrift(pos, time);
  return vec3(a * c.x * CURL, a * (c.y * CURL - FALL), a * c.z * CURL);
}

vec3 idleOffset(vec3 pos, float time) {
  vec3 c = curlDrift(pos, (time * IDLE_SPEED) / SPEED);
  return vec3(c.x * IDLE_AMPLITUDE, c.y * IDLE_AMPLITUDE, c.z * IDLE_AMPLITUDE);
}

void main() {
  float p = particleProgress(uT, aDelay);
  vec3 base = mix(aFrom, aTo, p);
  // uIdle is About's field's share of the blend, so the field keeps drifting at rest and nothing else does.
  vec3 pos = base + particleOffset(p, base, uTime) + uIdle * idleOffset(base, uTime);
  vColor = mix(aFromColor, aToColor, p);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  // PARTICLE_SIZE CSS px at the origin's depth, a little bigger or smaller per particle.
  float size = uSize * uPixelRatio * DISTANCE / max(-mv.z, 0.1);
  gl_PointSize = clamp(size * (0.85 + 0.3 * aSeed), 0.0, 64.0);
}`;

// Round, soft-edged points: the same falloff as Canvas UI's Particle Object, so the two read alike.
const fragmentShader = /* glsl */ `
uniform float uAlpha;
varying vec3 vColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c);
  float a = 1.0 - smoothstep(0.16, 0.25, r2);
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor, a * uAlpha);
}`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function createParticles(count: number) {
  const geometry = new THREE.BufferGeometry();
  const attribute = (name: string, size: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(count * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const from = attribute('aFrom', 3);
  const to = attribute('aTo', 3);
  const fromColor = attribute('aFromColor', 3);
  const toColor = attribute('aToColor', 3);
  const delay = attribute('aDelay', 1);
  const seeds = new Float32Array(count);
  const seedRng = mulberry32(0x5eed);
  for (let i = 0; i < count; i++) seeds[i] = seedRng();
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  // There's no `position` attribute, so the draw count comes from the range.
  geometry.setDrawRange(0, count);

  const uniforms = {
    uT: { value: 0 },
    uTime: { value: 0 },
    uAlpha: { value: 1 },
    uSize: { value: PARTICLE_SIZE },
    uPixelRatio: { value: 1 },
    uIdle: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  return {
    points,

    // Uploads both shapes and their colours, plus each particle's wave delay, taken from where it sits in `a`.
    setSegment(a: PointSet, b: PointSet, rng: () => number): void {
      if (a.count !== count || b.count !== count) throw new Error(`setSegment: shapes need ${count} points, not ${a.count} and ${b.count}`);
      (from.array as Float32Array).set(a.positions);
      (to.array as Float32Array).set(b.positions);
      (fromColor.array as Float32Array).set(a.colors);
      (toColor.array as Float32Array).set(b.colors);

      // waveDelay wants y and r in 0..1, so both are normalised over `a`'s own box.
      const p = a.positions;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < count; i++) {
        const x = p[i * 3]!, y = p[i * 3 + 1]!;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      const spanY = maxY - minY;
      const d = delay.array as Float32Array;
      let maxR = 0;
      for (let i = 0; i < count; i++) {
        const r = Math.hypot(p[i * 3]! - cx, p[i * 3 + 1]! - cy);
        d[i] = r;
        if (r > maxR) maxR = r;
      }
      for (let i = 0; i < count; i++) {
        const yNorm = clamp01((spanY > 0 ? (p[i * 3 + 1]! - minY) / spanY : 0.5) + (rng() - 0.5) * WAVE_JITTER);
        const r = maxR > 0 ? d[i]! / maxR : 0;
        d[i] = clamp01(waveDelay(yNorm, r));
      }
      for (const attr of [from, to, fromColor, toColor, delay]) attr.needsUpdate = true;
    },

    // `idle` (0..1) scales the at-rest drift: About's field's share of the blend, 0 for every other pair.
    update(t: number, time: number, alpha: number, pixelRatio: number, idle: number): void {
      uniforms.uT.value = t;
      uniforms.uTime.value = time;
      uniforms.uAlpha.value = alpha;
      uniforms.uPixelRatio.value = pixelRatio;
      uniforms.uIdle.value = idle;
      points.visible = alpha > 0;
    },

    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}

export type Particles = ReturnType<typeof createParticles>;
