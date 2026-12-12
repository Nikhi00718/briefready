// The demo workspace: there are no accounts to log in to, so instead of a demo login the start page can
// fill this browser with three sample briefs at different stages. Each is built with the app's own
// steps (share questions, apply the client's answers, sign, deliver, invoice), so everything a visitor
// opens is real app state. Names, UPI ID and Udyam number are made up and marked as demo.
import {
  analyze,
  applyReply,
  applySignReply,
  createInvoice,
  createSignoff,
  requestDelivery,
  setClientLang,
  setDeliverable,
  setMeta,
  shareRound,
  signReply,
  type Brief,
  type PayeeProfile,
  type ReplyPayload,
} from '../engine';
import { SAMPLES } from './samples';

export const DEMO_PREFIX = 'demo_';
const NOTE = 'Part of the demo workspace: made-up client, safe to edit or delete.';
/** Format-valid but not a real payment address: "example" is no bank's UPI handle. */
export const DEMO_PAYEE: PayeeProfile = { name: 'Demo Freelancer', upi: 'demo.freelancer@example', udyam: 'UDYAM-KR-03-0000001', bankRate: 6.5 };

const text = (id: string) => SAMPLES.find((s) => s.id === id)!.text;
const ago = (now: Date, days: number) => new Date(now.getTime() - days * 864e5);

function start(id: string, title: string, sample: string, client: string, freelancer: string, at: Date): Brief {
  const b = analyze({ text: text(sample), clientName: client, freelancerName: freelancer }, at);
  b.id = DEMO_PREFIX + id;
  return setMeta(b, { title: `${title} (demo)`, notes: NOTE });
}

/** The client answers every question, the way a reply link would bring it back. */
const PICK: Record<string, string> = { budget: '₹15k–₹40k', revisions: '2 rounds' };
function clientAnswers(b: Brief, payload: ReturnType<typeof shareRound>['payload'], at: Date): Brief {
  const reply: ReplyPayload = { v: 1, b: b.id, r: payload.r, n: payload.n, at: at.getTime(), a: payload.q.map((q) => ({ i: q.i, v: PICK[b.questions.find((x) => x.id === q.i)?.slot ?? ''] ?? q.o[0] ?? 'Not sure, please suggest' })) };
  return applyReply(b, reply, at);
}

export function buildDemo(freelancer = 'Demo Freelancer', now = new Date()): Brief[] {
  // 1. Questions sent in Hindi three days ago: the client has not answered, so a reminder is ready.
  let bakery = setClientLang(start('bakery', 'Asha’s bakery website', 'bakery', 'Asha', freelancer, ago(now, 4)), 'hi', ago(now, 4));
  bakery = shareRound(bakery, '', ago(now, 3)).brief;

  // 2. The client answered two rounds; the agreement went out four days ago and is waiting for their signature.
  let logo = start('logo', 'Brew Lane logo and posts', 'logo', 'Rohan (Brew Lane)', freelancer, ago(now, 9));
  const round = shareRound(logo, '', ago(now, 8));
  logo = clientAnswers(round.brief, round.payload, ago(now, 7));
  const second = shareRound(logo, '', ago(now, 6));
  logo = clientAnswers(second.brief, second.payload, ago(now, 5));
  logo = createSignoff(logo, { price: 18000 }, ago(now, 4)).brief;

  // 3. Signed, delivered and accepted; the invoice is three days past due.
  let clinic = start('clinic', 'SmileCare clinic website', 'clear', 'Dr. Meera', freelancer, ago(now, 40));
  const signed = createSignoff(clinic, { price: 40000 }, ago(now, 38));
  clinic = applySignReply(signed.brief, signReply(signed.request, 'approve', 'Dr. Meera', '', ago(now, 37).getTime()), ago(now, 37));
  for (const d of clinic.deliverables) clinic = setDeliverable(clinic, d.id, { done: true });
  const delivery = requestDelivery(clinic, ago(now, 11));
  clinic = applySignReply(delivery.brief, signReply(delivery.request, 'approve', 'Dr. Meera', '', ago(now, 10).getTime()), ago(now, 10));
  clinic = createInvoice(clinic, DEMO_PAYEE, { number: 'INV-DEMO-001', dueDays: 7, advance: 20000 }, ago(now, 10));

  return [bakery, logo, clinic];
}

export const isDemo = (id: string) => id.startsWith(DEMO_PREFIX);
