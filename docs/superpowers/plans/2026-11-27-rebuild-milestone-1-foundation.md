# Rebuild milestone 1: Foundation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Vite site on branch `nextjs-rebuild` with a Next.js static export that renders plain versions of the home page, all four project pages and `/halcyon/`. Every safety check carries over, Canvas UI is downloaded and fingerprint-checked at install time, and three spikes report back before milestone 2.

**Architecture:** Next.js 16 App Router with `output: 'export'`: two routes, `app/page.tsx` and `app/projects/[id]/page.tsx`, rendered from a typed project list. The pure modules in `src/lib/` and the two worlds that survive (`layers`, `pico`) move over unchanged, but nothing wires them up yet. Canvas UI's six React files are fetched into a gitignored folder by `tools/canvasui.mjs`. Node tools read the TypeScript project list through Node's built-in type stripping.

**Tech Stack:** Next.js 16.4.6, React 19.3.1, TypeScript 5, Tailwind 4, three 0.181.0, Vitest 3.2.4, Playwright 1.61.1 (Edge), sharp, gltf-transform 4.5.1 with draco3dgltf.

**Spec:** `docs/superpowers/specs/2026-11-27-nextjs-rebuild-design.md`. Read §2, §3, §5, §7, §9 and §10.1 before starting any task.

## Global Constraints

- The first name "Oscar" only. No surname, school, state, assignment name or email address in any file or commit message.
- Never open, print, copy or read the structure of `privacy.local.json` or `sources.local.json`.
- Never commit any of these: `raw/`, `screens/`, `.superpowers/`, `components/canvasui/`, `public/draco/`, `out/`, `.next/`, `next-env.d.ts`.
- Never write the folder path of Oscar's raw photos, or the Windows demo's location, into any file, test, plan or commit. The controller gives the photo path only inside the dispatch.
- The built site makes no requests to third parties. No `next/font/google`, no CDNs, no analytics. Fonts come from `@fontsource`.
- Canvas UI's source is never committed and never patched. If a patch looks unavoidable, stop and report back.
- Commits use the existing git identity (never change git config) and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push.
- Before writing Next.js code, read the matching guide in `node_modules/next/dist/docs/`, because this version has breaking changes. For example, page `params` is a Promise.
- Static export only: `output: 'export'`, `trailingSlash: true`. No route handlers, server actions, rewrites, headers or `next/image` default loader. Plain `<img>` and `<picture>` only.
- `basePath` is `''` by default, or `'/portfolio'` when `BASE_PATH=/portfolio` is set. Every URL Next.js doesn't prefix itself goes through `withBase()`.
- TypeScript that Node tools load (`src/content/*.ts`) uses only erasable syntax: no `enum`, `namespace` or parameter properties. Imports use explicit `.ts` extensions and `import type` for types.
- Pin every new dependency exactly (`npm install --save-exact`), as the repo already does. three stays `0.181.0`.
- `engines.node` is `>=22.18.0`. CI uses Node 24.
- Copy is in Oscar's voice. One-line labels, captions and headings have no full stop.

## Review Focus

1. **The privacy scan silently skips TypeScript.** `tests/unit/privacy.test.js` only scans `js|mjs|json|md|html|css|svg|py|yml|txt`, so a private word in a `.ts` or `.tsx` file would pass. Task 2 widens the pattern and pins it with a test.
2. **A downloaded registry entry writes outside `components/canvasui/`, or a changed component ships silently.** Task 7 rejects any file path that isn't `components/canvasui/<Name>.tsx` and fails on any hash mismatch, both with tests.
3. **Asset URLs lose the base path once the site is hosted at `/portfolio/`.** Root-relative `src`/`href`/`srcset` values that skip `withBase` break only on the hosted site. Task 8 scans a `/portfolio` build, with a tested scanner.
4. **The Pico code excerpt drifts from `boot.py`.** A line range past the end of the file, or an edited `boot.py`, would show the wrong code. Task 2 validates the range against the file's line count, and Task 5 compares the rendered text with the file.
5. **Installing offline fails even though the components are already there.** Task 7 tests that no fetch happens when every file exists and matches the lock.

---

### Task 1: Draco copy of the Pi model and the self-hosted decoder

**Files:**
- Modify: `tools/publish-model.mjs`, `tests/unit/pi-model.test.js`, `package.json` (adds `draco3dgltf` and the `draco` script), `.gitignore` (adds `public/draco/`)
- Create: `tools/copy-draco.mjs`, `tests/unit/copy-draco.test.js`, `public/projects/ascii-mirror/pi-assembly-draco.glb` (generated)

**Interfaces:**
- Produces:
  - `public/projects/ascii-mirror/pi-assembly-draco.glb`, used by Task 2's `shape` and the Task 9 spike;
  - `copyDraco(fromDir: string, toDir: string): string[]` from `tools/copy-draco.mjs`, returning the copied file names;
  - `npm run draco`, which copies into `public/draco/`. Task 3 hooks it into `predev` and `prebuild`.

- [ ] **Step 1: Write the failing tests.** In `tests/unit/pi-model.test.js`, add:

```js
const draco = fs.readFileSync('public/projects/ascii-mirror/pi-assembly-draco.glb');
const dracoJson = JSON.parse(draco.subarray(20, 20 + draco.readUInt32LE(12)).toString('utf8'));

it('has a Draco copy for Canvas UI: 1.5 MB or less, Draco only, no meshopt', () => {
  expect(draco.readUInt32LE(0)).toBe(0x46546c67);
  expect(draco.length).toBeLessThanOrEqual(1.5 * 1024 * 1024);
  expect(dracoJson.extensionsUsed).toContain('KHR_draco_mesh_compression');
  expect(dracoJson.extensionsUsed).not.toContain('EXT_meshopt_compression');
});

it('the Draco copy keeps the same 7 named parts', () => {
  expect(dracoJson.nodes.map((n) => n.name).sort()).toEqual(PARTS.map((p) => p.node).sort());
});
```

In `tests/unit/copy-draco.test.js`, using `fs.mkdtempSync(path.join(os.tmpdir(), 'draco-'))`, test:
- `copyDraco('node_modules/three/examples/jsm/libs/draco', tmp)` returns `['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']`, and each copy is byte-identical to its source;
- `copyDraco(emptyTmpDir, tmp)` throws an error whose message names `draco_decoder.wasm`.

- [ ] **Step 2: Run the tests to check they fail.**

Run: `npx vitest run tests/unit/pi-model.test.js tests/unit/copy-draco.test.js`
Expected: FAIL. The GLB file is missing (ENOENT) and `copy-draco.mjs` can't be found.

- [ ] **Step 3: Implement both.**
  - **`tools/publish-model.mjs`:** after writing the meshopt file, write `pi-assembly-draco.glb`.
    - Build it from a fresh read of `raw/pi/baseline_assembly.glb` with `dedup(), weld(), prune()`, then `draco()` from `@gltf-transform/functions`. Don't use meshopt or quantize on it.
    - Register the `KHRDracoMeshCompression` extension and the `draco3d.encoder` dependency from `draco3dgltf` (`await draco3d.createEncoderModule()`).
    - Install `draco3dgltf` as an exact dev dependency.
  - **`tools/copy-draco.mjs`:** export `copyDraco` and run it when executed directly, from `node_modules/three/examples/jsm/libs/draco` to `public/draco`. Add `"draco": "node tools/copy-draco.mjs"` to `package.json` scripts, and `public/draco/` to `.gitignore`.

- [ ] **Step 4: Generate the model, then run the tests.**

Run: `npm run model:pi && npx vitest run tests/unit/pi-model.test.js tests/unit/copy-draco.test.js`
Expected: PASS, 5 tests (the 3 old ones and 2 new in pi-model, plus copy-draco's). If the Draco file is over 1.5 MB, raise `quantizePosition`/`quantizeNormal` compression in `draco()` until it fits. Don't raise the limit.

- [ ] **Step 5: Commit.**

```bash
git add tools/publish-model.mjs tools/copy-draco.mjs tests/unit/pi-model.test.js tests/unit/copy-draco.test.js public/projects/ascii-mirror/pi-assembly-draco.glb package.json package-lock.json .gitignore
git commit -m "feat: Draco copy of the Pi model and a self-hosted decoder for Canvas UI"
```

---

### Task 2: Typed project list, its validation, the cleaned Pi photos, and a privacy scan that covers TypeScript

**Files:**
- Create:
  - `src/content/types.ts`, `src/content/projects.ts`, `src/content/validate.ts`, `src/content/format.ts`;
  - `tools/check-content.mts`;
  - `tests/unit/validate-projects.test.ts`, `tests/unit/projects.test.ts`, `tests/unit/format.test.ts`;
  - `public/projects/ascii-mirror/pi-top.webp`, `pi-side.webp` and `pi-camera.webp`, plus their `-900.webp` copies.
- Modify:
  - `package.json`: `"check"` becomes `node tools/check-content.mts`, and `engines.node` becomes `>=22.18.0`;
  - `vitest.config.js`: `include: ['tests/unit/**/*.test.{js,ts}']`;
  - `tests/unit/privacy.test.js`.
- Keep for now: `src/content/projects.js` and `validate.js` stay until Task 4, and `tools/check-content.mjs` until Task 3, because the Vite build and old tests still use them.

**Interfaces:**
- Produces (`src/content/types.ts`):

```ts
export type Status = 'done' | 'in-progress';
export type FontKey = 'michroma' | 'mono' | 'hanken' | 'big-shoulders';
export interface Picture { src: string; alt: string; caption: string } // src is relative to public/, no leading slash
export interface CodeExcerpt { code: string; lines: [number, number]; caption: string } // code is relative to public/projects/<id>/
export type SectionPicture = Picture | CodeExcerpt;
export type Demo = 'halcyon-frame' | 'ascii-mirror' | 'light-show' | 'layers';
export type HomeEffect = 'chrome-object' | 'ascii-object' | 'pico' | 'layers';
export type PageEffect = 'decrypt-reveal' | 'ascii-sweep' | 'peel' | 'none';
export type Shape = { kind: 'svg'; src: string } | { kind: 'glb'; src: string } | { kind: 'led' } | { kind: 'layers'; manifest: string };
export interface Project {
  id: string; title: string; shortTitle?: string; hook: string; date: string; status: Status; badge?: string;
  tags: string[]; font: FontKey; colour: { accent: string; tint: string };
  headline: string; summary: string; idea: string; inside: string;
  credit: { me: string; claude: string }; timeline: string[];
  pictures: { idea?: SectionPicture; credit?: SectionPicture; inside?: SectionPicture; timeline?: Picture };
  demo: Demo; homeEffect: HomeEffect; pageEffect: PageEffect; shape: Shape;
  links?: { label: string; href: string }[];
}
export const isCode = (p: SectionPicture): p is CodeExcerpt => 'code' in p;
```

- Also produces:
  - `projects: Project[]` from `src/content/projects.ts`;
  - `validateProjects(projects: unknown, io: { fileExists: (publicPath: string) => boolean; lineCount: (publicPath: string) => number }): string[]` from `validate.ts`, which returns an empty list when the projects are valid;
  - from `format.ts`:
    - `formatMonth('2026-09')`, which returns `'September 2026'`;
    - `chapterLabel(index0, date)`, which returns `'01 · September 2026'`;
    - `statusLabel('done' | 'in-progress')`, which returns `'Done'` or `'In progress'`;
    - `numberWord(n)`, which returns `'Four'` for 4 (1–10 spelled out, otherwise the digits).

- [ ] **Step 1: Make the privacy scan cover TypeScript, and test that it does.** In `tests/unit/privacy.test.js`:
  - change `TEXT` to `/\.(js|cjs|mjs|ts|tsx|mts|json|md|html|css|svg|py|yml|txt)$/i`;
  - add this test, which runs everywhere, CI included:

```js
it('the scan covers every text file type the site uses', () => {
  for (const f of ['a.ts', 'a.tsx', 'a.mts', 'a.cjs', 'a.js', 'a.md', 'a.css', 'a.json']) expect(TEXT.test(f)).toBe(true);
});
```

Run: `npx vitest run tests/unit/privacy.test.js`. Expected: PASS, 2 tests (1 skipped in CI).

- [ ] **Step 2: Clean and publish the three Pi photos.**
  - The controller gives the raw folder in the dispatch. Never write it anywhere.
  - Look at each photo (`pi-top.jpg`, `pi-side.jpg`, `pi-camera.jpg`, 1512×2016) and pick a 4:5 crop that sits tight around the build, keeping it at least 1200 px wide.
  - With a one-off command, not a committed script: `sharp(src).rotate().extract({...})` into a temp file under the OS temp folder, then `npm run to-webp -- <temp> public/projects/ascii-mirror/<name>.webp`.

Run: `npm run check:media`. Expected: it passes, with no metadata reported on the new files.

- [ ] **Step 3: Write the failing tests.**
  - **`tests/unit/format.test.ts`:** the four `format.ts` examples above, plus `numberWord(12) === '12'`.
  - **`tests/unit/validate-projects.test.ts`:**
    - start from a valid fixture project, with a `fileExists` that returns `true` and a `lineCount` that returns 400;
    - check that each of these returns exactly one error mentioning the field name:
      - a missing `credit.claude`;
      - `timeline` with 3 items, and with 8;
      - `colour.tint` as `'teal'`;
      - `date` as `'2026-13'`;
      - `font` as `'comic'`;
      - `demo` as `'video'`;
      - a picture without `alt`;
      - a picture whose file doesn't exist;
      - a code excerpt with `lines: [30, 13]`;
      - a code excerpt with `lines: [13, 401]` when `lineCount` returns 400;
      - a duplicate `id`;
      - the reserved `id` `'about'`.
    - Reserved ids are `top`, `opening`, `about`, `main`, `chapter-menu` and `projects`.
  - **`tests/unit/projects.test.ts`:**
    - the real list passes `validateProjects`, using `fs.existsSync('public/' + p)` and a real line count;
    - its ids, in order, are `['halcyon-somatics', 'ascii-mirror', 'pico-light-show', 'dead-tired']`;
    - only `ascii-mirror` has a `badge`, and it's `'Finished'`.

    The posters are checked by `posters.test.js`, which Task 4 updates.

Run: `npx vitest run tests/unit/format.test.ts tests/unit/validate-projects.test.ts tests/unit/projects.test.ts`
Expected: FAIL, because the modules aren't found.

- [ ] **Step 4: Implement `types.ts`, `format.ts`, `validate.ts` and `projects.ts`.**
  - **Validation:** follow the shape of today's `src/content/validate.js`: collect error strings starting with `project N (id):`, and never throw. It checks every field in the `Project` type, the rules tested above, `tags` (1 to 5), hex colours (`/^#[0-9a-f]{6}$/i`), and that `shape.src` and `shape.manifest` exist.
  - **`projects.ts`:** copy these fields unchanged from today's `src/content/projects.js`, same order:
    - `title`, `shortTitle`, `hook`, `date`, `tags`, `headline` and `summary`;
    - `cards.idea` as `idea`, and `cards.inside` as `inside`;
    - `links`, with href `'/halcyon/'`, which Task 5 prefixes.

    The exceptions are ASCII Mirror's copy, below, and these values, which come from the spec:

| id | status / badge | font | colour (accent, tint) | demo | homeEffect | pageEffect | shape |
|---|---|---|---|---|---|---|---|
| halcyon-somatics | done | michroma | `#6fd6d2`, `#061012` | halcyon-frame | chrome-object | decrypt-reveal | svg `projects/halcyon-somatics/body-wireframe.svg` |
| ascii-mirror | done, `Finished` | mono | `#8dff9e`, `#050a07` | ascii-mirror | ascii-object | ascii-sweep | glb `projects/ascii-mirror/pi-assembly-draco.glb` |
| pico-light-show | done | hanken | `#ff9ad8`, `#08070b` | light-show | pico | none | led |
| dead-tired | done | big-shoulders | `#c9b27a`, `#121111` | layers | layers | peel | layers `projects/dead-tired/layers/layers.json` |

  - **`credit`:** the spec §5.2 "Who did what" table, word for word.
  - **`timeline`:** these steps, word for word:
    - **halcyon-somatics:**
      1. "I picked the idea and the mood"
      2. "Claude Code wrote a design spec"
      3. "Claude Code turned the spec into a plan"
      4. "Claude Code built it in 13 commits"
      5. "Along the way it checked contrast, reduced motion and a 360 px phone layout"
    - **ascii-mirror:**
      1. "Claude Code turned the official STEP drawings into a 3D model of my exact setup"
      2. "It checked the parts for collisions"
      3. "It designed a mount the camera slides into, around the screws I had"
      4. "I printed the mount and built the case"
      5. "Claude Code wrote a Windows demo of the effect"
      6. "Then it wrote the software on the Pi, which spots people walking past and draws each one in their own colour of ASCII"
    - **pico-light-show:**
      1. "I asked for light that flows down the strip and bounces back"
      2. "Claude Code wrote a rainbow comet"
      3. "It fixed a bug where colour values over 255 bled into the next colour"
      4. "I added the other effects and the power-up intro"
      5. "Each effect crossfades into the next every 15 seconds"
    - **dead-tired:**
      1. "I found a skeleton plate in Vesalius's 1543 anatomy book"
      2. "I cut it out and coloured the bones"
      3. "Claude Code built a style kit and found public-domain assets"
      4. "I picked a layout with the title behind the figure"
      5. "Claude Code composed the final 9-layer file"
  - **ASCII Mirror's copy:**
    - **`hook`:** "A camera on a Raspberry Pi 5 that spots people walking past and draws each one in their own colour of ASCII."
    - **`summary`:** the spec §5.2 draft, word for word.
    - **`idea`:** today's text, unchanged.
    - **`inside`:** "A Raspberry Pi 5 with an AI HAT+ (13 TOPS) and Camera Module 3, an OpenSCAD model with a fit-check script, and the software that spots people and draws each one in their own colour of ASCII."
  - **`pictures`:** `src` is relative to `public/`. Where it says "today's", reuse the alt and caption of the same file in today's `media` list.

| id | idea | credit | inside | timeline |
|---|---|---|---|---|
| halcyon-somatics | `projects/halcyon-somatics/shot-hero.webp` (today's) | `projects/halcyon-somatics/shot-seraph.webp` (today's) | `projects/halcyon-somatics/shot-terms.webp` (today's) | none |
| ascii-mirror | `projects/ascii-mirror/cover.webp` (today's) | `projects/ascii-mirror/pi-camera.webp`, alt "The black 3D-printed camera mount on the Pi 5 case, with Camera Module 3 slid into it", caption "The camera mount I printed, with the camera slid in" | `projects/ascii-mirror/pi-top.webp`, alt "The Raspberry Pi 5 in its white and red case, with the AI HAT+ on top", caption "The Pi 5 and its AI HAT+ (13 TOPS)" | `projects/ascii-mirror/demo-poster.webp`, alt "A still from the Windows demo: a figure drawn in neon ASCII on a rainy cyberpunk street at night", caption "The Windows demo Claude Code wrote first" |
| pico-light-show | `projects/pico-light-show/cover.webp` (today's) | `posters/pico-light-show.webp`, alt "The 20-LED strip glowing in a wave of colours", caption "The strip on this site, running the real show" | code `boot.py`, lines `[13, 31]`, caption "The PIO driver in boot.py that talks to the WS2812 strip" | none |
| dead-tired | `projects/dead-tired/on-black.webp` (today's) | `projects/dead-tired/layers/06-skeleton.webp`, alt "The skeleton on its own, cut out of the 1543 plate and coloured by hand", caption "My cut-out, coloured skeleton" | `projects/dead-tired/mockup.webp` (today's) | `projects/dead-tired/alt-stump.webp` (today's) |

  - **`tools/check-content.mts`:** import `projects` from `../src/content/projects.ts`. Validate against `public/`, using `fs.existsSync` and a line count (`readFileSync(...).split('\n').length`). Print `Content OK: 4 projects.`, or print the errors and exit 1.

- [ ] **Step 5: Run the tests and the check.**

Run: `npx vitest run tests/unit/format.test.ts tests/unit/validate-projects.test.ts tests/unit/projects.test.ts && npm run check`
Expected: all pass, and the check prints `Content OK: 4 projects.`. Node runs the `.mts` without a flag on 22.18 or later.

- [ ] **Step 6: Commit.**

```bash
git add src/content/types.ts src/content/projects.ts src/content/validate.ts src/content/format.ts tools/check-content.mts tests/unit/validate-projects.test.ts tests/unit/projects.test.ts tests/unit/format.test.ts tests/unit/privacy.test.js vitest.config.js package.json public/projects/ascii-mirror/pi-top.webp public/projects/ascii-mirror/pi-top-900.webp public/projects/ascii-mirror/pi-side.webp public/projects/ascii-mirror/pi-side-900.webp public/projects/ascii-mirror/pi-camera.webp public/projects/ascii-mirror/pi-camera-900.webp
git commit -m "feat: typed project list with credit, timeline and pictures; privacy scan covers TypeScript"
```

---

### Task 3: Next.js builds the static export in place of Vite

**Files:**
- Create:
  - `next.config.ts`, `site.config.mjs` (replaces `site.config.js`), `tsconfig.json`, `postcss.config.mjs`;
  - `app/layout.tsx`, `app/globals.css`, `app/page.tsx` (a placeholder that Task 6 replaces), `app/projects/[id]/page.tsx` (a placeholder that Task 5 replaces);
  - `src/lib/base.ts`, `tools/serve.mjs`;
  - `tests/unit/base.test.ts`, `tests/e2e/site.spec.ts`.
- Modify: `package.json`, `playwright.config.js` (to `.ts`), `.gitignore` (adds `.next/`, `out/`, `next-env.d.ts`, `*.tsbuildinfo`).
- Delete:
  - `vite.config.js`, `index.html`, `plugins/`, `site.config.js`, `src/main.js`, `src/app.js`, `src/content/render.js`, `src/styles/`;
  - `tests/unit/chapters-plugin.test.js`, `render.test.js`, `smoke.test.js`, `content.test.js`;
  - `tools/check-content.mjs`, `tools/posters.mjs`, `tools/model-poster.mjs`.

  Posters are re-rendered by a new tool in milestone 2. The model poster comes back with the viewer in milestone 3.

**Interfaces:**
- Consumes: `projects` from Task 2, and `npm run draco` from Task 1.
- Produces:
  - `basePath: string` and `checkBasePath(p: string): boolean` from `site.config.mjs`. The `basePath` value is `process.env.BASE_PATH ?? ''`, and `checkBasePath` is true for `''` or `/^\/[a-z0-9-]+$/`.
  - `withBase(path: string): string` from `src/lib/base.ts`. It reads `process.env.NEXT_PUBLIC_BASE_PATH ?? ''`, and throws unless `path` starts with `/`.
  - `npm run serve`, which serves `out/` on port 4173. Use `tools/serve.mjs`, built on the request handler in `tools/lib/static-server.mjs`. Under a non-empty `BASE_PATH`, it serves `out/` at `<BASE_PATH>/`.

- [ ] **Step 1: Write the failing tests.**
  - **`tests/unit/base.test.ts`:**
    - `checkBasePath('')` and `checkBasePath('/portfolio')` are true;
    - `checkBasePath('/portfolio/')`, `checkBasePath('portfolio')` and `checkBasePath('/a b')` are false;
    - with `vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/portfolio')`, `withBase('/posters/hero.webp')` is `'/portfolio/posters/hero.webp'`;
    - with an empty value, it returns the path unchanged;
    - `withBase('posters/x.webp')` throws.
  - **`tests/e2e/site.spec.ts`:** for each of `''`, `'projects/halcyon-somatics/'`, `'projects/ascii-mirror/'`, `'projects/pico-light-show/'`, `'projects/dead-tired/'` and `'halcyon/'`, check that:
    - the response status is 200;
    - no console message of type `error` appears;
    - no request goes to a host other than `localhost` or `127.0.0.1`. Reuse the listener in `tests/e2e/halcyon.spec.js`.

- [ ] **Step 2: Swap the toolchain.**
  - **Install:** `next@16.4.6`, `react@19.3.1` and `react-dom@19.3.1` as exact dependencies. As exact dev dependencies: `typescript`, `@types/react`, `@types/react-dom`, `@types/node`, `@types/three@0.181.x`, `tailwindcss` and `@tailwindcss/postcss` (both v4).
  - **Uninstall:** `vite` and `ffmpeg-static`.
  - **`package.json` scripts:**
    - `"predev": "npm run draco"` and `"dev": "next dev"`;
    - `"prebuild": "npm run draco"` and `"build": "next build"`;
    - `"serve": "node tools/serve.mjs out 4173"`;
    - `"preview:phone": "next build && node tools/serve.mjs out 4173 --host"`.

    Remove `video:halcyon`, `video:ascii`, `posters`, `poster:model` and `preview`.
  - **`next.config.ts`:** `output: 'export'`, `trailingSlash: true`, `basePath` from `site.config.mjs`, `images: { unoptimized: true }`, and `env: { NEXT_PUBLIC_BASE_PATH: basePath }`. Throw at load if `!checkBasePath(basePath)`.
  - **`tsconfig.json`:** take the Next defaults (as in the spec's scaffold: `strict`, `moduleResolution: 'bundler'`, `jsx: 'react-jsx'`, `paths: { '@/*': ['./*'] }`), plus `allowImportingTsExtensions: true` and `verbatimModuleSyntax: true`.
  - **`app/layout.tsx`:**
    - `<html lang="en">` and `metadata.title = 'Portfolio'`;
    - import the same `@fontsource` files as today's `src/main.js`, keeping the specifiers. `@fontsource/big-shoulders-display/900` has no `.css`; if that fails to resolve under Next, use `.../900.css`.
  - **`app/globals.css`:** `@import "tailwindcss";`, plus tokens on `:root`:
    - `--bg: #050607`, `--text: #ecedef`, `--muted: #a3a5ad`, `--hairline: rgba(255,255,255,.1)`;
    - the font families `Hanken Grotesk`, `JetBrains Mono`, `Michroma` and `Big Shoulders Display`.

    `body` gets an explicit background. The site is dark only.
  - **Placeholders:** each placeholder page renders an `<h1>` with the project title (`Portfolio` for `/`). `app/projects/[id]/page.tsx` exports `generateStaticParams` over `projects`, and `dynamicParams = false`.
  - **`playwright.config.ts`:** today's options (Edge channel, SwiftShader args, 1440×900, one worker). Its `webServer` runs `npm run build && npm run serve` at `http://localhost:4173${basePath}/`.

- [ ] **Step 3: Run the unit tests and the build.**

Run: `npm test && npm run build`
Expected:
- the whole unit suite passes, including `base.test.ts`. The old suites that still import `src/content/projects.js` or `src/worlds/` keep passing until Task 4 removes them.
- `out/index.html`, `out/projects/<each id>/index.html`, `out/halcyon/index.html` and `out/draco/draco_decoder.wasm` exist.

- [ ] **Step 4: Run the browser test.**

Run: `npx playwright test tests/e2e/site.spec.ts tests/e2e/halcyon.spec.js`
Expected: PASS, 6 site tests and the 2 HALCYON tests.

- [ ] **Step 5: Commit.**

```bash
git add -A -- . ':!out' ':!.next'
git status --short   # check that nothing from the Global Constraints' never-commit list is staged
git commit -m "build: replace Vite with a Next.js static export"
```

---

### Task 4: Remove the rest of the Vite site, and move the code that survives

**Files:**
- Delete:
  - `src/content/projects.js` and `src/content/validate.js`;
  - `src/stage/stage.js` and `src/stage/transition.js`;
  - `src/ui/media.js`, `pill.js` and `menu.js`;
  - `src/worlds/index.js`, `halcyon.js`, `ascii.js`, `dormant.js`, `picture.js`, `names.js` and `registry.js`, plus `src/worlds/lib/glyphs.js` and `ring.js`;
  - `tools/capture-ascii-demo.mjs`, `tools/capture-halcyon-video.mjs` and `tools/record-ascii-demo.py`;
  - `public/projects/halcyon-somatics/screen.mp4` and `screen-poster.webp`, plus `public/projects/ascii-mirror/demo.mp4`;
  - `public/posters/next.webp` and `next-portrait.webp`;
  - `tests/unit/validate.test.js`, `registry.test.js`, `media.test.js` and `video-metadata.test.js`, plus every `tests/e2e/*.spec.js` except `halcyon.spec.js`.
- Move, with `git mv` and import paths fixed:
  - `src/worlds/lib/svg-lines.js` to `src/lib/svg-lines.js`, importing `./polyline.js`;
  - `src/worlds/layers.js` and `src/worlds/pico.js` to `src/stage/rest/`, importing `../../lib/…` and `../bloom.js` where needed;
  - `src/ui/light-show.js`, `mirror.js` and `model-viewer.js` to `src/demos/`;
  - `src/ui/fps.js` to `src/stage/fps.js`.
- Modify:
  - `tests/unit/posters.test.js`: `ids = ['hero', ...projects.map((p) => p.id)]`, importing from `../../src/content/projects.ts`;
  - `tests/unit/shaders.test.js`: scan `/\.(js|ts|tsx)$/`;
  - `package.json`: check that the `media` script still names only tools that exist. Only the deleted video tools referenced the videos and `screen-poster`.

**Interfaces:**
- Produces: the moved modules at their new paths, unwired. Milestone 2 wires `src/stage/rest/*`, and milestone 3 wires `src/demos/*`.

- [ ] **Step 1: Do the deletes and moves.** Then check that no remaining file imports a deleted path:

Run: `npx tsc --noEmit -p . && node -e "for (const f of ['src/stage/rest/layers.js','src/stage/rest/pico.js','src/demos/light-show.js','src/demos/mirror.js','src/demos/model-viewer.js','src/lib/svg-lines.js']) import('./'+f).then(()=>console.log('ok',f),e=>{console.error(f,e.message);process.exitCode=1})"`
Expected: tsc reports no errors, and every module prints `ok`. A module that touches `window` or `document` only inside its functions imports cleanly in Node. If one touches them at import time, check with `grep` instead that its relative imports resolve.

- [ ] **Step 2: Run the whole unit suite.**

Run: `npm test`
Expected: PASS. The suites kept are ascii, bloom, camera, copy-draco, format, halcyon-transform, history-scan, in-view, layer-manifest, led-maths, led-player, led-show, lifecycle, media-metadata, motion, pi-model, polyline, posters, privacy, projects, rng, sample, scroll, shaders, tier, validate-projects and workflow. Nothing should fail or be missing.

- [ ] **Step 3: Run the other checks and the build.**

Run: `npm run check && npm run check:media && npm run build && npx playwright test`
Expected: everything passes.

- [ ] **Step 4: Commit.**

```bash
git add -A -- src tools tests public package.json
git commit -m "refactor: remove the Vite site and videos; move the kept worlds and demos to their new homes"
```

---

### Task 5: Plain project pages

**Files:**
- Create:
  - `app/projects/[id]/page.tsx` (replaces the placeholder);
  - `src/project/ProjectPage.tsx`, `src/project/Section.tsx`, `src/project/SectionPicture.tsx`, `src/project/Facts.tsx`, `src/project/Credit.tsx`, `src/project/Timeline.tsx`, `src/project/TryIt.tsx`, `src/project/NextProject.tsx`;
  - `src/site/TopBar.tsx`, `src/site/Poster.tsx` (the shared `<picture>` for posters);
  - `tests/e2e/project-pages.spec.ts`.

**Interfaces:**
- Consumes: `projects`, `isCode` and the `format.ts` helpers from Task 2, and `withBase` from Task 3.
- Produces:
  - `Poster({ id, alt = '' })`: a `<picture>` with `<source media="(orientation: portrait)" srcset=withBase('/posters/<id>-portrait.webp')>` and an `<img src=withBase('/posters/<id>.webp')>`;
  - `TopBar({ back?: boolean })`: the wordmark "Oscar", linking to `/`. With `back`, it also shows "All projects", linking to `/`. Without `back`, it shows "Projects", linking to `/#about`.

  Task 6's home page uses both.

- [ ] **Step 1: Write the failing browser test.** In `tests/e2e/project-pages.spec.ts`, for each project in `projects` (import the list from `src/content/projects.ts`):

```ts
await page.goto(`projects/${p.id}/`);
await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.title);
await expect(page.getByRole('heading', { level: 2 })).toHaveText(['The idea', 'Who did what', "What's inside", 'How it was made', 'Try it', 'Next project']);
await expect(page.getByTestId('fact-date')).toHaveText(formatMonth(p.date));
await expect(page.getByTestId('fact-status')).toHaveText(statusLabel(p.status));
await expect(page.getByTestId('fact-made-with')).toHaveText(p.tags.join(', '));
await expect(page.getByTestId('credit-me')).toContainText(p.credit.me);
await expect(page.getByTestId('credit-claude')).toContainText(p.credit.claude);
await expect(page.locator('ol[data-testid="timeline"] > li')).toHaveText(p.timeline);
for (const img of await page.locator('main img').all()) expect(await img.getAttribute('alt')).not.toBeNull();
```

  Also test:
  - the "Next project" link goes to the following id, and `dead-tired` links back to `halcyon-somatics`. "All projects" links to `/`.
  - **pico-light-show:** the `pre[data-testid="code-excerpt"]` text equals lines 13–31 of `public/projects/pico-light-show/boot.py`, joined with `\n`.
  - **halcyon-somatics:**
    - the Try it section has an `iframe` titled "The live HALCYON SOMATICS page", with `src` ending `/halcyon/index.html`;
    - its content frame shows `#sec-01-title`;
    - a link "Visit the live page" has `href` `/halcyon/`.
  - **At 375×812:** `document.documentElement.scrollWidth <= 375` on every project page.
  - **axe:** no violations on each project page. Inject `axe-core` the way `tests/e2e/a11y.spec.js` on `main` does, using `createRequire(import.meta.url).resolve('axe-core/axe.min.js')`.

Run: `npx playwright test tests/e2e/project-pages.spec.ts`
Expected: FAIL. The placeholder has only an `<h1>`.

- [ ] **Step 2: Build the page.** It follows spec §3.2 in order:
  - **Opening:** `<Poster id>`, the overlaid `TopBar back`, `chapterLabel`, `<h1>` in the project's font, and the headline.
  - **Intro and facts:** the summary paragraphs (split on blank lines; the first one larger), plus `Facts` with test ids `fact-date`, `fact-status`, `fact-made-with` and `fact-try-it`. The last is a link to `#try-it`.
  - **Sections:** "The idea", "Who did what" (two boxes with headings "Me" and "Claude Code", test ids `credit-me` and `credit-claude`) and "What's inside". Each takes its `pictures` entry. Pictures alternate right, then left, and a section with no picture runs its text across the full width.
  - **`SectionPicture`:** for an image, an `<img src=withBase('/'+src) alt loading="lazy">` with a `<figcaption>`. For a code excerpt, a `<pre data-testid="code-excerpt">` holding those lines of `public/projects/<id>/<code>`, read at build time with `fs` in the server component, with a caption.
  - **"How it was made":** `<ol data-testid="timeline">`, plus the optional timeline picture.
  - **"Try it"** (`id="try-it"`):
    - For `halcyon-frame`: the iframe above (`loading="lazy"`), plus the "Visit the live page" link through `withBase`.
    - For the other demos: `<Poster id>` with the alt "<title> on this site", and the line "The live demo arrives in milestone 3". It's branch-only text that milestone 3 replaces.
  - **"Next project":** the next project's title and `<Poster>`. The whole block is a link.
  - **Styling:** Tailwind utilities on the tokens in `globals.css`, with the project's `colour.tint` as the page background. On phones the sections stack, text first.

- [ ] **Step 3: Run the browser test.**

Run: `npx playwright test tests/e2e/project-pages.spec.ts tests/e2e/site.spec.ts`
Expected: PASS.

- [ ] **Step 4: Commit.**

```bash
git add app/projects src/project src/site tests/e2e/project-pages.spec.ts
git commit -m "feat: plain project pages with facts, credit, timeline and pictures"
```

---

### Task 6: Plain home page

**Files:**
- Create: `app/page.tsx` (replaces the placeholder), `src/chapters/Opening.tsx`, `src/chapters/Chapter.tsx`, `src/chapters/About.tsx`, `tests/e2e/home.spec.ts`.

**Interfaces:**
- Consumes: `Poster` and `TopBar` from Task 5, `projects` and `format.ts` from Task 2, and `withBase` from Task 3.
- Produces: the section ids milestone 2 builds on: `opening`, then each project's `id`, then `about`. Each chapter is a `<section data-chapter="<id>">`.

- [ ] **Step 1: Write the failing browser test.** In `tests/e2e/home.spec.ts`:

```ts
await page.goto('');
await expect(page.locator('section[data-chapter]')).toHaveCount(projects.length);
await expect(page.locator('section[data-chapter] h2')).toHaveText(projects.map((p) => p.title));
await expect(page.getByText('Four things I made with Claude Code in 2026, and who did what')).toBeVisible();
await expect(page.getByTestId('project-count')).toHaveText('4 projects');
for (const p of projects) {
  const ch = page.locator(`section[data-chapter="${p.id}"]`);
  await expect(ch.getByTestId('chapter-label')).toHaveText(chapterLabel(projects.indexOf(p), p.date));
  await expect(ch.getByRole('link', { name: 'Open project' })).toHaveAttribute('href', `/projects/${p.id}/`);
  await expect(ch.getByTestId('badge')).toHaveCount(p.badge ? 1 : 0);
}
await expect(page.locator('#about').getByRole('heading', { level: 2 })).toHaveText('Claude Code wrote the code. I picked the idea and the style.');
await expect(page.locator('#about li a')).toHaveText(projects.map((p) => p.title));
await expect(page.getByRole('link', { name: 'Code on GitHub' })).toHaveAttribute('href', 'https://github.com/ItsOscar-69/portfolio');
```

  Also: no horizontal overflow at 375×812, and no axe violations at 1440×900, at 375×812, and with `reducedMotion: 'reduce'`.

Run: `npx playwright test tests/e2e/home.spec.ts`
Expected: FAIL.

- [ ] **Step 2: Build the page.** It follows spec §3.1, with no JavaScript effects:
  - **`TopBar`.**
  - **`Opening` (`id="opening"`):** `<Poster id="hero">`. The line `` `${numberWord(projects.length)} things I made with Claude Code in 2026, and who did what` ``, then `<span data-testid="project-count">4 projects</span>` and a "Scroll" cue.
  - **One `Chapter` per project (`id=p.id`, `data-chapter=p.id`):**
    - `<Poster id>`, with the text over it on a scrim so it passes contrast;
    - `chapterLabel` (`data-testid="chapter-label"`), and the badge (`data-testid="badge"`) when present;
    - `<h2>` in the project's font, and the hook;
    - an "Open project →" link (accessible name "Open project"). Use Next's `<Link href={`/projects/${id}/`}>`, which adds the base path itself.

    The chapter's background is `colour.tint`.
  - **`About` (`id="about"`):** the copy is exact:
    - the mono label "About this site";
    - `<h2>`: "Claude Code wrote the code. I picked the idea and the style.";
    - the paragraph: "I reviewed every milestone and asked for the changes I wanted. It was planned as a design spec first, then built one step at a time, with tests at each step.";
    - the mono line "Next.js · three.js · Canvas UI · no trackers, no requests to other sites";
    - a `<ul>` of project links, with the title and the short date (`Sep 2026`);
    - the footer: "Oscar · 2026", and "Code on GitHub" linking to `https://github.com/ItsOscar-69/portfolio`.

- [ ] **Step 3: Run the browser tests.**

Run: `npx playwright test tests/e2e/home.spec.ts tests/e2e/site.spec.ts`
Expected: PASS.

- [ ] **Step 4: Commit.**

```bash
git add app/page.tsx src/chapters tests/e2e/home.spec.ts
git commit -m "feat: plain home page with the four chapters and About this site"
```

---

### Task 7: Canvas UI fetcher with fingerprints

**Files:**
- Create:
  - `tools/lib/canvasui.mjs`, `tools/canvasui.mjs`, `canvasui.lock.json`, `components.json`;
  - `tests/unit/canvasui.test.js`, `tests/fixtures/canvasui/`. The fixture registry JSONs are invented, a few lines each, never real Canvas UI code.
- Modify: `package.json` (`"postinstall": "node tools/canvasui.mjs"`, `"canvasui": "node tools/canvasui.mjs"`, plus `three@0.181.0` stays and `@types/three` was added in Task 3), `.gitignore` (adds `components/canvasui/`).

**Interfaces:**
- Produces, from `tools/lib/canvasui.mjs`:
  - `ITEMS`: the six names in spec §7.2, in that order. They're `particle-object-react`, `chrome-object-react`, `ascii-object-react`, `decrypt-reveal-react`, `ascii-sweep-react` and `peel-react`.
  - `sha256(text: string): string`, a hex digest of the UTF-8 bytes.
  - `fetchItem(name: string, fetchImpl = fetch): Promise<{ name: string; files: { path: string; content: string }[] }>`. It fetches `https://canvasui.dev/r/${name}.json` and throws on a non-200 response. It also throws if any `path` doesn't match `/^components\/canvasui\/[A-Za-z0-9]+\.tsx$/`.
  - `checkLock(items, lock: { items: Record<string, Record<string, string>> }): string[]`. It returns errors naming each file that's missing from the lock, extra, or whose hash differs.
  - `makeLock(items): { items: Record<string, Record<string, string>> }`.
  - `upToDate(root: string, lock): boolean`. It's true when every locked file exists under `root` and its hash matches.
  - `main({ root, lockPath, fetchImpl, update }): Promise<number>`, which returns the exit code. `tools/canvasui.mjs` only calls it with the real values and `process.argv.includes('--update')`.
  - The registry lists `three` without a version. Keep `three@0.181.0` with `@types/three` 0.181, and confirm in Step 4 that the components type-check against them.
- Produces: `components/canvasui/ParticleObject.tsx`, `ChromeObject.tsx`, `AsciiObject.tsx`, `DecryptReveal.tsx`, `AsciiSweep.tsx` and `Peel.tsx`, which export the components `ParticleObject`, `ChromeObject` and so on. Milestones 2 and 3 import them from `@/components/canvasui/<Name>`.
- CLI behaviour of `tools/canvasui.mjs [--update]`:
  1. If `upToDate`, print `Canvas UI: up to date` and exit 0, without fetching.
  2. Otherwise, fetch every item.
  3. Without `--update`, `checkLock` errors print and exit 1, and nothing is written.
  4. With `--update`, write a new lock.
  5. Write the files.

- [ ] **Step 1: Write the failing tests** in `tests/unit/canvasui.test.js`, with fixtures and a fake `fetchImpl`. They check that:
  - `fetchItem` returns the fixture's files;
  - `fetchItem` rejects a fixture whose path is `components/canvasui/../../evil.tsx`, and one whose path is `app/page.tsx`;
  - `fetchItem` rejects a 404;
  - `checkLock` returns `[]` for a matching lock;
  - `checkLock` names the file when one character of the content changes, and names a file that's missing from the lock;
  - `upToDate` is true in a temp folder with matching files, false when a file is missing, and false when a file is edited;
  - the CLI path never calls `fetchImpl` when `upToDate` is true. Export the CLI's `main({ root, lockPath, fetchImpl, update })` from `tools/lib/canvasui.mjs` and test that, with a `fetchImpl` that throws.

Run: `npx vitest run tests/unit/canvasui.test.js`
Expected: FAIL, because the module isn't found.

- [ ] **Step 2: Implement `tools/lib/canvasui.mjs` and the thin `tools/canvasui.mjs`.** Add `components.json`: today's scaffold content (spec §7.2) with only the `@canvas-ui` registry. Set `tailwind.css` to `app/globals.css`.

- [ ] **Step 3: Run the tests.** Then record the real lock and look over what was downloaded.

Run: `npx vitest run tests/unit/canvasui.test.js && npm run canvasui -- --update && grep -noE "https?://[^\"' )]+" components/canvasui/*.tsx`
Expected:
- the tests pass;
- six files are written and `canvasui.lock.json` lists them;
- the only third-party URLs are the `gstatic.com` Draco default and documentation links in comments. List them in the report. Any other fetch target is a blocker: stop and report it.

- [ ] **Step 4: Check that a clean install works offline once fetched, and that the components compile.**

Run: `npm run canvasui && npx tsc --noEmit -p .`
Expected: `Canvas UI: up to date`, and no type errors. If a Canvas UI file fails type checking, add `components/canvasui` to `tsconfig.json` `exclude` and report it. Don't edit their files.

- [ ] **Step 5: Commit.** `components/canvasui/` must not be staged.

```bash
git add tools/lib/canvasui.mjs tools/canvasui.mjs canvasui.lock.json components.json tests/unit/canvasui.test.js tests/fixtures/canvasui package.json package-lock.json .gitignore
git status --short | grep canvasui/ && echo "STOP: component source staged" || true
git commit -m "build: fetch Canvas UI at install and check it against committed fingerprints"
```

---

### Task 8: CI on the branch, and the base-path check

**Files:**
- Create: `tools/lib/find-unprefixed.mjs`, `tools/check-base.mjs`, `tests/unit/find-unprefixed.test.js`.
- Modify: `.github/workflows/deploy.yml`, `tests/unit/workflow.test.js`, `package.json` (`"check:base": "node tools/check-base.mjs"`).

**Interfaces:**
- Produces:
  - `findUnprefixed(html: string, basePath: string): string[]`. It returns every `src`, `href`, `poster` and `srcset` URL that starts with a single `/` but neither equals `basePath` nor starts with `basePath + '/'`.
  - `tools/check-base.mjs`. It reads `BASE_PATH`, exits 1 if it's empty, scans every `.html` file under `out/` with `findUnprefixed`, prints each hit with its file, and exits 1 if there are any.

- [ ] **Step 1: Write the failing tests.**
  - **`tests/unit/find-unprefixed.test.js`:**
    - with `basePath` `'/portfolio'`:
      - `<img src="/posters/hero.webp">` gives `['/posters/hero.webp']`;
      - `<img src="/portfolio/posters/hero.webp">` gives `[]`;
      - `<a href="/portfolio/">` gives `[]`;
      - `<a href="https://github.com/x">` gives `[]`;
      - `<a href="//cdn.example">` gives `[]`;
      - `<a href="#about">` gives `[]`;
      - `<source srcset="/portfolio/a.webp 1x, /b.webp 2x">` gives `['/b.webp']`;
      - `<iframe src="/halcyon/index.html">` gives `['/halcyon/index.html']`.
  - **`tests/unit/workflow.test.js`:**
    - it still checks for 4 SHA-pinned actions;
    - `node-version: 24`;
    - `on.push.branches` is `['**']`;
    - the run order is `npm ci`, `npm run check`, `npm run check:media`, `npm test`, `npm run build`, `npm run check:base`;
    - `BASE_PATH: /portfolio` is set on the build and `check:base` steps;
    - the upload `path: out`;
    - no `FFMPEG_BIN`.

- [ ] **Step 2: Implement.**
  - **`deploy.yml`:**
    - `on: push: branches: ['**']`, plus `workflow_dispatch`;
    - `concurrency.group: ${{ github.ref }}`;
    - Node 24;
    - the steps above, with `env: BASE_PATH: /portfolio` on `npm run build` and `npm run check:base`;
    - upload `out`.

    The deploy job is unchanged: manual only. Update the header comment to say pushes to any branch run the checks, and only a manual run deploys.

- [ ] **Step 3: Run the tests, then the check against a real `/portfolio` build.**

Run (PowerShell): `npx vitest run tests/unit/find-unprefixed.test.js tests/unit/workflow.test.js; $env:BASE_PATH='/portfolio'; npm run build; npm run check:base; Remove-Item Env:BASE_PATH; npm run build`
Expected:
- the tests pass;
- `check:base` prints no hits and exits 0;
- the last build restores the local `''` build for the e2e tests.

Fix every hit at its source by routing it through `withBase`, not by changing the scanner.

- [ ] **Step 4: Commit.**

```bash
git add tools/lib/find-unprefixed.mjs tools/check-base.mjs tests/unit/find-unprefixed.test.js tests/unit/workflow.test.js .github/workflows/deploy.yml package.json
git commit -m "ci: run checks on every branch with Node 24, build for /portfolio and check no URL misses the base path"
```

---

### Task 9: The three spikes (reported to Oscar; spike code is never committed)

**Files:**
- Temporary, deleted before the task ends and never committed: `app/spike/chrome/page.tsx`, `app/spike/ascii/page.tsx`, `tools/spike-shots.mjs`.
- Possibly committed, only if spike 3 succeeds: `playwright.config.ts` (a second project) and `tests/e2e/html-in-canvas.spec.ts`.
- Output (gitignored): `screens/m1-spikes/*.png`, and the report at the report path the dispatch names.

**Interfaces:**
- Consumes: `ChromeObject` and `AsciiObject` from Task 7, `pi-assembly-draco.glb` and `public/draco/` from Task 1, and `withBase` from Task 3.
- Produces: a report the controller passes to Oscar. If spike 3 succeeds, a Playwright project named `html-in-canvas`, which milestone 3 uses.

- [ ] **Step 1, spike 1: Chrome Object from the HALCYON body.**
  - A client page renders `<ChromeObject src={withBase('/projects/halcyon-somatics/body-wireframe.svg')} style={{ width: '100vw', height: '100vh' }} />` on `#061012`.
  - Screenshot it at 1440×900 after 5 s, into `screens/m1-spikes/chrome-body.png`.
  - Wireframe Object isn't fetched in this milestone. The report notes that choosing it means adding `wireframe-object-react` to `ITEMS`.
  - The report says whether the result reads as a body, and includes the screenshot.

- [ ] **Step 2, spike 2: ASCII Object from the Draco Pi model.**
  - A client page renders `<AsciiObject src={withBase('/projects/ascii-mirror/pi-assembly-draco.glb')} dracoDecoderPath={withBase('/draco/')} colored />`.
  - Screenshot it after 5 s into `screens/m1-spikes/ascii-pi.png`, and record every network request the page made.
  - It passes when the model renders and no request leaves `localhost`, which means no `gstatic.com`.

- [ ] **Step 3, spike 3: switch on HTML-in-canvas in Playwright.**
  - Try each launch option in turn, checking `typeof CanvasRenderingContext2D.prototype.drawElementImage === 'function' && typeof HTMLCanvasElement.prototype.requestPaint === 'function'`:
    1. `--enable-blink-features=CanvasDrawElement`
    2. `--enable-features=CanvasDrawElement`
    3. `--enable-experimental-web-platform-features`

    Try them with Edge first, then with `PW_CHANNEL=chromium` if Playwright's Chromium is installed.
  - **If one works:** add a project `html-in-canvas` to `playwright.config.ts` with that argument, alongside the SwiftShader ones. Add `tests/e2e/html-in-canvas.spec.ts`, which asserts the check above is true, and runs only in that project (`test.skip(testInfo.project.name !== 'html-in-canvas')`).
  - **If none works:** commit nothing, and report what each option returned and the browser versions.

- [ ] **Step 4: Clean up and verify.** Delete `app/spike/` and `tools/spike-shots.mjs`.

Run: `git status --short` (it shows only the optional spike-3 files, or nothing), then `npm test && npm run build && npx playwright test`
Expected: all pass. `out/spike` doesn't exist.

- [ ] **Step 5: Commit, only if spike 3 succeeded.**

```bash
git add playwright.config.ts tests/e2e/html-in-canvas.spec.ts
git commit -m "test: a Playwright project with HTML-in-canvas switched on"
```

- [ ] **Step 6: Write the report.** It covers each spike's result, the two screenshot paths, the request list from spike 2, and the browser versions. The controller shows Oscar the screenshots and asks him to choose between Chrome and Wireframe for HALCYON before milestone 2 starts.

---

## After the last task

Run the whole suite on the final tree: `npm run check && npm run check:media && npm test && npm run build && npx playwright test && npm run check:history`. Then hand milestone 1 to Oscar for sign-off with:
- `npm run dev` open on `/` and one project page;
- the spike report and screenshots.

Nothing is pushed.
