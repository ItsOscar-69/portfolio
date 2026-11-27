import Link from 'next/link';
import type { Project } from '../content/types.ts';
import { Poster } from '../site/Poster.tsx';

export function NextProject({ next }: { next: Project }) {
  return (
    <section className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
      <h2 className="mb-4 text-2xl font-medium md:text-3xl">Next project</h2>
      <Link href={`/projects/${next.id}/`} prefetch={false} aria-label={`Next project: ${next.title}`} className="group block">
        <Poster id={next.id} className="h-48 w-full rounded border border-[var(--hairline)] object-cover md:h-72" />
        <h3 className="mt-4 text-xl underline-offset-4 group-hover:underline group-focus-visible:underline">{next.title}</h3>
      </Link>
    </section>
  );
}
