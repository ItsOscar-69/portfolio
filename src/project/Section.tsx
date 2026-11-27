import type { ReactNode } from 'react';

// A heading and its text, with an optional picture beside it (below it on phones).
// `flip` puts the picture on the left on wide screens. With no picture the text runs full width.
export function Section({ id, title, picture, flip = false, children }: {
  id?: string; title: string; picture?: ReactNode; flip?: boolean; children: ReactNode;
}) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
      <div className={picture ? 'grid items-start gap-8 md:grid-cols-2 md:gap-14' : ''}>
        <div className={`min-w-0 ${flip ? 'md:order-2' : ''}`}>
          <h2 className="mb-4 text-2xl font-medium md:text-3xl">{title}</h2>
          {children}
        </div>
        {picture ? <div className={`min-w-0 ${flip ? 'md:order-1' : ''}`}>{picture}</div> : null}
      </div>
    </section>
  );
}
