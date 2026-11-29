'use client';

import { projects } from '../content/projects.ts';
import { useHome } from './home-store.ts';
import { openMenu } from './ChapterMenu.tsx';
import { scrollToSection } from './scroll-to.ts';

const num = (i: number) => String(i + 1).padStart(2, '0');

/** The site's signature: four numbered lines, the current one in its project's accent. A pill on phones. */
export function ChapterIndex() {
  const current = useHome((s) => s.current);
  const stripColour = useHome((s) => s.strip.colour);
  // sections: 0 is the opening, 1 to 4 the chapters, 5 About.
  const active = current >= 1 && current <= projects.length ? current - 1 : -1;
  // Pico's line follows the strip's live colour while it plays, and keeps its accent otherwise (spec §4.4).
  const colourOf = (i: number) => (projects[i].homeEffect === 'pico' ? (stripColour ?? projects[i].colour.accent) : projects[i].colour.accent);

  const label = active >= 0
    ? `${num(active)} · ${projects[active].shortTitle ?? projects[active].title}`
    : current > projects.length ? 'About this site' : 'Projects';

  return (
    <>
      <nav aria-label="Chapters" data-testid="chapter-index" className="fixed bottom-6 right-10 z-20 hidden flex-col items-end gap-1 md:flex">
        {projects.map((p, i) => {
          const on = i === active;
          return (
            <button
              key={p.id}
              type="button"
              data-testid="index-line"
              aria-label={`${num(i)} ${p.title.toUpperCase()}`}
              aria-current={on ? 'true' : undefined}
              onClick={() => scrollToSection(i + 1)}
              style={{ color: on ? colourOf(i) : undefined }}
              className="group flex items-center gap-3 py-1 font-mono text-xs text-[var(--muted)] hover:text-[var(--text)] focus-visible:text-[var(--text)]"
            >
              <span aria-hidden="true" className={`h-px w-10 origin-right bg-current transition-transform duration-300 ${on ? '' : 'scale-x-50 group-hover:scale-x-80 group-focus-visible:scale-x-80'}`} />
              <span aria-hidden="true">{num(i)}</span>
            </button>
          );
        })}
      </nav>
      <button
        type="button"
        data-testid="index-pill"
        aria-haspopup="dialog"
        onClick={(e) => openMenu(e.currentTarget)}
        className="fixed bottom-4 right-4 z-20 flex items-center gap-3 whitespace-nowrap rounded-full border border-[var(--hairline)] bg-black/70 px-4 py-2.5 font-mono text-xs text-[var(--text)] backdrop-blur md:hidden"
      >
        <span aria-hidden="true" className="flex flex-col gap-[3px]">
          {projects.map((p, i) => (
            <span key={p.id} className="h-px w-3" style={{ background: i === active ? colourOf(i) : 'var(--muted)' }} />
          ))}
        </span>
        <span>{label}</span>
      </button>
    </>
  );
}
