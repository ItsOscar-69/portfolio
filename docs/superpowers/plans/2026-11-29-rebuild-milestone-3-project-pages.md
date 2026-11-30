# Rebuild milestone 3: the project pages — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the four project pages: the follow-ups on layout A, a live demo in every "Try it" section, the three Canvas UI page effects with their fallbacks, and the "Show the skeleton" toggle.

**Architecture:** The pages stay server-rendered: text, pictures, the HALCYON terms and the DEAD TIRED design are real HTML before any JavaScript runs. Each demo is a client component that mounts after first paint, near the viewport, and falls back to a still picture with a short note when it can't run. The old vanilla demo modules in `src/demos/` keep their logic and change only how they find their markup: they take a root element instead of querying the Vite site's `.scene[data-world=…]`. The `pico` and `layers` worlds run on project pages through one small runner with its own renderer. The three Canvas UI page effects share one host pattern: an error boundary, a `data-page-effect` status, and no mount under reduced motion or without WebGL2.

**Tech stack:** Next.js 16.4.6 (static export), React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.5, three 0.185.0, Vitest 3.2.4, Playwright 1.61.1, axe-core 4.14.0, sharp 0.32.6 (tests and tools only).

**Spec:** `docs/superpowers/specs/2026-11-27-nextjs-rebuild-design.md`, mainly §3.2, §3.3, §6.2, §6.3, §8.2, §8.3, §9 and §10.3. Also read the milestone 3 items in `docs/superpowers/plans/2026-11-28-rebuild-milestone-1-followups.md`, and the milestone 2 ledger's deferred minors (`.superpowers/sdd/2026-11-28-rebuild-milestone-2-home-page/progress.md`) that name milestone 3.

**Base:** branch `nextjs-rebuild`, at the end of milestone 2 (`00eec27`).

**Written ahead (29 Nov 2026).** Oscar asked for every remaining milestone to be planned up front so the build runs start to finish. This plan was written before milestone 2's Tasks 10–14 existed, so Task 1 checks it against the real code and corrects it before anything is built. **Task 1 ran on 30 Nov 2026:** every name this plan consumes exists as written, and the corrections it made (the old stylesheet's path, the Playwright projects, the world runner's draw path, the home page's navigation and `<html>` rules, the Pico and layers world files, and the reused pieces) are in the tasks below.

## Global Constraints

- **Privacy:** the first name "Oscar" only. No surname, school, state, assignment name or email address in any file or commit. Never open, print, copy or commit `privacy.local.json` or `sources.local.json`.
- **Commits:** use the existing git identity; never change git config. Every message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; this project's trailer wins over any model name a harness suggests. Implementers never push. The controller pushes at the end of the milestone, after `npm run check:history` passes (Oscar's standing permission, 29 Nov 2026).
- **Never commit:** `raw/`, `screens/`, `.superpowers/`, `components/canvasui/`, `public/draco/`, `out/`, `.next/`, `next-env.d.ts`, `AGENTS.md`, `.impeccable/`.
- **Commit discipline:** stage files by name, as each commit step lists them, never with `git add -A` or `git add .`. If a task touched a file its list doesn't name, add it by name and say why in the report. Before every `git commit`, run the staged-files guard, which must print nothing:
  ```bash
  git diff --cached --name-only | grep -E '^(raw|screens|\.superpowers|components/canvasui|public/draco|out|\.next|\.impeccable)/|^(next-env\.d\.ts|AGENTS\.md|privacy\.local\.json|sources\.local\.json)$' && echo "STOP: a never-commit file is staged"
  ```
  Canvas UI's licence forbids redistributing its source, so a staged `components/canvasui/` file is a blocker: unstage it and report it.
- **No third-party requests:** "The built site makes no requests to third parties: no Google Fonts, CDNs, analytics or trackers. This includes the Draco decoder."
- **Canvas UI:** never commit its source and never edit it. Configure it through its props. If a patch looks unavoidable, stop and ask Oscar.
- **Next.js 16.4.6:** read the relevant guide in `node_modules/next/dist/docs/` before writing code. Dynamic imports: `01-app/02-guides/lazy-loading.md`. `ssr: false` only works inside a Client Component. Server Components may pass server-rendered JSX to Client Components as `children` or other props.
- **Base path:** every URL Next.js doesn't prefix itself goes through `withBase(path)`: images, posters, GLBs, the layers manifest, `boot.py`, the HALCYON iframe.
- **Dependencies:** three and @types/three stay at 0.185.0. Add no new npm packages.
- **`CLAUDE.md` is stale** (it describes the Vite site). The spec wins. Don't edit it; milestone 4 rewrites it.
- **Impeccable hook:** its findings after an edit are advice. The spec decides the design. Note any finding you didn't act on in your report.
- **Machine:** the build runs on a Raspberry Pi 5 (Linux, bash). Browser tests need `PW_CHANNEL=chromium`. Set the base path inline: `BASE_PATH=/portfolio npm run build`.
- **Values from the spec:**
  - each page uses at most one Canvas UI page effect: HALCYON Decrypt Reveal, ASCII Mirror ASCII Sweep, DEAD TIRED Peel, Pico none;
  - without HTML-in-canvas the terms show plainly, ASCII Sweep uses its own lighter version, and Peel does nothing, so the skeleton toggle always sits beside it;
  - the page effects need WebGL2 and return nothing without it;
  - the camera mirror is click-to-start, video only, never recorded or sent, with a visible "Camera on" and a Stop button, and it stops when its controls leave the screen.
- **Reduced motion and no WebGL** (§8.2): no page effect mounts, and the plain content shows. The light show, the mirror and the layers demo only run when the visitor presses play. The demos that need WebGL (light show strip, model viewer, layers) show their still picture with the note "This demo needs WebGL, so here's a still instead."
- **Home-page state:** a project page never reads or sets what only the home page puts on `<html>`: `data-stage`, `data-stage-tier`, `data-stage-shapes`, `data-stage-alpha`, `data-rest`, `data-words-font`, `data-still`, `data-still-ready`, `data-current`, `data-tint` and `--tint` (the list `tests/e2e/round-trip.spec.ts` checks for leftovers). A project page's own code finds its tier with `pickTier`, not `data-stage-tier`, and its tests don't use those attributes as evidence. Going home → project → Back is client-side navigation, so any task that touches "All projects", navigation or `<html>` attributes runs `tests/e2e/round-trip.spec.ts` and keeps it green.
- **Models:** the ASCII Mirror model viewer loads the meshopt `projects/ascii-mirror/pi-assembly.glb` (unchanged by milestone 2) through `withBase`. `pi-assembly-draco.glb` is the home page's copy, posed 3/4 for the particle Pi and ASCII Object (milestone 2 R18); no task in this plan loads it, and none may swap the two.
- **Copy:** the only new visible strings are the ones this plan quotes, plus the alt text Task 6 writes for `pi-side` and the Pico still's alt text in Task 4 (ruling M3-R5), and the DEAD TIRED demo still's alt in Task 5 (ruling M3-R11, below). Oscar reads every line in milestone 4.
- **Testing:** each task runs `npm test`, `npx tsc --noEmit` and the Playwright specs it names, with `PW_CHANNEL=chromium`, before committing. Task 8 runs everything. Every spec imports `test` and `expect` from `./fixtures.ts`, which fails a test on any third-party request or any 400+ response. A test that fails a request on purpose (a 404 route, an aborted chunk) turns that off with `test.use({ strictNetwork: false })` in its own `test.describe` block, as `tests/e2e/rest-scenes.spec.ts` does for the layers manifest. The Pi renders with SwiftShader, so the device tier is `low` (no bloom) unless a test adds `?tier=high`.

## The page-effect host pattern (Tasks 3, 5 and 6)

Every page effect is a client component in `src/demos/` built the same way:

- **The wrapper** is `<div data-page-effect="off|waiting|loading|ready|failed" data-testid="<name>-host">`. The server renders the plain content inside it, so the HTML is already final.
- **When it mounts:**
  - `off` when reduced motion is on, or there is no WebGL2 (`canvas.getContext('webgl2')` on a throwaway canvas is null). The plain content stays and nothing loads.
  - Otherwise `waiting` until the wrapper comes within one viewport of the screen (`IntersectionObserver`, `rootMargin: '100% 0px'`), then `loading` while `next/dynamic(() => import('…/components/canvasui/X').then((m) => m.X), { ssr: false })` loads, and `ready` once it has rendered.
- **Failures:** an error boundary around the effect catches a throw, logs one `console.error` naming the effect, sets `failed`, and renders the plain content again.
- **A cut-off load is silent, by two paths (ruling M3-R10):**
  - A reload or a full navigation fires `pagehide` and cuts off a chunk still loading. That isn't the effect failing, so `usePageLeaving()` is true and the host logs nothing and sets no status. `pageshow` clears the flag for a page restored from the back-forward cache. This is milestone 2's rule in `src/chapters/effects/RestEffect.tsx`.
  - A client-side leave ("All projects" is a `next/link`, `src/site/TopBar.tsx`; so is Back) fires no `pagehide`. It unmounts the host: the unmount cleanup clears the host's watchdog timer and any other timer, and late callbacks (a chunk that arrives after unmount, an error boundary that fires late) are ignored through the host's own `AbortSignal` or an `unmounted` flag, exactly as `StageHost` does for the stage.
- **Contexts:** the throwaway WebGL2 check releases its context at once (`getExtension('WEBGL_lose_context')?.loseContext()`). Canvas UI never loses its own context, so on unmount the host releases it, as `RestEffect` does, but not with `RestEffect`'s code: `RestEffect` takes the first `canvas` in its box, and a page effect's first canvas is a 2D source canvas (DecryptReveal and Peel have one; AsciiSweep has two) on which `getContext('webgl2')` returns null, so a copy would release nothing and leak the real WebGL2 output canvas. `releaseContext` therefore loses the context of every canvas it captured (`querySelectorAll('canvas')`, skipping any with a 2D context). It captures them while they are mounted (on `ready`, and again on unmount if the box still holds some), not only at unmount, so an effect that failed and was removed by the error boundary is released too (milestone 2's Task 11 minor). The loss runs in a microtask, once Canvas UI has disposed of its renderer, and only for canvases no longer in the page (one still in the page was only remounted). Chrome allows 16 contexts, and a visitor going home and back repeatedly would otherwise use them up.
- **One shared piece:** `usePageEffect(ref): { status, setStatus }`, `<EffectBoundary name onError>`, `usePageLeaving()` and `releaseContext(box)` in `src/demos/page-effect.tsx`, so the three effects (and the demos' own components) don't repeat this logic.
- **Why not `RestEffect`:** it is tied to the home page (the home store, the `[data-effect-slot]` portal, the section's rest window and Canvas UI's object effects, which report `onLoad`/`onError`). The page effects take no such callbacks and wrap content that must stay visible, so this host is its own piece; it takes `RestEffect`'s two ideas above and nothing else.

## Review Focus

1. **A visitor on Android, or any browser without HTML-in-canvas, must still read the HALCYON terms and see the DEAD TIRED design.** Decrypt Reveal and Peel draw nothing there, so the plain HTML must stay visible underneath. Pinned in Tasks 3 and 5 by running `page-effects.spec.ts` in a Playwright project with the feature forced off.
2. **Pressing "Show the skeleton" must work with only a keyboard, on touch, and in every browser,** and its state must be announced (`aria-pressed`). Pinned in Task 5.
3. **Leaving a project page must stop everything it started.** Navigating away mid-demo with the camera on must end the camera tracks, and a light-show or layers loop must not keep running on the next page. Pinned in Tasks 4, 5 and 7 (`dispose` on unmount, checked by a client-side navigation test; Task 5's is `leaving while the layers load leaves nothing running`).
4. **A demo that fails to load must leave a still and a working page, not a blank box.** A 404 on `pi-assembly.glb`, the layers manifest or a Canvas UI chunk shows the poster or plain content, with no uncaught error. Pinned in Tasks 4, 5 and 6.
5. **The mirror must never ask for the camera until the visitor clicks, and must ask for video only.** Pinned in Task 7.

---

### Task 1: Refresh this plan against milestone 2

**Files:**
- Modify: this plan, and the milestone 3 section of the ledger when the build starts.

- [x] **Step 1: Read what milestone 2 produced.** Read the milestone 2 ledger's stop point and deferred minors, then `git diff --stat 760537d..00eec27`. Read the final versions of `src/stage/rest-scenes.ts`, `src/stage/rest/pico.js`, `src/stage/rest/layers.js`, `src/lib/tier.js`, `src/stage/bloom.js`, `src/chapters/effects/RestEffect.tsx` and `src/chapters/HomeClient.tsx`.
- [x] **Step 2: Check every name this plan consumes** against the code: `withBase`, `pickTier`, `TIER_SETTINGS`, `bloomFor`, `createBloom`, `sharedPlayer`, `POWER_UP`, `EFFECTS`, `parseLayerManifest`, `PARTS`, `cameraProblem`, `asciiRows`, the world interface (`create`, `update`, `resize`, `dispose`, `bloom`) and the `layers` world options.
- [x] **Step 3: Fix the plan inline.**
  - Correct any name, signature or file path that changed.
  - If milestone 2 already built something a task below creates (a world runner, an error boundary, a WebGL2 check), switch that task to reuse it.
  - Add any milestone 2 deferred minor that names milestone 3 to the task that owns that code.
  - If nothing changed, say so in the ledger and skip Step 4.
- [x] **Step 4: Commit:** `git add docs/superpowers/plans/2026-11-29-rebuild-milestone-3-project-pages.md`, then `docs: refresh the milestone 3 plan against milestone 2`.

### Task 2: Layout A follow-ups: section pictures, the hero header and Try it links

**Files:**
- Create: `src/lib/webp-size.ts`, `tests/unit/webp-size.test.ts`
- Modify: `src/project/SectionPicture.tsx`, `src/project/ProjectPage.tsx`, `src/project/Timeline.tsx`, `src/project/TryIt.tsx`, `src/content/projects.ts`
- Test: `tests/e2e/project-pages.spec.ts`

**Interfaces:**
- Produces:
  - `webpSize(bytes: Uint8Array): { width: number; height: number } | null`, which reads the size from a WebP header (`VP8 `, `VP8L` or `VP8X`) and returns null for anything else;
  - `TryIt` renders `project.links` as a list after the demo.

- [ ] **Step 1: Write the failing tests.**
  - `webp-size.test.ts`:
    - for every `.webp` under `public/` (found with `fs.readdirSync(..., { recursive: true })`), `webpSize` equals `sharp(file).metadata()`'s width and height;
    - a PNG header and an empty buffer give null.
  - `project-pages.spec.ts`, for every project:
    - `section pictures carry their size and a small copy`: every `figure img` inside a section has `width` and `height` attributes whose ratio matches `naturalWidth / naturalHeight` within 1%. Where `<name>-900.webp` exists in `public/`, its `srcset` contains `-900.webp 900w`, and `sizes` is `(min-width: 768px) 50vw, 100vw`.
    - `every section picture has a caption`: each section `figure` has a non-empty `figcaption`.
    - `the hero title sits in a header`: the `h1` is inside a `header` element in `main`.
    - `"Jump to the demo" reaches Try it`: clicking `[data-testid="fact-try-it"]` puts `#try-it` within 2 px of the viewport top.
  - `halcyon-somatics lists its links in Try it`: a link named "Visit the live page" inside `#try-it` with `href` ending `/halcyon/`, prefixed under `BASE_PATH`.
- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/unit/webp-size.test.ts` and `PW_CHANNEL=chromium npx playwright test tests/e2e/project-pages.spec.ts --project=default`. Expected: FAIL. `webp-size.ts` isn't found, and the new page tests fail on the missing `width`, `srcset`, `header` and links list.
- [ ] **Step 3: Implement.**
  - **`SectionPicture`** reads the file at build time (it's already a Server Component), sets `width` and `height` from `webpSize`, and adds `srcSet` and `sizes` when the `-900` copy exists.
  - **`ProjectPage`:** fix the JSX indentation, wrap the hero's label, `h1` and headline in a `<header>`, and use the index as the React key for summary paragraphs.
  - **`Timeline`:** use the index as the key.
  - **`TryIt`:** render `project.links` as `<ul>` links after the demo. Apply `withBase` only to hrefs that start with `/`. Remove the hard-coded "Visit the live page" link, which now comes from the data.
  - **`projects.ts`:** the `pi-top` alt text says "white and red case", but the top view shows only white. Make it `The Raspberry Pi 5 in its white case, with the AI HAT+ on top`.
- [ ] **Step 4: Run the tests and see them pass.** Run: `npx vitest run tests/unit/webp-size.test.ts && npx tsc --noEmit && PW_CHANNEL=chromium npx playwright test tests/e2e/project-pages.spec.ts tests/e2e/site.spec.ts --project=default`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add src/lib/webp-size.ts tests/unit/webp-size.test.ts src/project/SectionPicture.tsx src/project/ProjectPage.tsx src/project/Timeline.tsx src/project/TryIt.tsx src/content/projects.ts tests/e2e/project-pages.spec.ts`. Then run the staged-files guard (Global Constraints) before `git commit`. Message: `feat: sized section pictures with small copies, a hero header and Try it links`.

### Task 3: The page-effect host, the HTML-in-canvas projects and Decrypt Reveal on the HALCYON terms

**Files:**
- Create: `src/demos/page-effect.tsx`, `src/content/halcyon-terms.ts`, `src/project/HalcyonTerms.tsx`, `src/demos/DecryptTerms.tsx`, `tests/unit/halcyon-terms.test.ts`, `tests/e2e/page-effects.spec.ts`
- Modify: `src/project/TryIt.tsx`, `playwright.config.ts`, `tests/e2e/html-in-canvas.spec.ts`

**Interfaces:**
- Produces:
```ts
// halcyon-terms.ts
export const TERMS_INTRO: string; // 'By reading this sentence you have accepted the Terms below. Halcyon thanks you for your continued compliance.'
export const TERMS: { num: string; text: string }[]; // the 12 items, §01 to §12, copied from public/halcyon/index.html
// page-effect.tsx (client)
export type PageEffectStatus = 'off' | 'waiting' | 'loading' | 'ready' | 'failed';
export function usePageEffect(ref: RefObject<HTMLElement | null>): { status: PageEffectStatus; setStatus(s: PageEffectStatus): void };
export function EffectBoundary(props: { name: string; fallback: ReactNode; onError(): void; children: ReactNode }): JSX.Element;
export function usePageLeaving(): RefObject<boolean>; // true from `pagehide` until `pageshow`; a load cut off while it is true reports nothing
export function releaseContext(box: HTMLElement | null): void; // captures every canvas in the box (call it on `ready` and in the host's unmount cleanup), then loses their WebGL2 contexts once detached; see "Contexts" above
// DecryptTerms.tsx (client)
export function DecryptTerms(props: { children: ReactNode }): JSX.Element;
```

- [ ] **Step 1: Confirm the forced-off flag.** `playwright.config.ts` already has the `html-in-canvas` project (flag `--enable-blink-features=CanvasDrawElement`, `testMatch: 'html-in-canvas.spec.ts'`, with a comment saying it is for this milestone), and `html-in-canvas.spec.ts` has one test that skips in every other project. Add a `no-html-in-canvas` project with `--disable-blink-features=CanvasDrawElement`, and a test in `html-in-canvas.spec.ts` that skips unless the project is `no-html-in-canvas`: `drawElementImage` is not a function. Run it.
  - If the flag doesn't remove the API, record that in the ledger and replace the project's flag with an init script that deletes `CanvasRenderingContext2D.prototype.drawElementImage` and `HTMLCanvasElement.prototype.requestPaint`.
  - Extend the existing comment above the projects: they exist so the page effects are tested with HTML-in-canvas on and off (spec §6.3, §9).
  - Both projects get `testMatch: ['html-in-canvas.spec.ts', 'page-effects.spec.ts']`. `default` has no `testMatch`, so it runs both specs too; a test that depends on the API's state branches on `testInfo.project.name`.
- [ ] **Step 2: Write the failing tests.**
  - `halcyon-terms.test.ts`: parse the `<ol class="terms__list">` items in `public/halcyon/index.html`, strip tags, and normalise whitespace. They equal `TERMS` (each `num` is the `terms__num` text). The intro equals `TERMS_INTRO`.
  - `page-effects.spec.ts`, which runs in `default`, `html-in-canvas` and `no-html-in-canvas`:
    - `the HALCYON terms are real text`: `[data-testid="halcyon-terms"]` holds a heading "Terms of installation" and a list of 12 items, §01 to §12, each matching `TERMS`.
    - `Decrypt Reveal mounts on the terms`: scroll the terms into view. `[data-testid="decrypt-host"]` reaches `data-page-effect="ready"`. In `html-in-canvas`, the host holds a `canvas`. In every project the list is visible (`toBeVisible()`), and there are no console errors.
    - `reduced motion leaves the terms plain`: `off`, no canvas in the host.
    - `without WebGL the terms stay plain`: an init script makes `getContext('webgl2')` return null. The host is `off`, and there are no console errors.
    - `a Canvas UI chunk that fails to load leaves the terms`, in a `test.describe` with `test.use({ strictNetwork: false })`: once the page has loaded and before scrolling, abort every further `**/_next/static/chunks/**` request (chunk names are hashed, and the effect is the only chunk the HALCYON page loads late). Scroll to the terms. The host becomes `failed`, the list is visible, and one `console.error` names the effect. (The aborted requests log their own errors; allow those.)
    - `a reload while the effect loads is silent` (the `pagehide` path): hold the chunk requests, scroll to the terms, then `page.reload()` (or `page.goto` the same URL). No `console.error` from the old page names the effect.
    - `leaving by "All projects" while the effect loads is silent` (the unmount path): hold the chunk requests, scroll to the terms, click "All projects", then let the requests go and wait 12 s on the home page (longer than the watchdog). No `console.error` appears on the home page.
- [ ] **Step 3: Run them and see them fail.** Run: `npx vitest run tests/unit/halcyon-terms.test.ts` and `PW_CHANNEL=chromium npx playwright test tests/e2e/page-effects.spec.ts tests/e2e/html-in-canvas.spec.ts`. Expected: FAIL. `halcyon-terms.ts` isn't found, and there's no `halcyon-terms` or `decrypt-host` on the page.
- [ ] **Step 4: Implement.**
  - **`page-effect.tsx`** follows "The page-effect host pattern" above.
  - **A host that can't report:** DecryptReveal, AsciiSweep and Peel take no `onLoad` or `onError`, and `createDecryptReveal`, `createAsciiSweep` and `createPeel` return null when the WebGL2 context fails, so a host could stay `loading`. Milestone 2 hit the same gap in `ParticleObject`. Before building the host, read how the three components behave when that happens and whether their children (the plain content) still render. If any path neither renders its children nor reports, `usePageEffect` marks a host `failed` after 10 s in `loading`, with one `console.error` and the plain content showing. Tasks 5 and 6 inherit it.
  - **`HalcyonTerms`** (server) renders a sub-section inside Try it, below the frame: an `h3` "Terms of installation", the intro paragraph and an `<ol>` of the terms, each with its `§NN` in mono. It wraps the list in `<DecryptTerms>`.
  - **`DecryptTerms`** renders Canvas UI's `DecryptReveal` around its children with `color: '#6fd6d2'`, `background: '#061012'` and `radius: 220`. Every other option keeps Canvas UI's default.
  - **`TryIt`** renders `HalcyonTerms` for `halcyon-frame`.
- [ ] **Step 5: Run the tests and see them pass.** Run: `npm test && npx tsc --noEmit && PW_CHANNEL=chromium npx playwright test tests/e2e/page-effects.spec.ts tests/e2e/html-in-canvas.spec.ts tests/e2e/project-pages.spec.ts tests/e2e/site.spec.ts tests/e2e/round-trip.spec.ts`. Expected: PASS in `default`, `html-in-canvas` and `no-html-in-canvas`, with axe clean on the HALCYON page.
- [ ] **Step 6: Commit.** `git add src/demos/page-effect.tsx src/content/halcyon-terms.ts src/project/HalcyonTerms.tsx src/demos/DecryptTerms.tsx src/project/TryIt.tsx playwright.config.ts tests/unit/halcyon-terms.test.ts tests/e2e/page-effects.spec.ts tests/e2e/html-in-canvas.spec.ts`. Then run the staged-files guard (Global Constraints) before `git commit`. Message: `feat: Decrypt Reveal on the HALCYON terms, tested with HTML-in-canvas on and off`.

### Task 4: The world runner and the light show

**Files:**
- Create: `src/demos/world-runner.ts`, `src/demos/WorldCanvas.tsx`, `src/demos/LightShow.tsx`, `src/project/CodePanel.tsx`, `src/lib/tier-param.ts`, `tests/unit/tier-param.test.ts`, `tests/unit/pico-layout.test.js`, `tools/lib/demo-stills.mjs`, `tests/unit/demo-stills.test.js`, `tests/unit/light-show-dispose.test.js`, `tests/e2e/demos.spec.ts`, and two generated stills: `public/projects/pico-light-show/demo-still.webp` and `public/projects/ascii-mirror/sweep-drawing.webp`
- Modify: `src/demos/light-show.js`, `src/project/TryIt.tsx`, `app/globals.css`, `src/stage/rest/pico.js`, `src/chapters/StageHost.tsx`, `tools/posters.mjs`, `package.json`

**Interfaces:**
- Consumes:
  - the world interface (`create(stage, options)` with `stage = { renderer, tier }`, `update`, `resize`, `dispose`, optional `bloom`; the worlds also have `restShape`, which the runner ignores);
  - the worlds: `src/stage/rest/pico.js` and `src/stage/rest/layers.js`, each a default export (`import('../stage/rest/pico.js')`);
  - `pickTier({ gpu, cores, width })`, `TIER_SETTINGS`, `bloomFor` (`src/lib/tier.js`), `createBloom()` (`src/stage/bloom.js`), `createComposite()` (`src/stage/composite.ts`) and `sharedPlayer()` (`src/lib/led/player.js`).
- Produces:
```ts
// world-runner.ts
export type WorldName = 'pico' | 'layers';
export interface WorldInput { progress: number; pointer: { x: number; y: number } }
export interface RunHandle { setInput(input: Partial<WorldInput>): void; dispose(): void }
export async function runWorld(opts: { canvas: HTMLCanvasElement; world: WorldName; options?: Record<string, unknown>; tier?: 'high' | 'mid' | 'low'; signal?: AbortSignal }): Promise<RunHandle>;
// WorldCanvas.tsx (client)
export function WorldCanvas(props: {
  world: WorldName; options?: Record<string, unknown>; still: { src: string; alt: string };
  input?: Partial<WorldInput>; className?: string;
}): JSX.Element; // writes data-demo = waiting | loading | ready | failed | no-webgl
// light-show.js
export function createLightShow(opts: { root: HTMLElement; codePanel: HTMLElement | null; reduced?: boolean }): { player; controls: HTMLElement; dispose(): void };
// CodePanel.tsx (server)
export function CodePanel(props: { id: string; file: string; caption: string }): JSX.Element; // <figure data-live data-testid="code-panel">, each line a <span class="code-line" data-line={n}>
```
- **`runWorld`:**
  - makes its own `WebGLRenderer` with DPR `min(devicePixelRatio, TIER_SETTINGS[tier].dprCap)`, and the tier from `tierParam(window.location.search)` (ruling M3-R7, below) when the URL has `?tier=high|mid|low`, otherwise from `pickTier({ gpu, cores: navigator.hardwareConcurrency || 4, width: window.innerWidth })` unless one is given in `opts.tier`, which wins over both. `gpu` is the context's `WEBGL_debug_renderer_info` `UNMASKED_RENDERER_WEBGL`, falling back to `RENDERER`, in a few lines of its own (`gpuName` in `stage.ts` isn't exported, and importing the stage would load it into the project page);
  - imports the world module dynamically, calls `create({ renderer, tier }, options)`, and applies bloom through `createBloom` and `bloomFor(tier, world.bloom)` when the world asks for it;
  - draws the worlds' colours with no colour conversion, the way the home page's rest scenes do (milestone 2 Task 10: the `pico` and `layers` worlds output pass-through colours, see their header comments; global colour management stays on). `rest-scenes.ts` does not set up a renderer for this: it draws each world into a `HalfFloatType` render target, blooms that target in place, and copies it to the canvas with `createComposite().draw(renderer, target.texture, 1)`, which clamps and copies without conversion. The runner does the same, in the same order (`setRenderTarget(target)`, `render(world.scene, world.camera)`, bloom, composite), so the strip and the layers match the home page and bloom has a target to work on. Check `renderer.extensions.has('EXT_color_buffer_float')` and fall back to `UnsignedByteType` without it (a milestone 2 deferred minor: the stage never checks);
  - calls the world's `update({ time, delta, progress, pointer, tier })` every frame, with `delta` clamped to 0.1 s and `time` the running total of those deltas, as `stage.ts` does, and the input defaulting to `{ progress: 1, pointer: { x: 0, y: 0 } }` (the rest pose milestone 2 uses for Pico) until `setInput` changes it;
  - resizes with a `ResizeObserver` on the canvas;
  - renders only while the canvas is on screen (`IntersectionObserver`) and the tab is visible;
  - throws if there's no WebGL2 context, or if `create` throws;
  - stops at once if `signal` aborts, even mid-load: it checks `signal.aborted` after each `await` (the module import, `create`), disposes whatever it has made, and rejects with an `AbortError` (`new DOMException('aborted', 'AbortError')`). This is the rule `StageHost` and `createStage` follow in milestone 2: a load that finishes after its component has gone must not leave a renderer, a loop or a context behind;
  - `dispose` stops the loop, disconnects the observers, calls the world's `dispose`, disposes the target, bloom and composite, and frees the context with `WEBGL_lose_context`.
- **`WorldCanvas`:** the still sits underneath; the `aria-hidden` canvas fades in over it once `ready`. Without WebGL2 it sets `no-webgl` and shows `<p data-testid="needs-webgl">This demo needs WebGL, so here's a still instead.</p>`. When `runWorld` throws, it sets `failed`, logs one `console.error`, and keeps the still. It stays silent, logging nothing and setting no status, when its own signal was aborted or `usePageLeaving()` is true (ruling M3-R10: an unmount, or a reload cutting off the load, isn't a failure; this is `StageHost`'s `if (signal.aborted) return`). On unmount it aborts the `AbortSignal` it passed to `runWorld` and calls `dispose` on the handle if it has one.
- **Every demo shows its subject centred (ruling M3-R4).** Both worlds lay themselves out for the home page's wide chapters (`pico.js` at aspect 1.2 or more, `layers.js` above 1.2: the strip and the print sit right of centre, and the print is scaled to 0.82). A demo box needs the subject in the middle, live and as a still, so:
  - **The `layout` option.** `pico.js` and `layers.js` accept `options.layout`: `'centred'` or `'auto'`, default `'auto'`, which is today's aspect rule, so the home page and its tests don't change. `'centred'` (ruling M3-R9) puts the subject's centre at the canvas centre in x and y at any aspect: x 0 and no lift (the narrow layouts' lifts, `pico.js`'s `halfH * 0.2` or `0.3` and `layers.js`'s `0.25`, don't apply), with the fit of the aspects 0.8 to 1.2 (layers: cap 1 and the 0.9 width fit). `'auto'` stays exactly today's rule. Each world exposes the rule as a pure function, `layoutFor(aspect, layout)`, returning the placement `resize` applies (`pico.js`: `{ x, y }` as fractions of the half-width and half-height; `layers.js`: `{ x, lift, cap, fit }`), so a unit test needs no renderer. The demo box takes the still's 4:3 aspect, so the live frame lines up with the still it fades in over: the Pico still is cropped to the strip's box in that frame, and DEAD TIRED's still is a screenshot of the live demo itself (ruling M3-R12), so it lines up by construction. `WorldCanvas` always passes `layout: 'centred'` in the world's options. Task 4 adds it to `pico.js` and Task 5 to `layers.js`.
  - **The stills.** The home posters stay as they are. The Pico demo's still and the ASCII Sweep's drawing are new, centred images made by tooling in Task 4 ("Demo stills", Step 4); the DEAD TIRED layers demo's still is made in Task 5 from the live demo (ruling M3-R12). Never by hand.

- [ ] **Step 1: Write the failing tests in `demos.spec.ts`,** on `/projects/pico-light-show/`:
  - `the light show plays and its chips switch effects`:
    - scroll to `#try-it`; `[data-testid="light-show"] [data-demo]` becomes `ready` (this can take a while under SwiftShader: set `test.setTimeout` as `effects.spec.ts` does);
    - click the chip named "Fire": it gets `aria-pressed="true"`, and the effect name in the code panel (`.lightshow__name`, which shows the effect's `name`, as the kept behaviour does) reads "fire";
    - within 2 s, one `.code-line.is-running` sits inside Fire's line range from `EFFECTS`.
  - `pause holds the strip`: press "Pause"; the button reads "Play", and the 20 dots' colours don't change over 500 ms.
  - `under reduced motion the strip waits for play`: the button reads "Play" on arrival, and the dots stay still for 500 ms. After pressing it they change.
  - `without WebGL there's a still and the controls still work`: `needs-webgl` is visible, and a chip still switches the effect name.
  - `the placeholder line is gone`: no page contains "The live demo arrives in milestone 3".
  - M3-R6, `leaving the page doesn't leave the home strip paused` (`test.setTimeout` as for the other SwiftShader tests; the home stage takes up to 60 s to go live there): on `/projects/pico-light-show/` press "Pause", click "All projects", and on `/` scroll to the Pico chapter. `data-pico="running"` is only the precondition: the home scene sets it whenever it draws, paused or not, so it can't prove the fix. Then assert the strip advances: sample the Pico index line's colour for 3 s, as `rest-scenes.spec.ts` does, and require at least two distinct values (the colour need not be non-accent: a frozen strip is a single value). The test fails without the `dispose` fix. A second, unit test (`tests/unit/light-show-dispose.test.js`, added to Task 4's Files and commit list) on `createLightShow` with a fake `doc` and the real `sharedPlayer`: a light show that paused the player resumes it on `dispose()`, and one created while the player was already paused (and never paused it) leaves it paused.
  - Review Focus 3: `leaving the page stops the light show`: under reduced motion (so the home page runs no stage or Lenis), an init script counts `requestAnimationFrame` calls. Press "Play", then click "All projects" (a client-side navigation). On `/`, without scrolling, at most 2 calls happen in the next second, and still at most 2 after the page fires `visibilitychange` hidden and then visible.
  - Unit tests, written first:
    - `tier-param.test.ts`: `tierParam('?tier=high')` is `'high'`, `'?x=1&tier=low'` is `'low'`, `'?tier=ultra'`, `'?tier='` and `''` are `undefined`.
    - `pico-layout.test.js`: `layoutFor(1.6, 'auto')` is today's wide layout (x 0.55, y 0), `layoutFor(1.0, 'auto')` has y 0.2 and `layoutFor(0.7, 'auto')` y 0.3 (today's lifted narrow layouts); `layoutFor(a, 'centred')` has x 0 and y 0 at aspects 1.6, 1.0 and 0.6; an omitted or unknown layout acts as `'auto'`.
    - `demo-stills.test.js`: `cropBox(box, { aspect, padding, width, height })` (see "Demo stills", ruling M3-R8) returns a box of the demo aspect centred on the subject box, each side of the subject box grown by 25% of its larger dimension; when the padded 4:3 box is bigger than the viewport it shrinks about the box centre and never moves. Tests: a small centred box gives a centred, padded crop; a box too big for the viewport gives a smaller crop with the same centre and aspect.
- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/unit/tier-param.test.ts tests/unit/pico-layout.test.js tests/unit/demo-stills.test.js tests/unit/light-show-dispose.test.js` and `PW_CHANNEL=chromium npx playwright test tests/e2e/demos.spec.ts --project=default`. Expected: FAIL. The new modules aren't found, there's no `light-show` element, and the placeholder line is still there.
- [ ] **Step 3: Port `light-show.js`.**
  - `createLightShow` takes `root` (where the controls go) and `codePanel` (the `figure[data-live]`) instead of looking up the Vite chapter.
  - Add `dispose()`, which cancels the frame loop, disconnects the `IntersectionObserver` and sets `onScreen` to false, removes the `visibilitychange` listener (without that, switching tabs away and back after leaving would restart the page loop on the next page), calls the unsubscribe that `player.subscribe(render)` returns (`light-show.js` drops it today; the player outlives the page, so every visit would leave a `render` writing into detached DOM), and removes the controls.
  - **`dispose` and the shared player (ruling M3-R6):** `sharedPlayer()` is one page-wide object, so a visitor who pauses the strip here would find the home strip paused after Back. `createLightShow` records whether it paused the player (`reduced` makes it pause on creation; the Pause button pauses it) and `dispose()` calls `player.play()` only if this light show was the one that paused it, never when the player was already paused before the page mounted.
  - **The layout option in `pico.js`:** add `options.layout` and a pure exported `layoutFor(aspect, layout)` as described under "Every demo shows its subject centred"; `resize` uses it. The home page's `rest-scenes.ts` passes no `layout`, so it keeps `'auto'`.
  - **`?tier=` (ruling M3-R7):** move the parser out of `src/chapters/StageHost.tsx` into `src/lib/tier-param.ts` as `tierParam(search: string): 'high' | 'mid' | 'low' | undefined`, and make `StageHost` call `tierParam(window.location.search)`. The stage's behaviour doesn't change (`tests/e2e/stage.spec.ts`'s `?tier=high` test stays green).
  - Keep its behaviour, labels and classes. Port its styles (`.lightshow*` and `.code-line.is-running`) from `git show c6cace0~1:src/styles/chapter.css` (lines 37–49 and the narrow-screen rules near line 79; `ui.css` at that commit holds neither) into `app/globals.css`, adjusted to the new tokens. The strip's `.lightshow__strip--intro` (the dot strip shown when there is no 3D strip) stays visible until the `WorldCanvas` is `ready`; its old rule keyed on `html.webgl .scene.is-live`, which doesn't exist here, so key it on `[data-demo="ready"]` instead.
- [ ] **Step 4: Build `CodePanel`, `LightShow` and the runner.**
  - **`CodePanel`** reads `public/projects/<id>/<file>` at build time and renders every line, in a scroll box at most 28 rem tall, with its caption.
  - **`LightShow`** (client) renders a `WorldCanvas` for `pico` with `still` = `projects/pico-light-show/demo-still.webp` (see "Demo stills") and alt "The 20-LED strip with a cyan and a magenta light running along it" (ruling M3-R5: the still shows the Twin comets effect; Oscar rewords it, if he wants, in milestone 4's read-through), then a slot for the controls. It takes the server-rendered `CodePanel` as `children` and passes the slot and the panel to `createLightShow`, with `reduced` from `matchMedia('(prefers-reduced-motion: reduce)')`.
  - **Demo stills (ruling M3-R4).** `tools/posters.mjs` gets a `--demo` mode, run with `npm run posters:demo` (a new `package.json` script: `npm run build && node tools/posters.mjs --demo`). `--demo` takes optional ids (`--demo dead-tired`) that filter what it renders; with none it renders only Task 4's two, `pico-light-show` and `ascii-mirror`, so a later run never re-renders them or the other way round. For each of `pico-light-show` and `ascii-mirror` (not `dead-tired`: ruling M3-R12 moves that still to Task 5) it opens the built site in still mode (`?still=<id>&tier=high`, as the home posters do) at a 1200×1200 viewport (aspect 1.0, where `pico.js`, `layers.js` and the stage's Pi layout all put the subject at x 0) with `deviceScaleFactor: 2`, waits for `data-still-ready`, reads the section's `data-shape-box` (`left,top,right,bottom` in CSS px, set by the stage), and crops the screenshot to a 4:3 box centred on it, each side of the subject box grown by 25% of its larger dimension, shrinking about the centre (never moving) if that box is bigger than the viewport (`cropBox(box, { aspect: 4 / 3, padding: 0.25, width: 1200, height: 1200 })` in `tools/lib/demo-stills.mjs`, pure and unit-tested). It writes the result through `sharp` as a 1200×900 WebP, quality 82, with no metadata, to `public/projects/pico-light-show/demo-still.webp` and `public/projects/ascii-mirror/sweep-drawing.webp`. The command and the framing rules stay documented in a comment at the top of `tools/posters.mjs`. Rendering the runner instead isn't an option: it has no ASCII world, and the layers world is centred only after Task 5. Never edit the images by hand. Then run `npm run check:media`: it must report no metadata. The home posters in `public/posters/` are not touched, and Task 6 uses the ASCII still.
  - **`TryIt`** renders `<LightShow><CodePanel id="pico-light-show" file="boot.py" caption="The boot.py the strip is running, line by line" /></LightShow>` for `light-show`.
- [ ] **Step 5: Run the tests and see them pass.** Run: `npm test && npx tsc --noEmit && PW_CHANNEL=chromium npx playwright test tests/e2e/demos.spec.ts tests/e2e/project-pages.spec.ts tests/e2e/site.spec.ts tests/e2e/round-trip.spec.ts tests/e2e/stage.spec.ts tests/e2e/rest-scenes.spec.ts --project=default` and `npm run check:media`. Expected: PASS.
- [ ] **Step 6: Commit.** `git add src/demos/world-runner.ts src/demos/WorldCanvas.tsx src/demos/LightShow.tsx src/project/CodePanel.tsx src/lib/tier-param.ts src/chapters/StageHost.tsx src/stage/rest/pico.js src/demos/light-show.js src/project/TryIt.tsx app/globals.css tools/lib/demo-stills.mjs tools/posters.mjs package.json public/projects/pico-light-show/demo-still.webp public/projects/ascii-mirror/sweep-drawing.webp tests/unit/tier-param.test.ts tests/unit/pico-layout.test.js tests/unit/demo-stills.test.js tests/unit/light-show-dispose.test.js tests/e2e/demos.spec.ts`. Then run the staged-files guard (Global Constraints) before `git commit`. Message: `feat: the light show on the Pico page, with the strip, chips and live code`.

### Task 5: DEAD TIRED: the layers demo, Peel and the skeleton toggle

**Files:**
- Create: `src/lib/layers-progress.ts`, `src/project/LayerStack.tsx`, `src/demos/LayersDemo.tsx`, `src/demos/PeelDesign.tsx`, `tests/unit/layers-progress.test.ts`
- Modify: `src/stage/rest/layers.js`, `src/project/TryIt.tsx`, `tools/posters.mjs`, `tests/e2e/demos.spec.ts`, `tests/e2e/page-effects.spec.ts`
- Create (more): `tests/unit/layers-layout.test.js`, and the generated still `public/projects/dead-tired/demo-still.webp`

**Interfaces:**
- Consumes `WorldCanvas`, `usePageEffect`, `EffectBoundary`, `usePageLeaving` and `parseLayerManifest` (`src/lib/layer-manifest.js`).
- Produces:
```ts
// layers-progress.ts. layers.js lies flat from progress 0.7. Both constants repeat `FLAT` and `POINTER_SPREAD` in
// `src/stage/rest-scenes.ts` (and `FLAT` in `src/stage/rest/layers.js`), which don't export them: keep the three in step, and say so in a comment.
export const FLAT = 0.7;
export const POINTER_SPREAD = 0.4;
export function layersProgress(centreOffset: number, pointerDistance: number): number;
// FLAT * (1 - min(1, |centreOffset|)) * (1 - POINTER_SPREAD * min(1, pointerDistance))
// centreOffset: (demo centre - viewport centre) / viewport height
// LayerStack.tsx (server)
export function LayerStack(props: { only?: string[]; className?: string }): JSX.Element;
// PeelDesign.tsx (client)
export function PeelDesign(props: { design: ReactNode; skeleton: ReactNode }): JSX.Element;
```
- **`LayerStack`** reads `public/projects/dead-tired/layers/layers.json` at build time through `parseLayerManifest`. It renders a box with `aspect-ratio: width / height`, and every layer positioned absolutely in percentages of the manifest's size: fill layers as `div`s with their background, image layers as `<img>` with `withBase`. `only` keeps the named layers (by manifest `name`) and drops the rest. The full stack has `role="img"` and the label "The finished DEAD TIRED design"; the skeleton stack has "The skeleton layer on its own".

- [ ] **Step 1: Write the failing tests.**
  - `layers-layout.test.js`: `layers.js` exports a pure `layoutFor(aspect, layout)` like `pico.js`'s (ruling M3-R4). `layoutFor(1.6, 'auto')` is the wide layout (print scaled to 0.82, pushed right); `layoutFor(a, 'centred')` has x 0, lift 0, cap 1 and the 0.9 fit at aspects 1.6, 1.0 and 0.6 (ruling M3-R9); `layoutFor(0.7, 'auto')` is today's lifted layout (lift 0.25, fit 0.74); an omitted or unknown layout acts as `'auto'`. `resize` uses it, and `rest-scenes.ts` passes no `layout`.
  - `layers-progress.test.ts`:
    - `(0, 0)` is 0.7;
    - `(1, 0)` and `(-1.5, 0)` are 0;
    - `(0, 1)` is `0.7 * 0.6`;
    - it never goes below 0 or above 0.7.
  - `demos.spec.ts`, on `/projects/dead-tired/`:
    - `the layers demo comes apart and back together` (ruling M3-R2: `data-progress` is on `[data-testid="layers-demo"]` itself, and `[data-demo]` on `WorldCanvas`'s element inside it): `[data-testid="layers-demo"] [data-demo]` becomes `ready`. With the demo centred and the mouse at its centre, `[data-testid="layers-demo"]`'s `data-progress` is within 0.05 of 0.7. With the demo's top at 85% of the viewport height, it's below 0.35.
    - `under reduced motion the layers wait for play`: `data-progress` stays at 0.7 while scrolling, and "Play" has `aria-pressed="false"`. After pressing it, `aria-pressed` is true and the progress follows the scroll.
    - `without WebGL the layers show a still`: `needs-webgl` is visible.
    - Review Focus 4: `a missing manifest leaves the still`, in a `test.describe` with `test.use({ strictNetwork: false })`: route `layers.json` to a 404. `data-demo` becomes `failed`, the still is visible, and the skeleton toggle still works.
    - Review Focus 3: `leaving while the layers load leaves nothing running`: hold the `layers.json` request, click "All projects", then release it. There is no `console.error` and no uncaught error, and the home page's title shows.
  - `page-effects.spec.ts`, in all three projects:
    - Review Focus 2: `the skeleton toggle works in every browser`:
      - the button named "Show the skeleton" has `aria-pressed="false"`;
      - clicking it sets `true`, and after 600 ms `[data-testid="skeleton-view"]` has opacity 1 and `[data-testid="design-view"]` opacity 0;
      - focusing it and pressing Space sets it back to `false`;
      - a tap (`hasTouch` context) toggles it too.
    - `Peel mounts on the design`: `[data-testid="peel-host"]` reaches `ready`. In `html-in-canvas` it holds a canvas. In `no-html-in-canvas` the design is visible.
    - `reduced motion leaves the design plain`: `peel-host` is `off`, and the toggle still works.
- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/unit/layers-progress.test.ts tests/unit/layers-layout.test.js` and `PW_CHANNEL=chromium npx playwright test tests/e2e/demos.spec.ts tests/e2e/page-effects.spec.ts`. Expected: FAIL. `layers-progress.ts` isn't found, `layers.js` has no `layoutFor`, and there's no `layers-demo`, `peel-host` or skeleton toggle.
- [ ] **Step 3: Implement.**
  - **`LayersDemo`** (client) renders a `WorldCanvas` for `layers` with options `{ manifest: withBase('/projects/dead-tired/layers/layers.json'), background: '#121111', palette: ['#bca775', '#8c1f25'], progress: 0.7 }` (`progress: 0.7` is `FLAT`: the world starts the stack flat and face-on, in the same pose as the demo still, instead of turned by 0.6 rad and easing in; `rest-scenes.ts` passes the same starting pose on the home page) and `projects/dead-tired/demo-still.webp` (made in Step 4 from the live demo, not the home poster; its alt is "The finished DEAD TIRED design", already quoted for `LayerStack`, if the rendered still shows the print assembled, and if it shows the layers apart the implementer reports it and the controller rules; ruling M3-R11, flagged for Oscar's milestone 4 read-through) as its still. `WorldCanvas` adds `layout: 'centred'` itself. It feeds `progress` from `layersProgress` on scroll and `pointermove` (pointer distance from the demo's centre, normalised by half its size, eased with `damp(0.08, delta)`), and writes `data-progress` rounded to 2 places on its root, `<div data-testid="layers-demo" data-progress=…>`, with `WorldCanvas`'s `[data-demo]` element inside it (ruling M3-R2). The section gets `touch-action: pan-y pinch-zoom` (milestone 2 ruling R12: plain `pan-y` would block pinch-zoom).
    - Under reduced motion it holds 0.7 until a "Play" button (`aria-pressed`) is pressed. The button only appears under reduced motion.
  - **`PeelDesign`** (client): two stacked views in one box. `design-view` holds Canvas UI's `Peel` around `design`, with `under` = `skeleton` and `side: 'right'`, in the page-effect host pattern. `skeleton-view` holds `skeleton` alone.
    - The toggle is `<button type="button" aria-pressed>` with the fixed label "Show the skeleton". Pressed, it crossfades over 400 ms: `design-view` to opacity 0 (and `inert`), `skeleton-view` to 1. Peel stays mounted while hidden.
  - **`TryIt`** renders, for `layers`: the `LayersDemo`, then `<PeelDesign design={<LayerStack />} skeleton={<LayerStack only={['SHIRT', 'SKELETON']} />} />`. Those are the exact `name`s in `layers.json`.
- [ ] **Step 4: Make the demo still from the live demo (ruling M3-R12).** The crop route can't frame this print (at a 1200×1200 viewport it is about 76% of the viewport height, so a 4:3 crop shrinks to 1200×900, the largest 4:3 box, and shows it about 1.33× larger than the live 4:3 frame). So `tools/posters.mjs --demo` gains a `dead-tired` step, run on its own with `npm run build && PW_CHANNEL=chromium node tools/posters.mjs --demo dead-tired` (`npm run posters:demo` doesn't run it, so Task 4's two stills aren't re-rendered): it opens the built `/projects/dead-tired/` at 1440×900, `deviceScaleFactor: 2`, `?tier=high`, scrolls `[data-testid="layers-demo"]` to the middle of the viewport and moves the mouse to its centre, waits for `[data-demo="ready"]`, for the canvas's fade to finish (opacity 1), for the root's `data-progress` to be at least 0.68 (the print assembled) and then for 30 `requestAnimationFrame` frames more (a backstop: the stack starts flat through `progress: 0.7`, but the pointer easing and the fade can still be moving it), then cuts `[data-testid="layers-demo"] [data-demo]` (the 4:3 box, not the root) from a viewport screenshot by its rect in device px (ruling M3-R20(1): an element screenshot rounds its clip out to whole CSS px, so a box at a half-pixel scroll position gains a row), asserts the cut's width/height is 4:3 (within 1 px), and writes it through `sharp` as a 1200×900 WebP, quality 82, no metadata, to `public/projects/dead-tired/demo-still.webp`. The first run happens before that file exists, so the `<img>` under the canvas 404s; the canvas is opaque over it, and the tool doesn't use `strictNetwork`. Look at the still: if it shows the print assembled, M3-R11's alt stands; if not, report it. Run `npm run check:media`, then rebuild so the page serves the new file.
- [ ] **Step 5: Run the tests and see them pass.** Run: `npm test && npx tsc --noEmit && PW_CHANNEL=chromium npx playwright test tests/e2e/demos.spec.ts tests/e2e/page-effects.spec.ts tests/e2e/project-pages.spec.ts tests/e2e/round-trip.spec.ts tests/e2e/rest-scenes.spec.ts`. Expected: PASS in all three projects, with axe clean on the DEAD TIRED page with the toggle pressed and not.
- [ ] **Step 6: Commit.** `git add src/stage/rest/layers.js tools/posters.mjs public/projects/dead-tired/demo-still.webp tests/unit/layers-layout.test.js src/lib/layers-progress.ts src/project/LayerStack.tsx src/demos/LayersDemo.tsx src/demos/PeelDesign.tsx src/project/TryIt.tsx tests/unit/layers-progress.test.ts tests/e2e/demos.spec.ts tests/e2e/page-effects.spec.ts`. Then run the staged-files guard (Global Constraints) before `git commit`. Message: `feat: DEAD TIRED's layers demo, Peel on the design and a skeleton toggle that works everywhere`.

### Task 6: ASCII Mirror: ASCII Sweep and the model viewer

**Files:**
- Create: `src/demos/SweepPanels.tsx`, `src/demos/ModelViewer.tsx`
- Modify: `src/demos/model-viewer.js`, `src/project/TryIt.tsx`, `app/globals.css`, `tests/e2e/demos.spec.ts`, `tests/e2e/page-effects.spec.ts`

**Interfaces:**
- Produces:
```ts
// model-viewer.js (today: createModelViewers({ doc, reduced }), which queries `.media--model[data-model]` in the document)
export function createModelViewer(figure: HTMLElement, opts?: { reduced?: boolean }): { highlight(id: string | null): void; dispose(): void };
// SweepPanels.tsx (client)
export function SweepPanels(props: { drawing: { src: string; alt: string }; photo: { src: string; alt: string } }): JSX.Element;
// ModelViewer.tsx (client)
export function ModelViewer(props: { model: string; poster: { src: string; alt: string }; caption: string }): JSX.Element;
```

- [ ] **Step 1: Write the failing tests.**
  - `page-effects.spec.ts`, in all three projects, on `/projects/ascii-mirror/`:
    - `ASCII Sweep swaps the drawing and the photo`: `[data-testid="sweep-host"]` reaches `ready` and `data-index="0"`. The button "Show the photo" sets `data-index="1"` and becomes "Show the drawing". In `html-in-canvas`, the host holds a canvas.
    - `reduced motion shows both pictures plainly`: `off`, two `figure`s with the drawing and the photo, each with alt text and a caption, and no button.
  - `demos.spec.ts`:
    - `the model viewer turns and highlights parts`:
      - the figure gets the `is-ready` class;
      - the parts list has 7 buttons, labelled from `PARTS`;
      - clicking "Camera Module 3" sets the figure's `data-highlight="camera"`;
      - a 200 px drag across the canvas changes a screenshot of it.
    - `without WebGL the poster and the parts list stay` (ruling M3-R1): the poster is visible, `needs-webgl` is visible, and clicking a part still sets `data-highlight`.
    - Review Focus 4: `a missing model leaves the poster`, in a `test.describe` with `test.use({ strictNetwork: false })`: route `pi-assembly.glb` to a 404. The poster stays, there is no uncaught error, and the list works.
- [ ] **Step 2: Run them and see them fail.** Run: `PW_CHANNEL=chromium npx playwright test tests/e2e/demos.spec.ts tests/e2e/page-effects.spec.ts`. Expected: FAIL. There's no `sweep-host` and no model figure on the ASCII Mirror page.
- [ ] **Step 3: Implement.**
  - **`model-viewer.js`:** `createModelViewer` handles one figure, extracted from `createModelViewers`, with a new `dispose()` that stops the loop, disconnects the observers, disposes the renderer and frees the context. Port the `.model__*` and `.media--model` styles from `git show c6cace0~1:src/styles/chapter.css` (lines 62–71; `ui.css` at that commit has none).
    - It sets `THREE.ColorManagement.enabled = false` (line 102), and that flag is global to the page's three.js. It would still be off after a client-side navigation back to the home page, where Canvas UI's Chrome and ASCII objects expect it on (nothing else in `src` or `tools` sets it). `createModelViewer` saves the flag's value before it sets it and restores it in `dispose()`. Add a test: after leaving the page, `ColorManagement.enabled` is back to what it was (read it through the page's own three module, or assert the home page's ASCII Object effect still lands where `effects.spec.ts` expects).
    - It loads `figure.dataset.model` through `GLTFLoader` with the meshopt decoder, which is bundled (no outside request). The model is the meshopt `pi-assembly.glb` (see "Models" in Global Constraints).
  - **`ModelViewer`** (client) renders `<figure data-model={withBase(model)}>` with the poster `<img>` and caption, and calls `createModelViewer` in an effect. Without WebGL2 it renders `<p data-testid="needs-webgl">This demo needs WebGL, so here's a still instead.</p>` beside the poster and the parts list (ruling M3-R1: spec §8.2 names the model viewer among the demos that show the note).
  - **`SweepPanels`** (client), in the page-effect host pattern (AsciiSweep's panels are `position: absolute; inset: 0`, so the host box needs its own height, for example an `aspect-ratio` from the pictures' size): Canvas UI's `AsciiSweep` with `children` = the drawing, `alternate` = the photo, `index` from state, `directional: true`, `color: '#8dff9e'` and `background: '#050a07'`.
    - Once it's `ready` and at least 60% in view, it sweeps to the photo once by itself after 1.5 s. After that only the button sweeps.
    - The button's label names the action: "Show the photo" or "Show the drawing".
    - When `off`, it renders the two pictures as two captioned figures, side by side on wide screens.
  - **Pictures:** the drawing is `projects/ascii-mirror/sweep-drawing.webp`, Task 4's centred still of the ASCII Mirror's 3/4-posed Pi (milestone 2 R18), not the home poster `posters/ascii-mirror.webp` (alt "The Pi 5 build drawn in coloured ASCII characters", caption "The build as ASCII, the way the home page draws it"). Its 4:3 shape sets the Sweep box's `aspect-ratio`. The photo is `projects/ascii-mirror/pi-side.webp`. Look at `pi-side.webp` and write its alt text from what it shows, plain and short, and the caption "The real build, from the side".
  - **`TryIt`**, for `ascii-mirror`: `SweepPanels`, then `ModelViewer` with `model: '/projects/ascii-mirror/pi-assembly.glb'`, the `model-poster.webp` poster (alt "A 3D model of the Pi 5 build: the case, the Pi, the AI HAT+, the printed mount and the camera") and the caption "Drag to turn it. Pick a part to light it up."
- [ ] **Step 4: Run the tests and see them pass.** Run: `npm test && npx tsc --noEmit && PW_CHANNEL=chromium npx playwright test tests/e2e/demos.spec.ts tests/e2e/page-effects.spec.ts tests/e2e/project-pages.spec.ts tests/e2e/site.spec.ts tests/e2e/round-trip.spec.ts`. Expected: PASS, with no outside requests (the meshopt decoder is bundled).
- [ ] **Step 5: Commit.** `git add src/demos/SweepPanels.tsx src/demos/ModelViewer.tsx src/demos/model-viewer.js src/project/TryIt.tsx app/globals.css tests/e2e/demos.spec.ts tests/e2e/page-effects.spec.ts`. Then run the staged-files guard (Global Constraints) before `git commit`. Message: `feat: ASCII Sweep between the drawing and the photo, and the 3D model viewer`.

### Task 7: The webcam mirror

**Files:**
- Create: `src/demos/Mirror.tsx`, `tests/e2e/mirror.spec.ts`
- Modify: `src/demos/mirror.js`, `src/lib/camera.js`, `tests/unit/camera.test.js`, `src/project/TryIt.tsx`, `app/globals.css`

**Interfaces:**
- Consumes `asciiRows`, `gridFor` (`src/lib/ascii.js`), `CAMERA_CONSTRAINTS` and `cameraProblem` (`src/lib/camera.js`).
- Produces `createMirror(opts: { root: HTMLElement; canvas: HTMLCanvasElement }): { start(): Promise<void>; stop(): void; dispose(): void }`.

- [ ] **Step 1: Write the failing tests.**
  - `camera.test.js`: `cameraProblem` returns exactly these, with no mention of the model:
    - `NotAllowedError` and `SecurityError`: "Camera access was blocked. You can allow the camera for this site in your browser and try again."
    - `NotFoundError` and `OverconstrainedError`: "No camera was found."
    - `NotReadableError` and `AbortError`: "The camera is busy in another app."
    - anything else: "The camera isn’t available in this browser."
  - `mirror.spec.ts` replaces `getUserMedia` in an init script with a stub that records its constraints and returns a `captureStream()` of a moving test canvas, and counts the tracks it has stopped:
    - Review Focus 5: `the camera is asked for only after a click, for video only`: before clicking "Try the mirror" the stub was never called. After clicking, it was called once with `audio: false`.
    - `the mirror draws the camera as ASCII and stops`: after the click, "Camera on" and "Stop" are visible, and within 3 s the mirror canvas holds pixels other than its background. Pressing Stop hides "Camera on", and every track is stopped.
    - `a blocked camera says so`: the stub rejects with `NotAllowedError`. A `role="status"` element shows the blocked message, and no "Camera on" appears.
    - `the mirror stops when its controls leave the screen`: start it, scroll to the top of the page, and every track is stopped.
    - Review Focus 3: `leaving the page stops the camera`: start it, click "All projects", and every track is stopped. `tests/e2e/round-trip.spec.ts` stays green (Step 4 runs it).
- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/unit/camera.test.js` and `PW_CHANNEL=chromium npx playwright test tests/e2e/mirror.spec.ts --project=default`. Expected: FAIL. The messages still mention the model, and there's no "Try the mirror" on the page.
- [ ] **Step 3: Implement.**
  - **`mirror.js`:** `createMirror` takes `root` (for the controls) and `canvas` (where the ASCII is drawn) instead of the Vite chapter. It always draws through `asciiRows` into its own canvas, in JetBrains Mono, with the ink and paper colours from `src/lib/ascii.js`. Add `dispose()`, which stops the camera and removes the listeners. Keep the stop rules: Stop, controls off screen, track ended, tab hidden, page hide. Port the `.mirror*` styles from `git show c6cace0~1:src/styles/chapter.css` (lines 50–59; `.mirror__ascii`, line 60, drew over the old chapter's poster and isn't needed: the canvas is its own element).
  - **`camera.js`:** the messages above. Remove the shared `mirror` slot and its stale comment if nothing reads it any more (the `ascii` world that read it isn't ported).
  - **`Mirror`** (client) renders the controls slot, the `aria-hidden` canvas and a `role="status"` line for messages, then calls `createMirror`.
  - **`TryIt`**, for `ascii-mirror`, adds `Mirror` after the model viewer, under an `h3` "Try the mirror" and the line "It runs in your browser. Nothing is recorded or sent anywhere."
- [ ] **Step 4: Run the tests and see them pass.** Run: `npm test && npx tsc --noEmit && PW_CHANNEL=chromium npx playwright test tests/e2e/mirror.spec.ts tests/e2e/demos.spec.ts tests/e2e/project-pages.spec.ts tests/e2e/round-trip.spec.ts --project=default`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add src/demos/Mirror.tsx src/demos/mirror.js src/lib/camera.js tests/unit/camera.test.js src/project/TryIt.tsx app/globals.css tests/e2e/mirror.spec.ts`. Then run the staged-files guard (Global Constraints) before `git commit`. Message: `feat: the webcam mirror on the ASCII Mirror page, drawn as ASCII in its own canvas`.

### Task 8: Milestone 3 gate

**Files:**
- Modify: `tools/screens.mjs` (from milestone 2), `tests/e2e/budget.spec.ts` (from milestone 2), and anything the gate finds.

- [ ] **Step 1: Extend the checks to the project pages.**
  - `budget.spec.ts`: `initial JavaScript is under 250 KB gzipped on every project page`, under reduced motion, measured the same way as the home page with the file's `recordScripts` and `total`, and with the same assertion that no script carries three.js (`THREE_MARKER`: milestone 2's rule that three.js loads only after first paint). The demos and effects load later, so they don't count. Add a second test: three.js is absent before `load` on a project page too, and a demo's own chunk loads only once it nears the screen.
  - `project-pages.spec.ts`: `no horizontal overflow at 375 px with the demos loaded`, and axe on every project page after scrolling through Try it.
  - `tools/screens.mjs` also shoots every project page, top and Try it, into `screens/m3/<width>x<height>/<name>.png` at 1440×900 and 375×812. The tool today shoots the home page only, into `screens/m2/`, with `?tier=high`; extend it with the same `launch`, `serveDir`, `until`, `settle` and `PHONES` it uses (one output folder per milestone, arguments naming sizes and shots as it does now) instead of writing a second tool. Project pages have no stage, so its home-only waits (`atRest`, `data-rest`, `data-stage-alpha`) don't apply there.
- [ ] **Step 2: Look at the screenshots.** Fix anything plainly broken, such as overlap, overflow or a demo that never left its still. The full design pass is milestone 4.
- [ ] **Step 3: Run the full gate.** Everything must pass.
  - `npm run check`, `npm run check:media`, `npm test`, `npx tsc --noEmit`, `npm run build`, `PW_CHANNEL=chromium npx playwright test`;
  - `BASE_PATH=/portfolio npm run build && npm run check:base && BASE_PATH=/portfolio PW_CHANNEL=chromium npx playwright test`;
  - `npm run check:history`.
- [ ] **Step 4: Commit** any fixes: `fix: milestone 3 gate`.
- [ ] **Step 5: Hand over.** The controller runs the whole-branch review for milestone 3, pushes `nextjs-rebuild` after `npm run check:history`, and tells Oscar the project pages are ready to look at whenever he likes. Then milestone 4 starts.

## Not in this plan

- **The design pass at four sizes, the performance and accessibility bars, the copy read-through and the real-phone check:** milestone 4.
- **The cleaned Pi photos** (spec §10.3) were already published in milestone 1 (`pi-top`, `pi-side`, `pi-camera`, with `-900` copies). This plan only uses them and fixes the `pi-top` alt text.
- **Checking the HTML-in-canvas path in a real Chrome 157 by eye:** milestone 4, if a desktop Chrome 157 is at hand.
