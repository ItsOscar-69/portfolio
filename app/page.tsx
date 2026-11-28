import { projects } from '../src/content/projects.ts';
import { About } from '../src/chapters/About.tsx';
import { Chapter } from '../src/chapters/Chapter.tsx';
import { HomeClient } from '../src/chapters/HomeClient.tsx';
import { Opening } from '../src/chapters/Opening.tsx';
import { TopBar } from '../src/site/TopBar.tsx';

const TINTS = ['#050607', ...projects.map((p) => p.colour.tint), '#050607'];
const ITEMS = projects.map((p) => ({ id: p.id, title: p.title, accent: p.colour.accent }));

export default function Home() {
  return (
    <>
      <TopBar />
      <HomeClient items={ITEMS} tints={TINTS} />
      <main>
        <Opening />
        {projects.map((p, i) => <Chapter key={p.id} project={p} index={i} />)}
        <About />
      </main>
    </>
  );
}
