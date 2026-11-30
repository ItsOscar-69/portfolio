'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AsciiSweep, AsciiSweepProps } from '../../components/canvasui/AsciiSweep.tsx';
import type { PictureAttrs } from '../project/SectionPicture.tsx';
import { EffectBoundary, EffectReady, ShowFallback, usePageEffect } from './page-effect.tsx';

// Canvas UI's ASCII Sweep on the ASCII Mirror page: a band of glowing characters sweeps across a 4:3 box, swapping the
// drawing of the build for the photo of it and back (spec §6.2). Without HTML-in-canvas Canvas UI uses its own lighter
// version.
// - The box is 4:3, the drawing's shape (Task 4's centred still, sweep-drawing.webp, ruling M3-R4). The photo, pi-side,
//   is 4:5 portrait, so it is fitted whole (object-fit: contain) on the sweep's background, #050a07, which is the
//   drawing's own ground: the bands beside the photo read as the drawing's dark. A crop to 4:3 would cut off the camera's
//   lens and the top of its ribbon.
// - Canvas UI's panels are absolutely placed in both modes, so its box gets its height from that aspect ratio.
// - Once it's `ready` and at least 60% in view, it sweeps to the photo once by itself after 1.5 s. After that, or once
//   the button has been pressed, only the button sweeps. The button's label names what it does.
// - `off` (reduced motion, no WebGL2), `waiting`, `loading` and `failed` show the plain content, which the server
//   renders: the two pictures as captioned figures, side by side on wide screens.
// - The sweep and its caption are loaded as one figure, so while Canvas UI's chunk loads (and if it fails) the plain
//   figures show in its place, never inside it.

/** A picture's img attributes (pictureAttrs, URLs already through withBase), its alt text and its caption. */
export type SweepPicture = PictureAttrs & { alt: string; caption: string };

const NAME = 'ASCII Sweep';
const AUTO_SHARE = 0.6; // how much of the host is in view before it sweeps by itself
const AUTO_DELAY_MS = 1500;
const CAPTION = 'mt-3 text-sm text-[var(--muted)]';
const FRAME = 'overflow-hidden rounded border border-[var(--hairline)] bg-[#050a07]';

// AsciiSweep in a figure, with the caption of the picture it shows. Loaded in one piece (the last point above).
function withCaption(Sweep: typeof AsciiSweep) {
  return function CaptionedSweep({ caption, ...props }: AsciiSweepProps & { caption: string }) {
    return (
      <figure className="sweep">
        <Sweep {...props} />
        <figcaption className={CAPTION}>{caption}</figcaption>
      </figure>
    );
  };
}
const SweepFigure = dynamic(() => import('../../components/canvasui/AsciiSweep.tsx').then((m) => withCaption(m.AsciiSweep)), { ssr: false, loading: ShowFallback });

// Inside the sweep the pictures load at once: the host only mounts it near the screen, and a lazy one could be captured
// before it has loaded.
function Picture({ picture, fit, lazy = false }: { picture: SweepPicture; fit: 'cover' | 'contain'; lazy?: boolean }) {
  return (
    <img
      src={picture.src}
      srcSet={picture.srcSet}
      sizes={picture.sizes}
      width={picture.width}
      height={picture.height}
      alt={picture.alt}
      loading={lazy ? 'lazy' : undefined}
      className={`block h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`}
    />
  );
}

export function SweepPanels({ drawing, photo }: { drawing: SweepPicture; photo: SweepPicture }) {
  const box = useRef<HTMLDivElement>(null);
  const { status, setStatus } = usePageEffect(box, NAME);
  const ready = useCallback(() => setStatus('ready'), [setStatus]);
  const failed = useCallback(() => setStatus('failed'), [setStatus]);
  const [index, setIndex] = useState<0 | 1>(0);
  // Set by the one sweep it makes by itself, or by the button: from then on only the button sweeps.
  const chosen = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (status !== 'ready' || !el || chosen.current) return;
    let timer = 0;
    const view = new IntersectionObserver((entries) => {
      if (entries[entries.length - 1].intersectionRatio >= AUTO_SHARE) {
        if (timer) return;
        timer = window.setTimeout(() => {
          if (chosen.current) return;
          chosen.current = true;
          view.disconnect();
          setIndex(1);
        }, AUTO_DELAY_MS);
      } else {
        window.clearTimeout(timer); // out of view before it swept: the 1.5 s starts again next time
        timer = 0;
      }
    }, { threshold: AUTO_SHARE });
    view.observe(el);
    return () => {
      view.disconnect();
      window.clearTimeout(timer);
    };
  }, [status]);

  const toggle = () => {
    chosen.current = true;
    setIndex((i) => (i === 0 ? 1 : 0));
  };

  const plain = (
    <div className="grid gap-8 md:grid-cols-2">
      {([[drawing, 'cover'], [photo, 'contain']] as const).map(([picture, fit]) => (
        <figure key={picture.src}>
          <div className={`aspect-[4/3] ${FRAME}`}>
            <Picture picture={picture} fit={fit} lazy />
          </div>
          <figcaption className={CAPTION}>{picture.caption}</figcaption>
        </figure>
      ))}
    </div>
  );

  return (
    <div ref={box} data-page-effect={status} data-testid="sweep-host" data-index={index}>
      {status === 'loading' || status === 'ready' ? (
        <div className="space-y-4">
          {status === 'ready' && (
            <button
              type="button"
              onClick={toggle}
              className="cursor-pointer rounded-full border border-[var(--hairline)] bg-[rgb(9_9_9/0.6)] px-3.5 py-2.5 text-xs leading-none font-medium tracking-[0.04em] text-[var(--text)] hover:border-[var(--text)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {index === 0 ? 'Show the photo' : 'Show the drawing'}
            </button>
          )}
          <EffectBoundary name={NAME} fallback={plain} onError={failed}>
            <SweepFigure
              caption={(index === 0 ? drawing : photo).caption}
              alternate={<Picture picture={photo} fit="contain" />}
              index={index}
              directional
              color="#8dff9e"
              background="#050a07"
              className={`w-full ${FRAME}`}
              style={{ aspectRatio: '4 / 3' }}
            >
              <EffectReady onReady={ready} />
              <Picture picture={drawing} fit="cover" />
            </SweepFigure>
          </EffectBoundary>
        </div>
      ) : plain}
    </div>
  );
}
