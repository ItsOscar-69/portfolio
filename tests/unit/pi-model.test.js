import { it, expect } from 'vitest';
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { Box3, Matrix4, Vector3 } from 'three';
import { PARTS, meshName, partFor } from '../../src/lib/pi-parts.js';
import { SHAPE_CORNERS } from '../../src/lib/shapes.ts';

const glb = fs.readFileSync('public/projects/ascii-mirror/pi-assembly.glb');
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));

it('is the compressed Pi build: 1.5 MB or less, meshopt-compressed with quantised geometry', () => {
  expect(glb.readUInt32LE(0)).toBe(0x46546c67); // "glTF"
  expect(glb.length).toBeLessThanOrEqual(1.5 * 1024 * 1024);
  expect(json.extensionsUsed).toEqual(expect.arrayContaining(['EXT_meshopt_compression', 'KHR_mesh_quantization']));
});

it('keeps all 7 named parts, and the parts table matches them exactly', () => {
  expect(json.nodes.map((n) => n.name).sort()).toEqual(PARTS.map((p) => p.node).sort());
  expect(PARTS.filter((p) => p.highlight).map((p) => p.id)).toEqual(['mount']);
});

it('finds each part by the name three.js gives it', () => {
  expect(meshName('Camera mount (printed)')).toBe('Camera_mount_(printed)');
  expect(meshName('AI HAT+ 13 TOPS')).toBe('AI_HAT+_13_TOPS');
  for (const part of PARTS) expect(partFor(meshName(part.node))).toBe(part);
  expect(partFor('Something_else')).toBeNull();
});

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

it('only the Draco copy is posed for the home page, with one turn on every part', () => {
  expect(json.nodes.every((n) => !n.rotation), 'the meshopt copy keeps the CAD pose').toBe(true);
  const turns = dracoJson.nodes.map((n) => JSON.stringify(n.rotation));
  expect(dracoJson.nodes[0].rotation).toHaveLength(4);
  expect(new Set(turns).size, 'every part turned alike').toBe(1);
});

it("SHAPE_CORNERS.pi is the posed copy's CAD box, as ASCII Object fits it and Canvas UI's camera sees it", async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
  const doc = await io.read('public/projects/ascii-mirror/pi-assembly-draco.glb');
  // The CAD box is every part's own box together; Canvas UI's fit box (Box3.setFromObject without `precise`) is each of
  // them turned with its node.
  const cad = new Box3();
  const fit = new Box3();
  const turns = doc.getRoot().listNodes().map((node) => new Matrix4().fromArray(node.getWorldMatrix()));
  doc.getRoot().listNodes().forEach((node, i) => {
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      const pos = prim.getAttribute('POSITION');
      const own = new Box3(new Vector3(...pos.getMin([])), new Vector3(...pos.getMax([])));
      cad.union(own);
      fit.union(own.clone().applyMatrix4(turns[i]));
    }
  });
  const centre = fit.getCenter(new Vector3());
  const size = fit.getSize(new Vector3());
  const largest = Math.max(size.x, size.y, size.z);
  const tilt = Math.atan2(1, 4);
  const measured = [];
  for (const x of [cad.min.x, cad.max.x]) for (const y of [cad.min.y, cad.max.y]) for (const z of [cad.min.z, cad.max.z]) {
    const p = new Vector3(x, y, z).applyMatrix4(turns[0]).sub(centre).divideScalar(largest);
    measured.push([p.x, p.y * Math.cos(tilt) + p.z * Math.sin(tilt), p.z * Math.cos(tilt) - p.y * Math.sin(tilt)]);
  }
  expect(SHAPE_CORNERS.pi).toHaveLength(8);
  measured.forEach((corner, i) => corner.forEach((v, k) => {
    const stored = SHAPE_CORNERS.pi[i][k];
    // Rounded outwards to 3 decimals, never inwards, so the fit stays on the safe side.
    expect(Math.abs(stored) - Math.abs(v), `corner ${i}, axis ${k}`).toBeGreaterThanOrEqual(0);
    expect(Math.abs(stored - v), `corner ${i}, axis ${k}`).toBeLessThan(0.001);
  }));
});
