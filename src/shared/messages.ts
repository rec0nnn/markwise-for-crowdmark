// Messages sent with chrome.runtime.sendMessage between Markwise's own parts.
// Integrator-owned. To add a message, note it in CONTRACT_CHANGES.md.
// Archive's course-download messages (markwise:archive-*) live in src/content/archive/messages.ts.
//
// The background worker accepts messages only from Markwise's own content script on
// https://app.crowdmark.com/ (see isFromCrowdmarkContentScript).

export const MSG_UPLOAD_FAILED = 'markwise:upload-failed';

/** Content script -> background: a receipt with a new upload failure was just saved. */
export interface UploadFailedMessage {
  type: typeof MSG_UPLOAD_FAILED;
  assignmentId: string;
}

export type MarkwiseMessage = UploadFailedMessage;

export function isUploadFailedMessage(msg: unknown): msg is UploadFailedMessage {
  const m = msg as Partial<UploadFailedMessage> | null;
  return typeof m === 'object' && m !== null && m.type === MSG_UPLOAD_FAILED && typeof m.assignmentId === 'string';
}

export function isFromCrowdmarkContentScript(sender: chrome.runtime.MessageSender): boolean {
  return sender.id === chrome.runtime.id && !!sender.url?.startsWith('https://app.crowdmark.com/');
}
