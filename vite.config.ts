import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { devApi } from './server/devApi.ts';

export default defineConfig({
  plugins: [react(), devApi()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
