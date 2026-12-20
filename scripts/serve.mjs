#!/usr/bin/env node
/**
 * Fast, zero-dependency HTTP/1.1 static server with Brotli/Gzip compression
 * and in-memory caching for ZuKanji PWA local preview.
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.mjs', '.json', '.webmanifest', '.svg']);

// Cache compressed buffers keyed by `${filePath}:${mtimeMs}:${encoding}`
const compressedCache = new Map();

async function getCompressed(filePath, mtimeMs, encoding, rawBuf) {
  const key = `${filePath}:${mtimeMs}:${encoding}`;
  const hit = compressedCache.get(key);
  if (hit) return hit;

  const out = encoding === 'br'
    ? zlib.brotliCompressSync(rawBuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
    : zlib.gzipSync(rawBuf, { level: 6 });

  if (compressedCache.size > 300) compressedCache.clear();
  compressedCache.set(key, out);
  return out;
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain' });
    res.end('Method Not Allowed');
    return;
  }

  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  if (urlPath === '/') urlPath = '/index.html';

  const safePath = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(ROOT, safePath);

  if (!fullPath.startsWith(ROOT)) {
    console.log(`${req.method} ${urlPath} 403 (outside root)`);
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let stat;
  try {
    stat = await fs.stat(fullPath);
    if (stat.isDirectory()) {
      console.log(`${req.method} ${urlPath} 403 (directory)`);
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
  } catch {
    console.log(`${req.method} ${urlPath} 404`);
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;

  const isMutable = ext === '.html' || urlPath.endsWith('/sw.js') || ext === '.js' || ext === '.css';
  const cacheControl = isMutable ? 'no-cache' : 'public, max-age=3600';

  if (req.headers['if-none-match'] === etag) {
    console.log(`${req.method} ${urlPath} 304`);
    res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl });
    res.end();
    return;
  }

  const rawBuf = await fs.readFile(fullPath);
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    ETag: etag,
    Vary: 'Accept-Encoding',
  };

  let body = rawBuf;
  if (COMPRESSIBLE.has(ext) && rawBuf.length > 512) {
    if (acceptEnc.includes('br')) {
      body = await getCompressed(fullPath, stat.mtimeMs, 'br', rawBuf);
      headers['Content-Encoding'] = 'br';
    } else if (acceptEnc.includes('gzip')) {
      body = await getCompressed(fullPath, stat.mtimeMs, 'gzip', rawBuf);
      headers['Content-Encoding'] = 'gzip';
    }
  }

  headers['Content-Length'] = body.length;
  console.log(`${req.method} ${urlPath} 200 ${headers['Content-Encoding'] || 'raw'} ${body.length}B`);
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
  } else {
    res.end(body);
  }
});

server.keepAliveTimeout = 30000;
server.listen(PORT, HOST, () => {
  console.log(`ZuKanji server listening on http://${HOST}:${PORT}`);
});
