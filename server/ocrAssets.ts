// Screenshot reading runs in the browser with tesseract.js (docs/MEDIA.md). Its worker, engine and
// language data are served from this site under /ocr/ — no third-party CDN, so the image never leaves
// the device. This plugin serves them in development and copies them into dist/ocr at build time.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import { OCR_LANGS } from '../src/ocrLangs.ts';

/** Served path → file in node_modules. */
export const OCR_FILES: Record<string, string> = {
  'ocr/worker.min.js': 'tesseract.js/dist/worker.min.js',
  'ocr/core/tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'ocr/core/tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'ocr/core/tesseract-core-relaxedsimd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'ocr/lang/eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  ...Object.fromEntries(OCR_LANGS.map(([l]) => [`ocr/lang/${l}.traineddata.gz`, `@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`])),
};

const TYPES: Record<string, string> = { js: 'text/javascript', gz: 'application/gzip' };

export function ocrAssets(root = process.cwd()): Plugin {
  const source = (rel: string) => join(root, 'node_modules', OCR_FILES[rel]);
  let outDir = join(root, 'dist');
  return {
    name: 'briefready-ocr-assets',
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rel = (req.url ?? '').split('?')[0].replace(/^\//, '');
        if (!(rel in OCR_FILES)) return next();
        res.setHeader('content-type', TYPES[rel.split('.').pop()!] ?? 'application/octet-stream');
        res.end(readFileSync(source(rel)));
      });
    },
    closeBundle() {
      for (const rel of Object.keys(OCR_FILES)) {
        if (!existsSync(source(rel))) throw new Error(`OCR file missing: ${OCR_FILES[rel]} (run npm install)`);
        const to = join(outDir, rel);
        mkdirSync(dirname(to), { recursive: true });
        copyFileSync(source(rel), to);
      }
    },
  };
}
