import type { Project } from '../content/types.ts';
import { LightShow } from '../demos/LightShow.tsx';
import { withBase } from '../lib/base.ts';
import { Poster } from '../site/Poster.tsx';
import { CodePanel } from './CodePanel.tsx';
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
      ) : project.demo === 'light-show' ? (
        <LightShow>
          <CodePanel id="pico-light-show" file="boot.py" caption="The boot.py the strip is running, line by line" />
        </LightShow>
      ) : (
        <div>
          <Poster id={project.id} alt={`${project.title} on this site`} className="h-auto w-full rounded border border-[var(--hairline)]" />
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
