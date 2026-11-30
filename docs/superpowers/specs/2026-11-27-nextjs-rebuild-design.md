# Portfolio rebuild: Next.js and Canvas UI — Design

**Date:** 2026-11-27
**Status:** Awaiting review
**Repo:** this repo (`ItsOscar-69/portfolio`), branch `nextjs-rebuild`. The repo is public, so this file is public too.
**Replaces:** the Vite site described in `2026-11-16-portfolio-design.md`. That spec stays as history. Where the two disagree, this one wins.

## 1. Intent

Oscar likes where the site is going, but not the content panels under each chapter heading, especially HALCYON's, which has a blank gap beside its cards. He wants:

- the videos removed entirely;
- every part of the site overhauled using the Canvas UI toolkit;
- the home page made "as good as you can get it".

**What Oscar decided (27 Nov 2026, in conversation and in the brainstorm mockup tab)**

- Rebuild the site in Next.js, on a branch of this repo. It replaces the Vite site once Oscar signs it off, and the Vite version stays in the git history.
- Structure: a home page plus one page per project.
- **Home page:** full-screen chapters without the panels (mockup option B). Each chapter shows its big visual, the date, the title, one line and "Open project".
- **Project pages:** "a story in sections" (mockup option A).
- **Project page extras:** a "How it was made" timeline and a live demo on every page. There's no note from Oscar and no extra gallery.
- **Chapter hand-off:** option A. The particles carry you from one chapter to the next (§4.3).
- **Effects:** the picks in §6. Every pick was mine except one: Oscar asked for Decrypt Reveal on the HALCYON page.
- **ASCII Mirror is finished.** In Oscar's words, the mirror "used the camera to detect people walking past and drew this cool ascii maxtric effect with different colours for different people with different rotating effects". Claude Code made the software and all the scripts. Oscar did the hardware: he 3D-printed the bracket and put the case together.
- The only photos are of the Pi 5 build: top, side and camera views.

**Assumptions, made by Claude and open to correction**

- ASCII Mirror is dated November 2026, because it was still in progress on 20 Nov.
- Chapter order stays as it is now: HALCYON SOMATICS, ASCII Mirror, Pico Light Show, DEAD TIRED.
- All new copy is drafted by Claude from approved copy and from what Oscar has said. Oscar reads all of it before the merge (§10).

**Success looks like**

1. The home page makes someone scrolling it on a laptop or a phone react with "whoa", and Oscar signs it off by eye.
2. Each project page explains the project fully, with room to breathe: who did what, how it was made, and a live demo to try.
3. Nothing breaks without WebGL, without the new Chrome feature, or with reduced motion on. Text is readable within 2 s on an average phone.
4. The public repo never contains Canvas UI's source code (§7).

## 2. Rules carried over unchanged

- The first name "Oscar" only. No surname, school, state, assignment name or email address in any file or commit. `privacy.test` and `npm run check:history` keep enforcing this.
- The built site makes no requests to third parties: no Google Fonts, CDNs, analytics or trackers. This includes the Draco decoder (§7.3).
- Commits use the existing GitHub noreply identity and end with the `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` trailer.
- Nothing is pushed without Oscar's go-ahead. Run `npm run check:history` before every push.
- Raw photos and source files are never committed. Only metadata-stripped WebPs are published, and `check:media` fails on any published image that still carries metadata.
- The Windows demo's location is never written anywhere in the repo.
- The camera mirror stays click-to-start, video only, never recorded or sent, with a visible "Camera on" and a Stop button. It stops when its controls leave the screen.
- Copy is in Oscar's voice: first person, short and plain, and honest about what Oscar did and what Claude did.

## 3. Pages

### 3.1 Home (`/`)

One long scroll with a fixed particle stage behind it (§4). From top to bottom:

1. **Top bar** (always visible): the wordmark "Oscar" on the left. On the right, a "Projects" button that opens the chapter menu.
2. **Opening.**
   - The words BUILT WITH CLAUDE CODE are made of particles. They assemble as the page loads and scatter away from the cursor, then spring back.
   - No line of text beneath them. Oscar dropped the "Four things I made with Claude Code in 2026, and who did what" line on 28 Nov 2026.
   - Bottom left: "4 projects" in mono. Bottom centre: a "Scroll" cue.
3. **Four chapters**, one screen each, in list order. Each chapter shows:
   - its big visual (§6);
   - `NN · Month YYYY` in mono, plus the project's optional `badge` as a small tag (only ASCII Mirror has one: "Finished");
   - the title in the project's own typeface (Michroma, JetBrains Mono, Hanken Grotesk, Big Shoulders Display 900);
   - the hook;
   - an "Open project →" button linking to the project page.

   There are no panels and no cards. Per-chapter details:
   - **HALCYON:** the title decodes letter by letter, like the headlines on the real HALCYON page. This is our own code, so it works in every browser.
   - **Pico:** a "Now playing" label shows the live strip's current effect, using the labels from `src/lib/led/effects.js`: Power up, Rainbow glitter, Twin comets, Fire, Starfield, Plasma and Heartbeat.
4. **About this site.**
   - A heading: "Claude Code wrote the code. I picked the idea and the style."
   - A short paragraph about the spec-first, milestone-by-milestone process.
   - The stack in mono: Next.js · three.js · Canvas UI · no trackers, no requests to other sites.
   - All four projects as a plain list of links.
   - A footer with "Oscar · 2026" and a link to the code on GitHub.

**The chapter index (the site's signature):**
- Four short lines, numbered 01–04, sit in the bottom-right corner on every home screen.
- The current chapter's line lights up in that project's colour (§4.4). Pico's line follows the strip's live colour.
- Clicking a line jumps to that chapter.
- On phones the index becomes a compact pill: "02 · ASCII Mirror" next to the four lines. Tapping it opens the chapter menu.
- It replaces the old floating pill, which did the same job.

**The chapter menu** lists the four chapters and "About this site".
- It opens from the top bar or the index, and jumps to the chosen chapter.
- Enter or Space opens it and Escape closes it. Focus is trapped while it's open and returned when it closes.

**Keyboard:**
- The arrow keys (Up/Down) and PageUp/PageDown move one chapter at a time. They're ignored while focus is in a form control or the menu.
- Tab reaches every link and button in reading order.

**Dropped from the Vite site:** the "next slot" with its dormant-grid world, the hero link grid, and all videos.

### 3.2 Project pages (`/projects/<id>/`)

One static page per project, generated from the project list. In order:

1. **Opening visual:**
   - a full-width still: the chapter's poster from `public/posters/`;
   - the top bar overlaid, with "All projects" linking back to `/`;
   - `NN · Month YYYY`, the title in the project's typeface, and the headline.
2. **Intro and facts:**
   - the whole summary, with its first paragraph set large;
   - beside it, a facts list: Date, Status, Made with (the tags), and Try it (an anchor to the Try it section, step 7 below).
3. **The idea:** the `idea` text beside its picture.
4. **Who did what:** two boxes, "Me" and "Claude Code", each with one or two sentences (§5.2). They sit beside their picture.
5. **What's inside:** the `inside` text beside its picture.
6. **How it was made:** a timeline of 4 to 7 real steps, in order (§5.2), with an optional picture.
7. **Try it:** the project's live demo (§3.3).
8. **Next project:** the next project's title and poster, linking to its page. The last project links back to the first.

Sections alternate picture right, then picture left. A section with no picture runs its text across the full width. On phones everything stacks in reading order: text first, then its picture.

**Which picture goes where.** This is the `pictures` field (§5.1). Every item keeps its alt text and caption.

| Project | The idea | Who did what | What's inside | How it was made |
|---|---|---|---|---|
| HALCYON SOMATICS | `shot-hero` (the hero and its decrypting headline) | `shot-seraph` (SERAPH-9 and its spec plate) | `shot-terms` (the "Terms of installation" panels and type) | none |
| ASCII Mirror | `cover` (the ASCII look) | `pi-camera` (my printed mount with the camera in it) | `pi-top` (the Pi 5 with the AI HAT+) | `demo-poster` (the Windows demo Claude Code wrote first) |
| Pico Light Show | `cover` (the strip mid-comet) | the chapter poster `posters/pico-light-show` | a code excerpt from `boot.py`: the PIO driver for the WS2812 strip. The exact lines are picked in the plan by reading the file | none |
| DEAD TIRED | `on-black` (the design on a black shirt) | `layers/06-skeleton` (my cut-out, coloured skeleton on its own) | `mockup` (tee mockup) | `alt-stump` (the alternative version, with the stump left in) |

`screen-poster` isn't used: it shows the 3D body, the same image as the opening poster, so it's deleted along with the video. The terms also appear as live HTML in HALCYON's Try it section. The screenshot shows the original page's design, and the live HTML is for reading.

Each page uses at most one Canvas UI page effect (§6.2). The rest of the page stays calm.

### 3.3 Live demos

| Project | Try it |
|---|---|
| HALCYON SOMATICS | The live copy in a browser-style frame: an `iframe` with a title, pointing at `/halcyon/index.html` so it also works under `next dev`, plus a "Visit the live page" link. The "Terms of installation" text is copied into the project page as HTML, with Decrypt Reveal on it (§6.2). |
| ASCII Mirror | The 3D model viewer (drag to turn, part list), and ASCII Sweep between the ASCII drawing and the real photo (§6.2). Also the webcam mirror, with the same rules as now (§2). It draws the camera as ASCII text in its own canvas, using `asciiRows` from `src/lib/ascii.js`. The WebGL `ascii` world that drew it before isn't ported. |
| Pico Light Show | The strip running the `boot.py` port, with the effect chips, play/pause and the live code panel, ported from `src/ui/light-show.js`. |
| DEAD TIRED | The layers world: 9 layers coming apart and back together, driven by scroll and the pointer. Also Peel on the finished design, plus a "Show the skeleton" button (§6.2). |

### 3.4 `/halcyon/`

The live HALCYON copy (`public/halcyon/`, built by `tools/halcyon.mjs`) is served as it is now, with the same self-hosted fonts and the same disabled form.

## 4. The home page stage: particles carry you

### 4.1 What the visitor sees

- At rest, each chapter shows its real effect (§6.1).
- As you scroll away, the effect fades out and the object breaks back into particles. The particles drift and flow down, then gather into the next chapter's shape. When they settle, that chapter's effect fades in over them.
- The sequence is: the words, the HALCYON body, the Pi build, the LED strip, the DEAD TIRED shirt.
- Under "About this site", the particles thin out to a faint drifting field.
- Scrolling back up plays the same hand-off in reverse.

### 4.2 Shapes

Each chapter has a target point set, sampled deterministically with a seeded RNG:

| Shape | Source | Colour |
|---|---|---|
| Words | BUILT WITH CLAUDE CODE drawn to a canvas in Hanken Grotesk and sampled from its alpha with the existing `samplePoints` (`src/lib/sample.js`) | All four projects' accent colours (§4.4), mixed |
| HALCYON body | `public/projects/halcyon-somatics/body-wireframe.svg`, turned into lines by `svgToPolylines` (moved from `src/worlds/lib/svg-lines.js` to `src/lib/`) and sampled along them with `polyline.js` | Ice white `#e6f4f7` |
| Pi build | the surfaces of the Draco Pi model (§7.3), sampled with three's `MeshSurfaceSampler`, seeded through `setRandomGenerator` with `src/lib/rng.js`. This is a new sampler and needs its own tests | Mirror green `#8dff9e`, with the per-person colours mixed in |
| LED strip | 20 bead positions with jitter around each bead | The strip's colours at the moment of arrival |
| DEAD TIRED shirt | the alpha of the DEAD TIRED layer WebPs (`public/projects/dead-tired/layers/`), sampled per layer with `samplePoints` | Each pixel's own colour from its layer |

- Shapes are computed in the browser, from assets that chapter loads anyway. `svgToPolylines` needs a live DOM, which is another reason not to precompute in Node.
- The next chapter's shape is computed while the current chapter is at rest. A shape is dropped once it is two chapters away.
- Every shape has the same particle count for a given device tier: high 40k, mid 20k, low 8k. The plan may tune these numbers to meet §8.1.
- These particle colours are separate from the project colours in §4.4, which are used for the interface and the background.

### 4.3 Hand-off motion

- Let `t` be the scroll position between two chapter centres, from 0 to 1.
- Particle positions blend from shape A to shape B with a per-particle delay, so they leave and arrive in waves rather than all at once.
- In the middle of the blend (around `t` = 0.25–0.75), curl-noise drift and a downward pull make the move read as "break apart, flow down, gather".
- Colours blend with the positions.
- The particles ignore the pointer. At rest they're faded out, and the pointer belongs to the rest effect: Particle Object's push and spring, Chrome Object's reflections, ASCII Object turning, the layers shifting. On touch screens these respond to a drag.
- The motion maths lives in small pure functions with unit tests, like `src/lib/motion.js` and `scroll.js` now. Easing is frame-rate independent.

### 4.4 Rest effects and the stage

- **The stage** is one fixed, full-viewport three.js canvas behind the chapters. It is `aria-hidden` and paused while the tab is hidden.
- **Rest window:** a chapter is at rest while its centre is within about 15% of a screen height of the viewport centre. Then:
  - the stage fades its particles out over 300–500 ms;
  - the chapter's rest effect fades in;
  - leaving the rest window reverses both.
- **Canvas UI rest effects** (the opening, HALCYON, ASCII Mirror) are their own canvases, layered above the stage and below the text.
  - One is mounted only while its chapter's centre is within one screen height of the viewport centre. It's unmounted as soon as it's farther away.
  - That rule means at most two are mounted at once, the chapter you're leaving and the one you're arriving at. The stage is the third and last WebGL context (§8.1).
- **Our own rest scenes** (Pico, DEAD TIRED) are the ported `pico` and `layers` worlds, drawn by the stage's own renderer. The stage crossfades between the particle field and the rest scene.
- **Project colours** are the `colour: { accent, tint }` field (§5.1), used for the index line, the badge, the menu and the page background:

  | Project | `accent` | `tint` |
  |---|---|---|
  | HALCYON SOMATICS | `#6fd6d2` | `#061012` |
  | ASCII Mirror | `#8dff9e` | `#050a07` |
  | Pico Light Show | `#ff9ad8` | `#08070b` |
  | DEAD TIRED | `#c9b27a` | `#121111` |

  The page background eases between the tints as you scroll. While Pico's strip is running, its index line shows the strip's live colour instead of the accent. Its accent is the fallback for reduced motion and before the strip starts.

### 4.5 Posters and still mode

- Every chapter has a still poster in two sizes, 1600×1000 and a 900×1600 portrait version.
- It's rendered from the built site at rest by `npm run posters`, using a still mode that waits for that chapter's rest effect to be ready. This is the same idea as today's `?still=<id>`.
- Posters are painted first. The stage and the effects load after first paint and fade in over them, so nothing pops in.
- Posters are also the fallback (§8.2).

## 5. Content

### 5.1 The project list

`src/content/projects.ts` (typed) replaces `projects.js`. It keeps today's fields and these changes:

- **removed:**
  - video media entries;
  - the `world`/`worldOptions` names that only the Vite stage used;
  - `cards.built`, replaced by `credit`;
  - the flat `media` list, replaced by `pictures`.
- **kept:**
  - `cards.idea` and `cards.inside`, as `idea` and `inside`;
  - the existing fields `links`, `tags`, `status`, `date` and the rest.
- **added:**
  - `colour: { accent, tint }`, both hex strings (§4.4);
  - `badge?: string`, an optional small tag on the chapter;
  - `credit: { me, claude }`;
  - `timeline: string[]`, with 4 to 7 steps;
  - `pictures`: `{ idea?, credit?, inside?, timeline? }`. Each is an image `{ src, alt, caption }` or a code excerpt `{ code: 'boot.py', lines: [from, to], caption }`;
  - `demo`: which live demo (§3.3);
  - `homeEffect` and `pageEffect`: which effect (§6);
  - `homeSrc`: the asset a Canvas UI home effect draws, required for `chrome-object` and `ascii-object`. HALCYON's is the filled body silhouette, and ASCII Mirror's is the Draco Pi model. Added in the milestone 2 plan;
  - `shape`: the source for §4.2.

The list is validated when the site is built, and by a unit test, as `validate.js` does now. Every file the list names must exist (`npm run check`).

ASCII Mirror's entry changes to `status: 'done'` with `badge: 'Finished'`. Its copy is redrafted (§5.2), and its video entry is dropped. The Windows demo's poster may stay as a still captioned "The Windows demo Claude Code wrote first".

### 5.2 New copy, drafted for Oscar's review

All of this comes from approved copy and from what Oscar said on 27 Nov 2026. Oscar approves or edits every line in milestone 4.

**Who did what**

| Project | Me | Claude Code |
|---|---|---|
| HALCYON SOMATICS | The direction and the mood | The design spec, the plan and the build, in 13 commits, with checks for contrast, reduced motion and a 360 px phone layout |
| ASCII Mirror | Printed the camera mount and put the case together | Modelled my setup from the official drawings, designed the mount, and wrote all the software and scripts |
| Pico Light Show | The rest of the show, built on top of Claude's first version | The first version, a bouncing rainbow comet, and a fix for colour values over 255 bleeding into the next colour |
| DEAD TIRED | Found the 1543 plate, cut out and coloured the skeleton, and chose the direction | A style kit, public-domain images and a free font, then the final layered Photoshop file when I asked |

**How it was made**

- **HALCYON:** I picked the idea and the mood → Claude Code wrote a design spec → then a plan → then built it in 13 commits → checking contrast, reduced motion and a 360 px phone layout along the way.
- **ASCII Mirror:** Claude Code turned the official STEP drawings into a 3D model of my exact setup → checked the parts for collisions → designed a mount the camera slides into, around the screws I had → I printed it and built the case → Claude Code wrote a Windows demo of the effect → then the software on the Pi, which spots people walking past and draws each one in their own colour of ASCII.
- **Pico:** I asked for light that flows down the strip and bounces back → Claude Code wrote a rainbow comet → and fixed a colour-overflow bug → I added the other effects and the power-up intro → each effect crossfades into the next every 15 seconds.
- **DEAD TIRED:** I found a skeleton plate in Vesalius's 1543 anatomy book → cut it out and coloured the bones → Claude Code built a style kit and found public-domain assets → I picked a layout with the title behind the figure → Claude Code composed the final 9-layer file.

**ASCII Mirror, rewritten for "finished"**

- **Hook:** "A camera on a Raspberry Pi 5 that spots people walking past and draws each one in their own colour of ASCII."
- **Summary (draft):** "I wanted a mirror for a hallway: everyone who walks past shows up on a screen as a moving ASCII-art copy of themselves. Claude Code modelled my Raspberry Pi 5, AI HAT+ and Camera Module 3 from the official drawings, designed a camera mount around the screws I actually had, and wrote all the software. I printed the mount and put the case together. Now it works: the camera spots each person walking past and draws them in a Matrix-style rain of characters, each in their own colour with its own rotating effect."
- **Idea and inside:** today's text, reworded from "the plan" to what it does now. Nothing new is invented.

### 5.3 Pictures

- The project pages use the existing WebPs: HALCYON's three screens, the DEAD TIRED shirt, mockup and stump version, the Pico illustration, and the ASCII cover and model poster.
- They also use the three Pi photos: top, side and camera. Each is cropped close to the build, converted with `npm run to-webp` (metadata stripped) and published as `pi-top`, `pi-side` and `pi-camera` in `public/projects/ascii-mirror/`. The raw files stay outside the repo, listed in `sources.local.json`.
- The videos are deleted: `screen.mp4` and `demo.mp4`. So are their tools: `video:halcyon`, `video:ascii` and `ffmpeg-static`. `demo-poster` stays as a still. `screen-poster` is deleted (see the table above).

## 6. Effects

### 6.1 Home page rest effects

| Chapter | Rest effect | Notes |
|---|---|---|
| Opening | Canvas UI **Particle Object**, from an image of the words | Styled to match the stage particles (point size, colours), so the hand-off is seamless |
| HALCYON | Canvas UI **Chrome Object**, from a new filled body silhouette SVG made in milestone 2 | Reflections follow the cursor. The milestone 1 test fed it the stroke-only `body-wireframe.svg`, and it drew only the four filled joint circles, because Chrome Object extrudes filled shapes. Oscar chose the filled chrome body on 28 Nov 2026. The silhouette keeps the wireframe's outline and pose, so the particle hand-off still lands on the same body |
| ASCII Mirror | Canvas UI **ASCII Object**, from a Draco copy of the Pi model (§7.3) | `colored` on, turning slowly and following the cursor |
| Pico | Our own `pico` world: the `boot.py` port with bloom | No Canvas UI |
| DEAD TIRED | Our own `layers` world | No Canvas UI. The layers shift against each other with the pointer |

### 6.2 Project page effects (at most one per page)

| Page | Effect | Behaviour, and what happens without the Chrome feature |
|---|---|---|
| HALCYON | Canvas UI **Decrypt Reveal** on the "Terms of installation" section | The fine print is scrambled and decodes around the cursor. Without HTML-in-canvas, the terms are shown plainly. Canvas UI does this itself, because the effect forces its crisp state. |
| ASCII Mirror | Canvas UI **ASCII Sweep** between two panels: the ASCII drawing of the build (the chapter poster `public/posters/ascii-mirror.webp`, re-rendered from ASCII Object in milestone 2) and `pi-side` | A band of glowing characters sweeps across, swapping the drawing for the photo and back again. It has its own lighter version without HTML-in-canvas. |
| Pico | None | The live strip and code are the moment. |
| DEAD TIRED | Canvas UI **Peel** on the finished design, revealing the `06 SKELETON` layer underneath | Without HTML-in-canvas, Peel does nothing. So a "Show the skeleton" toggle button (our own, `aria-pressed`) always sits beside it: it crossfades the design to the skeleton layer in every browser and works by keyboard and touch. |

Changed in milestone 3 (rulings M3-R4 and M3-R8 in `docs/superpowers/plans/2026-11-29-rebuild-milestone-3-project-pages.md`): the ASCII Sweep's drawing isn't the chapter poster but `public/projects/ascii-mirror/sweep-drawing.webp`, a 4:3 still of the same ASCII Object, rendered in still mode and cropped around the build, so the build sits in the middle of the sweep's box.

### 6.3 Browser support (checked 27 Nov 2026)

- Canvas UI's page effects (Decrypt Reveal, ASCII Sweep, Peel) use the experimental HTML-in-canvas API (`drawElementImage`, `requestPaint`, `layoutsubtree`). Their docs say "Chrome 157 and later, with a simpler fallback".
- The browser pane in the Claude app is Chrome 156, and `drawElementImage` is undefined there. So most visitors will get the fallback paths in §6.2 for now.
- Canvas UI turns HTML-in-canvas off on every Android device (`isHtmlInCanvasBlocked`), so Android phones always get the fallback, even on Chrome 157. The real-phone check should expect that.
- The three page effects also need WebGL2, and return nothing without it. Then the plain content shows, along with the skeleton toggle on DEAD TIRED.
- The object effects (Particle, Chrome and ASCII Object) use plain WebGL and three.js, and work in every browser with WebGL.

## 7. Architecture

### 7.1 Stack

- **Framework:** Next.js 16.4.6, React 19.3.1 and TypeScript, matching the scaffold Oscar made in the separate `portfolio-website` folder. Tailwind 4 as scaffolded.
- **Static export:** `output: 'export'` and `trailingSlash: true`. The site stays a plain static site, deployable to GitHub Pages.
  - The base path comes from one setting in `site.config`, `basePath`. It's `''` locally, and `'/portfolio'` (no trailing slash, as Next.js requires) if the site is served from this repo's Pages.
  - Next.js prefixes its own links and scripts. Everything else goes through one helper, `withBase(path)`: plain `<img>` and `<picture>` sources, posters, the GLBs, the Draco path, layer images, `boot.py`, and the HALCYON `iframe`. A test checks that the built HTML has no root-relative asset URL missing the prefix when `basePath` is set.
  - Project pages use `generateStaticParams` over the project list.
  - Images are plain `<img>` and `<picture>`, because `next/image`'s default loader isn't supported in a static export.
- **Read the docs first:** before writing code, the builder reads the relevant guide in `node_modules/next/dist/docs/`, because this Next.js version has breaking changes from older ones. The static export guide is `01-app/02-guides/static-exports.md`.
- **Graphics:** three.js stays as the 3D library. The version is pinned to whatever Canvas UI's components require, checked in milestone 1.
- **Scrolling:** Lenis for smooth scrolling, turned off with reduced motion.
- **Fonts:** all four families come from `@fontsource`, loaded locally. No `next/font/google`.
- **Code that stays the same:** the pure modules in `src/lib/` move over as they are, with their unit tests, converted to TypeScript only where that's cheap. That covers the LED port, motion, scroll, sampling, rng, tier, camera, in-view, lifecycle, layer manifest, pi-parts, polyline and ascii.
- **Code that's ported:** the logic is kept, but the wiring is rewritten as client components, because each part currently looks up Vite-rendered markup such as `.scene[data-world=…]` and `.media--model`:
  - the `layers` and `pico` worlds;
  - the model viewer;
  - the light-show controls;
  - the mirror.
- **Rendering on the client:** anything touching WebGL, the camera or `window` is a client component, loaded after first paint with a dynamic import.

### 7.2 Canvas UI in a public repo

The licence is MIT plus the Commons Clause, © 2026 David Haz. It allows use "as part of an application, website, or product" but forbids redistributing "the components themselves". So:

- **What's fetched:** the React variants of the six items in use. Checked on 27 Nov 2026:
  - the items are `particle-object-react`, `chrome-object-react`, `ascii-object-react`, `decrypt-reveal-react`, `ascii-sweep-react` and `peel-react`;
  - each is one `.tsx` file in `components/canvasui/`;
  - there are no registry dependencies;
  - the three object items need `three` and `@types/three`, and the page effects need nothing.
- **How:** `tools/canvasui.mjs` downloads each item's registry JSON from `https://canvasui.dev/r/<item>.json` into `components/canvasui/`, which is gitignored. It runs on `npm install` (postinstall) and by hand as `npm run canvasui`.
- **Fingerprints:** the script checks each file's SHA-256 against `canvasui.lock.json`, which is committed and holds only names and hashes. On a mismatch it fails and prints which file changed. Updating means reviewing the change and re-recording the hash with `npm run canvasui -- --update`.
- **Configuration, not edits:** the components are used through their props. Wherever a prop exists, we configure instead of editing their code. For example, `dracoDecoderPath` always points at the self-hosted decoder.
- **No patches are planned.** A patch would put fragments of Canvas UI's code into the repo. If one turns out to be unavoidable, the builder stops and asks Oscar first.
- **Credit:** the README and "About this site" credit Canvas UI and say its source isn't in the repo.
- **CI:** CI fetches the components the same way, and the build fails if a fingerprint doesn't match.
  - The workflow runs its checks and the build on pushes to any branch, including `nextjs-rebuild`. Today it only runs on `main`.
  - The manual Pages deploy uploads `out/` instead of `dist/`.
  - `.gitignore` adds `.next/`, `out/` and `components/canvasui/`.
- **The Canvas UI MCP:** `components.json` with the `@canvas-ui` registry is committed so the shadcn MCP works in this repo. It holds no component code.

### 7.3 The Pi model for ASCII Object

- Canvas UI's object effects set up a Draco loader but no meshopt decoder, so they can't load today's meshopt-compressed `pi-assembly.glb`.
- `npm run model:pi` therefore also writes `pi-assembly-draco.glb`: Draco-compressed, with all 7 named parts.
  - This needs a Draco encoder for gltf-transform, such as the `draco3dgltf` dev dependency.
  - The file is committed, like the meshopt one.
- The Draco decoder files from three.js (`examples/jsm/libs/draco/`) are copied into `public/draco/` at build time.
  - Every object effect gets `dracoDecoderPath` set to `withBase('/draco/')`.
  - The stage's own Draco loader uses the same path.
- Without that setting the components would fetch the decoder from `gstatic.com`. The no-third-party test (§9) catches it if that ever happens.
- The stage samples the Pi shape from the Draco file, so the home page loads only one Pi model. The project page's model viewer keeps the meshopt file, with three's own `MeshoptDecoder`.

### 7.4 Layout of the code

| Path | What's there |
|---|---|
| `app/page.tsx`, `app/projects/[id]/page.tsx`, `app/layout.tsx` | The routes |
| `src/content/` | `projects.ts`, validation |
| `src/stage/` | The particle stage, shapes, hand-off, rest crossfade |
| `src/chapters/` | One component per home chapter, plus the index and menu |
| `src/project/` | The project page sections and timeline |
| `src/demos/` | The light show, mirror, model viewer, layers demo, HALCYON frame and skeleton toggle |
| `src/lib/` | Pure functions with unit tests |
| `components/canvasui/` | The downloaded Canvas UI files (gitignored) |
| `tools/` | Media, posters, checks, `canvasui.mjs` |
| `tests/unit`, `tests/e2e` | Vitest and Playwright |

**The Vite code goes in milestone 1, all at once.** Replacing `projects.js` with `projects.ts` breaks the Vite build, `validate.js` (it imports `worlds/names.js`) and every test that uses the old shape or the `data-world` markup. So milestone 1 does this:

- **Deletes:**
  - `vite.config`, `index.html`, `plugins/chapters.js`, `src/content/render.js`, `src/main.js` and `src/app.js`;
  - `src/stage/stage.js` and `transition.js` (the stage is rebuilt), plus `src/ui/media.js`, `pill.js` and `menu.js`;
  - the `index`, `halcyon`, `ascii`, `dormant` and `picture` worlds, plus `src/worlds/lib/glyphs.js` and `ring.js`;
  - the video tools and the video files;
  - every e2e spec and unit test that only covers deleted code.
- **Moves:**
  - `svg-lines.js` to `src/lib/`;
  - the `layers` and `pico` worlds to `src/stage/rest/`, with `src/stage/bloom.js`, which they need (its unit test stays);
  - the light show, the mirror and the model viewer to `src/demos/`.

  They're only wired up later: the rest worlds in milestone 2 and the demos in milestone 3. Until then they compile, and their pure parts are unit tested.
- **Ports the tests:** the unit tests for everything kept. New e2e specs cover the plain pages milestone 1 builds.

The site works at the end of milestone 1 as plain pages with posters.

## 8. Quality bars

### 8.1 Performance

- Text is visible within 2 s on a mid-range phone over 4G. Posters paint first.
- Initial JS is under 250 KB gzipped, excluding three.js, the stage and the effects, which load after first paint.
- 60 fps on a typical laptop and at least 30 fps on a mid-range phone, including during a hand-off. Check with `?fps`.
- Three device tiers, as now (`src/lib/tier.js`). They set the particle count, DPR (capped at 2, or 1.5 on mid) and bloom (off on low).
- **At most three WebGL contexts at once:** the stage plus two rest effects. Off-screen effects are unmounted.
- Rendering pauses when the tab is hidden.

### 8.2 Fallbacks and errors

- **No WebGL, or a lost context:** every chapter shows its poster, and the page stays fully usable. On project pages, the page effects are skipped and the plain content shows. The demos that need WebGL (the light show, the model viewer, the layers) show their still picture with a short "needs WebGL" note.
- **An effect or rest scene fails to load or throws:** that chapter keeps its poster, the error is logged to the console, and the rest of the page carries on.
- **No HTML-in-canvas:** the behaviour in §6.2.
- **Reduced motion:**
  - no stage or effects run; each chapter shows its poster and the background tints still change;
  - smooth scrolling is off;
  - the HALCYON title appears without decoding;
  - the demos (light show, mirror, layers) only run when the visitor presses play.
- **Webcam:** opt-in only, with clear messages when access is denied or unavailable.

### 8.3 Accessibility

- All text is real HTML in reading order. Canvases are `aria-hidden`.
- Every image has alt text, and pictures in sections have captions.
- Text contrast meets WCAG AA on its background, including text over posters and effects (a scrim is used where needed). It's checked with axe-core, as `contrast.spec` does now.
- Focus styles are visible. The menu and the skeleton toggle are keyboard operable.

### 8.4 Design bar for the home page

- A proper phone layout for every chapter at 375×812, not a squashed desktop one. Also check 812×375, the only size that broke before.
- Screenshots at 1440×900, 1024×768, 768×1024 and 375×812, with a design pass in the unslop polish style before Oscar sees it.
- Oscar reviews it in the browser and on a real phone.

## 9. Testing

**Unit (Vitest, `npm test`)**

- The existing suites that cover carried-over code: the LED port against `tests/fixtures/boot-reference.json`, motion, scroll, sampling, tier, camera, layer manifest, the Pi model and the history scan.
- `privacy.test`, `media-metadata` and workflow.
- New tests:
  - the project list validation, including the new fields;
  - the hand-off maths: blend, per-particle delay, rest window and reverse direction;
  - shape sampling: counts and bounds per tier, deterministic for a given seed;
  - the `canvasui.mjs` hash check, which passes on a match, fails on a mismatch and fails on a missing file. Tested with fixture files, not the real components.

**Browser (Playwright, against the static export served under the real base path)**

- Every page loads with no console errors and no requests to third-party hosts. The network listener covers `/`, every `/projects/<id>/` and `/halcyon/`.
- The home page:
  - every chapter renders, with a working "Open project" link;
  - the index and the menu jump to each chapter;
  - the arrow keys move one chapter.
- Each project page has its sections in order and a working "Next project" link.
- The demos work:
  - the light show plays and its chips switch effects;
  - the model viewer turns and highlights parts;
  - the mirror's start/stop and denied paths;
  - the skeleton toggle;
  - the HALCYON frame loads.
- Reduced motion and no-WebGL show posters.
- No horizontal overflow at 375 px. axe passes on every page.
- **HTML-in-canvas:** where Playwright's Chromium can switch it on with a launch flag, one run covers the Chrome path for Decrypt Reveal, ASCII Sweep and Peel. Milestone 1 confirms the flag name. If it can't be switched on, the fallback paths are tested, and the Chrome path is checked by hand once Chrome 157 is available.

**By eye (required)**

Oscar signs off each milestone in the browser. Before the merge, he checks the site on a real phone.

## 10. Milestones

Each milestone gets its own plan and ends with Oscar's sign-off. The site works at the end of every milestone, because unfinished parts show posters and plain text.

1. **Foundation.**
   - Next.js on the branch, with the static export and base path.
   - The typed project list and its validation.
   - Fonts, plain versions of `/` and every project page (text, facts, pictures), and `/halcyon/`.
   - `canvasui.mjs` with the lock file, the ported unit tests, the privacy, media and history checks, and the CI workflow running checks and the build on the branch.
   - The Vite code removed as listed in §7.4. `withBase` and its test.
   - The Draco copy of the Pi model and the self-hosted decoder (§7.3).
   - **Three spikes, reported to Oscar before milestone 2:**
     1. Chrome Object from `body-wireframe.svg`, so Oscar can choose between Chrome and Wireframe;
     2. ASCII Object from the Draco Pi model;
     3. switching on HTML-in-canvas in Playwright.
2. **Home page.**
   - The particle stage, shapes and hand-off.
   - All five rest effects.
   - The chapter index and menu, the keyboard, the phone layouts, the HALCYON title decode and Pico's "Now playing".
   - Reduced motion, posters and the design bar (§8.4).
3. **Project pages.**
   - Layout A for all four, the timelines and the "who did what" boxes.
   - The live demos and the three page effects, with the skeleton toggle.
   - The cleaned Pi photos.
4. **Polish and finish.**
   - The design pass at four sizes, the performance and accessibility bars, and Oscar's read-through of all copy (§5.2).
   - README and CLAUDE.md rewritten for the new site.
   - The real-phone check.
   - Then `superpowers:finishing-a-development-branch` to merge into `main`, with Oscar's go-ahead.

**Planning scope:** the first plan covers milestone 1 only. Milestones 2–4 each get a plan when they start, so each plan builds on what the previous milestone actually produced.

**Changed on 29 Nov 2026 (Oscar):** the milestone 3 and 4 plans were written up front, during milestone 2, so the rest of the build runs start to finish without stopping to plan. Each of those plans starts with a task that checks it against what the previous milestone actually produced. Milestones 2 and 3 end with a push and a note to Oscar, who looks whenever he likes, instead of a sign-off that pauses the build. The build stops only for Oscar's copy read-through, his real-phone check and his go-ahead to merge, all in milestone 4. Oscar gave a standing go-ahead to push at the end of each milestone, after `npm run check:history`.

## 11. Out of scope

- Hosting the site. The repo stays code-only until Oscar asks. `CLAUDE.md`'s publishing notes still apply.
- A CMS, a contact form, analytics or a light mode.
- Videos of any kind.
- A note from Oscar on each page and an extra picture gallery. Both were offered and not picked.
- Canvas UI effects beyond the ones in §6.
- Changing the HALCYON live copy itself.
