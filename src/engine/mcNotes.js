// Level 1 teaching notes for every multiple-choice slice.
// lines: one note per scaffolded code line. `comment` becomes an inline // comment (never reveals the answer).
// solutionSteps: conceptual reasoning, no answer code.
// options: one note per choice, in the same order as step.options. Shown only after Run tests.
// Numbers in the option notes come from the real test failures.

const L = (line, comment, concept, explanation, greenExample, redExample) => (
  { line, comment, concept, explanation, greenExample, redExample }
);

export const MC_NOTES = {
  lemonade_profit: {
    solutionSteps: [
      'Clean the input: turn cups into a whole number of cups that is never below zero.',
      'Work out what a single cup earns after paying for what it cost to make.',
      'Scale that single-cup result by the number of whole cups, and return it.',
    ],
    lines: [
      L('function cupsProfit(cups, price, cost) {', 'inputs: cups tried, price per cup, cost per cup', 'Function signature and inputs',
        'cupsProfit takes three numbers: how many cups you try to sell, the price of one cup, and what one cup costs to make. It hands back the total profit.',
        'cupsProfit(10, 2, 0.5) means cups = 10, price = 2, cost = 0.5.',
        'cupsProfit(10, 2) leaves cost undefined, and any math with undefined becomes NaN.'),
      L('const n = Math.max(0, Math.floor(cups));', 'n = whole cups sold, never negative', 'Rounding down and clamping to zero',
        'Math.floor(cups) drops any leftover partial cup, because you cannot sell half a cup. Then Math.max(0, ...) replaces any negative number with 0 so bad input never turns into negative sales.',
        'cups = 2.7: Math.floor(2.7) = 2, then Math.max(0, 2) = 2 whole cups. cups = -3: Math.floor(-3) = -3, then Math.max(0, -3) = 0.',
        'Without Math.floor, 2.7 counts as 2.7 cups and 2.7 * 1.50 = 4.05 instead of 3. Without Math.max, -3 gives -3 * 1.50 = -4.50 instead of 0.'),
      L('return ____;', 'the profit handed back to the caller', 'The return value',
        'The function must return the total profit for the shift as one number. Decide what one cup earns, then use n so the result respects the cleaned cup count.',
        'With 10 cups at $2.00 and $0.50 cost the tests expect 15.',
        'A result of 20 or 19.5 for those same inputs means the cost was ignored or counted only once.'),
    ],
    options: [
      'RED. Forgets to subtract the ingredient cost. For 10 cups at $2.00 with $0.50 cost it gives 20 instead of 15, and 2.7 cups gives 4 instead of 3 (n is 2, 2 * 2 = 4).',
      'GREEN. The parentheses work out profit per cup first (2 - 0.5 = 1.5), then multiply by whole cups: 10 * 1.5 = 15, 0 * 1.5 = 0, and 2 whole cups * 1.5 = 3.',
      'RED. Operator precedence multiplies n * price first, then subtracts cost only once instead of once per cup. For 10 cups: 10 * 2 - 0.5 = 19.5 instead of 15. For 0 cups: 0 - 0.5 = -0.5 instead of 0.',
    ],
  },

  fashion_affixes: {
    solutionSteps: [
      'Decide how many affixes each rarity should roll: more for rarer garments.',
      'Fill the missing table entry so rare sits between magic and legendary.',
      'Notice the lookup line only trusts keys that really exist in the table.',
    ],
    lines: [
      L('function affixCount(rarity) {', 'input: the rarity name', 'Function signature and inputs',
        'affixCount takes one text value, the rarity tier, and returns how many bonus stats that tier rolls.',
        "affixCount('magic') receives rarity = 'magic'.",
        'affixCount() with no argument gives rarity = undefined, which is not a real tier.'),
      L('const table = { common: 0, magic: 2, rare: ____, legendary: 6 };', 'rarity to affix-count lookup', 'Lookup table (object literal)',
        'An object maps each rarity name to a number. Tiers climb: common has none, magic has 2, legendary has 6, and rare belongs between magic and legendary.',
        'The numbers rise with rarity: 0, 2, ?, 6.',
        'A rare entry below 2 or above 6 breaks the idea that rarer gear rolls more.'),
      L('return Object.keys(table).includes(rarity) ? table[rarity] : 0;', 'only trust names that are really in the table', 'Safe lookup with Object.keys().includes()',
        'Object.keys(table) lists only the table\'s own names. includes(rarity) checks the name is one of them, so inherited properties like toString and unknown tiers fall back to 0.',
        "rarity = 'mythic' is not in the list, so 0 is returned. rarity = 'toString' is not an own key either, so also 0.",
        "A plain table[rarity] with 'toString' returns a built-in function instead of 0."),
    ],
    options: [
      'RED. A rare garment would roll 1 affix, fewer than magic (2). The test "rare rolls 4" gets 1.',
      'GREEN. 4 sits between magic (2) and legendary (6), so rare rolls 4 and the "rare rolls 4" test passes.',
      'RED. 9 is more than legendary (6), so rare would beat the top tier. The test "rare rolls 4" gets 9.',
    ],
  },

  express_404: {
    solutionSteps: [
      'List the paths your server really has.',
      'If the requested path is on that list, answer with the OK code.',
      'Otherwise answer with the status that means "not found".',
    ],
    lines: [
      L('function resolveRoute(path) {', 'input: the requested path', 'Function signature and inputs',
        'resolveRoute takes the path from the web address and returns an HTTP status number.',
        "resolveRoute('/gifts') receives path = '/gifts'.",
        'resolveRoute() leaves path undefined, which matches nothing.'),
      L("const routes = ['/', '/gifts'];", 'the pages that exist', 'Array of known routes',
        'An array holds every path the server can answer. Anything not in it has no page.',
        "'/gifts' is in the list, so it exists.",
        "'/Gifts' (capital G) is not in the list, so it does not exist."),
      L("return routes.includes(path) ? 200 : ____;", 'status for known and unknown paths', 'Ternary with Array.includes()',
        'routes.includes(path) is true or false. The ? : operator picks the first value when true and the second when false. The blank is the status for the false case.',
        "'/gifts' is included, so 200 is returned.",
        "'/nope' is not included, so the value after the colon is returned and the tests expect the not-found status."),
    ],
    options: [
      'RED. 500 means the server crashed, not that a page is missing. "unknown is 404" gets 500, and so does the empty path.',
      'GREEN. 404 is the standard "not found" status. /nope and the empty path both fall to this branch and return 404.',
      'RED. 302 is a redirect, which sends the browser somewhere else. "unknown is 404" gets 302.',
    ],
  },

  sql_insert: {
    solutionSteps: [
      'Keep the SQL sentence fixed, with numbered markers where values go.',
      'Put the real values in a separate list, in the same order as the markers.',
      'Pull each value from the gift object instead of typing literal text.',
    ],
    lines: [
      L('function insertGiftQuery(gift) {', 'input: one gift object from a form', 'Function signature and inputs',
        'insertGiftQuery takes a gift object with name and audience fields and returns the pieces the database driver needs.',
        "insertGiftQuery({ name: 'Lamp', audience: 'Sungazers' }).",
        'insertGiftQuery() with no gift would crash when reading gift.name.'),
      L("return { text: 'INSERT INTO gifts (name, audience) VALUES ($1, $2)', values: [____] };", 'SQL text plus a separate values list', 'Parameterized query with $1 and $2 placeholders',
        '$1 and $2 are placeholders. The driver sends the SQL text and the values separately, so typed input is data and is never run as SQL. The values list must match the placeholders in order.',
        "values [name, audience] fills $1 with the name and $2 with the audience.",
        "Pasting the name into the SQL text lets input like x'); DROP TABLE gifts;-- run as a command."),
    ],
    options: [
      'GREEN. gift.name fills $1 and gift.audience fills $2, so Lamp and Sungazers travel as data, in order.',
      "RED. These are the literal words 'name' and 'audience', not the gift's values. The test gets values [\"name\",\"audience\"] instead of [\"Lamp\",\"Sungazers\"].",
      'RED. This puts the whole gift object in one slot, so the list is [{"name":"Lamp","audience":"Sungazers"}]. Two placeholders need two separate values.',
    ],
  },

  patch_ownership: {
    solutionSteps: [
      'The earlier line already rejects visitors who are not logged in.',
      'Decide who else may edit: the owner of the item, and admins.',
      'Combine both rules so either one is enough.',
    ],
    lines: [
      L('function canModify(user, item) {', 'inputs: who is asking, what they want to change', 'Function signature and inputs',
        'canModify takes the signed-in user and the item being edited, and answers true or false.',
        'canModify({ id: 1, role: "user" }, { ownerId: 1 }).',
        'canModify(null, item) must be handled safely, not crash.'),
      L('if (!user) return false;', 'guard: no user, no access', 'Early return guard',
        'If nobody is logged in, user is null. The function stops at once with false, so later lines never read user.id on null.',
        'user = null returns false immediately.',
        'Removing this line makes user.id throw a TypeError for logged-out visitors.'),
      L('return ____;', 'true only for allowed people', 'Boolean authorization rule',
        'The return value is true when the user may change the item. Two kinds of people qualify, so the rule joins two checks.',
        'Owner id 1 on an item owned by 1 is allowed, and an admin is allowed on anyone\'s item.',
        'A user with id 2 on an item owned by 1 must be refused.'),
    ],
    options: [
      'RED. Always true lets everyone edit everything. The test "other user cannot modify" expects false but gets true.',
      'GREEN. An owner matches on id, an admin matches on role, and || accepts either. Other users and nobody-logged-in both give false.',
      'RED. It compares the user id with the item id instead of the item\'s ownerId, so a real owner is refused. "owner can modify" and "admin can modify" both get false.',
    ],
  },

  validate_trip: {
    solutionSteps: [
      'The guard line already rejects a missing body or a blank title.',
      'Now decide what makes num_days acceptable: a whole number and above zero.',
      'Return the result of that check as true or false.',
    ],
    lines: [
      L('function validateTrip(body) {', 'input: the POST request body', 'Function signature and inputs',
        'validateTrip receives the data a form sent and answers true when it is acceptable.',
        "validateTrip({ title: 'Vegas', num_days: 3 }).",
        'validateTrip(null) must not crash.'),
      L("if (!body || typeof body.title !== 'string' || !body.title.trim()) return false;", 'guard: body and title must exist', 'Defensive validation with typeof and trim()',
        '!body catches null or undefined. typeof checks the title is text. trim() removes spaces, so a title of only spaces counts as empty. The || chain stops at the first failure.',
        "title 'Vegas' passes the guard and the function continues.",
        "title '   ' trims to empty and returns false."),
      L('return ____;', 'true only for valid day counts', 'Validating a number',
        'After the title is known to be good, the return value decides whether num_days is a valid trip length: a whole number that is above zero.',
        'num_days 3 is valid.',
        'num_days 0 or 1.5 must be rejected.'),
    ],
    options: [
      'GREEN. Number.isInteger rejects 1.5 and text, and > 0 rejects 0 and negatives. Vegas with 3 days passes, 0 and 1.5 fail.',
      'RED. Always true accepts bad trips. "zero days fails" and "fractional days fail" both get true.',
      'RED. Returning body.num_days gives back the number itself (3, 0, 1.5), not true or false. "valid body passes" gets 3 instead of true.',
    ],
  },

  automation_timer: {
    solutionSteps: [
      'The lines above already limit elapsed time to a safe range.',
      'Divide that safe time by the cycle length to see how many cycles fit.',
      'Count only whole cycles, and handle a cycle length of zero.',
    ],
    lines: [
      L('function automationCycles(lastRun, now, intervalMs) {', 'inputs: last run, current time, cycle length', 'Function signature and inputs',
        'automationCycles takes the time the business last ran, the current time, and how long one cycle lasts, all in milliseconds.',
        'automationCycles(0, 10000, 3000).',
        'automationCycles(0, 10000) leaves intervalMs undefined and the math becomes NaN.'),
      L('const maxMs = 3600000;', 'the most time we will ever count', 'A named limit',
        'A named constant makes the limit easy to read and change. 3,600,000 milliseconds is one hour.',
        'maxMs = 3600000 is 60 minutes times 60 seconds times 1000.',
        'A bare number buried in the math is easy to get wrong and hard to explain.'),
      L('const elapsed = Math.min(Math.max(0, now - lastRun), maxMs);', 'elapsed time, never below 0 or above the limit', 'Clamping with Math.max and Math.min',
        'Math.max(0, ...) lifts a negative result to zero, so a clock set backwards counts nothing. Math.min(..., maxMs) lowers anything bigger than the limit, so a huge jump cannot pay out days.',
        'now = 1000, lastRun = 5000 gives -4000, which Math.max turns into 0. A jump of 99,999,999 becomes 3,600,000.',
        'Without the clamp, a backwards clock gives negative cycles and a forward jump gives thousands of free cycles.'),
      L('return ____;', 'number of finished cycles', 'Whole-cycle counting with division and a guard',
        'Dividing elapsed time by the cycle length gives a fraction of cycles. Only whole finished cycles count, and a cycle length of zero must not divide.',
        '10000 ms with a 3000 ms cycle fits 3 whole cycles. 2999 ms fits none.',
        'Rounding up counts a cycle that has not finished. An interval of 0 would give Infinity.'),
    ],
    options: [
      'GREEN. Math.floor keeps only finished cycles (10000 / 3000 gives 3, 2999 / 3000 gives 0), it uses the clamped elapsed value, and intervalMs > 0 guards the zero interval.',
      'RED. It ignores the clamp. A backwards clock gives -2 instead of 0, a huge jump gives 99999 instead of 3600, and a zero interval gives null (Infinity) instead of 0.',
      'RED. Math.round counts a cycle that has not finished: 2999 ms of a 3000 ms cycle gives 1 instead of 0. A zero interval also gives null (Infinity) instead of 0.',
    ],
  },
  static_path_safe: {
    solutionSteps: [
      'A safe path must begin with a slash, like every real route.',
      'A safe path must never contain two dots in a row, which climb out of the folder.',
      'Return true only when both rules hold.',
    ],
    lines: [
      L('function safeStaticPath(p) {', 'input: the requested path', 'Function signature and inputs',
        'safeStaticPath takes the path text from the web address and answers true if it is safe to serve.',
        "safeStaticPath('/scripts/a.js').",
        'safeStaticPath() leaves p undefined, which has no includes method.'),
      L('return ____;', 'true only for safe paths', 'String checks with includes() and startsWith()',
        "p.includes('..') finds a parent-folder jump. p.startsWith('/') confirms the path begins in the public folder. Combine them with && so both must be true.",
        "'/scripts/a.js' has a leading slash and no '..'.",
        "'/../secret' has a leading slash but contains '..' and must be refused."),
    ],
    options: [
      "GREEN. !p.includes('..') rejects any parent jump and p.startsWith('/') rejects relative paths, joined with && so both are required.",
      'RED. Always true serves every path. "relative path is rejected" and "parent jump is rejected" both get true.',
      "RED. It only checks the leading slash. '/../secret' starts with a slash, so \"parent jump is rejected\" gets true.",
    ],
  },

  listicle_rubric: {
    solutionSteps: [
      'The line above already collected the items that have three or more attributes.',
      'The rubric needs a minimum number of items.',
      'It also needs every item to be rich, not just some.',
    ],
    lines: [
      L('function listicleReady(items) {', 'input: the list of items', 'Function signature and inputs',
        'listicleReady takes an array of item objects and answers true when the project meets the rubric.',
        'listicleReady([five objects with three fields each]).',
        'listicleReady() with no list would crash on items.filter.'),
      L('const rich = items.filter(i => Object.keys(i).length >= 3);', 'items with three or more attributes', 'Array.filter() with Object.keys()',
        'filter keeps only items that pass the test. Object.keys(i).length counts an item\'s fields, so rich holds items with at least three.',
        'An item { name, price, image } has 3 keys and is kept.',
        'An item { name } has 1 key and is dropped.'),
      L('return ____;', 'true when the rubric is met', 'Combining rubric rules',
        'Two facts decide the rubric: how many items exist, and how many of them are rich. Compare them to the requirement and join the checks.',
        'Five items, all rich: pass.',
        'Five items where one has a single field: fail.'),
    ],
    options: [
      'GREEN. items.length >= 5 enforces the count, and rich.length === items.length means every item has three attributes.',
      'RED. rich.length >= 1 only needs one good item. "four items fail" and "a thin item fails" both get true.',
      'RED. It checks the count but ignores detail. Five items with one thin item still returns true, so "a thin item fails" fails.',
    ],
  },

  sql_select_audience: {
    solutionSteps: [
      'Write the SQL sentence once with a numbered marker where the audience goes.',
      'Pass the audience separately in the values list.',
      'Never join the audience text into the sentence.',
    ],
    lines: [
      L('function selectByAudience(audience) {', 'input: the audience the visitor chose', 'Function signature and inputs',
        'selectByAudience takes the audience text from a search box and returns the SQL pieces.',
        "selectByAudience('Gamers').",
        "selectByAudience(\"x' OR 1=1 --\") is hostile text and must stay harmless."),
      L('return ____;', 'SQL text plus a separate values list', 'Placeholder versus string concatenation',
        'A query object has text (the SQL sentence with $1) and values (data for the markers). Keeping them separate stops input from being read as SQL.',
        "{ text: '... WHERE audience = $1', values: ['Gamers'] }.",
        "Gluing the audience onto the text turns \"x' OR 1=1 --\" into real SQL."),
    ],
    options: [
      'GREEN. values: [audience] sends the real audience as data, and $1 stays in the text. Even a hostile string stays inside values.',
      "RED. values: ['audience'] is the literal word audience, not the visitor's choice. The test gets [\"audience\"] instead of [\"Gamers\"].",
      "RED. It glues the audience onto the SQL text and leaves values empty. The test gets text ending in x' OR 1=1 --, which is SQL injection.",
    ],
  },

  rest_status: {
    solutionSteps: [
      'Find the one method that creates a new record.',
      'Give that method the "created" status.',
      'Every other method answers with the plain OK status.',
    ],
    lines: [
      L('function successStatus(method) {', 'input: the HTTP method', 'Function signature and inputs',
        'successStatus takes the method name (GET, POST, PATCH, DELETE) and returns the success status number.',
        "successStatus('POST').",
        'successStatus() leaves method undefined, which equals nothing.'),
      L('return ____;', 'the success status number', 'Conditional expression on a string',
        'The status depends on the method, so the value must be chosen by comparing method with a name. The ? : operator picks between two numbers.',
        "'POST' should give 201 and 'GET' should give 200.",
        "Answering 200 for POST hides that something new was created."),
    ],
    options: [
      "GREEN. method === 'POST' ? 201 : 200 gives 201 for POST and 200 for GET, PATCH and DELETE.",
      'RED. A fixed 200 never reports a creation. "POST is 201" gets 200.',
      "RED. The condition is backwards: GET returns 201 and POST returns 200. \"POST is 201\" gets 200 and \"GET is 200\" gets 201.",
    ],
  },

  gift_by_id: {
    solutionSteps: [
      'The lines above turn the URL text into a number and look for a matching gift.',
      'If a gift was found, reply with the OK status and that gift.',
      'If not, reply with the not-found status and an error message.',
    ],
    lines: [
      L('function findGift(gifts, rawId) {', 'inputs: all gifts, the id text from the URL', 'Function signature and inputs',
        'findGift takes the list of gifts and the id exactly as it appears in the URL (text), and returns a reply object.',
        "findGift([{ id: 2 }], '2').",
        "findGift(gifts, 'abc') must give not found, not a crash."),
      L('const id = parseInt(rawId, 10);', 'turn "2" into the number 2', 'parseInt with radix 10',
        'URL parts are text. parseInt converts text to a whole number, and the second argument 10 says to read it as a normal base-10 number.',
        "parseInt('2', 10) is 2. parseInt('abc', 10) is NaN, which matches no id.",
        "Comparing the text '2' with the number 2 using === is false, so nothing would match."),
      L('const gift = gifts.find(g => g.id === id);', 'first gift with that id, or undefined', 'Array.find()',
        'find returns the first item that passes the test, or undefined when none does.',
        'ids [2], id 2: the gift is returned.',
        'id 99 matches nothing, so gift is undefined.'),
      L('return ____;', 'the reply: status and body', 'Branching on found versus missing',
        'The reply object has a status and a body. What it contains depends on whether gift exists.',
        "A found gift gives { status: 200, body: gift }.",
        'A missing gift must not report 200 with an empty body.'),
    ],
    options: [
      "GREEN. gift ? found-reply : not-found-reply checks whether find succeeded, so known ids get 200 with the row and unknown or non-numeric ids get 404 with { error: 'not found' }.",
      'RED. It always says 200. For id 99 the test gets { status: 200 } with no body instead of the 404 reply.',
      'RED. It always says 404, even for a known gift. "known id returns the row" gets status 404 instead of 200.',
    ],
  },

  location_events: {
    solutionSteps: [
      'Each event records which location it belongs to.',
      'Keep only the events whose location matches the chosen one.',
      'Return them as a list, which may be empty.',
    ],
    lines: [
      L('function eventsForLocation(events, locationId) {', 'inputs: all events, the chosen location', 'Function signature and inputs',
        'eventsForLocation takes every event and the id of the location the player clicked.',
        'eventsForLocation(events, 1).',
        'eventsForLocation(events) leaves locationId undefined and matches nothing.'),
      L('return ____;', 'the matching events as a list', 'Array.filter() versus find()',
        'filter returns a new array of every item that passes the test, and an empty array when none do. find returns only the first item.',
        'Two events at location 1: filter gives both.',
        'find would give just one event, not a list.'),
    ],
    options: [
      'GREEN. filter keeps every event whose locationId equals the chosen one, and returns [] when none match.',
      'RED. It returns every event at every location. "keeps matching events" gets all three events instead of two.',
      'RED. find returns one event object, not a list, and undefined when nothing matches. The test gets {"id":1,"locationId":1} and undefined.',
    ],
  },

  countdown_label: {
    solutionSteps: [
      'The lines above already split the time into whole days and leftover hours.',
      'Build a short label from those two numbers.',
      'Keep days first, then hours, with a unit letter after each.',
    ],
    lines: [
      L('function countdownLabel(ms) {', 'input: milliseconds until the event', 'Function signature and inputs',
        'countdownLabel takes a number of milliseconds and returns a readable label.',
        'countdownLabel(90000000).',
        'countdownLabel(-5) is already in the past.'),
      L("if (ms <= 0) return 'Event passed';", 'guard: time already ran out', 'Early return for a boundary case',
        'If zero or negative time remains the event has started, so the function returns a fixed text and stops.',
        "ms = 0 returns 'Event passed'.",
        'Without it, -5 would print a negative day count.'),
      L('const days = Math.floor(ms / 86400000);', 'whole days (86,400,000 ms each)', 'Integer division with Math.floor',
        'A day has 86,400,000 milliseconds. Dividing gives a fraction, and Math.floor keeps only whole days.',
        '90000000 / 86400000 = 1.04, so days = 1.',
        'Without Math.floor, days would be 1.0416666 and print badly.'),
      L('const hours = Math.floor((ms % 86400000) / 3600000);', 'whole hours left after the days', 'Remainder operator %',
        '% gives what is left after removing whole days. Dividing that by 3,600,000 (one hour) and flooring gives whole hours.',
        '90000000 % 86400000 = 3600000, and 3600000 / 3600000 = 1 hour.',
        'Dividing the full ms by 3600000 would give 25 hours, ignoring days.'),
      L('return ____;', 'the label text', 'String concatenation with +',
        'The + operator joins text and numbers into one string. The label needs the day count, a unit, the hour count and a unit.',
        'days 1 and hours 1 should read 1d 1h.',
        'Leaving hours out gives 1d, which hides time that remains.'),
    ],
    options: [
      "GREEN. days + 'd ' + hours + 'h' joins the numbers with their unit letters in order, giving 1d 1h and 0d 1h.",
      "RED. It drops the hours. \"one day and one hour\" gets 1d instead of 1d 1h, and \"under a day\" gets 0d instead of 0d 1h.",
      "RED. The order is reversed. \"one day and one hour\" gets 1h 1d instead of 1d 1h.",
    ],
  },

  update_whitelist: {
    solutionSteps: [
      'The lines above already narrow the request body to allowed column names.',
      'Build the SET part with one numbered marker per allowed column.',
      'Put the values, then the record id, in a separate list in the same order.',
    ],
    lines: [
      L('function buildUpdate(id, fields) {', 'inputs: record id, request body', 'Function signature and inputs',
        'buildUpdate takes the record id and the fields a user sent, and returns SQL text and values.',
        "buildUpdate(7, { name: 'A' }).",
        "buildUpdate(7, { name: 'A', is_admin: true }) includes a field the user must not change."),
      L("const allowed = ['name', 'audience', 'description'];", 'columns a user may change', 'Whitelist (allow-list)',
        'A whitelist names exactly which columns may be edited. Everything else is refused by default.',
        'name is on the list.',
        'is_admin is not on the list, so it must be ignored.'),
      L('const keys = Object.keys(fields).filter(k => allowed.includes(k));', 'sent columns that are also allowed', 'Object.keys() then filter() with includes()',
        'Object.keys(fields) lists what the user sent. filter keeps only names that allowed.includes() accepts, so unknown columns are dropped here.',
        "{ name, is_admin } becomes ['name'].",
        'Skipping the filter would pass is_admin through (mass assignment).'),
      L('return ____;', 'SQL text and the matching values', 'Building parameterized SQL from keys',
        'Each key gets a numbered marker (k = $1, k = $2), the id gets the next marker, and values holds the data in the same order.',
        "One key name gives UPDATE gifts SET name = $1 WHERE id = $2 with values ['A', 7].",
        'Using the unfiltered body adds is_admin = $2 and shifts the id marker.'),
    ],
    options: [
      "GREEN. It builds markers and values from keys (the filtered list), so only allowed columns appear: UPDATE gifts SET name = $1 WHERE id = $2 with values ['A', 7].",
      'RED. It rebuilds the list from Object.keys(fields), ignoring the filter. With is_admin sent, the test gets UPDATE gifts SET name = $1, is_admin = $2 WHERE id = $3.',
      'RED. It returns a bare UPDATE gifts with only the id. Both tests get {"text":"UPDATE gifts","values":[7]}.',
    ],
  },

  impossible_combo: {
    solutionSteps: [
      'The line above lists the pairs that clash.',
      'Ask whether any banned pair is fully present in the player\'s choice.',
      'The combo is possible only when no pair is fully present.',
    ],
    lines: [
      L('function isPossibleCombo(choice) {', 'input: the options the player picked', 'Function signature and inputs',
        'isPossibleCombo takes the list of chosen option names and answers true if they can coexist.',
        "isPossibleCombo(['convertible', 'snow_pack']).",
        "isPossibleCombo(['convertible', 'roof_rack']) is a clash."),
      L("const banned = [['convertible', 'roof_rack'], ['sport_tires', 'snow_pack']];", 'pairs that cannot be combined', 'Array of pairs (nested arrays)',
        'Each inner array is one forbidden pair. Keeping them in data makes it easy to add more.',
        "['convertible', 'roof_rack'] is one pair.",
        'A pair written in only one direction would miss lists that order the options differently.'),
      L('return ____;', 'false when a banned pair is chosen', 'Array.some() with destructuring',
        'some returns true when at least one item passes the test. ([a, b]) unpacks a pair into two names. The answer is the opposite of "a banned pair is present".',
        "['convertible', 'snow_pack'] contains neither full pair, so it is possible.",
        "['sport_tires', 'x', 'snow_pack'] contains a full pair even with an extra in between."),
    ],
    options: [
      'GREEN. banned.some(...) is true when both names of any pair are in choice, and the leading ! flips it so a clash gives false.',
      'RED. Always true never warns. "banned pair is impossible" and "pair hidden among extras" both get true.',
      'RED. banned.length === 0 is false because the list has two pairs, so every choice gets false. "safe set is possible" gets false instead of true.',
    ],
  },

  calc_price: {
    solutionSteps: [
      'Start from the base price.',
      'Add up every price in the extras list.',
      'Return the base plus that sum.',
    ],
    lines: [
      L('function totalPrice(base, extras) {', 'inputs: base price, list of extra prices', 'Function signature and inputs',
        'totalPrice takes the starting price and an array of extra option prices.',
        'totalPrice(100, [10, 5]).',
        'totalPrice(100) leaves extras undefined, which has no reduce method.'),
      L('return ____;', 'base plus the sum of extras', 'Array.reduce() accumulating a sum',
        'reduce walks the list and keeps a running total. Starting that total at 0 means an empty list sums to 0.',
        '[10, 5] adds to 15, so 100 + 15 = 115.',
        'Counting the extras instead of adding their prices gives the wrong number.'),
    ],
    options: [
      'GREEN. reduce adds each extra price starting from 0, and the base is added on top: 100 + 15 = 115, 100 + 0 = 100, 50 + 0 = 50.',
      'RED. extras.length counts how many extras there are, not what they cost. The test gets 102 instead of 115, and 51 instead of 50.',
      'RED. It sums the extras but forgets the base price. The test gets 15 instead of 115, and 0 instead of 100.',
    ],
  },

  trips_for_destination: {
    solutionSteps: [
      'Keep only the join rows that point at the chosen destination.',
      'From those rows, read out the trip ids.',
      'Return the list of ids.',
    ],
    lines: [
      L('function tripsForDestination(joins, destinationId) {', 'inputs: join rows, the destination to look up', 'Function signature and inputs',
        'tripsForDestination takes the rows of the join table and one destination id.',
        'tripsForDestination(rows, 5).',
        'tripsForDestination(rows) leaves destinationId undefined and matches no rows.'),
      L('return ____;', 'trip ids for that destination', 'filter() then map()',
        'filter picks the matching rows, then map turns each row into just its trip_id. The order filter-then-map keeps only the ids you want.',
        'Rows for destination 5 are trips 1 and 3, so the result is [1, 3].',
        'Mapping first throws away destination_id before you can filter on it.'),
    ],
    options: [
      'GREEN. filter keeps rows whose destination_id matches, and map reads their trip_id: [1, 3] for destination 5, and [] for a destination nobody visits.',
      'RED. It skips the filter, so every trip is returned. The test gets [1,2,3] instead of [1,3], and [1] instead of [].',
      'RED. It filters on trip_id instead of destination_id, comparing the wrong column. The test gets [] instead of [1,3].',
    ],
  },

  delete_cascade: {
    solutionSteps: [
      'Remove the trip itself from the trips list.',
      'Remove every activity that belongs to that trip.',
      'Remove every join row that mentions that trip, and return the new database.',
    ],
    lines: [
      L('function deleteTripCascade(db, tripId) {', 'inputs: the database object, the trip to remove', 'Function signature and inputs',
        'deleteTripCascade takes an object holding three lists and the id of the trip to delete.',
        'deleteTripCascade(db, 1).',
        'deleteTripCascade(db) leaves tripId undefined and removes nothing.'),
      L('return ____;', 'a new database without the trip or its children', 'Cascade delete with filter()',
        'filter builds new lists without the removed rows, so the original db is untouched. Children are found through their trip_id.',
        'Trip 1, its activities and its join rows are all gone.',
        'Deleting only the trip leaves orphaned activities pointing at nothing.'),
    ],
    options: [
      'GREEN. Each of the three lists is filtered so rows tied to tripId disappear: trips by id, activities and join rows by trip_id.',
      'RED. Only trips are filtered; the ...db spread keeps activities and join rows. The test still has activities [{"trip_id":1},{"trip_id":2}] left.',
      'RED. Returning db deletes nothing. The test still sees trips [{"id":1},{"id":2}].',
    ],
  },

  vote_increment: {
    solutionSteps: [
      'Go through every activity and decide: is this the one that was voted for?',
      'If yes, make a new object with one more vote, copying the other fields.',
      'If no, hand the same object back unchanged, and never edit the original list.',
    ],
    lines: [
      L('function addVote(activities, id) {', 'inputs: the list, the voted-for id', 'Function signature and inputs',
        'addVote takes the current activities and the id of the activity that got a vote.',
        'addVote([{ id: 2, num_votes: 3 }], 2).',
        'addVote(list) leaves id undefined, so no activity matches.'),
      L('return ____;', 'a new list with one changed activity', 'Immutable update with map() and object spread',
        '{ ...a, num_votes: ... } copies every field of a into a new object and overrides one. map builds a new array. React needs new objects to notice a change.',
        'Activity 2 goes from 3 to 4 votes, activity 1 is untouched, and the input list is unchanged.',
        'a.num_votes++ edits the original object, so React may not redraw.'),
    ],
    options: [
      'GREEN. It uses a ternary so only the matching id gets a new object with num_votes + 1, using object spread so nothing in the input is edited.',
      'RED. It adds a vote to every activity, not just the chosen one. The test gets [{"id":1,"num_votes":1},...] instead of leaving activity 1 at 0.',
      'RED. a.num_votes++ edits the original object in place. The regression test fails with "The original state was mutated."',
    ],
  },

  filter_budget: {
    solutionSteps: [
      'Compare each trip\'s total cost with the budget.',
      'Decide whether a trip exactly at the budget is acceptable.',
      'Keep the trips that pass.',
    ],
    lines: [
      L('function filterTrips(trips, maxBudget) {', 'inputs: trips, the player\'s budget', 'Function signature and inputs',
        'filterTrips takes a list of trips and the highest price the player will pay.',
        'filterTrips(trips, 500).',
        'filterTrips(trips) leaves maxBudget undefined, and every comparison with it is false.'),
      L('return ____;', 'the trips within budget', 'filter() with a comparison operator',
        'The comparison operator decides which side of the budget stays. <= includes the budget itself, < excludes it, >= keeps the expensive ones.',
        'A 100 trip stays under a 500 budget, and a 500 trip stays at exactly 500.',
        'A 900 trip must be removed from a 500 budget.'),
    ],
    options: [
      'GREEN. <= keeps cheap trips and a trip priced exactly at the budget: [100, 900] with 500 gives [100], and [500] with 500 stays.',
      'RED. < drops a trip priced exactly at the budget. The test "a trip exactly at budget stays" gets [] instead of [{"total_cost":500}].',
      'RED. >= is the wrong direction: it keeps the expensive trip. "keeps cheap trips" gets [{"total_cost":900}] instead of [{"total_cost":100}].',
    ],
  },

  issues_percent: {
    solutionSteps: [
      'The guard line already handles an empty list.',
      'Count how many issues are closed and divide by the total.',
      'Turn that fraction into a rounded percent.',
    ],
    lines: [
      L('function completionPercent(issues) {', 'input: list of issues', 'Function signature and inputs',
        'completionPercent takes an array of issues, each with a state of open or closed.',
        "completionPercent([{ state: 'closed' }, { state: 'open' }]).",
        'completionPercent() with no list would crash on issues.length.'),
      L('if (!issues.length) return 0;', 'guard: avoid dividing by zero', 'Guarding division by zero',
        'An empty list has length 0, and !0 is true, so the function returns 0 before dividing. Dividing by zero would give NaN.',
        '[] returns 0.',
        'Without it, 0 / 0 is NaN and the progress bar breaks.'),
      L('return ____;', 'rounded percent of closed issues', 'Percent math with Math.round()',
        'A percent is part divided by whole times 100. Math.round turns the decimal into a whole number.',
        '3 closed of 4 is 75. 1 closed of 3 is 33.33, which rounds to 33.',
        'Returning the closed count (3) is a count, not a percent.'),
    ],
    options: [
      'GREEN. 100 * closed / total, rounded: 3 of 4 gives 75, and 1 of 3 gives 33.',
      'RED. It returns the number of closed issues, not a percent. "three of four closed" gets 3 instead of 75, and "one of three" gets 1 instead of 33.',
      'RED. A fixed 100 ignores the issues. "three of four closed" gets 100 instead of 75.',
    ],
  },

  milestone1_points: {
    solutionSteps: [
      'Each requirement is worth a fixed number of points when it is fully met.',
      'Turn each requirement into either its points or zero.',
      'Add the four results together.',
    ],
    lines: [
      L('function milestone1Points(doc) {', 'input: counts from the submission', 'Function signature and inputs',
        'milestone1Points takes an object of counts: features, stories, roles and reflections.',
        'milestone1Points({ features: 6, stories: 10, roles: 2, reflections: 3 }).',
        'milestone1Points() with no object would crash on doc.features.'),
      L('return ____;', 'sum of earned rubric points', 'Ternary expressions added together',
        'condition ? points : 0 gives points only when the requirement is met. Adding four of them totals the score.',
        'Everything met totals 12 + 10 + 1 + 3 = 26.',
        'Five features misses the 12-point bar, so the total drops to 14.'),
    ],
    options: [
      'GREEN. Each requirement is a ternary that gives its points or 0, and the four are added: 26 when all are met, 14 with five features, 0 when empty.',
      'RED. doc.features * 2 only looks at features and scales them. "everything met" gets 12 instead of 26, and "five features" gets 10 instead of 14.',
      'RED. A fixed 30 ignores the submission. "everything met" gets 30 instead of 26, and an empty doc gets 30 instead of 0.',
    ],
  },

  serialize_user: {
    solutionSteps: [
      'The line above already split the token off from everything else.',
      'The session should hold only the part that is not the token.',
      'Return that part.',
    ],
    lines: [
      L('function serializeUser(user) {', 'input: the user record after login', 'Function signature and inputs',
        'serializeUser takes the user loaded after login and returns what the session will store.',
        "serializeUser({ id: 1, username: 'a', accesstoken: 't' }).",
        'serializeUser() with no user would crash on destructuring.'),
      L('const { accesstoken, ...safe } = user;', 'split the token from the other fields', 'Object destructuring with rest (...)',
        'This pulls accesstoken into its own variable and gathers every other field into a new object called safe. The original user is not changed.',
        '{ id: 1, accesstoken: "t" } gives accesstoken = "t" and safe = { id: 1 }.',
        'Reading user.accesstoken directly leaves the token in the object you store.'),
      L('return ____;', 'what the session may keep', 'Choosing the safe copy',
        'The return value is saved in the session on every request, so it must not include the secret token.',
        'The token is gone from what is returned.',
        'A returned object that still has an accesstoken key leaks the token, even if its value is null.'),
    ],
    options: [
      'GREEN. safe holds every field except accesstoken, so the key itself is gone: { id: 1, username: "a" } and { id: 1 }.',
      'RED. It returns the whole user, token included. The test gets {"id":1,"username":"a","accesstoken":"t"}.',
      'RED. Setting accesstoken to null keeps the key. The test gets {"id":1,"accesstoken":null} instead of {"id":1}.',
    ],
  },

  escape_html: {
    solutionSteps: [
      'Make sure you are working with text.',
      'Find every risky character, not just the first one.',
      'Replace each with its safe code using the map above.',
    ],
    lines: [
      L('function escapeHtml(s) {', 'input: user text', 'Function signature and inputs',
        'escapeHtml takes any text a player typed and returns a version that is safe to show on a page.',
        "escapeHtml('hello').",
        "escapeHtml('<script>alert(1)</script>') is an XSS attempt."),
      L("const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' };", 'risky character to safe code', 'Lookup table of replacements',
        'Each risky character maps to an HTML code that the browser shows as text instead of running it.',
        "'<' becomes &lt;.",
        'A character missing from the map would pass through unchanged.'),
      L('return ____;', 'the text with risky characters replaced', 'Regular expression with the g flag and replace()',
        'String(s) makes sure it is text. replace with a regex and the g (global) flag changes every match, not just the first. A function as the second argument looks up each match in the map.',
        "'<script>' becomes &lt;script&gt;, with every < and > replaced.",
        'A plain string pattern only replaces the first match, leaving later > characters live.'),
    ],
    options: [
      'GREEN. The /[&<>"]/g pattern matches every risky character and map[c] swaps each for its safe code, so <script> becomes &lt;script&gt; and quotes become &quot;.',
      'RED. It converts to text but escapes nothing. The test gets "<script>alert(1)</script>" unchanged.',
      'RED. replace with a string only changes the first <. The test gets "&lt;script>alert(1)</script>", and quotes are still raw.',
    ],
  },

  rate_limit: {
    solutionSteps: [
      'Only recent hits matter, so first keep hits inside the time window.',
      'Count how many remain.',
      'Allow the request only if that count is below the limit.',
    ],
    lines: [
      L('function allowRequest(history, now, limit, windowMs) {', 'inputs: past hit times, current time, limit, window length', 'Function signature and inputs',
        'allowRequest takes the times of earlier requests, the current time, how many are allowed, and how long the window is in milliseconds.',
        'allowRequest([1, 2], 10, 3, 100).',
        'allowRequest(history) leaves the rest undefined and every comparison fails.'),
      L('return ____;', 'true only when under the limit', 'Sliding window count',
        'now - t is how long ago a hit happened. Keeping hits where that is less than windowMs counts only the recent ones. Compare the count with the limit.',
        'Two recent hits with a limit of 3 are allowed.',
        'Three recent hits with a limit of 3 are blocked.'),
    ],
    options: [
      'GREEN. now - t < windowMs keeps only recent hits, and < limit allows the request while there is still room. Old hits expire after 100 ms.',
      'RED. history.length counts every hit ever, including expired ones. "expired hits do not count" gets false instead of true.',
      'RED. <= limit lets one extra request through. "at the limit is blocked" gets true instead of false.',
    ],
  },

  csrf_check: {
    solutionSteps: [
      'A missing session token must never count as valid.',
      'The token in the request must be exactly the same text.',
      'Both conditions together make the request trustworthy.',
    ],
    lines: [
      L('function csrfValid(sessionToken, bodyToken) {', 'inputs: stored token, token the page sent', 'Function signature and inputs',
        'csrfValid takes the secret the server stored for this visitor and the token the page sent back.',
        "csrfValid('abc', 'abc').",
        'csrfValid(undefined, undefined) is two missing tokens.'),
      L('return ____;', 'true only for a present, matching token', 'Equality plus presence check',
        'typeof ... === \'string\' proves a token exists, .length > 0 proves it is not empty, and === compares it with the body token. All three joined with && must hold.',
        "'abc' and 'abc' pass.",
        'undefined === undefined is true, so equality alone would accept two missing tokens.'),
    ],
    options: [
      "GREEN. It requires a non-empty string session token that exactly equals the body token. 'abc' with 'abc' passes, 'abc' with 'xyz' fails, and two missing tokens fail.",
      'RED. Plain equality accepts two undefined values. "both missing fails" gets true instead of false.',
      "RED. !!bodyToken only checks that some token was sent, not that it matches. \"mismatch fails\" gets true for 'abc' vs 'xyz'.",
    ],
  },

  security_headers: {
    solutionSteps: [
      'List the protective headers a response should carry.',
      'Give each its safe value.',
      'Do not include any header that advertises your framework.',
    ],
    lines: [
      L('function securityHeaders() {', 'no inputs: the same headers every time', 'Function signature (no parameters)',
        'securityHeaders takes nothing and returns an object of header names and values.',
        'securityHeaders() returns the header object.',
        'Adding a parameter is not needed because the headers never change.'),
      L('return ____;', 'object of response headers', 'Object literal of header names and values',
        'Header names are written as quoted strings because they contain hyphens. Each value tells the browser how to behave.',
        'x-content-type-options nosniff, x-frame-options DENY, referrer-policy no-referrer.',
        'x-powered-by: Express tells attackers which framework to target.'),
    ],
    options: [
      'GREEN. The three headers stop type guessing, block framing, and hide the referrer, and x-powered-by is absent.',
      'RED. An empty object sets no protection. "has the three headers" gets {} instead of the three headers.',
      'RED. It advertises Express and sets none of the protective headers. "does not advertise Express" fails with "Remove x-powered-by."',
    ],
  },

  login_guard: {
    solutionSteps: [
      'A logged-in visitor has a user object with an id.',
      'Check for both the object and the id, because an empty object is still truthy.',
      'Pick the dashboard when logged in and the login page otherwise.',
    ],
    lines: [
      L('function routeFor(user) {', 'input: the current visitor', 'Function signature and inputs',
        'routeFor takes the user (an object, null, or an empty object) and returns the name of the page to show.',
        'routeFor({ id: 3 }).',
        'routeFor(null) must not crash.'),
      L('return ____;', 'the page name', 'Short-circuit && inside a ternary',
        'a && b is false as soon as a is falsy, so user && user.id never reads .id on null. The ? : picks the page name.',
        "{ id: 3 } gives 'dashboard'. null gives 'login'.",
        "{} is truthy but has no id, so it must still give 'login'."),
    ],
    options: [
      "GREEN. user && user.id is falsy for null and for {}, so only a visitor with an id reaches 'dashboard'.",
      "RED. It always shows the dashboard. \"null user sees login\" and \"empty object sees login\" both get 'dashboard'.",
      "RED. user alone is truthy for {}. \"empty object sees login\" gets 'dashboard' instead of 'login'.",
    ],
  },

  api_url: {
    solutionSteps: [
      'Decide which address the production build must use.',
      'Decide which address development should use.',
      'Pick between them using the isProd flag.',
    ],
    lines: [
      L('function apiUrl(isProd, serverUrl) {', 'inputs: running in production?, the server address', 'Function signature and inputs',
        'apiUrl takes a true/false flag and the deployed server address.',
        "apiUrl(true, 'https://s.example').",
        "apiUrl('false', url) passes text, and any non-empty text is truthy."),
      L('return ____;', 'which base address to use', 'Ternary on a boolean flag',
        'cond ? a : b returns a when cond is true and b when it is false. The order of a and b matters.',
        'isProd true should give the server address.',
        'Swapping a and b sends production traffic to a local path.'),
    ],
    options: [
      "GREEN. isProd ? serverUrl : '/api' gives the real server in production and the dev proxy path otherwise.",
      "RED. It always returns the server address. \"dev uses the proxy\" gets 'https://s.example' instead of '/api'.",
      "RED. The branches are swapped. Production gets '/api' and development gets the server address; both tests fail.",
    ],
  },

  get_port: {
    solutionSteps: [
      'The PORT value arrives as text, so convert it to a number.',
      'If the conversion gives something unusable, use the local default instead.',
      'Return the number.',
    ],
    lines: [
      L('function getPort(env) {', 'input: the environment object', 'Function signature and inputs',
        'getPort takes the environment settings, which may or may not include a PORT.',
        "getPort({ PORT: '8080' }).",
        'getPort() with no object would crash on env.PORT.'),
      L('return ____;', 'a numeric port', 'Number() with the || fallback',
        'Number("8080") is 8080. Number(undefined) and Number("abc") are NaN, which is falsy, so the || operator moves on to its right side.',
        "PORT '8080' gives 8080.",
        "PORT 'abc' becomes NaN and must fall back."),
    ],
    options: [
      'GREEN. Number(env.PORT) turns "8080" into 8080, and || 3001 replaces NaN from a missing or garbage PORT.',
      'RED. It returns the raw text. The test gets "8080" (text) instead of 8080, undefined instead of 3001, and "abc" instead of 3001.',
      'RED. A fixed 3001 ignores the host. "uses PORT" gets 3001 instead of 8080.',
    ],
  },

  cors_options: {
    solutionSteps: [
      'Name the one website that may call your server.',
      'Allow cookies to travel with its requests.',
      'List the methods your API accepts.',
    ],
    lines: [
      L('function corsOptions(clientUrl) {', 'input: the deployed client address', 'Function signature and inputs',
        'corsOptions takes the web address of your client and returns settings for the cors package.',
        "corsOptions('https://c.example').",
        'corsOptions() leaves clientUrl undefined and no site would be allowed.'),
      L('return ____;', 'CORS settings object', 'CORS origin, credentials and methods',
        'origin names the allowed site, credentials: true lets cookies travel, and methods lists accepted HTTP methods. A wildcard origin cannot be combined with cookies.',
        'origin is the exact client address and credentials is true.',
        "origin '*' lets any site call you and breaks cookie login."),
    ],
    options: [
      "GREEN. It names the exact client origin, sets credentials: true so the session cookie is sent, and lists the five methods.",
      "RED. origin '*' allows any website and drops credentials and methods. Both tests get {\"origin\":\"*\"}.",
      'RED. It sets the right origin but forgets credentials and methods, so cookies are dropped. Both tests get {"origin":"https://c.example"}.',
    ],
  },

  capstone_points: {
    solutionSteps: [
      'The line above gives each rubric item its points.',
      'Go through the finished items and look up each one\'s points.',
      'Add them up, treating unknown names as zero.',
    ],
    lines: [
      L('function capstonePoints(done) {', 'input: names of finished items', 'Function signature and inputs',
        'capstonePoints takes a list of item names the team has finished.',
        "capstonePoints(['rest', 'deployed']).",
        "capstonePoints(['bogus']) names an item that is not in the rubric."),
      L('const pts = { backend: 5, relationships: 8, rest: 15, reset: 4, redirect: 3, interaction: 3, routes: 4, components: 6, dynamic: 3, deployed: 8 };', 'points per rubric item', 'Object used as a points lookup',
        'Each key is an item name and each value its points. Looking up pts[name] gives that item\'s worth.',
        'pts.rest is 15.',
        'pts.bogus is undefined, which would break a sum if used directly.'),
      L('return ____;', 'total points earned', 'Array.reduce() with a safe default',
        'reduce keeps a running total, starting at 0. (value || 0) turns undefined into 0 so unknown names add nothing.',
        "['rest', 'deployed'] adds 15 + 8 = 23.",
        "Adding pts['bogus'] without a default gives NaN."),
    ],
    options: [
      'GREEN. It adds pts[k] for each finished item, using || 0 so unknown names score zero: 59 for all ten, 23 for rest plus deployed, 0 for bogus.',
      'RED. done.length counts items, not points. The test gets 10 instead of 59, 2 instead of 23, and 1 instead of 0.',
      'RED. It always totals the whole rubric. The test gets 59 for rest plus deployed, for a bogus item and for an empty list.',
    ],
  },

  score_percent: {
    solutionSteps: [
      'Guard against a requirement of zero so you never divide by it.',
      'Otherwise divide earned by required and scale to a percent.',
      'Round to a whole number, and do not cap it at 100.',
    ],
    lines: [
      L('function scorePercent(earned, required) {', 'inputs: points earned, points required', 'Function signature and inputs',
        'scorePercent takes how many points were earned and how many are needed for full marks.',
        'scorePercent(8, 10).',
        'scorePercent(5, 0) would divide by zero.'),
      L('return ____;', 'rounded percent', 'Division guard, percent math and rounding',
        'earned / required is a fraction. Times 100 makes a percent, Math.round makes it whole, and a check on required avoids dividing by zero.',
        '8 of 10 is 80, and 12 of 10 is 120 because stretch points are allowed.',
        '5 of 0 would give Infinity without a guard.'),
    ],
    options: [
      'GREEN. required > 0 guards the division, 100 * earned / required makes a percent, and Math.round makes it whole: 80, 120, and 0 when nothing is required.',
      'RED. earned / required is a fraction, not a percent. The test gets 0.8 instead of 80, 1.2 instead of 120, and Infinity (shown as null) instead of 0.',
      'RED. Math.min(100, ...) caps the score, so stretch points vanish: 12 of 10 gives 100 instead of 120, and 5 of 0 gives 100 instead of 0.',
    ],
  },

  within_extension: {
    solutionSteps: [
      'Work out how many milliseconds 48 hours is.',
      'Add that grace period to the deadline.',
      'Accept any submission at or before that moment.',
    ],
    lines: [
      L('function withinExtension(dueMs, submittedMs) {', 'inputs: deadline, submission time', 'Function signature and inputs',
        'withinExtension takes two timestamps in milliseconds.',
        'withinExtension(0, 86400000).',
        'withinExtension(0) leaves submittedMs undefined and every comparison is false.'),
      L('return ____;', 'true when within the grace period', 'Unit conversion and <= comparison',
        'Times here are in milliseconds, so 48 hours must be converted: hours times 3,600,000. <= includes the exact boundary.',
        'One day late (24 hours) is inside the grace period.',
        'Adding the plain number 48 means 48 milliseconds, not 48 hours.'),
    ],
    options: [
      'GREEN. dueMs + 48 * 3600000 is 48 hours in milliseconds, and <= includes the exact boundary: one day late and exactly 48 hours both pass.',
      'RED. It allows no grace period at all. "one day late" and "exactly 48 hours" both get false.',
      'RED. 48 here is 48 milliseconds, not hours. "one day late" and "exactly 48 hours" both get false.',
    ],
  },

  demo_ready: {
    solutionSteps: [
      'The app must be live, so check the deployed flag.',
      'All ten baseline features must be done.',
      'At least two custom features must exist. Require all three together.',
    ],
    lines: [
      L('function demoReady(app) {', 'input: the app status object', 'Function signature and inputs',
        'demoReady takes an object with deployed, baseline and customs.',
        'demoReady({ deployed: true, baseline: 10, customs: 2 }).',
        'demoReady() with no object would crash on app.deployed.'),
      L('return ____;', 'true only when everything is ready', 'Chained && conditions',
        'a && b && c is true only when all three are true. Each missing piece must make the whole answer false.',
        'Deployed, 10 baseline and 2 customs: ready.',
        'Dropping any one check lets an incomplete app through.'),
    ],
    options: [
      'GREEN. All three checks are joined with &&, so deployment, ten baseline features and two custom features are each required.',
      'RED. It only checks deployment. "only one custom feature" gets true instead of false.',
      'RED. It only checks customs. "not deployed" gets true instead of false.',
    ],
  },

  // Transfer check for lemonade_profit. Free text, so no per-option notes.
  'lemonade_profit:transfer': {
    solutionSteps: [
      'Same shape as the cup shift: first clean the count into whole, non-negative bottles.',
      'Work out what one bottle earns after paying for its ice.',
      'Scale that single-bottle result by the number of whole bottles.',
    ],
    lines: [
      L('function standNetProfit(bottlesSold, bottlePrice, iceCost) {', 'inputs: bottles tried, price per bottle, ice per bottle', 'Function signature and inputs',
        'standNetProfit takes the bottle count, the price of one bottle and the ice cost of one bottle. It is the same idea as cupsProfit with new names.',
        'standNetProfit(4, 10, 3) means 4 bottles, price 10, ice 3.',
        'standNetProfit(4, 10) leaves iceCost undefined and the math becomes NaN.'),
      L('const n = Math.max(0, Math.floor(bottlesSold));', 'n = whole bottles sold, never negative', 'Rounding down and clamping to zero',
        'Math.floor drops a partial bottle, and Math.max(0, ...) turns any negative count into 0, exactly like the cups line in the Lemonade slice.',
        'bottlesSold = 4.9 gives 4 bottles. bottlesSold = -1 gives 0.',
        'Without Math.max, -1 bottles at 10 with 3 ice would give -7 instead of 0.'),
      L('return ____;', 'net profit handed back', 'Profit per unit times units',
        'One bottle earns its price minus the ice that chilled it. The result for the day is that single-bottle number times n.',
        '4 bottles at 10 with 3 ice should give 28.',
        'Subtracting the ice only once would give 37 for the same inputs.'),
    ],
    options: [],
  },
};
