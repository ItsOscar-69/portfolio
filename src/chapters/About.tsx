import Link from 'next/link';
import { projects } from '../content/projects.ts';
import { formatMonthShort } from '../content/format.ts';

export function About() {
  return (
    <section id="about" data-section="about" data-effect="off" className="min-h-screen">
      <div className="relative z-10 mx-auto max-w-6xl px-5 py-20 md:px-10 md:py-28">
      <p className="mb-4 font-mono text-sm text-[var(--muted)]">About this site</p>
      <h2 className="max-w-3xl text-3xl leading-tight md:text-5xl">Claude Code wrote the code. I picked the idea and the style.</h2>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--muted)]">I reviewed every milestone and asked for the changes I wanted. It was planned as a design spec first, then built one step at a time, with tests at each step.</p>
      <p className="mt-6 font-mono text-sm">Next.js · three.js · Canvas UI · no trackers, no requests to other sites</p>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">The 3D effects use <a href="https://canvasui.dev" className="underline underline-offset-4">Canvas UI</a> by David Haz. Its code is downloaded at setup and isn&apos;t in this repo.</p>
      <ul className="mt-10 max-w-xl divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {projects.map((p) => (
          <li key={p.id} className="flex items-baseline justify-between gap-4 py-3">
            <Link href={`/projects/${p.id}/`} prefetch={false} className="underline-offset-4 hover:underline focus-visible:underline">{p.title}</Link>
            <span className="font-mono text-sm text-[var(--muted)]">{formatMonthShort(p.date)}</span>
          </li>
        ))}
      </ul>
      {/* From md the chapter index is fixed in the bottom-right corner: the right padding keeps "Code on GitHub" clear of it. */}
      <footer className="mt-16 flex items-center justify-between gap-4 border-t border-[var(--hairline)] pt-6 text-sm md:pr-24">
        <span>Oscar · 2026</span>
        <a href="https://github.com/ItsOscar-69/portfolio" className="underline underline-offset-4">Code on GitHub</a>
      </footer>
      </div>
    </section>
  );
}
