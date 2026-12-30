import { mulberry32 } from './rng';

// Applies a rolled quarter event. Pure: returns what should happen, the caller commits it.
// ctx: { cash, incomePerSec, security (0..1), diversification (0..1), seed }
export function applyEvent(ctx, eventId) {
  const rng = mulberry32((ctx.seed || 1) + 17);
  const inc = Math.max(0, ctx.incomePerSec);
  switch (eventId) {
    case 'shark_tank': {
      const equityPct = 10 + Math.floor(rng() * 3) * 5;
      const cash = Math.max(200, Math.round(inc * 600 * (equityPct / 10)));
      return { message: `Investors offer $${cash.toLocaleString()} for ${equityPct}% equity.`, offer: { equityPct, cash }, cashDelta: 0 };
    }
    case 'viral_drop': {
      const bonus = Math.round(inc * 120 * (1 + ctx.diversification));
      return { message: `A viral drop pays out $${bonus.toLocaleString()}.`, cashDelta: bonus };
    }
    case 'market_crash': {
      const pct = 0.15 * (1 - 0.5 * ctx.diversification);
      const loss = Math.min(ctx.cash, Math.round(ctx.cash * pct));
      return { message: `Markets fall. You lose $${loss.toLocaleString()} (${Math.round(pct * 100)}% of cash).`, cashDelta: -loss };
    }
    case 'supply_freeze': {
      const loss = Math.min(ctx.cash, Math.round(inc * 60 * (1.5 - ctx.diversification)));
      return { message: `A supply freeze costs $${loss.toLocaleString()}.`, cashDelta: -loss };
    }
    case 'audit': {
      const fine = Math.min(ctx.cash, Math.round(inc * 120 * (1 - ctx.security)));
      return { message: fine ? `An audit fines you $${fine.toLocaleString()}.` : 'An audit finds nothing. Your security coverage paid off.', cashDelta: -fine };
    }
    case 'raid':
      return { message: 'A syndicate raid is incoming.', raid: true, cashDelta: 0 };
    default:
      return { message: 'A quiet quarter. Nothing happens.', cashDelta: 0 };
  }
}

// Distress label: never color alone.
export function debtTier(debt, cash, incomePerSec) {
  const capacity = Math.max(1, cash + incomePerSec * 600);
  const ratio = debt / capacity;
  if (debt <= 0) return { ratio: 0, tier: 'none', label: 'No debt' };
  if (ratio < 0.5) return { ratio, tier: 'manageable', label: 'Manageable' };
  if (ratio < 1) return { ratio, tier: 'strained', label: 'Strained' };
  return { ratio, tier: 'distressed', label: 'Distressed: takeover risk' };
}
