import {
  TOWN_MOVE, TOWN_PLACE_DEFENSE, TOWN_SET_PAUSED, WAVE_SCHEDULED, WAVE_SPAWNED, WAVE_DEFENDED,
  WAVE_RESOLVED, STORE_RECLAIMED, STORES_EXPIRED, EQUIP_GEAR, WAVE_FORCED,
} from '../actionTypes';
import { moveAvatar } from '../../engine/territory';
import { applyContest, newStore, expireContested } from '../../engine/waves';

const initialState = {
  seed: 1337,
  avatar: { col: 1, row: 1 },
  defenses: [],
  stores: {},
  gear: {},
  paused: false,
  nextWaveAt: 0,
  activeWave: null,
  waveCount: 0,
  botRaids: {},
  lastWave: '',
};

export default function(state = initialState, action) {
  switch (action.type) {
    case TOWN_MOVE:
      return { ...state, avatar: moveAvatar(state.avatar, action.payload.dc, action.payload.dr, action.payload.bands) };
    case TOWN_PLACE_DEFENSE:
      return { ...state, defenses: [...state.defenses, action.payload.defense] };
    case EQUIP_GEAR: {
      const { businessId, index, itemId } = action.payload;
      const row = [...((state.gear || {})[businessId] || [])];
      row[index] = itemId;
      return { ...state, gear: { ...(state.gear || {}), [businessId]: Array.from(row, v => v || null) } };
    }
    case TOWN_SET_PAUSED:
      // Safe Mode calls off any wave that has not landed yet.
      return {
        ...state,
        paused: action.payload.paused,
        activeWave: action.payload.paused ? null : state.activeWave,
        lastWave: action.payload.paused && state.activeWave ? 'Safe Mode called off the incoming wave.' : state.lastWave,
      };
    case WAVE_FORCED:
      return { ...state, nextWaveAt: action.payload.now };
    case WAVE_SCHEDULED:
      return { ...state, nextWaveAt: action.payload.nextWaveAt };
    case WAVE_SPAWNED:
      return { ...state, activeWave: action.payload.wave, waveCount: state.waveCount + 1 };
    case WAVE_DEFENDED:
      if (!state.activeWave) return state;
      return { ...state, activeWave: { ...state.activeWave, activeDefense: Math.max(state.activeWave.activeDefense, action.payload.amount) } };
    case WAVE_RESOLVED: {
      const { outcome, nextWaveAt } = action.payload;
      const stores = outcome.contest
        ? { ...state.stores, [outcome.contest.businessId]: applyContest(state.stores[outcome.contest.businessId], outcome.contest) }
        : state.stores;
      const botRaids = outcome.botRaid
        ? { ...state.botRaids, [outcome.botRaid.botId]: [...(state.botRaids[outcome.botRaid.botId] || []), { at: outcome.botRaid.at, success: outcome.botRaid.success }].slice(-10) }
        : state.botRaids;
      return { ...state, activeWave: null, nextWaveAt, stores, botRaids, lastWave: outcome.message };
    }
    case STORE_RECLAIMED:
      return { ...state, stores: { ...state.stores, [action.payload.businessId]: newStore() }, lastWave: 'You reclaimed the store.' };
    case STORES_EXPIRED: {
      const stores = expireContested(state.stores, action.payload.now);
      return stores === state.stores ? state : { ...state, stores };
    }
    default:
      return state;
  }
}
