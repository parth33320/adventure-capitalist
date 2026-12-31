import { getMultiplier } from './reducers/features';
import { storeFactor } from '../engine/waves';
import { rankPerk } from '../engine/career';
import { incomeBonus } from '../engine/gear';
import type { EmpireState } from './types';

// Equity, rank and a burst window scale every store the same way.
export const incomeShare = (empire: EmpireState['empire'], now: number): number =>
  (empire.equityOwned / 100) * rankPerk(empire.rank) * (empire.burstUntil > now ? 1.5 : 1);

export interface StoreIncome {
  perCycle: number;
  perSec: number;
  auto: boolean;
  factor: number;
}

// What one store earns per run, with every multiplier applied. One function, used by the cards and the map.
export function storeIncome(state: EmpireState, id: string, now: number): StoreIncome {
  const b = state.businesses[id];
  const factor = storeFactor(state.town.stores[id], now);
  const perCycle = b.profit * getMultiplier(state.features, id) * incomeShare(state.empire, now)
    * incomeBonus(state.town.gear && state.town.gear[id]) * factor;
  return { perCycle, perSec: perCycle / b.timeTaken, auto: b.hasManager, factor };
}
