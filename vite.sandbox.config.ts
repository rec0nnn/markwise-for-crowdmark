// Builds the HEIC converter that runs inside the sandboxed page public/sandbox/heic.html.
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/sandbox',
    emptyOutDir: false,
    sourcemap: false,
    minify: true,
    lib: {
      entry: 'src/sandbox/heic.ts',
      formats: ['iife'],
      name: 'MarkwiseHeic',
      fileName: () => 'heic.js',
    },
  },
});
