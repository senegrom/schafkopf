/** Loopback-only HTTP server for the built site under test, not for production. */
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm',
};
const MOUNT = '/schafkopf/';

/** Serves root under /schafkopf/, as GitHub Pages does, also from some byte of a
 * file on; headers are added to every file served. intercept(name, request)
 * runs first for every request there. It may wait, to hold a response; return
 * { status } to answer with that status and no body, { body } to serve those
 * bytes under that name, or { cut } to break the connection after so many.
 * Returning nothing serves the file. */
export function createFixtureHandler({ root, headers = {}, intercept }) {
  return async (request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname.includes('\0')) throw new URIError('Invalid path');
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (!pathname.startsWith(MOUNT)) {
      response.writeHead(404).end();
      return;
    }
    const relative = pathname.slice(MOUNT.length) || 'index.html';
    const answer = await intercept?.(relative, request);
    if (answer?.status) {
      response.writeHead(answer.status).end();
      return;
    }
    const directory = resolve(root), file = resolve(directory, relative);
    if (!file.startsWith(directory + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      let body = answer?.body;
      if (body === undefined) {
        const [actualRoot, actualFile] = await Promise.all([realpath(directory), realpath(file)]);
        if (!actualFile.startsWith(actualRoot + sep)) {
          response.writeHead(403).end();
          return;
        }
        // Read first: missing files must not become empty HTTP 200 responses.
        body = await readFile(actualFile);
      }
      const all = Buffer.from(body), from = Number(/^bytes=(\d+)-$/.exec(request.headers.range)?.[1] ?? 0), part = all.subarray(from);
      response.writeHead(from ? 206 : 200, {
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
        'Content-Length': part.length,
        ...(from ? { 'Content-Range': `bytes ${from}-${all.length - 1}/${all.length}` } : {}),
        'X-Content-Type-Options': 'nosniff',
        ...headers,
      });
      if (answer?.cut === undefined) response.end(request.method === 'HEAD' ? undefined : part);
      else response.write(part.subarray(0, answer.cut), () => request.socket.destroySoon());
    } catch (error) {
      const status = ['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code) ? 404
        : ['EACCES', 'EPERM'].includes(error.code) ? 403 : 500;
      response.writeHead(status).end();
    }
  };
}

/** The built site on a free port, for a browser check: its address, and close(). */
export async function serveSite(options = {}) {
  const root = fileURLToPath(new URL('../dist/', import.meta.url));
  const server = createServer(createFixtureHandler({ root, ...options }));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${server.address().port}${MOUNT}`, close: () => new Promise(done => server.close(done)) };
}
