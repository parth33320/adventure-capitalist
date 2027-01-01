import { ZONES } from './territory';
import { CYBER_SLICES } from './waves';
import { totalSlots, hardenedCount } from './mastery';

// The guided "what to do next" ladder. Pure: reads the Empire state and returns one objective.
// Each objective has a short title, one line of detail, and the actions that finish it.
export const OBJECTIVE_COUNT = 6;
const PHYSICAL = ['turret', 'guard', 'barricade'];

export const SLICES = {
  lemonade: 'lemonade_profit',
  automation: 'automation_timer',
  atelier: 'fashion_affixes',
};

const has = (state, id) => !!state.features.mounted[id];
const cyberInstalled = state => Object.keys(state.features.mounted).some(id => CYBER_SLICES.includes(id));
const installedCount = state => Object.keys(state.features.mounted).length;

export function objectiveChecks(state) {
  const lemon = state.businesses.lemonade_stand;
  return [
    state.balance.amount > 0 || !!(lemon && lemon.lastRun) || installedCount(state) > 0,
    has(state, SLICES.lemonade),
    has(state, SLICES.automation),
    state.town.defenses.some(d => PHYSICAL.includes(d.kind)),
    state.town.waveCount > 0 || ((state.raids && state.raids.history) || []).length > 0,
    has(state, SLICES.atelier) && cyberInstalled(state) && installedCount(state) >= ZONES[1].min,
  ];
}

export function nextObjective(state) {
  const done = objectiveChecks(state);
  const step = done.findIndex(d => !d);
  if (step === -1) {
    return { step: OBJECTIVE_COUNT, total: OBJECTIVE_COUNT, done: true, title: 'Starter path complete', detail: 'Open the roadmap to pick your next build.', actions: [{ kind: 'roadmap', label: 'Roadmap: build next' }] };
  }
  const base = { step: step + 1, total: OBJECTIVE_COUNT, done: false };
  switch (step) {
    case 0: return { ...base, title: 'Tap the Lemonade stand', detail: 'Tap its icon or progress bar to earn your first dollar.', actions: [{ kind: 'stores', label: 'Show my stores' }] };
    case 1: return { ...base, title: 'Install Lemonade Profit Route', detail: 'Open Build, pass the tests, then install it to double lemonade income.', actions: [{ kind: 'build', id: SLICES.lemonade, label: 'Open Lemonade Profit Route' }] };
    case 2: return { ...base, title: 'Unlock your first manager', detail: 'Install Automation Timer, then hire a manager to run the stand for you.', actions: [{ kind: 'build', id: SLICES.automation, label: 'Open Automation Timer' }] };
    case 3: return { ...base, title: 'Place a turret or guard', detail: 'Choose a defense, then tap a highlighted tile next to a road.', actions: [{ kind: 'tool', tool: 'guard', label: 'Place a guard ($80)' }, { kind: 'tool', tool: 'turret', label: 'Place a turret ($200)' }] };
    case 4: return { ...base, title: 'Test your defense', detail: 'Start a wave now, or play a Skirmish against an AI rival.', actions: [{ kind: 'wave', label: 'Start wave now' }, { kind: 'skirmish', label: 'Play a Skirmish' }] };
    default: {
      const missing = [];
      if (!has(state, SLICES.atelier)) missing.push('Fashion Atelier');
      if (!cyberInstalled(state)) missing.push('a security upgrade');
      if (installedCount(state) < ZONES[1].min) missing.push(`the Oceans zone (${ZONES[1].min - installedCount(state)} more installs)`);
      return { ...base, title: 'Grow your empire', detail: `Still to unlock: ${missing.join(', ')}.`, actions: [{ kind: 'roadmap', label: 'Roadmap: build next' }] };
    }
  }
}

// Locked features a player can earn next, in the order they usually arrive. Only unfinished ones.
export function roadmap(state) {
  const n = installedCount(state);
  const mounted = state.features.mounted;
  const items = [
    { id: 'automation', title: 'Managers', how: 'Install Automation Timer, then hire managers to run stores while you code.', done: has(state, SLICES.automation), build: SLICES.automation },
    { id: 'coupon', title: 'Free build coupons', how: 'Reach Level 3 on any code card. Each coupon places one defense for $0.', done: totalSlots(mounted) > 0 },
    { id: 'slider', title: 'Power slider (0 to 5)', how: 'Reach Level 4 on a code card for an extra income or defense boost.', done: hardenedCount(mounted) > 0 },
    { id: 'atelier', title: 'Fashion Atelier garments', how: 'Install the Atelier Affix Table. Garments roll 2 to 6 affixes for the Movie Studio and Hockey Team.', done: has(state, SLICES.atelier), build: SLICES.atelier },
    { id: 'security', title: 'Security upgrades and firewall power', how: 'Install sql_insert, patch_ownership, rate_limit or a lab8 fix. Each one strengthens every firewall node.', done: Object.keys(mounted).some(id => CYBER_SLICES.includes(id)), build: 'sql_insert' },
    ...ZONES.slice(1).map(z => ({ id: `zone-${z.id}`, title: `${z.name} zone`, how: `Install ${z.min} upgrades in total (${Math.max(0, z.min - n)} to go).`, done: n >= z.min })),
  ];
  return items.filter(i => !i.done);
}
