import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    strictPort: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/questions.json'] }
  }
});
