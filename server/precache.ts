// Build step for offline use: list every built file the app may load, so the service worker can save
// all of them on the first visit. Without it, a part of the app never opened online (for example a
// panel that loads on demand) is missing offline. The OCR files under /ocr/ are large and fetched only
// when a screenshot is added, so they are left out.
import type { Plugin } from 'vite';

export function precacheList(files: string[]): string[] {
  const assets = files.filter((f) => f.startsWith('assets/') && !f.endsWith('.map')).map((f) => '/' + f);
  return ['/', '/icon.svg', '/manifest.webmanifest', ...assets.sort()];
}

export function precache(): Plugin {
  return {
    name: 'briefready-precache',
    apply: 'build',
    generateBundle(_options, bundle) {
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(precacheList(Object.keys(bundle))) });
    },
  };
}
