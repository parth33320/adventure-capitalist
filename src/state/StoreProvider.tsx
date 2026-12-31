import { createContext, useCallback, useContext, useRef, useSyncExternalStore, type ReactNode } from 'react';
import type { Action, Store } from './store';
import type { EmpireState } from './types';

export type EmpireStore = Store<EmpireState, Action>;

const StoreContext = createContext<EmpireStore | null>(null);

export function StoreProvider({ store, children }: { store: EmpireStore; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): EmpireStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside a StoreProvider');
  return store;
}

export function useDispatch() {
  return useStore().dispatch;
}

// Subscribes to one slice of the Empire state. A selector that returns a new but equal value does
// not re-render, and the snapshot stays stable so React never loops.
export function useSelector<T>(selector: (state: EmpireState) => T, isEqual: (a: T, b: T) => boolean = Object.is): T {
  const store = useStore();
  const cache = useRef<{ state: EmpireState; selector: (s: EmpireState) => T; selected: T } | null>(null);
  const getSnapshot = useCallback(() => {
    const state = store.getState();
    const c = cache.current;
    if (c && c.state === state && c.selector === selector) return c.selected;
    const next = selector(state);
    const selected = c && isEqual(c.selected, next) ? c.selected : next;
    cache.current = { state, selector, selected };
    return selected;
  }, [store, selector, isEqual]);
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}
