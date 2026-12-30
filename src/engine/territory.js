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
