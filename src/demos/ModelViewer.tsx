'use client';

import { useEffect, useRef, useState } from 'react';
import { withBase } from '../lib/base.ts';
import type { PictureAttrs } from '../project/SectionPicture.tsx';
import { createModelViewer } from './model-viewer.js';
import { hasWebGL2 } from './page-effect.tsx';
import { NeedsWebGL } from './WorldCanvas.tsx';

// The ASCII Mirror's 3D model of the build, a thin wrapper around model-viewer.js: React renders the figure (the poster
// in its 4:3 stage, and the caption), and createModelViewer adds the parts list and, once the figure comes near the
// screen, the canvas. Leaving the page (an unmount) disposes of it, which lets its WebGL context go and puts three.js's
// ColorManagement back.
// Without WebGL2 the poster and the parts list stay, three.js and the model never load, and the note says why (spec
// §8.2, ruling M3-R1).
// `model` is root-relative, with a leading slash ('/projects/…'), and withBase adds the base path. It is the meshopt
// pi-assembly.glb, not the home page's posed Draco copy. `poster` is the img's attributes from pictureAttrs, its URL
// already through withBase.

export function ModelViewer({ model, poster, caption }: { model: string; poster: PictureAttrs & { alt: string }; caption: string }) {
  const figure = useRef<HTMLElement>(null);
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    const el = figure.current;
    if (!el) return;
    const ok = hasWebGL2();
    setWebgl(ok);
    const viewer = createModelViewer(el, { reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches, webgl: ok });
    return () => viewer.dispose();
  }, []);

  return (
    <div data-testid="model-viewer">
      <figure ref={figure} data-model={withBase(model)} className="media--model">
        <div className="model__stage">
          <img src={poster.src} srcSet={poster.srcSet} sizes={poster.sizes} width={poster.width} height={poster.height} alt={poster.alt} loading="lazy" decoding="async" />
        </div>
        <figcaption className="mt-3 text-sm text-[var(--muted)]">{caption}</figcaption>
      </figure>
      {!webgl && <NeedsWebGL />}
    </div>
  );
}
