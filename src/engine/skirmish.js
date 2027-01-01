import { mulberry32, clamp } from './rng';
import { settleRaid, bountyFor, SHIELD_MS } from './raids';
import { DEFENSE_KINDS } from './territory';
import { countCyberSlices } from './waves';
import { hardenedCount } from './mastery';
import { GEAR, affixesOf } from './gear';

// A short lane skirmish. Pure and deterministic: no DOM, no clock reads, all randomness seeded.
// Three lanes. You hold the bottom (y = 0), the rival holds the top (y = 100). Each side has one tower
// per lane and a core behind them. Both sides deploy at the same time, from the same card list, with
// the same energy, costs, cooldowns and tech gates. Bonuses come from the real Empire: placed defenses,
// mounted security slices, mastery Level 4 hardening, Atelier garment affixes and security rigs.

export const LANES = 3;
export const DURATION_MS = 75000;
export const TICK_MS = 50;
export const ENERGY_START = 5;
export const ENERGY_MAX = 10;
export const ENERGY_REGEN_MS = 1400;
export const DEPLOY_Y = { player: 22, rival: 78 };
const TOWER_Y = { player: 8, rival: 92 };
const CORE_Y = { player: 0, rival: 100 };
export const TOWER = { hp: 400, dps: 16, range: 20 };
export const CORE = { hp: 800, dps: 20, range: 14 };

// The same names as the town defenses, plus one cyber strike. Costs scale with the town cost.
export const CARDS = {
  guard: { label: DEFENSE_KINDS.guard.label, cost: 2, hp: 60, dps: 14, speed: 12, range: 4, mobile: true, layer: 'physical', cooldownMs: 1000 },
  barricade: { label: DEFENSE_KINDS.barricade.label, cost: 1, hp: 160, dps: 0, speed: 0, range: 0, mobile: false, layer: 'physical', blocks: true, cooldownMs: 3000 },
  turret: { label: DEFENSE_KINDS.turret.label, cost: 4, hp: 140, dps: 20, speed: 0, range: 22, mobile: false, layer: 'physical', cooldownMs: 4000 },
  firewall: { label: DEFENSE_KINDS.firewall.label, cost: 3, hp: 90, dps: 30, speed: 0, range: 26, mobile: false, layer: 'cyber', onlyHits: 'cyber', cooldownMs: 4000 },
  packet: { label: 'Exploit packet', cost: 3, hp: 40, dps: 22, speed: 18, range: 3, mobile: true, layer: 'cyber', cooldownMs: 2000 },
};
export const CARD_ORDER = ['guard', 'barricade', 'turret', 'firewall', 'packet'];

// One tech gate for both sides. profile: { turrets, firewalls, cyberCount }
export function cardGate(card, profile) {
  if (card === 'turret' && profile.turrets < 1) return 'Place a turret in your town to unlock it here.';
  if (card === 'firewall' && profile.firewalls < 1 && profile.cyberCount < 1) return 'Place a firewall node or install a security upgrade to unlock it.';
  if (card === 'packet' && profile.cyberCount < 1) return 'Install a security upgrade (for example escape_html) to learn exploit packets.';
  return '';
}
export const availableCards = profile => CARD_ORDER.filter(c => !cardGate(c, profile));

// Everything the player brings, read from the real Empire state.
export function profileFromState(state) {
  const mounted = state.features.mounted;
  const defenses = state.town.defenses;
  const gear = state.town.gear || {};
  let affixes = 0;
  let rigPhysical = 0;
  let rigCyber = 0;
  Object.values(gear).forEach(row => (row || []).forEach(id => {
    if (!id || !GEAR[id]) return;
    affixes += affixesOf(id);
    rigPhysical += GEAR[id].physical || 0;
    rigCyber += GEAR[id].cyber || 0;
  }));
  return {
    turrets: defenses.filter(d => d.kind === 'turret').length,
    guards: defenses.filter(d => d.kind === 'guard').length,
    firewalls: defenses.filter(d => d.kind === 'firewall').length,
    cyberCount: countCyberSlices(mounted),
    hardened: hardenedCount(mounted),
    affixes,
    rigPhysical,
    rigCyber,
  };
}

// A rival bot's profile from its skill. Higher skill has more tech, but the same gates apply.
export function profileFromSkill(skill) {
  const s = clamp(skill, 0, 1);
  return {
    turrets: s >= 0.35 ? 1 : 0,
    guards: 1 + Math.round(s * 3),
    firewalls: s >= 0.45 ? 1 : 0,
    cyberCount: Math.floor(s * 6),
    hardened: Math.floor(s * 3),
    affixes: Math.round(s * 20),
    rigPhysical: Math.round(s * 2 * 10) / 10,
    rigCyber: Math.round(s * 2 * 10) / 10,
  };
}

// Bonuses. The firewall formula is the same one waves use: +10% per mounted security slice.
export function modsFor(p) {
  return {
    unitHp: 1 + Math.min(0.3, 0.01 * p.affixes),
    towerHp: 1 + Math.min(0.4, 0.1 * p.hardened) + Math.min(0.2, 0.05 * p.guards),
    towerDps: TOWER.dps + 2 * p.rigPhysical + Math.min(6, 1.5 * p.turrets),
    firewallDps: 1 + 0.1 * p.cyberCount,
    towerCyber: Math.min(1, 0.3 + 0.1 * p.cyberCount),
    packetResist: Math.min(0.5, 0.1 * p.rigCyber),
  };
}

const sideState = (profile, side) => {
  const mods = modsFor(profile);
  return {
    side, profile, mods, energy: ENERGY_START, regen: 0,
    cooldowns: Object.fromEntries(CARD_ORDER.map(c => [c, 0])),
    towers: Array.from({ length: LANES }, () => ({ hp: Math.round(TOWER.hp * mods.towerHp), max: Math.round(TOWER.hp * mods.towerHp) })),
    core: { hp: Math.round(CORE.hp * mods.towerHp), max: Math.round(CORE.hp * mods.towerHp) },
    deployed: 0,
  };
};

// player and rival are profiles. skill drives the rival AI's reaction time and choices.
export function createSkirmish({ seed = 1, player, rival, rivalSkill = 0.5 }) {
  return {
    seed, rng: mulberry32(seed), time: 0, nextId: 1, over: false,
    rivalSkill, aiThink: 1500,
    player: sideState(player, 'player'),
    rival: sideState(rival, 'rival'),
    units: [],
    log: [],
  };
}

const other = side => (side === 'player' ? 'rival' : 'player');
const forward = side => (side === 'player' ? 1 : -1);

export function canDeploy(state, side, card, lane) {
  const s = state[side];
  const def = CARDS[card];
  if (state.over) return { ok: false, reason: 'The skirmish is over.' };
  if (!def) return { ok: false, reason: 'Choose a card first.' };
  if (!Number.isInteger(lane) || lane < 0 || lane >= LANES) return { ok: false, reason: 'Choose a lane.' };
  const gate = cardGate(card, s.profile);
  if (gate) return { ok: false, reason: gate };
  if (s.cooldowns[card] > 0) return { ok: false, reason: `${def.label} is cooling down: ${(s.cooldowns[card] / 1000).toFixed(1)}s.` };
  if (s.energy < def.cost) return { ok: false, reason: `${def.label} needs ${def.cost} energy. You have ${Math.floor(s.energy)}.` };
  return { ok: true, reason: '' };
}

export function deploy(state, side, card, lane) {
  const v = canDeploy(state, side, card, lane);
  if (!v.ok) return { state, ok: false, reason: v.reason };
  const def = CARDS[card];
  const s = state[side];
  const hp = Math.round(def.hp * (def.mobile ? s.mods.unitHp : 1));
  const unit = { id: state.nextId, side, card, lane, y: DEPLOY_Y[side], hp, max: hp, target: null };
  const next = {
    ...state,
    nextId: state.nextId + 1,
    units: [...state.units, unit],
    [side]: { ...s, energy: s.energy - def.cost, cooldowns: { ...s.cooldowns, [card]: def.cooldownMs }, deployed: s.deployed + 1 },
  };
  return { state: next, ok: true, reason: '' };
}

// ---- combat ----
const towerAlive = (s, lane) => s.towers[lane].hp > 0;

// Can attacker a damage defender b? Cyber packets ignore physical units, and only firewalls hit packets.
function canHit(a, b) {
  const da = CARDS[a.card];
  const db = CARDS[b.card];
  if (da.onlyHits === 'cyber') return db.layer === 'cyber';
  if (da.layer === 'cyber' && da.mobile) return db.card === 'firewall';
  if (db.layer === 'cyber' && db.mobile) return false;
  return true;
}

// The nearest enemy thing in range, in the same lane: a unit, then the lane tower, then the core.
function findTarget(state, u) {
  const def = CARDS[u.card];
  const enemy = other(u.side);
  const es = state[enemy];
  let best = null;
  let bestD = Infinity;
  state.units.forEach(v => {
    if (v.side !== enemy || v.lane !== u.lane || v.hp <= 0 || !canHit(u, v)) return;
    const d = Math.abs(v.y - u.y);
    if (d <= def.range && d < bestD) { best = { kind: 'unit', id: v.id }; bestD = d; }
  });
  if (best) return best;
  if (def.onlyHits === 'cyber') return null;
  if (towerAlive(es, u.lane)) {
    if (Math.abs(TOWER_Y[enemy] - u.y) <= def.range + 1) return { kind: 'tower', lane: u.lane };
  } else if (Math.abs(CORE_Y[enemy] - u.y) <= def.range + 3) {
    return { kind: 'core' };
  }
  return null;
}

// Where an enemy barricade stops a physical mover. Packets pass through.
function blockedAt(state, u) {
  const def = CARDS[u.card];
  if (def.layer === 'cyber') return null;
  const dir = forward(u.side);
  let stop = null;
  state.units.forEach(v => {
    if (v.side === u.side || v.lane !== u.lane || v.hp <= 0 || !CARDS[v.card].blocks) return;
    const ahead = (v.y - u.y) * dir;
    if (ahead >= 0 && (stop === null || ahead < (stop - u.y) * dir)) stop = v.y;
  });
  return stop;
}

// Tower and core fire. Towers hit packets with reduced force unless the side has cyber slices.
function structureFire(state, side, dt, dmg) {
  const s = state[side];
  const enemy = other(side);
  const shoot = (y, range, dps) => {
    let best = null;
    let bestD = Infinity;
    state.units.forEach(v => {
      if (v.side !== enemy || v.hp <= 0) return;
      const d = Math.abs(v.y - y);
      if (d <= range && d < bestD) { best = v; bestD = d; }
    });
    return best ? { best, dps } : null;
  };
  for (let lane = 0; lane < LANES; lane++) {
    if (!towerAlive(s, lane)) continue;
    let best = null;
    let bestD = Infinity;
    state.units.forEach(v => {
      if (v.side !== enemy || v.hp <= 0 || v.lane !== lane) return;
      const d = Math.abs(v.y - TOWER_Y[side]);
      if (d <= TOWER.range && d < bestD) { best = v; bestD = d; }
    });
    if (best) {
      const packet = CARDS[best.card].layer === 'cyber' && CARDS[best.card].mobile;
      dmg.set(best.id, (dmg.get(best.id) || 0) + s.mods.towerDps * (packet ? s.mods.towerCyber : 1) * dt);
    }
  }
  const coreShot = shoot(CORE_Y[side], CORE.range, CORE.dps);
  if (coreShot) dmg.set(coreShot.best.id, (dmg.get(coreShot.best.id) || 0) + coreShot.dps * dt);
}

// ---- rival AI: same rules, a reaction delay and choices that scale with skill ----
function aiAct(state) {
  const rng = state.rng;
  const skill = state.rivalSkill;
  const me = state.rival;
  const cards = availableCards(me.profile);
  const pressure = [0, 1, 2].map(l => state.units.filter(u => u.side === 'player' && u.lane === l && u.hp > 0 && CARDS[u.card].mobile));
  const packetsIn = pressure.map(list => list.filter(u => CARDS[u.card].layer === 'cyber').length);
  const unitsIn = pressure.map(list => list.length);
  let card = null;
  let lane = null;
  const busiest = unitsIn.indexOf(Math.max(...unitsIn));
  if (Math.max(...packetsIn) > 0 && cards.includes('firewall') && rng() < 0.4 + 0.5 * skill) {
    lane = packetsIn.indexOf(Math.max(...packetsIn)); card = 'firewall';
  } else if (unitsIn[busiest] >= 2 && rng() < 0.3 + 0.5 * skill) {
    lane = busiest; card = cards.includes('turret') && me.energy >= CARDS.turret.cost ? 'turret' : 'barricade';
  } else {
    // Attack the weakest player tower more often as skill rises.
    const hp = state.player.towers.map(t => t.hp);
    // A fallen tower (hp 0) opens the core, so it is the weakest lane of all.
    lane = rng() < skill ? hp.indexOf(Math.min(...hp)) : Math.floor(rng() * LANES);
    card = cards.includes('packet') && rng() < 0.35 ? 'packet' : 'guard';
  }
  const r = deploy(state, 'rival', card, lane);
  return r.ok ? r.state : state;
}

export const reactionMs = skill => Math.round(2600 - 1600 * clamp(skill, 0, 1));

function tick(state0, dtMs) {
  if (state0.over) return state0;
  let state = { ...state0, time: state0.time + dtMs };
  const dt = dtMs / 1000;
  // Energy and cooldowns, identical for both sides.
  ['player', 'rival'].forEach(side => {
    const s = state[side];
    let regen = s.regen + dtMs;
    let energy = s.energy;
    while (regen >= ENERGY_REGEN_MS) { regen -= ENERGY_REGEN_MS; energy = Math.min(ENERGY_MAX, energy + 1); }
    const cooldowns = Object.fromEntries(Object.entries(s.cooldowns).map(([k, v]) => [k, Math.max(0, v - dtMs)]));
    state = { ...state, [side]: { ...s, energy, regen, cooldowns } };
  });
  // Rival AI.
  let think = state.aiThink - dtMs;
  if (think <= 0) {
    state = aiAct(state);
    think = reactionMs(state.rivalSkill) * (0.7 + 0.6 * state.rng());
  }
  state = { ...state, aiThink: think };
  // Targets, damage, movement.
  const dmg = new Map();
  const towerDmg = { player: [0, 0, 0], rival: [0, 0, 0] };
  const coreDmg = { player: 0, rival: 0 };
  const moves = new Map();
  state.units.forEach(u => {
    if (u.hp <= 0) return;
    const def = CARDS[u.card];
    const t = findTarget(state, u);
    const mods = state[u.side].mods;
    const dps = def.dps * (u.card === 'firewall' ? mods.firewallDps : 1);
    if (t && dps > 0) {
      if (t.kind === 'unit') dmg.set(t.id, (dmg.get(t.id) || 0) + dps * dt);
      else {
        const enemy = other(u.side);
        const resist = def.layer === 'cyber' ? 1 - state[enemy].mods.packetResist : 1;
        if (t.kind === 'tower') towerDmg[enemy][t.lane] += dps * resist * dt;
        else coreDmg[enemy] += dps * resist * dt;
      }
      return;
    }
    if (!def.mobile) return;
    const dir = forward(u.side);
    let y = u.y + dir * def.speed * dt;
    const stop = blockedAt(state, u);
    if (stop !== null && (y - stop) * dir > -2) y = stop - dir * 2;
    // Units never walk past the enemy tower line while the tower stands.
    const enemy = other(u.side);
    if (towerAlive(state[enemy], u.lane) && (y - TOWER_Y[enemy]) * dir > -def.range) y = TOWER_Y[enemy] - dir * def.range;
    y = clamp(y, CORE_Y.player, CORE_Y.rival);
    moves.set(u.id, y);
  });
  structureFire(state, 'player', dt, dmg);
  structureFire(state, 'rival', dt, dmg);
  const units = state.units
    .map(u => ({ ...u, y: moves.has(u.id) ? moves.get(u.id) : u.y, hp: u.hp - (dmg.get(u.id) || 0) }))
    .filter(u => u.hp > 0);
  const applyTowers = side => {
    const s = state[side];
    return {
      ...s,
      towers: s.towers.map((t, i) => ({ ...t, hp: Math.max(0, t.hp - towerDmg[side][i]) })),
      core: { ...s.core, hp: Math.max(0, s.core.hp - coreDmg[side]) },
    };
  };
  state = { ...state, units, player: applyTowers('player'), rival: applyTowers('rival') };
  const over = state.time >= DURATION_MS || state.player.core.hp <= 0 || state.rival.core.hp <= 0;
  return { ...state, over };
}

// Advance by any amount in fixed ticks, so results never depend on frame rate.
export function stepSkirmish(state, dtMs) {
  let s = state;
  let left = dtMs;
  while (left > 0 && !s.over) {
    const d = Math.min(TICK_MS, left);
    s = tick(s, d);
    left -= d;
  }
  return s;
}

export const towersDown = s => s.towers.filter(t => t.hp <= 0).length;
export const timeLeft = state => Math.max(0, DURATION_MS - state.time);

// Who won. Destroying the enemy core wins outright. Otherwise more towers taken wins. A tie holds for the defender.
export function outcomeOf(state) {
  const rivalCoreDown = state.rival.core.hp <= 0;
  const playerCoreDown = state.player.core.hp <= 0;
  const towersTaken = towersDown(state.rival);
  const towersLost = towersDown(state.player);
  const success = rivalCoreDown || (!playerCoreDown && towersTaken > towersLost);
  return { success, rivalCoreDown, playerCoreDown, towersTaken, towersLost, durationMs: Math.min(state.time, DURATION_MS) };
}

// Money and shields, all through raids.js. A failed raider forfeits the stake, plus any serial-raider
// bounty. A breached side gets the 15 minute recovery shield.
export function settleSkirmish({ outcome, stake, rivalCash, history, now, retreated = false }) {
  const success = !retreated && outcome.success;
  const bounty = success ? 0 : bountyFor(history, now);
  const s = settleRaid({ success, stake, defenderCash: rivalCash, now, bountyOnAttacker: bounty });
  const playerDelta = success ? s.attackerDelta : s.attackerDelta - s.bountyPaid;
  return {
    success,
    retreated,
    loot: success ? s.attackerDelta : 0,
    stakeLost: success ? 0 : stake,
    bountyPaid: s.bountyPaid,
    playerDelta,
    rivalShieldUntil: success ? s.defenderShieldUntil : 0,
    playerShieldUntil: !retreated && outcome.playerCoreDown ? now + SHIELD_MS : 0,
    towersTaken: outcome.towersTaken,
    towersLost: outcome.towersLost,
  };
}
