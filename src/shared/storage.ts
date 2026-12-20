// Typed wrapper around chrome.storage.local. All Markwise data lives here and nowhere else.

export interface StorageSchema {
  /** ISO timestamp of the last time the content script ran on a Crowdmark page. */
  lastVisitAt?: string;
}

export type StorageKey = keyof StorageSchema;

export async function getItem<K extends StorageKey>(key: K): Promise<StorageSchema[K]> {
  const result = await chrome.storage.local.get(key);
  return result[key] as StorageSchema[K];
}

export async function setItem<K extends StorageKey>(key: K, value: StorageSchema[K]): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

export function onItemChanged<K extends StorageKey>(
  key: K,
  callback: (value: StorageSchema[K]) => void,
): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && key in changes) {
      callback(changes[key]!.newValue as StorageSchema[K]);
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
