import { projects } from '../content/projects.ts';
import { numberWord } from '../content/format.ts';
import { Poster } from '../site/Poster.tsx';
import { TopBar } from '../site/TopBar.tsx';

export function Opening() {
  return (
    <section id="opening" className="relative flex min-h-screen flex-col overflow-hidden">
      <Poster id="hero" loading="eager" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-black/55" />
      <div className="relative z-10"><TopBar /></div>
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 md:px-10">
        <h1 className="text-4xl font-medium uppercase leading-tight tracking-wide md:text-7xl">Built with Claude Code</h1>
        <p className="mt-4 max-w-2xl text-lg md:text-2xl">{`${numberWord(projects.length)} things I made with Claude Code in 2026, and who did what`}</p>
      </div>
      <div className="relative z-10 grid grid-cols-3 items-end px-5 pb-6 font-mono text-sm md:px-10">
        <span data-testid="project-count">{`${projects.length} projects`}</span>
        <span className="text-center text-[var(--muted)]">Scroll</span>
      </div>
    </section>
  );
}
