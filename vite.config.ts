import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/finnhub': {
        target: 'https://finnhub.io',
        changeOrigin: true,
        followRedirects: true,
        rewrite: (path) => path.replace(/^\/finnhub/, ''),
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
  },
});