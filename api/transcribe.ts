// Vercel Node function: /api/transcribe (voice notes, on request only). See server/transcribe.ts.
import { handleTranscribe } from '../server/transcribe.js';

function ipOf(request: Request): string {
  return (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
}

export function GET(request: Request): Promise<Response> {
  return handleTranscribe(request, process.env, ipOf(request));
}

export function POST(request: Request): Promise<Response> {
  return handleTranscribe(request, process.env, ipOf(request));
}
