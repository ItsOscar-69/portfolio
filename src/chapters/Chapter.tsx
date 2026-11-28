import Link from 'next/link';
import type { Project } from '../content/types.ts';
import { chapterLabel } from '../content/format.ts';
import { FONTS } from '../site/fonts.ts';
import { Poster } from '../site/Poster.tsx';

export function Chapter({ project, index }: { project: Project; index: number }) {
  const { id, title, hook, badge, colour } = project;
  return (
    <section id={id} data-chapter={id} data-section={id} data-effect="off" style={{ backgroundColor: colour.tint }} className="relative flex min-h-screen items-end overflow-hidden">
      <div data-poster className="absolute inset-0 z-0">
        <Poster id={id} className="absolute inset-0 h-full w-full object-cover" />
      </div>
      <div data-effect-slot aria-hidden="true" className="absolute inset-0 z-[6]" />
      <div data-scrim className="absolute inset-0 z-[7] bg-gradient-to-t from-black/90 via-black/60 to-black/30" />
      <div data-ui className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-12 pt-24 md:px-10 md:pb-16">
        <p className="mb-3 flex items-center gap-3 font-mono text-sm" style={{ color: colour.accent }}>
          <span data-testid="chapter-label">{chapterLabel(index, project.date)}</span>
          {badge && <span data-testid="badge" className="rounded-full border border-current px-2 py-0.5 text-xs">{badge}</span>}
        </p>
        <h2 className="text-4xl leading-tight md:text-7xl" style={FONTS[project.font]}>{title}</h2>
        <p className="mt-4 max-w-2xl text-lg md:text-2xl">{hook}</p>
        <Link href={`/projects/${id}/`} prefetch={false} className="mt-8 inline-block rounded-full border border-white/60 px-6 py-3 hover:bg-white/10 focus-visible:bg-white/10">Open project →</Link>
      </div>
    </section>
  );
}
