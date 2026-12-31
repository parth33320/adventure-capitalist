import { vi } from 'vitest';
import { createStore, combineReducers } from './store';
import rootReducer from './reducers';
import {
  LocalStorageAdapter, MemoryAdapter, IndexedDbAdapter, createEmpireStore, restore, attachPersistence,
  type PersistenceAdapter,
} from './persistence';
import { increaseBalance } from './actions';
import type { EmpireState } from './types';

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('the store', () => {
  const counter = (s = 0, a: { type: string }) => (a.type === 'inc' ? s + 1 : s);

  it('applies actions, notifies listeners only on a real change, and can unsubscribe', () => {
    const store = createStore(combineReducers({ n: counter }) as never);
    const seen = vi.fn();
    const off = store.subscribe(seen);
    store.dispatch({ type: 'noop' });
    expect(seen).not.toHaveBeenCalled();
    store.dispatch({ type: 'inc' });
    expect(seen).toHaveBeenCalledTimes(1);
    expect((store.getState() as { n: number }).n).toBe(1);
    off();
    store.dispatch({ type: 'inc' });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('combineReducers fills missing slices and reuses the state object when nothing changed', () => {
    const reducer = combineReducers({ a: counter, b: counter });
    const first = reducer({ a: 5 }, { type: '@@INIT' }) as { a: number; b: number };
    expect(first).toEqual({ a: 5, b: 0 });
    expect(reducer(first, { type: 'noop' })).toBe(first);
  });

  it('the Empire reducer starts from a complete state and normalizes partial saves', () => {
    const store = createStore<EmpireState>(rootReducer as never);
    const s = store.getState();
    expect(Object.keys(s).sort()).toEqual(['awayEarning', 'balance', 'businesses', 'empire', 'features', 'learning', 'managers', 'raids', 'town']);
    expect(Object.keys(s.businesses)).toHaveLength(10);
    store.dispatch({ type: 'HYDRATE', payload: { balance: { amount: 42 } } });
    expect(store.getState().balance.amount).toBe(42);
    expect(store.getState().town.seed).toBe(1337); // slices missing from the save are filled in
  });
});

describe('persistence adapters', () => {
  it('LocalStorageAdapter saves and loads, and survives a corrupt save', () => {
    const a = new LocalStorageAdapter();
    expect(a.loadSync()).toBeUndefined();
    a.save({ balance: { amount: 7 } } as EmpireState);
    a.saveClosedAt(123);
    expect(a.loadSync()).toEqual({ state: { balance: { amount: 7 } }, closedAt: 123 });
    localStorage.setItem('EmpireTDD_State_v2', '{not json');
    expect(a.loadSync()).toBeUndefined();
  });

  it('LocalStorageAdapter still reads a save from the original Adventure Capitalist build', () => {
    localStorage.setItem('AdventureCapitalist_State', JSON.stringify({ balance: { amount: 99 } }));
    localStorage.setItem('AdventureCapitalist_CloseTime', '555');
    expect(new LocalStorageAdapter().loadSync()).toEqual({ state: { balance: { amount: 99 } }, closedAt: 555 });
  });

  it('MemoryAdapter keeps a deep copy', async () => {
    const a = new MemoryAdapter();
    const state = { balance: { amount: 1 } } as EmpireState;
    a.save(state);
    state.balance.amount = 2;
    expect((await a.load())?.state.balance?.amount).toBe(1);
  });

  it('IndexedDbAdapter round-trips through a database', async () => {
    const data = new Map<string, unknown>();
    const request = (run: () => unknown) => {
      const req: { result?: unknown; error?: unknown; onsuccess?: () => void; onerror?: () => void } = {};
      queueMicrotask(() => { req.result = run(); req.onsuccess?.(); });
      return req;
    };
    const db = {
      createObjectStore: vi.fn(),
      transaction: () => ({ objectStore: () => ({ get: (k: string) => request(() => data.get(k)), put: (v: unknown, k: string) => request(() => { data.set(k, v); }) }) }),
    };
    vi.stubGlobal('indexedDB', {
      open: () => {
        const req: { result?: unknown; onupgradeneeded?: () => void; onsuccess?: () => void } = {};
        queueMicrotask(() => { req.result = db; req.onupgradeneeded?.(); req.onsuccess?.(); });
        return req;
      },
    });
    const a = new IndexedDbAdapter();
    expect(await a.load()).toBeUndefined();
    a.save({ balance: { amount: 5 } } as EmpireState);
    a.saveClosedAt(77);
    await new Promise(r => setTimeout(r, 20));
    expect(await a.load()).toEqual({ state: { balance: { amount: 5 } }, closedAt: 77 });
    expect(db.createObjectStore).toHaveBeenCalled();
  });
});

describe('createEmpireStore', () => {
  it('starts fresh when there is no save', () => {
    const { store } = createEmpireStore(new MemoryAdapter());
    expect(store.getState().balance.amount).toBe(0);
  });

  it('restores a save made earlier and credits automated income earned while away', () => {
    const adapter = new MemoryAdapter();
    const now = Date.now();
    adapter.save({
      balance: { amount: 100 },
      businesses: { lemonade_stand: { id: 'lemonade_stand', order: 1, name: 'Lemonade', price: 1, timeTaken: 1, quantityPurchased: 1, hasManager: true, profit: 1, icon: '', lastRun: now - 10000 } },
    } as unknown as EmpireState);
    adapter.saveClosedAt(now - 10000);
    const { store } = createEmpireStore(adapter);
    expect(store.getState().balance.amount).toBeGreaterThanOrEqual(109);
    expect(store.getState().awayEarning.amount).toBeGreaterThan(0);
  });

  it('hydrates from an asynchronous backend after the first render', async () => {
    const adapter: PersistenceAdapter = {
      kind: 'async',
      load: () => Promise.resolve({ state: { balance: { amount: 321 } } }),
      save: vi.fn(),
      saveClosedAt: vi.fn(),
    };
    const { store } = createEmpireStore(adapter);
    expect(store.getState().balance.amount).toBe(0);
    await new Promise(r => setTimeout(r, 0));
    expect(store.getState().balance.amount).toBe(321);
  });

  it('writes shortly after a change and always on flush or when the page hides', () => {
    vi.useFakeTimers();
    const adapter = new MemoryAdapter();
    const save = vi.spyOn(adapter, 'save');
    const store = createStore<EmpireState>(rootReducer as never);
    const p = attachPersistence(store as never, adapter, 400);
    store.dispatch(increaseBalance(5));
    store.dispatch(increaseBalance(5));
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(401);
    expect(save).toHaveBeenCalledTimes(1);
    store.dispatch(increaseBalance(1));
    window.dispatchEvent(new Event('pagehide'));
    expect(save).toHaveBeenCalledTimes(2);
    p.detach();
  });

  it('restore never throws on a damaged save', () => {
    expect(restore({ state: null as never })).toBeUndefined();
  });
});
