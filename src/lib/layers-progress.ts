// The DEAD TIRED demo's progress for the layers world (src/stage/rest/layers.js), which lies flat and face-on from
// progress FLAT and is furthest apart at 0. The demo is flat when it sits in the middle of the screen with the pointer
// at its centre, and comes apart as it scrolls away (a screen's height off centre is fully apart) and as the pointer
// moves to its edge (which lifts it back by POINTER_SPREAD, as on the home page).
//
// Both constants repeat ones that aren't exported: FLAT and POINTER_SPREAD in src/stage/rest-scenes.ts (the home page's
// rest scene), and FLAT in src/stage/rest/layers.js. Keep the three in step.
export const FLAT = 0.7;
export const POINTER_SPREAD = 0.4;

// 0 to 1; anything that isn't a positive number (a negative, NaN) counts as 0.
const unit = (v: number) => (v > 0 ? Math.min(1, v) : 0);

/**
 * `centreOffset`: (the demo's centre − the viewport's centre) / the viewport's height. `pointerDistance`: the pointer's
 * distance from the demo's centre, over half the demo's size (1 at its edge). Always between 0 and FLAT.
 */
export function layersProgress(centreOffset: number, pointerDistance: number): number {
  return FLAT * (1 - unit(Math.abs(centreOffset))) * (1 - POINTER_SPREAD * unit(pointerDistance));
}
