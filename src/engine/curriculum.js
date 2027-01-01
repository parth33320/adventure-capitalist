// WEB103 baseline slices for Units 1 to 10, project rubrics and security hardening.
// Original empire-themed prompts. Reference answers live in curriculumSolutions.js (tests/CI only).

export const UNITS = [
  { n: 1, title: 'Building a Web Server', work: 'Lab UnEarthed 1, Project 1 Listicle Pt. 1' },
  { n: 2, title: 'Structuring Web Data', work: 'Lab UnEarthed 2, Project 2 Listicle Pt. 2' },
  { n: 3, title: 'Handling RESTful Requests', work: 'Lab UnEarthed 3, Project 3 Virtual Community Space' },
  { n: 4, title: 'Dynamic Data', work: 'Lab UnEarthed 4, Project 4 DIY Delight' },
  { n: 5, title: 'Data Relationships: Backend', work: 'Lab On the Fly 1, Capstone Milestone 1' },
  { n: 6, title: 'Data Relationships: Frontend', work: 'Lab On the Fly 2, Capstone Milestone 2' },
  { n: 7, title: 'Collaborative Projects', work: 'Capstone Milestone 3' },
  { n: 8, title: 'Authentication', work: 'Lab On the Fly 3, Capstone Milestone 4' },
  { n: 9, title: 'Deployment', work: 'Lab On the Fly 4, Final Milestone' },
  { n: 10, title: 'Demo Day', work: 'Grading, late work, final checklist' },
];

const BUSINESSES = [
  'lemonade_stand', 'newspaper_delivery', 'car_wash', 'pizza_delivery', 'donut_shop',
  'shrimp_boat', 'hockey_team', 'movie_studio', 'bank', 'oil_company',
];

const U = (name, args, expect) => ({ name, kind: 'unit', args, expect });
const R = (name, args, expect) => ({ name, kind: 'regression', args, expect });
const S = (name, args, expect) => ({ name, kind: 'security', args, expect });

let counter = 0;
const mk = s => {
  const i = counter++;
  const template = `function ${s.entry}(${s.args}) {\n${s.pre || ''}  return ____;\n}`;
  const effect = s.fx
    ? s.fx
    : s.sec
    ? { kind: 'security', coverage: 0.05, cost: 0 }
    : { kind: 'multiplier', business: BUSINESSES[i % BUSINESSES.length], factor: 1.5, cost: 0 };
  return {
    origin: 'baseline',
    niche: 'classic',
    hints: [],
    ...s,
    effect,
    steps: [
      { level: 1, kind: 'mc', template, options: s.opts },
      { level: 2, kind: 'free', template },
      { level: 3, kind: 'body', template: `function ${s.entry}(${s.args}) {\n  ____\n}` },
      { level: 4, kind: 'full', template: `// ${s.task}\n` },
    ],
  };
};

export const SPECS = [
  {
    id: 'static_path_safe', title: 'Static Path Guard', unit: 'web103-u1', concept: 'path-traversal', sec: true,
    entry: 'safeStaticPath', args: 'p', pre: '',
    summary: 'Only serve paths inside the public folder.',
    task: "Write safeStaticPath(p): true only for paths that start with '/' and never contain '..'.",
    opts: ["!p.includes('..') && p.startsWith('/')", 'true', "p.startsWith('/')"],
    hints: ['Reject any path with a parent-directory jump.'],
    tests: [
      U('script path is allowed', ['/scripts/a.js'], true),
      R('relative path is rejected', ['scripts'], false),
      S('parent jump is rejected', ['/../secret'], false),
    ],
  },
  {
    id: 'listicle_rubric', title: 'Listicle Rubric Check', unit: 'web103-u1', concept: 'rubric-listicle',
    entry: 'listicleReady', args: 'items',
    pre: '  const rich = items.filter(i => Object.keys(i).length >= 3);\n',
    summary: 'Project 1 needs at least five items with three or more attributes each.',
    task: 'Write listicleReady(items): at least 5 items and every item has 3 or more attributes.',
    opts: ['items.length >= 5 && rich.length === items.length', 'rich.length >= 1', 'items.length >= 5'],
    tests: [
      U('five rich items pass', [[1, 2, 3, 4, 5].map(n => ({ a: n, b: n, c: n }))], true),
      U('four items fail', [[1, 2, 3, 4].map(n => ({ a: n, b: n, c: n }))], false),
      R('a thin item fails', [[{ a: 1, b: 1, c: 1 }, { a: 1, b: 1, c: 1 }, { a: 1, b: 1, c: 1 }, { a: 1, b: 1, c: 1 }, { a: 1 }]], false),
    ],
  },
  {
    id: 'sql_select_audience', title: 'Parameterized Select', unit: 'web103-u2', concept: 'sql-select', sec: true,
    entry: 'selectByAudience', args: 'audience', pre: '',
    summary: 'Read rows for one audience without building SQL from input.',
    task: 'Write selectByAudience(audience) returning { text, values } with a $1 placeholder.',
    opts: ["{ text: 'SELECT * FROM gifts WHERE audience = $1', values: [audience] }",
      "{ text: 'SELECT * FROM gifts WHERE audience = $1', values: ['audience'] }",
      "{ text: 'SELECT * FROM gifts WHERE audience = ' + audience, values: [] }"],
    tests: [
      U('uses a placeholder', ['Gamers'], { text: 'SELECT * FROM gifts WHERE audience = $1', values: ['Gamers'] }),
      S('hostile input stays out of the SQL', ["x' OR 1=1 --"], { text: 'SELECT * FROM gifts WHERE audience = $1', values: ["x' OR 1=1 --"] }),
    ],
  },
  {
    id: 'rest_status', title: 'Success Status Codes', unit: 'web103-u3', concept: 'rest-status',
    entry: 'successStatus', args: 'method', pre: '',
    summary: 'POST creates (201). Reads, updates and deletes return 200.',
    task: 'Write successStatus(method): 201 for POST, otherwise 200.',
    opts: ["method === 'POST' ? 201 : 200", '200', "method === 'GET' ? 201 : 200"],
    tests: [
      U('POST is 201', ['POST'], 201), U('GET is 200', ['GET'], 200),
      R('DELETE is 200', ['DELETE'], 200), R('PATCH is 200', ['PATCH'], 200),
    ],
  },
  {
    id: 'gift_by_id', title: 'Detail Route Lookup', unit: 'web103-u3', concept: 'route-params',
    entry: 'findGift', args: 'gifts, rawId',
    pre: '  const id = parseInt(rawId, 10);\n  const gift = gifts.find(g => g.id === id);\n',
    summary: 'Parse the route param, then answer 200 with the row or 404 when missing.',
    task: 'Write findGift(gifts, rawId) returning { status, body }.',
    opts: ["gift ? { status: 200, body: gift } : { status: 404, body: { error: 'not found' } }",
      '{ status: 200, body: gift }', '{ status: 404, body: gift }'],
    tests: [
      U('known id returns the row', [[{ id: 2, name: 'Lamp' }], '2'], { status: 200, body: { id: 2, name: 'Lamp' } }),
      U('unknown id is 404', [[{ id: 2 }], '99'], { status: 404, body: { error: 'not found' } }),
      R('non-numeric id is 404', [[{ id: 2 }], 'abc'], { status: 404, body: { error: 'not found' } }),
    ],
  },
  {
    id: 'location_events', title: 'Events by Location', unit: 'web103-u3', concept: 'filter-by-param',
    entry: 'eventsForLocation', args: 'events, locationId', pre: '',
    summary: 'Project 3: show only the events for the chosen location.',
    task: 'Write eventsForLocation(events, locationId).',
    opts: ['events.filter(e => e.locationId === locationId)', 'events', 'events.find(e => e.locationId === locationId)'],
    tests: [
      U('keeps matching events', [[{ id: 1, locationId: 1 }, { id: 2, locationId: 2 }, { id: 3, locationId: 1 }], 1], [{ id: 1, locationId: 1 }, { id: 3, locationId: 1 }]),
      R('no match returns an empty list', [[{ id: 1, locationId: 1 }], 9], []),
    ],
  },
  {
    id: 'countdown_label', title: 'Event Countdown', unit: 'web103-u3', concept: 'countdown-stretch',
    entry: 'countdownLabel', args: 'ms',
    pre: "  if (ms <= 0) return 'Event passed';\n  const days = Math.floor(ms / 86400000);\n  const hours = Math.floor((ms % 86400000) / 3600000);\n",
    summary: 'Stretch feature: days and hours until an event, or a passed label.',
    task: "Write countdownLabel(ms) returning like '1d 1h' or 'Event passed'.",
    opts: ["days + 'd ' + hours + 'h'", "days + 'd'", "hours + 'h ' + days + 'd'"],
    tests: [
      U('one day and one hour', [90000000], '1d 1h'), U('under a day', [3600000], '0d 1h'),
      R('zero has passed', [0], 'Event passed'), R('negative has passed', [-5], 'Event passed'),
    ],
  },
  {
    id: 'update_whitelist', title: 'Safe PATCH Columns', unit: 'web103-u4', concept: 'mass-assignment', sec: true,
    entry: 'buildUpdate', args: 'id, fields',
    pre: "  const allowed = ['name', 'audience', 'description'];\n  const keys = Object.keys(fields).filter(k => allowed.includes(k));\n",
    summary: 'Only whitelisted columns may be updated from a request body.',
    task: 'Write buildUpdate(id, fields) returning { text, values } using only allowed columns.',
    opts: ["{ text: 'UPDATE gifts SET ' + keys.map((k, i) => k + ' = $' + (i + 1)).join(', ') + ' WHERE id = $' + (keys.length + 1), values: [...keys.map(k => fields[k]), id] }",
      "{ text: 'UPDATE gifts SET ' + Object.keys(fields).map((k, i) => k + ' = $' + (i + 1)).join(', ') + ' WHERE id = $' + (Object.keys(fields).length + 1), values: [...Object.values(fields), id] }",
      "{ text: 'UPDATE gifts', values: [id] }"],
    tests: [
      U('builds a parameterized update', [7, { name: 'A' }], { text: 'UPDATE gifts SET name = $1 WHERE id = $2', values: ['A', 7] }),
      S('unknown columns are dropped', [7, { name: 'A', is_admin: true }], { text: 'UPDATE gifts SET name = $1 WHERE id = $2', values: ['A', 7] }),
    ],
  },
  {
    id: 'impossible_combo', title: 'Impossible Combos', unit: 'web103-u4', concept: 'combo-validation',
    entry: 'isPossibleCombo', args: 'choice',
    pre: "  const banned = [['convertible', 'roof_rack'], ['sport_tires', 'snow_pack']];\n",
    summary: 'Project 4: reject option sets that cannot exist together.',
    task: 'Write isPossibleCombo(choice): false when a banned pair is chosen.',
    opts: ['!banned.some(([a, b]) => choice.includes(a) && choice.includes(b))', 'true', 'banned.length === 0'],
    tests: [
      U('banned pair is impossible', [['convertible', 'roof_rack']], false),
      U('safe set is possible', [['convertible', 'snow_pack']], true),
      R('pair hidden among extras is still impossible', [['sport_tires', 'x', 'snow_pack']], false),
    ],
  },
  {
    id: 'calc_price', title: 'Live Price Total', unit: 'web103-u4', concept: 'price-calc',
    entry: 'totalPrice', args: 'base, extras', pre: '',
    summary: 'Project 4: total changes as options are picked.',
    task: 'Write totalPrice(base, extras) adding every extra price to the base.',
    opts: ['base + extras.reduce((s, p) => s + p, 0)', 'base + extras.length', 'extras.reduce((s, p) => s + p, 0)'],
    tests: [U('adds extras', [100, [10, 5]], 115), U('no extras', [100, []], 100), R('zero-cost extra', [50, [0]], 50)],
  },
  {
    id: 'trips_for_destination', title: 'Join Table Lookup', unit: 'web103-u5', concept: 'many-to-many',
    entry: 'tripsForDestination', args: 'joins, destinationId', pre: '',
    summary: 'Many-to-many: read trip ids for one destination from the join table.',
    task: 'Write tripsForDestination(joins, destinationId) returning trip ids.',
    opts: ['joins.filter(j => j.destination_id === destinationId).map(j => j.trip_id)',
      'joins.map(j => j.trip_id)', 'joins.filter(j => j.trip_id === destinationId).map(j => j.trip_id)'],
    tests: [
      U('finds trips', [[{ trip_id: 1, destination_id: 5 }, { trip_id: 2, destination_id: 6 }, { trip_id: 3, destination_id: 5 }], 5], [1, 3]),
      R('none found', [[{ trip_id: 1, destination_id: 5 }], 9], []),
    ],
  },
  {
    id: 'delete_cascade', title: 'Cascade Delete', unit: 'web103-u5', concept: 'cascade-delete',
    entry: 'deleteTripCascade', args: 'db, tripId', pre: '',
    summary: 'Remove a trip plus its activities and join rows so nothing is orphaned.',
    task: 'Write deleteTripCascade(db, tripId) returning a new db without the trip or its children.',
    opts: ['{ trips: db.trips.filter(t => t.id !== tripId), activities: db.activities.filter(a => a.trip_id !== tripId), trips_destinations: db.trips_destinations.filter(j => j.trip_id !== tripId) }',
      '{ ...db, trips: db.trips.filter(t => t.id !== tripId) }', 'db'],
    tests: [
      U('removes the trip and its children', [{ trips: [{ id: 1 }, { id: 2 }], activities: [{ trip_id: 1 }, { trip_id: 2 }], trips_destinations: [{ trip_id: 1 }] }, 1],
        { trips: [{ id: 2 }], activities: [{ trip_id: 2 }], trips_destinations: [] }),
      R('unknown trip changes nothing', [{ trips: [{ id: 2 }], activities: [], trips_destinations: [] }, 9], { trips: [{ id: 2 }], activities: [], trips_destinations: [] }),
    ],
  },
  {
    id: 'vote_increment', title: 'Immutable Vote Update', unit: 'web103-u6', concept: 'react-state',
    entry: 'addVote', args: 'activities, id', pre: '',
    summary: 'React state: return a new array and change only the voted activity.',
    task: 'Write addVote(activities, id) without mutating the input.',
    opts: ['activities.map(a => a.id === id ? { ...a, num_votes: a.num_votes + 1 } : a)',
      'activities.map(a => ({ ...a, num_votes: a.num_votes + 1 }))', 'activities.map(a => { if (a.id === id) a.num_votes++; return a; })'],
    tests: [
      U('only the chosen activity gains a vote', [[{ id: 1, num_votes: 0 }, { id: 2, num_votes: 3 }], 2], [{ id: 1, num_votes: 0 }, { id: 2, num_votes: 4 }]),
      { name: 'input array is not mutated', kind: 'regression', makeArgs: () => [[{ id: 1, num_votes: 0 }], 1],
        check: (out, args) => (args[0][0].num_votes === 0 ? true : 'The original state was mutated.') },
    ],
  },
  {
    id: 'filter_budget', title: 'Budget Filter', unit: 'web103-u6', concept: 'filter-state',
    entry: 'filterTrips', args: 'trips, maxBudget', pre: '',
    summary: 'Stretch: keep trips at or under the chosen budget.',
    task: 'Write filterTrips(trips, maxBudget): total_cost at or below maxBudget.',
    opts: ['trips.filter(t => t.total_cost <= maxBudget)', 'trips.filter(t => t.total_cost < maxBudget)', 'trips.filter(t => t.total_cost >= maxBudget)'],
    tests: [
      U('keeps cheap trips', [[{ total_cost: 100 }, { total_cost: 900 }], 500], [{ total_cost: 100 }]),
      R('a trip exactly at budget stays', [[{ total_cost: 500 }], 500], [{ total_cost: 500 }]),
    ],
  },
  {
    id: 'issues_percent', title: 'Milestone Completion', unit: 'web103-u7', concept: 'project-management',
    entry: 'completionPercent', args: 'issues', pre: '  if (!issues.length) return 0;\n',
    summary: 'Share of closed issues, rounded, for the progress report.',
    task: 'Write completionPercent(issues): rounded percent of issues with state closed.',
    opts: ["Math.round(100 * issues.filter(i => i.state === 'closed').length / issues.length)",
      "issues.filter(i => i.state === 'closed').length", '100'],
    tests: [
      U('three of four closed', [[{ state: 'closed' }, { state: 'closed' }, { state: 'closed' }, { state: 'open' }]], 75),
      R('no issues is zero', [[]], 0), R('one of three rounds to 33', [[{ state: 'closed' }, { state: 'open' }, { state: 'open' }]], 33),
    ],
  },
  {
    id: 'milestone1_points', title: 'Milestone 1 Rubric', unit: 'web103-u5', concept: 'rubric-m1',
    entry: 'milestone1Points', args: 'doc', pre: '',
    summary: 'Score the README and stories: 6 features, 10 stories, 1 role, 3 reflections.',
    task: 'Write milestone1Points(doc): 12 + 10 + 1 + 3 when each bar is met.',
    opts: ['(doc.features >= 6 ? 12 : 0) + (doc.stories >= 10 ? 10 : 0) + (doc.roles >= 1 ? 1 : 0) + (doc.reflections === 3 ? 3 : 0)',
      'doc.features * 2', '30'],
    tests: [
      U('everything met', [{ features: 6, stories: 10, roles: 2, reflections: 3 }], 26),
      U('five features misses 12', [{ features: 5, stories: 10, roles: 1, reflections: 3 }], 14),
      R('empty doc scores zero', [{ features: 0, stories: 0, roles: 0, reflections: 0 }], 0),
    ],
  },
  {
    id: 'serialize_user', title: 'Session Without Token', unit: 'web103-u8', concept: 'session-data', sec: true,
    entry: 'serializeUser', args: 'user', pre: '  const { accesstoken, ...safe } = user;\n',
    summary: 'Never carry the OAuth access token into the session.',
    task: 'Write serializeUser(user) returning the user without accesstoken.',
    opts: ['safe', 'user', '{ ...safe, accesstoken: null }'],
    tests: [
      U('keeps profile fields', [{ id: 1, username: 'a', accesstoken: 't' }], { id: 1, username: 'a' }),
      S('token key is gone', [{ id: 1, accesstoken: 't' }], { id: 1 }),
    ],
  },
  {
    id: 'escape_html', title: 'XSS Sanitizer', unit: 'web103-u8', concept: 'xss', sec: true,
    entry: 'escapeHtml', args: 's',
    pre: "  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' };\n",
    summary: 'Escape user text before it reaches the page.',
    task: 'Write escapeHtml(s) escaping & < > and double quotes.',
    opts: ['String(s).replace(/[&<>"]/g, c => map[c])', 'String(s)', "String(s).replace('<', '&lt;')"],
    tests: [
      U('plain text is unchanged', ['hello'], 'hello'),
      S('script tags are neutralized', ['<script>alert(1)</script>'], '&lt;script&gt;alert(1)&lt;/script&gt;'),
      S('quotes are escaped', ['"x"'], '&quot;x&quot;'),
    ],
  },
  {
    id: 'rate_limit', title: 'Rate Limiter', unit: 'web103-u8', concept: 'rate-limit', sec: true,
    entry: 'allowRequest', args: 'history, now, limit, windowMs', pre: '',
    summary: 'Allow a request only when recent hits are under the limit.',
    task: 'Write allowRequest(history, now, limit, windowMs) counting only hits inside the window.',
    opts: ['history.filter(t => now - t < windowMs).length < limit', 'history.length < limit', 'history.filter(t => now - t < windowMs).length <= limit'],
    tests: [
      U('under the limit', [[1, 2], 10, 3, 100], true),
      S('at the limit is blocked', [[1, 2, 3], 10, 3, 100], false),
      R('expired hits do not count', [[1, 2, 3], 500, 3, 100], true),
    ],
  },
  {
    id: 'csrf_check', title: 'CSRF Token Check', unit: 'web103-u8', concept: 'csrf', sec: true,
    entry: 'csrfValid', args: 'sessionToken, bodyToken', pre: '',
    summary: 'A write request must echo the session token.',
    task: 'Write csrfValid(sessionToken, bodyToken): both present and equal.',
    opts: ["typeof sessionToken === 'string' && sessionToken.length > 0 && sessionToken === bodyToken", 'sessionToken === bodyToken', '!!bodyToken'],
    tests: [
      U('matching tokens pass', ['abc', 'abc'], true),
      S('mismatch fails', ['abc', 'xyz'], false),
      S('both missing fails', [undefined, undefined], false),
    ],
  },
  {
    id: 'security_headers', title: 'Security Headers', unit: 'web103-u8', concept: 'helmet', sec: true,
    entry: 'securityHeaders', args: '', pre: '',
    summary: 'Set safe response headers and stop advertising the framework.',
    task: 'Write securityHeaders() returning x-content-type-options nosniff, x-frame-options DENY, referrer-policy no-referrer.',
    opts: ["{ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' }", '{}', "{ 'x-powered-by': 'Express' }"],
    tests: [
      U('has the three headers', [], {
        'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer',
      }),
      { name: 'does not advertise Express', kind: 'security', args: [], check: out => (out['x-powered-by'] ? 'Remove x-powered-by.' : true) },
    ],
  },
  {
    id: 'login_guard', title: 'Protected Route Guard', unit: 'web103-u8', concept: 'route-guard', sec: true,
    entry: 'routeFor', args: 'user', pre: '',
    summary: 'Logged-out visitors see the login page.',
    task: "Write routeFor(user): 'dashboard' when user.id exists, otherwise 'login'.",
    opts: ["user && user.id ? 'dashboard' : 'login'", "'dashboard'", "user ? 'dashboard' : 'login'"],
    tests: [
      U('logged in sees the dashboard', [{ id: 3 }], 'dashboard'),
      S('null user sees login', [null], 'login'),
      S('empty object sees login', [{}], 'login'),
    ],
  },
  {
    id: 'api_url', title: 'Prod API URL', unit: 'web103-u9', concept: 'env-config',
    entry: 'apiUrl', args: 'isProd, serverUrl', pre: '',
    summary: 'Use the deployed server in production and the dev proxy otherwise.',
    task: "Write apiUrl(isProd, serverUrl): serverUrl in production, '/api' in development.",
    opts: ["isProd ? serverUrl : '/api'", 'serverUrl', "isProd ? '/api' : serverUrl"],
    tests: [U('production uses the server', [true, 'https://s.example'], 'https://s.example'), R('dev uses the proxy', [false, 'https://s.example'], '/api')],
  },
  {
    id: 'get_port', title: 'Port From Environment', unit: 'web103-u9', concept: 'env-port',
    entry: 'getPort', args: 'env', pre: '',
    summary: 'Hosts assign the port. Fall back to 3001 locally.',
    task: 'Write getPort(env): numeric env.PORT or 3001.',
    opts: ['Number(env.PORT) || 3001', 'env.PORT', '3001'],
    tests: [U('uses PORT', [{ PORT: '8080' }], 8080), U('defaults to 3001', [{}], 3001), R('garbage falls back', [{ PORT: 'abc' }], 3001)],
  },
  {
    id: 'cors_options', title: 'CORS For Cookies', unit: 'web103-u9', concept: 'cors-credentials', sec: true,
    entry: 'corsOptions', args: 'clientUrl', pre: '',
    summary: 'Allow only your client origin and let cookies through.',
    task: 'Write corsOptions(clientUrl) with origin, credentials true and the five methods.',
    opts: ["{ origin: clientUrl, credentials: true, methods: 'GET,POST,PUT,DELETE,PATCH' }", "{ origin: '*' }", '{ origin: clientUrl }'],
    tests: [
      U('exact options', ['https://c.example'], { origin: 'https://c.example', credentials: true, methods: 'GET,POST,PUT,DELETE,PATCH' }),
      S('never a wildcard', ['https://c.example'], { origin: 'https://c.example', credentials: true, methods: 'GET,POST,PUT,DELETE,PATCH' }),
    ],
  },
  {
    id: 'capstone_points', title: 'Final Milestone Points', unit: 'web103-u10', concept: 'rubric-capstone',
    entry: 'capstonePoints', args: 'done',
    pre: '  const pts = { backend: 5, relationships: 8, rest: 15, reset: 4, redirect: 3, interaction: 3, routes: 4, components: 6, dynamic: 3, deployed: 8 };\n',
    summary: 'Baseline rubric: ten required items worth 59 points.',
    task: 'Write capstonePoints(done): sum the points of finished baseline items; ignore unknown keys.',
    opts: ['done.reduce((s, k) => s + (pts[k] || 0), 0)', 'done.length', 'Object.values(pts).reduce((s, p) => s + p, 0)'],
    tests: [
      U('everything is 59', [['backend', 'relationships', 'rest', 'reset', 'redirect', 'interaction', 'routes', 'components', 'dynamic', 'deployed']], 59),
      U('rest plus deployed', [['rest', 'deployed']], 23),
      R('unknown keys score zero', [['bogus']], 0), R('empty scores zero', [[]], 0),
    ],
  },
  {
    id: 'score_percent', title: 'Percent With Stretch', unit: 'web103-u10', concept: 'grading-math',
    entry: 'scorePercent', args: 'earned, required', pre: '',
    summary: 'Stretch points can push a score past 100 percent.',
    task: 'Write scorePercent(earned, required): rounded percent, 0 when required is 0.',
    opts: ['required > 0 ? Math.round(100 * earned / required) : 0', 'earned / required', 'Math.min(100, Math.round(100 * earned / required))'],
    tests: [U('eight of ten', [8, 10], 80), U('stretch exceeds 100', [12, 10], 120), R('zero required is zero', [5, 0], 0)],
  },
  {
    id: 'within_extension', title: '48-Hour Extension', unit: 'web103-u10', concept: 'late-policy',
    entry: 'withinExtension', args: 'dueMs, submittedMs', pre: '',
    summary: 'Late work counts if it lands within 48 hours of the deadline.',
    task: 'Write withinExtension(dueMs, submittedMs).',
    opts: ['submittedMs <= dueMs + 48 * 3600000', 'submittedMs <= dueMs', 'submittedMs <= dueMs + 48'],
    tests: [
      U('on time', [1000, 1000], true), U('one day late', [0, 24 * 3600000], true),
      R('three days late', [0, 72 * 3600000], false), R('exactly 48 hours', [0, 48 * 3600000], true),
    ],
  },
  {
    id: 'demo_ready', title: 'Demo Day Checklist', unit: 'web103-u10', concept: 'demo-checklist',
    entry: 'demoReady', args: 'app', pre: '',
    summary: 'Deployed, every baseline feature done, and at least two custom features.',
    task: 'Write demoReady(app) using app.deployed, app.baseline and app.customs.',
    opts: ['app.deployed && app.baseline >= 10 && app.customs >= 2', 'app.deployed', 'app.customs >= 2'],
    tests: [
      U('fully ready', [{ deployed: true, baseline: 10, customs: 2 }], true),
      R('not deployed', [{ deployed: false, baseline: 10, customs: 3 }], false),
      R('only one custom feature', [{ deployed: true, baseline: 10, customs: 1 }], false),
    ],
  },
  {
    id: 'automation_timer', title: 'Automation Timer', unit: 'web103-u6', concept: 'cooldown-clamp',
    fx: { kind: 'automation', business: 'lemonade_stand', cost: 0 },
    entry: 'automationCycles', args: 'lastRun, now, intervalMs',
    pre: '  const maxMs = 3600000;\n  const elapsed = Math.min(Math.max(0, now - lastRun), maxMs);\n',
    summary: 'Teach a business to run itself: count finished cycles safely. Installing this unlocks hiring managers.',
    task: 'Write automationCycles(lastRun, now, intervalMs): how many whole cycles finished, using clamped elapsed time.',
    opts: ['intervalMs > 0 ? Math.floor(elapsed / intervalMs) : 0', 'Math.floor((now - lastRun) / intervalMs)', 'Math.round(elapsed / intervalMs)'],
    hints: ['Only count cycles that fully finished.', 'Guard the division when the interval is zero.'],
    tests: [
      U('three full cycles', [0, 10000, 3000], 3),
      U('a partial cycle does not count', [0, 2999, 3000], 0),
      R('a clock that runs backwards counts nothing', [5000, 1000, 3000], 0),
      S('a huge time jump is clamped to one hour', [0, 99999999, 1000], 3600),
      R('a zero interval never divides by zero', [0, 1000, 0], 0),
    ],
  },
];

export const EXTRA_BLUEPRINTS = SPECS.map(mk);
