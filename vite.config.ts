import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Dev server on port 3000, reachable on every interface (0.0.0.0).
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 3000, host: '0.0.0.0', strictPort: true },
  preview: { port: 3000, host: '0.0.0.0', strictPort: true },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{js,jsx,ts,tsx}'],
    css: false,
  },
});
