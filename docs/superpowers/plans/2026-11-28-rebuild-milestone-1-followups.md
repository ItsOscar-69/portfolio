# Rebuild milestone 1: follow-ups for later milestones

These are the findings the task reviews and the whole-branch review of milestone 1 parked for later. They're sorted by the milestone that should pick each one up. The milestone 2, 3 and 4 plans each start by reading this list.

## Decided in milestone 1, which later plans must respect

- **three and @types/three are pinned at 0.185.0, not 0.181.0.** Canvas UI's ChromeObject only type-checks from 0.185, where `ShapePath.toShapes()` takes no argument. Spec §7.1 says three follows what Canvas UI needs.
- **HTML-in-canvas:** Edge 158 has it on by default, and the `html-in-canvas` Playwright project's flag isn't what turns it on there.
- **Chrome Object needs filled shapes.** From the stroke-only `body-wireframe.svg` it renders four chrome balls, one per filled joint circle. Oscar chose the filled chrome body on 28 Nov 2026, so milestone 2 makes a filled body silhouette SVG for it, traced from the wireframe's outline and pose (spec §6.1).
- **ASCII Object** renders the Draco Pi model in colour. Its only requests are local: the GLB, `draco_wasm_wrapper.js` and `draco_decoder.wasm`.
- **Base path in Git Bash:** Git Bash rewrites `BASE_PATH=/portfolio` into a Windows path. Use PowerShell, or `MSYS_NO_PATHCONV=1`.
- **Analytics:** CI sets `NEXT_TELEMETRY_DISABLED=1`. Turning it off on a local machine is Oscar's call: `npx next telemetry disable`.

## Milestone 2 (home page)

**First task:**
- **Confine code excerpts:** `pictures.*.code` must match `/^[A-Za-z0-9_.-]+$/`, with no `..` and no slashes. Store `lineCount` once in `validate.ts`.
- **Keep the agent-rules file out of git:** `next dev` writes an untracked `AGENTS.md` at the repo root. Gitignore it, or switch it off with the documented Next.js setting, before any `git add -A`.
- **Before adding a Canvas UI item:** `upToDate` must return false when any `ITEMS` name is missing from the lock. `checkLock` must flag lock items that aren't in `ITEMS`.
- **One wrapper for the three object components:** a local wrapper that always passes `dracoDecoderPath={withBase('/draco/')}`.
- **A guard in `out/`:** no `.map` files and no `sourceMappingURL`, because a source map would publish Canvas UI's source.

**The rest:**
- **Validate content in the build:** `prebuild` and `predev` run `npm run check` before `draco`. Restore the case-exact file check (the old `existsExactly`) in `check-content.mts`.
- **Base-path check:**
  - `findUnprefixed` also scans `url(` in `style` and `imagesrcset`;
  - `check:base` fails when it finds 0 html files;
  - pin with tests: single quotes, uppercase tags, and that `<a href="/">` is flagged.
- **Canvas UI CLI tests:**
  - without `--update`, a mismatch exits 1 and writes nothing;
  - `--update` writes;
  - a network throw, malformed JSON, and backslash or absolute paths.
- **Validation tests** for malformed input: `[null]`, `[{}]`, and `pictures` that isn't an object.
- **`base.test.ts`:** a test with `NEXT_PUBLIC_BASE_PATH` unset.
- **Tailwind v4:** scope its source scan with `source()`. It currently reads the whole repo.
- **Opening:**
  - the "Four things…" line is gone (Oscar, 28 Nov 2026), so nothing sits beneath the particle words;
  - test that the sr-only h1 really is hidden (a 1 px box);
  - tidy the footer grid;
  - move the badge span out of the label `<p>`.
- **Contrast:** bring back a measured contrast check for text over posters and effects, like the old `contrast.spec` with alpha.
- **Accessibility:**
  - `aria-hidden` on the "→" in "Open project →";
  - the top bar outside `<main>`, always visible (§3.1).
- **Credit:** add the §7.2 Canvas UI credit to About when the first component ships.
- **Stale comments:** fix the paths in `src/lib/camera.js:13` and `src/stage/rest/pico.js:9` when those modules are wired.
- **Optional:** check the Canvas UI fingerprints in `prebuild`/`predev` (offline and cheap).
- **Prefetch is off on the three links to `/projects/[id]/`.** In Next 16.4.6, the static export stores the prefetch payloads (`__next.projects.$d$id.__PAGE__.txt`) in nested folders, so prefetching them returned a 404. These fixes are untried:
  - look for an upstream Next fix, or re-test on a later 16.x release;
  - add a post-build step that copies the segment files to the requested names;
  - then turn prefetch back on.
- **Click-through test:** add a browser test that clicks "Open project" and "Next project" and lands on the right page. No spec clicks today, so the network fixture can't see a 404 on navigation.

## Milestone 3 (project pages)

- Render `project.links` in Try it, using `withBase` only for root-relative hrefs, or drop the field.
- HTML-in-canvas:
  - add a Playwright project with the feature forced off, after confirming that `--disable-blink-features=CanvasDrawElement` removes `drawElementImage`;
  - comment why the `html-in-canvas` project exists;
  - try Playwright's Chromium.
- Section pictures:
  - add width, height and a `srcset` using the `-900` copies (§8.1);
  - test the captions, `fact-try-it`, and the removal of the placeholder "live demo" line.
- `ProjectPage.tsx`:
  - fix the JSX indentation;
  - use the index, not the text, as the React key;
  - put the hero h1 in a `<header>`.

## Milestone 4 (polish and finish)

**Docs:**
- rewrite `CLAUDE.md` and `README.md` for the new site;
- add the model:pi row and the `publish-model.mjs` header for the Draco copy;
- add the head tags (description, theme colour, and a favicon link that respects the base path).

**Copy:** the pi-top alt text says "white and red case", but the top view shows only white.

**CI before Pages is enabled:**
- move `pages: write` and `id-token: write` from the workflow level onto the deploy job;
- give deploy its own concurrency group;
- the workflow test asserts the job-level telemetry env, `workflow_dispatch`, concurrency and the manual-only deploy `if`.

**Local server:**
- collapse leading slashes in the static server's redirect `Location`;
- add an `AbortSignal.timeout` on the Canvas UI fetch.
