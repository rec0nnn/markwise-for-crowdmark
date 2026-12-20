# Guard harness (dev only)

Runs the real Submission Guard (pdf.js rendering, canvas pixel checks, DataTransfer) in an
ordinary Chrome tab, against the *assumed* upload page in `fixtures/assumed/`. Useful until a
real Crowdmark upload page can be tested.

```
npx vite build -c scripts/harness/vite.harness.config.ts
cp scripts/harness/index.html .harness/ && node scripts/harness/make-test-files.mjs
npx vite preview --outDir .harness --port 4317 --host 127.0.0.1
```
Open http://127.0.0.1:4317/ and use DevTools (`analyzeFile`, `__log`, `guard` are on `window`).
