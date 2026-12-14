// Hash router: #/ (landing page), #/how-it-works (its steps), #/new (paste a message), #/briefs (My briefs),
// #/b/<id> (brief), #/a/<payload> (client answers),
// #/r/<payload> (reply import), #/s/<payload> (client sign page), #/k/<payload> (signature import), #/sync/<secret> (link a device), #/how. Everything after '#' stays in the browser.
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home'; section?: 'how-it-works' }
  | { name: 'new' }
  | { name: 'briefs' }
  | { name: 'brief'; id: string }
  | { name: 'answer'; payload: string }
  | { name: 'reply'; payload: string }
  | { name: 'sign'; payload: string }
  | { name: 'signed'; payload: string }
  | { name: 'invoice'; payload: string }
  | { name: 'paid'; payload: string }
  | { name: 'how' }
  | { name: 'sync'; secret: string }
  | { name: 'notfound' };

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, '') || '/';
  const parts = h.split('/').filter(Boolean);
  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'how-it-works') return { name: 'home', section: 'how-it-works' };
  if (parts[0] === 'new') return { name: 'new' };
  // '#/#briefs' is the older address of the list.
  if (parts[0] === 'briefs' || parts[0] === '#briefs') return { name: 'briefs' };
  if (parts[0] === 'b' && parts[1]) return { name: 'brief', id: parts[1] };
  if (parts[0] === 'a' && parts[1]) return { name: 'answer', payload: parts.slice(1).join('/') };
  if (parts[0] === 'r' && parts[1]) return { name: 'reply', payload: parts.slice(1).join('/') };
  if (parts[0] === 's' && parts[1]) return { name: 'sign', payload: parts.slice(1).join('/') };
  if (parts[0] === 'k' && parts[1]) return { name: 'signed', payload: parts.slice(1).join('/') };
  if (parts[0] === 'i' && parts[1]) return { name: 'invoice', payload: parts.slice(1).join('/') };
  if (parts[0] === 'p' && parts[1]) return { name: 'paid', payload: parts.slice(1).join('/') };
  if (parts[0] === 'how') return { name: 'how' };
  if (parts[0] === 'sync' && parts[1]) return { name: 'sync', secret: parts[1] };
  return { name: 'notfound' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => {
      const next = parseRoute(window.location.hash);
      setRoute(next);
      // The landing page scrolls to its own section.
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
