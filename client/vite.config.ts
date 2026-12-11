import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In development, API calls go to the Express server.
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
});
