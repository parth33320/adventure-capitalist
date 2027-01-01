import { createStore } from '../state/store';
import rootReducer from '../state/reducers';
import { selectLayout } from '../state/selectors';
import { storeIncome } from '../state/income';
import { stepWaves } from '../state/waveStep';
import { startWaveNowAction, setPausedAction, placeDefenseAction } from '../state/actions';
import { resetSave, clearSaves, hasLegacySave, SAVE_KEYS, RESET_SAVE } from '../state/persistence';
import {
  blockOf, marketPressure, RIVAL_PRESSURE_MAX, RIVAL_PRESSURE_MIN, RIVAL_PRESSURE_BY_LEVEL, bandOf, DEFENSE_KINDS,
} from './territory';
import { createOfflineRivalSource } from './rivalSource';
import { nextObjective, roadmap, OBJECTIVE_COUNT } from './objectives';
import { validTiles, shortReason, placementHint, resolveTap } from '../game/townPlan';
import { stepVehicle, vehicleAt, autopilot, trafficCars, roadLanes, DRIVE, tileOf } from '../game/driving';

const fresh = () => createStore(rootReducer);
const cash = (store, n) => store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: n } });
const hydrate = (store, patch) => store.dispatch({ type: 'HYDRATE', payload: { ...store.getState(), ...patch(store.getState()) } });

describe('reset save / start fresh', () => {
  afterEach(() => localStorage.clear());

  test('clears the current and the legacy Adventure Capitalist keys, and nothing else', () => {
    SAVE_KEYS.forEach(k => localStorage.setItem(k, '{}'));
    localStorage.setItem('Empire_Graphics', 'lite');
    expect(SAVE_KEYS).toEqual(['EmpireTDD_State_v2', 'EmpireTDD_ClosedAt_v2', 'AdventureCapitalist_State', 'AdventureCapitalist_CloseTime']);
    expect(hasLegacySave()).toBe(true);
    expect(clearSaves().sort()).toEqual([...SAVE_KEYS].sort());
    SAVE_KEYS.forEach(k => expect(localStorage.getItem(k)).toBeNull());
    expect(hasLegacySave()).toBe(false);
    // Settings survive a reset.
    expect(localStorage.getItem('Empire_Graphics')).toBe('lite');
  });

  test('puts the store back to a brand-new $0 empire', () => {
    const store = fresh();
    cash(store, 5000);
    hydrate(store, s => ({ managers: { ...s.managers, alex: { ...s.managers.alex, hired: true } }, town: { ...s.town, defenses: [{ id: 'g', kind: 'guard', col: 1, row: 1, viaSlot: false }] } }));
    localStorage.setItem('AdventureCapitalist_State', '{"balance":{"amount":99}}');
    const removed = resetSave(store);
    expect(removed).toContain('AdventureCapitalist_State');
    const s = store.getState();
    expect(s.balance.amount).toBe(0);
    expect(s.managers.alex.hired).toBe(false);
    expect(s.town.defenses).toEqual([]);
    expect(rootReducer(undefined, { type: RESET_SAVE }).balance.amount).toBe(0);
  });
});

describe('placement mode', () => {
  const setup = (money = 0) => {
    const store = fresh();
    if (money) cash(store, money);
    return { store, state: store.getState(), layout: selectLayout(store.getState()) };
  };

  test('highlights only legal, empty tiles in open zones', () => {
    const { state, layout } = setup();
    const turret = validTiles(state, layout, 'turret');
    const barricade = validTiles(state, layout, 'barricade');
    expect(turret.length).toBeGreaterThan(5);
    expect(barricade.length).toBeGreaterThan(5);
    const taken = new Set([...Object.values(layout.storePlots), ...Object.values(layout.fogPlots), ...Object.values(layout.annexPlots), ...layout.rivalPlots].map(p => `${p.col},${p.row}`));
    turret.forEach(t => {
      expect(bandOf(t.col)).toBeLessThan(layout.bands);
      expect(layout.town.tiles[t.row][t.col]).not.toBe('road');
      expect(taken.has(`${t.col},${t.row}`)).toBe(false);
    });
    barricade.forEach(t => expect(layout.town.tiles[t.row][t.col]).toBe('road'));
    expect(validTiles(state, layout, 'inspect')).toEqual([]);
  });

  test('the banner names the tool, the price and the free coupon', () => {
    expect(placementHint('turret', 0)).toBe('Placing Turret: tap any highlighted green tile on the map to build ($200).');
    expect(placementHint('guard', 2)).toBe('Placing Guard: tap any highlighted green tile on the map to build ($80 or 1 free coupon (2 left)).');
    expect(placementHint('nope', 0)).toBe('');
  });

  test('blocked builds get a short, clear reason', () => {
    const { state, layout } = setup(0);
    const spot = validTiles(state, layout, 'turret')[0];
    const broke = resolveTap({ ...spot, tool: 'turret', useSlot: false, state, layout, slotsFree: 0 });
    expect(broke.type).toBe('invalid');
    expect(shortReason(broke.message)).toBe('Not enough cash');
    const store = layout.storePlots.lemonade_stand;
    expect(shortReason(resolveTap({ ...store, tool: 'guard', useSlot: false, state, layout, slotsFree: 0 }).message)).toBe('Tile occupied');
    const rival = layout.rivalPlots[0];
    expect(shortReason(resolveTap({ ...rival, tool: 'guard', useSlot: false, state, layout, slotsFree: 0 }).message)).toBe('Tile occupied');
    expect(shortReason(resolveTap({ col: 20, row: 1, tool: 'guard', useSlot: false, state, layout, slotsFree: 0 }).message)).toBe('Zone locked');
    expect(shortReason(resolveTap({ ...spot, tool: 'guard', useSlot: true, state, layout, slotsFree: 0 }).message)).toBe('No coupon left');
    const road = validTiles(state, layout, 'barricade')[0];
    expect(shortReason(resolveTap({ ...road, tool: 'guard', useSlot: false, state, layout, slotsFree: 0 }).message)).toBe('Not on the road');
  });

  test('a free build coupon places a defense for $0, with the coupon named in the message', () => {
    const store = fresh();
    store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: 'lemonade_profit', effect: { kind: 'multiplier', business: 'lemonade_stand', factor: 2, cost: 0 }, masteryLevel: 3 } });
    const state = store.getState();
    const layout = selectLayout(state);
    const spot = validTiles(state, layout, 'guard')[0];
    const intent = resolveTap({ ...spot, tool: 'guard', useSlot: true, state, layout, slotsFree: 1 });
    expect(intent).toMatchObject({ type: 'place', viaSlot: true, cost: 0 });
    expect(intent.message).toMatch(/free build coupon/);
    store.dispatch(placeDefenseAction({ kind: 'guard', ...spot, viaSlot: true }));
    expect(store.getState().town.defenses).toHaveLength(1);
    expect(store.getState().balance.amount).toBe(0);
  });

  test('the reducer also refuses a defense on a rival shop', () => {
    const store = fresh();
    cash(store, 1000);
    const rival = selectLayout(store.getState()).rivalPlots[0];
    store.dispatch(placeDefenseAction({ kind: 'guard', col: rival.col, row: rival.row, viaSlot: false }));
    expect(store.getState().town.defenses).toHaveLength(0);
    expect(DEFENSE_KINDS.guard.cost).toBe(80);
  });
});

describe('rival stores and market pressure', () => {
  const seed = 1337;

  test('two or three AI Rival (Offline) shops sit on open plots in the Roads zone', () => {
    const layout = selectLayout(fresh().getState());
    expect(layout.rivalPlots.length).toBeGreaterThanOrEqual(2);
    expect(layout.rivalPlots.length).toBeLessThanOrEqual(3);
    const mine = new Set([...Object.values(layout.storePlots), ...Object.values(layout.fogPlots), ...Object.values(layout.annexPlots)].map(p => `${p.col},${p.row}`));
    const ids = createOfflineRivalSource({ seed: 42, count: 5 }).listRivals({ playerPower: 1, now: 0 }).map(r => r.id);
    layout.rivalPlots.forEach(r => {
      expect(bandOf(r.col)).toBe(0);
      expect(layout.town.tiles[r.row][r.col]).toBe('plot');
      expect(mine.has(`${r.col},${r.row}`)).toBe(false);
      expect(ids).toContain(r.id);
      expect(r.name).toMatch(/^Rival \d Shop$/);
    });
    // At least one of your store plots shares a block with a rival, so competition is real.
    const all = { ...layout.storePlots, ...layout.fogPlots };
    expect(Object.values(all).some(p => layout.rivalPlots.some(r => blockOf(seed, r.col, r.row) === blockOf(seed, p.col, p.row)))).toBe(true);
  });

  test('pressure applies only in the same block, is capped at 5 to 15 percent, and drops with store level', () => {
    const plot = { col: 1, row: 1 };
    const same = { id: 'bot-1', col: 2, row: 2, stunned: false };
    const far = { id: 'bot-2', col: 20, row: 10, stunned: false };
    expect(blockOf(seed, plot.col, plot.row)).toBe(blockOf(seed, same.col, same.row));
    expect(marketPressure({ seed, plot, rivals: [far], level: 0 }).pct).toBe(0);
    expect(marketPressure({ seed, plot, rivals: [same], level: 0 }).pct).toBe(RIVAL_PRESSURE_MAX);
    expect(marketPressure({ seed, plot, rivals: [same], level: 3 }).pct).toBe(RIVAL_PRESSURE_BY_LEVEL[3]);
    expect(marketPressure({ seed, plot, rivals: [same], level: 4 }).pct).toBe(RIVAL_PRESSURE_MIN);
    // Extra rivals add a little but never pass the cap.
    const crowd = [same, { ...same, id: 'bot-3' }, { ...same, id: 'bot-4' }, { ...same, id: 'bot-5' }];
    expect(marketPressure({ seed, plot, rivals: crowd, level: 0 }).pct).toBe(RIVAL_PRESSURE_MAX);
    expect(marketPressure({ seed, plot, rivals: crowd, level: 4 }).pct).toBeLessThanOrEqual(RIVAL_PRESSURE_MAX);
    // Safe Mode and a stunned rival both lift the pressure.
    expect(marketPressure({ seed, plot, rivals: [same], level: 0, paused: true }).pct).toBe(0);
    expect(marketPressure({ seed, plot, rivals: [{ ...same, stunned: true }], level: 0 }).pct).toBe(0);
  });

  test('a store next to a rival earns less, and beating that rival in a Skirmish stuns its shop', () => {
    const store = fresh();
    const layout = selectLayout(store.getState());
    const all = { ...layout.storePlots, ...layout.fogPlots };
    const id = Object.keys(all).find(k => layout.rivalPlots.some(r => blockOf(seed, r.col, r.row) === blockOf(seed, all[k].col, all[k].row)));
    hydrate(store, s => ({ businesses: { ...s.businesses, [id]: { ...s.businesses[id], quantityPurchased: 1 } } }));
    const now = 1e6;
    const pressured = storeIncome(store.getState(), id, now);
    expect(pressured.rivalPct).toBeGreaterThan(0);
    expect(pressured.rivalName).toMatch(/Rival \d Shop/);
    const rival = layout.rivalPlots.find(r => blockOf(seed, r.col, r.row) === blockOf(seed, all[id].col, all[id].row));
    hydrate(store, () => ({ raids: { rivalShields: { [rival.id]: now + 60000 }, history: [] } }));
    const freed = storeIncome(store.getState(), id, now);
    expect(freed.rivalPct).toBe(0);
    expect(freed.perCycle).toBeCloseTo(pressured.perCycle / (1 - pressured.rivalPct), 6);
    store.dispatch(setPausedAction(true));
    hydrate(store, () => ({ raids: { rivalShields: {}, history: [] } }));
    expect(storeIncome(store.getState(), id, now).rivalPct).toBe(0);
  });
});

describe('driving', () => {
  const tiles = generateTiles();
  function generateTiles() { return selectLayout(fresh().getState()).town.tiles; }
  const env = { cols: 24, rows: 12, maxCol: 6, isRoad: (c, r) => !!tiles[r] && tiles[r][c] === 'road' };

  test('throttle builds speed up to the road limit, and steering needs the car to be rolling', () => {
    const lanes = roadLanes(tiles, 24);
    const open = { ...env, maxCol: 24 };
    let v = vehicleAt(0, lanes.rows[0], 0);
    for (let i = 0; i < 40; i++) v = stepVehicle(v, { throttle: 1, steer: 0, brake: false }, 0.05, open).vehicle;
    expect(v.speed).toBeLessThanOrEqual(DRIVE.maxRoad + 1e-9);
    expect(v.speed).toBeGreaterThan(1);
    const still = stepVehicle(vehicleAt(2, 2, 0), { throttle: 0, steer: 1, brake: false }, 0.05, env).vehicle;
    expect(still.heading).toBe(0);
  });

  test('off-road is slower than road', () => {
    const offRoad = { ...env, isRoad: () => false };
    let v = vehicleAt(1, 1, Math.PI / 2);
    for (let i = 0; i < 60; i++) v = stepVehicle(v, { throttle: 1, steer: 0, brake: false }, 0.05, offRoad).vehicle;
    expect(v.speed).toBeLessThanOrEqual(DRIVE.maxOff + 1e-9);
  });

  test('the car never leaves the map or enters a locked zone, and bumps lose speed', () => {
    let v = vehicleAt(5, 1, 0);
    for (let i = 0; i < 100; i++) v = stepVehicle(v, { throttle: 1, steer: 0, brake: false }, 0.05, env).vehicle;
    expect(v.x).toBeLessThanOrEqual(env.maxCol - DRIVE.edge + 1e-9);
    expect(tileOf(v).col).toBeLessThan(env.maxCol);
    let u = vehicleAt(0, 0, Math.PI);
    for (let i = 0; i < 40; i++) u = stepVehicle(u, { throttle: 1, steer: 0, brake: false }, 0.05, env).vehicle;
    expect(u.x).toBeGreaterThanOrEqual(DRIVE.edge - 1e-9);
    expect(Math.abs(u.speed)).toBeLessThan(DRIVE.maxRoad);
    // A huge frame gap is clamped, so a stall never teleports the car.
    const jump = stepVehicle({ ...vehicleAt(2, 2, 0), speed: 6 }, { throttle: 1, steer: 0, brake: false }, 5, env).vehicle;
    expect(jump.x - 2.5).toBeLessThan(1);
  });

  test('brakes stop the car and S reverses slowly', () => {
    let v = { ...vehicleAt(2, 2, 0), speed: 5 };
    for (let i = 0; i < 20; i++) v = stepVehicle(v, { throttle: 0, steer: 0, brake: true }, 0.05, env).vehicle;
    expect(v.speed).toBe(0);
    for (let i = 0; i < 60; i++) v = stepVehicle(v, { throttle: -1, steer: 0, brake: false }, 0.05, env).vehicle;
    expect(v.speed).toBeGreaterThanOrEqual(-DRIVE.reverseMax - 1e-9);
    expect(v.speed).toBeLessThan(0);
  });

  test('tap-and-drive steers to the tapped tile and stops there', () => {
    let v = vehicleAt(1, 1, 0);
    const target = { col: 4, row: 3 };
    let arrived = false;
    for (let i = 0; i < 400 && !arrived; i++) ({ vehicle: v, arrived } = stepVehicle(v, { throttle: 0, steer: 0, brake: false, target }, 0.05, env));
    expect(arrived).toBe(true);
    expect(tileOf(v)).toEqual(target);
    expect(autopilot(vehicleAt(4, 3), target).arrived).toBe(true);
  });

  test('a short sideways tap never sends the car into orbit around the target', () => {
    const offRoad = { ...env, isRoad: () => false };
    [[{ col: 2, row: 3 }, 0], [{ col: 2, row: 1 }, Math.PI], [{ col: 0, row: 3 }, 0], [{ col: 3, row: 1 }, Math.PI / 2]].forEach(([target, heading]) => {
      let v = vehicleAt(1, 1, heading);
      let arrived = false;
      let steps = 0;
      // Within 5 seconds, including a U-turn to a tile behind the car.
      for (; steps < 150 && !arrived; steps++) ({ vehicle: v, arrived } = stepVehicle(v, { throttle: 0, steer: 0, brake: false, target }, 0.033, offRoad));
      expect(arrived).toBe(true);
      expect(tileOf(v)).toEqual(target);
    });
  });

  test('street traffic stays on roads, moves over time, and freezes when time stands still', () => {
    const a = trafficCars(tiles, 1, 0);
    const b = trafficCars(tiles, 1, 2);
    expect(a.length).toBeGreaterThan(2);
    a.forEach(c => expect(tiles[Math.floor(c.y)][Math.floor(c.x)]).toBe('road'));
    b.forEach(c => expect(c.x).toBeLessThan(6));
    expect(b.some((c, i) => c.x !== a[i].x || c.y !== a[i].y)).toBe(true);
    expect(trafficCars(tiles, 1, 0)).toEqual(a);
  });
});

describe('start wave now', () => {
  const rivals = createOfflineRivalSource({ seed: 42, count: 5 });

  test('drops the recovery shield and brings the next wave forward', () => {
    const store = fresh();
    hydrate(store, s => ({ empire: { ...s.empire, shieldUntil: 9e12 }, town: { ...s.town, nextWaveAt: 9e12 } }));
    const now = 5e6;
    store.dispatch(startWaveNowAction(now));
    expect(store.getState().empire.shieldUntil).toBe(0);
    expect(store.getState().town.nextWaveAt).toBe(now);
    const actions = stepWaves({ state: store.getState(), now: now + 1, hidden: false, rivals });
    expect(actions.some(a => a.type === 'WAVE_SPAWNED')).toBe(true);
  });

  test('does nothing in Safe Mode or while a wave is already coming', () => {
    const store = fresh();
    hydrate(store, s => ({ empire: { ...s.empire, shieldUntil: 9e12 }, town: { ...s.town, nextWaveAt: 9e12 } }));
    store.dispatch(setPausedAction(true));
    store.dispatch(startWaveNowAction(1000));
    expect(store.getState().empire.shieldUntil).toBe(9e12);
    store.dispatch(setPausedAction(false));
    hydrate(store, s => ({ town: { ...s.town, activeWave: { id: 'w', kind: 'physical', target: { id: 'lemonade_stand', col: 1, row: 1 }, strength: 3, spawnedAt: 0, arrivesAt: 9e12, raider: null, activeDefense: 0, seed: 1 } } }));
    store.dispatch(startWaveNowAction(1000));
    expect(store.getState().empire.shieldUntil).toBe(9e12);
    // Even when forced, a hidden tab never gets a wave.
    hydrate(store, s => ({ town: { ...s.town, activeWave: null, nextWaveAt: 0 }, empire: { ...s.empire, shieldUntil: 0 } }));
    store.dispatch(startWaveNowAction(1000));
    expect(stepWaves({ state: store.getState(), now: 2000, hidden: true, rivals }).some(a => a.type === 'WAVE_SPAWNED')).toBe(false);
  });
});

describe('next objective', () => {
  test('walks the starter path one concrete step at a time', () => {
    const store = fresh();
    const step = () => nextObjective(store.getState());
    expect(step()).toMatchObject({ step: 1, total: OBJECTIVE_COUNT, title: 'Tap the Lemonade stand' });
    cash(store, 1);
    expect(step()).toMatchObject({ step: 2, title: 'Install Lemonade Profit Route' });
    expect(step().actions[0]).toMatchObject({ kind: 'build', id: 'lemonade_profit' });
    store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: 'lemonade_profit', effect: { kind: 'multiplier', business: 'lemonade_stand', factor: 2, cost: 0 } } });
    expect(step()).toMatchObject({ step: 3, title: 'Unlock your first manager' });
    store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: 'automation_timer', effect: { kind: 'automation', business: 'lemonade_stand', cost: 0 } } });
    expect(step()).toMatchObject({ step: 4, title: 'Place a turret or guard' });
    expect(step().actions.map(a => a.tool)).toEqual(['guard', 'turret']);
    hydrate(store, s => ({ town: { ...s.town, defenses: [{ id: 'g', kind: 'guard', col: 1, row: 1, viaSlot: false }] } }));
    expect(step()).toMatchObject({ step: 5, title: 'Test your defense' });
    expect(step().actions.map(a => a.kind)).toEqual(['wave', 'skirmish']);
    hydrate(store, s => ({ town: { ...s.town, waveCount: 1 } }));
    expect(step()).toMatchObject({ step: 6, title: 'Grow your empire' });
    expect(step().detail).toMatch(/Fashion Atelier/);
  });

  test('the roadmap lists only what is still locked', () => {
    const store = fresh();
    const ids = roadmap(store.getState()).map(i => i.id);
    expect(ids).toEqual(expect.arrayContaining(['automation', 'coupon', 'slider', 'atelier', 'security', 'zone-oceans', 'zone-skies', 'zone-planets']));
    store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: 'automation_timer', effect: { kind: 'automation', business: 'lemonade_stand', cost: 0 } } });
    expect(roadmap(store.getState()).map(i => i.id)).not.toContain('automation');
  });
});

describe('partial saves', () => {
  test('a save without a businesses slice keeps every default business', async () => {
    const { restore } = await import('../state/persistence');
    const restored = restore({ state: { balance: { amount: 1000 } }, closedAt: undefined });
    expect(restored.businesses).toBeUndefined();
    const s = rootReducer(restored, { type: '@@HYDRATE' });
    expect(Object.keys(s.businesses)).toHaveLength(10);
    expect(s.businesses.lemonade_stand.quantityPurchased).toBe(1);
    expect(s.balance.amount).toBe(1000);
    expect(Object.keys(selectLayout(s).storePlots)).toEqual(['lemonade_stand']);
  });
});
