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

const T = (term, meaning) => ({ term, meaning });

// Plain-English briefing for every board. pass/fail run the real checker so the examples can never drift.
export const CAREER_BRIEFS = [
  null,
  {
    goal: 'Pick which tasks to ship this sprint. You want the most value you can fit.',
    rule: 'Pass when total effort is at most the capacity and total value is at least 90% of the best possible value (rounded up).',
    glossary: [
      T('capacity', 'The most effort points the team can finish in one sprint.'),
      T('effort', 'How many points of work a task costs.'),
      T('value', 'How much the task is worth to your empire if it ships.'),
      T('triage', 'Sorting work by what matters most when you cannot do everything.'),
    ],
    pass: { text: 'Login fix + Checkout flow: effort 3 + 5 = 8 (fits), value 5 + 7 = 12.', run: () => checkSprint(['A', 'C']) },
    fail: { text: 'Login fix + Report export + Checkout flow: effort 12 is over the capacity of 8.', run: () => checkSprint(['A', 'B', 'C']) },
  },
  {
    goal: 'Put the work in shipping order so nothing is built before the things it needs.',
    rule: 'Pass when every item appears once and each item comes after all of its dependencies.',
    glossary: [
      T('dependency', 'Something that must be finished first. Each item lists what it needs.'),
      T('release train', 'A planned sequence of work that ships together.'),
      T('sequence', 'The order you click the items in. The number beside each item shows its position.'),
    ],
    pass: { text: 'Database schema, Auth service, REST API, Frontend, Regression suite, Release.', run: () => checkRelease(['db', 'auth', 'api', 'ui', 'tests', 'ship']) },
    fail: { text: 'REST API first: it needs the Database schema and the Auth service.', run: () => checkRelease(['api', 'db', 'auth', 'ui', 'tests', 'ship']) },
  },
  {
    goal: 'Give every project to a team without giving any team more work than it can hold.',
    rule: 'Pass when every project has a team and each team\'s total effort is at most its capacity.',
    glossary: [
      T('roadmap', 'The plan of which team builds which project.'),
      T('capacity', 'The most effort one team can take on.'),
      T('effort', 'The cost of a project in effort points.'),
      T('load', 'The effort already assigned to a team, shown as load/capacity.'),
    ],
    pass: { text: 'Billing to Growth (4/4), Onboarding and Search to Platform (5/5), Push alerts and Audit log to Mobile (5/5).', run: () => checkRoadmap({ p1: 'T2', p2: 'T1', p4: 'T1', p3: 'T3', p5: 'T3' }) },
    fail: { text: 'Every project to Platform: load 14 against a capacity of 5.', run: () => checkRoadmap({ p1: 'T1', p2: 'T1', p3: 'T1', p4: 'T1', p5: 'T1' }) },
  },
  {
    goal: 'Split a budget of 100 across investments to reach the target return without too much risk.',
    rule: 'Pass when the amounts add up to exactly 100, weighted return = sum(amount x return) / 100 is at least 10%, and weighted risk = sum(amount x risk) / 100 is at most 5.',
    glossary: [
      T('return', 'The yearly gain of an investment, as a percent of what you put in.'),
      T('risk', 'A score from 1 (safe) to 10 (very volatile).'),
      T('risk cap', 'The highest weighted risk allowed: 5.'),
      T('weighted', 'Averaged by how much money sits in each investment.'),
      T('allocation', 'How the budget is divided. Each step moves 10.'),
    ],
    pass: { text: 'Index fund 50, Startup stake 30, Bonds 20: return 12.3%, risk 4.1.', run: () => checkCapital({ index: 50, startup: 30, bonds: 20 }) },
    fail: { text: 'Bonds 100: risk is low but the return is only 4%, below the 10% target.', run: () => checkCapital({ bonds: 100 }) },
  },
  {
    goal: 'Ask the board for money in exchange for a share of the company, at a price investors believe.',
    rule: 'Pass when equity is at most 30% and implied valuation = ask / (equity / 100) lands within 25% of the fair valuation of $2,000,000.',
    glossary: [
      T('ask', 'The amount of money you request.'),
      T('equity', 'The percent of the company you give up in return.'),
      T('valuation', 'What the whole company is worth. Here: ask divided by (equity as a fraction).'),
      T('fair valuation', 'The value the board believes: $2,000,000, with a 25% tolerance either way.'),
    ],
    pass: { text: '$400,000 for 20% equity: valuation $2,000,000.', run: () => checkPitch({ ask: 400000, equityPct: 20 }) },
    fail: { text: '$100,000 for 20% equity: valuation $500,000 undersells the company.', run: () => checkPitch({ ask: 100000, equityPct: 20 }) },
  },
];
