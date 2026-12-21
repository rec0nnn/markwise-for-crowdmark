// Popup Study tab (STUB). Owner: Agent E (Study Tools). See AGENTS.md.
// Contract: export `StudyTab`, a component with no props, rendered by the tab router in
// src/popup/App.tsx inside <section class="body">.

import { openStudyPage } from '../../shared/pages';

export function StudyTab() {
  return (
    <div class="empty">
      <p>Review the questions you lost marks on.</p>
      <button type="button" class="link" onClick={() => openStudyPage()}>
        Open mistake notebook
      </button>
    </div>
  );
}
