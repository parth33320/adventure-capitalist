import { generateTown, assignStorePlots, assignAnnexPlots, openBands } from '../engine/territory';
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
  return { town, bands, storePlots, fogPlots, annexPlots, owned, mountedIds };
}

export const selectSlotsFree = state =>
  totalSlots(state.features.mounted) - state.town.defenses.filter(d => d.viaSlot).length;
