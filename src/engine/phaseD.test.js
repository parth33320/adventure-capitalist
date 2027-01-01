import { createStore } from '../state/store';
import rootReducer from '../state/reducers';
import {
  LocalBotRivalSource, createOfflineRivalSource, isRivalSource, OFFLINE_LABEL, REQUIRED_METHODS, IDLE_MS,
} from './rivalSource';
import { bracketOf, SHIELD_MS, BOUNTY_THRESHOLD, raidOdds, stakeFor } from './raids';
import {
  CARDS, CARD_ORDER, cardGate, availableCards, profileFromSkill, profileFromState, modsFor, createSkirmish, deploy,
  canDeploy, stepSkirmish, outcomeOf, settleSkirmish, timeLeft, DURATION_MS, ENERGY_START, ENERGY_MAX, ENERGY_REGEN_MS,
  LANES, reactionMs, towersDown,
} from './skirmish';
import {
  createGame, step, isFinished, summarize, oddsShift, clampPaddle, FIELD, BRACE_DEFENSE, PACKET_TOTAL, WAVE_BONUS_MAX,
} from './packets';
import { raidSettledAction } from '../state/actions';

const ledger = (over = {}) => ({ rivalShields: {}, history: [], ...over });
const strong = { turrets: 2, guards: 3, firewalls: 2, cyberCount: 4, hardened: 2, affixes: 12, rigPhysical: 2, rigCyber: 2 };
const bare = { turrets: 0, guards: 0, firewalls: 0, cyberCount: 0, hardened: 0, affixes: 0, rigPhysical: 0, rigCyber: 0 };

describe('rivalSource adapter', () => {
  test('the local bot source implements all five methods and is labeled honestly', () => {
    const src = new LocalBotRivalSource({ seed: 7, count: 6 });
    expect(REQUIRED_METHODS).toEqual(['getStatus', 'listRivals', 'requestRaid', 'reportDefense', 'subscribeIncoming']);
    expect(isRivalSource(src)).toBe(true);
    const status = src.getStatus();
    expect(status).toMatchObject({ kind: 'offline', label: OFFLINE_LABEL, online: false, connected: true });
    const rivals = src.listRivals({ playerPower: 50, now: 1e6 });
    expect(rivals).toHaveLength(6);
    rivals.forEach(r => {
      expect(r.label).toBe('AI Rival (Offline)');
      expect(r.bracket).toBe(bracketOf(r.power));
      expect(r.lastActive).toBe(r.idle ? 1e6 - IDLE_MS : 1e6 - 1000);
    });
    // Same input, same rivals: no hidden randomness.
    expect(src.listRivals({ playerPower: 50, now: 1e6 })).toEqual(rivals);
  });

  test('rival skill follows a bell curve around the middle', () => {
    const src = createOfflineRivalSource({ seed: 3, count: 400 });
    const skills = src.listRivals({ playerPower: 10, now: 0 }).map(r => r.skill);
    const mean = skills.reduce((a, b) => a + b, 0) / skills.length;
    const within = skills.filter(s => Math.abs(s - 0.5) <= 0.15).length / skills.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
    expect(within).toBeGreaterThan(0.6);
    expect(within).toBeLessThan(0.76);
  });

  const pick = (src, pred) => src.listRivals({ playerPower: 40, now: 1e7 }).find(pred);

  test('requestRaid refuses idle targets, shielded targets, other brackets and empty wallets, with reasons', () => {
    const src = createOfflineRivalSource({ seed: 11, count: 30 });
    const now = 1e7;
    const idle = pick(src, r => r.idle);
    const active = pick(src, r => !r.idle && Math.abs(r.bracket - bracketOf(40)) <= 1);
    const far = pick(src, r => !r.idle && Math.abs(r.bracket - bracketOf(40)) > 1);
    const player = { power: 40, cash: 1000 };
    expect(src.requestRaid({ rivalId: idle.id, player, now, ledger: ledger() })).toMatchObject({ ok: false, reason: expect.stringMatching(/idle or offline/) });
    expect(src.requestRaid({ rivalId: active.id, player, now, ledger: ledger({ rivalShields: { [active.id]: now + 60000 } }) }))
      .toMatchObject({ ok: false, reason: expect.stringMatching(/recovery shield/) });
    if (far) expect(src.requestRaid({ rivalId: far.id, player, now, ledger: ledger() })).toMatchObject({ ok: false, reason: expect.stringMatching(/bracket/) });
    expect(src.requestRaid({ rivalId: active.id, player: { power: 40, cash: 5 }, now, ledger: ledger() })).toMatchObject({ ok: false });
    expect(src.requestRaid({ rivalId: 'nobody', player, now, ledger: ledger() })).toMatchObject({ ok: false });
    const ticket = src.requestRaid({ rivalId: active.id, player, now, ledger: ledger() });
    expect(ticket).toMatchObject({ ok: true, stake: stakeFor(1000), bounty: 0 });
  });

  test('a serial raider carries a bounty on the ticket', () => {
    const src = createOfflineRivalSource({ seed: 11, count: 30 });
    const now = 1e7;
    const active = pick(src, r => !r.idle && Math.abs(r.bracket - bracketOf(40)) <= 1);
    const history = Array.from({ length: BOUNTY_THRESHOLD }, (_, i) => ({ at: now - 1000 * (i + 1), success: true, rivalId: 'x' }));
    const t = src.requestRaid({ rivalId: active.id, player: { power: 40, cash: 1000 }, now, ledger: ledger({ history }) });
    expect(t.ok && t.bounty).toBe(BOUNTY_THRESHOLD * 100);
  });

  test('reportDefense stays on this device and incoming subscriptions can be removed', async () => {
    const src = createOfflineRivalSource();
    await expect(src.reportDefense({ kind: 'defense', rivalId: 'bot-1', success: true, at: 1, playerDelta: 5 })).resolves.toEqual({ accepted: true, online: false });
    expect(src.reported).toHaveLength(1);
    const seen = [];
    const off = src.subscribeIncoming(r => seen.push(r.rivalId));
    src.announceIncoming({ rivalId: 'bot-2', name: 'Rival 2', label: OFFLINE_LABEL, kind: 'bot', at: 1 });
    off();
    src.announceIncoming({ rivalId: 'bot-3', name: 'Rival 3', label: OFFLINE_LABEL, kind: 'bot', at: 2 });
    expect(seen).toEqual(['bot-2']);
  });
});

describe('skirmish tech gates and bonuses', () => {
  test('one gate for both sides: guards and barricades always, the rest from your Empire', () => {
    expect(availableCards(bare)).toEqual(['guard', 'barricade']);
    expect(cardGate('turret', bare)).toMatch(/Place a turret/);
    expect(cardGate('firewall', bare)).toMatch(/firewall node or install a security upgrade/);
    expect(cardGate('packet', bare)).toMatch(/security upgrade/);
    expect(availableCards({ ...bare, cyberCount: 1 })).toEqual(['guard', 'barricade', 'firewall', 'packet']);
    expect(availableCards(strong)).toEqual(CARD_ORDER);
    // Rivals use the very same gate function.
    expect(availableCards(profileFromSkill(0.1))).toEqual(['guard', 'barricade']);
    expect(availableCards(profileFromSkill(0.9))).toEqual(CARD_ORDER);
  });

  test('card names and costs follow the town defenses', () => {
    expect(CARDS.turret.label).toBe('Turret');
    expect(CARDS.firewall.label).toBe('Firewall node');
    expect(CARDS.turret.cost).toBeGreaterThan(CARDS.guard.cost);
    expect(CARDS.guard.cost).toBeGreaterThan(CARDS.barricade.cost);
  });

  test('Empire bonuses: security slices boost firewalls like waves do, garments add unit hp, Level 4 hardens towers', () => {
    const m0 = modsFor(bare);
    const m = modsFor(strong);
    expect(m0).toMatchObject({ unitHp: 1, firewallDps: 1, towerCyber: 0.3, packetResist: 0 });
    expect(m.firewallDps).toBeCloseTo(1.4, 8);
    expect(m.unitHp).toBeCloseTo(1.12, 8);
    expect(m.towerHp).toBeGreaterThan(m0.towerHp);
    expect(m.packetResist).toBeCloseTo(0.2, 8);
    expect(modsFor({ ...bare, affixes: 999 }).unitHp).toBeCloseTo(1.3, 8);
  });

  test('the player profile is read from the real store', () => {
    const store = createStore(rootReducer);
    store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: 'escape_html', effect: { kind: 'security', coverage: 0.1, cost: 0 }, masteryLevel: 4 } });
    store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 1000 } });
    store.dispatch({ type: 'EQUIP_GEAR', payload: { businessId: 'lemonade_stand', index: 1, itemId: 'waf_rig', cost: 0 } });
    const p = profileFromState(store.getState());
    expect(p).toMatchObject({ cyberCount: 1, hardened: 1, rigCyber: 1.5, turrets: 0 });
  });
});

describe('skirmish energy, cooldowns and deployment', () => {
  const fresh = (seed = 1) => createSkirmish({ seed, player: strong, rival: profileFromSkill(0.5), rivalSkill: 0.5 });

  test('deploying spends energy and starts the card cooldown, with clear refusals', () => {
    const s = fresh();
    expect(s.player.energy).toBe(ENERGY_START);
    const r = deploy(s, 'player', 'guard', 1);
    expect(r.ok).toBe(true);
    expect(r.state.player.energy).toBe(ENERGY_START - CARDS.guard.cost);
    expect(canDeploy(r.state, 'player', 'guard', 1).reason).toMatch(/cooling down/);
    expect(canDeploy(r.state, 'player', 'turret', 0).reason).toMatch(/needs 4 energy/);
    expect(canDeploy(r.state, 'player', 'guard', 5).reason).toMatch(/lane/);
    expect(canDeploy(r.state, 'player', 'nope', 0).reason).toMatch(/card/);
    const gated = createSkirmish({ seed: 1, player: bare, rival: bare });
    expect(canDeploy(gated, 'player', 'turret', 0).reason).toMatch(/Place a turret/);
  });

  test('energy regenerates at one per interval up to the cap, and cooldowns tick down', () => {
    let s = deploy(fresh(), 'player', 'guard', 0).state;
    s = stepSkirmish({ ...s, aiThink: 1e9 }, ENERGY_REGEN_MS);
    expect(s.player.energy).toBe(ENERGY_START - 2 + 1);
    expect(s.player.cooldowns.guard).toBe(0);
    s = stepSkirmish({ ...s, aiThink: 1e9 }, ENERGY_REGEN_MS * 20);
    expect(s.player.energy).toBe(ENERGY_MAX);
  });

  test('the rival obeys the same energy: it never goes below zero or deploys a gated card', () => {
    let s = createSkirmish({ seed: 9, player: bare, rival: profileFromSkill(0.2), rivalSkill: 0.2 });
    for (let i = 0; i < 300; i++) {
      s = stepSkirmish(s, 100);
      expect(s.rival.energy).toBeGreaterThanOrEqual(0);
    }
    const cards = new Set(s.units.filter(u => u.side === 'rival').map(u => u.card));
    ['turret', 'firewall', 'packet'].forEach(c => expect(cards.has(c)).toBe(false));
    expect(s.rival.deployed).toBeGreaterThan(3);
  });

  test('skilled rivals react faster', () => {
    expect(reactionMs(0.9)).toBeLessThan(reactionMs(0.1));
  });
});

describe('skirmish combat', () => {
  const quietRival = (player, rival = bare) => ({ ...createSkirmish({ seed: 2, player, rival }), aiThink: 1e12 });

  test('guards walk up a lane, stop at the tower and wear it down', () => {
    let s = quietRival(strong);
    s = deploy(s, 'player', 'guard', 0).state;
    s = stepSkirmish(s, 5000);
    const g = s.units.find(u => u.side === 'player');
    expect(g.y).toBeGreaterThan(40);
    s = stepSkirmish(s, 3000);
    expect(s.rival.towers[0].hp).toBeLessThan(s.rival.towers[0].max);
    expect(s.rival.towers[1].hp).toBe(s.rival.towers[1].max);
  });

  test('a barricade stops physical units but exploit packets pass through it', () => {
    let s = quietRival(strong, strong);
    s = deploy(s, 'rival', 'barricade', 1).state;
    s = deploy(s, 'player', 'guard', 1).state;
    s = deploy(s, 'player', 'packet', 1).state;
    s = stepSkirmish(s, 6000);
    const guard = s.units.find(u => u.card === 'guard');
    const packet = s.units.find(u => u.card === 'packet');
    const wall = s.units.find(u => u.card === 'barricade');
    expect(guard.y).toBeLessThan(wall.y);
    expect(!packet || packet.y > wall.y).toBe(true);
  });

  test('firewall nodes hit packets and nothing else, and security slices make them hit harder', () => {
    const run = cyber => {
      let s = quietRival(strong, { ...strong, cyberCount: cyber });
      s = deploy(s, 'rival', 'firewall', 2).state;
      s = deploy(s, 'player', 'guard', 2).state;
      s = deploy(s, 'player', 'packet', 2).state;
      s = stepSkirmish(s, 2600);
      return s;
    };
    const weak = run(0);
    const hard = run(6);
    const packetHp = s => (s.units.find(u => u.card === 'packet') || { hp: 0 }).hp;
    expect(packetHp(hard)).toBeLessThan(packetHp(weak));
    const guard = weak.units.find(u => u.card === 'guard');
    expect(guard.hp).toBe(guard.max);
  });

  test('time runs out at the skirmish length and the result is decided', () => {
    let s = createSkirmish({ seed: 4, player: strong, rival: profileFromSkill(0.5), rivalSkill: 0.5 });
    expect(DURATION_MS).toBeGreaterThanOrEqual(60000);
    expect(DURATION_MS).toBeLessThanOrEqual(90000);
    s = stepSkirmish(s, DURATION_MS + 5000);
    expect(s.over).toBe(true);
    expect(timeLeft(s)).toBe(0);
    const o = outcomeOf(s);
    expect(typeof o.success).toBe('boolean');
    expect(o.towersTaken).toBe(towersDown(s.rival));
  });

  test('a strong push breaks the enemy core, which is a win', () => {
    let s = quietRival(strong);
    for (let i = 0; i < 60 && !s.over; i++) {
      for (let lane = 0; lane < LANES; lane++) { const r = deploy(s, 'player', 'guard', lane); if (r.ok) s = r.state; }
      s = stepSkirmish(s, 1000);
    }
    const o = outcomeOf(s);
    expect(o.towersTaken).toBeGreaterThan(0);
    expect(o.success).toBe(true);
  });

  test('results are deterministic for a seed and frame rate does not matter', () => {
    const a = stepSkirmish(createSkirmish({ seed: 5, player: strong, rival: profileFromSkill(0.6), rivalSkill: 0.6 }), 20000);
    let b = createSkirmish({ seed: 5, player: strong, rival: profileFromSkill(0.6), rivalSkill: 0.6 });
    for (let i = 0; i < 400; i++) b = stepSkirmish(b, 50);
    expect(b.rival.towers).toEqual(a.rival.towers);
    expect(b.units.length).toBe(a.units.length);
  });
});

describe('skirmish settlement uses the raids.js rules', () => {
  const now = 5e6;
  const win = { success: true, rivalCoreDown: true, playerCoreDown: false, towersTaken: 3, towersLost: 0 };
  const loss = { success: false, rivalCoreDown: false, playerCoreDown: true, towersTaken: 0, towersLost: 3 };

  test('a win loots up to 10% of the rival, capped at five stakes, and shields the rival for 15 minutes', () => {
    const r = settleSkirmish({ outcome: win, stake: 50, rivalCash: 100000, history: [], now });
    expect(r).toMatchObject({ success: true, loot: 250, playerDelta: 250, stakeLost: 0, rivalShieldUntil: now + SHIELD_MS, playerShieldUntil: 0 });
  });

  test('a loss forfeits the stake, and a breached player gets the recovery shield', () => {
    const r = settleSkirmish({ outcome: loss, stake: 50, rivalCash: 100000, history: [], now });
    expect(r).toMatchObject({ success: false, loot: 0, stakeLost: 50, playerDelta: -50, rivalShieldUntil: 0, playerShieldUntil: now + SHIELD_MS });
  });

  test('a serial raider who fails also pays the bounty', () => {
    const history = Array.from({ length: 3 }, (_, i) => ({ at: now - 1000 * (i + 1), success: true }));
    const r = settleSkirmish({ outcome: { ...loss, playerCoreDown: false }, stake: 50, rivalCash: 1000, history, now });
    expect(r.bountyPaid).toBe(300);
    expect(r.playerDelta).toBe(-350);
    expect(r.playerShieldUntil).toBe(0);
  });

  test('retreating counts as a failed raid and never grants a shield', () => {
    const r = settleSkirmish({ outcome: win, stake: 40, rivalCash: 1000, history: [], now, retreated: true });
    expect(r).toMatchObject({ success: false, retreated: true, playerDelta: -40, rivalShieldUntil: 0, playerShieldUntil: 0 });
  });

  test('the ledger in the store keeps rival shields and raid history', () => {
    const store = createStore(rootReducer);
    store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 100 } });
    store.dispatch(raidSettledAction({ playerDelta: -40, message: 'x', kind: 'raid', rivalId: 'bot-2', success: true, at: now, rivalShieldUntil: now + SHIELD_MS }));
    expect(store.getState().raids.rivalShields['bot-2']).toBe(now + SHIELD_MS);
    expect(store.getState().raids.history).toEqual([{ at: now, success: true, rivalId: 'bot-2' }]);
    expect(store.getState().balance.amount).toBe(60);
    // Plain defense settlements do not touch the raid ledger.
    store.dispatch(raidSettledAction({ playerDelta: 10, message: 'y' }));
    expect(store.getState().raids.history).toHaveLength(1);
  });
});

describe('packet defense math', () => {
  test('the paddle never leaves the field', () => {
    expect(clampPaddle(-50)).toBe(FIELD.paddleW / 2);
    expect(clampPaddle(9999)).toBe(FIELD.width - FIELD.paddleW / 2);
    expect(clampPaddle('x')).toBe(FIELD.paddleW / 2);
  });

  test('a summary reports deflected and leaked, and the defense feeds raidOdds', () => {
    let g = createGame(3);
    while (!isFinished(g)) {
      const target = g.packets.length ? g.packets.reduce((a, b) => (b.y > a.y ? b : a)).x : 150;
      g = step(g, 16, target);
    }
    const s = summarize(g);
    expect(s.deflected + s.leaked).toBe(PACKET_TOTAL);
    expect(s.defense).toBeCloseTo(s.deflected / PACKET_TOTAL, 8);
    expect(s.waveBonus).toBeCloseTo(s.defense * WAVE_BONUS_MAX, 2);
    const shift = oddsShift(20, 20, s.defense);
    expect(shift.before).toBeCloseTo(raidOdds(20, 20, 0), 8);
    expect(shift.after).toBeLessThan(shift.before);
  });

  test('bracing gives the fixed 25% defense and an untouched game has none', () => {
    expect(summarize(createGame(1), true)).toMatchObject({ defense: BRACE_DEFENSE, braced: true, waveBonus: 1.25 });
    expect(summarize(createGame(1)).defense).toBe(0);
  });
});
