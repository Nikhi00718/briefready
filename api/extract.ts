// Vercel Node function: /api/extract (optional AI second read). See server/extract.ts.
import { handleExtract } from '../server/extract.js';

function ipOf(request: Request): string {
  return (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
}

export function GET(request: Request): Promise<Response> {
  return handleExtract(request, process.env, ipOf(request));
}

export function POST(request: Request): Promise<Response> {
  return handleExtract(request, process.env, ipOf(request));
}
