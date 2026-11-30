'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createLightShow } from './light-show.js';
import { WorldCanvas } from './WorldCanvas.tsx';

// The Pico page's light show: the 3D strip running the boot.py port, the controls under it (play/pause and the effect
// chips, from light-show.js), and the live code panel the server renders (`children`, a CodePanel).
// The still shows the Twin comets effect (ruling M3-R5). Under reduced motion the strip waits for play, and so does the
// 3D strip: the still stays until the show first plays, by the Play button or a chip (rulings M3-R18, R18a).
const STILL = { src: '/projects/pico-light-show/demo-still.webp', alt: 'The 20-LED strip with a cyan and a magenta light running along it' };
// The home page's starting pose, facing you, so the strip doesn't swing round as it fades in.
const OPTIONS = { progress: 1 };

export function LightShow({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  // Only ever false → true: the 3D strip's canvas gets one context.
  const [start, setStart] = useState(false);

  useEffect(() => {
    const controls = slot.current;
    if (!controls || !root.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = createLightShow({ root: controls, codePanel: root.current.querySelector<HTMLElement>('figure[data-live]'), reduced });
    let stopWatching = () => {};
    if (!reduced) setStart(true);
    else {
      // Play and a chip both set the player playing (player.select plays too).
      const played = () => {
        if (!show.player.playing) return;
        setStart(true);
        stopWatching();
      };
      stopWatching = show.player.subscribe(played);
      played();
    }
    return () => {
      stopWatching();
      show.dispose();
    };
  }, []);

  return (
    <div ref={root} data-testid="light-show" className="max-w-[56rem] space-y-5">
      <WorldCanvas world="pico" options={OPTIONS} still={STILL} start={start} />
      <div ref={slot} />
      {children}
    </div>
  );
}
