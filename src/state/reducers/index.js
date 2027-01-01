import { combineReducers } from "../store";
import balance from "./balance";
import businesses from "./businesses";
import managers from "./managers";
import awayEarning from "./awayEarning";
import features from "./features";
import learning from "./learning";
import empire from "./empire";
import town from "./town";
import raids from "./raids";
import { HIRE_MANAGER, TOWN_PLACE_DEFENSE, STORE_RECLAIMED, EQUIP_GEAR, WAVE_FORCED } from "../actionTypes";
import { canHireManager } from "../../engine/automation";
import { validatePlacement, DEFENSE_KINDS } from "../../engine/territory";
import { reclaimCost, countCyberSlices } from "../../engine/waves";
import { validateEquip, GEAR } from "../../engine/gear";
import { hardenedCount } from "../../engine/mastery";
import { estimateIncomePerSec } from "../../utils/game";
import { selectLayout, selectSlotsFree } from "../selectors";

const combined = combineReducers({ balance, businesses, managers, awayEarning, features, learning, empire, town, raids });

// Rules that need more than one slice of state live here, so no UI can bypass them:
//  - a manager needs cash AND its automation slice mounted, and is charged the real price
//  - a defense must be a legal placement, and is charged the real cost (or a mastery slot)
//  - reclaiming a store charges the real bail
export default function rootReducer(state, action) {
  // Async persistence backends restore a whole save at once.
  if (action.type === 'HYDRATE') return combined(action.payload, { type: '@@HYDRATE' });
  // Start fresh: a brand-new empire at $0.
  if (action.type === 'RESET_SAVE') return combined(undefined, { type: '@@INIT' });
  if (state) {
    if (action.type === HIRE_MANAGER) {
      const manager = state.managers[action.payload.manager.id];
      const verdict = canHireManager({ manager, balance: state.balance.amount, features: state.features });
      if (!verdict.ok) return state;
      return combined(state, { ...action, payload: { ...action.payload, manager } });
    }
    if (action.type === TOWN_PLACE_DEFENSE) {
      const d = action.payload.defense;
      const { town, bands, storePlots, fogPlots, annexPlots, rivalPlots } = selectLayout(state);
      const v = validatePlacement({
        town, kind: d.kind, col: d.col, row: d.row, bands, storePlots: { ...fogPlots, ...storePlots, ...Object.fromEntries(rivalPlots.map(r => [`rival:${r.id}:${r.col}`, r])) }, annexPlots,
        defenses: state.town.defenses, cash: state.balance.amount,
        slotsFree: selectSlotsFree(state), useSlot: d.viaSlot,
      });
      if (!v.ok || !DEFENSE_KINDS[d.kind]) return state;
      return combined(state, { ...action, payload: { defense: { ...d, viaSlot: v.viaSlot }, cost: v.cost } });
    }
    // Start wave now never works in Safe Mode or while a wave is already on its way.
    if (action.type === WAVE_FORCED && (state.town.paused || state.town.activeWave)) return state;
    if (action.type === EQUIP_GEAR) {
      const { businessId, index, itemId } = action.payload;
      const biz = state.businesses[businessId];
      const v = validateEquip({
        itemId, index, ownsStore: !!biz && biz.quantityPurchased > 0, row: (state.town.gear || {})[businessId],
        cash: state.balance.amount, mounted: state.features.mounted, hardened: hardenedCount(state.features.mounted),
        cyberCount: countCyberSlices(state.features.mounted), businessId,
      });
      if (!v.ok || !GEAR[itemId]) return state;
      return combined(state, { ...action, payload: { ...action.payload, cost: v.cost } });
    }
    if (action.type === STORE_RECLAIMED) {
      const store = state.town.stores[action.payload.businessId];
      if (!store || store.status !== 'contested') return state;
      const cost = reclaimCost(store, estimateIncomePerSec(state));
      if (state.balance.amount < cost) return state;
      return combined(state, { ...action, payload: { ...action.payload, cost } });
    }
  }
  return combined(state, action);
}
