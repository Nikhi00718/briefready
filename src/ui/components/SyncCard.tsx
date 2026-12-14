// Sync across the freelancer's devices (docs/SENDING.md): turn on, link another device, turn off.
import { useEffect, useState } from 'react';
import { go } from '../router';
import { lastSynced, startAutoSync, syncEnabled, syncLink, syncNow, syncSecret, turnOff, turnOn } from '../sync';
import { copyText, Modal, useToast } from '../util';
import { Qr } from './Qr';

const ago = (iso: string | null) => {
  if (!iso) return 'not yet';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(iso).toLocaleString();
};

export function SyncCard({ onSynced }: { onSynced: () => void }) {
  const toast = useToast();
  const [on, setOn] = useState<boolean | null>(null);
  const [secret, setSecret] = useState(syncSecret());
  const [last, setLast] = useState(lastSynced());
  const [busy, setBusy] = useState(false);
  const [showLink, setShowLink] = useState(false);

  useEffect(() => {
    syncEnabled().then(setOn);
  }, []);

  async function run() {
    setBusy(true);
    const r = await syncNow();
    setBusy(false);
    setLast(lastSynced());
    if (!r.ok) toast(r.error ?? 'Sync failed.');
    onSynced();
  }

  if (!on) return null;
  return (
    <section className="section sync-card">
      <div className="section-head">
        <h2>Your other devices</h2>
      </div>
      {!secret ? (
        <div className="card">
          <p className="small">
            Use BriefReady on your phone and your laptop with the same briefs, waiting list and client memory. Everything is sealed in this
            browser before it is stored, with a key only your devices have.
          </p>
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              setSecret(turnOn());
              await run();
              startAutoSync();
              setShowLink(true);
            }}
          >
            Turn on sync
          </button>
        </div>
      ) : (
        <div className="card row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="small grow">
            Sync is on · last synced <strong>{ago(last)}</strong>
          </span>
          <button className="btn sm" disabled={busy} onClick={run}>
            {busy ? 'Syncing…' : 'Sync now'}
          </button>
          <button className="btn sm" onClick={() => setShowLink(true)}>
            Link another device
          </button>
          <button
            className="btn sm ghost"
            onClick={() => {
              turnOff();
              setSecret(null);
              setLast(null);
              toast('Sync is off on this device. Your briefs stay here.');
            }}
          >
            Turn off here
          </button>
        </div>
      )}
      {showLink && secret && (
        <Modal title="Link another device" onClose={() => setShowLink(false)}>
          <p className="small">Open this link on your other device (scan the code with its camera). Anyone with the link can read your briefs, so send it only to yourself.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Qr text={syncLink(secret)} size={200} label="Sync link" />
          </div>
          <div className="share-link mt">
            <input className="input grow" readOnly value={syncLink(secret)} aria-label="Sync link" onFocus={(e) => e.currentTarget.select()} />
            <button className="btn" onClick={async () => toast((await copyText(syncLink(secret))) ? 'Link copied.' : 'Copy failed.')}>
              Copy
            </button>
          </div>
          <p className="tiny muted mt">Not synced: voice notes and screenshots, version history, your passkey and the Gmail sign-in. They stay on each device.</p>
        </Modal>
      )}
    </section>
  );
}

/** #/sync/<secret>: join this device to the freelancer's sync. */
export function SyncJoin({ secret }: { secret: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const valid = /^[A-Za-z0-9_-]{43}$/.test(secret);
  // Take the secret out of the address bar and history as soon as the page opens.
  useEffect(() => {
    history.replaceState(null, '', '#/sync');
  }, []);
  if (!valid) {
    return (
      <div className="card">
        <h2>This sync link is damaged</h2>
        <a href="#/">Go to the start</a>
      </div>
    );
  }
  return (
    <div className="card" style={{ maxWidth: 620, margin: '0 auto' }}>
      <h2>Link this device</h2>
      <p>This device will get the briefs, settings and client memory from your other device, and keep them in step from now on.</p>
      <p className="small muted">Briefs already on this device are kept and merged.</p>
      <div className="row mt">
        <button
          className="btn primary big"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            turnOn(secret);
            const r = await syncNow();
            setBusy(false);
            if (!r.ok) {
              toast(r.error ?? 'Sync failed.');
              return;
            }
            startAutoSync();
            toast('This device is linked.');
            go('/briefs');
          }}
        >
          {busy ? 'Linking…' : 'Link this device'}
        </button>
        <a className="btn" href="#/">
          Cancel
        </a>
      </div>
    </div>
  );
}
