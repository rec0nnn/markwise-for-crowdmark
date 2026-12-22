// Design preview server (not part of the build): npx vite -c scripts/preview/vite.preview.config.ts
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  root: 'scripts/preview',
  publicDir: '../../public',
  plugins: [preact()],
  server: { port: 5174, strictPort: true, fs: { allow: ['../..'] } },
});
