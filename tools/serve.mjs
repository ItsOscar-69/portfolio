// Serves the built site: node tools/serve.mjs <dir> <port> [--host]
// It's served at BASE_PATH when that's set, as GitHub Pages would. --host also listens on the local network
// and prints the address a phone on the same Wi-Fi can open.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { basePath, checkBasePath } from '../site.config.mjs';
import { createHandler } from './lib/static-server.mjs';

const args = process.argv.slice(2);
const network = args.includes('--host');
const [dir = 'out', port = '4173'] = args.filter((a) => a !== '--host');

if (!checkBasePath(basePath)) {
  console.error(`BASE_PATH must be empty or look like /portfolio, with no trailing slash, not "${basePath}"`);
  process.exit(1);
}
if (!fs.existsSync(dir)) {
  console.error(`${dir}/ doesn't exist yet. Run npm run build first.`);
  process.exit(1);
}

const server = http.createServer(createHandler(dir, { base: basePath }));
server.on('error', (err) => {
  console.error(err.message);
  process.exit(1);
});
server.listen(Number(port), network ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Serving ${dir}/ at http://localhost:${port}${basePath}/`);
  if (!network) return;
  for (const addr of Object.values(os.networkInterfaces()).flat()) {
    if (addr && addr.family === 'IPv4' && !addr.internal) console.log(`Network: http://${addr.address}:${port}${basePath}/`);
  }
});
