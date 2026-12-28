import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';

export default defineConfig({
  root: fs.realpathSync(process.cwd()),
  // react-router 7: the page build must load the same file Node does
  ssr: { resolve: { externalConditions: ['module-sync', 'node'] } },
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/v1': 'http://127.0.0.1:3000',
      '/meta': 'http://127.0.0.1:3000',
      '/health': 'http://127.0.0.1:3000',
    },
  },
});
