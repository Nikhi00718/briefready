// Client memory card (docs/CLIENTS.md): what you agreed with this client before, with receipts, and
// how they paid. Remembered terms become proposals for this project, which the client confirms by signing.
import { applyClientMemory, langEnglish, langName, paymentSummary, rupees, setClientLang, usableTerms, type Brief, type ClientProfile } from '../../engine';
import { go } from '../router';
import { useToast } from '../util';

const short = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function ClientMemoryCard({ brief, profile, update }: { brief: Brief; profile: ClientProfile; update: (b: Brief) => void }) {
  const toast = useToast();
  const usable = usableTerms(profile, brief);
  const used = brief.items.filter((i) => i.memory);
  const n = profile.projects.length;

  return (
    <section className="card section client-memory" aria-label={`Returning client: ${profile.name}`}>
      <div className="section-head">
        <h2>
          Returning client: {profile.name}
          <span className="count">{n}</span>
        </h2>
        <span className="hint">
          {n} earlier project{n === 1 ? '' : 's'} in this browser. Remembered terms are offered as proposals; the client confirms them when they sign.
        </span>
      </div>

      <ul className="memory-projects small">
        {profile.projects.slice(0, 4).map((p) => (
          <li key={p.id}>
            <button className="linklike" onClick={() => go(`/b/${p.id}`)}>
              <strong>{p.title || 'Untitled brief'}</strong>
            </button>{' '}
            <span className="muted">
              · {short(p.at)}
              {p.signed ? ` · signed${p.price ? ` at ${rupees(p.price)}` : ''}` : ''}
              {p.billed ? ` · billed ${rupees(p.billed)}, paid ${rupees(p.paid)}` : ''}
            </span>
          </li>
        ))}
      </ul>

      {usable.length > 0 && (
        <>
          <h3 className="mt small">Agreed with them before</h3>
          <ul className="memory-terms">
            {usable.map((t) => (
              <li key={t.slot}>
                <div className="grow">
                  <strong className="small">{t.label}</strong>
                  <div className="tiny muted">Receipt: {t.receipt}</div>
                </div>
                <button className="btn sm" onClick={() => update(applyClientMemory(brief, [t]))}>
                  Propose
                </button>
              </li>
            ))}
          </ul>
          {usable.length > 1 && (
            <button
              className="btn sm primary mt"
              onClick={() => {
                update(applyClientMemory(brief, usable));
                toast(`${usable.length} terms proposed from earlier projects.`);
              }}
            >
              Propose all {usable.length}
            </button>
          )}
        </>
      )}
      {used.length > 0 && (
        <p className="small mt">
          Proposed from memory: {used.map((i) => i.label).join(' · ')}. They appear in the agreement as "as on our earlier project", until the client signs.
        </p>
      )}

      {profile.lang && profile.lang !== (brief.clientLang ?? 'en') && (
        <p className="small mt">
          <strong>Language:</strong> they read in {langEnglish(profile.lang)} last time.{' '}
          <button className="btn sm" onClick={() => update(setClientLang(brief, profile.lang!))}>
            Use {langName(profile.lang)}
          </button>
        </p>
      )}
      <p className="small mt">
        <strong>Payments:</strong> {paymentSummary(profile.payments)}
        {profile.payments.overdue.length > 0 && <span style={{ color: 'var(--red)' }}> Consider a larger advance.</span>}
      </p>
      {profile.changeOrders.approved > 0 && (
        <p className="small">
          <strong>Change orders:</strong> {profile.changeOrders.approved} approved before ({rupees(profile.changeOrders.total)}). Scope Guard is worth keeping on.
        </p>
      )}
    </section>
  );
}
