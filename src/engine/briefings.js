// Plain-English briefings for every slice: what to do, why it matters in the empire,
// what each name means, and concrete Expected vs Not Expected examples.
// Examples show inputs and outputs only. They never print the answer code.

const G = {
  placeholder: 'A marker such as $1 inside a SQL string. The database fills it in separately with a value, so the value is never run as SQL.',
  'SQL injection': 'An attack where text typed by a user is treated as SQL commands, for example to read or delete other rows.',
  PATCH: 'An HTTP request that changes only some fields of an existing record.',
  ownership: 'The rule that a record belongs to one user, and only that user (or an admin) may change it.',
  authz: 'Authorization: deciding what a signed-in user is allowed to do.',
  XSS: 'Cross-site scripting: an attacker saves text containing a script tag, and your page runs it for other visitors.',
  CSRF: 'Cross-site request forgery: another website tricks a logged-in browser into sending a write request. A secret token in the request body proves it came from your page.',
  windowMs: 'The length of the counting window, in milliseconds. Hits older than this no longer count.',
  CORS: 'Cross-origin resource sharing: the browser rule that decides which website addresses may call your server.',
  'cascade delete': 'Deleting a parent record together with the child records that point at it, so nothing is left orphaned.',
  'immutable state': 'React state must be replaced with a new copy, never edited in place, or the screen may not update.',
  SESSION_SECRET: 'A private string the server uses to sign session cookies. It must come from configuration, never from source code.',
  env: 'The environment: a plain object of configuration values supplied by the machine running the server.',
  '401': 'The HTTP status code for "not authenticated": the request failed because login did not succeed.',
  callback: 'A function you hand to another function, which calls it back when the work is finished.',
  err: 'The error object passed to a callback. It is empty (null) when everything worked.',
  next: 'The Express function that passes an error on to the error-handling middleware.',
  route: 'A URL path the server knows how to answer, such as /gifts.',
  'status code': 'A number in an HTTP response that says how the request went: 200 worked, 404 not found, 201 created.',
  'join table': 'A table that links two other tables so records can relate many-to-many, for example trips and destinations.',
  rubric: 'The grading checklist that says which features earn which points.',
  'mass assignment': 'Letting a request body set any column, including ones the user must never change, such as is_admin.',
  'path traversal': 'Using .. in a path to climb out of the public folder and read private files.',
  'access token': 'The secret key GitHub gives your server after login. It must never be stored in the session.',
};

const T = (term, meaning) => ({ term, meaning });
const S = (...keys) => keys.map(k => ({ term: k, meaning: G[k] }));
const E = (label, input, expected, notExpected, why) => ({ label, input, expected, notExpected, why });

export const BRIEFINGS = {
  lemonade_profit: {
    prompt: 'Return the profit of one lemonade shift. Every cup you actually sell earns its price minus what it cost to make. Partial or negative cups sell nothing.',
    context: 'Your Lemonade Stand earns this profit every cycle, so a correct formula doubles its income when you install it.',
    glossary: [
      T('cups', 'How many cups you tried to sell. Bad data can make this fractional or negative.'),
      T('price', 'Money received per cup, in dollars.'),
      T('cost', 'Money spent to make one cup (lemons, sugar, the cup itself), in dollars.'),
      T('n', 'The whole number of cups really sold, never below zero. It is already worked out for you at Levels 1 and 2.'),
      T('profit', 'Money in minus money out.'),
    ],
    examples: [
      E('Normal shift', 'cupsProfit(10, 2, 0.5)', '15', '19.5', 'Each cup earns 2 - 0.5 = 1.5. Subtracting the cost only once at the end gives 19.5.'),
      E('Negative cups', 'cupsProfit(-3, 2, 0.5)', '0', '-4.5', 'You cannot sell a negative number of cups.'),
      E('Partial cup', 'cupsProfit(2.7, 2, 0.5)', '3', '4.05', 'Only whole cups sell, so 2 cups earn 3.'),
    ],
  },
  fashion_affixes: {
    prompt: 'Return how many random bonus stats (affixes) a garment of the given rarity rolls. Names that are not a real rarity roll none.',
    context: 'Your Fashion Atelier works like Diablo loot: rarer garments roll more affixes, and the lookup must never trust whatever text it is given.',
    glossary: [
      T('rarity', 'The quality tier of a garment: common, magic, rare or legendary.'),
      T('affix', 'A bonus stat on a garment, such as faster sewing speed.'),
      T('table', 'The lookup that maps each rarity to its affix count.'),
      T('inherited keys', 'Properties every JavaScript object has, such as toString. They are not real table entries.'),
    ],
    examples: [
      E('Magic gear', "affixCount('magic')", '2', '0', 'Magic garments roll two affixes.'),
      E('Unknown tier', "affixCount('mythic')", '0', 'undefined', 'A name that is not in the table must give 0, not undefined.'),
      E('Inherited key', "affixCount('toString')", '0', 'a function', 'A plain table lookup leaks the built-in toString. Check the key is really in the table.'),
    ],
  },
  express_404: {
    prompt: 'Return the HTTP status code for a requested path: 200 for pages your server has, and the "not found" code for anything else.',
    context: 'Every empire dashboard needs a safe fallback when a visitor opens a page that does not exist.',
    glossary: [
      T('path', 'The part of the web address after the domain, such as /gifts.'),
      ...S('route', 'status code'),
      T('404', 'The status code for "not found".'),
    ],
    examples: [
      E('Known page', "resolveRoute('/gifts')", '200', '404', 'The gifts page exists.'),
      E('Unknown page', "resolveRoute('/nope')", '404', '200', 'No route matches, so answer not found.'),
      E('Empty path', "resolveRoute('')", '404', '200', 'An empty string is not the home route.'),
    ],
  },
  sql_insert: {
    prompt: 'Build a database command that saves a gift. The values typed by the user must travel separately from the SQL text.',
    context: 'Your Car Wash records customer data; one unsafe query would let a stranger read or erase the whole table.',
    glossary: [
      T('gift', 'An object with the fields name and audience, coming straight from a web form.'),
      T('text', 'The SQL sentence sent to the database.'),
      T('values', 'The list of values that fill the numbered markers, in order.'),
      ...S('placeholder', 'SQL injection'),
    ],
    examples: [
      E('Normal gift', "insertGiftQuery({ name: 'Lamp', audience: 'Sungazers' })", "values ['Lamp', 'Sungazers'], text uses $1 and $2", "text contains the word Lamp", 'Values belong in the values list, not inside the SQL text.'),
      E('Hostile name', "insertGiftQuery({ name: \"x'); DROP TABLE gifts;--\", audience: 'a' })", 'text is unchanged and has no DROP', 'text contains DROP TABLE', 'Typed input must never become part of the SQL text.'),
    ],
  },
  patch_ownership: {
    prompt: 'Return true only when the signed-in user may change the item: they own it, or they are an admin. No user at all means false.',
    context: 'Installing this raises your security coverage and stops strangers editing other players\' businesses.',
    glossary: [
      T('user', 'The signed-in person: an object with id and role, or null when nobody is logged in.'),
      T('item', 'The record someone wants to change. Its ownerId says who owns it.'),
      T('role', 'A label on the user, such as user or admin.'),
      ...S('ownership', 'authz', 'PATCH'),
    ],
    examples: [
      E('Owner edits own item', 'canModify({ id: 1, role: "user" }, { ownerId: 1 })', 'true', 'false', 'The id matches the owner.'),
      E('Someone else', 'canModify({ id: 2, role: "user" }, { ownerId: 1 })', 'false', 'true', 'A different user must be refused.'),
      E('Nobody logged in', 'canModify(null, { ownerId: 1 })', 'false', 'a crash (TypeError)', 'Check for null before reading user.id.'),
    ],
  },
  validate_trip: {
    prompt: 'Return true only when a new-trip request body has a non-empty title and a whole number of days above zero.',
    context: 'Bad data must be refused before it reaches your database, or every later screen has to handle it.',
    glossary: [
      T('body', 'The data sent with a POST request. It may be missing or null.'),
      T('title', 'The trip name. It must be text with at least one visible character.'),
      T('num_days', 'How many days the trip lasts. Must be a whole number greater than zero.'),
      T('POST', 'An HTTP request that creates a new record.'),
    ],
    examples: [
      E('Good body', "validateTrip({ title: 'Vegas', num_days: 3 })", 'true', 'false', 'Both fields are valid.'),
      E('Zero days', "validateTrip({ title: 'x', num_days: 0 })", 'false', 'true', 'A trip must last at least one day.'),
      E('Fractional days', "validateTrip({ title: 'x', num_days: 1.5 })", 'false', 'true', 'Days must be whole numbers.'),
      E('Missing body', 'validateTrip(null)', 'false', 'a crash (TypeError)', 'Guard against null first.'),
    ],
  },
  lab8_session_secret: {
    prompt: 'Fix the function so it returns the secret from the configuration instead of a value typed into the code. If the secret is missing, refuse by throwing an error.',
    context: 'A secret written in source code is public the moment the repo is shared, so anyone could forge a login cookie for your empire.',
    broken: 'It returns the literal text "codepath" for every configuration, even an empty one.',
    target: 'It returns env.SESSION_SECRET and throws an error when that value is missing.',
    glossary: [T('env', G.env), ...S('SESSION_SECRET')],
    examples: [
      E('Secret configured', "getSessionSecret({ SESSION_SECRET: 'abc123' })", '"abc123"', '"codepath"', 'The value must come from the configuration.'),
      E('Secret missing', 'getSessionSecret({})', 'throws an Error', 'returns "codepath"', 'Failing loudly beats silently using a known password.'),
    ],
  },
  lab8_login_failed: {
    prompt: 'Fix the function so a failed login says it failed: the 401 status stays, and the body must report success as false.',
    context: 'Your login screen trusts this reply. Saying success: true on a failure can let the wrong person into the dashboard.',
    broken: 'The body says success: true even though the login failed.',
    target: 'Status 401 with a body of success false and the message "failure".',
    glossary: [
      T('status', 'The HTTP status code in the reply.'),
      T('success', 'A true or false flag the page reads to decide whether login worked.'),
      T('body', 'The data sent back to the browser.'),
      ...S('401'),
    ],
    examples: [
      E('Failed login reply', 'loginFailedPayload()', '{ status: 401, body: { success: false, message: "failure" } }', '{ status: 401, body: { success: true, message: "failure" } }', 'success must be false when login failed.'),
    ],
  },
  lab8_logout: {
    prompt: 'Fix the logout handler so an error from the logout step is passed on to next, using the name the callback actually gives it.',
    context: 'Logout protects shared computers. If the handler crashes on an error, the session can stay alive after a player leaves.',
    broken: 'The code reads a variable called error that does not exist, so a logout failure crashes with a ReferenceError.',
    target: 'A logout error is passed to next. When logout succeeds, the session is destroyed.',
    glossary: [
      T('req', 'The request object. It carries the logout function and the session.'),
      ...S('next', 'callback', 'err'),
      T('session', 'The server-side record that remembers a logged-in visitor.'),
    ],
    examples: [
      E('Logout fails with "boom"', 'req.logout reports an Error("boom")', 'next is called once with that same error', 'ReferenceError: error is not defined', 'The callback parameter is err, so use err.'),
      E('Logout succeeds', 'req.logout reports no error', 'the session is destroyed', 'the session stays alive', 'Success must end the session.'),
    ],
  },

  automation_timer: {
    prompt: 'Return how many whole cycles a business finished since it last ran. Measure elapsed time safely: never negative, and never more than one hour.',
    context: 'A manager runs your business on a timer while you are away. A safe timer cannot be fooled by a clock set backwards or a giant time jump, so installing this slice is what lets you hire managers.',
    glossary: [
      T('lastRun', 'The time, in milliseconds, when the business last finished a cycle.'),
      T('now', 'The current time in milliseconds.'),
      T('intervalMs', 'How long one cycle takes, in milliseconds. It can be zero by mistake.'),
      T('elapsed', 'Already worked out for you: time since lastRun, never below zero and never above maxMs.'),
      T('maxMs', 'Already worked out for you: the most time ever counted, one hour in milliseconds.'),
      T('cycle', 'One full run of the business. Only completed cycles pay out.'),
      T('speedhack', 'Cheating by changing the computer clock so more time seems to pass.'),
    ],
    examples: [
      E('Three full cycles', 'automationCycles(0, 10000, 3000)', '3', '4', '10 seconds holds three whole 3-second cycles. The leftover second does not count.'),
      E('Backwards clock', 'automationCycles(5000, 1000, 3000)', '0', '-2', 'Time that runs backwards must count as nothing, never as negative cycles.'),
      E('Huge time jump', 'automationCycles(0, 99999999, 1000)', '3600', '99999', 'One hour is the limit, so a clock jump cannot pay out days of cycles.'),
      E('Zero interval', 'automationCycles(0, 1000, 0)', '0', 'Infinity', 'Dividing by zero would pay out forever. Return 0 instead.'),
    ],
  },
  static_path_safe: {
    prompt: 'Return true only for paths that start with a slash and never contain a parent-folder jump (two dots in a row).',
    context: 'Your server serves files from a public folder; a path like /../secret could expose private files.',
    glossary: [T('p', 'The requested path, such as /scripts/a.js.'), ...S('path traversal')],
    examples: [
      E('Normal file', "safeStaticPath('/scripts/a.js')", 'true', 'false', 'A plain path inside public is fine.'),
      E('Climbing out', "safeStaticPath('/../secret')", 'false', 'true', 'Two dots climb above the public folder.'),
      E('No leading slash', "safeStaticPath('scripts')", 'false', 'true', 'Paths must start with a slash.'),
    ],
  },
  listicle_rubric: {
    prompt: 'Return true when the list has at least five items and every item has three or more attributes.',
    context: 'This is the Project 1 grading rule: enough items, each with enough detail to show on a card.',
    glossary: [
      T('items', 'A list of objects. Each object is one entry, for example one gift.'),
      T('attribute', 'One named field on an item, such as name, price or image.'),
      T('rich', 'Already worked out for you: the items that have three or more attributes.'),
      ...S('rubric'),
    ],
    examples: [
      E('Five full items', 'listicleReady(5 items with 3 fields each)', 'true', 'false', 'The count and the detail both pass.'),
      E('Only four items', 'listicleReady(4 items with 3 fields each)', 'false', 'true', 'Five items are required.'),
      E('One thin item', 'listicleReady(5 items, one with a single field)', 'false', 'true', 'Every item needs three attributes, not just most of them.'),
    ],
  },
  sql_select_audience: {
    prompt: 'Build a database command that reads the gifts for one audience, with the audience passed separately from the SQL text.',
    context: 'Browsing by audience is a search box. Search boxes are where attackers type SQL.',
    glossary: [
      T('audience', 'The group a gift is for, typed or chosen by the visitor, such as Gamers.'),
      T('text', 'The SQL sentence sent to the database.'),
      T('values', 'The list of values that fill the numbered markers.'),
      ...S('placeholder', 'SQL injection'),
    ],
    examples: [
      E('Normal search', "selectByAudience('Gamers')", "values ['Gamers'] with a $1 marker", "text ends with the word Gamers", 'The audience is a value, not part of the sentence.'),
      E('Hostile search', "selectByAudience(\"x' OR 1=1 --\")", 'the hostile text sits only in values', 'the hostile text is inside text', 'Otherwise OR 1=1 would return every row.'),
    ],
  },
  rest_status: {
    prompt: 'Return the success status code for an HTTP method: creating something answers with the "created" code, everything else with the plain "OK" code.',
    context: 'Your API tells the browser exactly what happened. The right number lets the page react correctly.',
    glossary: [
      T('method', 'The kind of HTTP request: GET reads, POST creates, PATCH updates, DELETE removes.'),
      ...S('status code'),
      T('201', 'Created: a new record now exists.'),
      T('200', 'OK: the request worked.'),
    ],
    examples: [
      E('Create', "successStatus('POST')", '201', '200', 'POST creates a record.'),
      E('Read', "successStatus('GET')", '200', '201', 'Reading creates nothing.'),
      E('Remove', "successStatus('DELETE')", '200', '201', 'Only POST uses the created code.'),
    ],
  },
  gift_by_id: {
    prompt: 'Look up one gift by the id from the web address. Answer with status 200 and the gift when found, or status 404 and an error when not.',
    context: 'Every detail page in your empire is a lookup. Missing items must produce a clean not-found reply instead of a blank page.',
    glossary: [
      T('gifts', 'The list of all gift records.'),
      T('rawId', 'The id exactly as it appears in the URL, so it is text such as "2".'),
      T('id', 'Already worked out for you: rawId turned into a number.'),
      T('gift', 'Already worked out for you: the matching record, or undefined when none matches.'),
      ...S('status code', 'route'),
    ],
    examples: [
      E('Known id', "findGift([{ id: 2, name: 'Lamp' }], '2')", "{ status: 200, body: { id: 2, name: 'Lamp' } }", '{ status: 200, body: undefined }', 'The record is returned as the body.'),
      E('Unknown id', "findGift([{ id: 2 }], '99')", "{ status: 404, body: { error: 'not found' } }", '{ status: 200, body: undefined }', 'No match means not found.'),
      E('Non-numeric id', "findGift([{ id: 2 }], 'abc')", "{ status: 404, body: { error: 'not found' } }", 'a crash', 'The text abc is not a number, so nothing matches.'),
    ],
  },
  location_events: {
    prompt: 'Return only the events that happen at the chosen location, as a list. If none match, return an empty list.',
    context: 'Project 3 lets players pick a location and see its events, like choosing a district on your empire map.',
    glossary: [
      T('events', 'A list of event records. Each has a locationId.'),
      T('locationId', 'The id of the location the player clicked.'),
      T('filter', 'Keeping only the items that pass a test.'),
    ],
    examples: [
      E('Two matches', 'eventsForLocation(3 events, locationId 1)', 'the two events at location 1', 'all three events', 'Events at other locations must be dropped.'),
      E('No match', 'eventsForLocation([one event], locationId 9)', '[]', 'undefined', 'A list is always returned, even when it is empty.'),
    ],
  },
  countdown_label: {
    prompt: 'Turn a number of milliseconds into a label like 1d 1h (days and hours), or the text Event passed when time has run out.',
    context: 'Event cards in your community space count down to the start so players know how long they have.',
    glossary: [
      T('ms', 'Milliseconds until the event. Zero or negative means it already started.'),
      T('days', 'Already worked out for you: whole days in ms.'),
      T('hours', 'Already worked out for you: whole hours left after the days.'),
    ],
    examples: [
      E('One day and an hour', 'countdownLabel(90000000)', '"1d 1h"', '"1d"', 'Both days and hours are shown.'),
      E('Under a day', 'countdownLabel(3600000)', '"0d 1h"', '"1h"', 'Zero days still prints as 0d.'),
      E('Already passed', 'countdownLabel(-5)', '"Event passed"', '"0d 0h"', 'Negative time means the event has started.'),
    ],
  },
  update_whitelist: {
    prompt: 'Build a parameterized UPDATE for one record that includes only the allowed columns from the request body and ignores everything else.',
    context: 'Players can edit their gifts, but they must never be able to set hidden columns such as is_admin.',
    glossary: [
      T('id', 'The id of the record to update.'),
      T('fields', 'The request body: column names mapped to new values. It may contain names you do not allow.'),
      T('allowed', 'Already worked out for you: the columns that may be changed.'),
      T('keys', 'Already worked out for you: the allowed columns that were actually sent.'),
      ...S('placeholder', 'mass assignment', 'PATCH'),
    ],
    examples: [
      E('One allowed field', "buildUpdate(7, { name: 'A' })", "text sets name = $1 where id = $2, values ['A', 7]", 'the text contains the value A', 'Values go in the list, markers in the text.'),
      E('Sneaky extra field', "buildUpdate(7, { name: 'A', is_admin: true })", 'same result, is_admin is dropped', 'text mentions is_admin', 'Unknown columns must be ignored.'),
    ],
  },
  impossible_combo: {
    prompt: 'Return false when the chosen options include a pair that cannot exist together, and true otherwise.',
    context: 'Project 4 lets players customize an item. A convertible cannot also carry a roof rack, so the app warns them early.',
    glossary: [
      T('choice', 'The list of option names the player picked.'),
      T('banned', 'Already worked out for you: the pairs that may not appear together.'),
      T('combo', 'A set of options chosen together.'),
    ],
    examples: [
      E('Banned pair', "isPossibleCombo(['convertible', 'roof_rack'])", 'false', 'true', 'These two options clash.'),
      E('Safe set', "isPossibleCombo(['convertible', 'snow_pack'])", 'true', 'false', 'Neither banned pair is complete.'),
      E('Pair hidden among extras', "isPossibleCombo(['sport_tires', 'x', 'snow_pack'])", 'false', 'true', 'The clash counts even when other options sit between them.'),
    ],
  },
  calc_price: {
    prompt: 'Return the total price: the base price plus the price of every extra option.',
    context: 'Project 4 shows the price changing as options are picked, like a live quote on your storefront.',
    glossary: [
      T('base', 'The starting price before any options.'),
      T('extras', 'A list of prices, one per chosen option. May be empty.'),
      T('total', 'Base plus all extras.'),
    ],
    examples: [
      E('Two extras', 'totalPrice(100, [10, 5])', '115', '102', 'Add the prices, not how many there are.'),
      E('No extras', 'totalPrice(100, [])', '100', '0', 'The base price still applies.'),
      E('Free extra', 'totalPrice(50, [0])', '50', '0', 'A zero-cost option changes nothing.'),
    ],
  },
  trips_for_destination: {
    prompt: 'From the join table rows, return the ids of the trips that include the given destination.',
    context: 'A trip can visit many destinations and a destination appears in many trips. The join table is how your database remembers that.',
    glossary: [
      T('joins', 'The rows of the join table. Each row pairs a trip_id with a destination_id.'),
      T('destinationId', 'The destination to look up.'),
      ...S('join table'),
    ],
    examples: [
      E('Two trips visit it', 'tripsForDestination(rows, 5)', '[1, 3]', '[1, 2, 3]', 'Only rows for destination 5 count.'),
      E('Nobody visits it', 'tripsForDestination(rows, 9)', '[]', 'undefined', 'Return an empty list.'),
    ],
  },
  delete_cascade: {
    prompt: 'Return a new database object with the trip removed, plus its activities and its join rows. Leave all other trips alone.',
    context: 'If you delete a trip but leave its activities behind, orphaned rows pile up and break your pages.',
    glossary: [
      T('db', 'An object holding three lists: trips, activities and trips_destinations.'),
      T('tripId', 'The id of the trip to delete.'),
      T('activities', 'Things to do on a trip. Each has a trip_id.'),
      ...S('cascade delete', 'join table'),
    ],
    examples: [
      E('Delete trip 1', 'deleteTripCascade(db, 1)', 'trip 1, its activities and its join rows are gone', 'only the trip is gone, its activities remain', 'Children must go with the parent.'),
      E('Unknown trip', 'deleteTripCascade(db, 9)', 'the database comes back unchanged', 'an error', 'Deleting nothing is not a failure.'),
    ],
  },
  vote_increment: {
    prompt: 'Return a new list where the chosen activity has one more vote. Do not change the original list.',
    context: 'Players upvote activities for their trip. React only redraws when you give it a new list.',
    glossary: [
      T('activities', 'A list of activity objects with an id and a num_votes count.'),
      T('id', 'The id of the activity that was voted for.'),
      T('num_votes', 'How many votes an activity has so far.'),
      ...S('immutable state'),
    ],
    examples: [
      E('Vote for activity 2', 'addVote([{ id: 1, num_votes: 0 }, { id: 2, num_votes: 3 }], 2)', 'activity 2 now has 4, activity 1 still has 0', 'both activities gain a vote', 'Only the chosen activity changes.'),
      E('Original list', 'after addVote([{ id: 1, num_votes: 0 }], 1)', 'the input still shows 0 votes', 'the input was edited to 1', 'Editing the input in place breaks React updates.'),
    ],
  },
  filter_budget: {
    prompt: 'Return the trips that cost no more than the chosen budget.',
    context: 'The budget filter lets players hide trips they cannot afford.',
    glossary: [
      T('trips', 'A list of trips. Each has a total_cost.'),
      T('maxBudget', 'The most the player is willing to spend.'),
      T('total_cost', 'The full price of one trip.'),
    ],
    examples: [
      E('Cheap trip stays', 'filterTrips([cost 100, cost 900], 500)', 'only the cost-100 trip', 'both trips', 'The 900 trip is over budget.'),
      E('Exactly on budget', 'filterTrips([cost 500], 500)', 'the trip stays', 'the trip is dropped', 'At the limit still counts as within budget.'),
    ],
  },
  issues_percent: {
    prompt: 'Return the share of issues that are closed as a whole-number percent, rounded. No issues at all means 0.',
    context: 'Your progress report grades how complete a milestone is, so the number must be exact.',
    glossary: [
      T('issues', 'A list of GitHub issues. Each has a state of open or closed.'),
      T('percent', 'A number from 0 to 100.'),
      T('closed', 'An issue that has been finished.'),
    ],
    examples: [
      E('Three of four', 'completionPercent(3 closed, 1 open)', '75', '3', 'The answer is a percent, not a count.'),
      E('One of three', 'completionPercent(1 closed, 2 open)', '33', '33.333333333333336', 'Round to a whole number.'),
      E('No issues', 'completionPercent([])', '0', 'NaN', 'Dividing by zero gives NaN. Return 0 instead.'),
    ],
  },
  milestone1_points: {
    prompt: 'Score a Milestone 1 submission: add the points for each requirement that is fully met and nothing for the ones that are not.',
    context: 'Knowing the rubric lets your team check its own work before submitting.',
    glossary: [
      T('doc', 'An object with counts: features, stories, roles and reflections.'),
      T('features', 'Features listed in the README. Six or more earn 12 points.'),
      T('stories', 'User stories written. Ten or more earn 10 points.'),
      T('roles', 'Distinct user roles in the stories. One or more earns 1 point.'),
      T('reflections', 'Reflection questions answered. All 3 earn 3 points.'),
      ...S('rubric'),
    ],
    examples: [
      E('Everything met', 'milestone1Points({ features: 6, stories: 10, roles: 2, reflections: 3 })', '26', '30', 'Only these four rules are scored here.'),
      E('Five features', 'milestone1Points({ features: 5, stories: 10, roles: 1, reflections: 3 })', '14', '24', 'Five features is under the bar, so the 12 points are lost.'),
      E('Empty doc', 'milestone1Points({ features: 0, stories: 0, roles: 0, reflections: 0 })', '0', '4', 'Nothing met, nothing earned.'),
    ],
  },
  serialize_user: {
    prompt: 'Return a copy of the user without the accesstoken field, ready to store in the session.',
    context: 'Sessions are readable on every request. A token stored there can be leaked far more easily than one kept only during login.',
    glossary: [
      T('user', 'The user record loaded after login. It includes a secret accesstoken.'),
      T('accesstoken', 'The secret GitHub gave your server.'),
      T('safe', 'Already worked out for you: every field of user except accesstoken.'),
      ...S('access token'),
    ],
    examples: [
      E('Strip the token', "serializeUser({ id: 1, username: 'a', accesstoken: 't' })", "{ id: 1, username: 'a' }", "{ id: 1, username: 'a', accesstoken: 't' }", 'The token must not travel into the session.'),
      E('Blanked, not removed', 'serializeUser({ id: 1, accesstoken: "t" })', '{ id: 1 }', '{ id: 1, accesstoken: null }', 'An empty field is still a field. Remove the key entirely.'),
    ],
  },
  escape_html: {
    prompt: 'Return the text with the characters &, <, > and double quote replaced by their safe HTML codes, every time they appear.',
    context: 'Players type names and notes that show up on other players\' screens, so scripts hidden in them must be defused.',
    glossary: [
      T('s', 'The text to make safe.'),
      T('map', 'Already worked out for you: each risky character and its safe code.'),
      ...S('XSS'),
    ],
    examples: [
      E('Plain text', "escapeHtml('hello')", '"hello"', '"hello&amp;"', 'Safe text is left alone.'),
      E('Script tag', "escapeHtml('<script>alert(1)</script>')", '"&lt;script&gt;alert(1)&lt;/script&gt;"', '"&lt;script>alert(1)</script>"', 'Every < and > must be replaced, not only the first.'),
      E('Quotes', "escapeHtml('\"x\"')", '"&quot;x&quot;"', '"\\"x\\""', 'Quotes can break out of an attribute.'),
    ],
  },
  rate_limit: {
    prompt: 'Return true when a new request is allowed: fewer than limit requests happened inside the recent window.',
    context: 'Without a limit, one bot can hammer your login page or flood your daily blueprint queue.',
    glossary: [
      T('history', 'A list of times, in milliseconds, when earlier requests arrived.'),
      T('now', 'The current time in milliseconds.'),
      T('limit', 'The most requests allowed inside one window.'),
      ...S('windowMs'),
    ],
    examples: [
      E('Under the limit', 'allowRequest([1, 2], 10, 3, 100)', 'true', 'false', 'Two hits so far, three allowed.'),
      E('At the limit', 'allowRequest([1, 2, 3], 10, 3, 100)', 'false', 'true', 'Three hits already fill the limit of three.'),
      E('Old hits expire', 'allowRequest([1, 2, 3], 500, 3, 100)', 'true', 'false', 'Those hits are older than the 100 ms window.'),
    ],
  },
  csrf_check: {
    prompt: 'Return true only when both tokens exist and are exactly equal.',
    context: 'Write requests like buying a business must come from your own page, not from a trap on another site.',
    glossary: [
      T('sessionToken', 'The secret token the server stored for this visitor. It may be missing.'),
      T('bodyToken', 'The token the page sent back with the request. It may be missing.'),
      ...S('CSRF'),
    ],
    examples: [
      E('Matching tokens', "csrfValid('abc', 'abc')", 'true', 'false', 'The page proved it knows the secret.'),
      E('Different tokens', "csrfValid('abc', 'xyz')", 'false', 'true', 'A guessed token is wrong.'),
      E('Both missing', 'csrfValid(undefined, undefined)', 'false', 'true', 'undefined equals undefined, so equality alone is not enough.'),
    ],
  },
  security_headers: {
    prompt: 'Return an object of response headers that stops content-type guessing, blocks framing and hides referrer details. Do not announce the framework.',
    context: 'Headers are free armor for every page your empire serves.',
    glossary: [
      T('header', 'A name and value sent with every response that tells the browser how to behave.'),
      T('nosniff', 'Tells the browser not to guess a file\'s type.'),
      T('DENY', 'Tells the browser never to show your page inside another site\'s frame.'),
      T('no-referrer', 'Tells the browser not to share the previous page address.'),
      T('x-powered-by', 'A header that advertises the framework. Attackers use it to pick exploits.'),
    ],
    examples: [
      E('Safe headers', 'securityHeaders()', 'x-content-type-options, x-frame-options and referrer-policy are all set', '{} (empty)', 'The three protective headers must be present.'),
      E('Advertising Express', 'securityHeaders()', 'no x-powered-by key', 'x-powered-by: Express', 'Do not tell attackers which framework you run.'),
    ],
  },
  login_guard: {
    prompt: 'Return the page name for a visitor: dashboard when they are logged in (the user has an id), otherwise login.',
    context: 'Protected pages must never render for a logged-out visitor.',
    glossary: [
      T('user', 'The current visitor: an object with an id when logged in, or null or an empty object when not.'),
      T('route guard', 'A check that decides which page a visitor may see.'),
    ],
    examples: [
      E('Logged in', 'routeFor({ id: 3 })', '"dashboard"', '"login"', 'The user has an id.'),
      E('Nobody', 'routeFor(null)', '"login"', 'a crash (TypeError)', 'Check before reading user.id.'),
      E('Empty object', 'routeFor({})', '"login"', '"dashboard"', 'An empty object is truthy but has no id.'),
    ],
  },
  api_url: {
    prompt: 'Return the base address for API calls: the deployed server address in production, and the local proxy path during development.',
    context: 'The same client code must work on your laptop and on the live site.',
    glossary: [
      T('isProd', 'True when the app is running in production, false in development.'),
      T('serverUrl', 'The web address of the deployed server.'),
      T('proxy', 'A development shortcut where /api is forwarded to the local server.'),
    ],
    examples: [
      E('Production', "apiUrl(true, 'https://s.example')", '"https://s.example"', '"/api"', 'Production talks to the real server.'),
      E('Development', "apiUrl(false, 'https://s.example')", '"/api"', '"https://s.example"', 'Development uses the local proxy.'),
    ],
  },
  get_port: {
    prompt: 'Return the port number the server should listen on: the PORT setting as a number, or 3001 when it is missing or not a number.',
    context: 'Hosting platforms choose the port for you. Your server must obey, and still run locally.',
    glossary: [
      T('env', G.env),
      T('PORT', 'A configuration value holding the port. It arrives as text, such as "8080".'),
      T('port', 'The numbered doorway a server listens on.'),
    ],
    examples: [
      E('Host sets a port', "getPort({ PORT: '8080' })", '8080', '"8080"', 'Return a number, not text.'),
      E('Nothing set', 'getPort({})', '3001', 'undefined', 'Fall back to 3001 locally.'),
      E('Garbage value', "getPort({ PORT: 'abc' })", '3001', 'NaN', 'A value that is not a number cannot be used.'),
    ],
  },
  cors_options: {
    prompt: 'Return the CORS settings: allow only the client address, let cookies through, and permit the five methods GET, POST, PUT, DELETE and PATCH.',
    context: 'Your login cookie only travels when the server names exactly which site may call it.',
    glossary: [
      T('clientUrl', 'The web address of your deployed client app.'),
      T('origin', 'The website address allowed to call your server.'),
      T('credentials', 'When true, the browser may send cookies with the request.'),
      T('methods', 'The HTTP methods the server accepts, written as a comma-separated string.'),
      ...S('CORS'),
    ],
    examples: [
      E('Exact settings', "corsOptions('https://c.example')", 'origin is that address, credentials true, five methods', 'origin is *, anyone may call', 'A wildcard origin cannot be used with cookies and is unsafe.'),
      E('Forgot cookies', "corsOptions('https://c.example')", 'credentials: true is present', 'credentials is missing', 'Without it the session cookie is dropped.'),
    ],
  },
  capstone_points: {
    prompt: 'Add up the points for the finished baseline items and ignore names that are not in the rubric.',
    context: 'The Final Milestone is worth 59 baseline points. Counting them yourself shows what is still missing.',
    glossary: [
      T('done', 'A list of finished item names such as rest or deployed.'),
      T('pts', 'Already worked out for you: the points each item is worth.'),
      ...S('rubric'),
    ],
    examples: [
      E('Everything done', 'capstonePoints(all ten items)', '59', '10', 'Add the points, not how many items there are.'),
      E('Two items', "capstonePoints(['rest', 'deployed'])", '23', '2', 'REST is worth 15 and deployment 8.'),
      E('Made-up item', "capstonePoints(['bogus'])", '0', 'NaN', 'Unknown names earn nothing and must not break the sum.'),
    ],
  },
  score_percent: {
    prompt: 'Return the rounded percent of points earned out of points required. Stretch points may push it above 100. If nothing is required, return 0.',
    context: 'Stretch features let a submission score over 100 percent.',
    glossary: [
      T('earned', 'Points the submission received.'),
      T('required', 'Points needed for full marks.'),
      T('stretch', 'Optional extra features that add bonus points.'),
    ],
    examples: [
      E('Partial', 'scorePercent(8, 10)', '80', '0.8', 'The answer is a percent, not a fraction.'),
      E('With stretch', 'scorePercent(12, 10)', '120', '100', 'Do not cap the result at 100.'),
      E('Nothing required', 'scorePercent(5, 0)', '0', 'Infinity', 'Dividing by zero must not leak out.'),
    ],
  },
  within_extension: {
    prompt: 'Return true when the work was submitted on time or within 48 hours after the deadline.',
    context: 'Late work still counts inside the automatic 48-hour extension, so players know whether to hurry.',
    glossary: [
      T('dueMs', 'The deadline as a time in milliseconds.'),
      T('submittedMs', 'When the work was handed in, in milliseconds.'),
      T('extension', 'The grace period after the deadline: 48 hours.'),
    ],
    examples: [
      E('One day late', 'withinExtension(0, 24 hours in ms)', 'true', 'false', 'Inside the 48-hour grace period.'),
      E('Exactly 48 hours', 'withinExtension(0, 48 hours in ms)', 'true', 'false', 'The boundary itself still counts.'),
      E('Three days late', 'withinExtension(0, 72 hours in ms)', 'false', 'true', 'Past the extension.'),
    ],
  },
  demo_ready: {
    prompt: 'Return true only when the app is deployed, has all ten baseline features, and has at least two custom features.',
    context: 'This is the last checklist before Demo Day: one missing piece and the demo is not ready.',
    glossary: [
      T('app', 'An object with deployed (true or false), baseline (a count) and customs (a count).'),
      T('baseline', 'The ten required features everyone must build.'),
      T('customs', 'Extra custom features. At least two are needed.'),
      T('deployed', 'True when the app is live on a hosting service.'),
    ],
    examples: [
      E('Ready', 'demoReady({ deployed: true, baseline: 10, customs: 2 })', 'true', 'false', 'Every bar is met.'),
      E('Not deployed', 'demoReady({ deployed: false, baseline: 10, customs: 3 })', 'false', 'true', 'A demo needs a live app.'),
      E('One custom feature', 'demoReady({ deployed: true, baseline: 10, customs: 1 })', 'false', 'true', 'Two custom features are required.'),
    ],
  },
};

export const TRANSFER_BRIEFINGS = {
  lemonade_profit: {
    title: 'Bottled Lemonade Net Profit',
    summary: 'Same profit idea, applied to bottled lemonade sold from your stand.',
    niche: 'lemonade',
    prompt: 'Return the profit from a day of bottled lemonade: each bottle sold earns its price minus the ice that chilled it. Partial or negative bottle counts sell nothing.',
    context: 'You just solved profit per cup. Your stand also sells chilled bottles, and the same price-minus-cost idea applies with new names, which checks you understood the formula and did not memorize it.',
    glossary: [
      T('bottlesSold', 'How many bottles you tried to sell. Bad data can make this fractional or negative.'),
      T('bottlePrice', 'Money received per bottle, in dollars.'),
      T('iceCost', 'Money spent on ice to chill one bottle, in dollars.'),
      T('n', 'The whole number of bottles really sold, never below zero. Already worked out for you.'),
      T('net profit', 'Money in minus money out.'),
    ],
    examples: [
      E('Normal day', 'standNetProfit(4, 10, 3)', '28', '37', 'Each bottle earns 10 - 3 = 7, and 4 bottles earn 28. Subtracting the ice once gives 37.'),
      E('Negative bottles', 'standNetProfit(-1, 10, 3)', '0', '-7', 'You cannot sell a negative number of bottles.'),
    ],
  },
};
