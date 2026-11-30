import type { Project } from '../content/types.ts';
import { withBase } from '../lib/base.ts';
import { Poster } from '../site/Poster.tsx';
import { HalcyonTerms } from './HalcyonTerms.tsx';
import { Section } from './Section.tsx';

export function TryIt({ project }: { project: Project }) {
  return (
    <Section id="try-it" title="Try it">
      {project.demo === 'halcyon-frame' ? (
        <div>
          <iframe
            title="The live HALCYON SOMATICS page"
            src={withBase('/halcyon/index.html')}
            loading="lazy"
            className="h-[70vh] w-full rounded border border-[var(--hairline)] bg-black"
          />
        </div>
      ) : (
        <div>
          <Poster id={project.id} alt={`${project.title} on this site`} className="h-auto w-full rounded border border-[var(--hairline)]" />
          <p className="mt-4 text-[var(--muted)]">The live demo arrives in milestone 3</p>
        </div>
      )}
      {project.links && project.links.length > 0 && (
        <ul className="mt-4 space-y-2">
          {project.links.map((l) => (
            <li key={l.href}>
              <a href={l.href.startsWith('/') ? withBase(l.href) : l.href} className="underline underline-offset-4">{l.label}</a>
            </li>
          ))}
        </ul>
      )}
      {project.demo === 'halcyon-frame' && <HalcyonTerms />}
    </Section>
  );
}
