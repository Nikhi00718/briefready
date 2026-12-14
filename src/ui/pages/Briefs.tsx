// My briefs: replies that arrived, what clients still owe you, every saved brief, and sync.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { template, waitingBoard, type Brief } from '../../engine';
import { CHANGED, store, type BriefSummary } from '../../storage/store';
import { WaitingBoard } from '../components/WaitingBoard';
import { openDemo } from '../openDemo';
import { Icon, timeAgo, useToast } from '../util';

const ArrivedReplies = lazy(() => import('../components/Arrived').then((m) => ({ default: m.ArrivedReplies })));
const SyncCard = lazy(() => import('../components/SyncCard').then((m) => ({ default: m.SyncCard })));

type Filter = 'all' | 'review' | 'client' | 'ready';

const NEXT_STEP: Record<BriefSummary['state'], string> = {
  'awaiting-approval': 'Review questions',
  'awaiting-client': "Add client's reply",
  ready: 'View brief',
  'round-limit': 'Settle the rest',
  stopped: 'Open brief',
  'quote-ready': 'Send your quote',
};

function bucket(b: BriefSummary): Exclude<Filter, 'all'> {
  if (b.readiness.label === 'AGREED' || b.state === 'ready' || b.state === 'quote-ready') return 'ready';
  if (b.state === 'awaiting-client') return 'client';
  return 'review';
}

const STATE_LABEL: Record<BriefSummary['state'], string> = {
  'awaiting-approval': 'Needs your OK',
  'awaiting-client': 'Waiting for client',
  ready: 'Ready',
  'round-limit': 'Your call',
  stopped: 'Stopped',
  'quote-ready': 'Ready to quote',
};

export function Briefs() {
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [briefs, setBriefs] = useState<BriefSummary[]>(() => store.list());
  // Waiting-on board: every brief's open requests to the client (docs/FOLLOWUPS.md).
  const full = useMemo(() => new Map(briefs.map((s) => [s.id, store.get(s.id)] as const).filter((e): e is [string, Brief] => e[1] !== null)), [briefs]);
  const waiting = useMemo(() => waitingBoard([...full.values()]), [full]);

  // Briefs can change from another device (sync) or a reply page: keep the lists current.
  useEffect(() => {
    const on = () => setBriefs(store.list());
    addEventListener(CHANGED, on);
    return () => removeEventListener(CHANGED, on);
  }, []);

  async function demo() {
    toast(await openDemo());
  }
  const demoCount = briefs.filter((b) => b.id.startsWith('demo_')).length;

  const FILTERS: [Filter, string][] = [
    ['all', 'All'],
    ['review', 'Needs your OK'],
    ['client', 'Waiting for client'],
    ['ready', 'Ready or agreed'],
  ];
  const q = query.trim().toLowerCase();
  const shown = briefs.filter((b) => (filter === 'all' || bucket(b) === filter) && (!q || b.title.toLowerCase().includes(q)));

  return (
    <div className="my-briefs">
      <div className="page-head">
        <h1>My briefs</h1>
        <a className="btn primary" href="#/new">
          Start brief <Icon.arrow />
        </a>
      </div>

      <Suspense fallback={null}>
        <ArrivedReplies briefs={[...new Set(waiting.map((w) => w.briefId))].map((id) => full.get(id)!).filter(Boolean)} />
      </Suspense>

      <WaitingBoard
        items={waiting}
        briefs={full}
        onUpdate={(b) => {
          store.save(b);
          setBriefs(store.list());
        }}
      />

      <section id="briefs" className="section">
        <div className="section-head">
          <h2>
            Saved briefs{briefs.length > 0 && <span className="count">{briefs.length}</span>}
          </h2>
          <span className="hint">Saved in this browser.</span>
          <span className="grow" />
          {demoCount === 0 ? (
            <button className="btn sm" onClick={demo}>
              Open the demo workspace
            </button>
          ) : (
            <button
              className="btn ghost sm"
              onClick={() => {
                for (const b of briefs) if (b.id.startsWith('demo_')) store.remove(b.id);
                setBriefs(store.list());
                toast('Demo briefs removed.');
              }}
            >
              Remove demo briefs
            </button>
          )}
          {briefs.length > 0 && (
            <button
              className="btn ghost danger sm"
              onClick={() => {
                if (window.confirm('Delete every brief saved in this browser? This cannot be undone.')) {
                  store.wipe();
                  setBriefs([]);
                  toast('All briefs deleted from this browser.');
                }
              }}
            >
              Wipe all
            </button>
          )}
        </div>
        {briefs.length === 0 ? (
          <p className="empty">No briefs yet. Start one from a client message, or open the demo workspace to see briefs at every stage.</p>
        ) : (
          <>
            <div className="library-tools">
              {briefs.length > 4 && (
                <input className="input" type="search" placeholder="Search briefs" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search briefs" />
              )}
              {FILTERS.map(([id, label]) => {
                const n = id === 'all' ? briefs.length : briefs.filter((b) => bucket(b) === id).length;
                if (id !== 'all' && n === 0) return null;
                return (
                  <button key={id} className={`chip ${filter === id ? 'on' : ''}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                    {label} · {n}
                  </button>
                );
              })}
            </div>
            {shown.length === 0 ? (
              <p className="empty">No briefs match.</p>
            ) : (
              <ul className="library">
                {shown.map((b) => (
                  <li key={b.id}>
                    <a className="lib-row" href={`#/b/${b.id}`}>
                      <div style={{ minWidth: 0 }}>
                        <div className="t">{b.title}</div>
                        <div className="meta">
                          <span>{template(b.projectType).label}</span>
                          <span>
                            {b.readiness.settled}/{b.readiness.total} settled
                          </span>
                          <span className="tag neutral">{b.readiness.label === 'AGREED' ? 'Agreed' : STATE_LABEL[b.state]}</span>
                          <span>
                            Updated {timeAgo(b.updatedAt)}
                            {b.round ? ` · round ${b.round}` : ''}
                          </span>
                        </div>
                      </div>
                      <span className="next">{b.readiness.label === 'AGREED' ? 'View brief' : NEXT_STEP[b.state]} →</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <Suspense fallback={null}>
        <SyncCard onSynced={() => setBriefs(store.list())} />
      </Suspense>
    </div>
  );
}
