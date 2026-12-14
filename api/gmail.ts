// Vercel Node function: /api/gmail (OAuth code exchange for gmail.send; nothing stored). See server/gmail.ts.
import { handleGmail } from '../server/gmail.js';

const ipOf = (r: Request) => (r.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || r.headers.get('x-real-ip') || 'unknown';

export const GET = (request: Request) => handleGmail(request, process.env, ipOf(request));
export const POST = (request: Request) => handleGmail(request, process.env, ipOf(request));
