// Offline use: the build lists every app file so the service worker saves all of them on the first visit.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { precacheList } from '../server/precache';

describe('offline file list', () => {
  it('has the start page and every built asset, and leaves out maps and the large OCR files', () => {
    const list = precacheList(['index.html', 'assets/index-a1.js', 'assets/Arrived-b2.js', 'assets/inter-c3.woff2', 'assets/index-a1.js.map', 'ocr/tesseract-core.wasm.js', 'sw.js']);
    expect(list).toEqual(['/', '/icon.svg', '/manifest.webmanifest', '/assets/Arrived-b2.js', '/assets/index-a1.js', '/assets/inter-c3.woff2']);
  });

  it('the service worker saves the list on install, never caches the API, and never answers a missing script with HTML', () => {
    const sw = readFileSync('public/sw.js', 'utf8');
    expect(sw).toContain("fetch('/precache.json'");
    expect(sw).toContain("url.pathname.startsWith('/api/')");
    expect(sw).toMatch(/if \(e\.request\.mode === 'navigate'\) return/);
  });
});
