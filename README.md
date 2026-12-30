# Adventure Capitalist Game

This game was built on React + Redux. It was inspired from http://en.gameslol.net/adventure-capitalist-1086.html

This game is responsive, so it works on Desktop, Tablet and Mobile.

## Demo
https://than1089.github.io/adventure-capitalist/

## Dependencies
This game has minimum dependencies, no 3rd UI or game engine
- React
- Redux
- uuid

## Installation
```
yarn install
yarn start
```

## Technical explanation
This game has multiple busnesses. With managers, each business will be able to run independently and automatically.

The approach is to use `State Mangement - Redux` along with React to build components, all logics rely on the store state. Ex: which businesses, managers are available; increase/decrease total earning by events.

This game is only front-end, there can be a back-end part for users to play on multiple devices without losing data in the to-do features.

### Available businesses and managers
Available businesses and managers are calculated simply by comparing their price to `total earning`.

### Count Down and Progress Bar
They are calculated by `Date object` of JavavaScirpt, so it's more accurate.

I was trying with `setInterval` with `1000` miliseconds for the CountDown, and `CSS3 animation` for the Progress Bar. But they are not reliable.

### How to run businesses automantically with managers
When the countdown reaches zero, the `Business` component will check if it has manager and triggers a new run.

### Continuous Progress when leaving
The app will cache the state and leaving time when the user closes the game. When going back,
the latest state will be loaded, check `src/redux/store.js`

Based on `current time` and `close time`, we can calculate the earning. See `src/utils/game.js`

The running businesses in the middle will be kept. Ex: you have a business with `1 hour` taken time. It already run `30 mins`. If you close the browser for `15 mins`, when getting back you will see the progress at `45 mins`

## To-do features if I spend more time on this project
- Buy X3, X10, X100 and Buy Max.
- Design game assets, images. I only use css to style this game, but it's better to have graphic design to help the game looks more attractive for users.
- Implement login with Facebook and post data to back-end when leaving, so users can play on multiple devices without starting from the beginning on a new device.

## Empire.TDD build layer

The game now has a self-constructing sandbox. Open **Build** in the sidebar to write the code that mounts a feature onto your empire.

- `src/engine/sandbox.js` and `tddRunner.js`: in-browser evaluator and Red/Green runner (unit, integration, regression, security). The sandbox blocks risky APIs but is not a hard security boundary; player code only runs in the player's own tab.
- `src/engine/blueprints.js`: baseline slices (routing, SQL injection, validation, ownership checks, and the three Lab 8 fixes). Reference solutions are in `blueprintSolutions.js` and are used by tests only.
- `src/engine/director.js`: capped mercy drops, anti-arbitrage clamp, trace log, rule learning.
- `src/engine/bots.js`, `balanceSim.js`, `dice.js`: bell-curve rivals, offline balance simulation, weighted quarter odds, Shark Tank and debt math. Their screens live in the **Command** sheet (Quarter, Debt, Raids, Career).
- `src/engine/pitch.js`: pitch sanitizing, clustering, and the Proof-of-Learning ticket gate.
- `scripts/daily-blueprint.js` and `.github/workflows/daily-blueprint.yml`: once-a-day Gemini job that opens a **draft** PR. Secrets (`GEMINI_API_KEY`, `NOTIFY_EMAIL`, `NOTIFY_PHONE`, `SMTP_URL`) live only in GitHub Actions Secrets.

Scripts: `npm start` (port 3000), `npm test`, `npm run build`.
### Command sheet and map
- **Quarter:** transparent weighted odds, 30-second market cooldown, Shark Tank offers (ownership never below 51%, 2-minute income burst).
- **Debt:** borrow against a limit, interest compounds every 10 seconds, status shown as a text label.
- **Raids:** active targets only, matched power bracket, stake risk, 15-minute recovery shield, bounty on serial raiders. Incoming raids start an optional packet-deflection action (mouse or arrow keys) or a "brace" button. Rivals are local bell-curve bots, not other players.
- **Career:** Engineer to CEO through five hands-on boards (sprint triage, release sequencing, roadmap balancing, capital allocation, board pitch). Each rank adds +10% business income.
- **Territory map:** top-down strip under your balance. Roads, Oceans, Skies and Planets open at 0, 5, 12 and 24 mounted features.

### WEB103 coverage
Units 1 to 10 each have slices (`src/engine/curriculum.js` plus `blueprints.js`), including the Project 1 to 4 rubrics, Milestone 1 and Final Milestone scoring, grading math, the 48-hour extension, and security hardening (XSS escaping, rate limiting, CSRF, headers, CORS, mass assignment, path traversal). Course slides and lab text were not copied; prompts are original.
