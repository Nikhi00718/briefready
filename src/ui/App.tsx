import { AnswerPage } from './pages/AnswerPage';
import { BriefPage } from './pages/BriefPage';
import { HowPage } from './pages/HowPage';
import { Landing } from './pages/Landing';
import { NewBrief } from './pages/NewBrief';
import { ReplyPage } from './pages/ReplyPage';
import { useRoute } from './router';
import { Icon, Logo, scrollToId, ToastProvider } from './util';

export function App() {
  const route = useRoute();
  const clientView = route.name === 'answer';
  const section = 'section' in route ? route.section : undefined;
  const here = (on: boolean) => (on ? ('page' as const) : undefined);
  const onNew = route.name === 'new' && !section;
  const onBriefs = section === 'briefs' || route.name === 'brief';
  const onHow = section === 'how-it-works' || route.name === 'how';
  return (
    <ToastProvider>
      <div className={clientView ? undefined : 'has-bottomnav'}>
        <header className="topbar no-print">
          <a className="brand" href={clientView ? undefined : '#/'} aria-label="BriefReady">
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
              <a href="#/briefs" aria-current={here(onBriefs)} onClick={() => scrollToId('briefs')}>
                My briefs
              </a>
            </nav>
          )}
          <span className="spacer" />
          {clientView ? (
            <span className="privacy-pill">No sign-in needed</span>
          ) : (
            <>
              {route.name !== 'home' && (
                <span className="privacy-pill app" title="Messages are analysed in your browser. Nothing is uploaded unless you press the AI button.">
                  Private: runs in your browser
                </span>
              )}
              {!onNew && (
                <a className="btn primary" href="#/new">
                  Start brief
                </a>
              )}
            </>
          )}
        </header>
        <main>
          {route.name === 'home' && <Landing section={route.section} />}
          {route.name === 'new' && <NewBrief section={route.section} />}
          {route.name === 'brief' && <BriefPage id={route.id} />}
          {route.name === 'answer' && <AnswerPage payload={route.payload} />}
          {route.name === 'reply' && <ReplyPage payload={route.payload} />}
          {route.name === 'how' && <HowPage />}
          {route.name === 'notfound' && (
            <div className="card">
              <h2>Page not found</h2>
              <a href="#/">Go to the start</a>
            </div>
          )}
        </main>
        <footer className="footer no-print">
          BriefReady · Team Picka · CodeAstra India 2026 · AI reads, code verifies, people decide.
        </footer>
        {!clientView && (
          <nav className="bottomnav no-print" aria-label="Main, mobile">
            <a href="#/" aria-current={here(route.name === 'home' && !section)}>
              <Icon.home />
              Home
            </a>
            <a href="#/how-it-works" aria-current={here(onHow)} onClick={() => scrollToId('how-it-works')}>
              <Icon.steps />
              How
            </a>
            <a href="#/new" aria-current={here(onNew)}>
              <Icon.plus />
              New brief
            </a>
            <a href="#/briefs" aria-current={here(onBriefs)} onClick={() => scrollToId('briefs')}>
              <Icon.grid />
              My briefs
            </a>
          </nav>
        )}
      </div>
    </ToastProvider>
  );
}
