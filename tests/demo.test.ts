// The demo workspace (src/ui/demo.ts): three sample briefs built with the app's own steps, at the stages
// a visitor should be able to explore without an account.
import { describe, expect, it } from 'vitest';
import { lateStatus, validateQuestionPayload, waitingBoard, waitingOn } from '../src/engine';
import { checkProfile, upiLink } from '../src/engine/invoice';
import { buildDemo, DEMO_PAYEE, isDemo } from '../src/ui/demo';

const now = new Date('2026-12-12T12:00:00Z');

describe('demo workspace', () => {
  const [bakery, logo, clinic] = buildDemo('Nikhil', now);

  it('builds three demo briefs, marked as demo', () => {
    for (const b of [bakery, logo, clinic]) {
      expect(isDemo(b.id)).toBe(true);
      expect(b.title).toMatch(/\(demo\)$/);
      expect(b.notes).toMatch(/demo workspace/);
      expect(b.freelancerName).toBe('Nikhil');
    }
  });

  it('bakery: questions sent in Hindi three days ago, a reminder is due', () => {
    expect(bakery.clientLang).toBe('hi');
    expect(bakery.agent.state).toBe('awaiting-client');
    const wait = waitingOn(bakery, now);
    expect(wait.map((w) => w.kind)).toEqual(['answers']);
    expect(wait[0].nudge.state).toBe('ready');
  });

  it('logo: the client answered, and the agreement waits for a signature with a reminder due', () => {
    expect(logo.questions.filter((q) => q.status === 'answered').length).toBeGreaterThan(0);
    const wait = waitingOn(logo, now);
    expect(wait.map((w) => w.kind)).toEqual(['signoff']);
    expect(wait[0].nudge.state).toBe('ready');
    expect(logo.agreements!.at(-1)!.signed).toBeUndefined();
  });

  it('clinic: signed, delivered, accepted, and the invoice is three days late', () => {
    expect(clinic.agreements!.find((a) => a.kind === 'brief')!.signed?.name).toBe('Dr. Meera');
    expect(clinic.agreements!.find((a) => a.kind === 'delivery')!.signed).toBeDefined();
    expect(clinic.delivery).toBeDefined();
    const inv = clinic.invoices![0];
    expect(lateStatus(inv, now).daysLate).toBe(3);
    expect(waitingOn(clinic, now).map((w) => w.kind)).toEqual(['payment']);
  });

  it('shows on the waiting board, and the payee cannot receive real money', () => {
    expect(waitingBoard([bakery, logo, clinic], now)).toHaveLength(3);
    expect(checkProfile(DEMO_PAYEE).ok).toBe(true);
    expect(upiLink(clinic.invoices![0])).toContain('pa=demo.freelancer%40example');
  });

  it('a demo question link opens like any other', async () => {
    const { currentRoundPayload } = await import('../src/engine');
    expect(validateQuestionPayload(JSON.parse(JSON.stringify(currentRoundPayload(bakery)))).b).toBe(bakery.id);
  });
});
