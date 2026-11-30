import { readFileSync } from 'node:fs';
import path from 'node:path';
import { withBase } from '../lib/base.ts';
import { parseLayerManifest } from '../lib/layer-manifest.js';

// DEAD TIRED's finished design as real HTML: the layers of its layers.json, read at build time, back to front, each
// placed in percentages of the design's size inside a box with the design's aspect ratio. A fill layer is a div in its
// colour; an image layer is the same WebP the 3D demo uses. `only` keeps the layers it names (by their manifest `name`)
// and drops the rest; a name the manifest doesn't have fails the build.
// To a screen reader the stack is one picture: the finished design, or, with `only`, the skeleton on its own (the one
// part the page shows by itself, under the skeleton toggle).
const FOLDER = '/projects/dead-tired/layers/';
const DESIGN = 'The finished DEAD TIRED design';
const SKELETON = 'The skeleton layer on its own';

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

export function LayerStack({ only, className = '' }: { only?: string[]; className?: string }) {
  const json = JSON.parse(readFileSync(path.join(process.cwd(), 'public', FOLDER, 'layers.json'), 'utf8'));
  const { width, height, layers } = parseLayerManifest(json);
  const unknown = (only ?? []).filter((name) => !layers.some((l) => l.name === name));
  if (unknown.length) throw new Error(`LayerStack: layers.json has no layer named ${unknown.map((n) => `"${n}"`).join(', ')}`);
  const shown = only ? layers.filter((l) => only.includes(l.name)) : layers;
  return (
    <div role="img" aria-label={only ? SKELETON : DESIGN} className={`relative w-full overflow-hidden ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
      {shown.map((l) => {
        const box = { left: pct(l.x, width), top: pct(l.y, height), width: pct(l.w, width), height: pct(l.h, height) };
        return 'file' in l ? (
          <img key={l.name} src={withBase(FOLDER + l.file)} alt="" draggable={false} decoding="async" className="absolute" style={box} />
        ) : (
          <div key={l.name} className="absolute" style={{ ...box, backgroundColor: l.fill }} />
        );
      })}
    </div>
  );
}
