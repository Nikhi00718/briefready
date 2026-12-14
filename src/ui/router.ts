// Hash router: #/ (landing), #/how-it-works (its steps), #/new (paste and review),
// #/briefs (saved briefs), #/b/<id> (brief), #/a/<payload> (client answers),
// #/r/<payload> (reply import), #/how. Everything after '#' stays in the browser.
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home'; section?: 'how-it-works' }
  | { name: 'new'; section?: 'briefs' }
  | { name: 'brief'; id: string }
  | { name: 'answer'; payload: string }
  | { name: 'reply'; payload: string }
  | { name: 'how' }
  | { name: 'notfound' };

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, '') || '/';
  const parts = h.split('/').filter(Boolean);
  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'how-it-works') return { name: 'home', section: 'how-it-works' };
  if (parts[0] === 'new') return { name: 'new' };
  if (parts[0] === 'briefs') return { name: 'new', section: 'briefs' };
  if (parts[0] === 'b' && parts[1]) return { name: 'brief', id: parts[1] };
  if (parts[0] === 'a' && parts[1]) return { name: 'answer', payload: parts.slice(1).join('/') };
  if (parts[0] === 'r' && parts[1]) return { name: 'reply', payload: parts.slice(1).join('/') };
  if (parts[0] === 'how') return { name: 'how' };
  return { name: 'notfound' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => {
      const next = parseRoute(window.location.hash);
      setRoute(next);
      // Pages with a section scroll to it themselves.
      if (!('section' in next)) window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function go(path: string) {
  window.location.hash = path;
}

export function baseUrl(): string {
  return window.location.origin + window.location.pathname;
}
