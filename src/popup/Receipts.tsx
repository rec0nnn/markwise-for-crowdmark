import { Fragment } from 'preact';
import type { AssessmentRecord, Receipt } from '../shared/types';
import { formatDue } from '../shared/time';
import { Figure, StatusLabel, type Tone } from '../shared/ui/components';

export const RECENT_RECEIPTS = 5;

const STATUS: Record<Receipt['status'], { tone: Tone; text: string; icon?: 'pending' }> = {
  processed: { tone: 'success', text: 'Processed' },
  processing: { tone: 'neutral', text: 'Processing', icon: 'pending' },
  failed: { tone: 'danger', text: 'Upload failed' },
  'not-submitted': { tone: 'neutral', text: 'Not submitted' },
};

export function recentReceipts(receipts: Receipt[]): Receipt[] {
  const key = (r: Receipt) => r.submittedAt ?? r.failures.at(-1)?.at ?? r.savedAt;
  return [...receipts].sort((a, b) => key(b).localeCompare(key(a))).slice(0, RECENT_RECEIPTS);
}

/** Each receipt is a disclosure: the status at a glance, the files Crowdmark logged inside. */
export function Receipts({
  receipts,
  assessments,
  tz,
}: {
  receipts: Receipt[];
  assessments: Record<string, AssessmentRecord>;
  tz: string;
}) {
  return (
    <ul class="mw-rows receipts">
      {recentReceipts(receipts).map((r) => {
        const a = assessments[r.assignmentId];
        const title = r.title ?? a?.title ?? 'Assessment';
        const course = r.courseName ?? a?.courseName ?? a?.courseSlug;
        const status = STATUS[r.status];
        const url = r.url ?? a?.url;
        return (
          <li class="mw-row receipt" key={r.assignmentId}>
            <details>
              <summary class="mw-row__link">
                <span class="mw-row__main">
                  <span class="mw-row__title">{title}</span>
                  {course && <span class="mw-row__sub">{course}</span>}
                </span>
                <span class="mw-row__end">
                  <StatusLabel tone={status.tone} icon={status.icon}>
                    {status.text}
                  </StatusLabel>
                </span>
              </summary>
              <div class="receipt-body">
                <dl class="receipt-facts">
                  <dt>Submitted</dt>
                  <dd>{r.submittedAt ? <Figure>{formatDue(new Date(r.submittedAt), tz)}</Figure> : 'Not submitted'}</dd>
                  {r.processedAt && (
                    <>
                      <dt>Processed</dt>
                      <dd>
                        <Figure>{formatDue(new Date(r.processedAt), tz)}</Figure>
                      </dd>
                    </>
                  )}
                  {r.failures.map((f, i) => (
                    <Fragment key={i}>
                      <dt>Failed</dt>
                      <dd>
                        <Figure>{formatDue(new Date(f.at), tz)}</Figure>
                        <br />
                        {f.note}
                      </dd>
                    </Fragment>
                  ))}
                </dl>
                {r.files.length > 0 ? (
                  <table class="files">
                    <caption class="mw-visually-hidden">Files Crowdmark logged</caption>
                    <thead>
                      <tr>
                        <th scope="col">Question</th>
                        <th scope="col">File</th>
                        <th scope="col">MD5</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.files.map((f, i) => (
                        <tr key={i}>
                          <td>{f.question}</td>
                          <td class="name" title={f.name}>
                            {f.name}
                            {f.pages > 1 ? ` (${f.pages} pages)` : ''}
                          </td>
                          <td class="md5" title={f.md5 ?? ''}>
                            {f.md5 ? <Figure>{f.md5.slice(0, 8)}</Figure> : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p class="receipt-note">No file uploads in the log. Answers may have been typed.</p>
                )}
                {url && (
                  <a class="mw-btn mw-btn--quiet" href={url} target="_blank" rel="noreferrer">
                    Open on Crowdmark
                  </a>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
