import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { aiSecondRead, aiStatus, type AiStatus } from '../../ai/client';
import {
  changeProjectType,
  markAgreed,
  mergeAiProposals,
  buildQuote,
  priceBlockers,
  PROJECT_TYPES,
  setMeta,
  setClientLang,
  availableLangs,
  detectIndic,
  langName,
  type Lang,
  template,
  toMarkdown,
  toPlainText,
  toWhatsApp,
  clientProfile,
  unmarkAgreed,
  waitingOn,
  type Brief,
  type ProjectType,
} from '../../engine';
import { isSaved, loadRates, store } from '../../storage/store';
import { AgentPanel } from '../components/AgentPanel';
import { Markdown } from '../components/Markdown';
import { MessagePanel } from '../components/MessagePanel';
import { AgreedScope, DecisionLog, DeliverablesSection, DocumentModal, ExportPanel, ScopeFenceSection, ScopeGuardPanel, TracePanel } from '../components/MoreSections';
import { QuoteStrip } from '../components/QuoteStrip';
import { ReviewSections } from '../components/ReviewSections';
import { WaitingBoard } from '../components/WaitingBoard';
import { go } from '../router';
import { clearChange, copyText, describeChange, download, Menu, readChange, slugify, useToast, whatsappUrl, type ChangeNote } from '../util';

// Opened rarely; loaded only when the History tab is opened.
const ClientMemoryCard = lazy(() => import('../components/ClientMemory').then((m) => ({ default: m.ClientMemoryCard })));
const ArrivedReplies = lazy(() => import('../components/Arrived').then((m) => ({ default: m.ArrivedReplies })));
const SignoffPanel = lazy(() => import('../components/SignoffPanels').then((m) => ({ default: m.SignoffPanel })));
const ChangeOrdersPanel = lazy(() => import('../components/SignoffPanels').then((m) => ({ default: m.ChangeOrdersPanel })));
const QuotePanel = lazy(() => import('../components/QuotePanel').then((m) => ({ default: m.QuotePanel })));
const PaymentPanel = lazy(() => import('../components/PaymentPanel').then((m) => ({ default: m.PaymentPanel })));
const HistoryPanel = lazy(() => import('../components/HistoryPanel').then((m) => ({ default: m.HistoryPanel })));

type Tab = 'review' | 'questions' | 'quote' | 'brief' | 'scope' | 'payment' | 'history';
const TABS: { id: Tab; label: string }[] = [
  { id: 'review', label: 'Review' },
  { id: 'questions', label: 'Questions' },
  { id: 'quote', label: 'Quote' },
  { id: 'brief', label: 'Brief' },
  { id: 'scope', label: 'Scope changes' },
  { id: 'payment', label: 'Payment' },
  { id: 'history', label: 'History' },
];

export function BriefPage({ id }: { id: string }) {
  const toast = useToast();
  const [brief, setBrief] = useState<Brief | null>(() => store.get(id));
  const [focus, setFocus] = useState<string | null>(null);
  const [docOpen, setDocOpen] = useState(false);
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [mask, setMask] = useState(true);
  const [tab, setTab] = useState<Tab>('review');
  const [note, setNote] = useState<ChangeNote | null>(() => readChange(id));

  useEffect(() => {
    setBrief(store.get(id));
    setNote(readChange(id));
  }, [id]);
  useEffect(() => {
    aiStatus().then(setAi);
  }, []);

  // The other briefs in this browser, for client memory (docs/CLIENTS.md). They do not change while this page is open.
  const others = useMemo(() => store.list().flatMap((s) => (s.id === id ? [] : [store.get(s.id)].filter((b): b is Brief => b !== null))), [id]);

  const update = useCallback((next: Brief) => {
    store.save(next);
    setBrief(next);
    setNote(readChange(next.id));
  }, []);

  if (!brief) {
    return (
      <div className="card">
        <h2>Brief not found in this browser</h2>
        <p>Briefs are saved only in the browser that created them. It may have been deleted, or created on another device.</p>
        <a className="btn primary" href="#/new">
          Start a new brief
        </a>
      </div>
    );
  }

  // The Indian language the client mixes with English; offered for the client pages when they exist in it.
  const mix = detectIndic(brief.original);
  const offerLang = mix && mix.code !== brief.clientLang && (availableLangs() as string[]).includes(mix.code) ? (mix.code as Lang) : undefined;

  const tpl = template(brief.projectType);
  const memory = clientProfile(others, brief);
  const pct = brief.readiness.total ? Math.round((brief.readiness.settled / brief.readiness.total) * 100) : 0;
  // Open decisions that still move the Live Rupee Quote (falls back to the Gap Map when nothing is priced).
  const drivers = buildQuote(brief).drivers.filter((d) => d.rupees > 0);
  const blockers = drivers.length ? drivers : priceBlockers(brief.slots);
  const state = brief.agent.state;
  const live = brief.items.filter((i) => i.status !== 'blocked');
  const openUnclear = live.filter((i) => i.status === 'unclear' && !i.note?.startsWith('clarified')).length;
  const missing = brief.slots.filter((s) => s.status === 'missing').length;
  const selected = brief.questions.filter((q) => q.status === 'approved').length;
  const sent = brief.questions.filter((q) => q.status === 'sent').length;
  const counts: Record<Tab, number | null> = {
    review: openUnclear + missing || null,
    questions: state === 'awaiting-client' ? sent : selected || null,
    quote: null,
    brief: null,
    scope: brief.changeChecks.length || null,
    payment: (brief.invoices ?? []).filter((i) => i.status !== 'paid').length || null,
    history: null,
  };

  function open(t: Tab) {
    setTab(t);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // One clear next step, based on where the brief is in its life.
  const next: { label: string; tab: Tab } =
    brief.readiness.label === 'AGREED' || state === 'ready'
      ? { label: 'Open the brief', tab: 'brief' }
      : state === 'awaiting-client'
        ? { label: "Add the client's reply", tab: 'questions' }
        : state === 'awaiting-approval' && selected > 0
          ? { label: `Review ${selected} question${selected === 1 ? '' : 's'}`, tab: 'questions' }
          : { label: 'Settle open decisions', tab: 'review' };

  async function copy(kind: 'md' | 'plain' | 'wa') {
    const b = brief!;
    const text = kind === 'md' ? toMarkdown(b, { mask }) : kind === 'plain' ? toPlainText(b, { mask }) : toWhatsApp(b, { mask });
    toast((await copyText(text)) ? 'Brief copied to the clipboard.' : 'Copy failed. Open the Brief tab and copy from there.');
  }

  async function runAi() {
    setAiBusy(true);
    try {
      const proposals = await aiSecondRead(brief!);
      const nextBrief = mergeAiProposals(brief!, proposals);
      update(nextBrief);
      const blocked = nextBrief.items.filter((i) => i.status === 'blocked').length - brief!.items.filter((i) => i.status === 'blocked').length;
      const added = nextBrief.items.filter((i) => i.source === 'ai' && i.status !== 'blocked').length - brief!.items.filter((i) => i.source === 'ai' && i.status !== 'blocked').length;
      toast(`AI read it: ${added} added, ${blocked} blocked, ${Math.max(0, proposals.length - added - blocked)} already found.`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <>
      <div className="no-print">
        <div className="brief-head">
          <a href="#/briefs" className="btn ghost sm">
            ← My briefs
          </a>
          <input className="title-input" value={brief.title} aria-label="Brief title" onChange={(e) => update(setMeta(brief, { title: e.target.value }))} maxLength={120} />
          <select
            className="select"
            value={brief.projectType}
            aria-label="Project type"
            onChange={(e) => {
              const t = e.target.value as ProjectType;
              if (brief.decisions.length && !window.confirm('Changing the project type re-runs the review and clears the answers recorded so far. Continue?')) return;
              update(changeProjectType(brief, t, new Date(), loadRates(t)));
              toast(`Re-reviewed as ${template(t).label}.`);
            }}
          >
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {template(t).label}
                {t === brief.detectedType ? ' (detected)' : ''}
              </option>
            ))}
          </select>
          <div className="meter" title="Kick-off readiness: decisions settled out of the decisions this project needs">
            <span>
              <span className="num">
                {brief.readiness.settled}/{brief.readiness.total}
              </span>{' '}
              <span className="of">settled</span>
            </span>
            <div className="bar" aria-hidden="true">
              <div className="fill" style={{ width: `${pct}%` }} />
            </div>
            <span className={`tag ${brief.readiness.label === 'DRAFT' ? 'unclear' : 'confirmed'}`}>{brief.readiness.label}</span>
          </div>
        </div>

        <div className="toolbar-row">
          <button className="btn primary" onClick={() => open(next.tab)}>
            {next.label} →
          </button>
          <button
            className="btn"
            title="Changes are also saved as you make them"
            onClick={() => {
              store.save(brief);
              if (!isSaved(brief)) {
                toast('Could not save. This browser is blocking storage, or it is full.');
                return;
              }
              toast(`Saved “${brief.title}” to My briefs.`);
              go('/briefs');
            }}
          >
            Save to My briefs
          </button>
          <Menu label="Export">
            {(close) => (
              <>
                <div className="group">Copy</div>
                <button role="menuitem" onClick={() => { close(); copy('md'); }}>As Markdown (Notion, docs)</button>
                <button role="menuitem" onClick={() => { close(); copy('plain'); }}>As plain text (email)</button>
                <button role="menuitem" onClick={() => { close(); copy('wa'); }}>As WhatsApp text</button>
                <hr />
                <button role="menuitem" onClick={() => { close(); download(`${slugify(brief.title)}-brief.md`, toMarkdown(brief, { mask })); }}>Download .md</button>
                <button role="menuitem" onClick={() => { close(); window.print(); }}>Print or save as PDF</button>
                <a role="menuitem" href={whatsappUrl(toWhatsApp(brief, { mask }))} target="_blank" rel="noopener noreferrer" onClick={close}>
                  Send on WhatsApp
                </a>
                <hr />
                <label title="Mask phone numbers, emails and IDs in copies and exports">
                  <input type="checkbox" checked={mask} onChange={(e) => setMask(e.target.checked)} /> Mask personal details
                </label>
              </>
            )}
          </Menu>
          <QuoteStrip brief={brief} onOpen={() => open('quote')} />
          <span className="grow" />
          <Menu label="More" align="right">
            {(close) => (
              <>
                <button
                  role="menuitem"
                  disabled={aiBusy || !ai?.enabled}
                  title={ai?.enabled ? 'Ask the AI for a second read of the masked message. Every proposal must pass Quote Lock.' : 'AI is not switched on for this site; the rules engine already did the full review.'}
                  onClick={() => { close(); runAi(); }}
                >
                  {aiBusy ? 'AI reading…' : ai?.enabled ? 'AI second read' : 'AI second read (off · rules only)'}
                </button>
                {brief.readiness.label === 'AGREED' ? (
                  <button role="menuitem" onClick={() => { close(); update(unmarkAgreed(brief)); }}>Undo "agreed"</button>
                ) : (
                  <button
                    role="menuitem"
                    onClick={() => {
                      close();
                      const openCount = brief.readiness.total - brief.readiness.settled;
                      if (openCount && !window.confirm(`${openCount} decision(s) are still open. Mark the brief as agreed anyway?`)) return;
                      update(markAgreed(brief));
                    }}
                  >
                    Mark as agreed
                  </button>
                )}
                <hr />
                <button
                  role="menuitem"
                  className="danger"
                  onClick={() => {
                    close();
                    if (window.confirm('Delete this brief from this browser?')) {
                      store.remove(brief.id);
                      clearChange(brief.id);
                      go('/briefs');
                    }
                  }}
                >
                  Delete brief
                </button>
              </>
            )}
          </Menu>
        </div>

        {note && (
          <div className="notice good change-note row" role="status">
            <span className="grow">
              <strong>Client answers applied:</strong> {describeChange(note)}. Readiness is now {brief.readiness.settled}/{brief.readiness.total}
              {note.added ? ' — the total grew because an answer opened a follow-up decision.' : '.'}
            </span>
            <button
              className="btn sm ghost"
              onClick={() => {
                clearChange(brief.id);
                setNote(null);
              }}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Client replies that arrived through the answer relay (docs/SENDING.md). */}
        <Suspense fallback={null}>
          <ArrivedReplies briefs={[brief]} compact />
        </Suspense>

        {/* Shown when a reminder is due or a link expired; the full list is on My briefs. */}
        {(() => {
          const due = waitingOn(brief).filter((i) => i.nudge.state === 'ready' || i.nudge.state === 'expired');
          return due.length ? <WaitingBoard items={due} briefs={new Map([[brief.id, brief]])} onUpdate={update} title="Waiting on the client" showTitles={false} /> : null;
        })()}

        <div className="tabs" role="tablist" aria-label="Brief sections">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              {t.label}
              {counts[t.id] ? <span className="count">{counts[t.id]}</span> : null}
            </button>
          ))}
        </div>

        {tab === 'review' && (
          <>
            {memory && (
              <Suspense fallback={null}>
                <ClientMemoryCard brief={brief} profile={memory} update={update} />
              </Suspense>
            )}
            {blockers.length > 0 && (
              <div className="notice" style={{ marginBottom: '1rem' }}>
                <strong>Before you quote:</strong> {blockers.length} open decision{blockers.length === 1 ? '' : 's'} still change the price —{' '}
                {blockers.map((b) => b.label.toLowerCase()).join(', ')}.
              </div>
            )}
            <div className="layout">
              <div className="left-col">
                <MessagePanel brief={brief} focus={focus} onFocus={setFocus} />
                {mix && (
                  <div className="card lang-card">
                    <strong>
                      Reads as {mix.mix} <span className="muted">({mix.name} + English)</span>
                    </strong>
                    <p className="small muted">“Want”, “don’t want”, amounts and weeks in {mix.name} are understood.</p>
                    {offerLang && (
                      <button className="btn sm" onClick={() => { update(setClientLang(brief, offerLang)); toast(`Questions, agreement and invoice will go out in ${mix.name}, with English alongside.`); }}>
                        Send client pages in {langName(offerLang)}
                      </button>
                    )}
                  </div>
                )}
                {ai?.enabled && !brief.aiUsed && (
                  <div className="card ai-card">
                    <strong>AI second read</strong>
                    <p className="small muted" title={`Phone numbers and emails are masked first. The text goes to ${ai.provider === 'groq' ? 'Groq' : 'the AI service'} only when you press this.`}>
                      Looks for anything the rules missed. Nothing without the client’s exact words gets in.
                    </p>
                    <button className="btn sm" disabled={aiBusy} onClick={runAi}>
                      {aiBusy ? 'AI reading…' : 'Run the AI second read'}
                    </button>
                  </div>
                )}
                <TracePanel brief={brief} />
              </div>
              <div>
                <ReviewSections brief={brief} update={update} focus={focus} onFocus={setFocus} />
              </div>
            </div>
          </>
        )}

        {tab === 'questions' && (
          <div style={{ maxWidth: 820 }}>
            <AgentPanel brief={brief} update={update} />
          </div>
        )}

        {tab === 'payment' && (
          <div style={{ maxWidth: 900 }}>
            <Suspense fallback={<div className="muted small">Opening payment…</div>}>
              <PaymentPanel brief={brief} update={update} />
            </Suspense>
          </div>
        )}

        {tab === 'history' && (
          <Suspense fallback={<div className="muted small">Opening history…</div>}>
            <HistoryPanel brief={brief} versions={store.history(brief.id)} />
          </Suspense>
        )}

        {tab === 'quote' && (
          <div style={{ maxWidth: 900 }}>
            <Suspense fallback={<div className="muted small">Opening the quote…</div>}>
              <QuotePanel brief={brief} update={update} onAsk={() => open('questions')} />
            </Suspense>
          </div>
        )}

        {tab === 'brief' && (
          <div className="doc-layout">
            <div>
              <div className="paper-bar">
                <span className="small muted grow">
                  {brief.documentOverride !== null ? 'Hand-edited document' : 'Built from the review'} · {mask ? 'personal details masked' : 'personal details shown'}
                </span>
                <button className="btn sm" onClick={() => setDocOpen(true)}>
                  Edit text
                </button>
                <button className="btn sm" onClick={() => copy('md')}>
                  Copy
                </button>
                <button className="btn sm" onClick={() => window.print()}>
                  Print / PDF
                </button>
              </div>
              <article className="paper">
                <Markdown text={toMarkdown(brief, { mask })} />
              </article>
            </div>
            <div>
              <Suspense fallback={<p className="muted">Opening…</p>}>
                <SignoffPanel brief={brief} update={update} />
              </Suspense>
              <DeliverablesSection brief={brief} update={update} />
              <ScopeFenceSection brief={brief} update={update} />
              <section className="card section" id="notes">
                <div className="section-head">
                  <h2>Your notes</h2>
                  <span className="hint">Private; included under "Notes".</span>
                </div>
                <textarea className="textarea" rows={3} value={brief.notes} onChange={(e) => update(setMeta(brief, { notes: e.target.value }))} placeholder={`Anything else about this ${tpl.noun}…`} />
              </section>
              <ExportPanel brief={brief} />
              <DecisionLog brief={brief} />
            </div>
          </div>
        )}

        {tab === 'scope' && (
          <div className="layout">
            <div className="left-col">
              <AgreedScope brief={brief} />
            </div>
            <div>
              <ScopeGuardPanel brief={brief} update={update} />
              <Suspense fallback={<p className="muted">Opening…</p>}>
                <ChangeOrdersPanel brief={brief} update={update} />
              </Suspense>
            </div>
          </div>
        )}
      </div>

      <div className="print-only">
        <Markdown text={toMarkdown(brief, { mask })} />
      </div>
      {docOpen && <DocumentModal brief={brief} update={update} onClose={() => setDocOpen(false)} />}
    </>
  );
}
