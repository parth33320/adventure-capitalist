import { createStore } from '../state/store';
import rootReducer from '../state/reducers';
import { stepWaves, buildCtx } from '../state/waveStep';
import { ratingFor, cyberRating, CYBER_SLICES, countCyberSlices, storeFactor, expireContested, applyContest, CONTEST_MS } from './waves';
import { DEFENSE_KINDS } from './territory';
import { createOfflineRivalSource } from './rivalSource';
import {
  GEAR, AFFIX_COUNT, slotLayout, incomeBonus, rigBonus, validateEquip, ATELIER_SLICE, BUSINESS_NICHE, gearFor,
} from './gear';
import businesses from '../data/businesses';
import { equipGearAction, placeDefenseAction, setPausedAction } from '../state/actions';
import { selectLayout } from '../state/selectors';

const fresh = () => createStore(rootReducer);
const mountEffect = (store, id, effect, mastery = 1) => {
  store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: id, effect, masteryLevel: mastery } });
};
const cash = (store, n) => store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: n } });

describe('gear rules', () => {
  test('each store gets one socket that fits its business, one rig socket, and a second rig at Level 4', () => {
    expect(slotLayout(0, 'lemonade_stand')).toEqual(['supply', 'rig']);
    expect(slotLayout(0, 'movie_studio')).toEqual(['style', 'rig']);
    expect(slotLayout(0, 'bank')).toEqual(['infra', 'rig']);
    expect(slotLayout(1, 'lemonade_stand')).toEqual(['supply', 'rig', 'rig']);
  });

  test('every business maps to a niche, and only the two couture businesses get garments', () => {
    Object.keys(businesses).forEach(id => expect(BUSINESS_NICHE[id]).toBeDefined());
    const fashion = Object.keys(BUSINESS_NICHE).filter(id => BUSINESS_NICHE[id] === 'fashion').sort();
    expect(fashion).toEqual(['hockey_team', 'movie_studio']);
  });

  test('no gowns on a lemonade stand: each store only sees gear that fits its theme', () => {
    const lemonade = gearFor('lemonade_stand', 'supply');
    expect(lemonade).toEqual(['cooler_magic', 'juicer_rare', 'neon_legendary']);
    expect(lemonade.some(id => /silk/.test(id))).toBe(false);
    expect(gearFor('lemonade_stand', 'style')).toEqual([]);
    expect(gearFor('movie_studio', 'style')).toEqual(['silk_magic', 'silk_rare', 'silk_legendary']);
    expect(gearFor('bank', 'infra')).toEqual(['cdn_magic', 'scaler_rare', 'zerotrust_legendary']);
    expect(gearFor('pizza_delivery', 'rig')).toEqual(['tripwire_rig', 'waf_rig', 'vault_rig']);
    Object.keys(BUSINESS_NICHE).forEach(id => {
      slotLayout(0, id).forEach(slot => gearFor(id, slot).forEach(g => expect(GEAR[g].slot).toBe(slot)));
    });
  });

  test('themed upgrades follow the Atelier rarity table: more affixes, more income', () => {
    expect(AFFIX_COUNT).toEqual({ common: 0, magic: 2, rare: 4, legendary: 6 });
    expect(incomeBonus([])).toBe(1);
    expect(incomeBonus(['silk_magic'])).toBeCloseTo(1.04, 8);
    expect(incomeBonus(['silk_legendary'])).toBeCloseTo(1.12, 8);
    expect(incomeBonus(['cooler_magic'])).toBeCloseTo(1.04, 8);
    expect(incomeBonus(['zerotrust_legendary'])).toBeCloseTo(1.12, 8);
    // Rigs never change income.
    expect(incomeBonus([null, 'tripwire_rig'])).toBe(1);
  });

  test('rigs add physical or cyber rating', () => {
    expect(rigBonus(['silk_magic', 'tripwire_rig'])).toEqual({ physical: 1, cyber: 0 });
    expect(rigBonus([null, 'waf_rig', 'vault_rig'])).toEqual({ physical: 0.5, cyber: 2 });
    expect(rigBonus(undefined)).toEqual({ physical: 0, cyber: 0 });
  });

  const base = { index: 0, ownsStore: true, row: [], cash: 1000, mounted: {}, hardened: 0, cyberCount: 0, businessId: 'movie_studio' };
  test('equip validation explains every refusal', () => {
    expect(validateEquip({ ...base, itemId: 'nope' }).ok).toBe(false);
    expect(validateEquip({ ...base, itemId: 'silk_magic', ownsStore: false }).reason).toMatch(/Buy this store first/);
    expect(validateEquip({ ...base, itemId: 'silk_magic' }).reason).toMatch(/Atelier Affix Table/);
    expect(validateEquip({ ...base, itemId: 'silk_magic', businessId: 'lemonade_stand', mounted: { [ATELIER_SLICE]: {} } }).reason)
      .toMatch(/does not fit this store.*atelier garment socket/);
    expect(validateEquip({ ...base, itemId: 'tripwire_rig' }).reason).toMatch(/security rig socket/);
    expect(validateEquip({ ...base, itemId: 'tripwire_rig', index: 2 }).reason).toMatch(/not open yet/);
    expect(validateEquip({ ...base, itemId: 'waf_rig', index: 1 }).reason).toMatch(/security upgrade/);
    expect(validateEquip({ ...base, itemId: 'scaler_rare', businessId: 'bank' }).reason).toMatch(/Automation Timer/);
    expect(validateEquip({ ...base, itemId: 'cooler_magic', businessId: 'lemonade_stand' })).toEqual({ ok: true, cost: 100 });
    expect(validateEquip({ ...base, itemId: 'vault_rig', index: 1 }).reason).toMatch(/Level 4/);
    expect(validateEquip({ ...base, itemId: 'tripwire_rig', index: 1, cash: 10 }).reason).toMatch(/costs \$100/);
    expect(validateEquip({ ...base, itemId: 'tripwire_rig', index: 1 })).toEqual({ ok: true, cost: 100 });
    const withAtelier = { ...base, mounted: { [ATELIER_SLICE]: {} } };
    expect(validateEquip({ ...withAtelier, itemId: 'silk_rare' })).toEqual({ ok: true, cost: 250 });
  });
});

describe('gear in the store', () => {
  test('equipping charges the real cost and sockets the item', () => {
    const store = fresh();
    cash(store, 150);
    store.dispatch(equipGearAction({ businessId: 'lemonade_stand', index: 1, itemId: 'tripwire_rig' }));
    expect(store.getState().town.gear.lemonade_stand).toEqual([null, 'tripwire_rig']);
    expect(store.getState().balance.amount).toBe(50);
  });

  test('a lemonade stand takes supplies, never garments, even with the Atelier installed', () => {
    const store = fresh();
    cash(store, 1000);
    mountEffect(store, ATELIER_SLICE, { kind: 'passive', perSec: 2, cost: 40 });
    store.dispatch(equipGearAction({ businessId: 'lemonade_stand', index: 0, itemId: 'silk_rare' }));
    expect(store.getState().town.gear.lemonade_stand).toBeUndefined();
    expect(store.getState().balance.amount).toBe(1000);
    store.dispatch(equipGearAction({ businessId: 'lemonade_stand', index: 0, itemId: 'cooler_magic' }));
    expect(store.getState().town.gear.lemonade_stand[0]).toBe('cooler_magic');
  });

  test('a store you do not own cannot be geared', () => {
    const store = fresh();
    cash(store, 1000);
    store.dispatch(equipGearAction({ businessId: 'newspaper_delivery', index: 1, itemId: 'tripwire_rig' }));
    expect(store.getState().town.gear.newspaper_delivery).toBeUndefined();
  });

  test('installing the Atelier slice unlocks garments for the couture businesses', () => {
    const store = fresh();
    cash(store, 1000);
    const s = store.getState();
    store.dispatch({ type: 'HYDRATE', payload: { ...s, businesses: { ...s.businesses, movie_studio: { ...s.businesses.movie_studio, quantityPurchased: 1 } } } });
    store.dispatch(equipGearAction({ businessId: 'movie_studio', index: 0, itemId: 'silk_magic' }));
    expect(store.getState().town.gear.movie_studio).toBeUndefined();
    mountEffect(store, ATELIER_SLICE, { kind: 'passive', perSec: 2, cost: 40 });
    store.dispatch(equipGearAction({ businessId: 'movie_studio', index: 0, itemId: 'silk_magic' }));
    expect(store.getState().town.gear.movie_studio[0]).toBe('silk_magic');
  });

  test('a rig raises the rating only for its own store', () => {
    const store = fresh();
    cash(store, 500);
    store.dispatch(equipGearAction({ businessId: 'lemonade_stand', index: 1, itemId: 'tripwire_rig' }));
    const ctx = buildCtx(store.getState(), 1000);
    const at = id => ({ kind: 'physical', strength: 5, activeDefense: 0, target: { id, col: 1, row: 1 } });
    expect(ratingFor(at('lemonade_stand'), ctx).rating).toBe(1);
    expect(ratingFor(at('newspaper_delivery'), ctx).rating).toBe(0);
  });
});

describe('defenses and mastery slots', () => {
  const spotFor = state => {
    const layout = selectLayout(state);
    for (let r = 0; r < 12; r++) for (let c = 0; c < 6; c++) {
      if (layout.town.tiles[r][c] === 'plot'
        && ![...Object.values(layout.storePlots), ...Object.values(layout.fogPlots), ...Object.values(layout.annexPlots), ...layout.rivalPlots].some(p => p.col === c && p.row === r)) return { col: c, row: r };
    }
    throw new Error('no plot');
  };

  test('cash buys a turret and the price is charged', () => {
    const store = fresh();
    cash(store, 300);
    store.dispatch(placeDefenseAction({ kind: 'turret', ...spotFor(store.getState()), viaSlot: false }));
    expect(store.getState().town.defenses).toHaveLength(1);
    expect(store.getState().balance.amount).toBe(100);
  });

  test('a mastery Level 3 slot places a defense for free, and no slot means no defense', () => {
    const store = fresh();
    const spot = spotFor(store.getState());
    store.dispatch(placeDefenseAction({ kind: 'firewall', ...spot, viaSlot: true }));
    expect(store.getState().town.defenses).toHaveLength(0);
    mountEffect(store, 'sql_insert', { kind: 'security', coverage: 0.2, cost: 0 }, 3);
    store.dispatch(placeDefenseAction({ kind: 'firewall', ...spotFor(store.getState()), viaSlot: true }));
    expect(store.getState().town.defenses).toHaveLength(1);
    expect(store.getState().town.defenses[0].viaSlot).toBe(true);
    expect(store.getState().balance.amount).toBe(0);
  });
});

describe('cyber slices strengthen firewall nodes', () => {
  test('every security slice named in the brief counts', () => {
    ['sql_insert', 'patch_ownership', 'rate_limit', 'csrf_check', 'escape_html', 'lab8_session_secret', 'lab8_login_failed', 'lab8_logout']
      .forEach(id => expect(CYBER_SLICES).toContain(id));
    expect(countCyberSlices({ sql_insert: { effect: {} }, rate_limit: { effect: {} }, other: { effect: { kind: 'passive' } } })).toBe(2);
  });

  test('each slice boosts every firewall node', () => {
    const defenses = [{ kind: 'firewall', col: 1, row: 1 }, { kind: 'firewall', col: 2, row: 1 }];
    const none = cyberRating({ defenses, cyberCount: 0, kinds: DEFENSE_KINDS });
    const four = cyberRating({ defenses, cyberCount: 4, kinds: DEFENSE_KINDS });
    expect(none).toBe(6);
    expect(four).toBeCloseTo(6 * 1.4 + 2, 8);
  });
});

describe('waves run only when it is fair', () => {
  const armed = () => {
    const store = fresh();
    // Own a store, then make the next wave due.
    const s = store.getState();
    store.dispatch({ type: 'HYDRATE', payload: { ...s, town: { ...s.town, nextWaveAt: 1000 } } });
    return store;
  };
  const rivals = createOfflineRivalSource(1);
  const spawned = actions => actions.some(a => a.type === 'WAVE_SPAWNED');

  test('a visible, unshielded, unpaused tab gets a wave', () => {
    const store = armed();
    expect(spawned(stepWaves({ state: store.getState(), now: 5000, hidden: false, rivals }))).toBe(true);
  });

  test('a hidden tab never gets a wave', () => {
    const store = armed();
    expect(spawned(stepWaves({ state: store.getState(), now: 5000, hidden: true, rivals }))).toBe(false);
  });

  test('Safe Mode stops waves and calls off the one on its way', () => {
    const store = armed();
    store.dispatch(setPausedAction(true));
    expect(spawned(stepWaves({ state: store.getState(), now: 5000, hidden: false, rivals }))).toBe(false);
    const s = store.getState();
    store.dispatch(setPausedAction(false));
    const [spawn] = stepWaves({ state: store.getState(), now: 5000, hidden: false, rivals });
    store.dispatch(spawn);
    expect(store.getState().town.activeWave).not.toBeNull();
    store.dispatch(setPausedAction(true));
    expect(store.getState().town.activeWave).toBeNull();
    expect(s.town.paused).toBe(true);
  });

  test('a recovery shield stops waves', () => {
    const store = armed();
    const s = store.getState();
    const shielded = { ...s, empire: { ...s.empire, shieldUntil: 99999 } };
    expect(spawned(stepWaves({ state: shielded, now: 5000, hidden: false, rivals }))).toBe(false);
  });

  test('a wave that lands while the tab is hidden fizzles with no loss', () => {
    const store = armed();
    const [spawn] = stepWaves({ state: store.getState(), now: 5000, hidden: false, rivals });
    store.dispatch(spawn);
    const wave = store.getState().town.activeWave;
    const before = store.getState().balance.amount;
    const acts = stepWaves({ state: store.getState(), now: wave.arrivesAt + 1, hidden: true, rivals });
    acts.forEach(a => store.dispatch(a));
    expect(store.getState().town.activeWave).toBeNull();
    expect(store.getState().balance.amount).toBe(before);
    expect(Object.values(store.getState().town.stores).every(s => s.status !== 'contested')).toBe(true);
  });
});

describe('breaches contest a store and never wipe it', () => {
  test('a contested store earns half, then recovers by itself', () => {
    const t0 = 10000;
    const stores = { lemonade_stand: applyContest(undefined, { until: t0 + CONTEST_MS, takeoverAdd: 30 }) };
    expect(storeFactor(stores.lemonade_stand, t0 + 1)).toBe(0.5);
    expect(storeFactor(stores.lemonade_stand, t0 + CONTEST_MS + 1)).toBe(1);
    const healed = expireContested(stores, t0 + CONTEST_MS + 1);
    expect(healed.lemonade_stand.status).toBe('ok');
  });

  test('a breach keeps the business and its purchases', () => {
    const store = fresh();
    const s = store.getState();
    const wave = { id: 'w1', kind: 'physical', target: { id: 'lemonade_stand', col: 1, row: 1 }, strength: 20, spawnedAt: 0, arrivesAt: 1, raider: null, activeDefense: 0, seed: 1 };
    store.dispatch({ type: 'HYDRATE', payload: { ...s, town: { ...s.town, activeWave: wave, nextWaveAt: 1 } } });
    cash(store, 1000);
    const acts = stepWaves({ state: store.getState(), now: 5000, hidden: false, rivals: createOfflineRivalSource(1) });
    acts.forEach(a => store.dispatch(a));
    const after = store.getState();
    expect(after.town.stores.lemonade_stand.status).toBe('contested');
    expect(after.businesses.lemonade_stand.quantityPurchased).toBeGreaterThan(0);
    expect(GEAR).toBeDefined();
  });
});
