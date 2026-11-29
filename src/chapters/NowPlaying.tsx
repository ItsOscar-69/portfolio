'use client';

import { useHome } from './home-store.ts';

// Pico's live label: the effect the strip is playing while its rest scene runs (spec §3.1). The line keeps its
// height when empty, so the chapter's text doesn't jump as the label comes and goes. Under reduced motion the strip
// never plays, so the line isn't kept either.
export function NowPlaying() {
  const effect = useHome((s) => s.strip.effect);
  return (
    <div className="mt-3 min-h-5 font-mono text-sm text-[var(--muted)] motion-reduce:hidden">
      {effect && <p data-testid="now-playing">Now playing: {effect}</p>}
    </div>
  );
}
