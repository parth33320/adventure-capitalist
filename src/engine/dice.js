import { mulberry32 } from './rng';

export const EVENTS = [
  { id: 'shark_tank', label: 'Shark Tank investors', base: 2 },
  { id: 'viral_drop', label: 'Viral demand spike', base: 2 },
  { id: 'market_crash', label: 'Market crash', base: 1.5 },
  { id: 'supply_freeze', label: 'Supply-chain freeze', base: 1 },
  { id: 'audit', label: 'Regulatory audit', base: 1 },
  { id: 'raid', label: 'Syndicate raid', base: 1 },
  { id: 'quiet', label: 'Quiet quarter', base: 2.5 },
];

// Transparent odds. Inputs are 0..1: debt ratio, security coverage, diversification.
export function quarterOdds({ debt = 0, security = 0.5, diversification = 0.5 }) {
  const w = {};
  EVENTS.forEach(e => { w[e.id] = e.base; });
  w.market_crash += debt * 2;
  w.audit += (1 - security) * 2;
  w.raid += (1 - security) * 1.5;
  w.supply_freeze += (1 - diversification) * 1.5;
  w.viral_drop += diversification * 1.5;
  w.shark_tank += diversification;
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  return EVENTS.map(e => ({ ...e, weight: w[e.id], probability: w[e.id] / total }));
}

export function rollQuarter(inputs, seed) {
  const rng = mulberry32(seed);
  const odds = quarterOdds(inputs);
  const r = rng();
  let acc = 0;
  for (const o of odds) {
    acc += o.probability;
    if (r < acc) return { event: o, odds, roll: r };
  }
  return { event: odds[odds.length - 1], odds, roll: r };
}

// Shark Tank: trade equity for cash. Returns new state or null if invalid. Atomic.
export function sharkTankDeal(state, { equityPct, cash }) {
  if (equityPct <= 0 || equityPct > 49 || cash <= 0) return null;
  if (state.equityOwned - equityPct < 51) return null;
  return {
    ...state,
    cash: state.cash + cash,
    equityOwned: state.equityOwned - equityPct,
  };
}

export function borrow(state, amount, rate = 0.05) {
  const limit = Math.max(0, state.cash * 2 + state.incomePerSec * 600) - state.debt;
  if (amount <= 0 || amount > limit) return null;
  return { ...state, cash: state.cash + amount, debt: state.debt + amount, rate };
}

export function accrueInterest(state, seconds) {
  const interest = state.debt * state.rate * (seconds / 3600);
  return { ...state, debt: state.debt + interest };
}
