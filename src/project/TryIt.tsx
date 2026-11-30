import type { Project } from '../content/types.ts';
import { LayersDemo } from '../demos/LayersDemo.tsx';
import { LightShow } from '../demos/LightShow.tsx';
import { Mirror } from '../demos/Mirror.tsx';
import { ModelViewer } from '../demos/ModelViewer.tsx';
import { PeelDesign } from '../demos/PeelDesign.tsx';
import { SweepPanels } from '../demos/SweepPanels.tsx';
import { withBase } from '../lib/base.ts';
import { Poster } from '../site/Poster.tsx';
import { CodePanel } from './CodePanel.tsx';
import { HalcyonTerms } from './HalcyonTerms.tsx';
import { LayerStack } from './LayerStack.tsx';
import { pictureAttrs } from './SectionPicture.tsx';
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
      ) : project.demo === 'ascii-mirror' ? (
        <div className="space-y-12">
          {/* The drawing is the centred still of the build (ruling M3-R4), not the home page's poster. */}
          <SweepPanels
            drawing={{ ...pictureAttrs('projects/ascii-mirror/sweep-drawing.webp'), alt: 'The Pi 5 build drawn in coloured ASCII characters', caption: 'The build as ASCII, the way the home page draws it' }}
            photo={{ ...pictureAttrs('projects/ascii-mirror/pi-side.webp'), alt: 'The Pi 5 build from the side, with the camera in its printed mount and its ribbon cable looping over the top', caption: 'The real build, from the side' }}
          />
          <ModelViewer
            model="/projects/ascii-mirror/pi-assembly.glb"
            poster={{ ...pictureAttrs('projects/ascii-mirror/model-poster.webp'), alt: 'A 3D model of the Pi 5 build: the case, the Pi, the AI HAT+, the printed mount and the camera' }}
            caption="Drag to turn it. Pick a part to light it up."
          />
          <div className="mirror-demo">
            <h3 className="text-xl font-medium">Try the mirror</h3>
            <p className="mt-2 text-[var(--muted)]">It runs in your browser. Nothing is recorded or sent anywhere.</p>
            <Mirror />
          </div>
        </div>
      ) : project.demo === 'layers' ? (
        <div className="space-y-12">
          <LayersDemo />
          {/* The design is portrait, so its width is capped to keep it within most of the screen's height. */}
          <div className="max-w-[min(34rem,70svh)]">
            <PeelDesign design={<LayerStack />} skeleton={<LayerStack only={['SHIRT', 'SKELETON']} />} />
          </div>
        </div>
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
