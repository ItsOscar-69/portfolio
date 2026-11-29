import * as THREE from 'three';
import { projects } from '../content/projects.ts';
import type { Project } from '../content/types.ts';
import type { EffectStatus, HomeStore } from '../chapters/home-store.ts';
import { withBase } from '../lib/base.ts';
import { stripColour } from '../lib/colour.ts';
import { EFFECTS, POWER_UP } from '../lib/led/effects.js';
import { FPS } from '../lib/led/maths.js';
import { sharedPlayer } from '../lib/led/player.js';
import { damp } from '../lib/motion.js';
import { ndcToStage } from '../lib/shapes.ts';
import type { PointSet } from '../lib/shapes.ts';
import { bloomFor } from '../lib/tier.js';
import { createBloom } from './bloom.js';
import { createComposite } from './composite.ts';
import layersWorld from './rest/layers.js';
import picoWorld from './rest/pico.js';

// The stage's own rest scenes: Pico's strip (the pico world) and DEAD TIRED's print (the layers world). The stage's
// renderer draws one into a half-float target, blooms it where the tier allows, and lays it over the particles at
// opacity `mix`. Each world also gives its section's particle shape, at the pose the scene rests in. The status goes
// to the store: effects[id], and store.strip with data-pico while the strip plays. A world that fails takes only its
// own section back to the poster; the stage carries on.

export interface RestFrame { time: number; delta: number; pointer: { x: number; y: number } }

interface World {
  scene: THREE.Scene;
  camera: THREE.Camera;
  bloom?: { strength: number; radius: number; threshold: number };
  update(frame: RestFrame & { progress: number; tier: string }): void;
  resize(width: number, height: number, dpr: number): void;
  restShape(count: number, rng: () => number): { positions: Float32Array; colors: Float32Array };
  dispose(): void;
}

type Kind = 'pico' | 'layers';
interface Entry { id: string; kind: Kind; status: 'loading' | 'ready' | 'failed'; world: World | null }

const STRIP_MS = 100; // how often the strip's colour and effect go to the store
const LABELS = new Map([POWER_UP, ...EFFECTS].map((e): [string, string] => [e.name, e.label]));
const FLAT = 0.7; // the layers world lies flat from this progress
const POINTER_SPREAD = 0.4; // how far the pointer at an edge lifts the print back from flat (Task 14 may tune it)

// The section's world: the strip's beads come from the pico world, the layer stack from the layers world.
function kindOf(project: Project): Kind | null {
  return project.shape.kind === 'led' ? 'pico' : project.shape.kind === 'layers' ? 'layers' : null;
}

// Each world's options. Both start posed where they rest, so neither swings round as it fades in.
function optionsFor(project: Project): Record<string, unknown> {
  const { shape } = project;
  if (shape.kind === 'layers') return { progress: FLAT, manifest: withBase('/' + shape.manifest), background: project.colour.tint, palette: ['#bca775', '#8c1f25'] };
  return { progress: 1, accent: project.colour.accent }; // the strip
}

// The strip faces you. The print lies flat with the pointer at the centre, the pose the particles landed in, and
// the pointer at an edge lifts it to 0.42, about a third of the full spread, so the layers shift apart (spec §6.1).
function progressFor(kind: Kind, pointer: { x: number; y: number }): number {
  return kind === 'pico' ? 1 : FLAT * (1 - POINTER_SPREAD * Math.min(1, Math.hypot(pointer.x, pointer.y)));
}

// Resolves once the world for `id` exists or has failed (effects[id] is ready or failed), or the stage has stopped, so
// a shape waiting on it never hangs.
export function whenSettled(store: HomeStore, id: string): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      const s = store.get();
      if (s.effects[id] === 'ready' || s.effects[id] === 'failed' || s.stage === 'off' || s.stage === 'failed') {
        off();
        resolve();
      }
    };
    const off = store.subscribe(check);
    check();
  });
}

// The rest scenes' pointer: window-wide pointermove for every pointer type, as -1..1 with y down (as the worlds were
// tuned), eased each frame. When a touch lifts or turns into a scroll, it eases back to the centre.
export function trackPointer(cleanups: (() => void)[]): (delta: number) => { x: number; y: number } {
  const aim = { x: 0, y: 0 };
  const at = { x: 0, y: 0 };
  const unit = (v: number) => Math.max(-1, Math.min(1, v));
  const move = (e: PointerEvent) => {
    aim.x = unit((e.clientX / window.innerWidth) * 2 - 1);
    aim.y = unit((e.clientY / window.innerHeight) * 2 - 1);
  };
  const end = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    aim.x = 0;
    aim.y = 0;
  };
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointerup', end, { passive: true });
  window.addEventListener('pointercancel', end, { passive: true });
  cleanups.push(() => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
  });
  return (delta) => {
    const k = damp(0.08, delta);
    at.x += (aim.x - at.x) * k;
    at.y += (aim.y - at.y) * k;
    return at;
  };
}

export function createRestScenes(opts: { renderer: THREE.WebGLRenderer; tier: string; store: HomeStore; leaving?: () => boolean }) {
  const { renderer, tier, store, leaving = () => false } = opts;
  const entries = new Map<number, Entry>();
  const bloom = createBloom();
  const composite = createComposite();
  const player = sharedPlayer();
  const buffer = new THREE.Vector2();
  let size = { width: 1, height: 1, dpr: 1 };
  let target: THREE.WebGLRenderTarget | null = null; // made on first use, shared: scenes draw and composite in turn
  let bloomBroken = false;
  let disposed = false;
  let stripId: string | null = null; // the section whose strip is playing
  let stripAt = -Infinity;

  const setStatus = (id: string, status: EffectStatus) => {
    const { effects } = store.get();
    if (effects[id] !== status) store.set({ effects: { ...effects, [id]: status } });
  };
  const setPico = (id: string, state: 'running' | 'stopped') => {
    const el = document.querySelector<HTMLElement>(`[data-section="${id}"]`);
    if (el) el.dataset.pico = state;
  };

  // Still mode: the strip shows Twin comets 2.4 s in, and stays there.
  const holdTwinComets = () => {
    player.select(1);
    for (let i = 0; i < 120; i++) player.advance(1.0001 / FPS, 'world'); // one frame per call, so none are dropped
    player.pause();
  };

  // While the Pico scene draws, the strip's colour and effect label go to the store every STRIP_MS.
  const playStrip = (id: string, time: number) => {
    if (stripId !== id) {
      stripId = id;
      stripAt = -Infinity;
      setPico(id, 'running');
    }
    if ((time - stripAt) * 1000 < STRIP_MS) return;
    stripAt = time;
    const { colours, effect } = player.state;
    const next = { colour: stripColour(colours), effect: LABELS.get(effect) ?? null };
    const { strip } = store.get();
    if (strip.colour !== next.colour || strip.effect !== next.effect) store.set({ strip: next });
  };
  const stopStrip = () => {
    if (stripId === null) return;
    setPico(stripId, 'stopped');
    stripId = null;
    store.set({ strip: { colour: null, effect: null } });
  };

  // One error per world, and only its own section shows its poster again. A load cut off by leaving the page isn't one.
  const fail = (entry: Entry, err: unknown) => {
    if (disposed || entry.status === 'failed' || leaving()) return;
    entry.status = 'failed';
    console.error(`[stage] The ${entry.id} rest scene stopped, so its poster shows instead.`, err);
    if (entry.id === stripId) stopStrip();
    setStatus(entry.id, 'failed');
    const { world } = entry;
    entry.world = null;
    try { world?.dispose(); } catch { /* it's gone either way */ }
  };

  // Bloom where the world asks for it and the tier allows it. If bloom itself breaks, the scenes carry on without.
  const glow = (world: World, into: THREE.WebGLRenderTarget) => {
    const request = bloomBroken ? null : bloomFor(tier, world.bloom);
    if (!request) return;
    try {
      bloom.apply(renderer, into, request);
    } catch (err) {
      bloomBroken = true;
      console.warn('[stage] Bloom failed, so the rest scenes carry on without it.', err);
    }
  };

  return {
    // Creates the world for a Pico or DEAD TIRED section; anything else is ignored. A failed world isn't retried.
    ensure(index: number): void {
      if (disposed || entries.has(index)) return;
      const id = store.get().sections[index]?.id;
      const project = projects.find((p) => p.id === id);
      const kind = project ? kindOf(project) : null;
      if (!id || !project || !kind) return;
      const entry: Entry = { id, kind, status: 'loading', world: null };
      entries.set(index, entry);
      setStatus(id, 'loading');
      const world = kind === 'pico' ? picoWorld : layersWorld;
      Promise.resolve()
        .then(() => world.create({ renderer, tier }, optionsFor(project)))
        .then((created: World) => {
          if (disposed) {
            created.dispose();
            return;
          }
          entry.world = created;
          created.resize(size.width, size.height, size.dpr);
          entry.status = 'ready';
          if (kind === 'pico' && store.get().still === id) holdTwinComets();
          setStatus(id, 'ready');
        })
        .catch((err: unknown) => fail(entry, err));
    },

    ready(index: number): boolean {
      return entries.get(index)?.status === 'ready';
    },

    // The section's particle shape in stage units, or null until its world is ready (or once it has failed).
    // restShape's z is 0, so every point sits on the stage camera's focal plane, where NDC x and y map exactly:
    // the particles land on the scene's own pixels.
    shape(index: number, count: number, rng: () => number, aspect: number): PointSet | null {
      const entry = entries.get(index);
      if (!entry?.world || entry.status !== 'ready') return null;
      try {
        const { positions, colors } = entry.world.restShape(count, rng);
        return { positions: ndcToStage(positions, aspect), colors, count, alpha: 1 };
      } catch (err) {
        fail(entry, err);
        return null;
      }
    },

    // Draws the section's scene over the particles at opacity `mix`. At 0 it draws nothing, and the strip stops.
    render(index: number, mix: number, frame: RestFrame): void {
      const entry = entries.get(index);
      if (!entry?.world || entry.status !== 'ready') return;
      if (!(mix > 0)) {
        if (entry.id === stripId) stopStrip();
        return;
      }
      const { world } = entry;
      try {
        world.update({ ...frame, progress: progressFor(entry.kind, frame.pointer), tier });
        if (!target) {
          renderer.getDrawingBufferSize(buffer);
          target = new THREE.WebGLRenderTarget(buffer.x, buffer.y, { type: THREE.HalfFloatType, depthBuffer: true });
        }
        renderer.setRenderTarget(target);
        renderer.render(world.scene, world.camera);
        glow(world, target);
        composite.draw(renderer, target.texture, mix);
      } catch (err) {
        fail(entry, err);
        return;
      } finally {
        renderer.setRenderTarget(null);
      }
      if (entry.kind === 'pico') playStrip(entry.id, frame.time);
    },

    // CSS px and the device pixel ratio, after the renderer itself has been resized.
    resize(width: number, height: number, dpr: number): void {
      size = { width, height, dpr };
      renderer.getDrawingBufferSize(buffer);
      target?.setSize(buffer.x, buffer.y);
      bloom.resize(buffer.x, buffer.y);
      for (const entry of entries.values()) {
        if (!entry.world) continue;
        try { entry.world.resize(width, height, dpr); } catch (err) { fail(entry, err); }
      }
    },

    // Frees everything and puts the state back: the strip stopped and every effect off.
    dispose(): void {
      if (disposed) return;
      stopStrip();
      disposed = true;
      if (entries.size) {
        const effects = { ...store.get().effects };
        for (const entry of entries.values()) {
          try { entry.world?.dispose(); } catch { /* keep tearing down */ }
          effects[entry.id] = 'off';
        }
        entries.clear();
        store.set({ effects });
      }
      target?.dispose();
      target = null;
      bloom.dispose();
      composite.dispose();
    },
  };
}

export type RestScenes = ReturnType<typeof createRestScenes>;
