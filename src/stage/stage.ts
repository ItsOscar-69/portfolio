import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { projects } from '../content/projects.ts';
import type { HomeStore } from '../chapters/home-store.ts';
import { withBase } from '../lib/base.ts';
import { approach } from '../lib/handoff.ts';
import { currentIndex, restIndex, segmentAt } from '../lib/home-scroll.ts';
import { lifecyclePlan } from '../lib/lifecycle.js';
import { mulberry32 } from '../lib/rng.js';
import { SHAPE_BASE, STAGE_CAMERA, asSeenByCanvasUi, cloudPoints, fieldPoints, normalizePoints, stageLayout } from '../lib/shapes.ts';
import type { Box, PointSet } from '../lib/shapes.ts';
import { TIER_SETTINGS, particleCount, pickTier } from '../lib/tier.js';
import { createFpsMeter } from './fps.js';
import { createParticles } from './particles.ts';
import { createRestScenes, trackPointer, whenSettled } from './rest-scenes.ts';
import type { RestScenes } from './rest-scenes.ts';
import { bodyPoints } from './shapes/body.ts';
import { piPoints } from './shapes/pi.ts';
import { wordsCanvas, wordsPoints } from './shapes/words.ts';

// The home page's particle stage: one fixed, transparent WebGL 2 canvas behind the chapters. Each section has a
// shape; between two section centres the particles leave one in waves, drift and flow down, then gather into the
// next (src/lib/handoff.ts). At rest on Pico or DEAD TIRED, the stage's own rest scene fades in over the particles
// (rest-scenes.ts). The status goes to the store, and HomeClient mirrors it to <html data-stage>.

export interface StageHandle { dispose(): void }
type Tier = 'high' | 'mid' | 'low';
type Build = (aspect: number) => PointSet; // the same points every time, fitted to the aspect

// `live`: the shape follows something that changes (the strip's colours), so it's rebuilt as each hand-off starts.
interface Shape { id: string; name: string; live: boolean; build: Build | null; set: PointSet | null; aspect: number; ready: Promise<void> }

const INTRO_MS = 1600; // the cloud gathering into the words, at the top of the page only
const REFIT_MS = 150; // shapes are refitted this long after the aspect ratio stops changing
const ACCENTS = projects.map((p) => p.colour.accent);

function gpuName(gl: WebGL2RenderingContext): string {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch {
    return '';
  }
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const m of ([] as THREE.Material[]).concat(mesh.material)) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

// The Pi's surface points in the model's own units, and the box ASCII Object fits the model to (Box3.setFromObject,
// which takes each part's own box, turned with the part, so it's a little larger than the points'). The model itself is
// freed straight away.
async function glbPoints(url: string, count: number, rng: () => number): Promise<{ set: PointSet; box: Box }> {
  const draco = new DRACOLoader().setDecoderPath(withBase('/draco/'));
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(url);
    try {
      const { min, max } = new THREE.Box3().setFromObject(gltf.scene);
      return { set: piPoints(gltf.scene, count, rng), box: { min: min.toArray(), max: max.toArray() } };
    } finally {
      disposeTree(gltf.scene);
    }
  } finally {
    draco.dispose();
  }
}

// What each section turns into. Each build re-seeds its rng, so a refit samples the very same points. The words, the
// body and the Pi hand over to Canvas UI effects, so they're posed as those effects' camera sees them.
function shapeSource(id: string, index: number, count: number, words: () => Promise<HTMLCanvasElement>, scenes: RestScenes, store: HomeStore): { name: string; live?: boolean; load: () => Promise<Build> } {
  const rng = () => mulberry32(7919 * (index + 1));
  if (id === 'opening') {
    return { name: 'words', load: async () => { const canvas = await words(); return (a) => asSeenByCanvasUi(wordsPoints(canvas, count, rng(), stageLayout('words', a))); } };
  }
  if (id === 'about') return { name: 'field', load: async () => (a) => fieldPoints(count, rng(), a) };
  const project = projects.find((p) => p.id === id);
  if (!project) throw new Error(`no shape for the section "${id}"`);
  const { shape } = project;
  if (shape.kind === 'svg') {
    return { name: 'body', load: async () => { const text = await fetchText(withBase('/' + shape.src)); return (a) => asSeenByCanvasUi(bodyPoints(text, count, rng(), stageLayout('body', a))); } };
  }
  if (shape.kind === 'glb') {
    return { name: 'pi', load: async () => { const { set, box } = await glbPoints(withBase('/' + shape.src), count, rng()); return (a) => asSeenByCanvasUi(normalizePoints(set, stageLayout('pi', a), box)); } };
  }
  if (shape.kind === 'led' || shape.kind === 'layers') {
    // The strip and the shirt come from their rest worlds. If a world fails, its poster shows, and its particles are
    // a cloud in the project's accent.
    const load = async (): Promise<Build> => {
      scenes.ensure(index);
      await whenSettled(store, id);
      let cloud: PointSet | null = null;
      return (a) => scenes.shape(index, count, rng(), a) ?? (cloud ??= cloudPoints(count, rng(), [project.colour.accent]));
    };
    return { name: shape.kind === 'led' ? 'led' : 'shirt', live: shape.kind === 'led', load };
  }
  throw new Error(`no shape for the section "${id}"`);
}

// The points' box on screen, in CSS px: left,top,right,bottom.
const v = new THREE.Vector3();
function projectBox(set: PointSet, camera: THREE.Camera, width: number, height: number): string {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (let i = 0; i < set.count; i++) {
    v.fromArray(set.positions, i * 3).project(camera);
    const x = ((v.x + 1) / 2) * width, y = ((1 - v.y) / 2) * height;
    if (x < l) l = x;
    if (x > r) r = x;
    if (y < t) t = y;
    if (y > b) b = y;
  }
  return [l, t, r, b].map((n) => Math.round(n)).join(',');
}

// Still mode (?still=<id>) holds one section at rest wherever the page is scrolled; its index, or -1.
function heldIndex(s: { still: string | null; sections: { id: string }[] }): number {
  return s.still ? s.sections.findIndex((x) => x.id === s.still) : -1;
}

// How many frames the held section must stay ready before the poster tool may take its picture.
const STILL_FRAMES = 45;

// Aborting `signal` (StageHost unmounting) disposes of the stage there and then, even while it's still loading.
export async function createStage(opts: { canvas: HTMLCanvasElement; store: HomeStore; signal: AbortSignal; tier?: Tier }): Promise<StageHandle> {
  const { canvas, store, signal } = opts;
  const html = document.documentElement;
  const sectionEls = new Map(Array.from(document.querySelectorAll<HTMLElement>('[data-section]'), (el) => [el.dataset.section ?? '', el]));
  const cleanups: (() => void)[] = [];
  let disposed = false;
  let failed = false;
  let leaving = false; // the page is going (pagehide): a fetch it cuts off then isn't a failure
  let raf = 0;
  let wordsUrl: string | null = null;
  let scenes: RestScenes | null = null;

  // Any failure ends the stage for this visit: one error, the loop stops, and the posters come back.
  const fail = (err: unknown) => {
    if (failed || disposed || leaving) return;
    failed = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    console.error('[stage] The particle stage stopped, so the posters show instead.', err);
    try { scenes?.dispose(); } catch { /* the posters come back either way */ } // stops the strip and its label
    store.set({ stage: 'failed' });
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    for (const fn of cleanups.splice(0).reverse()) {
      try { fn(); } catch { /* keep tearing down */ }
    }
    if (wordsUrl) URL.revokeObjectURL(wordsUrl);
    for (const el of sectionEls.values()) delete el.dataset.shapeBox;
    delete html.dataset.stageTier;
    delete html.dataset.stageShapes;
    delete html.dataset.stageAlpha;
    delete html.dataset.stillReady;
    delete html.dataset.wordsFont;
    store.set({ stage: 'off', wordsUrl: null });
  };
  const handle: StageHandle = { dispose };

  // Disposing on abort, not once the loads in flight settle, means a stage can't write to the store or <html> after the
  // next visit's stage has started: everything that settles later checks `disposed`.
  if (signal.aborted) {
    disposed = true;
    return handle;
  }
  signal.addEventListener('abort', dispose, { once: true });
  cleanups.push(() => signal.removeEventListener('abort', dispose));

  const onHide = () => { leaving = true; };
  const onShow = () => { leaving = false; }; // back from the back-forward cache
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', onShow);
  cleanups.push(() => { window.removeEventListener('pagehide', onHide); window.removeEventListener('pageshow', onShow); });

  store.set({ stage: 'loading' });
  // No WebGL 2 isn't an error: the posters simply stay.
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) {
    store.set({ stage: 'off' });
    return handle;
  }

  try {
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
    cleanups.push(() => { renderer.dispose(); renderer.forceContextLoss(); });
    renderer.setClearColor(0x000000, 0); // transparent, so the tint and the posters show through
    // Registered after the renderer's cleanup, so it's removed before forceContextLoss() runs.
    const onLost = (e: Event) => { e.preventDefault(); fail(new Error('the WebGL context was lost')); };
    canvas.addEventListener('webglcontextlost', onLost);
    cleanups.push(() => canvas.removeEventListener('webglcontextlost', onLost));

    const tier: Tier = opts.tier ?? pickTier({ gpu: gpuName(gl), cores: navigator.hardwareConcurrency || 4, width: window.innerWidth });
    html.dataset.stageTier = tier;
    const { dprCap } = TIER_SETTINGS[tier];
    const count = particleCount(SHAPE_BASE, tier);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(STAGE_CAMERA.fov, 1, 0.1, 50);
    camera.position.set(0, 0, STAGE_CAMERA.distance);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const particles = createParticles(count);
    scene.add(particles.points);
    cleanups.push(() => particles.dispose());
    const cloud = cloudPoints(count, mulberry32(1), ACCENTS); // the intro's start, and any shape still loading
    const restScenes = createRestScenes({ renderer, tier, store, leaving: () => leaving });
    scenes = restScenes;
    cleanups.push(() => restScenes.dispose());
    const pointerAt = trackPointer(cleanups);

    let width = 0, height = 0, dpr = 1;
    let version = 0; // bumps whenever what's on screen must be redrawn even though t and alpha haven't moved
    let refitTimer = 0;
    let intro: number | null = null; // ms into the intro while it plays
    const shapes = new Map<number, Shape>();

    const writeShapes = () => {
      html.dataset.stageShapes = [...shapes.entries()]
        .filter(([, s]) => s.set)
        .sort(([a], [b]) => a - b)
        .map(([, s]) => `${s.name}:${s.set!.count}`)
        .join(',');
    };
    const writeBox = (s: Shape) => {
      const el = sectionEls.get(s.id);
      if (el && s.set) el.dataset.shapeBox = projectBox(s.set, camera, width, height);
    };
    const fit = (s: Shape) => {
      s.set = s.build!(camera.aspect);
      s.aspect = camera.aspect;
      writeBox(s);
    };
    const refitAll = () => {
      if (failed || disposed) return;
      try {
        for (const s of shapes.values()) {
          if (!s.build) continue;
          if (s.aspect !== camera.aspect) fit(s);
          else writeBox(s);
        }
      } catch (err) {
        fail(err);
      }
    };

    const resize = () => {
      if (failed || disposed) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, dprCap);
      if (!w || !h || (w === width && h === height && nextDpr === dpr)) return;
      width = w;
      height = h;
      dpr = nextDpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false); // CSS sizes the canvas; this sizes its drawing buffer
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      restScenes.resize(w, h, dpr);
      version += 1;
      window.clearTimeout(refitTimer);
      refitTimer = window.setTimeout(refitAll, REFIT_MS);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener('resize', resize);
    cleanups.push(() => { ro.disconnect(); window.removeEventListener('resize', resize); window.clearTimeout(refitTimer); });

    // The words canvas is made once: the stage samples it, and Particle Object gets it as a PNG (store.wordsUrl).
    let wordsEl: HTMLCanvasElement | null = null;
    let wordsPromise: Promise<HTMLCanvasElement> | null = null;
    let published = false;
    const publishWords = () => {
      if (published || !wordsEl) return;
      published = true;
      wordsEl.toBlob((blob) => {
        if (!blob || disposed) return;
        wordsUrl = URL.createObjectURL(blob);
        store.set({ wordsUrl });
      }, 'image/png');
    };
    const words = () => (wordsPromise ??= wordsCanvas(mulberry32(42), ACCENTS).then((c) => {
      wordsEl = c;
      if (disposed) return c; // left while the font loaded
      html.dataset.wordsFont = c.dataset.font ?? '';
      if (intro === null) publishWords(); // otherwise once the intro has played, so the effect doesn't cover it
      return c;
    }));

    const ensure = (index: number) => {
      const id = store.get().sections[index]?.id;
      if (shapes.has(index) || id === undefined) return;
      const source = shapeSource(id, index, count, words, restScenes, store);
      const s: Shape = { id, name: source.name, live: source.live ?? false, build: null, set: null, aspect: 0, ready: Promise.resolve() };
      shapes.set(index, s);
      s.ready = source.load().then((build) => {
        if (shapes.get(index) !== s || failed || disposed) return; // dropped while it loaded
        s.build = build;
        fit(s);
        writeShapes();
      }).catch((err) => { if (shapes.get(index) === s) fail(err); });
    };
    const drop = (index: number) => {
      const s = shapes.get(index);
      if (!s) return;
      shapes.delete(index);
      const el = sectionEls.get(s.id);
      if (el) delete el.dataset.shapeBox;
      writeShapes();
    };
    // lifecyclePlan keeps the current section, the next and the one behind; the segment's own two are kept too,
    // because landing in the top half of a section needs the one above it before `current` moves.
    const plan = (current: number, from: number, to: number) => {
      const { load, dispose: drops } = lifecyclePlan(current, new Set(shapes.keys()), store.get().sections.length);
      for (const i of drops) if (i !== from && i !== to) drop(i);
      for (const i of [...load, from, to]) ensure(i);
    };

    // Go live only once the shape the visitor is looking at is ready, so the poster never fades onto a stand-in.
    const first = store.get();
    const needed: number[] = [];
    if (first.sections.length >= 2 && first.vh > 0) {
      const held = heldIndex(first);
      const seg = held >= 0 ? { from: held, to: Math.min(held + 1, first.sections.length - 1), t: 0 } : segmentAt(window.scrollY, first.vh, first.sections);
      if (held < 0 && seg.from === 0 && seg.t === 0) intro = 0; // at the top: the cloud gathers into the words
      needed.push(...(intro !== null || seg.t === 0 ? [seg.from] : seg.t === 1 ? [seg.to] : [seg.from, seg.to]));
      plan(held >= 0 ? held : currentIndex(window.scrollY, first.vh, first.sections), seg.from, seg.to);
    }
    await Promise.all(needed.map((i) => shapes.get(i)?.ready));
    if (failed || disposed) return handle;

    const fps = new URLSearchParams(window.location.search).has('fps') ? createFpsMeter(document) : null;
    if (fps) {
      fps.setTier(tier);
      cleanups.push(() => document.querySelectorAll('body > .fps').forEach((el) => el.remove()));
    }

    let time = 0, last = 0, alpha = -1, live = false, stillFrames = 0;
    let shownAlpha = ''; // <html data-stage-alpha>: the particle alpha to 2 dp, for the tests
    let pairFrom: PointSet | null = null, pairTo: PointSet | null = null;
    let drawn = '';
    let moving = false, movingFrom = -1, movingTo = -1;
    const mixes: number[] = []; // each section's rest scene opacity, 0 for sections without one
    const step = (now: number) => {
      const delta = last ? Math.min(0.1, Math.max(0, (now - last) / 1000)) : 0; // a long pause doesn't jump
      last = now;
      time += delta;
      fps?.tick(now);
      const s = store.get();
      if (s.sections.length < 2 || !(s.vh > 0)) return;
      const y = window.scrollY;
      const held = heldIndex(s);
      const seg = held >= 0 ? { from: held, to: Math.min(held + 1, s.sections.length - 1), t: 0 } : segmentAt(y, s.vh, s.sections);
      plan(held >= 0 ? held : currentIndex(y, s.vh, s.sections), seg.from, seg.to);

      // The intro plays by time while the visitor stays at the top; any scroll hands over to the scroll.
      if (intro !== null) {
        intro = seg.from === 0 && seg.t === 0 ? intro + delta * 1000 : INTRO_MS;
        if (intro >= INTRO_MS) {
          intro = null;
          publishWords();
        }
      }
      // A hand-off starts when t leaves 0 or 1, or the pair changes mid-move after a jump. A live shape (the strip)
      // takes its colours from that moment; the pair already flips at a section's centre while the strip still plays.
      const nowMoving = intro === null && seg.t > 0 && seg.t < 1;
      if (nowMoving && (!moving || seg.from !== movingFrom || seg.to !== movingTo)) {
        for (const i of [seg.from, seg.to]) {
          const shape = shapes.get(i);
          if (shape?.live && shape.build) fit(shape);
        }
      }
      moving = nowMoving;
      movingFrom = seg.from;
      movingTo = seg.to;

      const setOf = (i: number) => shapes.get(i)?.set ?? cloud;
      const from = intro !== null ? cloud : setOf(seg.from);
      const to = intro !== null ? setOf(0) : setOf(seg.to);
      const t = intro !== null ? intro / INTRO_MS : seg.t;
      if (from !== pairFrom || to !== pairTo) {
        particles.setSegment(from, to, mulberry32(intro !== null ? 99 : 100 + seg.from));
        pairFrom = from;
        pairTo = to;
        version += 1;
      }

      // At rest, the particles fade out once that section's own effect is ready to take over, or has failed and left
      // its poster showing (ruling R14).
      const rest = held >= 0 ? held : restIndex(y, s.vh, s.sections);
      const restId = rest >= 0 ? s.sections[rest]?.id : undefined;
      const effect = restId === undefined ? undefined : s.effects[restId];
      const gate = effect === 'ready' || effect === 'failed' ? 0 : 1;
      const target = gate * (from.alpha + (to.alpha - from.alpha) * t);
      const first = alpha < 0; // the first frame starts at its targets
      alpha = first ? target : approach(alpha, target, delta);
      const rounded = String(Math.round(alpha * 100) / 100);
      if (rounded !== shownAlpha) {
        shownAlpha = rounded;
        html.dataset.stageAlpha = rounded;
      }

      // Meanwhile that section's rest scene fades in, once its world is ready.
      for (let i = 0; i < s.sections.length; i++) {
        const aim = i === rest && restScenes.ready(i) ? 1 : 0;
        mixes[i] = first ? aim : approach(mixes[i] ?? 0, aim, delta);
      }
      const pointer = pointerAt(delta);

      // About's field drifts even at rest (spec §4.1). `idle` is its share of the blend; 0 during the intro.
      const isAbout = (i: number) => s.sections[i]?.id === 'about';
      const idle = intro !== null ? 0 : isAbout(seg.to) ? t : isAbout(seg.from) ? 1 - t : 0;

      // A rest scene animates, so it's drawn every frame while it shows. Otherwise nothing moves at rest, and a frame
      // is drawn only when something changed (the mixes are in the key, so a scene that has just faded out is cleared).
      const showing = mixes.some((m) => m > 0);
      const key = `${t},${alpha},${version},${mixes.join(',')}`;
      if ((t > 0 && t < 1) || idle > 0 || showing || key !== drawn) {
        particles.update(t, time, alpha, dpr, idle);
        renderer.render(scene, camera);
        const frame = { time, delta, pointer };
        mixes.forEach((mix, i) => restScenes.render(i, mix, frame));
        drawn = key;
      }
      if (!live) {
        live = true;
        store.set({ stage: 'live' });
      }
      // Still mode: ready once the held section's rest content is showing (its effect ready, the particles gone, its
      // scene faded in) and has been drawn for STILL_FRAMES more frames. A section that never gets there never is.
      if (held >= 0) {
        const showing = effect === 'ready' && alpha < 0.01 && (!restScenes.ready(held) || (mixes[held] ?? 0) > 0.99);
        stillFrames = showing ? stillFrames + 1 : 0;
        if (stillFrames >= STILL_FRAMES) html.dataset.stillReady = 'true';
      }
    };

    const frame = (now: number) => {
      raf = 0;
      if (failed || disposed) return;
      if (document.hidden) { last = 0; return; } // visibilitychange restarts the loop
      raf = requestAnimationFrame(frame);
      try { step(now); } catch (err) { fail(err); }
    };
    const onVisibility = () => {
      if (document.hidden || raf || failed || disposed) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', onVisibility);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));
    raf = requestAnimationFrame(frame);
  } catch (err) {
    fail(err);
  }
  return handle;
}
