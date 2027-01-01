import { createStore } from './store';
import type { Action } from './store';
import type { EmpireState } from './types';
import type { EmpireStore } from './StoreProvider';
import rootReducer from './reducers';
import { processBackgroundCalculating } from '../utils/game';

// Local-first saves. The game never needs a network. Swap the adapter to change where saves live:
// localStorage (default), IndexedDB for large histories, or memory for tests. A cloud adapter can
// implement the same interface later.
export interface Snapshot {
  state: Partial<EmpireState>;
  closedAt?: number;
}

export interface PersistenceAdapter {
  readonly kind: string;
  /** Synchronous read, when the backend allows it, so the first paint already has the save. */
  loadSync?(): Snapshot | undefined;
  load(): Promise<Snapshot | undefined>;
  save(state: EmpireState): void;
  saveClosedAt(time: number): void;
}

const STATE_KEY = 'EmpireTDD_State_v2';
const CLOSED_KEY = 'EmpireTDD_ClosedAt_v2';
// Saves made by the original Adventure Capitalist build are still picked up once.
const LEGACY_STATE_KEY = 'AdventureCapitalist_State';
const LEGACY_CLOSED_KEY = 'AdventureCapitalist_CloseTime';

export class LocalStorageAdapter implements PersistenceAdapter {
  readonly kind = 'localStorage';

  loadSync(): Snapshot | undefined {
    try {
      const raw = localStorage.getItem(STATE_KEY) ?? localStorage.getItem(LEGACY_STATE_KEY);
      if (raw === null) return undefined;
      const closed = localStorage.getItem(CLOSED_KEY) ?? localStorage.getItem(LEGACY_CLOSED_KEY);
      return { state: JSON.parse(raw), closedAt: closed === null ? undefined : Number(closed) };
    } catch {
      return undefined; // a corrupt save must never stop the game from starting
    }
  }

  load() { return Promise.resolve(this.loadSync()); }

  save(state: EmpireState) {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  }

  saveClosedAt(time: number) {
    try { localStorage.setItem(CLOSED_KEY, String(time)); } catch { /* ignore */ }
  }
}

export class MemoryAdapter implements PersistenceAdapter {
  readonly kind = 'memory';
  private snap: Snapshot | undefined;
  loadSync() { return this.snap; }
  load() { return Promise.resolve(this.snap); }
  save(state: EmpireState) { this.snap = { ...this.snap, state: JSON.parse(JSON.stringify(state)) }; }
  saveClosedAt(time: number) { if (this.snap) this.snap = { ...this.snap, closedAt: time }; }
}

export class IndexedDbAdapter implements PersistenceAdapter {
  readonly kind = 'indexeddb';
  constructor(private dbName = 'empire-tdd', private storeName = 'saves') {}

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(this.storeName); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  private async get<T>(key: string): Promise<T | undefined> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction(this.storeName, 'readonly').objectStore(this.storeName).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  private async put(key: string, value: unknown): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction(this.storeName, 'readwrite').objectStore(this.storeName).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async load() {
    try {
      const state = await this.get<Partial<EmpireState>>('state');
      if (!state) return undefined;
      return { state, closedAt: await this.get<number>('closedAt') };
    } catch { return undefined; }
  }

  save(state: EmpireState) { void this.put('state', JSON.parse(JSON.stringify(state))).catch(() => {}); }
  saveClosedAt(time: number) { void this.put('closedAt', time).catch(() => {}); }
}

// Applies offline earnings to a loaded save. Never throws on a damaged save.
export function restore(snapshot: Snapshot): Partial<EmpireState> | undefined {
  try {
    return processBackgroundCalculating(snapshot.state, snapshot.closedAt);
  } catch {
    return undefined;
  }
}

// Writes the state shortly after it changes, and always when the tab is hidden or closing.
export function attachPersistence(store: EmpireStore, adapter: PersistenceAdapter, delayMs = 400) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    adapter.save(store.getState());
  };
  const unsubscribe = store.subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
  });
  const onHide = () => { flush(); adapter.saveClosedAt(Date.now()); };
  const onVisibility = () => { if (document.visibilityState === 'hidden') onHide(); };
  window.addEventListener('pagehide', onHide);
  document.addEventListener('visibilitychange', onVisibility);
  return {
    flush,
    detach() {
      unsubscribe();
      if (timer) clearTimeout(timer);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}

// The one store the whole game shares. Works with any adapter, synchronous or not.
export function createEmpireStore(adapter: PersistenceAdapter = new LocalStorageAdapter()) {
  const first = adapter.loadSync?.();
  const initial = first ? restore(first) : undefined;
  const store = createStore<EmpireState, Action>(rootReducer as never, initial);
  if (!adapter.loadSync) {
    adapter.load().then(snap => {
      const state = snap ? restore(snap) : undefined;
      if (state) store.dispatch({ type: 'HYDRATE', payload: state });
    });
  }
  const persistence = attachPersistence(store, adapter);
  return { store, adapter, persistence };
}

// ---- Start fresh ----
// Every key a save can live under: this build and the original Adventure Capitalist build.
export const SAVE_KEYS = [STATE_KEY, CLOSED_KEY, LEGACY_STATE_KEY, LEGACY_CLOSED_KEY];
export const RESET_SAVE = 'RESET_SAVE';

// True when an old Adventure Capitalist save is on this device. That save is loaded once if no
// Empire.TDD save exists, which is why a first visit can start with cash and managers already running.
export function hasLegacySave(storage: Storage = localStorage): boolean {
  try { return storage.getItem(LEGACY_STATE_KEY) !== null; } catch { return false; }
}

export function clearSaves(storage: Storage = localStorage): string[] {
  const removed: string[] = [];
  SAVE_KEYS.forEach(k => {
    try { if (storage.getItem(k) !== null) { storage.removeItem(k); removed.push(k); } } catch { /* blocked storage */ }
  });
  return removed;
}

// Clears every save key and puts the store back to a brand-new $0 empire. Settings such as sound and
// graphics are kept. The fresh state is then saved like any other change.
export function resetSave(store: EmpireStore, storage: Storage = localStorage) {
  const removed = clearSaves(storage);
  store.dispatch({ type: RESET_SAVE });
  return removed;
}
