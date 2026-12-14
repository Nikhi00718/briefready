import { lazy, Suspense, useEffect } from 'react';
import { BriefPage } from './pages/BriefPage';
import { Briefs } from './pages/Briefs';
import { Landing } from './pages/Landing';
import { NewBrief } from './pages/NewBrief';
import { CrashGuard } from './components/Crash';
import { useRoute } from './router';
import { Icon, Logo, scrollToId, ToastProvider, useToast } from './util';

// Pages opened from a link or rarely are loaded on demand, keeping the main bundle under 500 kB. The
// client invoice page also carries the QR encoder. The landing page, the lists and the brief stay in the main bundle.
const InvoicePage = lazy(() => import('./pages/InvoicePage').then((m) => ({ default: m.InvoicePage })));
const AnswerPage = lazy(() => import('./pages/AnswerPage').then((m) => ({ default: m.AnswerPage })));
const SignPage = lazy(() => import('./pages/SignPage').then((m) => ({ default: m.SignPage })));
const SignReplyPage = lazy(() => import('./pages/SignReplyPage').then((m) => ({ default: m.SignReplyPage })));
const ReplyPage = lazy(() => import('./pages/ReplyPage').then((m) => ({ default: m.ReplyPage })));
const SyncJoin = lazy(() => import('./components/SyncCard').then((m) => ({ default: m.SyncJoin })));
const PaidPage = lazy(() => import('./pages/PaidPage').then((m) => ({ default: m.PaidPage })));
const HowPage = lazy(() => import('./pages/HowPage').then((m) => ({ default: m.HowPage })));

/** Freelancer-side start-up: finish a Gmail sign-in that just came back, and keep devices in sync. */
function Boot() {
  const toast = useToast();
  useEffect(() => {
    void import('./gmail').then(({ finishGmail }) => finishGmail()).then((msg) => msg && toast(msg));
    void import('./sync').then(({ startAutoSync, syncSecret }) => syncSecret() && startAutoSync());
  }, []);
  return null;
}

export function App() {
  const route = useRoute();
  const clientView = route.name === 'answer' || route.name === 'sign' || route.name === 'invoice';
  const inBriefs = route.name === 'brief' || route.name === 'reply' || route.name === 'signed' || route.name === 'paid';

  const here = (on: boolean) => (on ? ('page' as const) : undefined);
  const onBriefs = route.name === 'briefs' || inBriefs;
  const onHow = route.name === 'how' || (route.name === 'home' && route.section === 'how-it-works');

  return (
    <ToastProvider>
      {!clientView && <Boot />}
      <div className={clientView ? 'shell' : 'shell has-tabbar'}>
        <header className="topbar no-print">
          <a className="brand" href={clientView ? undefined : '#/'} role={clientView ? 'img' : undefined} aria-label="BriefReady">
            <Logo />
            <span className="wordmark" aria-hidden="true">
              Brief <i>/</i> Ready
            </span>
          </a>
          {!clientView && (
            <nav className="topnav" aria-label="Main">
              <a href="#/how-it-works" aria-current={here(onHow)} onClick={() => scrollToId('how-it-works')}>
                How it works
              </a>
              <a href="#/briefs" aria-current={here(onBriefs)}>
                My briefs
              </a>
            </nav>
          )}
          <span className="spacer" />
          {route.name !== 'home' && (
          <span className="privacy-pill" title="Messages and screenshots are read in your browser. Only what you choose leaves it: a voice note you add, the AI second read, and replies and sync, which are sealed first.">
            {clientView ? (
              'No sign-in needed'
            ) : (
              <>
                <span className="long">Private: runs in your browser</span>
                <span className="short">Private</span>
              </>
            )}
          </span>
          )}
          {!clientView && route.name !== 'new' && route.name !== 'briefs' && (
            <a className="btn primary" href="#/new">
              Start brief
            </a>
          )}
        </header>
        <main>
          <CrashGuard key={window.location.hash} client={clientView}>
          <Suspense fallback={<div className={clientView ? 'client muted' : 'muted'}>Opening…</div>}>
            {route.name === 'home' && <Landing section={route.section} />}
            {route.name === 'new' && <NewBrief />}
            {route.name === 'briefs' && <Briefs />}
            {route.name === 'brief' && <BriefPage key={route.id} id={route.id} />}
            {route.name === 'answer' && <AnswerPage key={route.payload} payload={route.payload} />}
            {route.name === 'reply' && <ReplyPage key={route.payload} payload={route.payload} />}
            {route.name === 'sign' && <SignPage key={route.payload} payload={route.payload} />}
            {route.name === 'signed' && <SignReplyPage key={route.payload} payload={route.payload} />}
            {route.name === 'invoice' && <InvoicePage key={route.payload} payload={route.payload} />}
            {route.name === 'paid' && <PaidPage key={route.payload} payload={route.payload} />}
            {route.name === 'how' && <HowPage />}
            {route.name === 'sync' && <SyncJoin secret={route.secret} />}
            {route.name === 'notfound' && (
              <div className="card">
                <h2>Page not found</h2>
                <a href="#/">Go to the start</a>
              </div>
            )}
          </Suspense>
          </CrashGuard>
        </main>
        <footer className="footer no-print">
          BriefReady · Team Picka · CodeAstra India 2026 · AI reads, code verifies, people decide.
        </footer>
        {!clientView && (
          <nav className="tabbar no-print" aria-label="Main">
            <a href="#/" aria-current={here(route.name === 'home' && !route.section)}>
              <Icon.home />
              Home
            </a>
            <a href="#/how-it-works" aria-current={here(onHow)} onClick={() => scrollToId('how-it-works')}>
              <Icon.steps />
              How
            </a>
            <a href="#/new" aria-current={here(route.name === 'new')}>
              <Icon.plus />
              New brief
            </a>
            <a href="#/briefs" aria-current={here(onBriefs)}>
              <Icon.stack />
              My briefs
            </a>
          </nav>
        )}
      </div>
    </ToastProvider>
  );
}
