// Builds one lazily loaded feature bundle, chosen by --mode:
//   vite build -c vite.lazy.config.ts --mode smart-upload  ->  dist/smart-upload/smart-upload.js
//   vite build -c vite.lazy.config.ts --mode archive       ->  dist/archive/archive.js
// Entry: src/content/<mode>/entry.ts. Loaded at runtime with loadLazyBundle() (features/registry.ts).
import { defineConfig } from 'vite';
import { LAZY_BUNDLES } from './manifest.config.ts';

export default defineConfig(({ mode }) => {
  if (!(LAZY_BUNDLES as readonly string[]).includes(mode)) {
    throw new Error(`vite.lazy.config.ts: --mode must be one of ${LAZY_BUNDLES.join(', ')} (got "${mode}")`);
  }
  return {
    publicDir: false,
    build: {
      outDir: `dist/${mode}`,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: `src/content/${mode}/entry.ts`,
        formats: ['es'],
        fileName: () => `${mode}.js`,
      },
      minify: true,
      rollupOptions: { output: { codeSplitting: false } },
    },
  };
});
