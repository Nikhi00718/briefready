// Serve dist/ with the headers from vercel.json, to check the built site under its production CSP.
// Usage: npm run build && node scripts/serve-dist.mjs [port]
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.argv[2] ?? 4173);
const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(repo, 'dist');
const cfg = JSON.parse(readFileSync(join(repo, 'vercel.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.gz': 'application/gzip', '.wasm': 'application/wasm' };

createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  for (const rule of cfg.headers) {
    if (new RegExp(`^${rule.source}$`).test(path)) for (const h of rule.headers) res.setHeader(h.key, h.value);
  }
  if (path.startsWith('/api/')) {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ enabled: false }));
    return;
  }
  let file = normalize(join(root, path));
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
  res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
}).listen(port, () => console.log(`dist on http://localhost:${port}`));
