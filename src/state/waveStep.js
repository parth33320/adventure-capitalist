import { canSpawn, planWave, resolveWave, ratingFor, fizzle, scheduleNext, FIRST_WAVE_MS, countCyberSlices } from '../engine/waves';
import { DEFENSE_KINDS } from '../engine/territory';
import { hardenedCount } from '../engine/mastery';
import { estimateIncomePerSec } from '../utils/game';
import { getSecurityCoverage } from './reducers/features';
import { selectLayout } from './selectors';
import {
  waveScheduledAction, waveSpawnedAction, waveResolvedAction, storesExpiredAction,
} from './actions';

// Everything the resolver needs, read from the store. Also used to show the live defense rating.
export function buildCtx(state, now) {
  const { town, features, balance } = state;
  const income = estimateIncomePerSec(state);
  return {
    now, defenses: town.defenses, kinds: DEFENSE_KINDS, cash: balance.amount, incomePerSec: income,
    power: Math.max(1, income), hardened: hardenedCount(features.mounted),
    cyberCount: countCyberSlices(features.mounted), coverage: getSecurityCoverage(features), botRaids: town.botRaids, gear: town.gear || {},
  };
}

export const liveRating = (state, wave) => ratingFor(wave, buildCtx(state, Date.now())).rating;

// One tick of the wave director. Pure: given the state, the time and whether the tab is hidden,
// it returns the actions to dispatch. The caller owns the clock and the dispatching.
export function stepWaves({ state, now, hidden, rivals }) {
  const actions = [];
  const { town, empire } = state;

  if (Object.values(town.stores).some(s => s.status === 'contested' && s.contestedUntil <= now)) {
    actions.push(storesExpiredAction(now));
  }

  const wave = town.activeWave;
  const income = estimateIncomePerSec(state);
  const power = Math.max(1, income);

  if (wave) {
    if (now < wave.arrivesAt) return actions;
    const next = scheduleNext(now, town.seed, town.waveCount);
    if (hidden || town.paused) {
      actions.push(waveResolvedAction(fizzle(wave, 'You were away, and offline empires are never attacked. The wave fizzled.'), next, now));
      return actions;
    }
    const outcome = resolveWave(wave, buildCtx(state, now));
    actions.push(waveResolvedAction(outcome, next, now));
    return actions;
  }

  if (!town.nextWaveAt) {
    actions.push(waveScheduledAction(now + FIRST_WAVE_MS));
    return actions;
  }

  const layout = selectLayout(state);
  const stores = layout.owned.filter(id => layout.storePlots[id]).map(id => ({ id, ...layout.storePlots[id] }));
  const verdict = canSpawn({
    now, hidden, paused: town.paused, shieldUntil: empire.shieldUntil, nextWaveAt: town.nextWaveAt,
    hasStore: stores.length > 0, activeWave: null,
  });
  if (!verdict.ok) return actions;
  const planned = planWave({ now, seed: town.seed, waveCount: town.waveCount, power, stores, rivals: rivals.listRivals({ playerPower: power, now }) });
  if (planned) actions.push(waveSpawnedAction(planned));
  return actions;
}
