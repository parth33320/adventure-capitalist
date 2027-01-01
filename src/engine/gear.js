// Diablo-style gear for stores. Pure data and rules, no DOM.
// Every store has one themed upgrade socket that matches what the business actually is, plus a
// security rig socket. A second rig socket opens once any code card reaches mastery Level 4.
// Themed upgrades roll affixes by rarity, the same table the Atelier slice teaches:
// magic 2, rare 4, legendary 6. Each affix adds 2% income to that store.
export const AFFIX_COUNT = { common: 0, magic: 2, rare: 4, legendary: 6 };
export const AFFIX_INCOME = 0.02;

// Niches decide which themed socket a store gets.
export const NICHES = {
  food: { label: 'Food and retail', socket: 'supply', socketLabel: 'Supply and equipment' },
  fashion: { label: 'Fashion atelier', socket: 'style', socketLabel: 'Atelier garment' },
  tech: { label: 'DevOps, tech and services', socket: 'infra', socketLabel: 'Infra and tooling' },
};
// The Movie Studio runs a costume department and the Hockey Team sells a jersey line, so they are
// the two couture businesses. Everything else is food and retail, or services.
export const BUSINESS_NICHE = {
  lemonade_stand: 'food',
  pizza_delivery: 'food',
  donut_shop: 'food',
  shrimp_boat: 'food',
  movie_studio: 'fashion',
  hockey_team: 'fashion',
  newspaper_delivery: 'tech',
  car_wash: 'tech',
  bank: 'tech',
  oil_company: 'tech',
};
export const nicheOf = businessId => NICHES[BUSINESS_NICHE[businessId] || 'food'];

export const GEAR = {
  // Food and retail
  cooler_magic: { label: 'Insulated cooler (magic)', slot: 'supply', rarity: 'magic', cost: 100, needs: null },
  juicer_rare: { label: 'Express juicer (rare)', slot: 'supply', rarity: 'rare', cost: 250, needs: null },
  neon_legendary: { label: 'Neon sign (legendary)', slot: 'supply', rarity: 'legendary', cost: 600, needs: 'hardened' },
  // Fashion atelier, unlocked by the coded Atelier Affix Table
  silk_magic: { label: 'Silk apron (magic)', slot: 'style', rarity: 'magic', cost: 100, needs: 'atelier' },
  silk_rare: { label: 'Tailored coat (rare)', slot: 'style', rarity: 'rare', cost: 250, needs: 'atelier' },
  silk_legendary: { label: 'Runway gown (legendary)', slot: 'style', rarity: 'legendary', cost: 600, needs: 'atelier' },
  // DevOps, tech and services
  cdn_magic: { label: 'CDN edge (magic)', slot: 'infra', rarity: 'magic', cost: 100, needs: null },
  scaler_rare: { label: 'Auto-scaler (rare)', slot: 'infra', rarity: 'rare', cost: 250, needs: 'automation' },
  zerotrust_legendary: { label: 'Zero-trust proxy (legendary)', slot: 'infra', rarity: 'legendary', cost: 600, needs: 'cyber' },
  // Security rigs fit every store
  tripwire_rig: { label: 'Tripwire rig', slot: 'rig', cost: 100, physical: 1, cyber: 0, needs: null },
  waf_rig: { label: 'Request filter rig', slot: 'rig', cost: 150, physical: 0, cyber: 1.5, needs: 'cyber' },
  vault_rig: { label: 'Vault rig', slot: 'rig', cost: 300, physical: 0.5, cyber: 0.5, needs: 'hardened' },
};
export const ATELIER_SLICE = 'fashion_affixes';
export const AUTOMATION_SLICE = 'automation_timer';
export const SOCKET_LABEL = { supply: 'Supply and equipment', style: 'Atelier garment', infra: 'Infra and tooling', rig: 'Security rig' };

// The sockets one store has. Without a business id, the food layout is used.
export const slotLayout = (hardened, businessId) => {
  const themed = nicheOf(businessId).socket;
  return hardened > 0 ? [themed, 'rig', 'rig'] : [themed, 'rig'];
};
// Only upgrades that fit this store's sockets.
export const gearFor = (businessId, slot) => Object.keys(GEAR).filter(id => GEAR[id].slot === slot
  && (slot === 'rig' || slot === nicheOf(businessId).socket));

export const affixesOf = itemId => {
  const g = GEAR[itemId];
  return g && g.rarity ? AFFIX_COUNT[g.rarity] : 0;
};
// Income multiplier from one store's gear row. Only themed upgrades change income.
export const incomeBonus = row =>
  1 + (row || []).reduce((s, id) => s + affixesOf(id) * AFFIX_INCOME, 0);
// Defense rating added by one store's rigs.
export const rigBonus = row => (row || []).reduce((acc, id) => {
  const g = GEAR[id];
  if (!g || g.slot !== 'rig') return acc;
  return { physical: acc.physical + g.physical, cyber: acc.cyber + g.cyber };
}, { physical: 0, cyber: 0 });
export const needText = need => ({
  atelier: 'Install the Atelier Affix Table upgrade to unlock Fashion Atelier garments.',
  cyber: 'Install a security upgrade (for example rate_limit or escape_html) to unlock this.',
  hardened: 'Reach mastery Level 4 on any code card to unlock this.',
  automation: 'Install the Automation Timer upgrade to unlock this.',
}[need] || '');
export function unmet({ need, mounted, hardened, cyberCount }) {
  if (need === 'atelier' && !(mounted && mounted[ATELIER_SLICE])) return needText(need);
  if (need === 'automation' && !(mounted && mounted[AUTOMATION_SLICE])) return needText(need);
  if (need === 'cyber' && cyberCount < 1) return needText(need);
  if (need === 'hardened' && hardened < 1) return needText(need);
  return '';
}
export function validateEquip({ itemId, index, ownsStore, row, cash, mounted, hardened, cyberCount, businessId }) {
  const item = GEAR[itemId];
  if (!item) return { ok: false, reason: 'Choose a piece of gear.' };
  if (!ownsStore) return { ok: false, reason: 'Buy this store first.' };
  const layout = slotLayout(hardened, businessId);
  if (!Number.isInteger(index) || index < 0 || index >= layout.length) return { ok: false, reason: 'That socket is not open yet.' };
  if (layout[index] !== item.slot) {
    return { ok: false, reason: `${item.label} does not fit this store. It needs a ${SOCKET_LABEL[item.slot].toLowerCase()} socket.` };
  }
  const need = unmet({ need: item.needs, mounted, hardened, cyberCount });
  if (need) return { ok: false, reason: need };
  if ((row || [])[index] === itemId) return { ok: false, reason: 'That gear is already equipped here.' };
  if (cash < item.cost) return { ok: false, reason: `${item.label} costs $${item.cost}. You have $${Math.floor(cash)}.` };
  return { ok: true, cost: item.cost };
}
