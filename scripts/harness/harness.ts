// Dev-only harness: runs the real Guard code (pdf.js, canvas, DataTransfer) in a normal Chrome
// tab against the ASSUMED upload page. Not part of the extension. See scripts/harness/README.md.
import { analyzeFile } from '../../src/content/guard/analyze';
import { compressPdf, setInputFiles } from '../../src/content/guard/convert';
import { startGuard } from '../../src/content/guard/guard';
import page from '../../fixtures/assumed/assignment-upload.html?raw';

document.body.innerHTML = new DOMParser().parseFromString(page, 'text/html').body.innerHTML;
const log = (window as unknown as { __log: string[] }).__log = [] as string[];
document.getElementById('submit')!.addEventListener('click', () => log.push('CROWDMARK-SUBMIT'));
for (const i of document.querySelectorAll('input[type="file"]')) i.addEventListener('change', () => log.push('CROWDMARK-CHANGE'));
Object.assign(window, { analyzeFile, compressPdf, setInputFiles, guard: startGuard() });
document.title = 'harness ready';
