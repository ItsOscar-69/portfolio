import * as THREE from 'three';
import { mulberry32 } from '../../lib/rng.js';
import { particleCount } from '../../lib/tier.js';
import { parseLayerManifest } from '../../lib/layer-manifest.js';
import { damp } from '../../lib/motion.js';
import { samplePoints } from '../../lib/sample.js';

// An "exploded print": a design's layers float apart along Z and slide together into the finished piece.
// Its colours are the values that reach the screen, so draw it without colour conversion: into a render target that
// is copied straight to the screen (the home stage), or with outputColorSpace = LinearSRGBColorSpace.
const STACK_HEIGHT = 2.0; // world units for the full canvas height
const SPREAD = 0.24; // gap between neighbouring layers when fully exploded (larger pushes the front layers into the camera)
const WIDE_SCALE = 0.82; // wide screens: largest print scale (1 = fills 90% of the height)
const WIDE_SHIFT = 0.53; // wide screens: print centre, as a fraction of the half-width right of centre
const WIDE_LIFT = 0.08; // wide screens: raise the stack so the exploded bottom bar stays above the pill
const DEFAULT_DUST = ['#bca775', '#8c1f25'];
const HEX = /^#[0-9a-f]{6}$/i;
const FLAT = 0.7; // the progress from which the stack lies flat and face-on: the pose restShape describes (repeated in src/lib/layers-progress.ts and src/stage/rest-scenes.ts: keep them in step)
const COPY_MAX = 512; // restShape samples each image layer from a copy of its texture at most this many px across
const MIN_ALPHA = 128; // a pixel restShape can land on
// restShape weighs an image layer by its ink area (pixels at MIN_ALPHA or more) and a fill layer by its area times
// this. At 0.035 the shirt gets about 9% of the particles, the share it had at 0.15 against image layers' whole boxes.
const FILL_WEIGHT = 0.035;

// '#rrggbb' as the value that reaches the screen: three would otherwise convert it to linear.
const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

// Where resize puts the print for an aspect, as factors, because the print's size comes from the manifest: x, its centre
// as a fraction of the half-width right of centre; lift, how far it is raised, in world units; cap, its largest scale;
// fit, the share of the half-width it may fill. 'auto' (the default, and anything unknown) is the home page's: on wide
// screens (above aspect 1.2) a smaller print right of the chapter title, raised clear of the pill; on phones (below 0.8)
// raised clear of the title; in between, centred. 'centred' is a project page's demo box (rulings M3-R4, R9): the
// print's centre at the canvas centre at any aspect, uncapped, at 90% of the half-width.
export function layoutFor(aspect, layout = 'auto') {
  if (layout === 'centred') return { x: 0, lift: 0, cap: 1, fit: 0.9 };
  const wide = aspect > 1.2;
  return {
    x: wide ? WIDE_SHIFT : 0,
    lift: aspect < 0.8 ? 0.25 : wide ? WIDE_LIFT : 0, // phones: raise the print clear of the title; wide: clear of the pill
    cap: wide ? WIDE_SCALE : 1, // wide screens: a smaller print, so it sits right of the big chapter title
    fit: aspect < 0.8 ? 0.74 : 0.9,
  };
}

// How far together the layers are (e: 0 apart, 1 flat) and the stack's tilt and turn, for a progress and pointer.
function poseAt(progress, pointer) {
  const a = Math.min(1, progress / FLAT); // apart at 0, flat and face-on by FLAT
  const e = a * a * (3 - 2 * a);
  return { e, tilt: 0.18 * (1 - e) + pointer.y * 0.1, turn: -0.6 * (1 - e) + pointer.x * 0.2 };
}

// An image's pixels, from a copy at most `max` px across.
function copyPixels(image, max) {
  const w = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  const s = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * s));
  canvas.height = Math.max(1, Math.round(h * s));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

// Splits `count` across `weights` in proportion; floors, then gives the remainder to the largest.
function split(count, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) throw new Error('the layers have nothing to sample');
  const counts = weights.map((w) => Math.floor((count * w) / total));
  const largest = weights.indexOf(Math.max(...weights));
  counts[largest] += count - counts.reduce((a, b) => a + b, 0);
  return counts;
}

const dustVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aSeed;
uniform float uTime;
uniform float uScale;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec3 p = position;
  float t = uTime * 0.12 + aSeed * 6.2831;
  p.y = mod(p.y + uTime * (0.03 + aSeed * 0.05) + 1.6, 3.2) - 1.6; // slow upward drift, wrapping
  p.x += sin(t) * 0.08;
  p.z += cos(t * 0.8) * 0.06;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (1.5 + aSeed * 2.5) * uScale;
  vColor = aColor;
  vAlpha = 0.25 + aSeed * 0.5;
}`;

const dustFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d);
  if (r > 0.25) discard;
  gl_FragColor = vec4(vColor, vAlpha * (1.0 - smoothstep(0.0, 0.25, r)));
}`;

async function loadManifest(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`could not load ${url} (${response.status})`);
  return parseLayerManifest(await response.json());
}

async function loadTexture(url) {
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.anisotropy = 4;
  return texture;
}

export default {
  name: 'layers',
  // options.manifest: the layers.json URL. options.progress: the progress its rotation starts posed at (0 by default).
  // options.layout: 'auto' (the default, the home page's) or 'centred' (a project page's demo box); see layoutFor.
  async create(stage, options = {}) {
    if (!options.manifest) throw new Error('the layers world needs options.manifest');
    const manifest = await loadManifest(options.manifest);
    const folder = options.manifest.slice(0, options.manifest.lastIndexOf('/') + 1);
    // Every layer is part of the design: if one fails, the whole world fails and the poster shows the finished print.
    const textures = await Promise.all(manifest.layers.map((layer) => (layer.file ? loadTexture(folder + layer.file) : null)));

    const k = STACK_HEIGHT / manifest.height;
    const stack = new THREE.Group();
    const start = poseAt(options.progress ?? 0, { x: 0, y: 0 });
    stack.rotation.set(start.tilt, start.turn, 0); // posed for where it starts (apart by default), so the stack doesn't swing round as it appears
    const edgeMaterial = new THREE.LineBasicMaterial({ color: raw('#bca775'), transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    // Image layers draw strictly back to front (renderOrder, no depth test), so co-planar layers never z-fight when compressed.
    // Flat-colour layers (the shirt) are opaque and do write depth, so dust behind the shirt is hidden while dust in front shows.
    const parts = manifest.layers.map((layer, i) => {
      const geometry = new THREE.PlaneGeometry(layer.w * k, layer.h * k);
      const material = layer.file
        ? new THREE.MeshBasicMaterial({ map: textures[i], transparent: true, depthTest: false, depthWrite: false })
        : new THREE.MeshBasicMaterial({ color: raw(layer.fill) });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = i * 2;
      const edges = new THREE.EdgesGeometry(geometry);
      const outline = new THREE.LineSegments(edges, edgeMaterial);
      outline.renderOrder = i * 2 + 1;
      const layerGroup = new THREE.Group();
      layerGroup.position.set((layer.x + layer.w / 2 - manifest.width / 2) * k, -(layer.y + layer.h / 2 - manifest.height / 2) * k, 0);
      layerGroup.add(mesh, outline);
      stack.add(layerGroup);
      return { group: layerGroup, geometry, material, edges, texture: textures[i] };
    });
    const mid = (parts.length - 1) / 2;

    const palette = (Array.isArray(options.palette) ? options.palette.filter((c) => HEX.test(c)) : []).map(raw);
    const colors = palette.length ? palette : DEFAULT_DUST.map(raw);
    const rng = mulberry32(options.seed ?? 1543);
    const count = particleCount(5000, stage.tier);
    const positions = new Float32Array(count * 3);
    const dustColors = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() * 2 - 1) * 2.4;
      positions[i * 3 + 1] = (rng() * 2 - 1) * 1.6;
      positions[i * 3 + 2] = (rng() * 2 - 1) * 1.4;
      const c = colors[i % colors.length];
      dustColors.set([c.r, c.g, c.b], i * 3);
      seeds[i] = rng();
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    dustGeometry.setAttribute('aColor', new THREE.BufferAttribute(dustColors, 3));
    dustGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    const dustUniforms = { uTime: { value: 0 }, uScale: { value: 1 } };
    const dustMaterial = new THREE.ShaderMaterial({ vertexShader: dustVertex, fragmentShader: dustFragment, uniforms: dustUniforms, transparent: true, depthWrite: false });
    const dust = new THREE.Points(dustGeometry, dustMaterial);
    dust.frustumCulled = false;
    dust.renderOrder = parts.length * 2;

    const scene = new THREE.Scene();
    scene.background = raw(HEX.test(options.background || '') ? options.background : '#161616');
    scene.add(stack, dust);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    camera.position.set(0, 0, 3.6);
    const stackHalfWidth = (manifest.width / 2) * k;
    let inks = null; // per layer, for restShape: an image's pixels and the share of them it can land on; null for a fill

    return {
      scene,
      camera,
      update({ time, delta, progress, pointer }) {
        const pose = poseAt(progress, pointer);
        parts.forEach((part, i) => { part.group.position.z = (i - mid) * SPREAD * (1 - pose.e); });
        edgeMaterial.opacity = 0.35 * (1 - pose.e);
        stack.rotation.y += (pose.turn - stack.rotation.y) * damp(0.08, delta);
        stack.rotation.x += (pose.tilt - stack.rotation.x) * damp(0.08, delta);
        dustUniforms.uTime.value = time;
      },
      // The particles' version of the print, flat (progress FLAT, pointer at 0), in NDC. Image layers share the
      // particles by the area of ink they show, each sampled from its copy; fill layers are spread evenly, at
      // FILL_WEIGHT of that per unit area. z is 0: the stage lays the shape flat (rest-scenes.ts).
      restShape(count, rng) {
        inks ??= manifest.layers.map((layer, i) => {
          if (!layer.file) return null;
          const pixels = copyPixels(textures[i].image, COPY_MAX);
          let n = 0;
          for (let o = 3; o < pixels.data.length; o += 4) if (pixels.data[o] >= MIN_ALPHA) n += 1;
          return { pixels, ink: n / (pixels.width * pixels.height) };
        });
        const counts = split(count, manifest.layers.map((layer, i) => layer.w * layer.h * (inks[i] ? inks[i].ink : FILL_WEIGHT)));
        const flat = poseAt(FLAT, { x: 0, y: 0 });
        const saved = { x: stack.rotation.x, y: stack.rotation.y, z: parts.map((part) => part.group.position.z) };
        const viewProjection = new THREE.Matrix4();
        try {
          stack.rotation.set(flat.tilt, flat.turn, 0);
          parts.forEach((part, i) => { part.group.position.z = (i - mid) * SPREAD * (1 - flat.e); });
          stack.updateMatrixWorld(true);
          camera.updateMatrixWorld();
          viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
          const positions = new Float32Array(count * 3);
          const colors = new Float32Array(count * 3);
          const toNdc = new THREE.Matrix4();
          const p = new THREE.Vector3();
          let written = 0;
          const put = (x, y, rgb) => {
            p.set(x, y, 0).applyMatrix4(toNdc);
            positions[written * 3] = p.x;
            positions[written * 3 + 1] = p.y;
            colors.set(rgb, written * 3);
            written += 1;
          };
          manifest.layers.forEach((layer, i) => {
            const n = counts[i];
            if (!n) return;
            toNdc.multiplyMatrices(viewProjection, parts[i].group.matrixWorld);
            const halfW = (layer.w * k) / 2;
            const halfH = (layer.h * k) / 2;
            if (inks[i]) {
              const s = samplePoints(inks[i].pixels, n, rng, { minAlpha: MIN_ALPHA, minLuma: 0 });
              for (let j = 0; j < n; j++) put((s.positions[j * 3] / s.extent.x) * halfW, (s.positions[j * 3 + 1] / s.extent.y) * halfH, s.colors.subarray(j * 3, j * 3 + 3));
            } else {
              const { r, g, b } = raw(layer.fill);
              for (let j = 0; j < n; j++) put((rng() * 2 - 1) * halfW, (rng() * 2 - 1) * halfH, [r, g, b]);
            }
          });
          return { positions, colors };
        } finally {
          stack.rotation.set(saved.x, saved.y, 0);
          parts.forEach((part, i) => { part.group.position.z = saved.z[i]; });
        }
      },
      resize(width, height, dpr) {
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        dustUniforms.uScale.value = dpr * (height / 900);
        const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
        const halfW = halfH * camera.aspect;
        const { x, lift, cap, fit } = layoutFor(camera.aspect, options.layout);
        stack.scale.setScalar(Math.min(cap, (halfW * fit) / (stackHalfWidth + 0.05), (halfH * 0.9 - lift) / (STACK_HEIGHT / 2)));
        stack.position.y = lift;
        stack.position.x = halfW * x; // wide 'auto': pushed right, clear of the bottom-left title
      },
      dispose() {
        parts.forEach((part) => {
          part.geometry.dispose();
          part.material.dispose();
          part.edges.dispose();
          if (part.texture) part.texture.dispose();
        });
        edgeMaterial.dispose();
        dustGeometry.dispose();
        dustMaterial.dispose();
      },
    };
  },
};
