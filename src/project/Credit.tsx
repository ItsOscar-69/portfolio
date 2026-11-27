import type { Project } from '../content/types.ts';

function Box({ testId, who, children }: { testId: string; who: string; children: string }) {
  return (
    <div data-testid={testId} className="rounded border border-[var(--hairline)] p-5">
      <h3 className="mb-2 text-lg font-medium">{who}</h3>
      <p className="text-[var(--muted)]">{children}</p>
    </div>
  );
}

export function Credit({ credit }: { credit: Project['credit'] }) {
  return (
    <div className="grid gap-4">
      <Box testId="credit-me" who="Me">{credit.me}</Box>
      <Box testId="credit-claude" who="Claude Code">{credit.claude}</Box>
    </div>
  );
}
