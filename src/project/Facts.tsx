import type { Project } from '../content/types.ts';
import { formatMonth, statusLabel } from '../content/format.ts';

const dt = 'text-sm text-[var(--muted)]';
const dd = 'mb-4 text-base';

export function Facts({ project }: { project: Project }) {
  return (
    <dl className="self-start rounded border border-[var(--hairline)] p-5">
      <dt className={dt}>Date</dt>
      <dd data-testid="fact-date" className={dd}>{formatMonth(project.date)}</dd>
      <dt className={dt}>Status</dt>
      <dd data-testid="fact-status" className={dd}>{statusLabel(project.status)}</dd>
      <dt className={dt}>Made with</dt>
      <dd data-testid="fact-made-with" className={dd}>{project.tags.join(', ')}</dd>
      <dt className={dt}>Try it</dt>
      <dd><a data-testid="fact-try-it" href="#try-it" className="underline underline-offset-4">Jump to the demo</a></dd>
    </dl>
  );
}
