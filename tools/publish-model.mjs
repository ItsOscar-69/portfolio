// Compresses the Pi 5 build (raw/pi/baseline_assembly.glb) for the site: meshopt compression with quantised geometry
// (spec §7), all 7 named parts kept. Full detail lands well under the 1.5 MB target, so nothing is simplified.
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { dedup, weld, prune, meshopt, draco } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { Quaternion, Vector3 } from 'three';
import { PARTS } from '../src/lib/pi-parts.js';

const SRC = 'raw/pi/baseline_assembly.glb';
const OUT = 'public/projects/ascii-mirror/pi-assembly.glb';
const OUT_DRACO = 'public/projects/ascii-mirror/pi-assembly-draco.glb';
const LIMIT = 1.5 * 1024 * 1024;

// The Draco copy is posed for the home page, where ASCII Object and the stage's particles show the file as it is. The
// CAD model is Z-up, so it would face the camera top-on and read as a flat box. Stood up (-90° about x), turned 35° to
// show its right side, and tipped 52° towards the camera (Canvas UI's camera looks up 14°, which leaves 38°), the
// camera sees the case, the board and the AI HAT+ from above and to the front right, like the model viewer's view.
const DEG = Math.PI / 180;
const POSE = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 52 * DEG)
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -35 * DEG))
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -90 * DEG));

if (!fs.existsSync(SRC)) throw new Error(`${SRC} is missing (it is gitignored; npm run media copies it there), so nothing was changed`);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(SRC);
await doc.transform(dedup(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const names = doc.getRoot().listNodes().map((n) => n.getName());
const missing = PARTS.filter((p) => !names.includes(p.node)).map((p) => p.node);
if (missing.length) throw new Error(`${SRC} is missing parts: ${missing.join(', ')}`);
await io.write(OUT, doc);
const bytes = fs.statSync(OUT).size;
if (bytes > LIMIT) throw new Error(`${OUT} is ${bytes} bytes, over the 1.5 MB target`);
console.log(`wrote ${OUT}: ${Math.round(bytes / 1024)} KB, ${names.length} parts`);

// Draco copy for Canvas UI's 3D effects, which load Draco but not meshopt. Built from a fresh read, no meshopt or
// quantize, and posed (POSE above).
const dracoIo = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule() });
const dracoDoc = await dracoIo.read(SRC);
// The pose goes on each root node (pre-multiplied, so they all turn about the model's origin), adding no node: the
// parts keep their 7 names.
for (const scene of dracoDoc.getRoot().listScenes()) {
  for (const node of scene.listChildren()) {
    const translation = new Vector3(...node.getTranslation()).applyQuaternion(POSE);
    const rotation = POSE.clone().multiply(new Quaternion(...node.getRotation()));
    node.setTranslation(translation.toArray()).setRotation(rotation.toArray());
  }
}
await dracoDoc.transform(dedup(), weld(), prune(), draco());
await dracoIo.write(OUT_DRACO, dracoDoc);
const dracoBytes = fs.statSync(OUT_DRACO).size;
if (dracoBytes > LIMIT) throw new Error(`${OUT_DRACO} is ${dracoBytes} bytes, over the 1.5 MB target`);
console.log(`wrote ${OUT_DRACO}: ${Math.round(dracoBytes / 1024)} KB`);
