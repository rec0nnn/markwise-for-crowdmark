// A fake `chrome` API for the design preview: in-memory storage seeded with sample data.
import pkg from '../../package.json';
import { PREVIEW_STORAGE } from './data';

type Listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;
const store: Record<string, unknown> = structuredClone(PREVIEW_STORAGE) as Record<string, unknown>;
const listeners = new Set<Listener>();
const empty = new URLSearchParams(location.search).has('empty');
if (empty) for (const k of ['grades', 'assessments', 'receipts', 'courseConfigs']) delete store[k];

const local = {
  async get(keys?: string | string[] | null) {
    if (keys == null) return structuredClone(store);
    const list = Array.isArray(keys) ? keys : [keys];
    return Object.fromEntries(list.filter((k) => k in store).map((k) => [k, structuredClone(store[k])]));
  },
  async set(items: Record<string, unknown>) {
    const changes: Record<string, chrome.storage.StorageChange> = {};
    for (const [k, v] of Object.entries(items)) {
      changes[k] = { oldValue: store[k], newValue: v };
      store[k] = structuredClone(v);
    }
    listeners.forEach((l) => l(changes, 'local'));
  },
  async remove(key: string | string[]) {
    for (const k of Array.isArray(key) ? key : [key]) delete store[k];
  },
};

(globalThis as unknown as { chrome: unknown }).chrome = {
  storage: { local, onChanged: { addListener: (l: Listener) => listeners.add(l), removeListener: (l: Listener) => listeners.delete(l) } },
  runtime: {
    getURL: (p: string) => `/${p}`,
    getManifest: () => ({ version: pkg.version }),
    openOptionsPage: () => (location.search = '?view=options'),
    sendMessage: async () => undefined,
    lastError: undefined,
    id: 'preview',
  },
  tabs: { create: async ({ url }: { url: string }) => console.log('[preview] open tab', url) },
  permissions: { contains: async () => false, request: async () => false, remove: async () => true },
  sidePanel: { setPanelBehavior: async () => undefined },
};
