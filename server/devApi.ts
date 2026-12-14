// Vite dev-server middleware so `npm run dev` serves /api/* like Vercel does.
// The relay and sync use in-memory storage in development unless Upstash variables are set.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin } from 'vite';
import { handleExtract } from './extract.ts';
import { handleGmail } from './gmail.ts';
import { handleRelay, handleSync, kvFromEnv, memoryKv } from './relay.ts';
import { handleTranscribe } from './transcribe.ts';

type Handler = (request: Request, ip: string) => Promise<Response>;

function route(path: string, handler: Handler) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const host = req.headers.host ?? 'localhost';
    const request = new Request(`http://${host}${path}${(req.url ?? '').replace(/^\/(?=\?|$)/, '')}`, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
    });
    const response = await handler(request, req.socket.remoteAddress ?? 'local');
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(await response.text());
  };
}

export function devApi(): Plugin {
  return {
    name: 'briefready-dev-api',
    configureServer(server) {
      // Keys for local use can live in .env.local (git-ignored). Server only: nothing here reaches the browser.
      const env = { ...loadEnv(server.config.mode, server.config.root, ['BRIEFREADY_', 'UPSTASH_', 'KV_']), ...process.env };
      const kv = kvFromEnv(env) ?? memoryKv();
      server.middlewares.use('/api/extract', route('/api/extract', (r, ip) => handleExtract(r, env, ip)));
      server.middlewares.use('/api/transcribe', route('/api/transcribe', (r, ip) => handleTranscribe(r, env, ip)));
      server.middlewares.use('/api/relay', route('/api/relay', (r, ip) => handleRelay(r, kv, ip)));
      server.middlewares.use('/api/sync', route('/api/sync', (r, ip) => handleSync(r, kv, ip)));
      server.middlewares.use('/api/gmail', route('/api/gmail', (r, ip) => handleGmail(r, env, ip)));
    },
  };
}
