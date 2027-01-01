import { createStore } from '../state/store';
import rootReducer from '../state/reducers';
import managersData from '../data/managers';
import {
  hireManager, increaseBalance, mountFeature, upgradeMastery, tuneFeature, placeDefenseAction,
  setPausedAction, reclaimStoreAction, waveResolvedAction,
} from '../state/actions';
import { canHireManager, requiredSlice, hasAutomation } from './automation';
import {
  effectWithMastery, masteryMult, nextMastery, totalSlots, hardenedCount, describeEffect, TUNE_MAX,
} from './mastery';
import { getMultiplier, getMastery } from '../state/reducers/features';
import { MAX_INCOME_MULTIPLIER } from './director';
import {
  canSpawn, planWave, resolveWave, ratingFor, applyContest, storeFactor, expireContested, reclaimCost,
  newStore, CONTEST_MS, countCyberSlices, scheduleNext,
} from './waves';
import { stakeFor, SHIELD_MS } from './raids';
import {
  generateTown, assignStorePlots, assignAnnexPlots, validatePlacement, DEFENSE_KINDS, openBands, bandOf, moveAvatar,
} from './territory';
import { createOfflineRivalSource, isRivalSource, OFFLINE_LABEL } from './rivalSource';
import { raidAppetite } from './bots';
import { stepWaves } from '../state/waveStep';
import { selectLayout } from '../state/selectors';
import { rivalSource } from '../utils/rivals';
import { BLUEPRINTS } from './blueprints';

const AUTOMATION = { kind: 'automation', business: 'lemonade_stand', cost: 0 };
const freshStore = () => createStore(rootReducer);

describe('managers are gated behind the coded automation slice', () => {
  const alex = managersData.alex;

  test('hiring needs both cash and the mounted slice', () => {
    const noSlice = canHireManager({ manager: alex, balance: 100, features: { mounted: {} } });
    expect(noSlice.ok).toBe(false);
    expect(noSlice.needsSlice).toBe('automation_timer');
    expect(noSlice.reason).toMatch(/Automation slice required/);
    const poor = canHireManager({ manager: alex, balance: 5, features: { mounted: { automation_timer: {} } } });
    expect(poor.ok).toBe(false);
    expect(poor.reason).toMatch(/You need \$20/);
    expect(canHireManager({ manager: alex, balance: 20, features: { mounted: { automation_timer: {} } } }).ok).toBe(true);
  });

  test('the root reducer blocks a hire without the slice, then charges the real price once mounted', () => {
    const store = freshStore();
    store.dispatch(increaseBalance(100));
    store.dispatch(hireManager(alex));
    expect(store.getState().managers.alex.hired).toBe(false);
    expect(store.getState().balance.amount).toBe(100);

    store.dispatch(mountFeature('automation_timer', AUTOMATION));
    expect(hasAutomation(store.getState().features, 'lemonade_stand')).toBe(true);
    store.dispatch(hireManager(alex));
    expect(store.getState().managers.alex.hired).toBe(true);
    expect(store.getState().balance.amount).toBe(80);
  });

  test('a forged manager price cannot be used to hire cheaply', () => {
    const store = freshStore();
    store.dispatch(increaseBalance(30));
    store.dispatch(mountFeature('automation_timer', AUTOMATION));
    store.dispatch(hireManager({ ...managersData.terry, price: 0 }));
    expect(store.getState().managers.terry.hired).toBe(false);
    expect(store.getState().balance.amount).toBe(30);
  });

  test('every business maps to an automation slice that exists', () => {
    Object.values(managersData).forEach(m => {
      expect(BLUEPRINTS.some(b => b.id === requiredSlice(m.businessId))).toBe(true);
    });
  });
});

describe('mastery rewards climbing Level 1 to 4', () => {
  const mult = { kind: 'multiplier', business: 'lemonade_stand', factor: 2, cost: 0 };

  test('effect bonuses are 1.0x, 1.25x, 1.5x and 2.0x', () => {
    expect([1, 2, 3, 4].map(l => masteryMult(l))).toEqual([1, 1.25, 1.5, 2]);
    expect([1, 2, 3, 4].map(l => effectWithMastery(mult, l).factor)).toEqual([2, 2.5, 3, 4]);
    expect(effectWithMastery({ kind: 'passive', perSec: 2, cost: 40 }, 4).perSec).toBe(4);
    expect(effectWithMastery({ kind: 'security', coverage: 0.1, cost: 0 }, 3).coverage).toBeCloseTo(0.15);
  });

  test('upgrade text names the next level and what it adds', () => {
    expect(nextMastery(1).text).toMatch(/Upgrade at Level 2 \(\+25%/);
    expect(nextMastery(2).text).toMatch(/Level 3.*free build coupon/);
    expect(nextMastery(3).text).toMatch(/Level 4.*Hardened/);
    expect(nextMastery(4)).toBeNull();
    expect(describeEffect(mult, 4)).toBe('lemonade stand income x4');
  });

  test('mastery only ever rises, and mounting uses the verified level', () => {
    const store = freshStore();
    store.dispatch(upgradeMastery('lemonade_profit', 3));
    store.dispatch(upgradeMastery('lemonade_profit', 2));
    expect(store.getState().features.verified.lemonade_profit).toBe(3);
    store.dispatch(mountFeature('lemonade_profit', mult));
    expect(getMastery(store.getState().features, 'lemonade_profit')).toBe(3);
    store.dispatch(upgradeMastery('lemonade_profit', 4));
    expect(store.getState().features.mounted.lemonade_profit.mastery).toBe(4);
    expect(getMultiplier(store.getState().features, 'lemonade_stand')).toBe(4);
  });

  test('stacked mastery is still capped by the Director', () => {
    const features = { mounted: {} };
    ['a', 'b', 'c', 'd'].forEach(id => {
      features.mounted[id] = { effect: { kind: 'multiplier', business: 'bank', factor: 3, cost: 0 }, mastery: 4, tune: 5 };
    });
    expect(getMultiplier(features, 'bank')).toBe(MAX_INCOME_MULTIPLIER);
  });

  test('tuning unlocks only at Level 4 and is clamped', () => {
    const store = freshStore();
    store.dispatch(mountFeature('lemonade_profit', mult, 3));
    expect(store.getState().features.mounted.lemonade_profit.mastery).toBe(3);
    store.dispatch(tuneFeature('lemonade_profit', 3));
    expect(store.getState().features.mounted.lemonade_profit.tune).toBe(0);
    store.dispatch(upgradeMastery('lemonade_profit', 4));
    store.dispatch(tuneFeature('lemonade_profit', 99));
    expect(store.getState().features.mounted.lemonade_profit.tune).toBe(TUNE_MAX);
    expect(effectWithMastery(mult, 4, TUNE_MAX).factor).toBeCloseTo(2 * 2 * (1 + 0.03 * TUNE_MAX));
  });

  test('levels 3 and 4 grant defense slots, level 4 is Hardened', () => {
    const mounted = { a: { mastery: 2 }, b: { mastery: 3 }, c: { mastery: 4 } };
    expect(totalSlots(mounted)).toBe(2);
    expect(hardenedCount(mounted)).toBe(1);
  });
});

describe('enemy waves obey the fairness rules', () => {
  const base = { now: 1e6, hidden: false, paused: false, shieldUntil: 0, nextWaveAt: 5e5, hasStore: true, activeWave: null };

  test('nothing spawns when hidden, paused, shielded, empty, busy, or early', () => {
    expect(canSpawn(base).ok).toBe(true);
    expect(canSpawn({ ...base, hidden: true }).ok).toBe(false);
    expect(canSpawn({ ...base, paused: true }).ok).toBe(false);
    expect(canSpawn({ ...base, shieldUntil: base.now + 1 }).ok).toBe(false);
    expect(canSpawn({ ...base, hasStore: false }).ok).toBe(false);
    expect(canSpawn({ ...base, activeWave: {} }).ok).toBe(false);
    expect(canSpawn({ ...base, nextWaveAt: base.now + 1 }).ok).toBe(false);
  });

  test('hidden-tab reason says offline empires are never attacked', () => {
    expect(canSpawn({ ...base, hidden: true }).reason).toMatch(/Offline empires are never attacked/);
  });

  const stores = [{ id: 'lemonade_stand', col: 2, row: 1 }];
  const rival = (power, extra = {}) => ({ id: 'r', name: 'Rival', skill: 0.3, power, cash: power * 300, idle: false, label: OFFLINE_LABEL, ...extra });

  test('rival raids only come from rivals inside the power bracket', () => {
    const kinds = new Set();
    for (let i = 0; i < 300; i++) {
      kinds.add(planWave({ now: 1, seed: 11, waveCount: i, power: 10, stores, rivals: [rival(1e9)] }).kind);
    }
    expect(kinds.has('bot')).toBe(false);
    const withBracket = new Set();
    for (let i = 0; i < 300; i++) {
      withBracket.add(planWave({ now: 1, seed: 11, waveCount: i, power: 10, stores, rivals: [rival(12)] }).kind);
    }
    expect(withBracket.has('bot')).toBe(true);
    expect(withBracket.has('physical')).toBe(true);
    expect(withBracket.has('cyber')).toBe(true);
  });

  test('idle rivals never raid', () => {
    for (let i = 0; i < 100; i++) {
      expect(planWave({ now: 1, seed: 3, waveCount: i, power: 10, stores, rivals: [rival(12, { idle: true })] }).kind).not.toBe('bot');
    }
  });

  test('planning is deterministic and grows with power and time', () => {
    const a = planWave({ now: 1, seed: 5, waveCount: 2, power: 50, stores, rivals: [] });
    const b = planWave({ now: 1, seed: 5, waveCount: 2, power: 50, stores, rivals: [] });
    expect(a).toEqual(b);
    expect(planWave({ now: 1, seed: 5, waveCount: 2, power: 5000, stores, rivals: [] }).strength).toBeGreaterThan(a.strength);
    expect(planWave({ now: 1, seed: 5, waveCount: 2, power: 50, stores: [], rivals: [] })).toBeNull();
  });

  const ctx = (extra = {}) => ({
    now: 2e6, defenses: [], kinds: DEFENSE_KINDS, cash: 1000, incomePerSec: 5, power: 10,
    hardened: 0, cyberCount: 0, coverage: 0, botRaids: {}, ...extra,
  });
  const wave = (kind, extra = {}) => ({
    id: 'w1', kind, target: { id: 'lemonade_stand', col: 2, row: 1 }, strength: 6, spawnedAt: 0, arrivesAt: 1,
    raider: null, activeDefense: 0, seed: 9, ...extra,
  });

  test('a physical breach contests the store and starts a 15 minute shield, never deleting anything', () => {
    const out = resolveWave(wave('physical'), ctx());
    expect(out.kind).toBe('breached');
    expect(out.contest).toEqual({ businessId: 'lemonade_stand', until: 2e6 + CONTEST_MS, takeoverAdd: 50 });
    expect(out.shieldUntil).toBe(2e6 + SHIELD_MS);
    expect(out.cashDelta).toBeLessThan(0);
    expect(-out.cashDelta).toBeLessThanOrEqual(100); // never more than 10% of cash
  });

  test('turrets next to the store repel physical raiders', () => {
    const turrets = [0, 1, 2].map(i => ({ id: `t${i}`, kind: 'turret', col: 2 + i, row: 2 }));
    const out = resolveWave(wave('physical'), ctx({ defenses: turrets }));
    expect(out.kind).toBe('repelled');
    expect(out.contest).toBeNull();
    expect(out.cashDelta).toBe(0);
    const far = turrets.map(t => ({ ...t, col: t.col + 15 }));
    expect(resolveWave(wave('physical'), ctx({ defenses: far })).kind).toBe('breached');
  });

  test('cyber slices and firewalls cut cyber damage', () => {
    const none = resolveWave(wave('cyber'), ctx());
    const slices = resolveWave(wave('cyber'), ctx({ cyberCount: 4, coverage: 0.5 }));
    const nodes = [0, 1].map(i => ({ id: `f${i}`, kind: 'firewall', col: 8 + i, row: 2 }));
    const full = resolveWave(wave('cyber'), ctx({ cyberCount: 4, coverage: 0.5, defenses: nodes }));
    expect(slices.damage).toBeLessThan(none.damage);
    expect(full.damage).toBeLessThan(slices.damage);
    expect(Math.abs(slices.cashDelta)).toBeLessThanOrEqual(Math.abs(none.cashDelta));
    // Firewalls get stronger with each cyber slice mounted.
    const withSlices = ratingFor(wave('cyber'), ctx({ cyberCount: 6, defenses: nodes })).rating;
    const withoutSlices = ratingFor(wave('cyber'), ctx({ defenses: nodes })).rating;
    expect(withSlices).toBeGreaterThan(withoutSlices);
  });

  test('the cyber slice list counts the security slices a player mounts', () => {
    expect(countCyberSlices({ sql_insert: { effect: { kind: 'multiplier' } }, rate_limit: { effect: { kind: 'security' } }, lemonade_profit: { effect: { kind: 'multiplier' } } })).toBe(2);
  });

  const botWave = seed => wave('bot', {
    seed, strength: 6,
    raider: { id: 'bot-1', name: 'Rival 1', power: 1, cash: 3000, label: OFFLINE_LABEL },
  });

  test('a failed rival raid pays the raider\'s stake to the player', () => {
    let found = null;
    for (let s = 1; s < 300 && !found; s++) {
      const out = resolveWave(botWave(s), ctx({ power: 5000, cash: 5000 }));
      if (out.botRaid && !out.botRaid.success) found = out;
    }
    expect(found).not.toBeNull();
    expect(found.cashDelta).toBe(stakeFor(3000));
    expect(found.contest).toBeNull();
    expect(found.shieldUntil).toBe(0);
  });

  test('repeat raiders earn a bounty that the player collects when they fail', () => {
    const history = [1, 2, 3].map(i => ({ at: 2e6 - i * 1000, success: true }));
    let found = null;
    for (let s = 1; s < 300 && !found; s++) {
      const out = resolveWave(botWave(s), ctx({ power: 5000, cash: 5000, botRaids: { 'bot-1': history } }));
      if (out.botRaid && !out.botRaid.success) found = out;
    }
    expect(found.cashDelta).toBe(stakeFor(3000) + 300);
  });

  test('a successful rival raid is capped, contests the store and shields the player', () => {
    let found = null;
    for (let s = 1; s < 300 && !found; s++) {
      const w = { ...botWave(s), raider: { id: 'bot-2', name: 'Rival 2', power: 1e6, cash: 3000, label: OFFLINE_LABEL } };
      const out = resolveWave(w, ctx({ power: 5, cash: 5000 }));
      if (out.botRaid && out.botRaid.success) found = out;
    }
    expect(found).not.toBeNull();
    expect(found.cashDelta).toBeLessThan(0);
    expect(-found.cashDelta).toBeLessThanOrEqual(500);
    expect(found.contest.businessId).toBe('lemonade_stand');
    expect(found.shieldUntil).toBe(2e6 + SHIELD_MS);
  });

  test('a contested store earns less for a while and always recovers', () => {
    const contested = applyContest(undefined, { until: 100, takeoverAdd: 40 });
    expect(storeFactor(contested, 50)).toBe(0.5);
    expect(storeFactor(contested, 100)).toBe(1);
    expect(storeFactor(applyContest(contested, { until: 200, takeoverAdd: 80 }), 50)).toBe(0.25);
    expect(storeFactor(undefined, 0)).toBe(1);
    const stores = { a: contested, b: newStore() };
    const after = expireContested(stores, 101);
    expect(Object.keys(after)).toEqual(['a', 'b']);
    expect(after.a.status).toBe('ok');
    expect(after.a.takeover).toBe(0);
    expect(expireContested(stores, 50)).toBe(stores);
  });

  test('hardened features shorten the contest and bail grows with the takeover meter', () => {
    const hardened = resolveWave(wave('physical'), ctx({ hardened: 3 }));
    const plain = resolveWave(wave('physical'), ctx());
    if (hardened.contest && plain.contest) expect(hardened.contest.until).toBeLessThan(plain.contest.until);
    expect(reclaimCost({ takeover: 100 }, 10)).toBeGreaterThan(reclaimCost({ takeover: 0 }, 10));
    expect(reclaimCost(undefined, 0)).toBe(25);
  });

  test('wave gaps are bounded and reproducible', () => {
    const t = scheduleNext(1000, 7, 3);
    expect(t).toBe(scheduleNext(1000, 7, 3));
    expect(t - 1000).toBeGreaterThanOrEqual(90000);
    expect(t - 1000).toBeLessThan(150000);
  });

  test('bot appetite is higher for trailing rivals and bounded', () => {
    expect(raidAppetite({ skill: 0.3, power: 1 }, 10)).toBeGreaterThan(raidAppetite({ skill: 0.3, power: 100 }, 10));
    expect(raidAppetite({ skill: 0, power: 1 }, 10)).toBeLessThanOrEqual(0.5);
  });
});

describe('the wave director against the real store', () => {
  const setup = () => {
    const store = freshStore();
    store.dispatch(increaseBalance(1000));
    return store;
  };
  const run = (store, now, hidden = false) => {
    const actions = stepWaves({ state: store.getState(), now, hidden, rivals: rivalSource });
    actions.forEach(a => store.dispatch(a));
    return actions;
  };

  test('the first tick schedules a wave, and hidden or paused ticks never spawn', () => {
    const store = setup();
    expect(run(store, 1e6)[0].type).toBe('WAVE_SCHEDULED');
    const due = store.getState().town.nextWaveAt + 1;
    expect(run(store, due, true)).toEqual([]);
    store.dispatch(setPausedAction(true));
    expect(run(store, due)).toEqual([]);
    store.dispatch(setPausedAction(false));
    const spawned = run(store, due);
    expect(spawned.map(a => a.type)).toEqual(['WAVE_SPAWNED']);
    expect(store.getState().town.activeWave).not.toBeNull();
  });

  test('Safe Mode calls off a wave that is on its way', () => {
    const store = setup();
    run(store, 1e6);
    run(store, store.getState().town.nextWaveAt + 1);
    expect(store.getState().town.activeWave).not.toBeNull();
    store.dispatch(setPausedAction(true));
    expect(store.getState().town.activeWave).toBeNull();
    expect(store.getState().town.lastWave).toMatch(/Safe Mode/);
  });

  test('a wave that lands while the tab is hidden fizzles with no damage', () => {
    const store = setup();
    run(store, 1e6);
    run(store, store.getState().town.nextWaveAt + 1);
    const wave = store.getState().town.activeWave;
    const before = store.getState().balance.amount;
    const acts = run(store, wave.arrivesAt + 1, true);
    expect(acts[0].payload.outcome.kind).toBe('fizzled');
    expect(store.getState().balance.amount).toBe(before);
    expect(store.getState().town.activeWave).toBeNull();
    expect(store.getState().empire.shieldUntil).toBe(0);
  });

  test('a landed wave never deletes progress, and a breach shields the player', () => {
    const store = setup();
    run(store, 1e6);
    run(store, store.getState().town.nextWaveAt + 1);
    const wave = store.getState().town.activeWave;
    const lemon = store.getState().businesses.lemonade_stand.quantityPurchased;
    const landAt = wave.arrivesAt + 1;
    const acts = run(store, landAt);
    const out = acts.find(a => a.type === 'WAVE_RESOLVED').payload.outcome;
    const s = store.getState();
    expect(s.businesses.lemonade_stand.quantityPurchased).toBe(lemon);
    expect(Object.keys(s.businesses)).toHaveLength(10);
    expect(s.balance.amount).toBeGreaterThanOrEqual(0);
    if (out.kind === 'breached') expect(s.empire.shieldUntil).toBeGreaterThan(landAt);
    if (out.contest) expect(s.town.stores[out.contest.businessId].status).toBe('contested');
    // While shielded no new wave spawns.
    if (s.empire.shieldUntil > landAt) {
      expect(run(store, s.town.nextWaveAt + 1).some(a => a.type === 'WAVE_SPAWNED')).toBe(false);
    }
  });

  const forceContest = store => store.dispatch(waveResolvedAction({
    kind: 'breached', cashDelta: 0, shieldUntil: 0, message: 'test', contest: { businessId: 'lemonade_stand', until: Date.now() + 1e6, takeoverAdd: 40 }, botRaid: null,
  }, 0, Date.now()));

  test('reclaiming a contested store charges bail, and needs the cash', () => {
    const store = freshStore();
    forceContest(store);
    expect(store.getState().town.stores.lemonade_stand.status).toBe('contested');
    store.dispatch(reclaimStoreAction('lemonade_stand'));
    expect(store.getState().town.stores.lemonade_stand.status).toBe('contested'); // no cash
    store.dispatch(increaseBalance(500));
    store.dispatch(reclaimStoreAction('lemonade_stand'));
    expect(store.getState().town.stores.lemonade_stand.status).toBe('ok');
    expect(store.getState().balance.amount).toBeLessThan(500);
    const after = store.getState().balance.amount;
    store.dispatch(reclaimStoreAction('lemonade_stand')); // not contested any more
    expect(store.getState().balance.amount).toBe(after);
  });
});

describe('procedural town and defense placement', () => {
  test('generation is deterministic per seed and differs between seeds', () => {
    expect(generateTown(7)).toEqual(generateTown(7));
    expect(generateTown(7).tiles).not.toEqual(generateTown(9).tiles);
    const t = generateTown(7);
    expect(t.cols).toBe(24);
    expect(t.rows).toBe(12);
  });

  test('plots always sit beside a road, and roads form a grid', () => {
    [1, 7, 1337, 4242].forEach(seed => {
      const t = generateTown(seed);
      expect(t.plots.length).toBeGreaterThan(40);
      t.plots.forEach(p => {
        expect(t.tiles[p.row][p.col]).toBe('plot');
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => {
          const r = t.tiles[p.row + dr]; return r && r[p.col + dc] === 'road';
        });
        expect(near).toBe(true);
      });
      expect(t.tiles.some(row => row.every(c => c === 'road'))).toBe(true);
    });
  });

  test('owned stores land on valid, unique plots inside open bands', () => {
    const t = generateTown(1337);
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const one = assignStorePlots(t, ids, 1);
    const keys = Object.values(one).map(p => `${p.col},${p.row}`);
    expect(new Set(keys).size).toBe(keys.length);
    Object.values(one).forEach(p => { expect(t.tiles[p.row][p.col]).toBe('plot'); expect(bandOf(p.col)).toBeLessThan(1); });
    expect(Object.keys(assignStorePlots(t, ids, 0))).toHaveLength(0);
    expect(assignStorePlots(t, ids, 4)).toEqual(assignStorePlots(t, ids, 4));
    const annex = assignAnnexPlots(t, ['s1', 's2'], 1, one);
    Object.values(annex).forEach(p => expect(keys).not.toContain(`${p.col},${p.row}`));
  });

  test('bands open with the zone', () => {
    expect([0, 5, 12, 24].map(openBands)).toEqual([1, 2, 3, 4]);
    expect(moveAvatar({ col: 5, row: 1 }, 1, 0, 1)).toEqual({ col: 5, row: 1 });
    expect(moveAvatar({ col: 5, row: 1 }, 1, 0, 2)).toEqual({ col: 6, row: 1 });
    expect(moveAvatar({ col: 0, row: 0 }, -1, -1, 4)).toEqual({ col: 0, row: 0 });
  });

  const town = generateTown(1337);
  const plot = town.plots[10];
  const road = (() => { for (let r = 0; r < town.rows; r++) for (let c = 0; c < 6; c++) if (town.tiles[r][c] === 'road') return { col: c, row: r }; return null; })();
  const args = (o = {}) => ({
    town, kind: 'turret', col: plot.col, row: plot.row, bands: 1, storePlots: {}, annexPlots: {}, defenses: [], cash: 500, slotsFree: 0, useSlot: false, ...o,
  });

  test('placement rules and costs', () => {
    expect(validatePlacement(args())).toEqual({ ok: true, cost: 200, viaSlot: false });
    expect(validatePlacement(args({ kind: 'guard' })).cost).toBe(80);
    expect(validatePlacement(args({ kind: 'firewall' })).cost).toBe(150);
    expect(validatePlacement(args({ kind: 'turret', col: road.col, row: road.row })).reason).toMatch(/beside the road/);
    expect(validatePlacement(args({ kind: 'barricade' })).reason).toMatch(/road tile/);
    expect(validatePlacement(args({ kind: 'barricade', col: road.col, row: road.row }))).toEqual({ ok: true, cost: 40, viaSlot: false });
    expect(validatePlacement(args({ cash: 50 })).reason).toMatch(/costs \$200/);
    expect(validatePlacement(args({ col: 8, row: plot.row })).reason).toMatch(/locked/);
    expect(validatePlacement(args({ col: -1 })).reason).toMatch(/outside/);
    expect(validatePlacement(args({ kind: 'moat' })).ok).toBe(false);
    expect(validatePlacement(args({ defenses: [{ col: plot.col, row: plot.row }] })).reason).toMatch(/already built/);
    expect(validatePlacement(args({ storePlots: { x: plot } })).reason).toMatch(/already built/);
  });

  test('mastery slots pay for a defense instead of cash', () => {
    expect(validatePlacement(args({ useSlot: true, slotsFree: 0, cash: 0 })).reason).toMatch(/No free build coupon/);
    expect(validatePlacement(args({ useSlot: true, slotsFree: 1, cash: 0 }))).toEqual({ ok: true, cost: 0, viaSlot: true });
  });

  test('the root reducer enforces placement and charges the real cost', () => {
    const store = freshStore();
    store.dispatch(increaseBalance(500));
    const layout = selectLayout(store.getState());
    const used = new Set(Object.values(layout.storePlots).map(p => `${p.col},${p.row}`));
    const free = layout.town.plots.find(p => bandOf(p.col) < layout.bands && !used.has(`${p.col},${p.row}`));
    const onRoad = (() => { for (let c = 0; c < 6; c++) for (let r = 0; r < 12; r++) if (layout.town.tiles[r][c] === 'road') return { col: c, row: r }; return null; })();

    store.dispatch(placeDefenseAction({ kind: 'turret', col: onRoad.col, row: onRoad.row }));
    expect(store.getState().town.defenses).toHaveLength(0);
    store.dispatch(placeDefenseAction({ kind: 'turret', col: free.col, row: free.row }));
    expect(store.getState().town.defenses).toHaveLength(1);
    expect(store.getState().balance.amount).toBe(300);
    store.dispatch(placeDefenseAction({ kind: 'turret', col: free.col, row: free.row })); // occupied
    expect(store.getState().town.defenses).toHaveLength(1);
  });

  test('a mastery slot places one defense free, and only one', () => {
    const store = freshStore();
    store.dispatch(mountFeature('lemonade_profit', { kind: 'multiplier', business: 'lemonade_stand', factor: 2, cost: 0 }, 3));
    const layout = selectLayout(store.getState());
    // Stores, locked stores, annexes and rival shops all occupy their plots.
    const used = new Set([...Object.values(layout.storePlots), ...Object.values(layout.fogPlots), ...Object.values(layout.annexPlots), ...layout.rivalPlots].map(p => `${p.col},${p.row}`));
    const spots = layout.town.plots.filter(p => bandOf(p.col) < layout.bands && !used.has(`${p.col},${p.row}`));
    store.dispatch(placeDefenseAction({ kind: 'guard', col: spots[0].col, row: spots[0].row, viaSlot: true }));
    expect(store.getState().town.defenses).toHaveLength(1);
    expect(store.getState().balance.amount).toBe(0);
    store.dispatch(placeDefenseAction({ kind: 'guard', col: spots[1].col, row: spots[1].row, viaSlot: true }));
    expect(store.getState().town.defenses).toHaveLength(1);
  });
});

describe('rival source adapter', () => {
  test('the offline source is labeled and matches the interface', () => {
    const src = createOfflineRivalSource({ seed: 1, count: 4 });
    expect(isRivalSource(src)).toBe(true);
    expect(src.online).toBe(false);
    const rivals = src.listRivals({ playerPower: 10, now: 1000 });
    expect(rivals).toHaveLength(4);
    rivals.forEach(r => { expect(r.label).toBe('AI Rival (Offline)'); expect(r.source).toBe('offline'); expect(r.power).toBeGreaterThanOrEqual(1); });
    expect(src.listRivals({ playerPower: 10, now: 1000 })).toEqual(rivals);
  });

  test('a custom online source only needs the same methods', () => {
    const online = { kind: 'online', label: 'Online', online: true, getStatus: () => ({}), listRivals: () => [], requestRaid: () => ({ ok: false, reason: 'x' }), reportDefense: () => Promise.resolve({ accepted: true, online: true }), subscribeIncoming: () => () => {} };
    expect(isRivalSource(online)).toBe(true);
    expect(isRivalSource({})).toBe(false);
    expect(isRivalSource(null)).toBe(false);
    return expect(createOfflineRivalSource().reportDefense({ kind: 'defense', rivalId: 'bot-1', success: false, at: 1, playerDelta: 0 })).resolves.toEqual({ accepted: true, online: false });
  });
});

describe('the new automation slice', () => {
  const bp = BLUEPRINTS.find(b => b.id === 'automation_timer');
  test('exists, teaches clamped time, and has the full briefing and line notes', () => {
    expect(bp.concept).toBe('cooldown-clamp');
    expect(bp.effect.kind).toBe('automation');
    expect(bp.tests.some(t => t.kind === 'security')).toBe(true);
    expect(bp.steps[0].lineNotes.length).toBeGreaterThanOrEqual(4);
    expect(Object.keys(bp.steps[0].optionNotes)).toHaveLength(3);
    expect(bp.glossary.map(g => g.term)).toEqual(expect.arrayContaining(['lastRun', 'now', 'intervalMs']));
  });
});
