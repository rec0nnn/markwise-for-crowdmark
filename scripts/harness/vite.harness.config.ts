import { defineConfig } from 'vite';
export default defineConfig({
  publicDir: false,
  build: {
    outDir: '.harness',
    emptyOutDir: true,
    lib: { entry: 'scripts/harness/harness.ts', formats: ['es'], fileName: () => 'harness.js' },
    rollupOptions: { output: { codeSplitting: false } },
  },
});
