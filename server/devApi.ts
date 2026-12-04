// Vite dev-server middleware so `npm run dev` serves /api/extract like Vercel does.
import type { Plugin } from 'vite';
import { handleExtract } from './extract.ts';

export function devApi(): Plugin {
  return {
    name: 'briefready-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/extract', async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const request = new Request('http://localhost/api/extract', {
          method: req.method,
          headers: req.headers as Record<string, string>,
          body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
        });
        const response = await handleExtract(request, process.env, req.socket.remoteAddress ?? 'local');
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await response.text());
      });
    },
  };
}
