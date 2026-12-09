import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { devApi } from './server/devApi.ts';
import { ocrAssets } from './server/ocrAssets.ts';

export default defineConfig({
  plugins: [react(), devApi(), ocrAssets()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
