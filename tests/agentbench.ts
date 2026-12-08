// AgentBench harness (docs/AGENT.md §3): simulated clients answer the Clarify
// Agent's questions from a hidden truth the engine never sees; the final brief is
// scored against that truth. Shared by tests/agentbench.test.ts and the report.
import bench from '../bench/agentbench.json';
import { analyze, applyReply, buildQuote, shareRound, type Brief, type ProjectType, type ReplyPayload } from '../src/engine';
import type { LinkQuestion } from '../src/engine/links';

export type Truth = Record<string, 'message' | string[]>;

export interface Persona {
  id: string;
  split?: 'dev' | 'heldout';
  style: 'clear' | 'unsure' | 'vague' | 'contradicting' | 'skipper';
  truth: Truth;
  contradict?: Record<string, string>;
  vague?: Record<string, string>;
}

export interface Case {
  id: string;
  type: ProjectType;
  text: string;
  personas: Persona[];
}

export const CASES = bench.cases as Case[];

export type Policy = { name: string; version: 1 | 2; order: 'score' | 'template' | 'random'; seed?: number; rupee?: boolean };

export const POLICIES: Policy[] = [
  { name: 'v2 + rupee value (Live Quote)', version: 2, order: 'score', rupee: true },
  { name: 'v2 (value of information)', version: 2, order: 'score', rupee: false },
  { name: 'v1 (Round 2 agent)', version: 1, order: 'score' },
  { name: 'template order', version: 1, order: 'template' },
  { name: 'random order', version: 1, order: 'random', seed: 7 },
];

const DELEGATION = /not sure|please suggest|you decide|you suggest|no idea|don't know|dont know|pata nahi|aap batao/i;

export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[“”"'‘’]/g, '')
    .replace(/[—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matches(value: string, truths: string[]): boolean {
  const v = norm(value);
  return truths.some((t) => {
    const n = norm(t);
    return v === n || v.includes(n) || n.includes(v);
  });
}

/** Deterministic simulated client. */
export class SimClient {
  private asked = new Map<string, number>();
  constructor(private readonly persona: Persona, private readonly slotOf: (questionId: string) => string) {}

  answer(q: LinkQuestion): string | null {
    const slot = this.slotOf(q.i);
    const n = (this.asked.get(slot) ?? 0) + 1;
    this.asked.set(slot, n);
    const truth = this.persona.truth[slot];
    const pickDelegation = () => q.o.find((o) => /suggest|not sure/i.test(o)) ?? 'Not sure';
    if (truth === undefined) return this.persona.style === 'skipper' ? null : pickDelegation();
    if (truth === 'message') return null; // the client thinks they already said it
    if (n === 1 && this.persona.contradict?.[slot]) {
      const c = this.persona.contradict[slot];
      return q.o.find((o) => matches(o, [c])) ?? c;
    }
    if (n === 1 && this.persona.vague?.[slot]) return this.persona.vague[slot];
    if (q.m) {
      const picked = q.o.filter((o) => matches(o, truth));
      if (picked.length) return picked.join(', ');
      return q.o.find((o) => /nothing else/i.test(o)) ?? truth[0];
    }
    return q.o.find((o) => matches(o, truth)) ?? truth[0];
  }
}

export interface Outcome {
  persona: string;
  policy: string;
  questions: number;
  rounds: number;
  known: number;
  correct: number;
  wrong: number;
  falseSettled: number;
  quoteReady: boolean;
  /** Share of the starting quote range still open after round 1 / at the end (Live Rupee Quote). */
  rangeLeft1: number;
  rangeLeftEnd: number;
  /** correct decisions after each question asked (for the area-under-curve metric) */
  curve: number[];
}

function finalValue(brief: Brief, slot: string): string | null {
  const answered = brief.items.filter((i) => i.slot === slot && (i.source === 'client-answer' || i.source === 'you') && i.status === 'confirmed');
  if (answered.length) {
    const last = answered[answered.length - 1];
    return last.answerRef?.answer ?? last.label;
  }
  return null;
}

export function score(brief: Brief, persona: Persona): Pick<Outcome, 'known' | 'correct' | 'wrong' | 'falseSettled' | 'quoteReady'> {
  let known = 0;
  let correct = 0;
  let wrong = 0;
  let falseSettled = 0;
  let quoteReady = true;
  for (const s of brief.slots) {
    const truth = persona.truth[s.id];
    const value = finalValue(brief, s.id);
    const settled = s.status === 'settled';
    if (truth === undefined) {
      if (settled && value !== null && DELEGATION.test(value)) falseSettled++;
      continue;
    }
    known++;
    let ok = false;
    if (truth === 'message') ok = settled;
    else if (settled && value !== null) {
      ok = matches(value, truth) && !DELEGATION.test(value);
      if (!ok) wrong++;
    }
    if (ok) correct++;
    if (!ok && s.impacts.includes('price')) quoteReady = false;
  }
  return { known, correct, wrong, falseSettled, quoteReady };
}

export function run(c: Case, persona: Persona, policy: Policy): Outcome {
  let b = analyze({ text: c.text, projectType: c.type, agent: { version: policy.version, order: policy.order, seed: policy.seed, rupee: policy.rupee } });
  const width = (x: Brief) => { const t = buildQuote(x).total; return t[1] - t[0]; };
  const range0 = width(b);
  let range1 = range0;
  const slotOf = (id: string) => b.questions.find((q) => q.id === id)?.slot ?? '';
  const sim = new SimClient(persona, slotOf);
  let questions = 0;
  let rounds = 0;
  const curve: number[] = [score(b, persona).correct];
  for (let r = 0; r < 3; r++) {
    if (b.agent.state !== 'awaiting-approval') break;
    if (!b.questions.some((q) => q.status === 'approved')) break;
    const shared = shareRound(b);
    b = shared.brief;
    rounds++;
    const answers: ReplyPayload['a'] = [];
    for (const q of shared.payload.q) {
      questions++;
      const v = sim.answer(q);
      if (v !== null) answers.push({ i: q.i, v });
    }
    if (!answers.length) {
      curve.push(...shared.payload.q.map(() => curve[curve.length - 1]));
      break;
    }
    const reply: ReplyPayload = { v: 1, b: b.id, r: b.agent.round, n: b.agent.linkNonce!, at: Date.now(), a: answers };
    const before = curve[curve.length - 1];
    b = applyReply(b, reply);
    if (r === 0) range1 = width(b);
    const after = score(b, persona).correct;
    // spread the round's gain across its questions
    shared.payload.q.forEach((_, k) => curve.push(before + ((after - before) * (k + 1)) / shared.payload.q.length));
  }
  return { persona: persona.id, policy: policy.name, questions, rounds, ...score(b, persona), curve, rangeLeft1: range0 > 0 ? range1 / range0 : 1, rangeLeftEnd: range0 > 0 ? width(b) / range0 : 1 };
}

export interface Summary {
  policy: string;
  runs: number;
  correctPct: number;
  wrong: number;
  falseSettled: number;
  questions: number;
  rounds: number;
  quoteReadyPct: number;
  correctPerQuestion: number;
  auc: number;
  rangeLeft1: number;
  rangeLeftEnd: number;
}

/** Area under correct-share vs questions, over a fixed budget of 15 questions (3 rounds × 5). */
function auc(o: Outcome): number {
  const budget = 15;
  let sum = 0;
  for (let k = 0; k < budget; k++) sum += (o.curve[Math.min(k + 1, o.curve.length - 1)] ?? 0) / Math.max(1, o.known);
  return sum / budget;
}

export function summarise(policy: Policy, outcomes: Outcome[]): Summary {
  const sum = (f: (o: Outcome) => number) => outcomes.reduce((a, o) => a + f(o), 0);
  const known = sum((o) => o.known);
  const gained = sum((o) => o.correct - o.curve[0]);
  const q = sum((o) => o.questions);
  return {
    policy: policy.name,
    runs: outcomes.length,
    correctPct: sum((o) => o.correct) / Math.max(1, known),
    wrong: sum((o) => o.wrong),
    falseSettled: sum((o) => o.falseSettled),
    questions: q / outcomes.length,
    rounds: sum((o) => o.rounds) / outcomes.length,
    quoteReadyPct: outcomes.filter((o) => o.quoteReady).length / outcomes.length,
    correctPerQuestion: gained / Math.max(1, q),
    auc: sum(auc) / outcomes.length,
    rangeLeft1: sum((o) => o.rangeLeft1) / outcomes.length,
    rangeLeftEnd: sum((o) => o.rangeLeftEnd) / outcomes.length,
  };
}

export function runAll(split?: 'dev' | 'heldout'): { summaries: Summary[]; outcomes: Outcome[] } {
  const outcomes: Outcome[] = [];
  const summaries: Summary[] = [];
  for (const p of POLICIES) {
    const os = CASES.flatMap((c) => c.personas.filter((x) => !split || (x.split ?? 'dev') === split).map((persona) => run(c, persona, p)));
    outcomes.push(...os);
    summaries.push(summarise(p, os));
  }
  return { summaries, outcomes };
}
