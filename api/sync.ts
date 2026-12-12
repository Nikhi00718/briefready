// Vercel Node function: /api/sync (sealed snapshot shared by the freelancer's devices). See server/relay.ts.
import { handleSync, kvFromEnv } from '../server/relay.js';

const kv = kvFromEnv(process.env);
const ipOf = (r: Request) => (r.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || r.headers.get('x-real-ip') || 'unknown';

export const GET = (request: Request) => handleSync(request, kv, ipOf(request));
export const PUT = (request: Request) => handleSync(request, kv, ipOf(request));
