// Vercel Node function: /api/relay (sealed client replies). See server/relay.ts.
import { handleRelay, kvFromEnv } from '../server/relay.js';

const kv = kvFromEnv(process.env);
const ipOf = (r: Request) => (r.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || r.headers.get('x-real-ip') || 'unknown';

export const GET = (request: Request) => handleRelay(request, kv, ipOf(request));
export const POST = (request: Request) => handleRelay(request, kv, ipOf(request));
