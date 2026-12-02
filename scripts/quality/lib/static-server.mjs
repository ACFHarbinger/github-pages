// Minimal static server for out/ that mimics GitHub Pages under a basePath.
// Used by the Cypress and Lighthouse runners so they test what GitHub Pages
// would serve (extension-less URLs, directory indexes, 404.html), with no
// extra dependency and no network access beyond 127.0.0.1.
//
//   node scripts/quality/lib/static-server.mjs [--port 4309]   # serve until Ctrl-C

import { createReadStream, existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { DEFAULT_BASE_PATH, candidateFiles } from './links.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.bib': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

const COMPRESSIBLE = /^(text\/|application\/(json|xml|javascript)|image\/svg)/;

/** Resolve a request path to a file under outDir the way GitHub Pages would, or undefined. */
export function resolveRequest(outDir, pathname, basePath = DEFAULT_BASE_PATH) {
  const realOut = realpathSync(outDir);
  return candidateFiles(pathname, basePath).find((rel) => {
    const path = join(outDir, ...rel.split('/'));
    try {
      // Never serve through the local out/github-pages symlink.
      return lstatSync(path).isFile() && realpathSync(path) === join(realOut, ...rel.split('/'));
    } catch {
      return false;
    }
  });
}

/** Start the server; resolves to `{ origin, baseUrl, close }`. */
export function startStaticServer({ outDir, basePath = DEFAULT_BASE_PATH, port = 4309, host = '127.0.0.1' }) {
  if (!existsSync(outDir)) throw new Error(`${outDir} is missing: run \`npm run build\` first.`);
  const server = createServer((request, response) => {
    let pathname;
    try {
      pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }
    if (pathname === basePath) {
      response.writeHead(301, { location: `${basePath}/` }).end();
      return;
    }
    const rel = resolveRequest(outDir, pathname, basePath);
    const send = (status, file) => {
      const path = join(outDir, file);
      const type = TYPES[extname(file)] ?? 'application/octet-stream';
      const headers = { 'content-type': type, vary: 'Accept-Encoding' };
      // Text is gzipped like GitHub Pages does, with an explicit content-length.
      // Deliberately no `cache-control: no-store`: with it, Chromium keeps the
      // 404 response of Next's RSC prefetch (`/github-pages.txt?_rsc=...`)
      // pending forever, so "network idle" never comes (Lighthouse, Playwright).
      if (COMPRESSIBLE.test(type) && /\bgzip\b/.test(request.headers['accept-encoding'] ?? '')) {
        const body = gzipSync(readFileSync(path));
        response.writeHead(status, { ...headers, 'content-encoding': 'gzip', 'content-length': body.length });
        response.end(request.method === 'HEAD' ? undefined : body);
        return;
      }
      response.writeHead(status, { ...headers, 'content-length': statSync(path).size });
      if (request.method === 'HEAD') response.end();
      else createReadStream(path).pipe(response);
    };
    if (rel) send(200, rel);
    else if (existsSync(join(outDir, '404.html'))) send(404, '404.html');
    else response.writeHead(404).end('Not found');
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const origin = `http://${host === '0.0.0.0' ? 'localhost' : host}:${server.address().port}`;
      resolve({
        origin,
        baseUrl: `${origin}${basePath}`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const index = process.argv.indexOf('--port');
  const port = Number(index >= 0 ? process.argv[index + 1] : process.env.QUALITY_PORT ?? 4309);
  const { baseUrl } = await startStaticServer({ outDir: join(process.cwd(), 'out'), port });
  console.log(`Serving out/ at ${baseUrl}/ (Ctrl-C to stop)`);
}
