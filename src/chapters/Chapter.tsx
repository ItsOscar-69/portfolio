import Link from 'next/link';
import type { Project } from '../content/types.ts';
import { chapterLabel } from '../content/format.ts';
import { FONTS } from '../site/fonts.ts';
import { Poster } from '../site/Poster.tsx';
import { DecodeTitle } from './DecodeTitle.tsx';
import { NowPlaying } from './NowPlaying.tsx';

export function Chapter({ project, index }: { project: Project; index: number }) {
  const { id, title, hook, badge, colour, homeEffect } = project;
  const pico = homeEffect === 'pico';
  // The stage's own rest scenes follow the pointer, so a sideways drag reaches them on a phone, while a vertical swipe
  // still scrolls and a pinch still zooms (spec §4.3).
  const drag = pico || homeEffect === 'layers' ? ' touch-pan-y touch-pinch-zoom' : '';
  return (
    <section id={id} data-chapter={id} data-section={id} data-effect="off" data-pico={pico ? 'stopped' : undefined} style={{ backgroundColor: colour.tint }} className={`relative flex min-h-screen items-end overflow-hidden${drag}`}>
      <div data-poster className="absolute inset-0 z-0">
        <Poster id={id} className="absolute inset-0 h-full w-full object-cover" />
      </div>
      {/* One screen tall and centred, like the stage canvas at rest, so Canvas UI fits the effect to the same box as the
          particles even when the text makes the section taller than the screen. */}
      <div data-effect-slot aria-hidden="true" className="absolute inset-x-0 top-1/2 z-[6] h-lvh -translate-y-1/2" />
      <div data-scrim className="chapter-scrim absolute inset-0 z-[7]" />
      <div data-ui className="relative z-10 w-full px-5 pb-24 pt-20 md:px-10 md:pb-16 md:w-[60%] lg:w-[45%]">
        <div className="mb-3 flex items-center gap-3 font-mono text-sm" style={{ color: colour.accent }}>
          <p data-testid="chapter-label">{chapterLabel(index, project.date)}</p>
          {badge && <span data-testid="badge" className="rounded-full border border-current px-2 py-0.5 text-xs">{badge}</span>}
        </div>
        <h2 className="chapter-title leading-tight" style={FONTS[project.font]}>
          {id === 'halcyon-somatics' ? <DecodeTitle text={title} /> : title}
        </h2>
        <p className="chapter-hook mt-3 max-w-2xl">{hook}</p>
        {pico && <NowPlaying />}
        <Link href={`/projects/${id}/`} prefetch={false} className="mt-5 inline-block rounded-full border border-white/60 px-6 py-3 hover:bg-white/10 focus-visible:bg-white/10 md:mt-8">Open project <span aria-hidden="true">→</span></Link>
      </div>
    </section>
  );
}
