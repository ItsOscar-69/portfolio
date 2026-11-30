import { TERMS, TERMS_INTRO } from '../content/halcyon-terms.ts';
import { DecryptTerms } from '../demos/DecryptTerms.tsx';

// The "Terms of installation" from the live HALCYON page, as real HTML under the frame, with Decrypt Reveal on the list.
export function HalcyonTerms() {
  return (
    <div data-testid="halcyon-terms" className="mt-12">
      <h3 className="mb-3 text-xl font-medium md:text-2xl">Terms of installation</h3>
      <p className="mb-8 max-w-prose leading-relaxed text-[var(--muted)]">{TERMS_INTRO}</p>
      <DecryptTerms>
        <ol className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {TERMS.map((t) => (
            <li key={t.num} className="text-sm leading-relaxed text-[var(--muted)]">
              <span className="mb-1 block font-mono text-xs tracking-[0.2em] text-[var(--text)]">{t.num}</span> {t.text}
            </li>
          ))}
        </ol>
      </DecryptTerms>
    </div>
  );
}
