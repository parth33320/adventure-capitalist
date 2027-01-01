import { generateTown, assignStorePlots, assignAnnexPlots, openBands, assignRivalPlots } from '../engine/territory';
import { rivalSource } from '../utils/rivals';
import { totalSlots } from '../engine/mastery';

const townCache = {};

// Derived town layout: pure function of the seed, owned businesses and mounted slices.
export function selectLayout(state) {
  const seed = state.town.seed;
  const town = townCache[seed] || (townCache[seed] = generateTown(seed));
  const mountedIds = Object.keys(state.features.mounted);
  const owned = Object.values(state.businesses)
    .filter(b => b.quantityPurchased > 0)
    .sort((a, b) => a.order - b.order)
    .map(b => b.id);
  const bands = openBands(mountedIds.length);
  // Every business has one fixed plot by order, so a store never moves when you buy another.
  // Owned stores are mounted. The rest stay fogged until bought.
  const allIds = Object.values(state.businesses).sort((a, b) => a.order - b.order).map(b => b.id);
  const allPlots = assignStorePlots(town, allIds, bands);
  const storePlots = {};
  const fogPlots = {};
  Object.keys(allPlots).forEach(id => { (owned.includes(id) ? storePlots : fogPlots)[id] = allPlots[id]; });
  const annexPlots = assignAnnexPlots(town, mountedIds, bands, allPlots);
  const rivalPlots = rivalStoresFor(town, allIds);
  return { town, bands, storePlots, fogPlots, annexPlots, rivalPlots, owned, mountedIds };
}

// Rival stores never move: they avoid every plot a store or any future annex could use.
const rivalCache = {};
function rivalStoresFor(town, allIds) {
  const key = town.seed + ':' + allIds.length;
  if (rivalCache[key]) return rivalCache[key];
  const reserved = [...Object.values(assignStorePlots(town, allIds, 4)), ...Object.values(assignAnnexPlots(town, Array.from({ length: 60 }, (_, i) => 'x' + i), 4, {}))];
  // Active rivals own the shops, so a Skirmish win against one can stun its shop.
  const owners = rivalSource.listRivals({ playerPower: 1, now: 0 }).sort((a, b) => Number(a.idle) - Number(b.idle));
  const plots = assignRivalPlots(town, reserved);
  return (rivalCache[key] = plots.map((p, i) => ({ id: owners[i % owners.length].id, name: `${owners[i % owners.length].name} Shop`, col: p.col, row: p.row })));
}
export const selectSlotsFree = state =>
  totalSlots(state.features.mounted) - state.town.defenses.filter(d => d.viaSlot).length;
