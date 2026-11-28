import Link from 'next/link';
import { ProjectsButton } from './ProjectsButton.tsx';

const link = 'underline-offset-4 hover:underline focus-visible:underline';

export function TopBar({ back = false }: { back?: boolean }) {
  return (
    <header className={`flex items-center justify-between px-5 py-4 md:px-10${back ? '' : ' fixed inset-x-0 top-0 z-20'}`}>
      <Link href="/" className={`text-lg font-medium tracking-wide ${link}`}>Oscar</Link>
      <nav aria-label="Site">
        {back ? <Link href="/" className={link}>All projects</Link> : <ProjectsButton className={link} />}
      </nav>
    </header>
  );
}
