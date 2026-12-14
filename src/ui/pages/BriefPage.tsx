import { useCallback, useEffect, useState } from 'react';
import { aiSecondRead, aiStatus, type AiStatus } from '../../ai/client';
import {
  changeProjectType,
  markAgreed,
  mergeAiProposals,
  priceBlockers,
  PROJECT_TYPES,
  setMeta,
  template,
  toMarkdown,
  toPlainText,
  toWhatsApp,
  unmarkAgreed,
  type Brief,
  type ProjectType,
} from '../../engine';
import { isSaved, store } from '../../storage/store';
import { AgentPanel } from '../components/AgentPanel';
import { Markdown } from '../components/Markdown';
import { MessagePanel } from '../components/MessagePanel';
import { DecisionLog, DeliverablesSection, DocumentModal, ExportPanel, ScopeFenceSection, ScopeGuardPanel, TracePanel } from '../components/MoreSections';
import { ReviewSections } from '../components/ReviewSections';
import { go } from '../router';
import { copyText, download, slugify, useToast, whatsappUrl } from '../util';

export function BriefPage({ id }: { id: string }) {
  const toast = useToast();
  const [brief, setBrief] = useState<Brief | null>(() => store.get(id));
  const [focus, setFocus] = useState<string | null>(null);
  const [docOpen, setDocOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [mask, setMask] = useState(true);

  useEffect(() => {
    setBrief(store.get(id));
  }, [id]);
  useEffect(() => {
    aiStatus().then(setAi);
  }, []);

  const update = useCallback((next: Brief) => {
    store.save(next);
    setBrief(next);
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

  const tpl = template(brief.projectType);
  const pct = brief.readiness.total ? Math.round((brief.readiness.settled / brief.readiness.total) * 100) : 0;
  const blockers = priceBlockers(brief.slots);

  async function copy(kind: 'md' | 'plain' | 'wa') {
    setMenu(false);
    const b = brief!;
    const text = kind === 'md' ? toMarkdown(b, { mask }) : kind === 'plain' ? toPlainText(b, { mask }) : toWhatsApp(b, { mask });
    toast((await copyText(text)) ? 'Brief copied to the clipboard.' : 'Copy failed. Open "Document" and copy from there.');
  }

  async function runAi() {
    setAiBusy(true);
    try {
      const proposals = await aiSecondRead(brief!);
      const next = mergeAiProposals(brief!, proposals);
      update(next);
      const blocked = next.items.filter((i) => i.status === 'blocked').length - brief!.items.filter((i) => i.status === 'blocked').length;
      toast(`AI proposed ${proposals.length}. Quote Lock blocked ${blocked}.`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <>
      <div className="brief-head no-print">
        <a href="#/briefs" className="btn ghost sm">
          ← All briefs
        </a>
        <input className="title-input" value={brief.title} aria-label="Brief title" onChange={(e) => update(setMeta(brief, { title: e.target.value }))} maxLength={120} />
        <select
          className="select"
          value={brief.projectType}
          aria-label="Project type"
          onChange={(e) => {
            const t = e.target.value as ProjectType;
            if (brief.decisions.length && !window.confirm('Changing the project type re-runs the review and clears the answers recorded so far. Continue?')) return;
            update(changeProjectType(brief, t));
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
          <span className="count">
            {brief.readiness.settled}/{brief.readiness.total}
          </span>
          <div className="bar" aria-hidden="true">
            <div className="fill" style={{ width: `${pct}%` }} />
          </div>
          <span className={`tag ${brief.readiness.label === 'DRAFT' ? 'unclear' : 'confirmed'}`}>{brief.readiness.label}</span>
        </div>
      </div>

      <div className="actionbar no-print">
        <button
          className="btn primary"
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
        <div className="menu">
          <button className="btn" onClick={() => setMenu(!menu)} aria-expanded={menu}>
            Copy brief ▾
          </button>
          {menu && (
            <div className="menu-list" role="menu">
              <button role="menuitem" onClick={() => copy('md')}>
                As Markdown (Notion, GitHub, docs)
              </button>
              <button role="menuitem" onClick={() => copy('plain')}>
                As plain text (email)
              </button>
              <button role="menuitem" onClick={() => copy('wa')}>
                As WhatsApp text
              </button>
            </div>
          )}
        </div>
        <button className="btn" onClick={() => setDocOpen(true)}>
          Document (edit)
        </button>
        <button className="btn" onClick={() => download(`${slugify(brief.title)}-brief.md`, toMarkdown(brief, { mask }))}>
          Download .md
        </button>
        <button className="btn" onClick={() => window.print()}>
          Print / PDF
        </button>
        <a className="btn" href={whatsappUrl(toWhatsApp(brief, { mask }))} target="_blank" rel="noopener noreferrer">
          WhatsApp
        </a>
        <label className="row small muted" title="Mask phone numbers, emails and IDs in copies and exports">
          <input type="checkbox" className="switch" checked={mask} onChange={(e) => setMask(e.target.checked)} /> Mask personal details
        </label>
        <span className="grow" />
        <button
          className="btn"
          onClick={runAi}
          disabled={aiBusy || !ai?.enabled}
          title={ai?.enabled ? 'Ask the AI for a second read of the masked message. Every proposal must pass Quote Lock.' : 'AI is not switched on for this site; the rules engine already did the full review.'}
        >
          {aiBusy ? 'AI reading…' : ai?.enabled ? 'AI second read' : 'AI off · rules only'}
        </button>
        {brief.readiness.label === 'AGREED' ? (
          <button className="btn" onClick={() => update(unmarkAgreed(brief))}>
            Undo agreed
          </button>
        ) : (
          <button
            className="btn"
            onClick={() => {
              const open = brief.readiness.total - brief.readiness.settled;
              if (open && !window.confirm(`${open} decision(s) are still open. Mark the brief as agreed anyway?`)) return;
              update(markAgreed(brief));
            }}
          >
            Mark agreed
          </button>
        )}
        <button
          className="btn ghost danger"
          onClick={() => {
            if (window.confirm('Delete this brief from this browser?')) {
              store.remove(brief.id);
              go('/briefs');
            }
          }}
        >
          Delete
        </button>
      </div>

      {blockers.length > 0 && (
        <div className="notice no-print" style={{ marginBottom: '1rem' }}>
          <strong>Quote readiness:</strong> {blockers.length} open decision(s) still change the price — {blockers.map((b) => b.label.toLowerCase()).join(', ')}.
        </div>
      )}

      <div className="layout">
        <div className="left-col">
          <MessagePanel brief={brief} focus={focus} onFocus={setFocus} />
          <TracePanel brief={brief} />
        </div>
        <div>
          <nav className="secnav no-print" aria-label="Sections">
            <a href={`#/b/${brief.id}`} onClick={(e) => { e.preventDefault(); document.getElementById('confirmed')?.scrollIntoView({ behavior: 'smooth' }); }}>Confirmed</a>
            <a href={`#/b/${brief.id}`} onClick={(e) => { e.preventDefault(); document.getElementById('unclear')?.scrollIntoView({ behavior: 'smooth' }); }}>Unclear</a>
            <a href={`#/b/${brief.id}`} onClick={(e) => { e.preventDefault(); document.getElementById('missing')?.scrollIntoView({ behavior: 'smooth' }); }}>Missing</a>
            <a href={`#/b/${brief.id}`} onClick={(e) => { e.preventDefault(); document.getElementById('questions')?.scrollIntoView({ behavior: 'smooth' }); }}>Questions</a>
            <a href={`#/b/${brief.id}`} onClick={(e) => { e.preventDefault(); document.getElementById('deliverables')?.scrollIntoView({ behavior: 'smooth' }); }}>Deliverables</a>
            <a href={`#/b/${brief.id}`} onClick={(e) => { e.preventDefault(); document.getElementById('scope-guard')?.scrollIntoView({ behavior: 'smooth' }); }}>Scope Guard</a>
          </nav>
          <ReviewSections brief={brief} update={update} focus={focus} onFocus={setFocus} />
          <AgentPanel brief={brief} update={update} />
          <DeliverablesSection brief={brief} update={update} />
          <ScopeFenceSection brief={brief} update={update} />
          <DecisionLog brief={brief} />
          <ExportPanel brief={brief} />
          <ScopeGuardPanel brief={brief} update={update} />
          <section className="card section" id="notes">
            <div className="section-head">
              <h2>Your notes</h2>
              <span className="hint">Private; included in the brief under "Notes".</span>
            </div>
            <textarea className="textarea" rows={3} value={brief.notes} onChange={(e) => update(setMeta(brief, { notes: e.target.value }))} placeholder={`Anything else about this ${tpl.noun}…`} />
          </section>
        </div>
      </div>

      <div className="print-only">
        <Markdown text={toMarkdown(brief, { mask })} />
      </div>
      {docOpen && <DocumentModal brief={brief} update={update} onClose={() => setDocOpen(false)} />}
    </>
  );
}
