// Replies that arrived through the answer relay (docs/SENDING.md). Each opens the same review page as a
// reply link, where the freelancer applies or records it. Replies already applied are not shown.
import { useEffect, useState } from 'react';
import { checkPaidReport, checkReply, checkSignReply, decodePayload, rupees, validatePaidReport, validateReplyPayload, validateSignReply, type Brief } from '../../engine';
import { collect, type Arrived as Item } from '../relay';
import { go } from '../router';

interface Row extends Item {
  title: string;
  what: string;
}

async function describe(item: Item, brief: Brief): Promise<Row | null> {
  const raw = await decodePayload(item.payload);
  if (item.kind === 'r') {
    const r = validateReplyPayload(raw);
    if (!checkReply(brief, r).ok) return null;
    return { ...item, title: brief.title, what: `Answers to round ${r.r} (${r.a.length})` };
  }
  if (item.kind === 'p') {
    const p = validatePaidReport(raw);
    const c = checkPaidReport(brief, p);
    if (!c.ok) return null;
    return { ...item, title: brief.title, what: `The client says they paid invoice ${p.no} (${rupees(c.invoice.due)})${p.ref ? `, UPI ref ${p.ref}` : ''}` };
  }
  const r = validateSignReply(raw);
  if (!checkSignReply(brief, r).ok) return null;
  const a = brief.agreements?.find((x) => x.n === r.a);
  const thing = a?.changeOrderId ? 'the change order' : a?.kind === 'delivery' ? 'the delivery' : `agreement ${r.a}`;
  return { ...item, title: brief.title, what: r.d === 'approve' ? `${r.name} ${a?.changeOrderId ? 'approved' : a?.kind === 'delivery' ? 'accepted' : 'signed'} ${thing}` : `${r.name} asked for changes to ${thing}` };
}

/** Check the mailboxes of these briefs now and every minute while the page is open. */
export function ArrivedReplies({ briefs, compact = false }: { briefs: Brief[]; compact?: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const ids = briefs.map((b) => b.id).join(',');

  useEffect(() => {
    let live = true;
    const byId = new Map(briefs.map((b) => [b.id, b]));
    const check = async () => {
      if (document.hidden) return;
      const items = await collect([...byId.keys()]);
      const out: Row[] = [];
      for (const it of items) {
        const b = byId.get(it.briefId);
        const row = b ? await describe(it, b).catch(() => null) : null;
        if (row) out.push(row);
      }
      if (live) setRows(out);
    };
    void check();
    const t = setInterval(check, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
    // Re-check when the set of briefs, or any of them, changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, briefs.map((b) => b.updatedAt).join(',')]);

  if (!rows.length) return null;
  return (
    <section className={compact ? 'arrived compact' : 'arrived section'} aria-live="polite">
      <h2 className={compact ? 'small' : undefined}>Replies arrived</h2>
      <ul className="wait-list">
        {rows.map((r) => (
          <li className="wait-row" key={r.payload}>
            <div className="wait-main">
              <span className="tag ok">New</span>
              <div className="grow">
                {!compact && <strong>{r.title || 'Untitled brief'}</strong>}
                <div className="small">
                  {r.what} · <span className="muted">{new Date(r.at).toLocaleString()}</span>
                </div>
              </div>
              <button className="btn sm primary" onClick={() => go(`/${r.kind}/${r.payload}`)}>
                Review
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="tiny muted">Sent by the client's page, sealed so only you can open it. Nothing is applied until you review it.</p>
    </section>
  );
}
