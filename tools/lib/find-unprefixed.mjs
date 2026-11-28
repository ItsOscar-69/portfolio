// Finds root-relative URLs in built HTML that don't start with the base path.
// Absolute (http:, https:, mailto:, data: ...), protocol-relative (//) and #fragment URLs are fine.

/** Attribute values are HTML-escaped (React writes quotes as &quot; and &#x27;), so decode before parsing. @param {string} v */
function decodeEntities(v) {
  return v.replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
}

/** @param {string} url @param {string} basePath */
function misses(url, basePath) {
  if (!url.startsWith('/') || url.startsWith('//')) return false;
  return !(url === basePath || url.startsWith(`${basePath}/`));
}

/**
 * @param {string} html
 * @param {string} basePath e.g. '/portfolio'
 * @returns {string[]}
 */
export function findUnprefixed(html, basePath) {
  const hits = [];
  // The one exemption: Next.js itself writes <link rel="preconnect" href="/" crossorigin> (a hardcoded same-origin
  // hint, no file in it). Any other preconnect, or any other href, is still checked.
  html = html.replace(/<link\b(?=[^>]*\brel=["']?preconnect["']?)(?=[^>]*\bhref="\/")[^>]*>/gi, '');
  for (const m of html.matchAll(/\s(src|href|poster|srcset|imagesrcset|style)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const name = m[1].toLowerCase();
    const value = decodeEntities(m[2] ?? m[3]).trim();
    let urls;
    if (name === 'srcset' || name === 'imagesrcset') urls = value.split(',').map((c) => c.trim().split(/\s+/)[0]);
    else if (name === 'style') urls = [...value.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]*))\s*\)/gi)].map((u) => (u[1] ?? u[2] ?? u[3]).trim());
    else urls = [value];
    for (const u of urls) if (u && misses(u, basePath)) hits.push(u);
  }
  return hits;
}
