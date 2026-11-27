import type { NextConfig } from 'next';
import { basePath, checkBasePath } from './site.config.mjs';

if (!checkBasePath(basePath)) {
  throw new Error(`BASE_PATH must be empty or look like /portfolio, with no trailing slash, not "${basePath}"`);
}

const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  // The app root is this folder, even when a parent folder holds a stray package-lock.json.
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
