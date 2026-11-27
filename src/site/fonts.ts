import type { CSSProperties } from 'react';
import type { FontKey } from '../content/types.ts';

// The typeface each project uses for its title.
export const FONTS: Record<FontKey, CSSProperties> = {
  michroma: { fontFamily: 'var(--font-michroma)' },
  mono: { fontFamily: 'var(--font-mono)' },
  hanken: { fontFamily: 'var(--font-sans)' },
  'big-shoulders': { fontFamily: 'var(--font-big-shoulders)', fontWeight: 900 },
};
