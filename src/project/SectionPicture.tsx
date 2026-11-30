import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isCode } from '../content/types.ts';
import type { Picture, SectionPicture as SectionPictureData } from '../content/types.ts';
import { withBase } from '../lib/base.ts';
import { webpSize } from '../lib/webp-size.ts';

const caption = 'mt-3 text-sm text-[var(--muted)]';

// The lines of a project's code file, read at build time.
function excerpt(id: string, file: string, [first, last]: [number, number]): string {
  const text = readFileSync(path.join(process.cwd(), 'public', 'projects', id, file), 'utf8');
  return text.split(/\r?\n/).slice(first - 1, last).join('\n');
}

function publicFile(src: string): string {
  return path.join(process.cwd(), 'public', src);
}

/** An <img>'s source and size attributes, with every URL through withBase. */
export interface PictureAttrs { src: string; srcSet?: string; sizes?: string; width?: number; height?: number }

/**
 * The <img> attributes for a WebP in public/ (`src` relative to public/, no leading slash), read at build time: its
 * URL, its real size, and a srcset with its -900 copy when there is one. Shared with the demos in Try it, which are
 * client components and can't read the files themselves.
 */
export function pictureAttrs(src: string): PictureAttrs {
  const size = webpSize(readFileSync(publicFile(src)));
  const smallSrc = src.replace(/\.webp$/, '-900.webp');
  const smallSize = smallSrc !== src && existsSync(publicFile(smallSrc)) ? webpSize(readFileSync(publicFile(smallSrc))) : null;
  const srcSet = size && smallSize
    ? `${withBase(`/${smallSrc}`)} ${smallSize.width}w, ${withBase(`/${src}`)} ${size.width}w`
    : undefined;
  return { src: withBase(`/${src}`), srcSet, sizes: srcSet ? '(min-width: 768px) 50vw, 100vw' : undefined, width: size?.width, height: size?.height };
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
  const img = pictureAttrs(picture.src);
  return (
    <figure>
      <img
        src={img.src}
        srcSet={img.srcSet}
        sizes={img.sizes}
        width={img.width}
        height={img.height}
        alt={picture.alt}
        loading="lazy"
        className="h-auto w-full rounded border border-[var(--hairline)]"
      />
      <figcaption className={caption}>{picture.caption}</figcaption>
    </figure>
  );
}
