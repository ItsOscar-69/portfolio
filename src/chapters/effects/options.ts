import type { Project } from '../../content/types.ts';
import { withBase } from '../../lib/base.ts';
import { PARTICLE_SIZE, SHAPE_BASE, STAGE_CAMERA, stageLayout } from '../../lib/shapes.ts';
import { particleCount } from '../../lib/tier.js';

// The props for the three Canvas UI rest effects, so each one lands on its section's particle shape and looks like it.

export type EffectKind = 'particle-object' | 'chrome-object' | 'ascii-object';
export interface EffectContext { aspect: number; tier: string; project?: Project; wordsUrl: string | null; finePointer: boolean }

const SHAPE = { 'particle-object': 'words', 'chrome-object': 'body', 'ascii-object': 'pi' } as const;

// Canvas UI's object effects share one camera rig, which differs from the stage's (read from their source, and set
// here through props only):
// - the model is lifted 0.3 units above the centre, so `yOffset` takes the lift back off;
// - a portrait camera's fov is widened, tan(fov / 2) growing by (1 + (1 - aspect) / 4) / aspect, so a narrower fov goes
//   in and comes out at the stage's 55°;
// - the camera sits a little below the axis, looking up at the model along (0, -1, 4). No prop changes that. It moves
//   an edge by a few per cent of the screen height, which effects.spec.ts measures.
const LIFT = 0.3;

function fovFor(aspect: number): number {
  if (aspect >= 1) return STAGE_CAMERA.fov;
  const t = (Math.tan((STAGE_CAMERA.fov * Math.PI) / 360) * aspect) / (1 + (1 - aspect) / 4);
  return (Math.atan(t) * 360) / Math.PI;
}

export function effectOptions(kind: EffectKind, ctx: EffectContext): Record<string, unknown> {
  const layout = stageLayout(SHAPE[kind], ctx.aspect);
  const shared = {
    dracoDecoderPath: withBase('/draco/'),
    zoom: false,
    background: '',
    fov: fovFor(ctx.aspect),
    cameraDistance: STAGE_CAMERA.distance,
    scale: layout.scale,
    xOffset: layout.xOffset,
    yOffset: layout.yOffset - LIFT,
  };
  if (kind === 'particle-object') {
    // Styled like the stage's particles: the same count, size and colours (the words image's own).
    return { ...shared, src: ctx.wordsUrl, count: particleCount(SHAPE_BASE, ctx.tier), size: PARTICLE_SIZE, color: '', orbit: false, floatIntensity: 0.2, rotationIntensity: 0.1 };
  }
  const { project } = ctx;
  if (!project?.homeSrc) throw new Error(`effectOptions: ${kind} needs a project with a homeSrc`);
  const src = withBase('/' + project.homeSrc);
  if (kind === 'chrome-object') {
    return { ...shared, src, tint: '', highlight: project.colour.accent, orbit: false, floatIntensity: 0.2, rotationIntensity: 0.15 };
  }
  // ASCII Object has no cursor option: with a mouse, dragging turns it. Idle rocking rather than autoRotate keeps it
  // close to the pose the particles landed in. Smaller cells, more exposure and flatter tones than its defaults (10,
  // 1 and 1.5) bring out the Pi's dark board and AI HAT+.
  return { ...shared, src, colored: true, autoRotate: false, rotationIntensity: 0.6, floatIntensity: 0.2, orbit: ctx.finePointer, cellSize: 8, exposure: 1.6, contrast: 1.1 };
}
