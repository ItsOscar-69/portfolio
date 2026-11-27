import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8', '.py': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4', '.ico': 'image/x-icon',
};

// Serves the files in `dir` at `base` ('' or like /portfolio), with a folder's index.html for its URL.
export function createHandler(dir, { base = '' } = {}) {
  const root = path.resolve(dir);
  const handle = (req, res) => {
    let url;
    let pathname;
    try {
      url = new URL(req.url, 'http://x');
      pathname = decodeURIComponent(url.pathname);
    } catch { res.writeHead(400).end('bad request'); return; } // a malformed escape, or a path like //
    if (pathname.includes('\0')) { res.writeHead(400).end('bad request'); return; } // fs throws on a NUL
    if (base) {
      if (pathname !== base && !pathname.startsWith(`${base}/`)) { res.writeHead(404).end('not found'); return; }
      pathname = pathname.slice(base.length);
    }
    let file = path.join(root, pathname);
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      // Like GitHub Pages: a folder's URL gets its trailing slash, so the page's relative URLs resolve.
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { location: `${url.pathname}/${url.search}` }).end(); return; }
      file = path.join(file, 'index.html');
    }
    fs.readFile(file, (err, body) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    });
  };
  // Nothing may throw out of a request: an uncaught error would stop the whole server.
  return (req, res) => {
    try { handle(req, res); } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  };
}

// Serves `dir` on a free port on 127.0.0.1, for tools that drive a browser against it.
export function serveDir(dir) {
  const server = http.createServer(createHandler(dir));
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((done) => server.close(done)),
  })));
}
