import { useEffect, useState } from 'preact/hooks';
import { getItem, onItemChanged } from '../shared/storage';

export function App() {
  const [lastVisitAt, setLastVisitAt] = useState<string | undefined>();

  useEffect(() => {
    void getItem('lastVisitAt').then(setLastVisitAt);
    return onItemChanged('lastVisitAt', setLastVisitAt);
  }, []);

  return (
    <main class="popup">
      <header>
        <h1>Markwise</h1>
      </header>
      <section class="body">
        <p>Hello! The extension is installed.</p>
        <p class="muted">
          {lastVisitAt
            ? `Last saw Crowdmark: ${new Date(lastVisitAt).toLocaleString()}`
            : 'Open Crowdmark to get started.'}
        </p>
      </section>
      <footer>Not affiliated with Crowdmark.</footer>
    </main>
  );
}
