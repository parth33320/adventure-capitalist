// Diablo-style gear for stores. Pure data and rules, no DOM.
// A store has a style slot (Fashion Atelier garments, unlocked by the coded fashion_affixes slice)
// and one security rig slot. A second rig slot opens once any slice reaches mastery Level 4.
// Garments follow the same rarity table the Atelier slice teaches: more affixes, more income.
export const AFFIX_COUNT = { common: 0, magic: 2, rare: 4, legendary: 6 };
export const AFFIX_INCOME = 0.02;
export const GEAR = {
  silk_magic: { label: 'Silk apron (magic)', slot: 'style', rarity: 'magic', cost: 100, needs: 'atelier' },
  silk_rare: { label: 'Tailored coat (rare)', slot: 'style', rarity: 'rare', cost: 250, needs: 'atelier' },
  silk_legendary: { label: 'Runway gown (legendary)', slot: 'style', rarity: 'legendary', cost: 600, needs: 'atelier' },
  tripwire_rig: { label: 'Tripwire rig', slot: 'rig', cost: 100, physical: 1, cyber: 0, needs: null },
  waf_rig: { label: 'Request filter rig', slot: 'rig', cost: 150, physical: 0, cyber: 1.5, needs: 'cyber' },
  vault_rig: { label: 'Vault rig', slot: 'rig', cost: 300, physical: 0.5, cyber: 0.5, needs: 'hardened' },
};
export const ATELIER_SLICE = 'fashion_affixes';
export const slotLayout = hardened => (hardened > 0 ? ['style', 'rig', 'rig'] : ['style', 'rig']);
export const affixesOf = itemId => {
  const g = GEAR[itemId];
  return g && g.rarity ? AFFIX_COUNT[g.rarity] : 0;
};
// Income multiplier from one store's gear row. Only style gear changes income.
export const incomeBonus = row =>
  1 + (row || []).reduce((s, id) => s + affixesOf(id) * AFFIX_INCOME, 0);
// Defense rating added by one store's rigs.
export const rigBonus = row => (row || []).reduce((acc, id) => {
  const g = GEAR[id];
  if (!g || g.slot !== 'rig') return acc;
  return { physical: acc.physical + g.physical, cyber: acc.cyber + g.cyber };
}, { physical: 0, cyber: 0 });
export const needText = need => ({
  atelier: 'Mount the Atelier Affix Table slice to unlock Fashion Atelier garments.',
  cyber: 'Mount a security slice (for example rate_limit or escape_html) to unlock this rig.',
  hardened: 'Reach mastery Level 4 on any slice to unlock this rig.',
}[need] || '');
export function unmet({ need, mounted, hardened, cyberCount }) {
  if (need === 'atelier' && !(mounted && mounted[ATELIER_SLICE])) return needText(need);
  if (need === 'cyber' && cyberCount < 1) return needText(need);
  if (need === 'hardened' && hardened < 1) return needText(need);
  return '';
}
export function validateEquip({ itemId, index, ownsStore, row, cash, mounted, hardened, cyberCount }) {
  const item = GEAR[itemId];
  if (!item) return { ok: false, reason: 'Choose a piece of gear.' };
  if (!ownsStore) return { ok: false, reason: 'Buy and mount this store first.' };
  const layout = slotLayout(hardened);
  if (!Number.isInteger(index) || index < 0 || index >= layout.length) return { ok: false, reason: 'That slot is not open yet.' };
  if (layout[index] !== item.slot) return { ok: false, reason: `${item.label} fits a ${item.slot} slot.` };
  const need = unmet({ need: item.needs, mounted, hardened, cyberCount });
  if (need) return { ok: false, reason: need };
  if ((row || [])[index] === itemId) return { ok: false, reason: 'That gear is already equipped here.' };
  if (cash < item.cost) return { ok: false, reason: `${item.label} costs $${item.cost}. You have $${Math.floor(cash)}.` };
  return { ok: true, cost: item.cost };
}
