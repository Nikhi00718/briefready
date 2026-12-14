import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { devApi } from './server/devApi.ts';
import { ocrAssets } from './server/ocrAssets.ts';
import { precache } from './server/precache.ts';

export default defineConfig({
  plugins: [react(), devApi(), ocrAssets(), precache()],
  build: {
    target: 'es2022',
    sourcemap: false,
    // React changes rarely: its own file stays cached between releases.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ }] } } },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
});
