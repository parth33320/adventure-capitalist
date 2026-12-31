// Baseline blueprint cards. Reference solutions live in blueprintSolutions.js and are
// used only by the automated gate (tests and CI), never shown in the UI.

import { EXTRA_BLUEPRINTS } from './curriculum';
import { BRIEFINGS, TRANSFER_BRIEFINGS } from './briefings';
import { MC_NOTES } from './mcNotes';
import { annotateTemplate } from './briefing';

const spy = () => {
  const calls = [];
  const fn = (...a) => { calls.push(a); };
  fn.calls = calls;
  return fn;
};

const slice = cfg => ({ origin: 'baseline', hints: [], ...cfg });

const BASE_BLUEPRINTS = [
  slice({
    id: 'lemonade_profit',
    title: 'Lemonade Profit Route',
    niche: 'lemonade',
    unit: 'web103-u1',
    concept: 'profit-calc',
    entry: 'cupsProfit',
    summary: 'Compute profit for a lemonade shift. Doubles your Lemonade stand income when green.',
    effect: { kind: 'multiplier', business: 'lemonade_stand', factor: 2, cost: 0 },
    hints: [
      'Profit per cup is price minus cost.',
      'Multiply the whole-cup count n by the profit per cup.',
    ],
    steps: [
      {
        level: 1, kind: 'mc',
        template: 'function cupsProfit(cups, price, cost) {\n  const n = Math.max(0, Math.floor(cups));\n  return ____;\n}',
        options: ['n * price', 'n * (price - cost)', 'n * price - cost'],
      },
      {
        level: 2, kind: 'free',
        template: 'function cupsProfit(cups, price, cost) {\n  const n = Math.max(0, Math.floor(cups));\n  return ____;\n}',
      },
      {
        level: 3, kind: 'body',
        template: 'function cupsProfit(cups, price, cost) {\n  ____\n}',
      },
      {
        level: 4, kind: 'full',
        template: '// Write cupsProfit(cups, price, cost). Ignore negative or partial cups.\n',
      },
    ],
    tests: [
      { name: 'ten cups at 2.00 with 0.50 cost', kind: 'unit', args: [10, 2, 0.5], expect: 15 },
      { name: 'zero cups earn nothing', kind: 'unit', args: [0, 2, 0.5], expect: 0 },
      { name: 'negative cups are treated as zero', kind: 'regression', args: [-3, 2, 0.5], expect: 0 },
      { name: 'partial cups are not sold', kind: 'integration', args: [2.7, 2, 0.5], expect: 3 },
    ],
    transfer: {
      ...TRANSFER_BRIEFINGS.lemonade_profit,
      entry: 'standNetProfit',
      template: 'function standNetProfit(bottlesSold, bottlePrice, iceCost) {\n  const n = Math.max(0, Math.floor(bottlesSold));\n  return ____;\n}',
      tests: [
        { name: '4 bottles, price 10, ice 3', kind: 'unit', args: [4, 10, 3], expect: 28 },
        { name: 'negative bottles', kind: 'regression', args: [-1, 10, 3], expect: 0 },
      ],
    },
  }),

  slice({
    id: 'fashion_affixes',
    title: 'Atelier Affix Table',
    niche: 'fashion',
    unit: 'web103-u3',
    concept: 'lookup-safety',
    entry: 'affixCount',
    summary: 'Diablo-style rarity decides how many affixes a garment rolls. Adds passive income.',
    effect: { kind: 'passive', perSec: 2, cost: 40 },
    hints: ['Rare gear rolls 4 affixes.', 'Check the key exists before reading the table.'],
    steps: [
      {
        level: 1, kind: 'mc',
        template: 'function affixCount(rarity) {\n  const table = { common: 0, magic: 2, rare: ____, legendary: 6 };\n  return Object.keys(table).includes(rarity) ? table[rarity] : 0;\n}',
        options: ['1', '4', '9'],
      },
      {
        level: 2, kind: 'free',
        template: 'function affixCount(rarity) {\n  const table = { common: 0, magic: 2, rare: ____, legendary: 6 };\n  return ____ ? table[rarity] : 0;\n}',
      },
      {
        level: 3, kind: 'body',
        template: 'function affixCount(rarity) {\n  ____\n}',
      },
      {
        level: 4, kind: 'full',
        template: '// Write affixCount(rarity): common 0, magic 2, rare 4, legendary 6, unknown 0.\n',
      },
    ],
    tests: [
      { name: 'magic rolls 2', kind: 'unit', args: ['magic'], expect: 2 },
      { name: 'rare rolls 4', kind: 'unit', args: ['rare'], expect: 4 },
      { name: 'legendary rolls 6', kind: 'unit', args: ['legendary'], expect: 6 },
      { name: 'unknown rarity rolls 0', kind: 'regression', args: ['mythic'], expect: 0 },
      { name: 'inherited keys are not rarities', kind: 'security', args: ['toString'], expect: 0 },
    ],
  }),

  slice({
    id: 'express_404',
    title: 'Route Resolver',
    niche: 'classic',
    unit: 'web103-u1',
    concept: 'routing-404',
    entry: 'resolveRoute',
    summary: 'Serve a 404 when no route matches.',
    effect: { kind: 'multiplier', business: 'newspaper_delivery', factor: 2, cost: 0 },
    hints: ['Known routes return 200.', 'Anything else returns 404.'],
    steps: [
      {
        level: 1, kind: 'mc',
        template: "function resolveRoute(path) {\n  const routes = ['/', '/gifts'];\n  return routes.includes(path) ? 200 : ____;\n}",
        options: ['500', '404', '302'],
      },
      {
        level: 2, kind: 'free',
        template: "function resolveRoute(path) {\n  const routes = ['/', '/gifts'];\n  return routes.includes(path) ? 200 : ____;\n}",
      },
      { level: 3, kind: 'body', template: 'function resolveRoute(path) {\n  ____\n}' },
      { level: 4, kind: 'full', template: "// Write resolveRoute(path): 200 for '/' and '/gifts', otherwise 404.\n" },
    ],
    tests: [
      { name: 'root is 200', kind: 'unit', args: ['/'], expect: 200 },
      { name: 'gifts is 200', kind: 'unit', args: ['/gifts'], expect: 200 },
      { name: 'unknown is 404', kind: 'unit', args: ['/nope'], expect: 404 },
      { name: 'empty path is 404', kind: 'regression', args: [''], expect: 404 },
    ],
  }),

  slice({
    id: 'sql_insert',
    title: 'Parameterized Insert',
    niche: 'classic',
    unit: 'web103-u2',
    concept: 'sql-injection',
    entry: 'insertGiftQuery',
    summary: 'Build an INSERT with placeholders so input never becomes SQL.',
    effect: { kind: 'multiplier', business: 'car_wash', factor: 2, cost: 0 },
    hints: ['Use $1 and $2 placeholders.', 'Pass user values in the values array only.'],
    steps: [
      {
        level: 1, kind: 'mc',
        template: "function insertGiftQuery(gift) {\n  return { text: 'INSERT INTO gifts (name, audience) VALUES ($1, $2)', values: [____] };\n}",
        options: ['gift.name, gift.audience', "'name', 'audience'", 'gift'],
      },
      {
        level: 2, kind: 'free',
        template: "function insertGiftQuery(gift) {\n  return { text: 'INSERT INTO gifts (name, audience) VALUES ($1, $2)', values: [____] };\n}",
      },
      { level: 3, kind: 'body', template: 'function insertGiftQuery(gift) {\n  ____\n}' },
      { level: 4, kind: 'full', template: '// Write insertGiftQuery(gift) returning { text, values } with placeholders.\n' },
    ],
    tests: [
      {
        name: 'uses placeholders and ordered values', kind: 'unit',
        args: [{ name: 'Lamp', audience: 'Sungazers' }],
        expect: { text: 'INSERT INTO gifts (name, audience) VALUES ($1, $2)', values: ['Lamp', 'Sungazers'] },
      },
      {
        name: 'hostile input stays out of the SQL text', kind: 'security',
        args: [{ name: "x'); DROP TABLE gifts;--", audience: 'a' }],
        check: out => (out.text.includes('DROP') ? 'Input leaked into SQL text.' : true),
      },
    ],
  }),

  slice({
    id: 'patch_ownership',
    title: 'Ownership Check',
    niche: 'devops',
    unit: 'web103-u8',
    concept: 'authz-ownership',
    entry: 'canModify',
    summary: 'Only owners and admins may PATCH or DELETE. Raises security coverage.',
    effect: { kind: 'security', coverage: 0.25, cost: 0 },
    hints: ['Reject when there is no user.', 'Owners match by id; admins always pass.'],
    steps: [
      {
        level: 1, kind: 'mc',
        template: "function canModify(user, item) {\n  if (!user) return false;\n  return ____;\n}",
        options: ['true', "user.id === item.ownerId || user.role === 'admin'", 'user.id === item.id'],
      },
      {
        level: 2, kind: 'free',
        template: "function canModify(user, item) {\n  if (!user) return false;\n  return ____;\n}",
      },
      { level: 3, kind: 'body', template: 'function canModify(user, item) {\n  ____\n}' },
      { level: 4, kind: 'full', template: '// Write canModify(user, item): owner or admin only, no user means false.\n' },
    ],
    tests: [
      { name: 'owner can modify', kind: 'unit', args: [{ id: 1, role: 'user' }, { ownerId: 1 }], expect: true },
      { name: 'admin can modify', kind: 'unit', args: [{ id: 9, role: 'admin' }, { ownerId: 1 }], expect: true },
      { name: 'other user cannot modify', kind: 'security', args: [{ id: 2, role: 'user' }, { ownerId: 1 }], expect: false },
      { name: 'anonymous cannot modify', kind: 'security', args: [null, { ownerId: 1 }], expect: false },
    ],
  }),

  slice({
    id: 'validate_trip',
    title: 'Validate Before Write',
    niche: 'classic',
    unit: 'web103-u4',
    concept: 'input-validation',
    entry: 'validateTrip',
    summary: 'Reject bad POST bodies before the database sees them.',
    effect: { kind: 'multiplier', business: 'pizza_delivery', factor: 2, cost: 0 },
    hints: ['A title is required.', 'num_days must be a positive integer.'],
    steps: [
      {
        level: 1, kind: 'mc',
        template: "function validateTrip(body) {\n  if (!body || typeof body.title !== 'string' || !body.title.trim()) return false;\n  return ____;\n}",
        options: ['Number.isInteger(body.num_days) && body.num_days > 0', 'true', 'body.num_days'],
      },
      {
        level: 2, kind: 'free',
        template: "function validateTrip(body) {\n  if (!body || typeof body.title !== 'string' || !body.title.trim()) return false;\n  return ____;\n}",
      },
      { level: 3, kind: 'body', template: 'function validateTrip(body) {\n  ____\n}' },
      { level: 4, kind: 'full', template: '// Write validateTrip(body): non-empty title and positive integer num_days.\n' },
    ],
    tests: [
      { name: 'valid body passes', kind: 'unit', args: [{ title: 'Vegas', num_days: 3 }], expect: true },
      { name: 'missing title fails', kind: 'unit', args: [{ num_days: 3 }], expect: false },
      { name: 'zero days fails', kind: 'regression', args: [{ title: 'x', num_days: 0 }], expect: false },
      { name: 'fractional days fail', kind: 'regression', args: [{ title: 'x', num_days: 1.5 }], expect: false },
      { name: 'null body fails', kind: 'security', args: [null], expect: false },
    ],
  }),

  // Lab 8 bugs, taught fixed. Players start Red and repair the code.
  slice({
    id: 'lab8_session_secret',
    title: 'Fix: Hardcoded Session Secret',
    niche: 'devops',
    unit: 'web103-u8',
    concept: 'secrets-config',
    entry: 'getSessionSecret',
    debug: true,
    summary: 'The secret must come from the environment, never from source code.',
    effect: { kind: 'security', coverage: 0.25, cost: 0 },
    hints: ['Read env.SESSION_SECRET.', 'Throw when it is missing instead of falling back.'],
    steps: [{
      level: 3, kind: 'fix',
      template: "function getSessionSecret(env) {\n  return 'codepath';\n}",
    }],
    tests: [
      { name: 'reads the secret from env', kind: 'unit', args: [{ SESSION_SECRET: 'abc123' }], expect: 'abc123' },
      { name: 'no hardcoded fallback', kind: 'security', args: [{ SESSION_SECRET: 'zzz' }], check: out => (out === 'codepath' ? 'Still returns the hardcoded secret.' : true) },
      { name: 'throws when missing', kind: 'security', args: [{}], throws: true },
    ],
  }),

  slice({
    id: 'lab8_login_failed',
    title: 'Fix: Login Failure Payload',
    niche: 'devops',
    unit: 'web103-u8',
    concept: 'auth-responses',
    entry: 'loginFailedPayload',
    debug: true,
    summary: 'A failed login must say success: false with a 401.',
    effect: { kind: 'security', coverage: 0.25, cost: 0 },
    hints: ['success should be false.', 'Use status 401.'],
    steps: [{
      level: 3, kind: 'fix',
      template: "function loginFailedPayload() {\n  return { status: 401, body: { success: true, message: 'failure' } };\n}",
    }],
    tests: [
      { name: 'status is 401', kind: 'unit', args: [], check: out => (out.status === 401 ? true : 'Status must be 401.') },
      { name: 'success is false', kind: 'regression', args: [], check: out => (out.body.success === false ? true : 'success must be false.') },
      { name: 'message says failure', kind: 'unit', args: [], check: out => (out.body.message === 'failure' ? true : 'Keep the failure message.') },
    ],
  }),

  slice({
    id: 'lab8_logout',
    title: 'Fix: Logout Error Variable',
    niche: 'devops',
    unit: 'web103-u8',
    concept: 'callback-errors',
    entry: 'logout',
    debug: true,
    summary: 'The callback parameter is err, but the code reads an undefined error.',
    effect: { kind: 'security', coverage: 0.25, cost: 0 },
    hints: ['Use the callback parameter name.', 'Pass that error to next.'],
    steps: [{
      level: 3, kind: 'fix',
      template: "function logout(req, next) {\n  req.logout(function (err) {\n    if (err) {\n      return next(error);\n    }\n    req.session.destroy(function () {});\n  });\n}",
    }],
    tests: [
      {
        name: 'passes the logout error to next', kind: 'regression',
        makeArgs: () => {
          const boom = new Error('boom');
          const next = spy();
          return [{ logout: cb => cb(boom), session: { destroy: cb => cb() }, boom }, next];
        },
        check: (out, args) => (args[1].calls.length === 1 && args[1].calls[0][0] === args[0].boom ? true : 'next must receive the logout error.'),
      },
      {
        name: 'destroys the session on success', kind: 'unit',
        makeArgs: () => {
          const state = { destroyed: false };
          return [{ logout: cb => cb(null), session: { destroy: cb => { state.destroyed = true; cb(); } }, state }, spy()];
        },
        check: (out, args) => (args[0].state.destroyed ? true : 'Session was not destroyed.'),
      },
    ],
  }),
];

// Every slice carries its prompt, context, glossary and examples.
// Level 1 teaching notes: inline comments on the template, line notes, reasoning steps, and a
// per-option explanation map keyed by the option text. Option notes are shown only after Run tests.
const withNotes = b => {
  const n = MC_NOTES[b.id];
  const out = { ...b };
  if (n) {
    out.steps = b.steps.map(s => (s.kind === 'mc'
      ? {
        ...s,
        template: annotateTemplate(s.template, n.lines),
        lineNotes: n.lines,
        solutionSteps: n.solutionSteps,
        optionNotes: Object.fromEntries(s.options.map((o, i) => [o, n.options[i]])),
      }
      : s));
  }
  const tn = MC_NOTES[`${b.id}:transfer`];
  if (b.transfer && tn) {
    out.transfer = {
      ...b.transfer,
      template: annotateTemplate(b.transfer.template, tn.lines),
      lineNotes: tn.lines,
      solutionSteps: tn.solutionSteps,
    };
  }
  return out;
};

export const BLUEPRINTS = [...BASE_BLUEPRINTS, ...EXTRA_BLUEPRINTS]
  .map(b => withNotes({ ...b, ...BRIEFINGS[b.id] }));

export const getBlueprint = id => BLUEPRINTS.find(b => b.id === id);
