// One small typed store. It keeps the Redux reducer contract, so every reducer written for the
// game stays a pure (state, action) -> state function and every test of them keeps working.
export interface Action {
  type: string;
  payload?: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export type Reducer<S, A extends Action = Action> = (state: S | undefined, action: A) => S;

export interface Store<S, A extends Action = Action> {
  getState(): S;
  dispatch(action: A): A;
  subscribe(listener: () => void): () => void;
}

export function createStore<S, A extends Action = Action>(
  reducer: Reducer<S, A>,
  preloaded?: Partial<S> | S,
): Store<S, A> {
  let state: S = reducer(preloaded as S | undefined, { type: '@@INIT' } as A);
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    dispatch(action) {
      const next = reducer(state, action);
      if (next !== state) {
        state = next;
        listeners.forEach(l => l());
      }
      return action;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

type ReducerMap = Record<string, (state: any, action: any) => any>; // eslint-disable-line @typescript-eslint/no-explicit-any

// Combines slice reducers. Missing slices are filled with each reducer's initial state, and the
// previous state object is reused when no slice changed.
export function combineReducers(reducers: ReducerMap) {
  const keys = Object.keys(reducers);
  return (state: Record<string, unknown> = {}, action: Action) => {
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const key of keys) {
      const before = state[key];
      const after = reducers[key](before, action);
      next[key] = after;
      if (after !== before) changed = true;
    }
    if (!changed && Object.keys(state).length === keys.length) return state;
    return next;
  };
}
