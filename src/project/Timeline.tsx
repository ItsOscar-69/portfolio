export function Timeline({ steps }: { steps: string[] }) {
  return (
    <ol data-testid="timeline" className="list-decimal space-y-3 pl-6 marker:text-[var(--muted)]">
      {steps.map((s) => <li key={s}>{s}</li>)}
    </ol>
  );
}
