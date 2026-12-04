import { AnswerPage } from './pages/AnswerPage';
import { BriefPage } from './pages/BriefPage';
import { Home } from './pages/Home';
import { HowPage } from './pages/HowPage';
import { ReplyPage } from './pages/ReplyPage';
import { useRoute } from './router';
import { Logo, ToastProvider } from './util';

export function App() {
  const route = useRoute();
  const clientView = route.name === 'answer';
  return (
    <ToastProvider>
      <header className="topbar no-print">
        <a className="brand" href={clientView ? undefined : '#/'}>
          <Logo />
          BriefReady
        </a>
        {!clientView && (
          <nav className="topnav" aria-label="Main">
            <a href="#/" aria-current={route.name === 'home' ? 'page' : undefined}>
              New brief
            </a>
            <a href="#/#briefs">My briefs</a>
            <a href="#/how" aria-current={route.name === 'how' ? 'page' : undefined}>
              How it works
            </a>
          </nav>
        )}
        <span className="spacer" />
        <span className="privacy-pill" title="Messages are analysed in your browser. Nothing is uploaded unless you press the AI button.">
          {clientView ? 'No sign-in needed' : 'Private: runs in your browser'}
        </span>
      </header>
      <main>
        {route.name === 'home' && <Home />}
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
    </ToastProvider>
  );
}
