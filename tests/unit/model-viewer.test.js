import { it, expect, vi, afterEach, beforeEach } from 'vitest';
import * as THREE from 'three';
import { createModelViewer } from '../../src/demos/model-viewer.js';
import { PARTS, meshName } from '../../src/lib/pi-parts.js';

// The model viewer turns three.js's page-wide THREE.ColorManagement.enabled off while it runs, and dispose() must put
// back what it found, however far its async mount had got: the home page's Canvas UI objects expect it on after a
// client-side Back. These tests watch the real flag on the real three module. Only what needs a GPU, a network or a
// DOM is faked: WebGLRenderer, the GLTF loader (whose load each test settles by hand), the meshopt decoder and
// OrbitControls. Vitest runs in node, so the figure is a hand-built stub with just what createModelViewer touches.

const fake = vi.hoisted(() => ({ renderers: [], loads: [] }));

vi.mock('three', async (importOriginal) => {
  const real = await importOriginal();
  class WebGLRenderer {
    constructor({ canvas }) {
      this.domElement = canvas;
      this.renders = 0;
      this.disposed = false;
      this.contextLost = false;
      fake.renderers.push(this);
    }
    setPixelRatio() {}
    setSize() {}
    render() { this.renders += 1; }
    dispose() { this.disposed = true; }
    forceContextLoss() { this.contextLost = true; }
  }
  return { ...real, WebGLRenderer };
});
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    setMeshoptDecoder() { return this; }
    loadAsync(url) {
      return new Promise((resolve, reject) => { fake.loads.push({ url, resolve, reject }); });
    }
  },
}));
vi.mock('three/addons/libs/meshopt_decoder.module.js', () => ({ MeshoptDecoder: {} }));
vi.mock('three/addons/controls/OrbitControls.js', () => ({
  OrbitControls: class {
    constructor(camera, element) { this.element = element; this.disposed = false; }
    addEventListener() {}
    update() { return false; }
    dispose() { this.disposed = true; }
  },
}));

function fakeElement(doc, tag) {
  const listeners = new Map();
  const classes = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    ownerDocument: doc,
    parentNode: null,
    children: [],
    className: '',
    textContent: '',
    dataset: {},
    style: {},
    attributes: {},
    type: '',
    clientWidth: 400,
    clientHeight: 300,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
    },
    setAttribute(name, value) { el.attributes[name] = String(value); },
    getAttribute(name) { return el.attributes[name] ?? null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatch(type) { for (const fn of [...(listeners.get(type) ?? [])]) fn({ type }); },
    listening(type) { return listeners.get(type)?.size ?? 0; },
    append(...nodes) {
      for (const n of nodes) {
        n.remove();
        n.parentNode = el;
        el.children.push(n);
      }
    },
    after(node) {
      node.remove();
      const parent = el.parentNode;
      node.parentNode = parent;
      parent.children.splice(parent.children.indexOf(el) + 1, 0, node);
    },
    remove() {
      if (!el.parentNode) return;
      el.parentNode.children = el.parentNode.children.filter((c) => c !== el);
      el.parentNode = null;
    },
    querySelector(selector) {
      const match = selector === '.model__stage' ? (c) => c.className === 'model__stage' : (c) => c.tagName === selector.toUpperCase();
      const walk = (node) => {
        for (const c of node.children) {
          if (match(c)) return c;
          const deeper = walk(c);
          if (deeper) return deeper;
        }
        return null;
      };
      return walk(el);
    },
  };
  return el;
}

// The figure ModelViewer renders: figure[data-model] > div.model__stage > img, then a figcaption. No
// IntersectionObserver or ResizeObserver, so the viewer starts at once and draws only when the test runs a frame.
function fakeFigure() {
  const frames = new Map();
  let next = 0;
  const win = {
    devicePixelRatio: 1,
    requestAnimationFrame(fn) { next += 1; frames.set(next, fn); return next; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  const doc = { defaultView: win };
  doc.createElement = (tag) => fakeElement(doc, tag);
  const figure = fakeElement(doc, 'figure');
  figure.dataset.model = '/projects/ascii-mirror/pi-assembly.glb';
  const stage = fakeElement(doc, 'div');
  stage.className = 'model__stage';
  stage.append(fakeElement(doc, 'img'));
  figure.append(stage, fakeElement(doc, 'figcaption'));
  const runFrame = () => {
    const due = [...frames.values()];
    frames.clear();
    for (const fn of due) fn(0);
  };
  return { figure, stage, frames, runFrame };
}

// A scene with one mesh per part, named the way GLTFLoader names the real model's nodes.
function fakeModel() {
  const scene = new THREE.Group();
  for (const part of PARTS) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial());
    mesh.name = meshName(part.node);
    scene.add(mesh);
  }
  return { scene };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const canvasIn = (stage) => stage.children.find((c) => c.tagName === 'CANVAS');
const list = (figure) => figure.children.find((c) => c.tagName === 'UL');

let warn;
beforeEach(() => {
  fake.renderers.length = 0;
  fake.loads.length = 0;
  THREE.ColorManagement.enabled = true;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  THREE.ColorManagement.enabled = true;
  warn.mockRestore();
});

it('turns ColorManagement off while it runs and puts it back on dispose', async () => {
  const { figure, stage, runFrame } = fakeFigure();
  const viewer = createModelViewer(figure);
  await vi.waitFor(() => expect(fake.loads).toHaveLength(1));
  expect(fake.loads[0].url).toBe('/projects/ascii-mirror/pi-assembly.glb');
  expect(THREE.ColorManagement.enabled, 'off from the moment the renderer is made').toBe(false);
  fake.loads[0].resolve(fakeModel());
  await vi.waitFor(() => expect(canvasIn(stage)).toBeDefined());
  runFrame();
  expect(figure.classList.contains('is-ready')).toBe(true);
  expect(fake.renderers[0].renders).toBe(1);
  expect(THREE.ColorManagement.enabled).toBe(false);

  viewer.dispose();
  expect(THREE.ColorManagement.enabled).toBe(true);
  expect(fake.renderers[0].disposed).toBe(true);
  expect(fake.renderers[0].contextLost, 'the context is let go').toBe(true);
  expect(canvasIn(stage)).toBeUndefined();
  expect(figure.classList.contains('is-ready')).toBe(false);
});

it('puts back a flag that was already off', async () => {
  THREE.ColorManagement.enabled = false;
  const { figure, stage } = fakeFigure();
  const viewer = createModelViewer(figure);
  await vi.waitFor(() => expect(fake.loads).toHaveLength(1));
  fake.loads[0].resolve(fakeModel());
  await vi.waitFor(() => expect(canvasIn(stage)).toBeDefined());
  viewer.dispose();
  expect(THREE.ColorManagement.enabled).toBe(false);
});

it('disposed while the model loads: the flag stays put back once the model arrives, and nothing is added', async () => {
  const { figure, stage, frames } = fakeFigure();
  const viewer = createModelViewer(figure);
  await vi.waitFor(() => expect(fake.loads).toHaveLength(1));
  expect(THREE.ColorManagement.enabled).toBe(false);
  viewer.dispose();
  expect(THREE.ColorManagement.enabled).toBe(true);
  expect(fake.renderers[0].contextLost, 'the context is let go at once').toBe(true);

  fake.loads[0].resolve(fakeModel());
  await settle();
  expect(THREE.ColorManagement.enabled).toBe(true);
  expect(canvasIn(stage)).toBeUndefined();
  expect(frames.size, 'no loop started').toBe(0);
  expect(fake.renderers[0].renders).toBe(0);
  expect(warn).not.toHaveBeenCalled();
});

it('disposed before three.js has loaded: no renderer is made and the flag is never touched', async () => {
  const { figure } = fakeFigure();
  const flags = [];
  const managed = Object.getOwnPropertyDescriptor(THREE.ColorManagement, 'enabled');
  Object.defineProperty(THREE.ColorManagement, 'enabled', {
    configurable: true,
    get: () => true,
    set: (v) => { flags.push(v); },
  });
  try {
    createModelViewer(figure).dispose();
    await settle();
    expect(fake.renderers).toHaveLength(0);
    expect(fake.loads).toHaveLength(0);
    expect(flags, 'writes to ColorManagement.enabled').toEqual([]);
  } finally {
    Object.defineProperty(THREE.ColorManagement, 'enabled', managed);
  }
});

it('a model that fails to load puts the flag back, lets the context go and keeps the poster', async () => {
  const { figure, stage } = fakeFigure();
  const viewer = createModelViewer(figure);
  await vi.waitFor(() => expect(fake.loads).toHaveLength(1));
  fake.loads[0].reject(new Error('404'));
  await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('the model failed to load'), expect.any(Error)));
  expect(THREE.ColorManagement.enabled).toBe(true);
  expect(fake.renderers[0].disposed).toBe(true);
  expect(fake.renderers[0].contextLost).toBe(true);
  expect(canvasIn(stage)).toBeUndefined();
  expect(list(figure).children).toHaveLength(7); // the list still works
  viewer.dispose();
  expect(THREE.ColorManagement.enabled).toBe(true);
});

it('lists the 7 parts after the stage, highlights the one pressed, and dispose takes the list out', async () => {
  const { figure, stage } = fakeFigure();
  const viewer = createModelViewer(figure, { webgl: false });
  const parts = list(figure);
  expect(figure.children.indexOf(parts)).toBe(figure.children.indexOf(stage) + 1);
  expect(parts.attributes['aria-label']).toBe('Parts of the build');
  const buttons = parts.children.map((item) => item.children[0]);
  expect(buttons.map((b) => b.textContent)).toEqual(PARTS.map((p) => p.label));
  buttons[5].dispatch('click');
  expect(figure.dataset.highlight).toBe('camera');
  expect(buttons[5].attributes['aria-pressed']).toBe('true');
  buttons[5].dispatch('pointerleave');
  expect(figure.dataset.highlight, 'pinned').toBe('camera');
  buttons[5].dispatch('click'); // unpinned, but the pointer is still on it
  expect(buttons[5].attributes['aria-pressed']).toBe('false');
  buttons[5].dispatch('pointerleave');
  expect(figure.dataset.highlight).toBeUndefined();

  viewer.highlight('mount');
  expect(figure.dataset.highlight).toBe('mount');
  viewer.dispose();
  expect(list(figure)).toBeUndefined();
  expect(figure.dataset.highlight).toBeUndefined();
});

it('without WebGL it keeps the list and never loads three.js or the model', async () => {
  const { figure } = fakeFigure();
  createModelViewer(figure, { webgl: false });
  await settle();
  expect(fake.renderers).toHaveLength(0);
  expect(fake.loads).toHaveLength(0);
  expect(list(figure).children).toHaveLength(7);
});

it('lets vertical swipes scroll and pinches zoom the page, and lets go of its listeners on dispose', async () => {
  const { figure, stage } = fakeFigure();
  const viewer = createModelViewer(figure);
  await vi.waitFor(() => expect(fake.loads).toHaveLength(1));
  fake.loads[0].resolve(fakeModel());
  await vi.waitFor(() => expect(canvasIn(stage)).toBeDefined());
  const canvas = canvasIn(stage);
  expect(canvas.style.touchAction).toBe('pan-y pinch-zoom'); // milestone 2 ruling R12
  expect(canvas.listening('webglcontextlost')).toBe(1);
  viewer.dispose();
  expect(canvas.listening('webglcontextlost'), 'a forced context loss on dispose warns of nothing').toBe(0);
  expect(warn).not.toHaveBeenCalled();
});
