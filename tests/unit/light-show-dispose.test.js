import { it, expect, beforeEach } from 'vitest';
import { createLightShow } from '../../src/demos/light-show.js';
import { sharedPlayer } from '../../src/lib/led/player.js';

// Vitest runs in node with no DOM, so the light show gets a hand-built one: just what createLightShow touches with no
// code panel and no IntersectionObserver (then the page's loop runs as if on screen). The player is the real shared
// one, a page-wide object that outlives the light show (ruling M3-R6).

function fakeEvents() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn({ type });
    },
  };
}

function fakeElement(doc, tag) {
  const el = {
    ...fakeEvents(),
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
    setAttribute(name, value) { el.attributes[name] = String(value); },
    getAttribute(name) { return el.attributes[name] ?? null; },
    appendChild(child) {
      child.remove?.();
      child.parentNode = el;
      el.children.push(child);
      return child;
    },
    append(...nodes) { nodes.forEach((n) => el.appendChild(n)); },
    remove() {
      if (!el.parentNode) return;
      el.parentNode.children = el.parentNode.children.filter((c) => c !== el);
      el.parentNode = null;
    },
  };
  return el;
}

function fakePage() {
  const frames = { next: 0, live: new Set() };
  const win = {
    performance: { now: () => 0 },
    requestAnimationFrame() { frames.next += 1; frames.live.add(frames.next); return frames.next; },
    cancelAnimationFrame(id) { frames.live.delete(id); },
  };
  const doc = { ...fakeEvents(), hidden: false, defaultView: win };
  doc.createElement = (tag) => fakeElement(doc, tag);
  const root = fakeElement(doc, 'div');
  return { doc, root, frames };
}

const playButton = (controls) => controls.children.find((c) => c.className === 'lightshow__play');

let player;
beforeEach(() => {
  player = sharedPlayer();
  player.play();
});

it('a light show that paused the player with its Pause button resumes it on dispose', () => {
  const { root } = fakePage();
  const show = createLightShow({ root, codePanel: null });
  playButton(show.controls).dispatch('click');
  expect(player.playing).toBe(false);
  show.dispose();
  expect(player.playing).toBe(true);
});

it('a light show that paused the player for reduced motion resumes it on dispose', () => {
  const { root } = fakePage();
  const show = createLightShow({ root, codePanel: null, reduced: true });
  expect(player.playing).toBe(false);
  show.dispose();
  expect(player.playing).toBe(true);
});

it('a light show made while the player was already paused leaves it paused', () => {
  player.pause();
  for (const reduced of [false, true]) {
    const { root } = fakePage();
    const show = createLightShow({ root, codePanel: null, reduced });
    expect(player.playing).toBe(false);
    show.dispose();
    expect(player.playing, `reduced: ${reduced}`).toBe(false);
  }
});

it('a light show that paused the player but was played again leaves it playing', () => {
  const { root } = fakePage();
  const show = createLightShow({ root, codePanel: null });
  const button = playButton(show.controls);
  button.dispatch('click'); // pause
  button.dispatch('click'); // play
  expect(player.playing).toBe(true);
  show.dispose();
  expect(player.playing).toBe(true);
});

it('dispose stops the loop, lets go of the page and the player, and removes the controls', () => {
  const { doc, root, frames } = fakePage();
  const show = createLightShow({ root, codePanel: null });
  expect(root.children).toContain(show.controls);
  expect(frames.live.size).toBe(1); // the page's loop is waiting for its next frame
  expect(doc.listeners.get('visibilitychange')?.size).toBe(1);
  const button = playButton(show.controls);

  show.dispose();
  expect(frames.live.size).toBe(0);
  expect(doc.listeners.get('visibilitychange')?.size ?? 0).toBe(0);
  expect(root.children).not.toContain(show.controls);
  // Switching tabs away and back after leaving doesn't restart the loop.
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  doc.hidden = false;
  doc.dispatch('visibilitychange');
  expect(frames.live.size).toBe(0);
  // The player no longer writes into the controls it built.
  player.pause();
  expect(button.textContent).toBe('Pause');
  player.play();
});
