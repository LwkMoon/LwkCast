// Minimal static server for dist-offline (what `vite preview` does). Usage: node serve.mjs [port] [dir]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, normalize } from 'node:path';
const port = Number(process.argv[2] ?? 4173);
const dir = resolve(process.argv[3] ?? join(import.meta.dirname, '../../dist-offline'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm', '.task': 'application/octet-stream' };
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'); let p = normalize(decodeURIComponent(url.pathname)); if (p.endsWith('/')) p += 'index.html';
  try { const f = join(dir, p); if (!f.startsWith(dir)) throw new Error('x'); const data = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); }
  catch { res.writeHead(404); res.end('not found'); }
}).listen(port, () => console.log(`serving ${dir} on http://localhost:${port}`));
