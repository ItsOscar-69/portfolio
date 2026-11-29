// Hand-off maths for the home page's particle stage. Pure and closed-form: the particle shader mirrors
// every function here line for line, so keep them small.

export const FADE_MS = 400;
export const SPREAD = 0.5;
export const DRIFT = { curl: 0.35, fall: 0.6, frequency: 1.4, speed: 0.25 };
export const IDLE = { amplitude: 0.06, speed: 0.15 }; // About's field: a smaller, slower drift that runs at rest

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// The top of a shape leaves first (yNorm 1 = top), and the outer edge (r 1) lags the middle.
export function waveDelay(yNorm: number, r: number): number {
  return 0.6 * (1 - yNorm) + 0.4 * r;
}

// smoothstep(0, 1, clamp((t - delay * spread) / (1 - spread))), written out so it needs no GLSL builtin.
export function particleProgress(t: number, delay: number, spread: number = SPREAD): number {
  const x = clamp01((t - delay * spread) / (1 - spread));
  return x * x * (3 - 2 * x);
}

// How far a particle is off its path: 0 at both ends of its journey, 1 halfway.
export function driftAmount(p: number): number {
  return Math.sin(Math.PI * p);
}

// Curl of a vector potential A = sum_i a_i * sin(k_i . q + w_i * time * speed), with q = pos * frequency.
// curl(a f(k.q)) = f'(k.q) * (k x a), and div of that is f'' * k.(k x a) = 0, so the field is divergence-free.
// With the unit vectors below, n_i = k_i x a_i is a unit vector perpendicular to k_i, so:
//   v = (n1 * cos(k1.q + 1.0 s) + n2 * cos(k2.q + 1.7 s + 2.1) + n3 * cos(k3.q + 2.3 s + 4.2)) / 3,  s = time * speed
//   k1 = (0.6, 0.8, 0)    n1 = (-0.8, 0.6, 0)
//   k2 = (0, 0.6, 0.8)    n2 = (0, -0.8, 0.6)
//   k3 = (0.8, 0, 0.6)    n3 = (0.6, 0, -0.8)
// Each term has length at most 1, so |v| <= 1.
export function curlDrift(x: number, y: number, z: number, time: number): [number, number, number] {
  const qx = x * DRIFT.frequency, qy = y * DRIFT.frequency, qz = z * DRIFT.frequency;
  const s = time * DRIFT.speed;
  const c1 = Math.cos(0.6 * qx + 0.8 * qy + 1.0 * s);
  const c2 = Math.cos(0.6 * qy + 0.8 * qz + 1.7 * s + 2.1);
  const c3 = Math.cos(0.8 * qx + 0.6 * qz + 2.3 * s + 4.2);
  return [
    (-0.8 * c1 + 0.6 * c3) / 3,
    (0.6 * c1 - 0.8 * c2) / 3,
    (0.6 * c2 - 0.8 * c3) / 3,
  ];
}

export function particleOffset(p: number, x: number, y: number, z: number, time: number): [number, number, number] {
  const a = driftAmount(p);
  const c = curlDrift(x, y, z, time);
  return [a * c[0] * DRIFT.curl, a * (c[1] * DRIFT.curl - DRIFT.fall), a * c[2] * DRIFT.curl];
}

// The same curl field on its own slower clock (s = time * IDLE.speed), scaled down: still divergence-free,
// and |offset| <= IDLE.amplitude because |curlDrift| <= 1.
export function idleOffset(x: number, y: number, z: number, time: number): [number, number, number] {
  const c = curlDrift(x, y, z, (time * IDLE.speed) / DRIFT.speed);
  return [c[0] * IDLE.amplitude, c[1] * IDLE.amplitude, c[2] * IDLE.amplitude];
}

// Linear move toward target that takes `ms` to cross 0..1, whatever the frame rate.
export function approach(current: number, target: number, deltaSeconds: number, ms: number = FADE_MS): number {
  const step = (deltaSeconds * 1000) / ms;
  if (target > current) return Math.min(target, current + step);
  return Math.max(target, current - step);
}
