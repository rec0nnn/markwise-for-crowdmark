// Runs inside sandbox/heic.html: a sandboxed extension page, the only place MV3 allows the
// eval that heic2any's decoder needs. It has no extension APIs and no network access to
// anything but itself; it only converts the bytes it is sent.

import heic2any from 'heic2any';

window.addEventListener('message', async (e: MessageEvent) => {
  const d = e.data as { markwiseHeic?: number; data?: ArrayBuffer };
  if (typeof d?.markwiseHeic !== 'number' || !(d.data instanceof ArrayBuffer)) return;
  const reply = (msg: object, transfer: Transferable[] = []) =>
    (e.source as Window | null)?.postMessage({ markwiseHeic: d.markwiseHeic, ...msg }, '*', transfer);
  try {
    const result = await heic2any({ blob: new Blob([d.data], { type: 'image/heic' }), toType: 'image/jpeg', quality: 0.9 });
    const blobs = Array.isArray(result) ? result : [result];
    const jpegs = await Promise.all(blobs.map((b) => b.arrayBuffer()));
    reply({ ok: true, jpegs }, jpegs);
  } catch (err) {
    reply({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});
