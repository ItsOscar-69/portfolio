import { EFFECTS, POWER_UP } from '../lib/led/effects.js';
import { NUM_LEDS } from '../lib/led/maths.js';
import { sharedPlayer } from '../lib/led/player.js';
import { createHighlighter } from '../lib/led/highlight.js';
import { isFullyInView, IN_VIEW_THRESHOLDS } from '../lib/in-view.js';

const byName = Object.fromEntries([POWER_UP, ...EFFECTS].map((e) => [e.name, e]));
const channel = (v) => Math.max(0, Math.min(255, v));
const rgb = ([r, g, b]) => `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;

// The Pico page's light show controls (src/demos/LightShow.tsx):
// - in `root`, under the 3D strip: play/pause and one chip per effect;
// - at the top of the live code panel (`codePanel`, CodePanel's figure[data-live]): the effect that's playing and a
//   strip of 20 dots in the LEDs' colours (with no 3D world, for example without WebGL, this is where you watch the show);
// - in the code panel: the boot.py line the show is running, highlighted.
// The page's own loop drives the shared player while the controls or the code panel are on screen; the player ignores
// it whenever the 3D world is driving (see player.js). dispose() takes it all down again when the page goes.
export function createLightShow({ root, codePanel, reduced = false }) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const player = sharedPlayer();
  const cleanups = []; // listeners and observers, undone by dispose()
  const listen = (target, type, fn, options) => {
    target.addEventListener(type, fn, options);
    cleanups.push(() => target.removeEventListener(type, fn, options));
  };
  // The player is one page-wide object that the home page's strip plays too, so a light show that paused it plays it
  // again when it goes, and one that found it paused leaves it paused (ruling M3-R6).
  let pausedHere = false;
  const pause = () => {
    if (player.playing) pausedHere = true;
    player.pause();
  };
  if (reduced) pause(); // spec §8.2: demos only run when the visitor presses play

  const button = (className, text) => {
    const el = doc.createElement('button');
    el.type = 'button';
    el.className = className;
    el.textContent = text;
    return el;
  };
  const controls = doc.createElement('div');
  controls.className = 'lightshow';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Light show');
  const playButton = button('lightshow__play', 'Pause');
  playButton.addEventListener('click', () => (player.playing ? pause() : player.play()));
  const chips = EFFECTS.map((effect, index) => {
    const chip = button('chip', effect.label);
    chip.dataset.effect = effect.name;
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', () => { resumeFollowing(); player.select(index); }); // a chip click resumes the code box following the show
    return chip;
  });
  // A second dot strip at the start of the controls: shows the show wherever the 3D strip isn't (no WebGL, a failed
  // world, or one still loading). The stylesheet hides it once the 3D strip is ready.
  const dotStrip = (className) => {
    const strip = doc.createElement('span');
    strip.className = className;
    strip.setAttribute('aria-hidden', 'true');
    return [strip, Array.from({ length: NUM_LEDS }, () => strip.appendChild(doc.createElement('i')))];
  };
  const [introStrip, introDots] = dotStrip('lightshow__strip lightshow__strip--intro');
  controls.append(introStrip, playButton, ...chips);
  root.append(controls);

  const figure = codePanel;
  const pre = figure ? figure.querySelector('pre') : null;
  const lineEls = new Map(pre ? Array.from(pre.querySelectorAll('.code-line'), (el) => [Number(el.dataset.line), el]) : []);
  let dots = [];
  let nameEl = null;
  let now = null;
  if (figure) {
    now = doc.createElement('div');
    now.className = 'lightshow__now';
    const [strip, panelDots] = dotStrip('lightshow__strip');
    dots = panelDots;
    nameEl = doc.createElement('span');
    nameEl.className = 'lightshow__name mono';
    now.append(strip, nameEl);
    figure.prepend(now);
  }

  // Auto-follow is suspended while the visitor reads the box: pointer over it, focus inside it, or 4 s after they
  // scroll it (wheel, touch or keys; not the scroll event, which our own scrollTop writes fire too). A chip click
  // resumes following at once. The box also holds still while it slides into view: it follows the show only once it's
  // fully on screen (or fills 90% of a short screen), then glides to the running line.
  let hovering = false;
  let focused = false;
  let readingUntil = 0;
  const reading = () => hovering || focused || win.performance.now() < readingUntil;
  if (pre) {
    // Reading starts: cancel any glide in flight, so it can't pull the box away from where the visitor puts it.
    const stopGlide = () => pre.scrollTo({ top: pre.scrollTop, behavior: 'auto' });
    const touched = () => { stopGlide(); readingUntil = win.performance.now() + 4000; };
    listen(pre, 'pointerenter', () => { stopGlide(); hovering = true; });
    listen(pre, 'pointerleave', () => { hovering = false; });
    listen(pre, 'focusin', () => { stopGlide(); focused = true; });
    listen(pre, 'focusout', () => { focused = false; });
    ['wheel', 'touchmove', 'keydown'].forEach((type) => listen(pre, type, touched, { passive: true }));
  }
  let boxInView = false;
  const resumeFollowing = () => { hovering = false; focused = false; readingUntil = 0; };

  // Scrolls the code box itself, never the page.
  const reveal = (el, atTop) => {
    if (!pre || !el || !boxInView || reading()) return;
    const outside = el.offsetTop < pre.scrollTop || el.offsetTop + el.offsetHeight > pre.scrollTop + pre.clientHeight;
    if (atTop || outside) {
      pre.scrollTo({ top: Math.max(0, el.offsetTop - (atTop ? 8 : pre.clientHeight / 3)), behavior: reduced ? 'auto' : 'smooth' });
    }
  };

  if (pre && 'IntersectionObserver' in win) {
    const boxObserver = new win.IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      const was = boxInView;
      boxInView = isFullyInView(entry);
      if (boxInView && !was) reveal(lineEls.get(shownLine) || lineEls.get(byName[shownEffect].lines[0]), false);
    }, { threshold: IN_VIEW_THRESHOLDS });
    boxObserver.observe(pre);
    cleanups.push(() => boxObserver.disconnect());
  } else {
    boxInView = true;
  }

  const pick = createHighlighter();
  let shownPlaying = null;
  let shownEffect = null;
  let shownFrame = -1;
  let shownLine = null;
  function render(state) {
    if (player.playing) pausedHere = false; // played again since, by the Play button or a chip
    if (player.playing !== shownPlaying) {
      shownPlaying = player.playing;
      playButton.textContent = player.playing ? 'Pause' : 'Play';
    }
    if (state.effect !== shownEffect) {
      shownEffect = state.effect;
      chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.effect === state.effect)));
      if (nameEl) nameEl.textContent = state.effect;
      reveal(lineEls.get(byName[state.effect].lines[0]), true);
    }
    if (state.frame !== shownFrame) {
      shownFrame = state.frame;
      state.colours.forEach((c, i) => {
        const colour = rgb(c);
        if (dots[i]) dots[i].style.backgroundColor = colour;
        introDots[i].style.backgroundColor = colour;
      });
    }
    const line = pick(state.line, byName[state.effect].restLine, win.performance.now());
    if (line !== shownLine) {
      lineEls.get(shownLine)?.classList.remove('is-running');
      shownLine = line;
      const el = lineEls.get(line);
      if (el) {
        el.classList.add('is-running');
        reveal(el, false);
      }
    }
  }
  const unsubscribe = player.subscribe(render);
  render(player.state);

  // The page's loop: runs while the controls or the code panel are on screen (on a phone the panel can fill the
  // screen on its own) and the tab is visible.
  let raf = 0;
  let last = 0;
  let onScreen = false;
  let disposed = false;
  const loop = (time) => {
    raf = win.requestAnimationFrame(loop);
    const seconds = last ? Math.min(0.1, (time - last) / 1000) : 0;
    last = time;
    player.advance(seconds, 'page');
  };
  const run = () => {
    if (!disposed && onScreen && !doc.hidden && !raf) {
      last = 0;
      raf = win.requestAnimationFrame(loop);
    }
  };
  const stop = () => {
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
  };
  if ('IntersectionObserver' in win) {
    const showing = new Set();
    const screenObserver = new win.IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) showing.add(entry.target);
        else showing.delete(entry.target);
      }
      onScreen = showing.size > 0;
      if (onScreen) run();
      else stop();
    });
    [root, figure].forEach((el) => el && screenObserver.observe(el));
    cleanups.push(() => screenObserver.disconnect());
  } else {
    onScreen = true;
    run();
  }
  listen(doc, 'visibilitychange', () => (doc.hidden ? stop() : run()));

  // Leaving the page: the loop stops for good, nothing listens or writes any more, the controls and the panel's bar go,
  // and the player plays again if this light show paused it.
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    stop();
    onScreen = false;
    cleanups.splice(0).forEach((fn) => fn());
    unsubscribe();
    controls.remove();
    now?.remove();
    lineEls.get(shownLine)?.classList.remove('is-running');
    if (pausedHere && !player.playing) player.play();
  };
  return { player, controls, dispose };
}
