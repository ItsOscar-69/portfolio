import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectOptions } from '../../src/chapters/effects/options.ts';
import type { EffectKind } from '../../src/chapters/effects/options.ts';
import { projects } from '../../src/content/projects.ts';
import type { Project } from '../../src/content/types.ts';
import { withBase } from '../../src/lib/base.ts';
import { PARTICLE_SIZE, SHAPE_BASE, stageLayout } from '../../src/lib/shapes.ts';
import { particleCount } from '../../src/lib/tier.js';

afterEach(() => vi.unstubAllEnvs());

const halcyon = projects.find((p) => p.homeEffect === 'chrome-object')!;
const pi = projects.find((p) => p.homeEffect === 'ascii-object')!;
const WORDS = 'blob:http://localhost:4173/words';
const ctx = (over: Partial<Parameters<typeof effectOptions>[1]> = {}) => ({ aspect: 1.6, tier: 'low', wordsUrl: WORDS, finePointer: true, ...over });

const KINDS: [EffectKind, 'words' | 'body' | 'pi', Project | undefined][] = [
  ['particle-object', 'words', undefined],
  ['chrome-object', 'body', halcyon],
  ['ascii-object', 'pi', pi],
];
const ASPECTS = [1.6, 1, 375 / 812];

// Canvas UI widens a portrait camera: tan(fov / 2) grows by (1 + (1 - aspect) / 4) / aspect. Landscape is left alone.
const widened = (fov: number, aspect: number) => {
  if (aspect >= 1) return fov;
  const t = Math.tan((fov * Math.PI) / 360) * (1 + (1 - aspect) / 4) / aspect;
  return (Math.atan(t) * 360) / Math.PI;
};

describe('effectOptions', () => {
  it('gives every kind the shared values', () => {
    for (const [kind, shape, project] of KINDS) {
      for (const aspect of ASPECTS) {
        const o = effectOptions(kind, ctx({ aspect, project }));
        const layout = stageLayout(shape, aspect);
        expect(o.dracoDecoderPath, kind).toBe(withBase('/draco/'));
        expect(o.zoom, kind).toBe(false);
        expect(o.background, kind).toBe('');
        expect(o.cameraDistance, kind).toBe(4);
        expect(o.scale, kind).toBe(layout.scale);
        expect(o.xOffset, kind).toBe(layout.xOffset);
        // Canvas UI lifts its model 0.3 units above the centre, so the offset takes that back off.
        expect(o.yOffset as number, kind).toBeCloseTo(layout.yOffset - 0.3, 12);
      }
    }
  });

  it('keeps fov 55 on landscape and square screens', () => {
    for (const [kind, , project] of KINDS) {
      for (const aspect of [1.6, 1]) expect(effectOptions(kind, ctx({ aspect, project })).fov, kind).toBe(55);
    }
  });

  it("narrows the fov on portrait screens so Canvas UI's widening brings it back to 55", () => {
    for (const [kind, , project] of KINDS) {
      for (const aspect of [0.9, 375 / 812, 0.3]) {
        const fov = effectOptions(kind, ctx({ aspect, project })).fov as number;
        expect(fov, `${kind} at ${aspect}`).toBeLessThan(55);
        expect(widened(fov, aspect), `${kind} at ${aspect}`).toBeCloseTo(55, 9);
      }
    }
  });

  it("never leaves dracoDecoderPath at Canvas UI's gstatic default, and puts the base path on it", () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/portfolio');
    for (const [kind, , project] of KINDS) {
      const path = effectOptions(kind, ctx({ project })).dracoDecoderPath;
      expect(path, kind).toBe('/portfolio/draco/');
      expect(String(path), kind).not.toMatch(/gstatic|https?:/);
    }
  });

  it('builds Particle Object from the words image, matched to the stage particles', () => {
    for (const tier of ['high', 'mid', 'low']) {
      expect(effectOptions('particle-object', ctx({ tier }))).toMatchObject({
        src: WORDS,
        count: particleCount(SHAPE_BASE, tier),
        size: PARTICLE_SIZE,
        color: '',
        orbit: false,
        floatIntensity: 0.2,
        rotationIntensity: 0.1,
      });
    }
    expect(effectOptions('particle-object', ctx({ tier: 'low' })).count).toBe(8000);
  });

  it("builds Chrome Object from HALCYON's silhouette, lit by its accent", () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/portfolio');
    expect(effectOptions('chrome-object', ctx({ project: halcyon }))).toMatchObject({
      src: '/portfolio/projects/halcyon-somatics/body-silhouette.svg',
      tint: '',
      highlight: '#6fd6d2',
      orbit: false,
      floatIntensity: 0.2,
      rotationIntensity: 0.15,
    });
  });

  it('builds ASCII Object from the Pi model, coloured and rocking rather than spinning', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/portfolio');
    expect(effectOptions('ascii-object', ctx({ project: pi }))).toMatchObject({
      src: '/portfolio/projects/ascii-mirror/pi-assembly-draco.glb',
      colored: true,
      autoRotate: false,
      rotationIntensity: 0.6,
      floatIntensity: 0.2,
    });
  });

  it("draws the Pi's dark board and AI HAT+ in finer, brighter characters than ASCII Object's defaults", () => {
    expect(effectOptions('ascii-object', ctx({ project: pi }))).toMatchObject({ cellSize: 8, exposure: 1.6, contrast: 1.1 });
  });

  it('lets only ASCII Object orbit, and only with a fine pointer', () => {
    for (const [kind, , project] of KINDS) {
      for (const finePointer of [true, false]) {
        const { orbit } = effectOptions(kind, ctx({ project, finePointer }));
        expect(orbit, `${kind}, finePointer ${finePointer}`).toBe(kind === 'ascii-object' ? finePointer : false);
      }
    }
  });

  it('needs a project with a homeSrc for Chrome Object and ASCII Object', () => {
    expect(() => effectOptions('chrome-object', ctx())).toThrow(/chrome-object/);
    expect(() => effectOptions('ascii-object', ctx({ project: { ...pi, homeSrc: undefined } }))).toThrow(/ascii-object/);
  });
});
