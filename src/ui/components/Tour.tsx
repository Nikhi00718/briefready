// A short tour for first-time visitors and judges: there is no account, so there is nothing to log in
// to. Each step names the exact buttons to press and covers one part of the product.
import { useState } from 'react';

const KEY = 'briefready.v1.tourHidden';

export function Tour({ onDemo }: { onDemo: () => void }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  if (hidden) {
    return (
      <button type="button" className="btn ghost sm tour-reopen" onClick={() => (localStorage.removeItem(KEY), setHidden(false))}>
        Show the 3-minute tour
      </button>
    );
  }
  return (
    <details className="card tour" open>
      <summary>
        <strong>No sign-in needed.</strong> Try everything in about 3 minutes
      </summary>
      <p className="small tour-demo">
        There is no account and nothing to log in to. To start with a filled-in workspace, open the demo: three sample briefs, one waiting for the
        client’s answers in Hindi, one waiting for a signature, one with a late invoice.{' '}
        <button type="button" className="btn sm primary" onClick={onDemo}>
          Open the demo workspace
        </button>
      </p>
      <ol className="small">
        <li>
          <strong>The brief.</strong> Tap <em>Bakery website</em> below, then <em>Review message</em>. Every requirement shows the client’s own words;
          unclear and missing decisions are listed with what each one does to the price.
        </li>
        <li>
          <strong>Client pages in Indian languages.</strong> Open <em>Questions</em>, set the client’s language (for example हिन्दी), press <em>Share</em>, then{' '}
          <em>Preview client page</em>. Answer as the client and press <em>Send my answers</em>.
        </li>
        <li>
          <strong>Answers come back by themselves.</strong> Back on the brief, <em>Replies arrived</em> shows those answers, sealed so only you can read
          them. Press <em>Review</em>, then <em>Apply</em>, and watch the brief fill in.
        </li>
        <li>
          <strong>Screenshots and voice notes.</strong> Start a new brief with <em>Try a sample screenshot</em>, then <em>Review message</em>. Each
          requirement has <em>See it on screenshot 1</em>, and the phone number and email in the image are covered. A WhatsApp voice note works the
          same way: its receipts say <em>▶ 0:07 in voice note 1</em> and play that moment.
        </li>
        <li>
          <strong>Sign-off and email.</strong> In <em>Brief</em>, send the agreement for sign-off. <em>Send by email</em> sends it from your own Gmail
          once your fingerprint, face or PIN approves that exact text. Google shows an “unverified app” notice for this project: choose{' '}
          <em>Advanced</em>, then continue.
        </li>
        <li>
          <strong>Phone and laptop.</strong> At the bottom, <em>Your other devices → Turn on sync</em>, then scan the code with your phone.
        </li>
      </ol>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="tiny muted">Everything you try stays in this browser. Delete it any time from “Your briefs”.</span>
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => {
            try {
              localStorage.setItem(KEY, '1');
            } catch {
              /* ignore */
            }
            setHidden(true);
          }}
        >
          Hide
        </button>
      </div>
    </details>
  );
}
