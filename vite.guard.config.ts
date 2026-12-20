// Builds the lazily loaded Submission Guard bundle: dist/guard/guard.js (ES module).
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/guard',
    emptyOutDir: false,
    sourcemap: false,
    lib: {
      entry: 'src/content/guard/entry.ts',
      formats: ['es'],
      fileName: () => 'guard.js',
    },
    minify: true,
    rollupOptions: { output: { codeSplitting: false } },
  },
});
