import { withBase } from '../lib/base.ts';

// The still poster for a project (or "hero"): the portrait crop on tall screens, the landscape one otherwise.
export function Poster({ id, alt = '', className }: { id: string; alt?: string; className?: string }) {
  return (
    <picture>
      <source media="(orientation: portrait)" srcSet={withBase(`/posters/${id}-portrait.webp`)} />
      <img src={withBase(`/posters/${id}.webp`)} alt={alt} loading="lazy" className={className} />
    </picture>
  );
}
