// Landing page: what BriefReady does, three simple steps, and the way in (#/new).
// The example is the real review of the "Bakery website" sample (see samples.ts).
import { useEffect } from 'react';
import { Aurora } from '../components/Aurora';
import { openDemo } from '../openDemo';
import { Icon, scrollToId, StatusTag, useToast } from '../util';

export function Landing({ section }: { section?: 'how-it-works' }) {
  const toast = useToast();
  // Fetch the next pages' parts now, so Start brief opens at once and they are kept for offline use.
  useEffect(() => {
    const id = setTimeout(() => {
      for (const part of [import('../components/MediaInputs'), import('../components/Tour'), import('../components/Arrived'), import('../components/SyncCard')]) part.catch(() => undefined);
    }, 400);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (section) scrollToId(section);
  }, [section]);

  return (
    <div className="landing">
      <section className="l-hero">
        <Aurora />
        <div>
          <h1>Turn a vague client message into a brief you can trust.</h1>
          <p className="lede">Paste what your client sent. See what's confirmed, what's unclear and what's missing, and get the questions to ask next.</p>
          <div className="l-actions">
            <a className="btn primary big" href="#/new">
              Start brief <Icon.arrow />
            </a>
            <a className="btn outline big" href="#/how-it-works" onClick={() => scrollToId('how-it-works')}>
              How it works
            </a>
          </div>
          <p className="l-note">
            No sign-up. Messages are read in your browser.
            <br />
            <button type="button" className="linkish" onClick={async () => toast(await openDemo())}>
              Open the demo workspace
            </button>
          </p>
        </div>

        <div className="card demo" role="group" aria-label="Example: a bakery owner's message, reviewed">
          <p className="kit-label">Client message</p>
          <p className="bubble">
            Hi! I need a <span className="hl confirmed">website for my bakery</span>, <span className="hl unclear">quickly</span> please. It should have{' '}
            <span className="hl confirmed">online ordering</span> and <span className="hl confirmed">show our menu</span>. Budget is{' '}
            <span className="hl unclear">around ₹25k</span>. Something <span className="hl unclear">modern</span>.{' '}
            <span className="hl confirmed">My nephew will send the photos</span>.
          </p>
          <p className="kit-label">Your brief</p>
          <ul className="demo-list">
            <li>
              <StatusTag status="confirmed" />
              <div>
                <strong>Online ordering</strong>
                <span className="small">The client said “online ordering”</span>
              </div>
            </li>
            <li>
              <StatusTag status="unclear" />
              <div>
                <strong>Deadline: “quickly”</strong>
                <span className="small">Within 1 week, or 2–4 weeks?</span>
              </div>
            </li>
            <li>
              <StatusTag status="missing" />
              <div>
                <strong>How customers pay</strong>
                <span className="small">Never mentioned, so ask</span>
              </div>
            </li>
          </ul>
          <div className="kit-progress">
            <div className="track" aria-hidden="true">
              <div className="fill" />
            </div>
            3 of 14 settled
          </div>
        </div>
      </section>

      <section className="l-how" id="how-it-works" aria-labelledby="how-title">
        <h2 id="how-title">How it works</h2>
        <ol className="l-steps">
          <li className="card">
            <h3 className="kit-label">01. Paste</h3>
            <div className="l-art" aria-hidden="true">
              <div className="paste">
                <Icon.chat />
                <span>I need a website for my bakery…</span>
              </div>
              <div className="from">
                <span className="pill">WhatsApp</span>
                <span className="pill">Email</span>
                <span className="pill">DM</span>
              </div>
            </div>
            <p>Copy your client's message and paste it in.</p>
          </li>
          <li className="card">
            <h3 className="kit-label">02. Check</h3>
            <div className="l-art" aria-hidden="true">
              <div className="dots">
                <div className="ok">
                  <b>4</b>Confirmed
                </div>
                <div className="maybe">
                  <b>3</b>Unclear
                </div>
                <div className="gap">
                  <b>8</b>Missing
                </div>
              </div>
            </div>
            <p>See what the client really said, and what they left out.</p>
          </li>
          <li className="card">
            <h3 className="kit-label">03. Ask</h3>
            <div className="l-art" aria-hidden="true">
              <div className="ask">
                <strong>How should customers pay?</strong>
                <div>
                  <span className="pill on">Online (UPI or card)</span>
                  <span className="pill">Cash or UPI on delivery</span>
                  <span className="pill">Both</span>
                </div>
              </div>
            </div>
            <p>Send a few quick questions as a link. The answers fill in your brief.</p>
          </li>
        </ol>
        <p className="l-more small">
          <a href="#/how">Read the full details</a>
        </p>
      </section>

      <section className="l-cta">
        <div>
          <h2>Got a client message waiting?</h2>
          <p>Paste it in, or try one of the examples.</p>
        </div>
        <a className="btn big" href="#/new">
          Start brief <Icon.arrow />
        </a>
      </section>
    </div>
  );
}
