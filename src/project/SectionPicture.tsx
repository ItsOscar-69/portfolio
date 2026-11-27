import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isCode } from '../content/types.ts';
import type { Picture, SectionPicture as SectionPictureData } from '../content/types.ts';
import { withBase } from '../lib/base.ts';

const caption = 'mt-3 text-sm text-[var(--muted)]';

// The lines of a project's code file, read at build time.
function excerpt(id: string, file: string, [first, last]: [number, number]): string {
  const text = readFileSync(path.join(process.cwd(), 'public', 'projects', id, file), 'utf8');
  return text.split(/\r?\n/).slice(first - 1, last).join('\n');
}

export function SectionPicture({ id, picture }: { id: string; picture: SectionPictureData | Picture }) {
  if (isCode(picture)) {
    return (
      <figure>
        <pre
          data-testid="code-excerpt"
          tabIndex={0}
          className="overflow-x-auto rounded border border-[var(--hairline)] bg-black/40 p-4 text-sm leading-relaxed"
          style={{ fontFamily: 'var(--font-mono)' }}
        >{excerpt(id, picture.code, picture.lines)}</pre>
        <figcaption className={caption}>{picture.caption}</figcaption>
      </figure>
    );
  }
  return (
    <figure>
      <img src={withBase(`/${picture.src}`)} alt={picture.alt} loading="lazy" className="h-auto w-full rounded border border-[var(--hairline)]" />
      <figcaption className={caption}>{picture.caption}</figcaption>
    </figure>
  );
}
