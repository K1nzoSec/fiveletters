import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths so the built page loads from file:// inside Electron.
  base: './',
  build: { outDir: 'dist', emptyOutDir: true },
  server: { port: 5173, strictPort: true },
  test: { environment: 'node' },
});
