import { clamp } from './rng';

// Anti-bullying rules: active targets only, matched power bracket, stake risk,
// recovery shield after being hit, and bounties on serial raiders.
export const ACTIVE_WINDOW_MS = 10 * 60 * 1000;
export const SHIELD_MS = 15 * 60 * 1000;
export const BOUNTY_WINDOW_MS = 30 * 60 * 1000;
export const BOUNTY_THRESHOLD = 3;

// One bracket per 4x of power.
export const bracketOf = power => Math.floor(Math.log2(Math.max(1, power)) / 2);

export const stakeFor = cash => Math.max(10, Math.floor(cash * 0.1));

// attacker: { power, cash }  defender: { power, lastActive, shieldUntil }
export function canRaid({ attacker, defender, now }) {
  if (now - defender.lastActive > ACTIVE_WINDOW_MS) {
    return { ok: false, reason: 'Target is idle or offline. Only active empires can be raided.' };
  }
  if (defender.shieldUntil > now) {
    const mins = Math.ceil((defender.shieldUntil - now) / 60000);
    return { ok: false, reason: `Target has a recovery shield for ${mins} more minute(s).` };
  }
  if (Math.abs(bracketOf(attacker.power) - bracketOf(defender.power)) > 1) {
    return { ok: false, reason: 'Target is outside your power bracket.' };
  }
  const stake = stakeFor(attacker.cash);
  if (attacker.cash < stake || attacker.cash < 10) {
    return { ok: false, reason: `You need at least $${stake} to cover the stake.` };
  }
  return { ok: true, stake };
}

// defense in 0..1 (from the packet-deflection result or a bot skill).
export function raidOdds(attackerPower, defenderPower, defense = 0) {
  const edge = Math.log2(Math.max(1, attackerPower) / Math.max(1, defenderPower));
  return clamp(0.5 + 0.2 * edge - 0.4 * defense, 0.05, 0.95);
}

export function resolveRaid({ attackerPower, defenderPower, defense = 0, rng }) {
  const p = raidOdds(attackerPower, defenderPower, defense);
  return { success: rng() < p, p };
}

// Money movement. Failed raiders forfeit the stake to the defender.
export function settleRaid({ success, stake, defenderCash, now, bountyOnAttacker = 0 }) {
  if (success) {
    const loot = Math.min(Math.floor(defenderCash * 0.1), stake * 5);
    return { attackerDelta: loot, defenderDelta: -loot, defenderShieldUntil: now + SHIELD_MS, bountyPaid: 0 };
  }
  return { attackerDelta: -stake - 0, defenderDelta: stake + bountyOnAttacker, defenderShieldUntil: 0, bountyPaid: bountyOnAttacker };
}

// history: [{ at, success }] for one raider.
export function bountyFor(history, now) {
  const recent = history.filter(h => h.success && now - h.at <= BOUNTY_WINDOW_MS).length;
  return recent >= BOUNTY_THRESHOLD ? recent * 100 : 0;
}

// Picks a rival that is allowed to hit the player. Returns null when nobody qualifies.
export function pickIncomingRaider({ rivals, player, now, rng }) {
  if (player.shieldUntil > now) return null;
  const eligible = rivals.filter(r =>
    Math.abs(bracketOf(r.power) - bracketOf(player.power)) <= 1 && r.cash >= stakeFor(r.cash));
  if (!eligible.length) return null;
  return eligible[Math.floor(rng() * eligible.length)];
}
