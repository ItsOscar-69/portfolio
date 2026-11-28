'use client';

import { openMenu } from '../chapters/ChapterMenu.tsx';

export function ProjectsButton({ className }: { className?: string }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={(e) => openMenu(e.currentTarget)} className={className}>Projects</button>
  );
}
