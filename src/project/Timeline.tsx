export function Timeline({ steps }: { steps: string[] }) {
  return (
    <ol data-testid="timeline" className="list-decimal space-y-3 pl-6 marker:text-[var(--muted)]">
      {steps.map((s, i) => <li key={i}>{s}</li>)}
    </ol>
  );
}
