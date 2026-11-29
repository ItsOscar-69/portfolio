# Rebuild milestone 2: the home page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the home page of the Next.js rebuild: the particle stage that carries you from chapter to chapter, all five rest effects, the chapter index and menu, the keyboard, a phone layout for every chapter, the HALCYON title decode, Pico's "Now playing", reduced motion, new posters, and a design pass at four sizes.

**Architecture:** The home page stays server-rendered HTML with posters, so text and pictures paint first. One client root, `HomeClient`, measures the sections and runs Lenis, the tint, the keyboard and a small external store. After first paint it loads the stage (three.js, one fixed canvas) and the Canvas UI rest effects through dynamic imports. All motion maths are pure functions in `src/lib/` with unit tests. The browser tests read the page's state from `data-*` attributes.

**Tech stack:** Next.js 16.4.6 (static export), React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.5, three 0.185.0, Lenis 1.3.11, Vitest 3.2.4, Playwright 1.61.1 (Edge with SwiftShader), axe-core 4.14.0, sharp.

**Spec:** `docs/superpowers/specs/2026-11-27-nextjs-rebuild-design.md`, mainly §3.1, §4, §6.1, §8 and §10.2. Read `docs/superpowers/plans/2026-11-28-rebuild-milestone-1-followups.md` too. Tasks 1, 2, 5, 7, 10, 11 and 13 pick up its milestone 2 items.

**Base:** branch `nextjs-rebuild`, at the commit that holds this plan and the milestone 1 sign-off edits.

## Changes since this plan was written (29 Nov 2026)

- **The project moved to a Raspberry Pi 5** (Linux, bash). Wherever this plan says PowerShell, use bash: `BASE_PATH=/portfolio npm run build`, and so on. Browser tests need `PW_CHANNEL=chromium`. The Git Bash note no longer applies.
- **Pushing:** implementers still never push. The controller pushes `nextjs-rebuild` at the end of the milestone, after `npm run check:history` passes (Oscar's standing go-ahead).
- **No sign-off pause:** Task 14 ends with a push and a note to Oscar that the home page is ready to look at, then milestone 3 starts (`2026-11-29-rebuild-milestone-3-project-pages.md`). See spec §10.

## Global Constraints

- **Privacy:** the first name "Oscar" only. No surname, school, state, assignment name or email address in any file or commit. Never open, print, copy or commit `privacy.local.json` or `sources.local.json`.
- **Commits:** use the existing git identity; never change git config. Every message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Implementers never push; the controller pushes at the end of the milestone.
- **Never commit:** `raw/`, `screens/`, `.superpowers/`, `components/canvasui/`, `public/draco/`, `out/`, `.next/`, `next-env.d.ts`, `AGENTS.md`, `.impeccable/`.
- **No third-party requests:** "The built site makes no requests to third parties: no Google Fonts, CDNs, analytics or trackers. This includes the Draco decoder." Every Canvas UI object effect and the stage's own Draco loader use `withBase('/draco/')`.
- **Canvas UI:** never commit its source and never edit it. Configure it through its props. If a patch looks unavoidable, stop and ask Oscar.
- **Next.js 16.4.6:** read the relevant guide in `node_modules/next/dist/docs/` before writing code. For dynamic imports that's `01-app/02-guides/lazy-loading.md`. `ssr: false` only works inside a Client Component.
- **Base path:** every URL Next.js doesn't prefix itself goes through `withBase(path)`. That covers images, posters, SVGs, GLBs, the Draco path, the layers manifest and every fetch of a file in `public/`.
- **Dependencies:** three and @types/three stay pinned at 0.185.0. Add no new npm packages.
- **`CLAUDE.md` is stale.** It describes the old Vite site. Where it disagrees with the spec, the spec wins. Don't edit it; that happens in milestone 4.
- **Impeccable hook:** Oscar installed the Impeccable plugin, and its hook may print design findings after an edit. The spec decides the design. Keep the chapter label above each title, the mono labels and the 01–04 index even when they're flagged. Note any finding you didn't act on in your report.
- **Machine:** a Raspberry Pi 5 (Linux, bash) since 29 Nov 2026. Set the base path inline: `BASE_PATH=/portfolio npm run build`. Every Playwright run needs `PW_CHANNEL=chromium`.
- **Values from the spec:**
  - particle count per tier is high 40k, mid 20k, low 8k, which is exactly `particleCount(40000, tier)`;
  - a chapter is at rest while its centre is within 15% of a screen height of the viewport centre;
  - rest fades take 300–500 ms (this plan uses 400 ms);
  - a Canvas UI effect is mounted only while its section's centre is within one screen height of the viewport centre, so there are at most three WebGL contexts (the stage plus two);
  - body particles are ice white `#e6f4f7`;
  - Pi particles are mirror green `#8dff9e` with the per-person colours mixed in;
  - Pico's labels come from `src/lib/led/effects.js`: Power up, Rainbow glitter, Twin comets, Fire, Starfield, Plasma and Heartbeat.
- **Reduced motion:** no stage and no effects. Each chapter shows its poster and the background tints still change. Smooth scrolling is off, and the HALCYON title appears without decoding.
- **Copy:** the only new visible strings are the ones this plan quotes. Keep them in Oscar's voice.
- **Testing:** each task runs `npm test`, `npx tsc --noEmit` and the Playwright specs it names (with `PW_CHANNEL=chromium`) before committing. Task 14 runs everything.

## Home page layers, bottom to top

1. The section's background: its tint, the fallback without JavaScript. Above it, the poster, wrapped in `[data-poster]` (z 0).
2. The stage canvas: fixed, `aria-hidden`, z 5.
3. The Canvas UI slot, `[data-effect-slot]`: absolute inside the section, `aria-hidden`, z 6.
4. The scrim gradient (z 7).
5. The section's text, `[data-ui]` (z 10).
6. The top bar and chapter index: fixed, z 20. The menu is a `<dialog>` in the top layer.

**Pointer events.** The effects sit under the text, so anything covering them must let the pointer through:
- the stage canvas, every `[data-scrim]` and every `[data-ui]` wrapper get `pointer-events: none`;
- the links, buttons, headings and paragraphs inside a `[data-ui]` get `pointer-events: auto`, so they can still be clicked and selected;
- About's content is positioned (`relative`, z 10), so the fixed stage never covers its links.

## State the browser tests read

- **On `<html>`:**
  - `data-stage` = `off`, `loading`, `live` or `failed`;
  - `data-stage-tier`;
  - `data-stage-shapes`, such as `words:8000,body:8000`;
  - `data-stage-alpha` = the particles' alpha to 2 dp, such as `1`, `0.35` or `0`, written when it changes (ruling R15);
  - `data-rest` = the id of the section at rest, or empty;
  - `data-words-font`;
  - `data-still` and `data-still-ready`.
- **On every home section:**
  - `data-section` = `opening`, a project id, or `about`;
  - `data-effect` = `off`, `idle`, `loading`, `ready` or `failed`;
  - `data-shape-box` = `left,top,right,bottom` in CSS px: the section's particle shape, projected at rest. It's written once the shape exists.
- **On the Pico chapter:** `data-pico` = `running` or `stopped`.

## Review Focus

1. **A phone swipe over a rest effect must scroll the page, while a sideways drag still plays with the effect** (spec §4.3). Canvas UI's canvases set `touch-action: none` inline, so a full-screen canvas would trap the visitor. Pinned in Task 11.
2. **Scrolling the whole page down and back up ten times must not use up WebGL contexts and kill the stage.** Canvas UI never calls `forceContextLoss`, so each remount creates a new context. Chrome drops the oldest context once 16 are open. Pinned in Task 11.
3. **Arriving far away must land in the right place.** A `#dead-tired` link, a reload halfway down the page, or the index jumping from 01 to 04 must land on that chapter's shape and rest effect, with no throw or frozen stage. Pinned in Task 9.
4. **Rotating a phone while the stage runs must keep everything fitted.** Going from 375×812 to 812×375 must resize the canvas, recompute the shapes, and keep every object on screen. Pinned in Tasks 8 and 9.
5. **The words must be sampled after Hanken Grotesk has loaded.** Otherwise the particles spell BUILT WITH CLAUDE CODE in a fallback font, and Particle Object gets the same wrong image. Pinned in Task 9.

---

### Task 1: Milestone 1 follow-ups: content checks and the Canvas UI lock

**Files:**
- Modify: `src/content/validate.ts`, `tools/check-content.mts`, `tools/lib/canvasui.mjs`, `tools/canvasui.mjs`, `package.json`, `.gitignore`
- Create: `tools/lib/exists-exactly.mjs`
- Test: `tests/unit/validate-projects.test.ts`, `tests/unit/canvasui.test.js`, `tests/unit/exists-exactly.test.js`

**Interfaces:**
- Produces:
  - `existsExactly(root: string, rel: string): boolean`;
  - `upToDate(root, lock, items = ITEMS): boolean`;
  - `checkLock(items, lock): string[]`, which now also flags extra lock entries;
  - `verify(root, lock, items = ITEMS): string[]`;
  - the `--verify` CLI flag.

- [ ] **Step 1: Write the failing tests**
  - `validate-projects.test.ts`:
    - `rejects a code excerpt name that isn't a plain file name`: `'boot.py'` passes. Each of `'../boot.py'`, `'sub/boot.py'`, `'a\\b.py'` and `'..'` gives an error containing `"pictures.inside.code" must be a plain file name`. The allowed pattern is `/^[A-Za-z0-9_.-]+$/`, and `..` anywhere in the name is rejected.
    - `reads each code file's line count once`: an `io.lineCount` spy is called once per excerpt.
    - `reports malformed lists without throwing`:
      - `[null]` gives `['project 1: must be an object']`;
      - `[{}]` includes `project 1: "id" is required and must be text`;
      - `pictures: 'x'` includes `"pictures" must be an object`.
  - `exists-exactly.test.js`, in a temp dir holding `a/B.txt`:
    - `existsExactly(dir, 'a/B.txt')` is true;
    - `existsExactly(dir, 'a/b.txt')` and `existsExactly(dir, 'A/B.txt')` are false, on Windows too;
    - a missing file is false.
  - `canvasui.test.js`:
    - `upToDate is false when an item is missing from the lock`;
    - `checkLock flags a lock entry that isn't in ITEMS`, with an error `<name>: locked but not in ITEMS`;
    - `verify reports a missing file, a changed file and a missing lock entry without fetching`: a `fetch` spy is never called;
    - `main without --update exits 1 on a mismatch and writes nothing`;
    - `main --update writes the lock and the files`;
    - `main exits 1 and writes nothing when fetch throws`;
    - `main exits 1 on malformed JSON`;
    - `fetchItem rejects backslash and absolute paths`: `components\\canvasui\\X.tsx` and `/etc/x.tsx`.
- [ ] **Step 2: Run them and see them fail:** `npx vitest run tests/unit/validate-projects.test.ts tests/unit/canvasui.test.js tests/unit/exists-exactly.test.js`.
- [ ] **Step 3: Implement.**
  - **`validate.ts`:** apply the code-name rule, and call `io.lineCount(file)` once into a const.
  - **`existsExactly`:** walk the path segment by segment, comparing each name to `readdirSync` entries exactly. `check-content.mts` uses it as `fileExists`.
  - **`upToDate`:** return false when any `items` name has no `lock.items` entry.
  - **`checkLock`:** also report lock names missing from the fetched items' names.
  - **`verify`:** hash the local files only.
  - **`tools/canvasui.mjs --verify`:** print each problem, exit 1 when there are any, and never fetch.
- [ ] **Step 4: Wire the checks into the scripts.**
  - In `package.json`, set both `predev` and `prebuild` to `npm run check && node tools/canvasui.mjs --verify && npm run draco`.
  - Add `/AGENTS.md` and `.impeccable/` to `.gitignore`.
- [ ] **Step 5: Run the tests again** (all pass), then `npm run check` (prints `Content OK: 4 projects.`) and `npm run build` (succeeds).
- [ ] **Step 6: Commit.**
  ```bash
  git add src/content/validate.ts tools package.json .gitignore tests/unit
  git commit -m "fix: confine code excerpts, check file names exactly, verify the Canvas UI lock offline" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  ```

### Task 2: Build-output checks: base path and source maps

**Files:**
- Modify: `tools/lib/find-unprefixed.mjs`, `tools/check-base.mjs`
- Create: `tools/lib/find-source-maps.mjs`
- Test: `tests/unit/find-unprefixed.test.js`, `tests/unit/find-source-maps.test.js`, `tests/unit/base.test.ts`

**Interfaces:** Produces `findSourceMaps(dir: string): string[]`.

- [ ] **Step 1: Write the failing tests.** All use base `/portfolio`.
  - `findUnprefixed`:
    - single-quoted `src='/a.webp'` is flagged;
    - uppercase `<IMG SRC="/a.webp">` is flagged;
    - `<a href="/">` is flagged;
    - `style="background:url(/x.webp)"` and `style="background:url('/x.webp')"` are flagged;
    - `style="background:url('/portfolio/x.webp')"` passes;
    - `imagesrcset="/a.webp 1x, /portfolio/b.webp 2x"` gives `['/a.webp']`.
  - `findSourceMaps`, on a temp dir: lists `x.js.map`, a `.js` file containing `//# sourceMappingURL=`, and a `.css` file containing `/*# sourceMappingURL=`. Clean files aren't listed.
  - `base.test.ts`: with `NEXT_PUBLIC_BASE_PATH` deleted and the module re-imported (`vi.resetModules()`), `withBase('/x')` returns `'/x'`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
  - `findUnprefixed` also scans `url(...)` inside `style` attributes, and the `imagesrcset` attribute.
  - `check-base.mjs` fails when it finds 0 html files. It also runs `findSourceMaps('out')` and fails on any hit, with the message `source maps would publish Canvas UI's source: <files>`.
- [ ] **Step 4: Verify.** In PowerShell, run `$env:BASE_PATH='/portfolio'; npm run build; npm run check:base; Remove-Item Env:BASE_PATH`. Expect `check:base ok`.
- [ ] **Step 5: Commit:** `fix: base-path check covers style urls and imagesrcset, refuses source maps`.

### Task 3: The filled body silhouette and `homeSrc`

Oscar chose a filled chrome body for the HALCYON chapter (spec §6.1). Chrome Object only extrudes filled shapes.

**Files:**
- Create: `public/projects/halcyon-somatics/body-silhouette.svg`, `tests/e2e/silhouette.spec.ts`
- Modify: `src/content/types.ts`, `src/content/validate.ts`, `src/content/projects.ts`
- Test: `tests/unit/validate-projects.test.ts`

**Interfaces:** Produces `Project.homeSrc?: string`, a path relative to `public/` with no leading slash. It's required when `homeEffect` is `chrome-object` or `ascii-object`.
- HALCYON's is `'projects/halcyon-somatics/body-silhouette.svg'`.
- ASCII Mirror's is `'projects/ascii-mirror/pi-assembly-draco.glb'`.

- [ ] **Step 1: Write the failing tests.**
  - Validation:
    - `homeSrc is required for chrome-object and ascii-object`;
    - `homeSrc must exist and must not start with a slash`.
  - `silhouette.spec.ts` uses `page.setContent`, with both SVGs read from disk and inlined:
    - `the silhouette covers the wireframe body`: sample 400 points along every shape in the wireframe group with `stroke="#4d7480"`, using `getPointAtLength`, or `getTotalLength` on ellipses. At least 97% must be inside the silhouette (`isPointInFill`), or within 2 units of its edge (`isPointInStroke`, with a temporary `stroke-width="4"`).
    - `the silhouette sits inside the wireframe's body box`: `getBBox()` is within x 44–256 and y 22–586.
    - `the silhouette has no strokes, text or frame`: no `stroke` attribute and no `<text>`. Every filled element is inside one `<g fill="#e6f4f7">`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Draw `body-silhouette.svg`.**
  - Use `viewBox="0 0 300 600" width="300" height="600"` and filled closed paths only, traced from the wireframe's own coordinates:
    - the head: the ellipse `cx 150, cy 62, rx 30, ry 38`;
    - the neck: x 138–162, y 98–124;
    - the torso: the chassis torso path, closed across the shoulders;
    - each arm from shoulder to hand, closing its outer edge to its inner edge through the hand loop;
    - the legs: the legs path, closed.
  - **Left arm:** outer `90 146 → 68 186 → 60 262 → 52 330`, inner `94 210 → 86 266 → 76 332`, hand `52 330 … 76 332`.
  - **Right arm:** outer `210 146 → 232 186 → 240 262 → 248 330`, inner `206 210 → 214 266 → 224 332`, hand `248 330 … 224 332`.
  - The gap between each inner arm edge and the torso stays open, as in the wireframe. Overlaps are fine, since non-zero fill handles them.
- [ ] **Step 4: Add `homeSrc`** to the type, the validation and both projects, then run the tests (they pass) and `npm run check`.
- [ ] **Step 5: Commit:** `feat: a filled body silhouette for the HALCYON chrome effect`.

### Task 4: Home scroll model, colour and decode maths

**Files:**
- Create: `src/lib/home-scroll.ts`, `src/lib/colour.ts`, `src/lib/decode.ts`
- Test: `tests/unit/home-scroll.test.ts`, `tests/unit/colour.test.ts`, `tests/unit/decode.test.ts`

**Interfaces (produces):**
```ts
// home-scroll.ts. Sections are in document px, in page order: opening, the four chapters, about.
export interface SectionBox { id: string; top: number; height: number }
export const REST_WINDOW = 0.15;
export function sectionCentres(sections: SectionBox[]): number[];
export function currentIndex(scrollY: number, vh: number, sections: SectionBox[]): number; // last section whose top <= scrollY + vh/2; 0 if none
export function restIndex(scrollY: number, vh: number, sections: SectionBox[], window?: number): number; // -1 when none is at rest
export function segmentAt(scrollY: number, vh: number, sections: SectionBox[], window?: number): { from: number; to: number; t: number };
export function stopTarget(scrollY: number, vh: number, sections: SectionBox[], dir: 1 | -1): number | null; // scrollY of the next/previous section top, null at the ends
export function mountedSections(scrollY: number, vh: number, sections: SectionBox[]): number[]; // centre strictly within one vh of the view centre, nearest two at most
// colour.ts
export function blendHex(a: string, b: string, t: number): string; // '#rrggbb'
export function tintAt(scrollY: number, vh: number, sections: SectionBox[], tints: string[]): string;
export function stripColour(colours: number[][]): string | null; // mean of the LEDs whose brightest channel is > 24, scaled so its brightest channel is 255; null when none is lit
// decode.ts. Ported from public/halcyon/main.js scrambleFrame.
export const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@*+=<>/';
export const DECODE_MS = 900;
export function scrambleFrame(target: string, progress: number, rng: () => number): string;
```
- `segmentAt`'s `t` runs from 0 at the edge of section `from`'s rest window to 1 at the edge of section `to`'s. So the shape is exactly the rest shape while you're at rest.
- `tintAt` blends between section centres.

- [ ] **Step 1: Write the failing tests.** Use three sections of 900 px (`top` 0, 900 and 1800) with `vh` 900.
  - `scrollY 0` gives `currentIndex` 0, `restIndex` 0 and `segmentAt` `{ from: 0, to: 1, t: 0 }`.
  - `scrollY 450`: the view centre is 900 and the windows are ±135, so `t` is `(900 − 585) / (1215 − 585)` = 0.5.
  - `scrollY 900` gives `restIndex` 1.
  - `scrollY 1000` gives `restIndex` 1, since 100 px is inside 135.
  - `scrollY 1100` gives −1.
  - `the hand-off reverses`: `segmentAt` depends only on `scrollY`, so going down and then up through the same `scrollY` gives the same result.
  - `stopTarget(0, …, 1)` is 900, `stopTarget(900, …, −1)` is 0, and `stopTarget(1800, …, 1)` is null.
  - `mountedSections`:
    - at 450 it's `[0, 1]`;
    - at 900 it's `[1]`, because a distance of 900 isn't within one vh;
    - with sections 0.9 vh tall, it's never longer than 2 at any `scrollY` from 0 to the end, in 10 px steps.
  - `blendHex('#000000', '#ffffff', 0.5)` is `'#808080'`. `tintAt` at a section's centre gives that section's tint.
  - `stripColour([[0,0,0],[200,0,0],[0,0,100]])` is `'#ff0080'`. All dark gives null.
  - `scrambleFrame`:
    - progress 1 returns the target;
    - progress 0.5 keeps the first `floor(0.5 * length)` characters;
    - the length never changes;
    - spaces, `.` and `,` are kept;
    - every unsettled character is one of `GLYPHS`;
    - the same rng seed gives the same frame.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement the three modules.**
- [ ] **Step 4: Run them and see them pass.**
- [ ] **Step 5: Commit:** `feat: scroll model, tint and decode maths for the home page`.

### Task 5: Home client shell: store, top bar, menu, Lenis, tint and keyboard

**Files:**
- Create: `src/chapters/home-store.ts`, `src/chapters/scroll-to.ts`, `src/chapters/HomeClient.tsx`, `src/chapters/ChapterMenu.tsx`
- Modify: `app/page.tsx`, `src/site/TopBar.tsx`, `src/chapters/Opening.tsx`, `src/chapters/Chapter.tsx`, `src/chapters/About.tsx`, `app/globals.css`
- Test: `tests/unit/home-store.test.ts`, `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes everything from Task 4.
- Produces:
```ts
// home-store.ts (client)
export type StageStatus = 'off' | 'loading' | 'live' | 'failed';
export type EffectStatus = 'off' | 'idle' | 'loading' | 'ready' | 'failed';
export interface HomeState {
  sections: SectionBox[]; scrollY: number; vh: number; current: number; rest: number;
  stage: StageStatus; effects: Record<string, EffectStatus>;
  strip: { colour: string | null; effect: string | null };
  wordsUrl: string | null; still: string | null; menuOpen: boolean;
}
export interface HomeStore { get(): HomeState; set(patch: Partial<HomeState>): void; subscribe(fn: () => void): () => void }
export function createHomeStore(initial?: Partial<HomeState>): HomeStore;
export const homeStore: HomeStore;                     // the page's one store
export function useHome<T>(select: (s: HomeState) => T): T; // useSyncExternalStore; re-renders only when the selected value changes (Object.is)
export function setEffect(id: string, status: EffectStatus): void;
// scroll-to.ts
export function setLenis(lenis: Lenis | null): void;
export function scrollToSection(index: number): void; // Lenis when running, else window.scrollTo (behavior 'auto' under reduced motion)
// ChapterMenu.tsx
export function openMenu(opener: HTMLElement): void;  // used by the top bar and the index pill
```

- [ ] **Step 1: Write the failing tests.**
  - `home-store.test.ts`: `set` merges, subscribers are told, and unsubscribing stops them.
  - `home.spec.ts`. Keep the existing tests, but the top bar's "Projects" is now a button.
    - `the arrow keys and Page keys move one section at a time`:
      - from the top, ArrowDown puts `#halcyon-somatics`'s top within 2 px of `scrollY` once scrolling settles;
      - then PageDown reaches `#ascii-mirror`;
      - ArrowUp goes back to `#halcyon-somatics`;
      - at About, ArrowDown leaves `scrollY` unchanged.
    - `the keys are ignored while the menu is open`.
    - `the Projects button opens the chapter menu`:
      - a `dialog` opens with links to the four titles and "About this site", in that order;
      - six Tabs keep focus inside the dialog;
      - Escape closes it and focus is back on the Projects button;
      - picking "DEAD TIRED" closes it and puts `#dead-tired` at the top.
    - `the background follows the scroll`: at HALCYON's centre, the body's background is `rgb(6, 16, 18)`. Halfway between HALCYON and ASCII it's neither tint.
    - `the top bar stays on screen`: at the bottom of the page, the "Oscar" link is in the viewport.
    - `reduced motion turns smooth scrolling off`: `<html>` has no `lenis` class, and ArrowDown jumps without animating.
- [ ] **Step 2: Run them and see them fail:** `npx vitest run tests/unit/home-store.test.ts; npx playwright test tests/e2e/home.spec.ts --project=default`.
- [ ] **Step 3: Implement.**
  - **Sections:** every home section gets `data-section` (`opening`, the project id, `about`) and `data-effect="off"`. Each chapter and the opening also get:
    - `[data-poster]` around the poster;
    - an empty `<div data-effect-slot aria-hidden="true">` (z 6);
    - `[data-scrim]` on the gradient;
    - `[data-ui]` on the text block.

    Apply the pointer-event rules from "Home page layers" above, and make About's content `relative z-10`.
  - **Top bar:** it moves out of `Opening` to sit before `<main>` in `app/page.tsx`: fixed, z 20. On home, "Projects" is a `<button aria-haspopup="dialog">` that calls `openMenu`. The project pages keep their "All projects" link.
  - **`ChapterMenu`:** a native `<dialog>` opened with `showModal()`, with links to the four chapters and "About this site". Each chapter's number is shown in its accent (spec §4.4). Picking one closes the dialog and calls `scrollToSection`, and focus returns to the opener.
  - **`HomeClient`** (`'use client'`):
    - measures `[data-section]` on load, on resize, and through a `ResizeObserver` on `document.body`;
    - updates `scrollY`, `vh`, `current` and `rest` on scroll, once per animation frame;
    - sets `--tint` on `<html>` from `tintAt`, using `--bg` for the opening and About and each chapter's `colour.tint`;
    - sets `data-tint="live"`, which makes the section backgrounds transparent so `body { background: var(--tint) }` shows;
    - starts Lenis unless reduced motion is on: `new Lenis({ autoRaf: true })`, importing `lenis/dist/lenis.css`;
    - handles the keyboard: ArrowDown and PageDown call `stopTarget(+1)`, ArrowUp and PageUp call `stopTarget(−1)`. It ignores events from `input`, `textarea`, `select` and `[contenteditable]`, and while the menu is open. It calls `preventDefault` only when it acts.
    - writes `data-stage` and `data-rest` on `<html>`, and each section's `data-effect` from `effects`, mirroring the store.
- [ ] **Step 4: Run the tests and see them pass.** Also run `tests/e2e/site.spec.ts` (no console errors) and `npx tsc --noEmit`.
- [ ] **Step 5: Commit:** `feat: home shell with a fixed top bar, chapter menu, smooth scroll, tints and keyboard`.

### Task 6: The chapter index

**Files:**
- Create: `src/chapters/ChapterIndex.tsx`
- Modify: `src/chapters/HomeClient.tsx`
- Test: `tests/e2e/index.spec.ts`

**Interfaces:**
- Consumes `useHome`, `scrollToSection` and `openMenu`.
- Produces `<ChapterIndex />`: the signature from spec §3.1.

- [ ] **Step 1: Write the failing tests.**
  - `clicking an index line jumps to its chapter`: line 03 puts `#pico-light-show` at the top.
  - `the current line follows the scroll`:
    - at ASCII Mirror, only line 02 has `aria-current="true"`;
    - on the opening and About, no line does;
    - the current line's colour is that project's accent: `rgb(141, 255, 158)` for ASCII Mirror.
  - `on a phone the index is a pill that opens the menu`, at 375×812:
    - the desktop lines aren't visible;
    - at ASCII Mirror, `[data-testid="index-pill"]` reads `02 · ASCII Mirror`;
    - on the opening it reads `Projects`, and on About `About this site`;
    - tapping it opens the dialog.
  - `Tab reaches every link and button in reading order`: from the top, Tab visits "Oscar", "Projects", the four "Open project" links in chapter order, About's links, "Code on GitHub", then the four index lines.
  - `axe finds no violations with the index`, at 1440×900 and 375×812.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
  - **Desktop:** `<nav aria-label="Chapters" data-testid="chapter-index">`, fixed at the bottom right, z 20. It holds four `<button data-testid="index-line">`s, each with a short line and its number in mono. Their accessible names are `01 HALCYON SOMATICS` and so on. The current line gets the project's accent and `aria-current="true"`.
  - **Phone (under 768 px):** the nav is hidden (`display: none`). A pill button shows `NN · {shortTitle ?? title}` beside four small decorative lines (`aria-hidden`), and it opens the menu.
  - **Pico:** the colour is `strip.colour ?? accent`. Task 10 fills `strip`.
- [ ] **Step 4: Run the tests and see them pass.**
- [ ] **Step 5: Commit:** `feat: the chapter index, with a phone pill that opens the menu`.

### Task 7: Chapter and opening layouts, and the HALCYON title decode

**Files:**
- Create: `src/chapters/DecodeTitle.tsx`
- Modify: `src/chapters/Chapter.tsx`, `src/chapters/Opening.tsx`, `app/globals.css`
- Test: `tests/e2e/layout.spec.ts`, `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes `scrambleFrame`, `GLYPHS` and `DECODE_MS`.
- Produces `<DecodeTitle text className style />`.

- [ ] **Step 1: Write the failing tests.**
  - `each chapter fits a phone`, at 375×812 and at 812×375. For every chapter:
    - the `[data-ui]` box is inside its section;
    - it's below the top bar's bottom edge;
    - it doesn't intersect the index pill or the index nav;
    - `scrollWidth` is at most the viewport width.
  - `the desktop layout leaves room for the object`: at 1440×900, each chapter's `[data-ui]` box ends left of 55% of the viewport width.
  - `the HALCYON title decodes, then reads HALCYON SOMATICS`:
    - scroll to it;
    - within 300 ms, the visible overlay text differs from `HALCYON SOMATICS`;
    - after 1200 ms it equals it;
    - `getByRole('heading', { name: 'HALCYON SOMATICS' })` holds throughout.
  - `under reduced motion the title never scrambles`.
  - `the opening's h1 is visually hidden`: its box is 1×1 px.
  - `"Open project" is named exactly that`: the `→` is `aria-hidden`.
  - `the badge sits beside the label, not inside it`.
  - `Open project and Next project lead to the right pages`. These are click-through tests, which milestone 1 had none of:
    - clicking HALCYON's "Open project" lands on `/projects/halcyon-somatics/` with its h1;
    - clicking "Next project" there lands on `/projects/ascii-mirror/`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
  - **Desktop (≥ 1024 px):** the text block sits bottom left, at most about 45% wide, so the right side stays open for the object.
  - **Phone:** the text block sits at the bottom, with the upper part of the screen open.
  - **Titles:** sized with `clamp()` and `svh` so 812×375 fits.
  - **Labels:** the label `<p data-testid="chapter-label">` and the badge `<span data-testid="badge">` become siblings in one flex row.
  - **`DecodeTitle`** renders `<span class="sr-only">{text}</span>` and an `aria-hidden` wrapper. Inside the wrapper, an invisible copy of the text holds the layout, and the scrambled frame sits on top of it (absolute, inset 0), so line breaks never move.
    - It decodes over `DECODE_MS` each time the title scrolls into view (IntersectionObserver, threshold 0.6).
    - It never runs under reduced motion. The server-rendered text is final.
  - **Opening:**
    - bottom row: "4 projects" on the left and "Scroll" centred, in a 3-column grid with an explicit empty third cell;
    - the "Four things…" line stays gone.
  - **Tailwind:** scope its source scan with `@import "tailwindcss" source(none);`, `@source "../app";` and `@source "../src";`.
- [ ] **Step 4: Run the tests and see them pass.** Also run axe on the home page at 1440×900, 375×812 and reduced motion.
- [ ] **Step 5: Commit:** `feat: chapter and opening layouts for desktop and phones, and the HALCYON title decode`.

### Task 8: Hand-off maths, shape tools and the Pi sampler

**Files:**
- Create: `src/lib/handoff.ts`, `src/lib/shapes.ts`, `src/stage/shapes/pi.ts`
- Test: `tests/unit/handoff.test.ts`, `tests/unit/shapes.test.ts`, `tests/unit/pi-shape.test.ts`

**Interfaces (produces):**
```ts
// handoff.ts. The particle shader mirrors these exactly.
export const FADE_MS = 400;
export const SPREAD = 0.5;
export const DRIFT = { curl: 0.35, fall: 0.6, frequency: 1.4, speed: 0.25 };
export function waveDelay(yNorm: number, r: number): number;            // 0.6 * (1 - yNorm) + 0.4 * r: the top of a shape leaves first
export function particleProgress(t: number, delay: number, spread?: number): number; // smoothstep(0, 1, clamp((t - delay * spread) / (1 - spread)))
export function driftAmount(p: number): number;                          // sin(PI * p)
export function curlDrift(x: number, y: number, z: number, time: number): [number, number, number]; // divergence-free, |v| <= 1
export function particleOffset(p: number, x: number, y: number, z: number, time: number): [number, number, number]; // driftAmount(p) * (curlDrift * DRIFT.curl + [0, -DRIFT.fall, 0])
export function approach(current: number, target: number, deltaSeconds: number, ms?: number): number; // linear, frame-rate independent
// shapes.ts
export interface PointSet { positions: Float32Array; colors: Float32Array; count: number; alpha: number }
export interface Layout { scale: number; xOffset: number; yOffset: number }
export const STAGE_CAMERA = { fov: 55, distance: 4 };   // also passed to every Canvas UI object effect
export const PARTICLE_SIZE = 2.2;                       // CSS px; also Particle Object's `size`
export const SHAPE_BASE = 40000;                        // particleCount(SHAPE_BASE, tier) = 40k / 20k / 8k
export function viewHalfSize(aspect: number): { halfW: number; halfH: number };
export function resample(src: { positions: Float32Array; colors: Float32Array }, count: number, rng: () => number): PointSet; // exactly `count`; throws on an empty source
export function normalizePoints(set: PointSet, layout: Layout): PointSet; // centres the 3D box; the largest of its x, y and z sizes becomes `scale`; then offsets
export function stageLayout(kind: 'words' | 'body' | 'pi', aspect: number): Layout;
export function ndcToStage(ndc: Float32Array, aspect: number, depth?: number): Float32Array; // x * halfW, y * halfH, z * depth (0.3)
export function cloudPoints(count: number, rng: () => number, accents: string[]): PointSet;   // a sphere of radius 1.6, the accents mixed
export function fieldPoints(count: number, rng: () => number, aspect: number): PointSet;      // 1.2x the view in x and y, z within ±1, colour #e6f4f7, alpha 0.3
export function jitterAround(centres: Float32Array, colours: Float32Array, count: number, rng: () => number, radius: number): PointSet;
// stage/shapes/pi.ts
export const PI_PALETTE: [string, number][]; // [['#8dff9e', 0.7], ['#7fe9ff', 0.1], ['#ff9ad8', 0.1], ['#ffd36e', 0.1]]
export function piPoints(root: THREE.Object3D, count: number, rng: () => number, palette?: [string, number][]): PointSet;
```
- **`normalizePoints` matches how Canvas UI fits an asset.**
  - Chrome Object and ASCII Object call `Box3.setFromObject(model)`, centre the model on the box centre, and scale it by `scale / max(size.x, size.y, size.z)`. That includes depth, which matters for the Pi.
  - Particle Object maps an image so its longest side, padding included, spans `scale`, centred on the image. That's why `wordsCanvas` crops tight to the text.
- **`stageLayout`:**
  - Wide screens (aspect ≥ 1.2): `body` and `pi` sit on the right, with `xOffset ≥ 0.25 * halfW`. `words` are centred, with `yOffset ≥ 0`.
  - Phones (aspect < 0.8): every object sits in the upper half, with `yOffset > 0`.
  - Task 14 may tune the numbers.
- **`piPoints`:** splits `count` across the meshes in proportion to surface area (deterministic rounding, remainder to the largest). It samples each mesh with `MeshSurfaceSampler`, through `setRandomGenerator(rng)`, in world space. Each colour is picked from the palette by weight.

- [ ] **Step 1: Write the failing tests.**
  - `particleProgress`:
    - `(0, d)` is 0 and `(1, d)` is 1 for d of 0, 0.5 and 1;
    - it rises with `t`;
    - `particleProgress(0.3, 0) > particleProgress(0.3, 1)`.
  - `driftAmount`: `(0)` and `(1)` are 0, and `(0.5)` is 1.
  - `curlDrift`: at 20 seeded points, the central-difference divergence is below 1e-4 and |v| is at most 1.
  - `approach`:
    - two 8 ms steps equal one 16 ms step;
    - from 0 it reaches 1 within 0.4 s of steps and never overshoots.
  - `resample`:
    - from 1234 points it gives exactly 40000, 20000 and 8000;
    - the same seed gives identical arrays, and a different seed doesn't.
  - `normalizePoints`:
    - the largest of the box's x, y and z sizes equals `scale` (±1e-6);
    - the box centre equals `(xOffset, yOffset, 0)`;
    - a set that's deepest along z is scaled by its z size.
  - `stageLayout`:
    - at aspects 0.46, 0.75, 1.0, 1.33, 1.6 and 2.17 (Review Focus 4), each kind satisfies `|xOffset| + scale/2 ≤ 0.95 * halfW` and `|yOffset| + scale/2 ≤ 0.95 * halfH`;
    - the wide-screen and phone rules above hold.
  - `piPoints`: two boxes with surface areas in a 1:3 ratio get 2000 and 6000 of 8000 points. Every point is inside its box (±1e-6), and the result is deterministic per seed.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** `curlDrift` is the curl of a sum of three sine stream functions at different orientations, scaled by `DRIFT.frequency` and `DRIFT.speed`, then normalised to |v| ≤ 1.
- [ ] **Step 4: Run them and see them pass.**
- [ ] **Step 5: Commit:** `feat: hand-off maths, shape tools and a seeded Pi surface sampler`.

### Task 9: The particle stage

**Files:**
- Create: `src/stage/shapes/words.ts`, `src/stage/shapes/body.ts`, `src/stage/particles.ts`, `src/stage/stage.ts`, `src/chapters/StageHost.tsx`, `tests/e2e/stage.spec.ts`
- Modify: `src/chapters/HomeClient.tsx`, `app/globals.css`

**Interfaces:**
- Consumes everything from Tasks 4, 5 and 8, plus `pickTier`, `particleCount`, `TIER_SETTINGS`, `lifecyclePlan`, `samplePoints`, `samplePolylines`, `svgToPolylines`, `mulberry32` and `createFpsMeter`.
- Produces:
```ts
// words.ts
export const WORDS = ['BUILT WITH', 'CLAUDE CODE'];
export async function wordsCanvas(rng: () => number, accents: string[]): Promise<HTMLCanvasElement>;
export function wordsPoints(canvas: HTMLCanvasElement, count: number, rng: () => number, layout: Layout): PointSet;
// body.ts
export function bodyPoints(svgText: string, count: number, rng: () => number, layout: Layout): PointSet;
// particles.ts
export function createParticles(count: number): {
  points: THREE.Points;
  setSegment(from: PointSet, to: PointSet, rng: () => number): void; // uploads both shapes and their colours, plus waveDelay per particle
  update(t: number, time: number, alpha: number, pixelRatio: number, idle: number): void; // idle: the About field's drift weight (ruling R10)
  dispose(): void;
};
// stage.ts
export interface StageHandle { dispose(): void }
export async function createStage(opts: { canvas: HTMLCanvasElement; store: HomeStore; tier?: 'high' | 'mid' | 'low' }): Promise<StageHandle>;
```
- **`wordsCanvas`:**
  - awaits `document.fonts.load('500 200px "Hanken Grotesk"')`, then throws if `document.fonts.check` is false;
  - draws `WORDS` on two centred lines in Hanken Grotesk 500 on a 1600 px wide canvas, cropped tight to the text bounds;
  - paints 2×2 px cells of the four accents over the text with `source-atop`, from a seeded rng.
- **`bodyPoints`:** drops polylines whose stroke is `#2c4a53` (the frame and ruler), samples the rest, flips y, jitters z by ±0.04, and colours everything `#e6f4f7`.

- [ ] **Step 1: Write the failing tests in `stage.spec.ts`.** Under SwiftShader the tier is `low`, so the shapes have 8000 particles.
  - `the stage goes live and hides the posters`:
    - within 60 s, `data-stage` is `live`;
    - `data-stage-tier` is `low`;
    - `data-stage-shapes` includes `words:8000`;
    - the opening's `[data-poster]` has computed opacity 0;
    - the canvas is `aria-hidden`.
  - `?tier=high` gives `data-stage-tier` `high`.
  - `reduced motion keeps the posters and runs no stage`:
    - `data-stage` is `off`, and there's no stage canvas;
    - the posters have opacity 1;
    - the tint still changes.
  - `without WebGL the posters stay and the page still works`:
    - `addInitScript` makes `getContext` return null for `webgl`, `webgl2` and `experimental-webgl`;
    - `data-stage` is `off`, with no console errors;
    - ArrowDown still moves.
  - `a lost context brings the posters back`: `WEBGL_lose_context.loseContext()` on the stage canvas gives `data-stage` `failed`, and the posters return to opacity 1.
  - Review Focus 3, three tests:
    - `opening #dead-tired lands at rest there`: `data-rest` becomes `dead-tired`, with no console errors;
    - `a reload halfway down the page lands on the right shape`: scroll to ASCII Mirror and reload. `data-stage` returns to `live`, `data-rest` becomes `ascii-mirror`, and `data-stage-shapes` includes `pi:8000`;
    - `the index jump from 01 to 04 keeps the stage live`: from the top, click line 04. `data-rest` becomes `dead-tired`, `data-stage` stays `live`, and there are no console errors.
  - Review Focus 4: `rotating a phone resizes the stage`:
    - while live at 375×812, switch to 812×375;
    - the canvas's client size matches the viewport within 1 px;
    - `data-stage` is still `live`, with no console errors.
  - Review Focus 5: `the words wait for Hanken Grotesk`: `data-words-font` is `Hanken Grotesk`, and `document.fonts.check('500 64px "Hanken Grotesk"')` is true.
  - `About's links work while the stage is live`: clicking About's "DEAD TIRED" link lands on `/projects/dead-tired/`.
  - `the opening's shape box is written`: once live, `#opening`'s `data-shape-box` is four numbers inside the viewport.
- [ ] **Step 2: Run them and see them fail:** `npx playwright test tests/e2e/stage.spec.ts --project=default`.
- [ ] **Step 3: Implement `particles.ts`.**
  - It's a `THREE.Points` with these attributes: `aFrom`, `aTo`, `aFromColor`, `aToColor`, `aDelay` and `aSeed`.
  - Its uniforms are `uT`, `uTime`, `uAlpha`, `uSize` and `uPixelRatio`.
  - The vertex shader mirrors `particleProgress` and `particleOffset` (comment: "mirrors src/lib/handoff.ts").
  - Point size is `PARTICLE_SIZE * pixelRatio * distance / -mv.z`. The points are round and soft-edged.
  - Every `smoothstep` keeps its edges in rising order, because `shaders.test.js` enforces it.
- [ ] **Step 4: Implement `stage.ts` and `StageHost`.**
  - **Loading:** `StageHost` (`'use client'`) renders `<canvas aria-hidden>`, fixed, inset 0, `height: 100lvh`, z 5. After the `load` event and `requestIdleCallback` (falling back to `setTimeout(…, 200)`), it imports `stage.ts` with a dynamic import. `HomeClient` renders `StageHost` only when reduced motion is off.
  - **WebGL:** if there's no WebGL2 context, set `stage` to `off` and leave the posters. That isn't an error.
  - **Tier:** take `?tier=` if it's set. Otherwise `pickTier({ gpu: UNMASKED_RENDERER_WEBGL, cores: navigator.hardwareConcurrency, width: innerWidth })`. DPR is `min(devicePixelRatio, TIER_SETTINGS[tier].dprCap)`.
  - **Camera:** `PerspectiveCamera(STAGE_CAMERA.fov, aspect, 0.1, 50)` at `z = STAGE_CAMERA.distance`, looking at the origin.
  - **Shapes by section index:**
    - opening: `words` from `wordsCanvas`. Also set `store.wordsUrl` from the canvas (`toBlob` PNG, then an object URL), and `data-words-font`.
    - HALCYON: `body`, from fetching `withBase('/' + project.shape.src)`.
    - ASCII Mirror: `pi`, from `GLTFLoader` with a `DRACOLoader` whose decoder path is `withBase('/draco/')`.
    - Pico (`led`) and DEAD TIRED (`shirt`): use `cloudPoints` until Task 10.
    - About: `field`.
  - **Shape lifecycle:**
    - `lifecyclePlan(current, loaded, 6)` decides which shapes to make and drop;
    - shapes are recomputed 150 ms after the aspect ratio changes;
    - each section's `data-shape-box` is updated whenever its shape is (re)computed, projected with the stage camera;
    - a missing target uses `cloudPoints` until it's ready, and never throws;
    - write `data-stage-shapes` as `name:count`, comma-separated.
  - **Intro:** cloud to words over 1600 ms, driven by time. After that, scrolling drives it.
  - **Each frame:**
    - call `segmentAt`, then `setSegment` whenever the `(from, to)` pair changes;
    - set `t`;
    - the target alpha is 0 while a section is at rest and its `effects[id]` is `ready`, otherwise 1, times the shape's `alpha`;
    - `alpha = approach(alpha, target, delta)`;
    - render.
  - **Pausing:** skip all work while `document.hidden`.
  - **Failures:** `webglcontextlost`, or any throw in setup or a frame, sets `stage` to `failed`, logs one `console.error` naming the stage, and stops the loop.
  - **`?fps`:** shows `createFpsMeter`.
  - **Posters:** add CSS so `html[data-stage="live"] [data-section]:not([data-effect="failed"]) [data-poster]` fades to opacity 0 over 400 ms.
- [ ] **Step 5: Run the tests and see them pass.** Also run `site.spec.ts`, `home.spec.ts` and `shaders.test.js`.
- [ ] **Step 6: Commit:** `feat: the particle stage, with words, body and Pi shapes and the scroll hand-off`.

### Task 10: Pico and DEAD TIRED rest scenes, "Now playing" and the live index colour

**Files:**
- Create: `src/stage/rest-scenes.ts`, `src/stage/composite.ts`, `src/chapters/NowPlaying.tsx`, `tests/e2e/rest-scenes.spec.ts`
- Modify: `src/stage/rest/pico.js`, `src/stage/rest/layers.js`, `src/stage/stage.ts`, `src/chapters/Chapter.tsx`, `src/chapters/ChapterIndex.tsx`

**Interfaces:**
- Consumes the world interface already in `pico.js` and `layers.js` (`create`, `update`, `resize`, `dispose`, `bloom`), plus `createBloom`, `bloomFor`, `sharedPlayer`, `POWER_UP`, `EFFECTS`, `stripColour`, `ndcToStage`, `jitterAround`, `samplePoints` and `damp`.
- Produces:
```ts
// each rest world adds:
restShape(count: number, rng: () => number): { positions: Float32Array /* NDC xyz */; colors: Float32Array };
// rest-scenes.ts
export function createRestScenes(opts: { renderer: THREE.WebGLRenderer; tier: string; store: HomeStore }): {
  ensure(index: number): void;              // creates the world for a Pico or DEAD TIRED section
  ready(index: number): boolean;
  shape(index: number, count: number, rng: () => number, aspect: number): PointSet | null;
  render(index: number, mix: number, frame: { time: number; delta: number; pointer: { x: number; y: number } }): void;
  resize(width: number, height: number, dpr: number): void;
  dispose(): void;
};
```
- **`restShape` is always computed at the rest pose.**
  - **Pico:** progress 1 with the pointer at 0. That's `count / 20` particles around each bead's projected centre.
    - Lit beads take their colour from when the segment starts.
    - Unlit beads take the Pico accent `#ff9ad8` at 35% brightness. On the first arrival the show hasn't started, so every bead is dark, and pink sparks read better than grey on a near-black tint.
  - **Layers:** the flat pose.
    - Each image layer is sampled once, from a copy of its texture at most 512 px across, with `samplePoints(…, { minAlpha: 128, minLuma: 0 })`.
    - Fill layers are sampled evenly, weighted at 0.15 × their area.
    - Positions go through the stack's transform and then the camera's projection.

- [ ] **Step 1: Write the failing tests in `rest-scenes.spec.ts`.**
  - `the Pico chapter runs the strip and names its effect`:
    - at rest on Pico, `data-pico` is `running`;
    - `[data-testid="now-playing"]` matches `/^Now playing: (Power up|Rainbow glitter|Twin comets|Fire|Starfield|Plasma|Heartbeat)$/`;
    - `data-stage-shapes` includes `led:8000`.
  - `leaving the Pico chapter stops the strip`: `data-pico` is `stopped` and the label is hidden.
  - `the DEAD TIRED chapter shows the layers`: at rest, `data-effect` is `ready` on `dead-tired` and `data-stage-shapes` includes `shirt:8000`.
  - `the Pico index line follows the strip`: while running, line 03's colour isn't the accent `rgb(255, 154, 216)` at least once in 3 s of samples.
  - `under reduced motion the Pico line keeps its accent and there's no label`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
  - **Rendering:** draw a rest scene into a `WebGLRenderTarget` (`HalfFloatType`). Apply `createBloom().apply(renderer, target, bloomFor(tier, world.bloom))` when that isn't null. Then `composite.ts` draws a full-screen quad at opacity `mix` over the particles.
  - **The mix** uses `approach()` toward 1 while that section is at rest and its world is ready, otherwise toward 0.
  - **Inputs:**
    - Pico gets `progress: 1`;
    - DEAD TIRED gets `progress = 0.7 * (1 − 0.4 * min(1, hypot(pointer.x, pointer.y)))`.
      - `layers.js` lies flat from progress 0.7, so the pointer at the centre gives the flat print the particles landed on.
      - The pointer at an edge gives progress 0.42, about a third of the full spread, so the layers visibly shift apart (spec §6.1).
      - Task 14 may tune the 0.4.
    - The pointer comes from window `pointermove` for every pointer type, normalised to −1…1 and eased with `damp(0.08, delta)`. It eases back to 0 after `pointerup` or `pointercancel` from touch.
    - The Pico and DEAD TIRED sections get `touch-action: pan-y pinch-zoom` (ruling R12: plain `pan-y` would also block pinch-zoom), so a sideways drag reaches them on a phone while a vertical swipe still scrolls (spec §4.3).
  - **Layers options:** `{ manifest: withBase('/' + shape.manifest), background: project.colour.tint, palette: ['#bca775', '#8c1f25'] }`.
  - **Status:** a created world sets `effects[id]` to `ready`. A world that fails sets it to `failed` (the poster shows) and logs `console.error` once.
  - **The strip:** while the Pico scene renders, every 100 ms, set `store.strip = { colour: stripColour(state.colours), effect: label }`, with the label looked up from `POWER_UP` and `EFFECTS` by name. Otherwise set it to `{ colour: null, effect: null }`. Write `data-pico` too.
  - **`NowPlaying`:** inside the Pico chapter's `[data-ui]`, render `<p data-testid="now-playing">Now playing: {label}</p>`, only while `strip.effect` is set. Don't use `aria-live`.
  - **Stale comment:** fix the path in `pico.js`'s header comment, which still names `src/ui/light-show.js`; it's now `src/demos/light-show.js`.
- [ ] **Step 4: Run the tests and see them pass,** together with `stage.spec.ts`.
- [ ] **Step 5: Commit:** `feat: Pico and DEAD TIRED rest scenes with their shapes, Now playing and the live index colour`.

### Task 11: The Canvas UI rest effects

**Files:**
- Create: `src/chapters/effects/options.ts`, `src/chapters/effects/RestEffect.tsx`, `tests/unit/effect-options.test.ts`, `tests/e2e/effects.spec.ts`
- Modify: `src/chapters/HomeClient.tsx`, `src/chapters/About.tsx`

**Interfaces:**
- Consumes `stageLayout`, `STAGE_CAMERA`, `PARTICLE_SIZE`, `SHAPE_BASE`, `particleCount`, `withBase`, `mountedSections`, `useHome`, `setEffect` and `Project.homeSrc`.
- Produces:
```ts
export type EffectKind = 'particle-object' | 'chrome-object' | 'ascii-object';
export function effectOptions(kind: EffectKind, ctx: { aspect: number; tier: string; project?: Project; wordsUrl: string | null; finePointer: boolean }): Record<string, unknown>;
export function RestEffect(props: { kind: EffectKind; sectionId: string; options: Record<string, unknown> }): JSX.Element;
```
- **Every kind gets:**
  - `dracoDecoderPath: withBase('/draco/')`, `zoom: false` and `background: ''`;
  - `fov: 55` and `cameraDistance: 4`;
  - `scale`, `xOffset` and `yOffset` from `stageLayout('words' | 'body' | 'pi', aspect)`.
- **`particle-object`:**
  - `src: wordsUrl`, `count: particleCount(SHAPE_BASE, tier)`, `size: PARTICLE_SIZE`, `color: ''`;
  - `orbit: false`, `floatIntensity: 0.2`, `rotationIntensity: 0.1`.
- **`chrome-object`:**
  - `src: withBase('/' + homeSrc)`, `tint: ''`, `highlight: project.colour.accent`;
  - `orbit: false`, `floatIntensity: 0.2`, `rotationIntensity: 0.15`.
- **`ascii-object`:**
  - `src: withBase('/' + homeSrc)`, `colored: true`, `autoRotate: false`;
  - `rotationIntensity: 0.6`, `floatIntensity: 0.2`, `orbit: finePointer`.
  - ASCII Object has no cursor option. "Following the cursor" (spec §6.1) is dragging to turn it on a mouse. The turning comes from idle rocking rather than `autoRotate`, so it stays close to the pose the particles land in.

- [ ] **Step 1: Write the failing tests.**
  - `effect-options.test.ts`:
    - every kind has the shared values above;
    - no kind leaves `dracoDecoderPath` at Canvas UI's gstatic default;
    - each kind's specific values hold;
    - `orbit` follows `finePointer` for ASCII Object only.
  - `effects.spec.ts`:
    - `each Canvas UI chapter shows its effect at rest`: for the opening, HALCYON and ASCII Mirror, `data-effect` is `ready`, the slot holds a canvas, and the slot's opacity is 1 at rest.
    - `the HALCYON effect draws a whole body`:
      - at rest, hide `[data-ui]` and screenshot the section;
      - rows containing a pixel whose luminance differs from the tint by more than 0.1 must span at least 50% of the viewport height;
      - milestone 1's four-ball failure spanned under 10%.
    - `the effect lands where the particles did`: for each of the three effects at rest, hide `[data-ui]`, `[data-scrim]` and the stage canvas, then screenshot. The box of the pixels that differ from the tint must match the section's `data-shape-box` within 10% of the viewport height on every edge.
    - `the object under the pointer is the effect`: at rest on the opening, and on ASCII Mirror with a fine pointer, `document.elementFromPoint` at the centre of `data-shape-box` is the effect's canvas.
    - `no more than two effects are mounted`: in 200 px steps over the whole page, the canvases inside `[data-effect-slot]` never number more than 2.
    - Review Focus 2: `scrolling the page down and up ten times keeps the stage alive`:
      - an init script counts the live WebGL contexts: canvases that are connected, have a context, and haven't fired `webglcontextlost`;
      - that count is never more than 3;
      - afterwards `data-stage` is `live`;
      - the stage canvas never fired `webglcontextlost`;
      - no console message contains `Too many active WebGL contexts`.
    - Review Focus 1: `on a touch phone a swipe over an effect scrolls the page`:
      - in a context with `isMobile` and `hasTouch` at 375×812, at rest on HALCYON, every effect canvas has computed `touch-action: pan-y pinch-zoom` (ruling R12);
      - a CDP `Input.synthesizeScrollGesture` with `gestureSourceType: 'touch'` and `yDistance: -400`, started over the effect, increases `scrollY`.
    - `the mouse wheel over an effect scrolls the page`.
    - `a failing effect keeps its poster`: with `strictNetwork` off, route `body-silhouette.svg` to a 404. HALCYON's `data-effect` becomes `failed`, its poster has opacity 1, and the stage stays `live`.
    - `About credits Canvas UI`: a link named "Canvas UI" points to `https://canvasui.dev`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
  - **`RestEffect`:**
    - loads its component with `next/dynamic(() => import('…/components/canvasui/ParticleObject').then((m) => m.ParticleObject), { ssr: false })`, and the same for the other two kinds;
    - is wrapped in an error boundary;
    - sets the status to `loading` on mount, `ready` on `onLoad`, and `failed` on `onError` or a caught error, with `console.error`;
    - is visible (opacity 1, 400 ms transition) only while `store.rest` is its section and its status is `ready`;
    - gets `pointer-events: none` whenever it isn't at rest;
    - on touch screens, a stylesheet rule `[data-effect-slot] canvas { touch-action: pan-y pinch-zoom !important; }` overrides Canvas UI's inline `touch-action: none` (ruling R12: keep pinch-zoom). A vertical swipe then scrolls the page, while a sideways drag still reaches the effect (spec §4.3). This is CSS on our page, not an edit to Canvas UI;
    - on unmount, queues `canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()` with `queueMicrotask`, so it runs after Canvas UI's own cleanup and frees the context at once.
  - **`HomeClient`** portals a `RestEffect` into the `[data-effect-slot]` of each section in `mountedSections()` that has a Canvas UI effect: the opening, `chrome-object` and `ascii-object`.
    - It does this only while `stage` is `live`, and for the opening only once `wordsUrl` is set.
    - It recomputes the options on resize.
  - **About:** add one line after the stack line: "The 3D effects use [Canvas UI](https://canvasui.dev) by David Haz. Its code is downloaded at setup and isn't in this repo."
- [ ] **Step 4: Run the tests and see them pass,** with `stage.spec.ts`, `rest-scenes.spec.ts` and `site.spec.ts` (no outside requests: the Draco files come from `/draco/`).
- [ ] **Step 5: Commit:** `feat: Canvas UI rest effects for the opening, HALCYON and ASCII Mirror`.

### Task 12: Still mode and new posters

**Files:**
- Create: `tools/lib/posters.mjs`, `tools/posters.mjs`, `tests/unit/posters-lib.test.js`, `tests/e2e/still.spec.ts`
- Modify: `src/chapters/HomeClient.tsx`, `src/stage/stage.ts`, `src/stage/rest-scenes.ts`, `app/globals.css`, `package.json`, `tests/unit/posters.test.js`, `public/posters/*.webp` (all 10 regenerated)

**Interfaces (produces):**
```js
export const POSTER_SIZES = { landscape: { width: 1600, height: 1000, suffix: '' }, portrait: { width: 900, height: 1600, suffix: '-portrait' } };
export function posterJobs(ids: string[]): { id: string; width: number; height: number; file: string }[]; // file: public/posters/<id><suffix>.webp
export function stillPath(id: string): string; // '?still=<id>&tier=high': posters render at full quality even under SwiftShader
```

- [ ] **Step 1: Write the failing tests.**
  - `posters-lib.test.js`: `posterJobs(['hero', 'dead-tired'])` gives 4 jobs with the exact files and sizes, and `stillPath('hero')` is `'?still=hero&tier=high'`.
  - `posters.test.js` adds `landscape posters are 1600×1000`.
  - `still.spec.ts`:
    - `?still=halcyon-somatics` reaches `data-still-ready="true"` within 120 s, with every `[data-ui]`, every `[data-scrim]`, the top bar and the index hidden;
    - `?still=nope` is ignored, so the page behaves normally.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement still mode.**
  - **The parameter:** `?still=<id>`, where `<id>` is `hero` or a project id; anything else is ignored. It sets `data-still` on `<html>` and `store.still`, and jumps instantly to that section, with Lenis off.
  - **The stage** treats that section as at rest whatever the scroll position, and mounts only that section's effect.
  - **CSS** hides `[data-ui]`, `[data-scrim]`, the top bar and the index under `html[data-still]`. The scrim is hidden too, or it would be baked into the poster and then drawn over it again on the page.
  - **Ready:** when that section's rest content is ready and 45 more frames have rendered, set `data-still-ready="true"`.
  - **Pico:** in still mode the strip shows Twin comets 2.4 s in: `select(1)`, then advance 120 frames.
- [ ] **Step 4: Implement `tools/posters.mjs`.**
  1. Serve `out/` with `tools/lib/static-server.mjs` on a free port, and launch the browser with `tools/lib/browser.mjs`.
  2. For each job, open a page at width × height with `deviceScaleFactor` 1 and go to `stillPath`.
  3. Wait up to 120 s for `data-still-ready`.
  4. Screenshot it as PNG and convert with `sharp().webp({ quality: 82 })`, which strips the metadata.
  5. Write it out and log each file.
  - The script is `"posters": "npm run build && node tools/posters.mjs"`, built with no `BASE_PATH`.
- [ ] **Step 5: Run `npm run posters`.** Then `npm run check:media` (clean) and the tests (all pass). Look at all 10 posters and check each one shows its chapter's object at rest. The ASCII Mirror one is now ASCII Object (spec §6.2).
- [ ] **Step 6: Commit:** `feat: still mode and posters rendered from the live rest effects`.

### Task 13: Contrast and the script budget

**Files:**
- Create: `tests/e2e/contrast.spec.ts`, `tests/e2e/budget.spec.ts`
- Modify: the scrims in `src/chapters/Chapter.tsx` and `Opening.tsx`, only if contrast fails

- [ ] **Step 1: Write the tests.**
  - **`contrast.spec.ts`** ports `tests/e2e/contrast.spec.js` from before commit 5c4228e. Get it with `git show 5c4228e~1:tests/e2e/contrast.spec.js`.
    - Keep its method: hide the text, screenshot what's behind it, blend the text colour (with its alpha) over each pixel, and judge the worst 5% against 4.5:1, or 3:1 for large text.
    - The new text targets are:
      - in the sections: the chapter label, title, hook, "Open project", badge, "Now playing", "4 projects" and "Scroll";
      - in the fixed chrome that now floats over live effects: "Oscar", "Projects", the desktop index numbers and the index pill.
    - It checks each chapter at rest in four runs: posters on a desktop and a phone (reduced motion), and the live stage on a desktop and a phone (`?tier=high`).
  - **`budget.spec.ts`:**
    - `initial JavaScript is under 250 KB gzipped`: under reduced motion, on `/`, sum `zlib.gzipSync(body).length` over every JavaScript response. It must be at most `250 * 1024`.
    - `three.js loads only after first paint`: with motion on, every script requested before the `load` event also stays under that budget.
- [ ] **Step 2: Run them.** Where contrast fails, strengthen the scrim behind the failing text only, never over the whole object, then re-run.
- [ ] **Step 3: Commit:** `test: contrast over posters and live effects, and the initial script budget`.

### Task 14: Design pass at four sizes, then the full gate

**Files:**
- Create: `tools/screens.mjs`, which writes to the gitignored `screens/m2/`
- Modify: only what the audit finds, within the spec. That's likely the chapter text placement, type scale, scrims, the index and menu styling, and the numbers in `stageLayout` and `effectOptions`.

- [ ] **Step 1: Write `tools/screens.mjs`.** It reuses the static server and browser helpers and writes `screens/m2/<width>x<height>/<name>.png` for:
  - the opening;
  - each chapter at rest;
  - halfway between the opening and HALCYON, and between ASCII and Pico;
  - About;
  - the menu open.

  It covers 1440×900, 1024×768, 768×1024, 375×812 and 812×375.
- [ ] **Step 2: Audit and fix.** Run `npm run build` and the script. Audit the shots with the unslop skill in polish mode (spec §8.4).
  - If the `impeccable:impeccable` skill is available, also run its `critique` on the home page, with the spec as the brief.
  - Fix only within the spec, then re-shoot.
  - In the report, list each finding and what changed. List findings left alone too: the spec decides the chapter label, the mono labels and the index.
- [ ] **Step 3: Refresh the posters.** If Step 2 changed `stageLayout`, `effectOptions` or a rest scene's framing, re-run `npm run posters`.
- [ ] **Step 4: Run the full gate.**
  - `npm run check`, `npm run check:media`, `npm test`, `npx tsc --noEmit`, `npm run build`, `PW_CHANNEL=chromium npx playwright test`;
  - `BASE_PATH=/portfolio npm run build && npm run check:base && BASE_PATH=/portfolio PW_CHANNEL=chromium npx playwright test`, then `npm run build` to restore the local build;
  - `npm run check:history`.

  Everything must pass.
- [ ] **Step 5: Commit:** `style: home page design pass at four sizes`. Then hand over to Oscar, who signs off by eye in the browser (spec §10).

## Not in this plan

- **Prefetch:** it stays off on the project links. The follow-up's fixes are untried, and the cost is invisible on a static site. Milestone 4 re-tests it on the Next.js release of the day.
- **`src/lib/camera.js`'s stale comment:** fixed in milestone 3, when the mirror is wired up.
- **The 60 fps and 30 fps checks with `?fps`, and the real-phone check:** milestone 4.
- **`CLAUDE.md` and `README.md`:** milestone 4.
