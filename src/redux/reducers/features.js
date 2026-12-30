import { MOUNT_FEATURE } from '../actionTypes';
import { MAX_INCOME_MULTIPLIER } from '../../engine/director';

const initialState = { mounted: {} };

export default function(state = initialState, action) {
  switch (action.type) {
    case MOUNT_FEATURE: {
      const { blueprintId, effect } = action.payload;
      if (state.mounted[blueprintId]) return state;
      return {
        mounted: { ...state.mounted, [blueprintId]: { effect, at: Date.now() } }
      };
    }
    default:
      return state;
  }
}

// Derived values. Everything passes through the Director's caps.
export const getMultiplier = (features, businessId) => {
  const mounted = Object.values((features && features.mounted) || {});
  const product = mounted
    .filter(m => m.effect.kind === 'multiplier' && m.effect.business === businessId)
    .reduce((p, m) => p * m.effect.factor, 1);
  return Math.min(product, MAX_INCOME_MULTIPLIER);
};

export const getPassivePerSec = features =>
  Object.values((features && features.mounted) || {})
    .filter(m => m.effect.kind === 'passive')
    .reduce((s, m) => s + m.effect.perSec, 0);

export const getSecurityCoverage = features =>
  Math.min(
    1,
    Object.values((features && features.mounted) || {})
      .filter(m => m.effect.kind === 'security')
      .reduce((s, m) => s + m.effect.coverage, 0)
  );
