// Client for the optional AI second read (FR-27). Sends only the Privacy-Shield
// masked text, and only when the user presses the button. Everything returned is
// a proposal that the engine runs through Quote Lock.
import { template, type AiProposal, type Brief } from '../engine';

export type AiStatus = { enabled: boolean; provider: string | null };

export async function aiStatus(): Promise<AiStatus> {
  try {
    const res = await fetch('/api/extract', { method: 'GET', headers: { accept: 'application/json' } });
    if (!res.ok) return { enabled: false, provider: null };
    const data = (await res.json()) as Partial<AiStatus>;
    return { enabled: Boolean(data.enabled), provider: typeof data.provider === 'string' ? data.provider : null };
  } catch {
    return { enabled: false, provider: null };
  }
}

export class AiError extends Error {}

export async function aiSecondRead(brief: Brief, signal?: AbortSignal): Promise<AiProposal[]> {
  const tpl = template(brief.projectType);
  const res = await fetch('/api/extract', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      text: brief.masked,
      projectType: brief.projectType,
      slots: tpl.slots.map((s) => ({ id: s.id, label: s.label })),
    }),
  });
  if (res.status === 503) throw new AiError('AI is not switched on for this site. The rules engine already reviewed everything.');
  if (res.status === 429) throw new AiError('Too many AI requests. Try again in a minute.');
  if (!res.ok) throw new AiError('The AI service did not answer. The rules engine result is unchanged.');
  const data = (await res.json()) as { proposals?: AiProposal[] };
  return Array.isArray(data.proposals) ? data.proposals : [];
}
