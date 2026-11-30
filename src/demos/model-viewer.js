import { PARTS, partFor } from '../lib/pi-parts.js';

// Tints for the normal-shaded view, near the real parts' colours so the list is easy to match up.
const TINTS = { case: '#d8d3ca', pi5: '#2f6a3c', 'hat-hardware': '#c8b16a', 'ai-hat': '#30343b', mount: '#8fd8b0', camera: '#3f6b4c', ribbon: '#d2b47c' };
const HIGHLIGHT = '#39ff88';

// The ASCII Mirror's 3D viewer (spec §3.3): the Pi build, normally shaded, that you turn by dragging, with a list of
// its 7 parts. Hovering or focusing a part highlights it; clicking or tapping pins it.
// - `figure` is what ModelViewer renders: figure[data-model] holding div.model__stage (the poster img) and a
//   figcaption. The viewer adds only its own nodes, the parts list after the stage and the canvas inside it, and
//   dispose() takes them out again.
// - Its renderer is made only when the figure first comes near the screen.
// - It never zooms on the wheel, and a vertical swipe scrolls the page and a pinch zooms it (touch-action, milestone 2
//   ruling R12), so it can't trap scrolling.
// - Without WebGL (`webgl: false`, from the page's WebGL2 check), or if the model fails to load, the poster and the
//   list stay. Without WebGL it never loads three.js or the model.
// - THREE.ColorManagement.enabled is page-wide. The viewer turns it off while it runs (colours pass through raw, as on
//   the stage), and dispose() puts back what it found, so the home page's Canvas UI objects get it back after a
//   client-side Back. The async mount checks `disposed` after each await, so it can't outlive dispose() and turn the
//   flag off again.
export function createModelViewer(figure, { reduced = false, webgl = true } = {}) {
  const doc = figure.ownerDocument;
  const win = doc.defaultView;
  const stage = figure.querySelector('.model__stage');
  let disposed = false;

  // What the mount has made, let go of in reverse: by dispose(), or by the mount itself when the model fails to load.
  const made = [];
  const letGo = () => {
    while (made.length) made.pop()();
  };

  const list = doc.createElement('ul');
  list.className = 'model__parts';
  list.setAttribute('aria-label', 'Parts of the build');
  const buttons = new Map();
  let apply = () => {};
  const highlight = (id) => {
    if (id) figure.dataset.highlight = id;
    else delete figure.dataset.highlight;
    buttons.forEach((b, key) => b.classList.toggle('is-hot', key === id));
    apply(id);
  };
  let pinned = null;
  for (const part of PARTS) {
    const item = doc.createElement('li');
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = part.label;
    b.dataset.part = part.id;
    b.setAttribute('aria-pressed', 'false');
    // Hovering or focusing shows a part for a moment. A click or tap pins it until it is pressed again, which is
    // how touch screens use the list: their pointerleave fires as soon as the finger lifts.
    b.addEventListener('pointerenter', () => highlight(part.id));
    b.addEventListener('pointerleave', () => highlight(pinned));
    b.addEventListener('focus', () => highlight(part.id));
    b.addEventListener('blur', () => highlight(pinned));
    b.addEventListener('click', () => {
      pinned = pinned === part.id ? null : part.id;
      buttons.forEach((btn, key) => btn.setAttribute('aria-pressed', String(key === pinned)));
      highlight(pinned || part.id);
    });
    item.append(b);
    list.append(item);
    buttons.set(part.id, b);
  }
  stage.after(list);

  // Loads three.js and the model, adds the canvas and sets `apply`, the function that shows a highlight (or null).
  async function mount() {
    let THREE;
    let GLTFLoader;
    let MeshoptDecoder;
    let OrbitControls;
    try {
      [THREE, { GLTFLoader }, { MeshoptDecoder }, { OrbitControls }] = await Promise.all([
        import('three'),
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js'),
        import('three/addons/controls/OrbitControls.js'),
      ]);
    } catch (err) {
      if (!disposed) console.warn('[model viewer] three.js failed to load; keeping the poster.', err);
      return;
    }
    if (disposed) return;
    const canvas = doc.createElement('canvas');
    canvas.className = 'model__canvas';
    canvas.setAttribute('aria-hidden', 'true'); // the poster's alt text describes the viewer
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (err) {
      console.warn('[model viewer] WebGL is unavailable; keeping the poster.', err);
      return;
    }
    // three.js never lets go of a context itself, and Chrome allows 16 (a visitor going home and back would use them up).
    made.push(() => {
      renderer.dispose();
      renderer.forceContextLoss();
    });
    const managed = THREE.ColorManagement.enabled;
    THREE.ColorManagement.enabled = false; // colours pass through raw, as on the stage
    made.push(() => { THREE.ColorManagement.enabled = managed; });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, 1.5));
    let gltf;
    try {
      gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(figure.dataset.model);
    } catch (err) {
      if (disposed) return; // dispose() has let go of everything already
      letGo();
      console.warn('[model viewer] the model failed to load; keeping the poster.', err);
      return;
    }
    if (disposed) return; // dispose() let go of the renderer and put the flag back while the model loaded

    const materials = new Map();
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const part = partFor(o.name);
      if (!part) return;
      const material = new THREE.MeshStandardMaterial({ color: TINTS[part.id], flatShading: true, roughness: 0.7, metalness: 0.05, transparent: true });
      o.material = material;
      materials.set(part.id, material);
    });
    made.push(() => {
      materials.forEach((m) => m.dispose());
      gltf.scene.traverse((o) => o.geometry?.dispose());
    });
    const box = new THREE.Box3().setFromObject(gltf.scene);
    gltf.scene.position.sub(box.getCenter(new THREE.Vector3()));
    const radius = box.getSize(new THREE.Vector3()).length() / 2;
    const model = new THREE.Group();
    model.rotation.x = -Math.PI / 2; // the CAD model is Z-up; three.js is Y-up
    model.add(gltf.scene);
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(radius * 2, radius * 3, radius * 2.5);
    const scene = new THREE.Scene();
    scene.add(model, new THREE.HemisphereLight(0xffffff, 0x303030, 1.3), sun);
    const camera = new THREE.PerspectiveCamera(35, 4 / 3, radius / 50, radius * 20);
    camera.position.set(radius * 1.5, radius * 1.0, radius * 2.1);
    const controls = new OrbitControls(camera, canvas);
    controls.enableZoom = false; // the wheel scrolls the page
    controls.enablePan = false;
    controls.enableDamping = !reduced;
    controls.dampingFactor = 0.08;
    controls.update();
    made.push(() => controls.dispose());
    // After OrbitControls, which sets 'none': vertical swipes scroll the page and pinches zoom it, sideways drags turn
    // the model (milestone 2 ruling R12).
    canvas.style.touchAction = 'pan-y pinch-zoom';
    stage.append(canvas);
    made.push(() => canvas.remove());

    let dirty = true;
    const resize = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      dirty = true;
    };
    if ('ResizeObserver' in win) {
      const sized = new win.ResizeObserver(resize);
      sized.observe(stage);
      made.push(() => sized.disconnect());
    }
    resize();
    controls.addEventListener('change', () => { dirty = true; });

    // Draws only when something changed, and only while the figure is on screen.
    let raf = 0;
    let lost = false;
    const loop = () => {
      if (lost) return;
      raf = win.requestAnimationFrame(loop);
      const moved = controls.update();
      if (!moved && !dirty) return;
      renderer.render(scene, camera);
      dirty = false;
      figure.classList.add('is-ready');
    };
    const run = () => { if (!raf && !lost) raf = win.requestAnimationFrame(loop); };
    const pause = () => {
      if (raf) win.cancelAnimationFrame(raf);
      raf = 0;
    };
    made.push(() => {
      lost = true;
      pause();
      figure.classList.remove('is-ready');
    });
    const onLost = () => {
      lost = true;
      pause();
      figure.classList.remove('is-ready');
      console.warn('[model viewer] WebGL context lost; showing the poster.');
    };
    canvas.addEventListener('webglcontextlost', onLost);
    // Taken off before the renderer is let go of, whose forced context loss is no news.
    made.push(() => canvas.removeEventListener('webglcontextlost', onLost));
    if ('IntersectionObserver' in win) {
      const seen = new win.IntersectionObserver(([entry]) => (entry.isIntersecting ? run() : pause()));
      seen.observe(figure);
      made.push(() => seen.disconnect());
    } else run();

    apply = (id) => {
      materials.forEach((material, key) => {
        const on = key === id;
        material.emissive.set(on ? HIGHLIGHT : '#000000');
        material.emissiveIntensity = on ? 0.5 : 0;
        material.opacity = id && !on ? 0.28 : 1;
        material.depthWrite = !id || on;
      });
      dirty = true;
    };
    made.push(() => { apply = () => {}; });
    apply(figure.dataset.highlight || null);
  }

  let near = null;
  if (webgl) {
    const begin = () => mount().catch((err) => {
      if (disposed) return;
      letGo();
      console.warn('[model viewer] the viewer failed to start; keeping the poster.', err);
    });
    if ('IntersectionObserver' in win) {
      near = new win.IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        near.disconnect();
        begin();
      }, { rootMargin: '300px 0px' });
      near.observe(figure);
    } else begin();
  }

  return {
    highlight,
    /** Stops the loop, disconnects the observers, disposes of the renderer, lets its context go, puts
     *  ColorManagement back and takes the canvas and the list out. Safe at any point of the mount, and more than once. */
    dispose() {
      if (disposed) return;
      disposed = true;
      near?.disconnect();
      letGo();
      list.remove();
      delete figure.dataset.highlight;
      figure.classList.remove('is-ready');
    },
  };
}
