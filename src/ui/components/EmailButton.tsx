// The "Send by email" button (docs/SENDING.md). Shown when the browser has passkeys. The approved email goes
// out through Gmail if the site has it switched on, else it opens in the freelancer's own mail app.
import { lazy, Suspense, useEffect, useState } from 'react';
import { gmailConfig, passkeysSupported } from '../gmailConfig';
import type { Props } from './SendEmail';

const SendEmail = lazy(() => import('./SendEmail').then((m) => ({ default: m.SendEmail })));

export function EmailButton(p: Props) {
  const [gmail, setGmail] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    gmailConfig().then((c) => setGmail(Boolean(c.enabled)));
  }, []);
  if (!passkeysSupported()) return null;
  return (
    <>
      <button type="button" className={p.className ?? 'btn sm'} onClick={() => setOpen(true)}>
        {p.label ?? 'Send by email'}
      </button>
      {open && (
        <Suspense fallback={null}>
          <SendEmail {...p} gmail={gmail} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}

