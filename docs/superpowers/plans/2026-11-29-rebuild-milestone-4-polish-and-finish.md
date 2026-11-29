# Rebuild milestone 4: polish and finish — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the whole rebuilt site up to the spec's quality bars, get Oscar's read-through of every line of copy and his real-phone check, rewrite the README and CLAUDE.md, and merge `nextjs-rebuild` into `main`.

**Architecture:** No new features. This milestone measures and fixes: a sweep of the deferred minors, head tags and CI hardening, performance and accessibility checks with tests that pin them, a design pass across every page, and docs that describe the Next.js site. Two steps can only be done by Oscar (the copy read-through and the phone check). The build pauses for them and nowhere else.

**Tech stack:** as milestone 3. Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.5, three 0.185.0, Vitest 3.2.4, Playwright 1.61.1, axe-core 4.14.0.

**Spec:** `docs/superpowers/specs/2026-11-27-nextjs-rebuild-design.md`, mainly §5.2, §8, §9 and §10.4. Also read the milestone 4 items in `docs/superpowers/plans/2026-11-28-rebuild-milestone-1-followups.md`, and the deferred minors in the milestone 2 and 3 ledgers under `.superpowers/sdd/`.

**Base:** branch `nextjs-rebuild`, at the end of milestone 3.

**Written ahead (29 Nov 2026),** with the milestone 3 plan, so the build runs start to finish. Task 1 checks it against what milestones 2 and 3 actually produced.

## Global Constraints

- Every Global Constraint in the milestone 3 plan applies here too: privacy, commits and the trailer, never-commit paths, no third-party requests, Canvas UI untouched, Next.js docs first, `withBase`, no new packages, the Impeccable hook, the Pi machine notes (`PW_CHANNEL=chromium`, bash), and the reduced-motion and no-WebGL rules.
- **`CLAUDE.md` may change now,** in Task 8 only.
- **Pushing:** the controller pushes `nextjs-rebuild` after each gate, once `npm run check:history` passes. **Merging into `main` needs Oscar's explicit sign-off** in this session, after his read-through and phone check. Enabling GitHub Pages or running the deploy job is out of scope (spec §11).
- **Copy:** Oscar's edits from Task 7 are final. Don't reword his lines afterwards.
- **Quality bars (spec §8), verbatim:**
  - "Text is visible within 2 s on a mid-range phone over 4G. Posters paint first."
  - "Initial JS is under 250 KB gzipped, excluding three.js, the stage and the effects, which load after first paint."
  - "60 fps on a typical laptop and at least 30 fps on a mid-range phone, including during a hand-off. Check with `?fps`."
  - "Text contrast meets WCAG AA on its background, including text over posters and effects."
  - "Focus styles are visible. The menu and the skeleton toggle are keyboard operable."
  - "A proper phone layout for every chapter at 375×812 … Also check 812×375."

## Review Focus

1. **Someone keyboard-only must see where focus is on every page, over every background,** including over a live effect or poster. Pinned in Task 5 (a visible focus ring on every focusable element, measured).
2. **A slow phone connection must still show text first.** Text must not wait for fonts, posters or JavaScript. Pinned in Task 4 (throttled first-contentful-paint test).
3. **The site served under `/portfolio/` must have no broken icon, poster or asset.** The new head tags and favicon are exactly the kind of URL `next/metadata` may not prefix. Pinned in Task 2.
4. **Docs that name a command must name one that exists.** A future session follows CLAUDE.md literally. Pinned in Task 8.
5. **The merge must not publish anything private.** `main` is public, and the merge brings every rebuild commit onto it. Pinned in Task 9 (`check:history` and the privacy test right before the merge).

---

### Task 1: Refresh this plan, and gather the minors

**Files:**
- Modify: this plan.

- [ ] **Step 1: Read what milestones 2 and 3 produced.** Both ledgers' final entries and deferred minors, `git log --oneline` since the milestone 2 base, and the current `tools/screens.mjs`, `tests/e2e/budget.spec.ts`, `tests/e2e/contrast.spec.ts`, `src/stage/fps.js` and `.github/workflows/deploy.yml`.
- [ ] **Step 2: Fix the plan inline** where names, files or tests changed.
- [ ] **Step 3: Write the minor sweep list.** Add a section "Minor sweep list" at the end of this plan, with every deferred minor from both ledgers that is still open, one line each: the finding, its file, and either "fix in Task 3" or "leave, because …". Drop the ones a later task already covers.
  - Leave a minor only if fixing it would break the spec or cost more than it's worth. "Not important" isn't enough on its own.
- [ ] **Step 4: Commit:** `docs: refresh the milestone 4 plan and list the open minors`.

### Task 2: Head tags, favicon, CI hardening and small tool fixes

**Files:**
- Create: `public/favicon.svg`
- Modify: `app/layout.tsx`, `app/projects/[id]/page.tsx`, `.github/workflows/deploy.yml`, `tools/lib/static-server.mjs`, `tools/lib/canvasui.mjs`, `tools/publish-model.mjs`
- Test: `tests/unit/workflow.test.js`, `tests/unit/static-server.test.js`, `tests/unit/canvasui.test.js`, `tests/e2e/site.spec.ts`

- [ ] **Step 1: Write the failing tests.**
  - `site.spec.ts`, Review Focus 3, for `/` and every project page:
    - `<meta name="description">` is non-empty. On `/` it's "Projects I built with Claude Code, and who did what." (new copy; Oscar dropped a similar line from the opening, so the copy sheet in Task 7 flags it). On a project page it's that project's hook.
    - `<meta name="theme-color">` is `#050607` (the site's `--bg`) on `/`, and the project's `colour.tint` on its page.
    - `<link rel="icon">` points at `favicon.svg` with the base path, and requesting it returns 200 (the test already runs under `BASE_PATH` in the gate).
  - `workflow.test.js`:
    - the workflow-level `permissions` is only `contents: read`;
    - the `deploy` job has `pages: write` and `id-token: write`, its own `concurrency` group `pages` with `cancel-in-progress: false`, and `if: github.event_name == 'workflow_dispatch'`;
    - the build job's env sets `NEXT_TELEMETRY_DISABLED`.
  - `static-server.test.js`: a request for `//evil.example/x` redirects to a `Location` that starts with a single `/`.
  - `canvasui.test.js`: `fetchItem` passes an `AbortSignal` to `fetch` (spy on the call's options).
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
  - **`favicon.svg`:** a 32×32 SVG of the site's signature, four short horizontal lines stacked, each in one project's accent (`#6fd6d2`, `#8dff9e`, `#ff9ad8`, `#c9b27a`) on the site background. No text.
  - **Metadata:** `app/layout.tsx` exports the description, the theme colour (`viewport.themeColor`) and `icons: { icon: withBase('/favicon.svg') }`. `generateMetadata` on project pages sets the hook and the tint. If Next prefixes the icon itself under `basePath`, drop `withBase` so it isn't prefixed twice; the test decides.
  - **Workflow:** move `pages: write` and `id-token: write` onto the `deploy` job, and give it `concurrency: { group: pages, cancel-in-progress: false }`.
  - **Static server:** collapse leading slashes in redirect `Location`s.
  - **Canvas UI fetch:** `fetch(url, { signal: AbortSignal.timeout(20_000) })`.
  - **`publish-model.mjs`:** its header comment says it writes both the meshopt `pi-assembly.glb` and the Draco `pi-assembly-draco.glb`, and why (spec §7.3).
- [ ] **Step 4: Prefetch re-test.** Turn `prefetch` back on for the project links in a scratch change, build, and run `project-pages.spec.ts` and `site.spec.ts` (bad responses fail them).
  - If there are no 404s on Next 16.4.6 any more, keep prefetch on and commit it with the rest.
  - If there are, revert it, and note in the ledger that prefetch stays off on 16.4.6. Task 8 records it in CLAUDE.md.
- [ ] **Step 5: Run the tests and see them pass,** plus `BASE_PATH=/portfolio npm run build && npm run check:base`.
- [ ] **Step 6: Commit:** `feat: head tags and favicon under the base path; deploy permissions on the deploy job; tool fixes`.

### Task 3: The minor sweep

**Files:** whatever the "Minor sweep list" names.

- [ ] **Step 1:** For each item marked "fix in Task 3", write a failing test first wherever the minor is behaviour (not wording or indentation), then fix it. Group commits by area (home page, project pages, stage, tools), one commit per area.
- [ ] **Step 2:** Run `npm test`, `npx tsc --noEmit` and the Playwright specs for each touched area. All pass.
- [ ] **Step 3:** In the plan's list, mark each item done with its commit, or explain why it was left after all.
- [ ] **Step 4: Commits:** `fix: <area> minors from milestones 2 and 3`.

### Task 4: The performance bar

**Files:**
- Create: `tests/e2e/perf.spec.ts`, `tools/fps-probe.mjs`
- Modify: `src/stage/fps.js` (expose the number), `tests/e2e/budget.spec.ts` (if Task 1 found a gap)

**Interfaces:** `createFpsMeter` also writes the rounded rate to `data-fps` on its element.

- [ ] **Step 1: Write `perf.spec.ts`.**
  - Review Focus 2: `text shows within 2 s on a throttled phone`, for `/` and every project page, at 375×812. Use CDP `Network.emulateNetworkConditions` (latency 150 ms, download 1.6 Mbit/s, upload 750 kbit/s) and `Emulation.setCPUThrottlingRate` at 4. `first-contentful-paint` from `performance.getEntriesByType('paint')` is under 2000 ms, and the page's main heading is visible when it fires (check in a `PerformanceObserver` callback that the heading's box is non-zero).
    - If the Pi itself is too slow to pass at CPU rate 4 while the same build passes at rate 1, run at rate 2, and say so in the report with both numbers. Don't loosen the 2000 ms.
  - `posters paint before the stage`: on `/`, the hero poster's `img.complete` is true before `data-stage` leaves `off`.
  - `the budget holds`: the existing budget specs pass for every page.
- [ ] **Step 2: Write `tools/fps-probe.mjs`.**
  - It serves `out/` and opens it headed in Chromium with the GPU on (no SwiftShader flags), at 1440×900, on `/?fps`.
  - It scrolls from the top to About in 40 steps over 20 s, and reads `data-fps` every 250 ms.
  - It prints, and writes to `screens/m4/fps.json`, the minimum and median per section at rest, and per hand-off between sections.
  - `npm run probe:fps` runs it after `npm run build`.
- [ ] **Step 3: Run both.** Fix what fails. The usual levers are the particle counts per tier (spec §4.2 lets the plan tune them), DPR caps, and loading order.
  - The Pi 5 isn't "a typical laptop", so its fps numbers are a floor, not a verdict. Record them in the ledger. The 30 fps phone bar is checked on Oscar's phone in Task 9.
- [ ] **Step 4: Commit:** `test: the performance bar, with a throttled first paint and an fps probe`.

### Task 5: The accessibility bar

**Files:**
- Create: `tests/e2e/focus.spec.ts`
- Modify: `app/globals.css`, `tests/e2e/contrast.spec.ts`, `tests/e2e/project-pages.spec.ts`

- [ ] **Step 1: Write the failing tests.**
  - `focus.spec.ts`, Review Focus 1:
    - `every focusable element shows a focus ring`: on `/` and every project page, Tab through every focusable element (stop after 200). For each, compare a screenshot of its box plus 6 px with and without focus. At least 1% of the pixels change by more than 0.15 in luminance, and the outline's colour has 3:1 contrast against the pixels just outside it.
    - `the menu, the demos and the skeleton toggle work by keyboard`: the menu opens with Enter and Space and closes with Escape; every light-show chip, the play button, the model parts, the sweep button, the mirror's start button and the skeleton toggle can be reached with Tab and pressed with Enter or Space.
  - `contrast.spec.ts` adds the project pages: the hero's label, title and headline over the poster at 1440×900 and 375×812, and the Try it controls over their backgrounds.
  - `project-pages.spec.ts`: axe passes in these states too: the menu open on `/`, the skeleton toggle pressed, the mirror's blocked message showing, and the light show paused.
- [ ] **Step 2: Run them and see them fail** (or pass; then say so).
- [ ] **Step 3: Implement.** Add one site-wide rule: `:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }`, with `--focus` chosen to reach 3:1 against the tints and posters. Fix the contrast failures by strengthening the scrim behind the failing text only, as milestone 2 did.
- [ ] **Step 4: Run them and see them pass.**
- [ ] **Step 5: Commit:** `feat: visible focus everywhere, keyboard demos and contrast on the project pages`.

### Task 6: The design pass at four sizes

**Files:**
- Modify: `tools/screens.mjs`, and only what the audit finds, within the spec.

- [ ] **Step 1: Extend `tools/screens.mjs`** to write `screens/m4/<width>x<height>/<page>-<part>.png` for every page: the home shots from milestone 2, and on each project page the hero, each section, Try it (with its demo ready) and Next project. Sizes: 1440×900, 1024×768, 768×1024, 375×812 and 812×375.
- [ ] **Step 2: Audit.** Use the unslop skill in polish mode, and `impeccable:impeccable` `critique` if it's available, with the spec as the brief. The spec decides the design: keep the chapter label, the mono labels, the 01–04 index, the section order and the picture placement.
- [ ] **Step 3: Fix within the spec,** re-shoot, and compare. If a fix changes `stageLayout`, `effectOptions` or a rest scene's framing, re-run `npm run posters` and check `npm run check:media`.
- [ ] **Step 4: Run** `npm test`, `npx tsc --noEmit`, and the layout, home, project-pages and contrast specs.
- [ ] **Step 5: Commit:** `style: design pass across every page at four sizes`. In the report, list each finding and what changed, and the findings left alone and why.

### Task 7: Oscar's copy read-through (stops for Oscar)

**Files:**
- Create: `tools/copy-sheet.mjs`
- Modify: whatever Oscar changes, usually `src/content/projects.ts` and the components with fixed strings. `src/content/halcyon-terms.ts` is out of scope: it's the HALCYON page's own copy, checked against `public/halcyon/`.

- [ ] **Step 1: Write `tools/copy-sheet.mjs`.** It serves `out/`, opens `/` and every project page, and writes `screens/m4/copy-sheet.md`: per page, every visible string in reading order (from `innerText` of `main`, the top bar and the menu), plus every image's alt text and caption, and the `needs-webgl` and camera messages. Lines drafted by Claude for this rebuild (spec §5.2, and the new strings in the milestone 2 and 3 plans) are marked "new".
- [ ] **Step 2: Hand it to Oscar.** The controller shows Oscar the sheet (the file path, or a page he can read and comment on) and asks him to approve or edit every line. **The build stops here until he answers.**
- [ ] **Step 3: Apply his edits exactly,** then rebuild and re-run `project-pages.spec.ts`, `home.spec.ts` and `privacy.test.js`.
- [ ] **Step 4: Commit:** `copy: Oscar's read-through`.

### Task 8: README and CLAUDE.md for the new site

**Files:**
- Modify: `README.md`, `CLAUDE.md`
- Create: `tests/unit/docs.test.js`

- [ ] **Step 1: Write the failing test, `docs.test.js`.** Review Focus 4:
  - every `npm run <name>` in `README.md` and `CLAUDE.md` is a script in `package.json`;
  - every script in `package.json` is named in `CLAUDE.md`'s commands table, except the `pre*` and `post*` hooks;
  - neither file mentions `vite`, `src/worlds/`, `dist/`, `video:` or `localhost:5173`;
  - neither file contains a word from `privacy.local.json` (reuse the privacy test's loader).
- [ ] **Step 2: Run it and see it fail.**
- [ ] **Step 3: Rewrite `CLAUDE.md`,** keeping its tone and length, with these sections:
  - **Rules:** the privacy, identity, no-third-party, voice and Canvas UI rules (§2, §7.2). Pushing: "Run `npm run check:history` before every push. Don't merge into `main` or publish the site without Oscar's go-ahead."
  - **Commands:** a table of every script, including `model:pi` (writes the meshopt and Draco models), `canvasui` and its `--update` and `--verify` flags, `posters`, `probe:fps`, `check:base` and the `BASE_PATH=/portfolio` builds. Note `PW_CHANNEL=chromium` where Edge isn't installed.
  - **Adding a project:** the `projects.ts` fields (§5.1), pictures as WebPs with `-900` copies via `npm run to-webp`, `npm run check`, `npm run posters`, `npm test`, and a look with Oscar before committing.
  - **How it fits together:** the §7.4 layout, the home page layers and `data-*` state from the milestone 2 plan, the page-effect host pattern, and the world runner.
  - **Publishing:** the workflow, `basePath`, Pages Source "GitHub Actions" before the first manual deploy, the live-site check, and the prefetch note from Task 2.
  - **Status:** the rebuild is merged, and what's next is up to Oscar.
- [ ] **Step 4: Rewrite `README.md`:** what the site is, in Oscar's voice; the four projects in one line each; the stack; running it locally (`npm ci`, `npm run dev`); the tests; the Canvas UI credit and the fact that its source is downloaded at install and isn't in the repo (§7.2); how it was built with Claude Code, spec first and milestone by milestone.
- [ ] **Step 5: Run the test and see it pass,** plus `npm test`.
- [ ] **Step 6: Commit:** `docs: README and CLAUDE.md for the Next.js site`.

### Task 9: Final gate, the real-phone check and the merge (stops for Oscar)

- [ ] **Step 1: Run the full gate.** Everything must pass.
  - `npm run check`, `npm run check:media`, `npm test`, `npx tsc --noEmit`, `npm run build`, `PW_CHANNEL=chromium npx playwright test`;
  - `BASE_PATH=/portfolio npm run build && npm run check:base && BASE_PATH=/portfolio PW_CHANNEL=chromium npx playwright test`;
  - `npm run check:history`.
- [ ] **Step 2: Whole-branch review.** The controller runs the final review of the whole rebuild against the spec, with 2–3 parallel read-only reviewers, then fixes what it finds and re-runs the gate. Push `nextjs-rebuild` after `check:history` passes.
- [ ] **Step 3: The real-phone check (Oscar).** Run `npm run preview:phone` and give Oscar the Network URL and this checklist. **The build stops here until he reports back.**
  - every chapter on the home page, scrolling down and back up, with the hand-offs;
  - the chapter index pill and the menu;
  - each project page, and each demo in Try it;
  - the fps readout (`?fps`) during a hand-off: at least 30;
  - rotating the phone;
  - expect the fallbacks on Android (spec §6.3): plain terms, the lighter sweep, no peel, and the skeleton toggle working;
  - the mirror says it's unavailable over plain http; that's expected.

  Fix what he finds, re-run the gate, and push again.
- [ ] **Step 4: Merge, with Oscar's sign-off.** Ask Oscar for an explicit go-ahead to merge into `main`. On a yes, use `superpowers:finishing-a-development-branch`. Run `npm run check:history` and `npx vitest run tests/unit/privacy.test.js` (Review Focus 5) right before merging, and push `main` once the merge is done and both pass.
- [ ] **Step 5: Hand over.** Tell Oscar the rebuild is on `main`, and:
  - that Pages is still off, with the two steps to turn it on (CLAUDE.md, Publishing);
  - that every commit's trailer says Claude Opus 5.5, even where a Sonnet or Haiku subagent wrote the code, in case he wants that put another way in future.

## Not in this plan

- Hosting the site or enabling Pages (spec §11).
- Checking the HTML-in-canvas path by eye in desktop Chrome 157: do it if Oscar has a machine with it, and note the result in the ledger. The Playwright `html-in-canvas` project already covers the code path.

## Minor sweep list

(Filled in by Task 1.)
