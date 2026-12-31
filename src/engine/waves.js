import { mulberry32, clamp } from './rng';
import { pickIncomingRaider, resolveRaid, settleRaid, bountyFor, stakeFor, SHIELD_MS } from './raids';
import { raidAppetite } from './bots';
import { rigBonus } from './gear';

// Real-time enemy waves. Pure and deterministic: no DOM, no clock reads. Callers pass `now`,
// `hidden` (document.hidden) and everything else in. Fairness rules:
//   - waves only spawn while the tab is visible, the game is not paused, and no recovery shield is up
//   - bot raiders must be inside the player's power bracket and risk a stake
//   - a breach contests a store for a while. It never deletes progress.
export const FIRST_WAVE_MS = 120000;
export const WAVE_GAP_MIN_MS = 90000;
export const WAVE_GAP_MAX_MS = 150000;
export const WINDOW_MS = { physical: 25000, cyber: 15000, bot: 20000 };
export const CONTEST_MS = 120000;
export const KIND_LABEL = { physical: 'Street raiders', cyber: 'Exploit packets', bot: 'Rival raid' };

export function canSpawn({ now, hidden, paused, shieldUntil, nextWaveAt, hasStore, activeWave }) {
  if (paused) return { ok: false, reason: 'Safe Mode is on, so waves are paused.' };
  if (hidden) return { ok: false, reason: 'The tab is hidden. Offline empires are never attacked.' };
  if (shieldUntil > now) return { ok: false, reason: 'A recovery shield is protecting you.' };
  if (!hasStore) return { ok: false, reason: 'You have no stores to defend yet.' };
  if (activeWave) return { ok: false, reason: 'A wave is already on its way.' };
  if (now < nextWaveAt) return { ok: false, reason: 'The next wave is not due yet.' };
  return { ok: true, reason: '' };
}

export const scheduleNext = (now, seed, waveCount) => {
  const rng = mulberry32(seed * 131 + waveCount * 17 + 5);
  return now + WAVE_GAP_MIN_MS + Math.floor(rng() * (WAVE_GAP_MAX_MS - WAVE_GAP_MIN_MS));
};

export const threatStrength = ({ power, waveCount, rng }) =>
  2 + 0.8 * Math.log2(Math.max(1, power) + 1) + 0.08 * waveCount + rng() * 1.5;

// stores: [{ id, col, row }] owned stores that have a plot. rivals come from a rival source.
export function planWave({ now, seed, waveCount, power, stores, rivals }) {
  if (!stores.length) return null;
  const rng = mulberry32(seed * 7919 + waveCount * 104729 + 3);
  const target = stores[Math.floor(rng() * stores.length)];
  const active = rivals.filter(r => !r.idle);
  const raider = pickIncomingRaider({ rivals: active, player: { power, shieldUntil: 0 }, now, rng });
  const sorted = active.map(r => r.power).sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : power;
  const botWeight = raider ? 0.2 + raidAppetite(raider, median) : 0;
  const total = 0.45 + 0.35 + botWeight;
  const roll = rng() * total;
  let kind = 'physical';
  if (roll >= 0.45 && roll < 0.8) kind = 'cyber';
  else if (roll >= 0.8 && raider) kind = 'bot';
  const strength = threatStrength({ power, waveCount, rng });
  return {
    id: `w${waveCount + 1}`,
    kind,
    target: { id: target.id, col: target.col, row: target.row },
    strength,
    spawnedAt: now,
    arrivesAt: now + WINDOW_MS[kind],
    raider: kind === 'bot' ? { id: raider.id, name: raider.name, power: raider.power, cash: raider.cash, label: raider.label } : null,
    activeDefense: 0,
    seed: Math.floor(rng() * 1e9),
  };
}

export const PHYSICAL_RADIUS = 4;
const manhattan = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);

export function physicalRating({ defenses, target, hardened = 0, activeDefense = 0, kinds }) {
  const sum = defenses
    .filter(d => kinds[d.kind] && kinds[d.kind].layer === 'physical' && manhattan(d, target) <= PHYSICAL_RADIUS)
    .reduce((s, d) => s + kinds[d.kind].rating, 0);
  return sum + hardened * 0.5 + activeDefense;
}

// Cyber slices directly help: each mounted cyber slice boosts every firewall node and adds coverage.
export function cyberRating({ defenses, cyberCount = 0, coverage = 0, hardened = 0, activeDefense = 0, kinds }) {
  const nodes = defenses.filter(d => kinds[d.kind] && kinds[d.kind].layer === 'cyber')
    .reduce((s, d) => s + kinds[d.kind].rating, 0);
  return nodes * (1 + 0.1 * cyberCount) + coverage * 5 + Math.min(4, cyberCount * 0.5) + hardened * 0.5 + activeDefense;
}

// Slices that harden the cyber layer.
export const CYBER_SLICES = [
  'sql_insert', 'patch_ownership', 'lab8_session_secret', 'lab8_login_failed', 'lab8_logout',
  'rate_limit', 'csrf_check', 'escape_html', 'security_headers', 'cors_options',
];
export const countCyberSlices = mounted =>
  Object.keys(mounted || {}).filter(id => CYBER_SLICES.includes(id) || (mounted[id].effect && mounted[id].effect.kind === 'security')).length;

// The defense rating a wave faces right now. Physical waves face physical defenses near the target,
// cyber waves face firewalls and security slices, rival raids face a blend of both.
export function ratingFor(wave, ctx) {
  const { defenses, kinds, hardened, cyberCount, coverage } = ctx;
  const rig = rigBonus(ctx.gear && ctx.gear[wave.target.id]);
  const phys = rig.physical + physicalRating({ defenses, target: wave.target, hardened, activeDefense: wave.kind === 'cyber' ? 0 : wave.activeDefense, kinds });
  const cyber = rig.cyber + cyberRating({ defenses, cyberCount, coverage, hardened, activeDefense: wave.kind === 'physical' ? 0 : wave.activeDefense, kinds });
  const rating = wave.kind === 'physical' ? phys : wave.kind === 'cyber' ? cyber : (phys + cyber) / 2;
  return { phys, cyber, rating };
}

export const fizzle = (wave, message) => ({
  kind: 'fizzled', wave, damage: 0, rating: 0, strength: wave ? wave.strength : 0, cashDelta: 0,
  shieldUntil: 0, contest: null, botRaid: null, message,
});

// ctx: { now, defenses, kinds, cash, incomePerSec, power, hardened, cyberCount, coverage, botRaids, rivals }
export function resolveWave(wave, ctx) {
  const { now, cash, incomePerSec, power, hardened } = ctx;
  const { rating } = ratingFor(wave, ctx);
  const damage = clamp((wave.strength - rating) / wave.strength, 0, 1);
  const label = KIND_LABEL[wave.kind];
  const contestMs = CONTEST_MS * (1 - Math.min(0.5, hardened * 0.1));
  const result = { kind: 'repelled', wave, damage, rating, strength: wave.strength, cashDelta: 0, shieldUntil: 0, contest: null, botRaid: null, message: '' };

  if (wave.kind === 'bot') {
    const raider = wave.raider;
    const rng = mulberry32(wave.seed);
    const history = (ctx.botRaids && ctx.botRaids[raider.id]) || [];
    const defense = clamp(rating / wave.strength, 0, 1) * 0.8;
    const { success } = resolveRaid({ attackerPower: raider.power, defenderPower: power, defense, rng });
    const stake = stakeFor(raider.cash);
    const bounty = bountyFor(history, now);
    const s = settleRaid({ success, stake, defenderCash: cash, now, bountyOnAttacker: bounty });
    result.botRaid = { botId: raider.id, success, at: now };
    if (success) {
      result.kind = 'breached';
      result.cashDelta = s.defenderDelta;
      result.shieldUntil = s.defenderShieldUntil;
      result.contest = { businessId: wave.target.id, until: now + contestMs, takeoverAdd: 40 };
      result.message = `${raider.name} (${raider.label}) raided ${wave.target.id.replace(/_/g, ' ')}. You lost $${(-s.defenderDelta).toLocaleString()} and the store is contested. A 15 minute recovery shield is up.`;
    } else {
      result.cashDelta = s.defenderDelta;
      result.message = `You repelled ${raider.name} (${raider.label}). They forfeited their $${stake.toLocaleString()} stake${bounty ? ` plus a $${bounty.toLocaleString()} bounty` : ''} to you.`;
    }
    return result;
  }

  if (damage <= 0) {
    result.message = `${label} were repelled. Defense ${rating.toFixed(1)} beat strength ${wave.strength.toFixed(1)}.`;
    return result;
  }
  const base = Math.min(cash * 0.1, Math.max(25, incomePerSec * 120));
  const loss = Math.round(base * damage);
  result.kind = 'breached';
  result.cashDelta = -loss;
  result.shieldUntil = now + SHIELD_MS;
  const heavy = damage >= 0.25;
  if (heavy) result.contest = { businessId: wave.target.id, until: now + contestMs, takeoverAdd: Math.round(damage * 50) };
  result.message = `${label} broke through. Defense ${rating.toFixed(1)} was below strength ${wave.strength.toFixed(1)}. You lost $${loss.toLocaleString()}${heavy ? ' and the store is contested' : ''}. A 15 minute recovery shield is up.`;
  return result;
}

// --- Store state. A contested store earns less for a while. It is never deleted. ---
export const newStore = () => ({ status: 'ok', contestedUntil: 0, takeover: 0 });

export function applyContest(store, { until, takeoverAdd }) {
  const prev = store || newStore();
  return { status: 'contested', contestedUntil: Math.max(prev.contestedUntil, until), takeover: Math.min(100, prev.takeover + takeoverAdd) };
}

export function storeFactor(store, now) {
  if (!store || store.status !== 'contested' || store.contestedUntil <= now) return 1;
  return store.takeover >= 100 ? 0.25 : 0.5;
}

export function expireContested(stores, now) {
  let changed = false;
  const next = {};
  Object.keys(stores).forEach(id => {
    const s = stores[id];
    if (s.status === 'contested' && s.contestedUntil <= now) { next[id] = newStore(); changed = true; } else next[id] = s;
  });
  return changed ? next : stores;
}

export const reclaimCost = (store, incomePerSec) =>
  Math.max(25, Math.round(incomePerSec * 30 * (1 + ((store && store.takeover) || 0) / 100)));
