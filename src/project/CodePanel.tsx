import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Fragment } from 'react';

// A project's whole code file, read at build time, one <span class="code-line" data-line={n}> per line inside a
// focusable <pre>, the scroll box. The light show (src/demos/light-show.js) finds the lines through the pre, puts the
// effect playing at the top of the figure and highlights the line the show is running.
export function CodePanel({ id, file, caption }: { id: string; file: string; caption: string }) {
  const text = readFileSync(path.join(process.cwd(), 'public', 'projects', id, file), 'utf8');
  const lines = text.replace(/\r?\n$/, '').split(/\r?\n/);
  return (
    <figure data-live="" data-testid="code-panel" className="code-panel">
      <pre tabIndex={0} className="max-h-[28rem] overflow-auto rounded border border-[var(--hairline)] bg-black/40 p-4 text-[13px] leading-[1.6]" style={{ fontFamily: 'var(--font-mono)' }}>
        <code>
          {lines.map((line, i) => (
            <Fragment key={i}>
              {i > 0 && '\n'}
              <span className="code-line" data-line={i + 1}>{line}</span>
            </Fragment>
          ))}
        </code>
      </pre>
      <figcaption className="mt-3 text-sm text-[var(--muted)]">{caption}</figcaption>
    </figure>
  );
}
