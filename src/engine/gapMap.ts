// Gap Map (FR-6, FR-10): which decisions the project needs, and which are
// settled, unclear, assumed or missing. "Missing" is decided here, by code
// against the project template — never by a model (K C et al.: LLM
// incompleteness detection over-predicts, precision ≈ 0.58).
import type { ProjectTemplate, SlotContext, SlotTemplate } from './projects/types';
import type { Brief, BriefItem, SlotState, SlotStatus } from './types';

export function slotContext(brief: Pick<Brief, 'featureKeys' | 'original' | 'activated'>): SlotContext {
  return {
    featureKeys: new Set(brief.featureKeys),
    text: brief.original,
    activated: new Set(brief.activated),
  };
}

export function applicableSlots(tpl: ProjectTemplate, brief: Pick<Brief, 'featureKeys' | 'original' | 'activated' | 'pruned'>): SlotTemplate[] {
  const ctx = slotContext(brief);
  const pruned = new Set(brief.pruned);
  return tpl.slots.filter((s) => {
    if (pruned.has(s.id)) return false;
    if (s.hidden && !ctx.activated.has(s.id)) return false;
    if (s.appliesIf && !s.appliesIf(ctx)) return false;
    return true;
  });
}

export function statusOf(items: BriefItem[]): SlotStatus {
  const live = items.filter((i) => i.status !== 'blocked');
  if (live.some((i) => i.source === 'client-answer' || (i.source === 'you' && i.status === 'confirmed'))) return 'settled';
  if (live.some((i) => i.status === 'unclear')) return 'unclear';
  if (live.some((i) => i.status === 'confirmed')) return 'settled';
  if (live.some((i) => i.status === 'assumption')) return 'assumed';
  return 'missing';
}

export function computeSlots(tpl: ProjectTemplate, brief: Pick<Brief, 'featureKeys' | 'original' | 'activated' | 'pruned' | 'items'>): SlotState[] {
  return applicableSlots(tpl, brief).map((s) => {
    const its = brief.items.filter((i) => i.slot === s.id && i.status !== 'blocked');
    return { id: s.id, label: s.label, status: statusOf(its), impacts: s.impacts, itemIds: its.map((i) => i.id) };
  });
}

export function computeReadiness(slots: SlotState[], agreed: boolean): Brief['readiness'] {
  const settled = slots.filter((s) => s.status === 'settled').length;
  const total = slots.length;
  return { settled, total, label: agreed ? 'AGREED' : settled === total && total > 0 ? 'READY' : 'DRAFT' };
}

/** Quote readiness (FR-33): open decisions that block the price. */
export function priceBlockers(slots: SlotState[]): SlotState[] {
  return slots.filter((s) => s.status !== 'settled' && s.impacts.includes('price'));
}
