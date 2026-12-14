// Gap Map templates: the domain model that tells BriefReady which decisions a
// project of a given type needs. Femmer et al. show missing domain information
// cannot be found from wording alone "unless formalizing the concepts of the
// domain"; these templates are that formalisation. Adding a project type means
// adding one file that exports a ProjectTemplate — no engine change.
import type { Impact, ProjectType } from '../types';

export type ExtractorName =
  | 'goal'
  | 'pages'
  | 'features'
  | 'payments'
  | 'platforms'
  | 'designItems'
  | 'content'
  | 'design'
  | 'deadline'
  | 'budget'
  | 'quantity'
  | 'cues';

export interface FollowUp {
  /** Matched against the client's answer text. */
  when: RegExp;
  /** Slot to switch on (a hidden slot becomes part of the plan). */
  activate?: string;
  /** Slot to remove from the plan (answer made it irrelevant). */
  prune?: string;
  /** Extra deliverable line implied by the answer. */
  deliverable?: string;
}

export interface QuestionTemplate {
  /** Used when the decision is missing. */
  missing: string;
  /** Used when the client said something vague. `{quote}` is replaced by their words. */
  unclear?: string;
  options: string[];
  multi?: boolean;
}

export interface SlotTemplate {
  id: string;
  label: string;
  impacts: Impact[];
  /** 'deliverable' lines go to the checklist; 'term' lines are agreed terms; 'context' informs. */
  kind: 'deliverable' | 'term' | 'context';
  extractor: ExtractorName;
  /** Topic cues for the 'cues' extractor and for checking AI proposals. */
  cues?: RegExp;
  /** Count unit for the 'pages' / 'quantity' extractors (e.g. 'page', 'concept'). */
  unit?: string;
  question: QuestionTemplate;
  /** Why the decision matters, shown to the freelancer. */
  why: string;
  /** Slots whose answer depends on this one (raises this question's priority). */
  dependents?: string[];
  /** Hidden until a follow-up or an extractor activates it. */
  hidden?: boolean;
  /** Only part of the plan when this returns true. */
  appliesIf?: (ctx: SlotContext) => boolean;
  followUps?: FollowUp[];
  /** Turns a client answer into a short item label. */
  answerLabel?: (answer: string) => string;
  /** Share of clients who can answer this themselves (0–1, default 1). Technical account/hosting decisions are lower. */
  answerability?: number;
  /** Freelancer's standard term, proposed as an assumption instead of a question (agent v2). Must be one of the options. */
  standard?: string;
}

export interface SlotContext {
  featureKeys: Set<string>;
  text: string;
  activated: Set<string>;
}

export interface ProjectTemplate {
  type: ProjectType;
  label: string;
  /** Noun used in sentences: "website", "app", "design work", "project". */
  noun: string;
  slots: SlotTemplate[];
  /** "Not included unless agreed" lines; `unlessKeys` drops a line if the client asked for it. */
  scopeFence: { text: string; unlessKeys?: string[]; unlessDeliverable?: RegExp }[];
  /** Agent v2: impact weights that differ for this project type (e.g. look is the deliverable in design work). */
  impactWeights?: Partial<Record<Impact, number>>;
  greeting: string;
}
