// Territory progression: roads, oceans, skies, planets. Zones open as you mount more features.
export const ZONES = [
  { id: 'roads', name: 'Roads', min: 0, tile: '#8B949E' },
  { id: 'oceans', name: 'Oceans', min: 5, tile: '#38BDF8' },
  { id: 'skies', name: 'Skies', min: 12, tile: '#D4A14B' },
  { id: 'planets', name: 'Planets', min: 24, tile: '#22C55E' },
];

export const zoneFor = mountedCount =>
  [...ZONES].reverse().find(z => mountedCount >= z.min) || ZONES[0];

export const nextZone = mountedCount => ZONES.find(z => z.min > mountedCount) || null;

// Places mounted feature ids on a grid, row by row.
export function layoutTiles(ids, cols = 8) {
  return ids.map((id, i) => ({ id, col: i % cols, row: Math.floor(i / cols) }));
}

// Threat markers: raid pressure grows as security coverage falls.
export function threatLevel(security, shielded) {
  if (shielded) return { tier: 0, label: 'Shielded' };
  if (security >= 0.6) return { tier: 1, label: 'Low threat' };
  if (security >= 0.25) return { tier: 2, label: 'Elevated threat' };
  return { tier: 3, label: 'High threat' };
}

// ---------------------------------------------------------------------------
// Procedural top-down town. Deterministic per seed. Roads form a grid, plots sit beside roads.
// The map has four 6-column bands that open as zones unlock: Roads, Oceans, Skies, Planets.
// ---------------------------------------------------------------------------
export const COLS = 24;
export const ROWS = 12;
export const BAND = 6;

export const DEFENSE_KINDS = {
  turret: { label: 'Turret', cost: 200, rating: 3, layer: 'physical', on: 'ground' },
  guard: { label: 'Guard', cost: 80, rating: 2, layer: 'physical', on: 'ground' },
  barricade: { label: 'Barricade', cost: 40, rating: 1.5, layer: 'physical', on: 'road' },
  firewall: { label: 'Firewall node', cost: 150, rating: 3, layer: 'cyber', on: 'ground' },
};

export const bandOf = col => Math.floor(col / BAND);

// Bands open with the zone: Roads 1 band, Oceans 2, Skies 3, Planets 4.
export const openBands = mountedCount => ZONES.findIndex(z => z.id === zoneFor(mountedCount).id) + 1;

export function generateTown(seed = 1) {
  const s = Math.abs(Math.floor(seed)) || 1;
  const rowOff = s % 4;
  const colOff = Math.floor(s / 4) % 6;
  const isRoad = (c, r) => r % 4 === rowOff || c % 6 === colOff;
  const tiles = [];
  const plots = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      let type = 'block';
      if (isRoad(c, r)) type = 'road';
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => {
        const cc = c + dc; const rr = r + dr;
        return cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS && isRoad(cc, rr);
      })) type = 'plot';
      row.push(type);
      if (type === 'plot') plots.push({ col: c, row: r });
    }
    tiles.push(row);
  }
  plots.sort((a, b) => bandOf(a.col) - bandOf(b.col) || a.row - b.row || a.col - b.col);
  return { seed: s, cols: COLS, rows: ROWS, tiles, plots };
}

const spaced = (plots, bands, mod, rem) =>
  plots.filter(p => bandOf(p.col) < bands && (p.col + p.row) % mod === rem);

// Stores: one plot per owned business, in order, inside open bands. Never reuses a plot.
export function assignStorePlots(town, businessIds, bands) {
  const pool = spaced(town.plots, bands, 3, 0);
  const out = {};
  businessIds.forEach((id, i) => { if (pool[i]) out[id] = { col: pool[i].col, row: pool[i].row }; });
  return out;
}

// Annexes: one small building per mounted slice, on plots no store uses.
export function assignAnnexPlots(town, sliceIds, bands, storePlots) {
  const used = new Set(Object.values(storePlots).map(p => `${p.col},${p.row}`));
  const pool = spaced(town.plots, bands, 3, 1).filter(p => !used.has(`${p.col},${p.row}`));
  const out = {};
  sliceIds.forEach((id, i) => { if (pool[i]) out[id] = { col: pool[i].col, row: pool[i].row }; });
  return out;
}

export const costOf = kind => (DEFENSE_KINDS[kind] ? DEFENSE_KINDS[kind].cost : 0);

// Validates a defense placement. useSlot spends a mastery slot instead of cash.
export function validatePlacement({ town, kind, col, row, bands, storePlots, annexPlots, defenses, cash, slotsFree, useSlot }) {
  const def = DEFENSE_KINDS[kind];
  if (!def) return { ok: false, reason: 'Choose a defense to place.' };
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= town.cols || row >= town.rows) {
    return { ok: false, reason: 'That tile is outside the map.' };
  }
  if (bandOf(col) >= bands) return { ok: false, reason: 'That zone is still locked. Install more upgrades to open it.' };
  const type = town.tiles[row][col];
  if (def.on === 'road' && type !== 'road') return { ok: false, reason: 'Barricades block roads. Place one on a road tile.' };
  if (def.on === 'ground' && type === 'road') return { ok: false, reason: `${def.label}s go beside the road, not on it.` };
  const key = `${col},${row}`;
  const taken = [
    ...Object.values(storePlots), ...Object.values(annexPlots),
    ...defenses.map(d => ({ col: d.col, row: d.row })),
  ].some(p => `${p.col},${p.row}` === key);
  if (taken) return { ok: false, reason: 'Something is already built on that tile.' };
  if (useSlot) {
    if (slotsFree < 1) return { ok: false, reason: 'No free build coupon left. Reach Level 3 on a code card to earn one.' };
    return { ok: true, cost: 0, viaSlot: true };
  }
  if (cash < def.cost) return { ok: false, reason: `${def.label} costs $${def.cost}. You have $${Math.floor(cash)}.` };
  return { ok: true, cost: def.cost, viaSlot: false };
}

// Avatar movement stays inside the map and the open bands.
export function moveAvatar(avatar, dc, dr, bands) {
  const col = Math.min(COLS - 1, Math.max(0, avatar.col + dc));
  const row = Math.min(ROWS - 1, Math.max(0, avatar.row + dr));
  if (bandOf(col) >= bands) return avatar;
  return { col, row };
}

// Where a physical wave is on its way to a store. Runs along a road, then turns toward the plot.
export function wavePosition(town, target, progress) {
  const p = Math.min(1, Math.max(0, progress));
  const roadRow = town.tiles.findIndex((row, r) => row.every(t => t === 'road') && Math.abs(r - target.row) <= 2);
  const lane = roadRow >= 0 ? roadRow : target.row;
  const leg1 = Math.abs(target.col - 0);
  const leg2 = Math.abs(target.row - lane);
  const total = Math.max(1, leg1 + leg2);
  const dist = p * total;
  if (dist <= leg1) return { col: dist, row: lane };
  const dir = target.row >= lane ? 1 : -1;
  return { col: target.col, row: lane + dir * (dist - leg1) };
}

// ---------------------------------------------------------------------------
// Rival stores. AI Rival (Offline) businesses sit on open plots in the Roads zone. A rival in the same
// city block takes a capped share of your store's customers. It never wipes income.
// ---------------------------------------------------------------------------
export const RIVAL_STORE_COUNT = 3;
// Customer share lost to a same-block rival, by your store's mastery level (0 = upgrade not installed).
export const RIVAL_PRESSURE_BY_LEVEL = [0.15, 0.12, 0.1, 0.08, 0.05];
export const RIVAL_PRESSURE_MIN = 0.05;
export const RIVAL_PRESSURE_MAX = 0.15;
export const RIVAL_PRESSURE_EXTRA = 0.02;

export const roadOffsets = seed => {
  const s = Math.abs(Math.floor(seed)) || 1;
  return { rowOff: s % 4, colOff: Math.floor(s / 4) % 6 };
};
// City blocks sit between roads. Two tiles share a block when no road runs between them.
export function blockOf(seed, col, row) {
  const { rowOff, colOff } = roadOffsets(seed);
  return `${Math.floor((col - colOff) / 6)},${Math.floor((row - rowOff) / 4)}`;
}

// Picks spread-out plots in the Roads band that no store or annex can ever use.
export function assignRivalPlots(town, reserved, count = RIVAL_STORE_COUNT) {
  const used = new Set(reserved.map(p => `${p.col},${p.row}`));
  const pool = town.plots.filter(p => bandOf(p.col) === 0 && (p.col + p.row) % 3 === 2 && !used.has(`${p.col},${p.row}`));
  if (!pool.length) return [];
  const picks = [];
  for (let i = 0; i < count && i < pool.length; i++) {
    picks.push(pool[Math.floor((i * (pool.length - 1)) / Math.max(1, count - 1))]);
  }
  return picks.filter((p, i, a) => a.findIndex(q => q.col === p.col && q.row === p.row) === i);
}

// rivals: [{ id, col, row, stunned }]. level: mastery of the store's own code card, 0 if not installed.
export function marketPressure({ seed, plot, rivals, level = 0, paused = false }) {
  if (!plot || paused) return { pct: 0, rivalIds: [] };
  const block = blockOf(seed, plot.col, plot.row);
  const near = rivals.filter(r => !r.stunned && blockOf(seed, r.col, r.row) === block);
  if (!near.length) return { pct: 0, rivalIds: [] };
  const base = RIVAL_PRESSURE_BY_LEVEL[Math.max(0, Math.min(4, Math.floor(level) || 0))];
  const pct = Math.min(RIVAL_PRESSURE_MAX, Math.max(RIVAL_PRESSURE_MIN, base + RIVAL_PRESSURE_EXTRA * (near.length - 1)));
  return { pct: Math.round(pct * 100) / 100, rivalIds: near.map(r => r.id) };
}
