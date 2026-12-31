import { useEffect } from 'react';
import { useDispatch, useStore } from '../../state/StoreProvider';
import { stepWaves } from '../../state/waveStep';
import { rivalSource } from '../../utils/rivals';
import { WAVE_SPAWNED, WAVE_RESOLVED } from '../../state/actionTypes';
import { sfx } from '../../utils/audio';

// Real-time wave director. Runs once a second, only while the tab exists, and asks the pure
// stepWaves() what to do. It never reads the clock inside the engine.
export function useWaveLoop() {
  const store = useStore();
  const dispatch = useDispatch();
  useEffect(() => {
    const tick = () => {
      const actions = stepWaves({
        state: store.getState(), now: Date.now(),
        hidden: typeof document !== 'undefined' && document.hidden, rivals: rivalSource,
      });
      actions.forEach(a => {
        dispatch(a);
        if (a.type === WAVE_SPAWNED) {
          sfx.raid();
          const w = a.payload.wave;
          // Offline bots announce their raids through the rival source, the same path an online source would use.
          if (w.raider) rivalSource.announceIncoming({ rivalId: w.raider.id, name: w.raider.name, label: w.raider.label, kind: w.kind, at: w.spawnedAt });
        }
        if (a.type === WAVE_RESOLVED) sfx[a.payload.outcome.kind === 'breached' ? 'fail' : 'pass']();
      });
    };
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [store, dispatch]);
}
