import { projects } from '../src/content/projects.ts';
import { About } from '../src/chapters/About.tsx';
import { Chapter } from '../src/chapters/Chapter.tsx';
import { Opening } from '../src/chapters/Opening.tsx';

export default function Home() {
  return (
    <main>
      <Opening />
      {projects.map((p, i) => <Chapter key={p.id} project={p} index={i} />)}
      <About />
    </main>
  );
}
