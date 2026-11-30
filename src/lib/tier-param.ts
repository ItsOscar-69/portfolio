export type Tier = 'high' | 'mid' | 'low';

const TIERS: readonly Tier[] = ['high', 'mid', 'low'];

/** `?tier=high|mid|low` in a query string, which overrides the device's own tier (the stage's and the demos'). */
export function tierParam(search: string): Tier | undefined {
  const value = new URLSearchParams(search).get('tier');
  return TIERS.find((t) => t === value);
}
