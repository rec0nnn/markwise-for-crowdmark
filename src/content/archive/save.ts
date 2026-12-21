// Saves a file the way downloadFiles() in src/content/guard/convert.ts does: a blob URL and
// <a download>. Markwise has no "downloads" permission (AGENTS.md, constraint 1) and needs none
// for this. Kept separate so Archive doesn't pull in convert.ts (pdf.js, HEIC sandbox).
// Owner: Agent D.

export function saveFile(name: string, bytes: Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.documentElement.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
