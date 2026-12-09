// The "Send by email" button (docs/SENDING.md). Shown only when Gmail sending is switched on for this site
// and the browser has passkeys; the dialog loads when opened.
import { lazy, Suspense, useEffect, useState } from 'react';
import { gmailConfig, passkeysSupported } from '../gmailConfig';
import type { Props } from './SendEmail';

const SendEmail = lazy(() => import('./SendEmail').then((m) => ({ default: m.SendEmail })));

/** A button that opens the dialog; hidden unless Gmail sending is switched on for this site. */
export function EmailButton(p: Props) {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    gmailConfig().then((c) => setEnabled(Boolean(c.enabled) && passkeysSupported()));
  }, []);
  if (!enabled) return null;
  return (
    <>
      <button type="button" className={p.className ?? 'btn sm'} onClick={() => setOpen(true)}>
        {p.label ?? 'Send by email'}
      </button>
      {open && (
        <Suspense fallback={null}>
          <SendEmail {...p} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}

