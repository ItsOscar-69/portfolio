import { projects } from '../content/projects.ts';
import { Poster } from '../site/Poster.tsx';

export function Opening() {
  return (
    <section id="opening" data-section="opening" data-effect="off" className="relative flex min-h-screen flex-col overflow-hidden">
      <div data-poster className="absolute inset-0 z-0">
        <Poster id="hero" loading="eager" className="absolute inset-0 h-full w-full object-cover" />
      </div>
      <div data-effect-slot aria-hidden="true" className="absolute inset-0 z-[6]" />
      <div data-scrim className="absolute inset-0 z-[7] bg-black/55" />
      <div data-ui className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 md:px-10">
        <h1 className="sr-only">Built with Claude Code</h1>
      </div>
      <div data-ui className="relative z-10 grid grid-cols-3 items-end px-5 pb-6 font-mono text-sm md:px-10">
        <span data-testid="project-count">{`${projects.length} projects`}</span>
        <span className="text-center text-[var(--muted)]">Scroll</span>
        <span aria-hidden="true" />
      </div>
    </section>
  );
}
