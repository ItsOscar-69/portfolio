import { it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serveDir } from '../../tools/lib/static-server.mjs';

let dir;
let server;

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'static-server-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><h1>ok</h1>');
  server = await serveDir(dir);
});

afterAll(async () => {
  await server?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const get = (p) => fetch(server.url + p, { redirect: 'manual' });

it('serves a folder index', async () => {
  expect((await get('/')).status).toBe(200);
});

it('rejects a NUL in the path with a 400 and keeps serving', async () => {
  expect((await get('/%00')).status).toBe(400);
  expect((await get('/')).status).toBe(200);
});

it('rejects a path the URL parser refuses with a 400 and keeps serving', async () => {
  expect((await get('//')).status).toBe(400);
  expect((await get('/')).status).toBe(200);
});

it('refuses a path that climbs out of the folder', async () => {
  expect((await get('/..%2f..%2fx')).status).toBe(403);
});
