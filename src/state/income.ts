import { getMultiplier } from './reducers/features';
import { storeFactor } from '../engine/waves';
import { rankPerk } from '../engine/career';
import { incomeBonus } from '../engine/gear';
import { marketPressure } from '../engine/territory';
import { BLUEPRINTS } from '../engine/blueprints';
import { selectLayout } from './selectors';
import type { EmpireState } from './types';

// Equity, rank and a burst window scale every store the same way.
export const incomeShare = (empire: EmpireState['empire'], now: number): number =>
  (empire.equityOwned / 100) * rankPerk(empire.rank) * (empire.burstUntil > now ? 1.5 : 1);

export interface StoreIncome {
  perCycle: number;
  perSec: number;
  auto: boolean;
  factor: number;
  rivalPct: number;
  rivalName: string;
}

// The code card that upgrades a store. Its mastery level is the store's quality against rivals.
export const sliceForStore = (businessId: string): string | null => {
  const b = (BLUEPRINTS as { id: string; effect?: { business?: string } }[]).find(x => x.effect && x.effect.business === businessId);
  return b ? b.id : null;
};
export const storeLevel = (state: EmpireState, businessId: string) => {
  const id = sliceForStore(businessId);
  const m = id ? state.features.mounted[id] : undefined;
  return m ? (m.mastery || 1) : 0;
};

// Rival pressure on one store, with stunned rivals (beaten in a Skirmish) left out.
export function rivalPressureFor(state: EmpireState, businessId: string, now: number) {
  const layout = selectLayout(state) as unknown as { storePlots: Record<string, { col: number; row: number }>; rivalPlots: { id: string; name: string; col: number; row: number }[] };
  const shields = (state.raids && state.raids.rivalShields) || {};
  const rivals = layout.rivalPlots.map(r => ({ ...r, stunned: (shields[r.id] || 0) > now }));
  const p = marketPressure({ seed: state.town.seed, plot: layout.storePlots[businessId], rivals, level: storeLevel(state, businessId), paused: state.town.paused });
  const first = rivals.find(r => p.rivalIds.includes(r.id));
  return { pct: p.pct, rivalName: first ? first.name : '' };
}

// What one store earns per run, with every multiplier applied. One function, used by the cards and the map.
export function storeIncome(state: EmpireState, id: string, now: number): StoreIncome {
  const b = state.businesses[id];
  const factor = storeFactor(state.town.stores[id], now);
  const rival = b.quantityPurchased > 0 ? rivalPressureFor(state, id, now) : { pct: 0, rivalName: '' };
  const perCycle = b.profit * getMultiplier(state.features, id) * incomeShare(state.empire, now)
    * incomeBonus(state.town.gear && state.town.gear[id]) * factor * (1 - rival.pct);
  return { perCycle, perSec: perCycle / b.timeTaken, auto: b.hasManager, factor, rivalPct: rival.pct, rivalName: rival.rivalName };
}
