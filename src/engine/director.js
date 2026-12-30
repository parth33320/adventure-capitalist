// Local, deterministic-first Game Director. No network calls, no LLM.
// Action tiers: 'read' (telemetry), 'write' (local nudge or mercy drop), 'commit' (economy clamp).
import { clamp } from './rng';

export const MERCY_CAPS = { cratesPerDay: 3, eloCreditOnStepDown: 0.5 };
export const MIN_PAYBACK_SECONDS = 5;
export const MAX_INCOME_MULTIPLIER = 25;

export const emptyMemory = () => ({
  failStreak: {},
  cratesToday: 0,
  trace: [],
  rules: [],
  checkpoints: [],
});

export function recordResult(memory, conceptId, pass) {
  const streak = pass ? 0 : (memory.failStreak[conceptId] || 0) + 1;
  return { ...memory, failStreak: { ...memory.failStreak, [conceptId]: streak } };
}

// RE4-style rubberbanding: capped, local, and never farmable for rank credit.
export function mercyFor(memory, conceptId, hints = []) {
  const streak = memory.failStreak[conceptId] || 0;
  if (streak >= 3) {
    const crateAllowed = memory.cratesToday < MERCY_CAPS.cratesPerDay;
    return {
      tier: 'write',
      kind: 'stepdown',
      offerStepDown: true,
      hint: hints[Math.min(hints.length - 1, streak - 2)] || null,
      crate: crateAllowed ? { cash: 'relief', durationSec: 60 } : null,
      creditMultiplier: MERCY_CAPS.eloCreditOnStepDown,
    };
  }
  if (streak === 2) {
    return { tier: 'write', kind: 'hint', hint: hints[0] || null, crate: null, creditMultiplier: 1 };
  }
  return { tier: 'read', kind: 'none', hint: null, crate: null, creditMultiplier: 1 };
}

export function consumeCrate(memory) {
  return { ...memory, cratesToday: memory.cratesToday + 1 };
}

// Anti-arbitrage clamp for any feature (player-coded or blueprint).
// proposal: { cost, incomePerSec, id }
export function clampEconomy(proposal, baselineIncomePerSec = 1) {
  const reasons = [];
  let income = proposal.incomePerSec;
  if (!Number.isFinite(income) || income < 0) {
    return { ...proposal, incomePerSec: 0, clamped: true, reasons: ['Income was not a valid number.'] };
  }
  const ceiling = baselineIncomePerSec * MAX_INCOME_MULTIPLIER;
  if (income > ceiling) {
    income = ceiling;
    reasons.push(`Income capped at ${MAX_INCOME_MULTIPLIER}x the baseline.`);
  }
  if (proposal.cost > 0 && proposal.cost / Math.max(income, 1e-9) < MIN_PAYBACK_SECONDS) {
    income = proposal.cost / MIN_PAYBACK_SECONDS;
    reasons.push(`Payback must take at least ${MIN_PAYBACK_SECONDS} seconds.`);
  }
  if (proposal.cost === 0 && income > baselineIncomePerSec) {
    income = baselineIncomePerSec;
    reasons.push('Free features cannot beat the baseline income.');
  }
  return { ...proposal, incomePerSec: income, clamped: reasons.length > 0, reasons };
}

// Continual learning: mistake -> rule -> rerun -> prune.
export function learnRule(memory, mistake, rule) {
  const entry = { at: memory.trace.length, mistake, rule };
  return {
    ...memory,
    rules: [...memory.rules, rule],
    trace: [...memory.trace, { type: 'learn', ...entry }],
  };
}

// Prune rules that did not change any outcome on rerun.
export function pruneRules(memory, usefulRuleIds) {
  const keep = memory.rules.filter(r => usefulRuleIds.includes(r.id));
  return {
    ...memory,
    rules: keep,
    trace: [...memory.trace, { type: 'prune', before: memory.rules.length, after: keep.length }],
  };
}

export function checkpoint(memory, snapshot) {
  const cp = { id: memory.checkpoints.length + 1, snapshot: JSON.parse(JSON.stringify(snapshot)) };
  return { ...memory, checkpoints: [...memory.checkpoints, cp].slice(-5) };
}

export function rollback(memory) {
  const cp = memory.checkpoints[memory.checkpoints.length - 1];
  return cp ? cp.snapshot : null;
}

export function logTrace(memory, tier, message) {
  return { ...memory, trace: [...memory.trace, { type: 'trace', tier, message }].slice(-200) };
}

// Replay / speedhack check: reject time deltas that run ahead of what a real clock allows.
export function clampElapsed(lastTickMs, nowMs, maxStepMs = 5 * 60 * 1000) {
  const raw = nowMs - lastTickMs;
  if (raw < 0) return 0;
  return clamp(raw, 0, maxStepMs);
}

// Co-Founder nudge priority: baseline slices, approved drops, housekeeping, pitches.
export function nextNudge({ unbuiltBaseline = [], approvedDrops = [], debtRatio = 0, securityCoverage = 1 }) {
  if (unbuiltBaseline.length) {
    return { kind: 'baseline', id: unbuiltBaseline[0], text: 'Wire up your next build slot to keep income growing.' };
  }
  if (approvedDrops.length) {
    return { kind: 'drop', id: approvedDrops[0], text: 'A new blueprint is ready to build.' };
  }
  if (debtRatio > 0.5) {
    return { kind: 'housekeeping', id: 'debt', text: 'Debt interest is draining income. Consider paying it down.' };
  }
  if (securityCoverage < 0.5) {
    return { kind: 'housekeeping', id: 'security', text: 'Security test coverage is low. Add a security slice.' };
  }
  return { kind: 'none', id: null, text: '' };
}
