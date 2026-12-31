import { MOUNT_FEATURE, UPGRADE_MASTERY, TUNE_FEATURE } from '../actionTypes';
import { MAX_INCOME_MULTIPLIER } from '../../engine/director';
import { effectWithMastery, TUNE_MAX } from '../../engine/mastery';

// mounted[id] = { effect, at, mastery (1-4), tune (0-5) }. verified[id] = highest independently verified level.
const initialState = { mounted: {}, verified: {} };

const level = l => Math.min(4, Math.max(1, Math.floor(Number(l)) || 1));

export default function(state = initialState, action) {
  const verified = state.verified || {};
  switch (action.type) {
    case MOUNT_FEATURE: {
      const { blueprintId, effect, masteryLevel } = action.payload;
      if (state.mounted[blueprintId]) return state;
      return {
        ...state,
        verified,
        mounted: {
          ...state.mounted,
          [blueprintId]: { effect, at: Date.now(), mastery: level(masteryLevel || verified[blueprintId]), tune: 0 },
        },
      };
    }
    case UPGRADE_MASTERY: {
      const { blueprintId } = action.payload;
      const next = Math.max(verified[blueprintId] || 1, level(action.payload.level));
      const mounted = state.mounted[blueprintId]
        ? { ...state.mounted, [blueprintId]: { ...state.mounted[blueprintId], mastery: Math.max(level(state.mounted[blueprintId].mastery), next) } }
        : state.mounted;
      return { ...state, verified: { ...verified, [blueprintId]: next }, mounted };
    }
    case TUNE_FEATURE: {
      const m = state.mounted[action.payload.blueprintId];
      if (!m || level(m.mastery) < 4) return state; // tuning unlocks at Level 4
      const tune = Math.min(TUNE_MAX, Math.max(0, Math.floor(action.payload.value) || 0));
      return { ...state, mounted: { ...state.mounted, [action.payload.blueprintId]: { ...m, tune } } };
    }
    default:
      return state;
  }
}

// Every effect is scaled by its mastery, then the Director's caps apply.
const effectOf = m => effectWithMastery(m.effect, m.mastery, m.tune);
const mountedList = features => Object.values((features && features.mounted) || {});

export const getMultiplier = (features, businessId) => {
  const product = mountedList(features)
    .map(effectOf)
    .filter(e => e.kind === 'multiplier' && e.business === businessId)
    .reduce((p, e) => p * e.factor, 1);
  return Math.min(product, MAX_INCOME_MULTIPLIER);
};

export const getPassivePerSec = features =>
  mountedList(features).map(effectOf).filter(e => e.kind === 'passive').reduce((s, e) => s + e.perSec, 0);

export const getSecurityCoverage = features =>
  Math.min(1, mountedList(features).map(effectOf).filter(e => e.kind === 'security').reduce((s, e) => s + e.coverage, 0));

export const getMastery = (features, id) =>
  ((features && features.mounted && features.mounted[id] && features.mounted[id].mastery)
    || (features && features.verified && features.verified[id]) || 1);
