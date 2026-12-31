// Reference solutions. Used only by the automated gate (tests and CI). Never import from UI code.
import { EXTRA_SOLUTIONS } from './curriculumSolutions';

const BASE = {
  lemonade_profit: {
    blanks: ['n * (price - cost)'],
    body: 'const n = Math.max(0, Math.floor(cups));\n  return n * (price - cost);',
    transferBlanks: ['n * (bottlePrice - iceCost)'],
  },
  fashion_affixes: {
    blanks: ['4'],
    freeBlanks: ['4', 'Object.keys(table).includes(rarity)'],
    body: 'const table = { common: 0, magic: 2, rare: 4, legendary: 6 };\n  return Object.keys(table).includes(rarity) ? table[rarity] : 0;',
  },
  express_404: {
    blanks: ['404'],
    body: "return ['/', '/gifts'].includes(path) ? 200 : 404;",
  },
  sql_insert: {
    blanks: ['gift.name, gift.audience'],
    body: "return { text: 'INSERT INTO gifts (name, audience) VALUES ($1, $2)', values: [gift.name, gift.audience] };",
  },
  patch_ownership: {
    blanks: ["user.id === item.ownerId || user.role === 'admin'"],
    body: "if (!user) return false;\n  return user.id === item.ownerId || user.role === 'admin';",
  },
  validate_trip: {
    blanks: ['Number.isInteger(body.num_days) && body.num_days > 0'],
    body: "if (!body || typeof body.title !== 'string' || !body.title.trim()) return false;\n  return Number.isInteger(body.num_days) && body.num_days > 0;",
  },
  lab8_session_secret: {
    fixed: "function getSessionSecret(env) {\n  if (!env.SESSION_SECRET) throw new Error('SESSION_SECRET is required');\n  return env.SESSION_SECRET;\n}",
  },
  lab8_login_failed: {
    fixed: "function loginFailedPayload() {\n  return { status: 401, body: { success: false, message: 'failure' } };\n}",
  },
  lab8_logout: {
    fixed: "function logout(req, next) {\n  req.logout(function (err) {\n    if (err) {\n      return next(err);\n    }\n    req.session.destroy(function () {});\n  });\n}",
  },
};

export const SOLUTIONS = { ...BASE, ...EXTRA_SOLUTIONS };
