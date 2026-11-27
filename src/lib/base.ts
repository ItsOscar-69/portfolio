// Prefixes a root-relative URL with the base path, for every URL Next.js doesn't prefix itself:
// plain <img> and <picture> sources, posters, models, the Draco decoder, layer images, boot.py and the HALCYON iframe.
export function withBase(path: string): string {
  if (!path.startsWith('/')) throw new Error(`withBase needs a path that starts with "/", not "${path}"`);
  // Next.js inlines this exact expression at build time, so it must stay written out in full.
  return (process.env.NEXT_PUBLIC_BASE_PATH ?? '') + path;
}
