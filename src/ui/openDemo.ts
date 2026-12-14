// Fill this browser with the demo workspace (three sample briefs, see demo.ts) and show it.
import { store } from '../storage/store';
import { go } from './router';

/** Returns the message to show. */
export async function openDemo(): Promise<string> {
  const { buildDemo } = await import('./demo');
  for (const b of buildDemo(localStorage.getItem('briefready.name') || 'Demo Freelancer').reverse()) store.save(b);
  go('/briefs');
  return 'Demo workspace ready: three sample briefs at different stages.';
}
