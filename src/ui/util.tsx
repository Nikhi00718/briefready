// Small UI helpers: icons, clipboard, download, toast, status tags.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Impact, Status } from '../engine';

export const Icon = {
  clip: () => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m20 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" />
    </svg>
  ),
  arrow: () => (
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h14M11.5 4.5L17 10l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ),
  chat: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-8l-4.5 3.5V17H5a2 2 0 01-2-2V7a2 2 0 012-2z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
  ),
  home: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5.5v-5.5h-5V20H4z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
  ),
  steps: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="6" r="1.8" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="5.5" cy="12" r="1.8" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="5.5" cy="18" r="1.8" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M10.5 6H20M10.5 12H20M10.5 18H20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
  ),
  check: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ),
  question: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M6.2 6.2a1.9 1.9 0 113 1.5c-.7.4-1.2.8-1.2 1.6M8 11.6v.1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
  ),
  gap: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.5 2" /></svg>
  ),
  user: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5.5" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M3 13.5c.8-2.4 2.7-3.5 5-3.5s4.2 1.1 5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
  ),
  block: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M3.5 12.5l9-9" stroke="currentColor" strokeWidth="1.6" /></svg>
  ),
  warn: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2l6.5 11.5h-13z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M8 6.5v3.2M8 11.6v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
  ),
  plus: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M8 5.2v5.6M5.2 8h5.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
  ),
  stack: () => (
    <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="5" width="11" height="8.5" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M4.5 3h7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /><path d="M5.5 8.5h5M5.5 11h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
  ),
};

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff3a7a" />
          <stop offset="1" stopColor="#8b3dff" />
        </linearGradient>
      </defs>
      <rect x="4" y="3" width="20" height="26" rx="5" fill="#fff" />
      <rect x="8.5" y="9" width="11" height="2.2" rx="1.1" fill="#0b0a0f" />
      <rect x="8.5" y="14" width="8" height="2.2" rx="1.1" fill="#0b0a0f" opacity="0.55" />
      <rect x="8.5" y="19" width="6" height="2.2" rx="1.1" fill="#0b0a0f" opacity="0.3" />
      <circle cx="24" cy="23" r="6.2" fill="url(#logo-grad)" stroke="#000" strokeWidth="2" />
      <path d="M21.4 23.2l1.8 1.8 3.4-3.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const STATUS_TEXT: Record<Status | 'missing' | 'risk', string> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  missing: 'Missing',
  assumption: 'Assumption',
  blocked: 'Blocked',
  risk: 'Risk',
};

export function StatusTag({ status }: { status: Status | 'missing' | 'risk' }) {
  const icon =
    status === 'confirmed' ? <Icon.check /> : status === 'unclear' ? <Icon.question /> : status === 'missing' ? <Icon.gap /> : status === 'assumption' ? <Icon.user /> : status === 'risk' ? <Icon.warn /> : <Icon.block />;
  return (
    <span className={`tag ${status}`}>
      {icon}
      {STATUS_TEXT[status]}
    </span>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }
}

export function download(filename: string, text: string, type = 'text/markdown') {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function scrollToId(id: string) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(id)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
}

export function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'brief';
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

const ToastCtx = createContext<(msg: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 2400);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <div className="toast" role="status" aria-live="polite">
          {msg}
        </div>
      )}
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  // On the body: inside a card, a fixed overlay is trapped by the card's blur effect.
  return createPortal(
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="modal" style={wide ? { width: 'min(1000px, 100%)' } : undefined}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn sm" onClick={onClose} autoFocus>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// ── shared bits for the workspace ──────────────────────────

/** Dropdown menu that closes on outside click and Escape. */
export function Menu({ label, children, primary, align = 'left' }: { label: ReactNode; children: (close: () => void) => ReactNode; primary?: boolean; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button className={`btn ${primary ? 'primary' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        {label} <span aria-hidden="true" className="caret">▾</span>
      </button>
      {open && (
        <div className={`menu-list ${align}`} role="menu">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

/** Plain-language priority for a question, instead of the raw score. */
export function priorityOf(q: { slot: string; impacts: Impact[]; kind?: string }): { label: string; tone: 'price' | 'kickoff' | 'nice' | 'first' } {
  if (q.kind === 'conflict') return { label: 'Answer conflicts', tone: 'price' };
  if (q.kind === 'followup') return { label: 'Follow-up', tone: 'kickoff' };
  if (q.kind === 'confirm') return { label: 'Confirm your term', tone: 'nice' };
  if (q.slot === 'goal') return { label: 'Asked first', tone: 'first' };
  if (q.impacts.includes('price')) return { label: 'Affects price', tone: 'price' };
  if (q.impacts.includes('timeline')) return { label: 'Affects timeline', tone: 'price' };
  if (q.impacts.some((i) => i === 'scope' || i === 'legal')) return { label: 'Needed before kickoff', tone: 'kickoff' };
  return { label: 'Good to know', tone: 'nice' };
}

/** What the last applied answers changed, so a jump like 3/14 → 8/15 is explained. */
export interface ChangeNote {
  answers: number;
  settled: number;
  added: number;
  at: number;
}
const NOTE_KEY = (id: string) => `briefready.change.${id}`;

export function recordChange(id: string, answers: number, before: { settled: number; total: number }, after: { settled: number; total: number }) {
  const note: ChangeNote = { answers, settled: Math.max(0, after.settled - before.settled), added: Math.max(0, after.total - before.total), at: Date.now() };
  try {
    localStorage.setItem(NOTE_KEY(id), JSON.stringify(note));
  } catch {
    /* storage can be unavailable; the note is only a convenience */
  }
}

export function readChange(id: string): ChangeNote | null {
  try {
    const raw = localStorage.getItem(NOTE_KEY(id));
    return raw ? (JSON.parse(raw) as ChangeNote) : null;
  } catch {
    return null;
  }
}

export function clearChange(id: string) {
  try {
    localStorage.removeItem(NOTE_KEY(id));
  } catch {
    /* ignore */
  }
}

export function describeChange(n: ChangeNote): string {
  const parts = [`${n.settled} decision${n.settled === 1 ? '' : 's'} settled`];
  if (n.added) parts.push(`${n.added} follow-up${n.added === 1 ? '' : 's'} added`);
  return parts.join(' · ');
}
