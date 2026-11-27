import type { CSSProperties } from 'react';
import type { FontKey, Project, SectionPicture as SectionPictureData } from '../content/types.ts';
import { chapterLabel } from '../content/format.ts';
import { Poster } from '../site/Poster.tsx';
import { TopBar } from '../site/TopBar.tsx';
import { Credit } from './Credit.tsx';
import { Facts } from './Facts.tsx';
import { NextProject } from './NextProject.tsx';
import { Section } from './Section.tsx';
import { SectionPicture } from './SectionPicture.tsx';
import { Timeline } from './Timeline.tsx';
import { TryIt } from './TryIt.tsx';

const FONTS: Record<FontKey, CSSProperties> = {
  michroma: { fontFamily: 'var(--font-michroma)' },
  mono: { fontFamily: 'var(--font-mono)' },
  hanken: { fontFamily: 'var(--font-sans)' },
  'big-shoulders': { fontFamily: 'var(--font-big-shoulders)', fontWeight: 900 },
};

export function ProjectPage({ project, index, next }: { project: Project; index: number; next: Project }) {
  const { id, pictures } = project;
  const paragraphs = project.summary.split(/\n\s*\n/);
  const pic = (p: SectionPictureData | undefined) => (p ? <SectionPicture id={id} picture={p} /> : undefined);
  return (
    <div style={{ backgroundColor: project.colour.tint }} className="min-h-screen text-[var(--text)]">
      <main>
      <div className="relative">
        <Poster id={id} className="block h-[60vh] w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/80" />
        <div className="absolute inset-x-0 top-0"><TopBar back /></div>
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-5 pb-8 md:px-10">
          <p className="mb-2 text-sm" style={{ color: project.colour.accent }}>{chapterLabel(index, project.date)}</p>
          <h1 className="text-4xl leading-tight md:text-6xl" style={FONTS[project.font]}>{project.title}</h1>
          <p className="mt-3 text-lg md:text-2xl">{project.headline}</p>
        </div>
      </div>
        <section className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-[1fr_18rem] md:gap-14 md:px-10 md:py-14">
          <div className="min-w-0 space-y-4">
            {paragraphs.map((t, i) => (
              <p key={t} className={i === 0 ? 'text-xl leading-relaxed md:text-2xl' : 'text-base leading-relaxed text-[var(--muted)]'}>{t}</p>
            ))}
          </div>
          <Facts project={project} />
        </section>
        <Section title="The idea" picture={pic(pictures.idea)}><p className="leading-relaxed">{project.idea}</p></Section>
        <Section title="Who did what" picture={pic(pictures.credit)} flip><Credit credit={project.credit} /></Section>
        <Section title="What's inside" picture={pic(pictures.inside)}><p className="leading-relaxed">{project.inside}</p></Section>
        <Section title="How it was made" picture={pic(pictures.timeline)} flip><Timeline steps={project.timeline} /></Section>
        <TryIt project={project} />
        <NextProject next={next} />
      </main>
    </div>
  );
}
