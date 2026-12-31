// Reference answers for curriculum.js. Used only by tests and CI. Never import from UI code.
import { SPECS } from './curriculum';

const ANSWERS = {
  static_path_safe: "!p.includes('..') && p.startsWith('/')",
  listicle_rubric: 'items.length >= 5 && rich.length === items.length',
  sql_select_audience: "{ text: 'SELECT * FROM gifts WHERE audience = $1', values: [audience] }",
  rest_status: "method === 'POST' ? 201 : 200",
  gift_by_id: "gift ? { status: 200, body: gift } : { status: 404, body: { error: 'not found' } }",
  location_events: 'events.filter(e => e.locationId === locationId)',
  countdown_label: "days + 'd ' + hours + 'h'",
  update_whitelist: "{ text: 'UPDATE gifts SET ' + keys.map((k, i) => k + ' = $' + (i + 1)).join(', ') + ' WHERE id = $' + (keys.length + 1), values: [...keys.map(k => fields[k]), id] }",
  impossible_combo: '!banned.some(([a, b]) => choice.includes(a) && choice.includes(b))',
  calc_price: 'base + extras.reduce((s, p) => s + p, 0)',
  trips_for_destination: 'joins.filter(j => j.destination_id === destinationId).map(j => j.trip_id)',
  delete_cascade: '{ trips: db.trips.filter(t => t.id !== tripId), activities: db.activities.filter(a => a.trip_id !== tripId), trips_destinations: db.trips_destinations.filter(j => j.trip_id !== tripId) }',
  vote_increment: 'activities.map(a => a.id === id ? { ...a, num_votes: a.num_votes + 1 } : a)',
  filter_budget: 'trips.filter(t => t.total_cost <= maxBudget)',
  issues_percent: "Math.round(100 * issues.filter(i => i.state === 'closed').length / issues.length)",
  milestone1_points: '(doc.features >= 6 ? 12 : 0) + (doc.stories >= 10 ? 10 : 0) + (doc.roles >= 1 ? 1 : 0) + (doc.reflections === 3 ? 3 : 0)',
  serialize_user: 'safe',
  escape_html: 'String(s).replace(/[&<>"]/g, c => map[c])',
  rate_limit: 'history.filter(t => now - t < windowMs).length < limit',
  csrf_check: "typeof sessionToken === 'string' && sessionToken.length > 0 && sessionToken === bodyToken",
  security_headers: "{ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' }",
  login_guard: "user && user.id ? 'dashboard' : 'login'",
  api_url: "isProd ? serverUrl : '/api'",
  get_port: 'Number(env.PORT) || 3001',
  cors_options: "{ origin: clientUrl, credentials: true, methods: 'GET,POST,PUT,DELETE,PATCH' }",
  capstone_points: 'done.reduce((s, k) => s + (pts[k] || 0), 0)',
  score_percent: 'required > 0 ? Math.round(100 * earned / required) : 0',
  within_extension: 'submittedMs <= dueMs + 48 * 3600000',
  demo_ready: 'app.deployed && app.baseline >= 10 && app.customs >= 2',
  automation_timer: 'intervalMs > 0 ? Math.floor(elapsed / intervalMs) : 0',
};

export const EXTRA_SOLUTIONS = {};
SPECS.forEach(s => {
  const answer = ANSWERS[s.id];
  EXTRA_SOLUTIONS[s.id] = {
    blanks: [answer],
    body: `${(s.pre || '').trimStart()}  return ${answer};`,
  };
});
