// Runs in the PAGE's JavaScript world at document_start (manifest: world "MAIN").
//
// Purpose: let Markwise read JSON that Crowdmark's own page already requested, instead of
// making requests of its own. It wraps fetch/XHR, and for a short allowlist of student API
// responses, posts a *copy* of the body to the isolated content script. Requests and responses
// are passed through untouched.
//
// Self-contained on purpose (no imports): page-world scripts can't use extension APIs.
// The allowlist here is a cheap pre-filter; the content script re-checks every URL with
// classifyApiUrl() before reading anything.

(() => {
  const w = window as unknown as { __markwiseHooked?: boolean };
  if (w.__markwiseHooked) return;
  w.__markwiseHooked = true;

  const TAG = '__markwise';
  const MAX_BODY = 2_000_000;

  function wanted(rawUrl: string): string | null {
    try {
      const url = new URL(rawUrl, location.href);
      if (url.origin !== location.origin) return null;
      // On assessment pages (which may be timed tests) only the timed-check metadata is passed on.
      // Everything else is passed on only from the course list / course pages.
      const page = location.pathname;
      const p = url.pathname;
      // Assessment-page metadata: only used to check whether the assessment is timed (Guard gate).
      if (p === '/api/v2/student/assignments' && url.searchParams.has('filter[exam-master-slug]')) return url.href;
      if (page !== '/' && page !== '/student' && !page.startsWith('/student/courses')) return null;
      if (p === '/api/v2/student/courses' || /^\/api\/v2\/student\/courses\/[^/]+$/.test(p)) return url.href;
      if (p === '/api/v2/student/assignments' && url.searchParams.has('filter[course]')) return url.href;
      if (/^\/api\/v1\/submission_logs\/[0-9a-f-]{36}$/i.test(p)) return url.href;
      return null;
    } catch {
      return null;
    }
  }

  function post(url: string, body: string): void {
    if (body.length > MAX_BODY) return;
    window.postMessage({ [TAG]: 1, kind: 'api-response', url, body }, location.origin);
  }

  const origFetch = window.fetch;
  window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
    const p = origFetch.apply(this, args);
    try {
      const input = args[0];
      const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const url = wanted(rawUrl);
      if (url) {
        p.then((res) => {
          if (res.ok) res.clone().text().then((t) => post(url, t), () => {});
        }, () => {});
      }
    } catch {
      // never interfere with the page
    }
    return p;
  } as typeof fetch;

  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    try {
      const u = wanted(String(url));
      if (u) {
        this.addEventListener('load', () => {
          try {
            if (this.status >= 200 && this.status < 300 && (this.responseType === '' || this.responseType === 'text')) {
              post(u, this.responseText);
            }
          } catch {
            // ignore
          }
        });
      }
    } catch {
      // ignore
    }
    return (origOpen as (...a: unknown[]) => void).call(this, method, url, ...rest);
  } as typeof XMLHttpRequest.prototype.open;
})();
