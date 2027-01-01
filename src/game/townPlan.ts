// Pure planning for the town scene. Turns the Empire state into plain data the scene paints and the
// React panel reads. No Phaser, no DOM, no clock: callers pass `now`.
import { DEFENSE_KINDS, validatePlacement, ZONES, BAND, bandOf } from '../engine/territory';
import { GEAR, slotLayout } from '../engine/gear';
import { hardenedCount } from '../engine/mastery';
import { storeIncome } from '../state/income';
import type { EmpireState, Wave, DefensePiece } from '../state/types';

export type Zone = typeof ZONES[number];
export interface StoreMark {
  id: string;
  name: string;
  col: number;
  row: number;
  fogged: boolean;
  price: number;
  status: 'fogged' | 'secure' | 'contested' | 'shielded';
  // Text that always accompanies the color and the icon.
  statusText: string;
  perSec: number;
  auto: boolean;
  takeover: number;
  slots: string[];
  gear: (string | null)[];
  incomeText: string;
  rivalPct: number;
  rivalName: string;
}
export interface RivalMark { id: string; name: string; col: number; row: number; stunned: boolean }
export interface TownPlan {
  seed: number;
  bands: number;
  tiles: string[][];
  cols: number;
  rows: number;
  zones: { id: string; name: string; open: boolean; label: string }[];
  stores: StoreMark[];
  annex: { id: string; col: number; row: number }[];
  rivals: RivalMark[];
  defenses: DefensePiece[];
  wave: Wave | null;
  avatar: { col: number; row: number };
  paused: boolean;
}

interface Layout {
  town: { tiles: string[][]; cols: number; rows: number; seed: number };
  bands: number;
  storePlots: Record<string, { col: number; row: number }>;
  fogPlots: Record<string, { col: number; row: number }>;
  annexPlots: Record<string, { col: number; row: number }>;
  rivalPlots?: { id: string; name: string; col: number; row: number }[];
}

export const money = (n: number) => (n >= 100 ? Math.round(n).toLocaleString() : String(Number(n.toFixed(2))));

export function planTown(state: EmpireState, layout: Layout, now: number): TownPlan {
  const shielded = state.empire.shieldUntil > now;
  const hardened = hardenedCount(state.features.mounted);
  const mark = (id: string, plot: { col: number; row: number }, fogged: boolean): StoreMark => {
    const b = state.businesses[id];
    const inc = fogged ? { perSec: 0, auto: false, factor: 1, rivalPct: 0, rivalName: '' } : storeIncome(state, id, now);
    const st = state.town.stores[id];
    const contested = !fogged && !!st && st.status === 'contested' && st.contestedUntil > now;
    const status = fogged ? 'fogged' : contested ? 'contested' : shielded ? 'shielded' : 'secure';
    const statusText = { fogged: 'LOCKED', contested: 'CONTESTED', shielded: 'SHIELDED', secure: 'SECURE' }[status];
    return {
      id, name: b.name, col: plot.col, row: plot.row, fogged, price: b.price, status, statusText,
      perSec: inc.perSec, auto: inc.auto, takeover: contested ? st.takeover : 0, slots: slotLayout(hardened, id),
      gear: slotLayout(hardened, id).map((_, i) => ((state.town.gear && state.town.gear[id]) || [])[i] || null),
      incomeText: fogged ? `$${money(b.price)}` : `$${money(inc.perSec)}/s${inc.auto ? '' : ' manual'}`,
      rivalPct: inc.rivalPct, rivalName: inc.rivalName,
    };
  };
  const stores = [
    ...Object.keys(layout.storePlots).map(id => mark(id, layout.storePlots[id], false)),
    ...Object.keys(layout.fogPlots).map(id => mark(id, layout.fogPlots[id], true)),
  ];
  return {
    seed: layout.town.seed, bands: layout.bands, tiles: layout.town.tiles, cols: layout.town.cols, rows: layout.town.rows,
    zones: ZONES.map((z, i) => ({ id: z.id, name: z.name, open: i < layout.bands, label: i < layout.bands ? z.name.toUpperCase() : `${z.name.toUpperCase()} (LOCKED)` })),
    stores,
    annex: Object.keys(layout.annexPlots).map(id => ({ id, ...layout.annexPlots[id] })),
    rivals: (layout.rivalPlots || []).map(r => ({ ...r, stunned: ((state.raids && state.raids.rivalShields) || {})[r.id] > now })),
    defenses: state.town.defenses,
    wave: state.town.activeWave,
    avatar: state.town.avatar,
    paused: state.town.paused,
  };
}

export type TapIntent =
  | { type: 'locked'; message: string }
  | { type: 'invalid'; message: string }
  | { type: 'place'; kind: string; col: number; row: number; viaSlot: boolean; cost: number; message: string }
  | { type: 'select-store'; id: string; move: true }
  | { type: 'select-rival'; id: string; name: string; stunned: boolean; move: false }
  | { type: 'open-build'; col: number; row: number; businessId: string | null; message: string; move: false }
  | { type: 'blank'; message: string; move: true };

export interface TapInput {
  col: number;
  row: number;
  tool: string;
  useSlot: boolean;
  state: EmpireState;
  layout: Layout;
  slotsFree: number;
  now?: number;
}

// What a tap on one tile means. The scene and the keyboard share this, so they can never disagree.
export function resolveTap({ col, row, tool, useSlot, state, layout, slotsFree, now = Date.now() }: TapInput): TapIntent {
  if (bandOf(col) >= layout.bands) return { type: 'locked', message: 'That zone is still locked. Install more upgrades to open it.' };
  if (tool !== 'inspect') {
    const v = validatePlacement({
      town: layout.town, kind: tool, col, row, bands: layout.bands,
      storePlots: { ...layout.fogPlots, ...layout.storePlots, ...rivalPlotMap(layout) }, annexPlots: layout.annexPlots,
      defenses: state.town.defenses, cash: state.balance.amount, slotsFree, useSlot,
    });
    if (!v.ok) return { type: 'invalid', message: v.reason || 'That placement is not allowed.' };
    const def = DEFENSE_KINDS[tool as keyof typeof DEFENSE_KINDS];
    return { type: 'place', kind: tool, col, row, viaSlot: !!v.viaSlot, cost: v.cost,
      message: `${def.label} placed${v.viaSlot ? ' with a free build coupon' : ` for $${v.cost}`}.` };
  }
  const at = (plots: Record<string, { col: number; row: number }>) =>
    Object.keys(plots).find(id => plots[id].col === col && plots[id].row === row);
  const owned = at(layout.storePlots);
  if (owned) return { type: 'select-store', id: owned, move: true };
  const fog = at(layout.fogPlots);
  if (fog) {
    const b = state.businesses[fog];
    return { type: 'open-build', col, row, businessId: fog, move: false,
      message: `${b.name} is fogged. Code its slice, then buy it for $${b.price.toLocaleString()}. Opening the build drawer.` };
  }
  // A rival shop stands on a plot, so it must be checked before the empty-plot fallback.
  const rival = (layout.rivalPlots || []).find(r => r.col === col && r.row === row);
  if (rival) {
    const shields = (state.raids && state.raids.rivalShields) || {};
    return { type: 'select-rival', id: rival.id, name: rival.name, stunned: (shields[rival.id] || 0) > now, move: false };
  }
  if (layout.town.tiles[row][col] === 'plot') {
    return { type: 'open-build', col, row, businessId: null, move: false, message: 'Unbuilt plot. Opening the build drawer.' };
  }
  return { type: 'blank', move: true, message: 'Nothing to build here. Plots sit beside the roads.' };
}

export const BAND_WIDTH = BAND;
export const gearLabel = (id: string | null) => (id && GEAR[id as keyof typeof GEAR] ? GEAR[id as keyof typeof GEAR].label : 'Empty');

// ---- Placement mode ----
export const TOOL_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(DEFENSE_KINDS).map(([k, d]) => [k, d.label]),
);

// Every tile where this defense could stand right now, ignoring cash. The map highlights these.
export function validTiles(state: EmpireState, layout: Layout, tool: string): { col: number; row: number }[] {
  if (!(tool in DEFENSE_KINDS)) return [];
  const out: { col: number; row: number }[] = [];
  const maxCol = Math.min(layout.town.cols, layout.bands * BAND);
  for (let row = 0; row < layout.town.rows; row++) {
    for (let col = 0; col < maxCol; col++) {
      const v = validatePlacement({
        town: layout.town, kind: tool, col, row, bands: layout.bands,
        storePlots: { ...layout.fogPlots, ...layout.storePlots, ...rivalPlotMap(layout) }, annexPlots: layout.annexPlots,
        defenses: state.town.defenses, cash: Infinity, slotsFree: 0, useSlot: false,
      });
      if (v.ok) out.push({ col, row });
    }
  }
  return out;
}
const rivalPlotMap = (layout: Layout) => Object.fromEntries((layout.rivalPlots || []).map(r => [`rival:${r.id}:${r.col}`, { col: r.col, row: r.row }]));

// A few words for the floating note on the map. The full reason stays in the status line.
export function shortReason(reason: string): string {
  if (/costs \$/.test(reason)) return 'Not enough cash';
  if (/already built/.test(reason)) return 'Tile occupied';
  if (/on a road tile/.test(reason)) return 'Needs a road tile';
  if (/beside the road/.test(reason)) return 'Not on the road';
  if (/zone is still locked/.test(reason)) return 'Zone locked';
  if (/free build coupon/.test(reason)) return 'No coupon left';
  return 'Cannot build here';
}

// The sentence above the map while a defense is chosen.
export function placementHint(tool: string, slotsFree: number): string {
  const d = DEFENSE_KINDS[tool as keyof typeof DEFENSE_KINDS];
  if (!d) return '';
  const coupon = slotsFree > 0 ? ` or 1 free coupon (${slotsFree} left)` : '';
  return `Placing ${d.label}: tap any highlighted green tile on the map to build ($${d.cost}${coupon}).`;
}
