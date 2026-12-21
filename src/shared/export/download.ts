// Saves a text file from an extension page (popup) without the `downloads` permission:
// a blob URL and an <a download> click, like downloadFiles() in src/content/guard/convert.ts.

export function saveTextFile(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** "markwise-grades-2026-12-21.csv" in the student's local date. */
export function datedName(prefix: string, ext: string, now = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `${prefix}-${d}.${ext}`;
}
