// The URL path the site is served from. It's '' by default, for http://localhost:4173/ or a site at a domain's root.
// Build with BASE_PATH=/portfolio for this repo's GitHub Pages site, https://itsoscar-69.github.io/portfolio/.
export const basePath = process.env.BASE_PATH ?? '';

// Next.js wants '' or a leading slash with no trailing slash.
/** @param {string} p */
export function checkBasePath(p) {
  return p === '' || /^\/[a-z0-9-]+$/.test(p);
}
