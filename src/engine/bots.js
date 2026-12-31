import { mulberry32, gaussian, clamp } from './rng';

// Rival bots obey the same costs and cooldowns as the player.
// Skill follows a bell curve (mean 0.5, sd 0.15). Trailing bots gamble more; leaders shield sooner.

export function createBots(count, seed) {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, (_, i) => ({
    id: `bot-${i + 1}`,
    skill: clamp(0.5 + 0.15 * gaussian(rng), 0.05, 0.95),
    cash: 0,
    incomePerSec: 1,
    owned: {},
    shielded: false,
    shieldUntil: 0,
    rng: mulberry32(seed * 31 + i + 1),
  }));
}

const payback = o => o.cost / o.income;

// options: [{ id, cost, income }] taken from the same catalogue the player sees.
export function botStep(bot, options, ctx) {
  const { now, medianIncome } = ctx;
  const trailing = bot.incomePerSec < medianIncome;
  const gambleChance = trailing ? 0.25 * (1 - bot.skill) : 0.05 * (1 - bot.skill);
  const affordable = options.filter(o => o.cost <= bot.cash);
  let next = { ...bot, shielded: bot.shieldUntil > now };

  if (affordable.length) {
    const sorted = [...affordable].sort((a, b) => payback(a) - payback(b));
    // Higher skill picks the best payback more often.
    const pickBest = bot.rng() < bot.skill;
    const choice = pickBest ? sorted[0] : sorted[Math.floor(bot.rng() * sorted.length)];
    next = {
      ...next,
      cash: next.cash - choice.cost,
      incomePerSec: next.incomePerSec + choice.income,
      owned: { ...next.owned, [choice.id]: (next.owned[choice.id] || 0) + 1 },
    };
  }

  // Gamble: costs a stake up front, same as anyone, can win or lose it.
  if (bot.rng() < gambleChance && next.cash > 0) {
    const stake = next.cash * 0.2;
    const win = bot.rng() < 0.45;
    next = { ...next, cash: next.cash + (win ? stake : -stake) };
  }

  // Leaders shield sooner.
  const leading = next.incomePerSec > medianIncome * 1.3;
  if (leading && !next.shielded && bot.rng() < 0.2 + 0.4 * bot.skill) {
    next = { ...next, shielded: true, shieldUntil: now + 60 };
  }
  return next;
}

export function tickBot(bot, seconds) {
  return { ...bot, cash: bot.cash + bot.incomePerSec * seconds };
}

// How eager a rival is to attack on its own. Trailing rivals gamble more, strong ones raid less.
// Used by the wave planner so bot raids happen autonomously, still under the anti-bullying rules.
export function raidAppetite(rival, medianPower) {
  const trailing = rival.power < medianPower;
  const base = trailing ? 0.15 + 0.25 * (1 - rival.skill) : 0.05 + 0.1 * (1 - rival.skill);
  return clamp(base, 0, 0.5);
}
