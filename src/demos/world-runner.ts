import * as THREE from 'three';
import { gpuName } from '../lib/gpu-name.ts';
import { bloomFor, pickTier, TIER_SETTINGS } from '../lib/tier.js';
import { tierParam } from '../lib/tier-param.ts';
import type { Tier } from '../lib/tier-param.ts';
import { createBloom } from '../stage/bloom.js';
import { createComposite } from '../stage/composite.ts';

// A project page's own three.js runner for one of the home page's rest worlds (pico, layers), on a canvas of its own.
// It draws the way the home page's rest scenes do (src/stage/rest-scenes.ts): the world into a half-float target, bloom
// on that target where the tier allows, then a copy to the canvas with no colour conversion, because the worlds' colours
// are the values that reach the screen. It draws only while the canvas is on screen and the tab is visible.
//
// Aborting `signal` stops it at once, even mid-load: whatever it has made is freed, and runWorld rejects with an
// AbortError. A load that finishes after its component has gone leaves no renderer, loop or context behind.
// pause() holds it still: no frames are drawn and its clock stops, so the last picture stays, until resume() (ruling
// M3-R21). A resize while paused redraws that same moment, since resizing clears the canvas.

export type WorldName = 'pico' | 'layers';
export interface WorldInput { progress: number; pointer: { x: number; y: number } }
export interface RunHandle { setInput(input: Partial<WorldInput>): void; pause(): void; resume(): void; dispose(): void }

interface World {
  scene: THREE.Scene;
  camera: THREE.Camera;
  bloom?: { strength: number; radius: number; threshold: number };
  update(frame: { time: number; delta: number; progress: number; pointer: { x: number; y: number }; tier: Tier }): void;
  resize(width: number, height: number, dpr: number): void;
  dispose(): void;
}
interface WorldModule { create(stage: { renderer: THREE.WebGLRenderer; tier: Tier }, options?: Record<string, unknown>): Promise<World> }

const WORLDS: Record<WorldName, () => Promise<{ default: unknown }>> = {
  pico: () => import('../stage/rest/pico.js'),
  layers: () => import('../stage/rest/layers.js'),
};

const aborted = () => new DOMException('aborted', 'AbortError');

/**
 * Runs `world` on `canvas` until disposed. Rejects if there's no WebGL2 context or the world's `create` throws, and
 * with an AbortError if `signal` aborts first. Once running, a failure (a frame that throws, a lost context) stops it,
 * frees everything and calls `onError`.
 */
export async function runWorld(opts: {
  canvas: HTMLCanvasElement;
  world: WorldName;
  options?: Record<string, unknown>;
  tier?: Tier;
  signal?: AbortSignal;
  onError?: (err: unknown) => void;
}): Promise<RunHandle> {
  const { canvas, world: name, options = {}, signal, onError } = opts;
  if (signal?.aborted) throw aborted();
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('There is no WebGL2 context for the demo.');

  // Undone in reverse by dispose: the context is let go last.
  const cleanups: (() => void)[] = [() => gl.getExtension('WEBGL_lose_context')?.loseContext()];
  let disposed = false;
  let raf = 0;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    for (const fn of cleanups.splice(0).reverse()) {
      try { fn(); } catch { /* keep tearing down */ }
    }
  };

  try {
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
    cleanups.push(() => renderer.dispose());
    const tier: Tier = opts.tier ?? tierParam(window.location.search) ?? pickTier({ gpu: gpuName(gl), cores: navigator.hardwareConcurrency || 4, width: window.innerWidth });
    const { dprCap } = TIER_SETTINGS[tier];
    // Half-float needs EXT_color_buffer_float to be drawn into; without it the target is 8-bit and there's no bloom,
    // whose own targets are half-float too.
    const floatTargets = renderer.extensions.has('EXT_color_buffer_float');
    const target = new THREE.WebGLRenderTarget(1, 1, { type: floatTargets ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true });
    cleanups.push(() => target.dispose());
    const bloom = createBloom();
    cleanups.push(() => bloom.dispose());
    const composite = createComposite();
    cleanups.push(() => composite.dispose());

    const mod = await WORLDS[name]();
    if (signal?.aborted) throw aborted();
    const world = await (mod.default as WorldModule).create({ renderer, tier }, options);
    cleanups.push(() => world.dispose());
    if (signal?.aborted) throw aborted();

    const input: WorldInput = { progress: 1, pointer: { x: 0, y: 0 } }; // the rest pose, until setInput says otherwise
    const buffer = new THREE.Vector2();
    let width = 0;
    let height = 0;
    let dpr = 0;
    // CSS px and the device pixel ratio for the world; drawing-buffer px for the target and the bloom. Returns whether
    // anything changed.
    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, dprCap);
      if (!w || !h || (w === width && h === height && nextDpr === dpr)) return false;
      width = w;
      height = h;
      dpr = nextDpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false); // CSS sizes the canvas; this sizes its drawing buffer
      renderer.getDrawingBufferSize(buffer);
      target.setSize(buffer.x, buffer.y);
      bloom.resize(buffer.x, buffer.y);
      world.resize(w, h, dpr);
      return true;
    };

    let glow = floatTargets;
    let time = 0;
    const draw = (delta: number) => {
      time += delta;
      world.update({ time, delta, progress: input.progress, pointer: input.pointer, tier });
      try {
        renderer.setRenderTarget(target);
        renderer.render(world.scene, world.camera);
        const request = glow ? bloomFor(tier, world.bloom) : null;
        if (request) {
          try {
            bloom.apply(renderer, target, request);
          } catch (err) {
            glow = false;
            console.warn('[demo] Bloom failed, so the demo carries on without it.', err);
          }
        }
        composite.draw(renderer, target.texture, 1);
      } finally {
        renderer.setRenderTarget(null);
      }
    };

    // A frame now, so the canvas has a picture before anyone shows it, and a world that can't draw fails here.
    resize();
    draw(0);

    let failed = false;
    const fail = (err: unknown) => {
      if (failed || disposed) return;
      failed = true;
      dispose();
      onError?.(err);
    };

    let last = 0;
    let onScreen = false;
    let paused = false;
    const frame = (now: number) => {
      raf = 0;
      if (disposed) return;
      raf = requestAnimationFrame(frame);
      const delta = last ? Math.min(0.1, Math.max(0, (now - last) / 1000)) : 0; // a long pause doesn't jump
      last = now;
      try { draw(delta); } catch (err) { fail(err); }
    };
    const run = () => {
      if (disposed || paused || raf || !onScreen || document.hidden) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const seen = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      if (onScreen) run();
      else stop();
    });
    seen.observe(canvas);
    cleanups.push(() => seen.disconnect());
    const sized = new ResizeObserver(() => {
      try {
        if (resize() && paused) draw(0); // the same moment again: delta 0 moves nothing and the clock stays
      } catch (err) { fail(err); }
    });
    sized.observe(canvas);
    cleanups.push(() => sized.disconnect());
    const onVisibility = () => (document.hidden ? stop() : run());
    document.addEventListener('visibilitychange', onVisibility);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));
    // Registered after the renderer's cleanup, so it's removed before the context is let go on purpose.
    const onLost = (e: Event) => {
      e.preventDefault();
      fail(new Error('the WebGL context was lost'));
    };
    canvas.addEventListener('webglcontextlost', onLost);
    cleanups.push(() => canvas.removeEventListener('webglcontextlost', onLost));
    if (signal) {
      signal.addEventListener('abort', dispose, { once: true });
      cleanups.push(() => signal.removeEventListener('abort', dispose));
    }

    return {
      setInput(next) {
        if (next.progress !== undefined) input.progress = next.progress;
        if (next.pointer) input.pointer = { x: next.pointer.x, y: next.pointer.y };
      },
      pause() {
        paused = true;
        stop();
      },
      resume() {
        if (!paused) return;
        paused = false;
        run(); // its first frame has delta 0, so the clock picks up where it stopped
      },
      dispose,
    };
  } catch (err) {
    dispose();
    throw signal?.aborted ? aborted() : err;
  }
}
