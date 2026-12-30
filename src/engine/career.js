// Engineer to CEO ladder. Each rank unlocks through a short hands-on board, not an essay quiz.
export const RANKS = ['Engineer', 'Project Manager', 'Release Train Engineer', 'Program Manager', 'Portfolio Manager', 'CEO'];

// Passive empire-wide perk: +10% business income per rank above Engineer.
export const rankPerk = rank => 1 + 0.1 * rank;

// 1. Sprint triage (Project Manager): pick tasks that fit capacity and maximize value.
export const SPRINT = {
  capacity: 8,
  tasks: [
    { id: 'A', name: 'Login fix', value: 5, effort: 3 },
    { id: 'B', name: 'Report export', value: 4, effort: 4 },
    { id: 'C', name: 'Checkout flow', value: 7, effort: 5 },
    { id: 'D', name: 'Typo sweep', value: 2, effort: 1 },
    { id: 'E', name: 'Search filter', value: 6, effort: 4 },
  ],
};

export function bestSprintValue({ capacity, tasks }) {
  let best = 0;
  for (let mask = 0; mask < 1 << tasks.length; mask++) {
    let v = 0; let e = 0;
    tasks.forEach((t, i) => { if (mask & (1 << i)) { v += t.value; e += t.effort; } });
    if (e <= capacity && v > best) best = v;
  }
  return best;
}

export function checkSprint(picks, board = SPRINT) {
  const chosen = board.tasks.filter(t => picks.includes(t.id));
  const effort = chosen.reduce((s, t) => s + t.effort, 0);
  const value = chosen.reduce((s, t) => s + t.value, 0);
  const best = bestSprintValue(board);
  if (effort > board.capacity) return { pass: false, message: `Over capacity: ${effort} of ${board.capacity}.`, value, best };
  if (value < Math.ceil(best * 0.9)) return { pass: false, message: `Value ${value} is too low. Aim for at least ${Math.ceil(best * 0.9)}.`, value, best };
  return { pass: true, message: `Shipped value ${value} of a possible ${best}.`, value, best };
}

// 2. Release sequencing (RTE): order work so dependencies come first.
export const RELEASE = {
  items: [
    { id: 'db', name: 'Database schema', deps: [] },
    { id: 'auth', name: 'Auth service', deps: ['db'] },
    { id: 'api', name: 'REST API', deps: ['db', 'auth'] },
    { id: 'ui', name: 'Frontend', deps: ['api'] },
    { id: 'tests', name: 'Regression suite', deps: ['api', 'ui'] },
    { id: 'ship', name: 'Release', deps: ['tests'] },
  ],
};

export function checkRelease(order, board = RELEASE) {
  if (order.length !== board.items.length) return { pass: false, message: `Sequence all ${board.items.length} items.` };
  const seen = new Set();
  for (const id of order) {
    const item = board.items.find(i => i.id === id);
    if (!item || seen.has(id)) return { pass: false, message: 'Each item must appear exactly once.' };
    const missing = item.deps.find(d => !seen.has(d));
    if (missing) return { pass: false, message: `${item.name} needs ${missing} first.` };
    seen.add(id);
  }
  return { pass: true, message: 'Release train is in a valid order.' };
}

// 3. Roadmap balancing (Program Manager): assign projects to teams without overloading anyone.
export const ROADMAP = {
  teams: [{ id: 'T1', name: 'Platform', capacity: 5 }, { id: 'T2', name: 'Growth', capacity: 4 }, { id: 'T3', name: 'Mobile', capacity: 5 }],
  projects: [{ id: 'p1', name: 'Billing', effort: 4 }, { id: 'p2', name: 'Onboarding', effort: 3 }, { id: 'p3', name: 'Push alerts', effort: 3 }, { id: 'p4', name: 'Search', effort: 2 }, { id: 'p5', name: 'Audit log', effort: 2 }],
};

export function checkRoadmap(assign, board = ROADMAP) {
  const load = {};
  board.teams.forEach(t => { load[t.id] = 0; });
  for (const p of board.projects) {
    const team = assign[p.id];
    if (!team || !(team in load)) return { pass: false, message: `Assign ${p.name} to a team.`, load };
    load[team] += p.effort;
  }
  const over = board.teams.find(t => load[t.id] > t.capacity);
  if (over) return { pass: false, message: `${over.name} is over capacity (${load[over.id]}/${over.capacity}).`, load };
  return { pass: true, message: 'Every team is within capacity.', load };
}

// 4. Capital allocation (Portfolio Manager): hit the return target under a risk cap.
export const CAPITAL = {
  budget: 100, minReturn: 0.1, maxRisk: 5,
  options: [
    { id: 'bonds', name: 'Bonds', ret: 0.04, risk: 1 },
    { id: 'index', name: 'Index fund', ret: 0.08, risk: 3 },
    { id: 'startup', name: 'Startup stake', ret: 0.25, risk: 8 },
    { id: 'crypto', name: 'Speculative coin', ret: 0.4, risk: 10 },
  ],
};

export function checkCapital(alloc, board = CAPITAL) {
  const total = board.options.reduce((s, o) => s + (alloc[o.id] || 0), 0);
  if (total !== board.budget) return { pass: false, message: `Allocate exactly ${board.budget} (now ${total}).` };
  const ret = board.options.reduce((s, o) => s + (alloc[o.id] || 0) * o.ret, 0) / board.budget;
  const risk = board.options.reduce((s, o) => s + (alloc[o.id] || 0) * o.risk, 0) / board.budget;
  if (risk > board.maxRisk) return { pass: false, message: `Risk ${risk.toFixed(1)} is above the cap of ${board.maxRisk}.`, ret, risk };
  if (ret < board.minReturn) return { pass: false, message: `Return ${(ret * 100).toFixed(1)}% is below ${board.minReturn * 100}%.`, ret, risk };
  return { pass: true, message: `Return ${(ret * 100).toFixed(1)}% at risk ${risk.toFixed(1)}.`, ret, risk };
}

// 5. Board pitch (CEO): ask and equity must imply a fair valuation without selling the company.
export const PITCH = { fairValuation: 2000000, tolerance: 0.25, maxEquity: 30 };

export function checkPitch({ ask, equityPct }, board = PITCH) {
  if (equityPct <= 0 || ask <= 0) return { pass: false, message: 'Set an ask and an equity share.' };
  if (equityPct > board.maxEquity) return { pass: false, message: `The board will not sell more than ${board.maxEquity}% equity.` };
  const valuation = ask / (equityPct / 100);
  const lo = board.fairValuation * (1 - board.tolerance);
  const hi = board.fairValuation * (1 + board.tolerance);
  if (valuation < lo) return { pass: false, message: `Implied valuation $${Math.round(valuation).toLocaleString()} undersells the company.`, valuation };
  if (valuation > hi) return { pass: false, message: `Implied valuation $${Math.round(valuation).toLocaleString()} is too rich. Investors walk.`, valuation };
  return { pass: true, message: `Deal accepted at a $${Math.round(valuation).toLocaleString()} valuation.`, valuation };
}

export const CHALLENGES = [
  null,
  { rank: 1, title: 'Sprint triage', goal: 'Pick tasks that fit capacity and keep value high.' },
  { rank: 2, title: 'Release sequencing', goal: 'Order the work so every dependency ships first.' },
  { rank: 3, title: 'Roadmap balancing', goal: 'Assign every project to a team without overloading it.' },
  { rank: 4, title: 'Capital allocation', goal: 'Reach the return target under the risk cap.' },
  { rank: 5, title: 'Board pitch', goal: 'Set an ask and equity that match a fair valuation.' },
];
