import { lazy, Suspense, type MouseEvent } from 'react';
import { BriefPage } from './pages/BriefPage';
import { Home } from './pages/Home';
import { useRoute } from './router';
import { Icon, Logo, ToastProvider } from './util';

// Pages opened from a link or rarely are loaded on demand, keeping the main bundle under 500 kB. The
// client invoice page also carries the QR encoder. The start page and the brief stay in the main bundle.
const InvoicePage = lazy(() => import('./pages/InvoicePage').then((m) => ({ default: m.InvoicePage })));
const AnswerPage = lazy(() => import('./pages/AnswerPage').then((m) => ({ default: m.AnswerPage })));
const SignPage = lazy(() => import('./pages/SignPage').then((m) => ({ default: m.SignPage })));
const SignReplyPage = lazy(() => import('./pages/SignReplyPage').then((m) => ({ default: m.SignReplyPage })));
const ReplyPage = lazy(() => import('./pages/ReplyPage').then((m) => ({ default: m.ReplyPage })));
const HowPage = lazy(() => import('./pages/HowPage').then((m) => ({ default: m.HowPage })));

export function App() {
  const route = useRoute();
  const clientView = route.name === 'answer' || route.name === 'sign' || route.name === 'invoice';
  const inBriefs = route.name === 'brief' || route.name === 'reply' || route.name === 'signed';

  // Already on the start page: scroll to the list instead of jumping to the top.
  function toBriefs(e: MouseEvent) {
    if (route.name !== 'home') return;
    e.preventDefault();
    document.getElementById('briefs')?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <ToastProvider>
      <div className={clientView ? 'shell' : 'shell has-tabbar'}>
        <header className="topbar no-print">
          <a className="brand" href={clientView ? undefined : '#/'} aria-label="BriefReady">
            <Logo />
            <span aria-hidden="true">
              brief<b>ready</b>
            </span>
          </a>
          {!clientView && (
            <nav className="topnav" aria-label="Main">
              <a href="#/" aria-current={route.name === 'home' ? 'page' : undefined}>
                New brief
              </a>
              <a href="#/#briefs" onClick={toBriefs} aria-current={inBriefs ? 'page' : undefined}>
                My briefs
              </a>
              <a href="#/how" aria-current={route.name === 'how' ? 'page' : undefined}>
                How it works
              </a>
            </nav>
          )}
          <span className="spacer" />
          <span className="privacy-pill" title="Messages are analysed in your browser. Nothing is uploaded unless you press the AI button.">
            {clientView ? (
              'No sign-in needed'
            ) : (
              <>
                <span className="long">Private: runs in your browser</span>
                <span className="short">Private</span>
              </>
            )}
          </span>
        </header>
        <main>
          <Suspense fallback={<div className={clientView ? 'client muted' : 'muted'}>Opening…</div>}>
            {route.name === 'home' && <Home />}
            {route.name === 'brief' && <BriefPage key={route.id} id={route.id} />}
            {route.name === 'answer' && <AnswerPage key={route.payload} payload={route.payload} />}
            {route.name === 'reply' && <ReplyPage key={route.payload} payload={route.payload} />}
            {route.name === 'sign' && <SignPage key={route.payload} payload={route.payload} />}
            {route.name === 'signed' && <SignReplyPage key={route.payload} payload={route.payload} />}
            {route.name === 'invoice' && <InvoicePage key={route.payload} payload={route.payload} />}
            {route.name === 'how' && <HowPage />}
            {route.name === 'notfound' && (
              <div className="card">
                <h2>Page not found</h2>
                <a href="#/">Go to the start</a>
              </div>
            )}
          </Suspense>
        </main>
        <footer className="footer no-print">
          BriefReady · Team Picka · CodeAstra India 2026 · AI reads, code verifies, people decide.
        </footer>
        {!clientView && (
          <nav className="tabbar no-print" aria-label="Main">
            <a href="#/" aria-current={route.name === 'home' ? 'page' : undefined}>
              <Icon.plus />
              New
            </a>
            <a href="#/#briefs" onClick={toBriefs} aria-current={inBriefs ? 'page' : undefined}>
              <Icon.stack />
              Briefs
            </a>
            <a href="#/how" aria-current={route.name === 'how' ? 'page' : undefined}>
              <Icon.question />
              How it works
            </a>
          </nav>
        )}
      </div>
    </ToastProvider>
  );
}
