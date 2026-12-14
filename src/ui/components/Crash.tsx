// If one page breaks, show a calm message instead of a blank screen. Briefs live in this browser's
// storage, so nothing is lost; reloading usually fixes it, and after a new release it loads the new files.
import { Component, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class CrashGuard extends Component<{ children: ReactNode; client?: boolean }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Page error:', error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // A page file from an older release that is no longer on the server.
    const missingFile = /dynamically imported module|Failed to fetch|Loading chunk|Importing a module script failed/i.test(error.message);
    // Offline, a missing file means this part was not saved yet; online, it means a newer release replaced it.
    const offline = missingFile && typeof navigator !== 'undefined' && navigator.onLine === false;
    const stale = missingFile && !offline;
    return (
      <div className={this.props.client ? 'client card' : 'card'} role="alert" style={{ maxWidth: 640, margin: '0 auto' }}>
        <h2>{offline ? 'You are offline' : stale ? 'A newer version is ready' : 'Something went wrong on this page'}</h2>
        <p>
          {offline
            ? 'This part of BriefReady was not saved on this device yet. Your briefs are safe; connect once and it will work offline too.'
            : stale
            ? 'Reload to open it.'
            : this.props.client
              ? 'Reload the page. If it happens again, ask for the link again.'
              : 'Your briefs are safe: they are saved in this browser. Reload the page, or go back to the start.'}
        </p>
        <div className="row mt" style={{ gap: '0.5rem' }}>
          <button className="btn primary" onClick={() => window.location.reload()}>
            Reload
          </button>
          {!this.props.client && (
            <a className="btn" href="#/" onClick={() => this.setState({ error: null })}>
              Go to the start
            </a>
          )}
        </div>
      </div>
    );
  }
}
