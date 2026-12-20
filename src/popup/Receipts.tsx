import type { AssessmentRecord, Receipt } from '../shared/types';
import { formatDue } from '../shared/time';

export const RECENT_RECEIPTS = 5;

const STATUS_LABEL: Record<Receipt['status'], string> = {
  processed: 'Processed',
  processing: 'Processing',
  failed: 'Upload failed',
  'not-submitted': 'Not submitted',
};

export function recentReceipts(receipts: Receipt[]): Receipt[] {
  const key = (r: Receipt) => r.submittedAt ?? r.failures.at(-1)?.at ?? r.savedAt;
  return [...receipts].sort((a, b) => key(b).localeCompare(key(a))).slice(0, RECENT_RECEIPTS);
}

export function Receipts({
  receipts,
  assessments,
  tz,
}: {
  receipts: Receipt[];
  assessments: Record<string, AssessmentRecord>;
  tz: string;
}) {
  if (receipts.length === 0) {
    return (
      <p class="muted receipts-empty">
        No receipts yet. On a Crowdmark course page, click "Show submission log" next to an assignment to save
        one.
      </p>
    );
  }
  return (
    <ul class="receipts">
      {recentReceipts(receipts).map((r) => {
        const a = assessments[r.assignmentId];
        const title = r.title ?? a?.title ?? 'Assessment';
        const course = r.courseName ?? a?.courseName ?? a?.courseSlug;
        return (
          <li class={`receipt status-${r.status}`} key={r.assignmentId}>
            <details>
              <summary>
                <span class="main">
                  <span class="title">{title}</span>
                  <span class="course">
                    {course ? `${course} · ` : ''}
                    {r.submittedAt ? `submitted ${formatDue(new Date(r.submittedAt), tz)}` : 'not submitted'}
                  </span>
                </span>
                <span class="chip">{STATUS_LABEL[r.status]}</span>
              </summary>
              {r.failures.length > 0 && (
                <p class="fail-note">
                  {r.failures.map((f) => `${formatDue(new Date(f.at), tz)}: ${f.note}`).join('; ')}
                </p>
              )}
              {r.processedAt && <p class="meta">Processed {formatDue(new Date(r.processedAt), tz)}</p>}
              {r.files.length > 0 ? (
                <table class="files">
                  <tbody>
                    {r.files.map((f, i) => (
                      <tr key={i}>
                        <td class="q">{f.question}</td>
                        <td class="name" title={f.name}>
                          {f.name}
                          {f.pages > 1 ? ` (${f.pages} pages)` : ''}
                        </td>
                        <td class="md5" title={f.md5 ?? ''}>
                          {f.md5 ? `MD5 ${f.md5.slice(0, 8)}…` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p class="meta">No file uploads in the log (answers may have been typed).</p>
              )}
              {(r.url ?? a?.url) && (
                <a class="open" href={r.url ?? a?.url} target="_blank" rel="noreferrer">
                  Open on Crowdmark
                </a>
              )}
            </details>
          </li>
        );
      })}
    </ul>
  );
}
