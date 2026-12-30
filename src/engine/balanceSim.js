import { createBots, botStep, tickBot } from './bots';
import { clampEconomy, MIN_PAYBACK_SECONDS } from './director';

// Offline simulation: run bots against a catalogue plus one candidate feature
// and flag runaway income or instant-payback exploits before a human reviews it.
export function simulate({ catalogue, candidate, bots = 20, seconds = 3600, seed = 7 }) {
  const withCandidate = candidate ? [...catalogue, candidate] : catalogue;
  const run = options => {
    let pop = createBots(bots, seed);
    for (let t = 1; t <= seconds; t++) {
      pop = pop.map(b => tickBot(b, 1));
      if (t % 5 === 0) {
        const sorted = pop.map(b => b.incomePerSec).sort((a, b) => a - b);
        const medianIncome = sorted[Math.floor(sorted.length / 2)];
        pop = pop.map(b => botStep(b, options, { now: t, medianIncome }));
      }
    }
    const incomes = pop.map(b => b.incomePerSec).sort((a, b) => a - b);
    return { median: incomes[Math.floor(incomes.length / 2)], max: incomes[incomes.length - 1] };
  };
  const base = run(catalogue);
  const test = candidate ? run(withCandidate) : base;
  const ratio = base.median ? test.median / base.median : 1;
  const flags = [];
  if (ratio > 3) flags.push(`Median income grows ${ratio.toFixed(1)}x with this feature (runaway).`);
  if (candidate && candidate.cost / candidate.income < MIN_PAYBACK_SECONDS) {
    flags.push('Payback is shorter than the minimum.');
  }
  if (candidate) {
    const clamp = clampEconomy({ cost: candidate.cost, incomePerSec: candidate.income }, 1);
    if (clamp.clamped) flags.push(...clamp.reasons);
  }
  return { base, test, ratio, flags, pass: flags.length === 0 };
}
