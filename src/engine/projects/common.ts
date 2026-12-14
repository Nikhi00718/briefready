// Slots shared by every project type. Each project file picks the ones it needs
// and may override labels or options.
import type { SlotTemplate } from './types';

export const deadline = (noun: string): SlotTemplate => ({
  id: 'deadline',
  label: 'Deadline',
  impacts: ['timeline', 'price'],
  kind: 'term',
  extractor: 'deadline',
  why: 'The deadline sets the schedule and often the price (rush work costs more).',
  question: {
    missing: `When do you need the ${noun} ready?`,
    unclear: 'You said "{quote}". Which fits best?',
    options: ['Within 1 week', '2–4 weeks', 'By a specific date'],
  },
  answerLabel: (a) => `Deadline: ${a}`,
});

export const budget: SlotTemplate = {
  id: 'budget',
  label: 'Budget',
  impacts: ['price', 'scope'],
  kind: 'term',
  extractor: 'budget',
  why: 'The budget decides how much can be built; an approximate number is not a limit.',
  question: {
    missing: 'What budget do you have in mind?',
    unclear: 'You said "{quote}". Is that a fixed budget?',
    options: ['Under ₹15k', '₹15k–₹40k', 'Above ₹40k', 'Please send a quote'],
  },
  answerLabel: (a) => `Budget: ${a}`,
};

export const paymentTerms: SlotTemplate = {
  id: 'paymentTerms',
  label: 'Payment terms',
  impacts: ['price', 'legal'],
  kind: 'term',
  extractor: 'cues',
  cues: /\badvance\b|\bmilestones?\b|payment terms|pay (?:in|after|before|on) (?:parts|delivery|completion)|50 ?%|half (?:now|payment)|installments?|pay later|payment after/i,
  why: 'Late or renegotiated payments are a common freelancer problem; agree when you get paid before work starts.',
  question: {
    missing: 'How would you like to pay for the work?',
    unclear: 'You said "{quote}". How would you like to pay?',
    options: ['50% now, 50% on delivery', 'In 3 parts as work is done', 'Full payment on delivery'],
  },
  answerLabel: (a) => `Payment terms: ${a}`,
  standard: '50% now, 50% on delivery',
};

export const revisions = (noun: string): SlotTemplate => ({
  id: 'revisions',
  label: 'Rounds of changes',
  impacts: ['price', 'timeline'],
  kind: 'term',
  extractor: 'cues',
  cues: /revisions?|rounds? of (?:changes|edits|feedback)|iterations?|changes? (?:included|allowed)|edits? included/i,
  why: `Without a number, "a few changes" can double the work on the ${noun}.`,
  question: {
    missing: 'How many rounds of changes should the price include?',
    unclear: 'You mentioned "{quote}". How many rounds of changes should the price include?',
    options: ['1 round', '2 rounds', '3 rounds'],
  },
  answerLabel: (a) => `Changes included: ${a}`,
  standard: '2 rounds',
});

export const acceptance = (noun: string, options: string[]): SlotTemplate => ({
  id: 'acceptance',
  label: 'When it counts as done',
  impacts: ['scope', 'legal'],
  kind: 'term',
  extractor: 'cues',
  cues: /\bdone when\b|complete when|final approval|sign[- ]off|\bacceptance\b|\baccept(?:ed)? (?:when|after|once|the (?:work|design|site|app|final))|go[- ]live|considered (?:done|complete|finished)/i,
  why: 'A clear finish line prevents endless "almost done"; testing is the step most hurt by unclear requests.',
  question: {
    missing: `When will you consider the ${noun} finished?`,
    unclear: 'You said "{quote}". What would show that it is done?',
    options,
  },
  answerLabel: (a) => `Done when: ${a}`,
  standard: options[0],
});

export const goal = (noun: string, options: string[]): SlotTemplate => ({
  id: 'goal',
  label: 'Purpose',
  impacts: ['scope'],
  kind: 'context',
  extractor: 'goal',
  why: 'Knowing what the work is for comes first; every other decision depends on it.',
  question: {
    missing: `What should the ${noun} do for your business?`,
    options,
  },
  dependents: ['features', 'pages', 'items'],
  answerLabel: (a) => `Purpose: ${a}`,
});
