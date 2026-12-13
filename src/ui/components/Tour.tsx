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
    <details className="card tour">
      <summary>
        <strong>No sign-in needed.</strong> See everything in about 3 minutes
      </summary>
      <p className="small tour-demo">
        There is no account. For a filled-in start, open the demo: three sample jobs at different stages.{' '}
        <button type="button" className="btn sm primary" onClick={onDemo}>
          Open the demo workspace
        </button>
      </p>
      <ol className="small">
        <li>
          <strong>The brief.</strong> Tap <em>Bakery website</em>, then <em>Review message</em>. Every requirement shows the client’s own words.
        </li>
        <li>
          <strong>The client’s language.</strong> In <em>Questions</em>, pick हिन्दी, press <em>Share</em> and <em>Preview client page</em>, then answer as the client.
        </li>
        <li>
          <strong>Answers come back.</strong> On the brief, <em>Replies arrived</em> → <em>Review</em> → <em>Apply</em>.
        </li>
        <li>
          <strong>Voice and screenshots.</strong> On a new brief press <em>Record</em>, or <em>Try a sample screenshot</em>. Each receipt plays the moment or shows the place.
        </li>
        <li>
          <strong>Sign, deliver, get paid.</strong> In <em>Brief</em> send the agreement; in <em>Payment</em> make the invoice. The client can tap <em>I’ve paid</em>.
        </li>
      </ol>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="tiny muted">What you try is saved in this browser. Delete it any time from “Your briefs”.</span>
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
