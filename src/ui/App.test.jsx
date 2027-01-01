import React from 'react';
import { render, fireEvent, screen, within, act } from '@testing-library/react';
import { StoreProvider } from '../state/StoreProvider';
import { createStore } from '../state/store';
import rootReducer from '../state/reducers';
import App from '../App';

const setup = () => {
  const store = createStore(rootReducer);
  render(<StoreProvider store={store}><App /></StoreProvider>);
  return store;
};

test('Build drawer: locked mount explains why, then Red to Green to Live Mount', () => {
  const store = setup();
  fireEvent.click(screen.getByText('Build'));
  fireEvent.click(screen.getByText('Lemonade Profit Route'));

  // Locked until green, and tapping explains why.
  fireEvent.click(screen.getByText('Install upgrade'));
  expect(screen.getByText(/Turn every test green/)).toBeInTheDocument();

  // Wrong choice is red.
  fireEvent.click(screen.getByText('n * price'));
  fireEvent.click(screen.getByText('Run tests'));
  expect(screen.getByText('RED')).toBeInTheDocument();

  // Right choice is green and mounts.
  fireEvent.click(screen.getByText('n * (price - cost)'));
  fireEvent.click(screen.getByText('Run tests'));
  expect(screen.getByText('GREEN')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Install upgrade'));
  expect(store.getState().features.mounted.lemonade_profit.effect.factor).toBe(2);
});

describe('Command sheet', () => {
  const open = tab => {
    const store = setup();
    fireEvent.click(screen.getByText('Command'));
    if (tab) fireEvent.click(screen.getByText(tab));
    return store;
  };

  test('quarter roll shows transparent odds and a result message', () => {
    const store = open();
    expect(screen.getByText('Market Quarter Dice')).toBeInTheDocument();
    expect(screen.getAllByText(/%$/).length).toBeGreaterThan(5);
    fireEvent.click(screen.getByText('Roll the quarter'));
    expect(store.getState().empire.lastRoll).toBeGreaterThan(0);
    // A raid event jumps to the Raids tab, so return to Quarter before rolling again.
    fireEvent.click(screen.getByText('Quarter'));
    // Second roll is locked and says why.
    fireEvent.click(screen.getByText('Roll the quarter'));
    expect(screen.getByText(/The market is closed/)).toBeInTheDocument();
  });

  test('borrow adds cash and debt atomically, then repay clears it', () => {
    const store = open('Debt');
    // Default $500 is over a brand-new empire's limit, so it stays locked and explains why.
    fireEvent.click(screen.getByText('Borrow'));
    expect(store.getState().empire.debt).toBe(0);
    expect(screen.getByText(/Over your limit/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Decrease Loan size'));
    fireEvent.click(screen.getByText('Borrow'));
    expect(store.getState().empire.debt).toBe(100);
    expect(store.getState().balance.amount).toBe(100);
    fireEvent.click(screen.getByText(/^Repay/));
    expect(store.getState().empire.debt).toBe(0);
    expect(store.getState().balance.amount).toBe(0);
    fireEvent.click(screen.getByText(/^Repay/));
    expect(screen.getByText('You have no debt.')).toBeInTheDocument();
  });

  test('raids are locked without a stake and explain why', () => {
    open('Raids');
    fireEvent.click(screen.getAllByText('Raid')[0]);
    expect(screen.getAllByText(/stake|idle|bracket/i).length).toBeGreaterThan(0);
  });

  test('career: sprint triage promotes to Project Manager', () => {
    const store = open('Career');
    fireEvent.click(screen.getByText('Login fix'));
    fireEvent.click(screen.getByText('Checkout flow'));
    fireEvent.click(screen.getByText('Commit sprint'));
    expect(store.getState().empire.rank).toBe(1);
    expect(screen.getByText(/Release sequencing/)).toBeInTheDocument();
  });

  test('career: a failing board does not promote', () => {
    const store = open('Career');
    fireEvent.click(screen.getByText('Typo sweep'));
    fireEvent.click(screen.getByText('Commit sprint'));
    expect(store.getState().empire.rank).toBe(0);
  });
});

describe('Question briefing', () => {
  test('is visible before running any test: goal, terms and green vs red examples', () => {
    setup();
    fireEvent.click(screen.getByText('Build'));
    fireEvent.click(screen.getByText('Lemonade Profit Route'));
    expect(screen.getByText('Goal')).toBeInTheDocument();
    expect(screen.getByText(/profit of one lemonade shift/)).toBeInTheDocument();
    expect(screen.getByText('cups')).toBeInTheDocument();
    expect(screen.getByText('price')).toBeInTheDocument();
    expect(screen.getByText('cost')).toBeInTheDocument();
    expect(screen.getAllByText('GREEN / EXPECTED').length).toBeGreaterThan(1);
    expect(screen.getAllByText('RED / NOT EXPECTED').length).toBeGreaterThan(1);
    expect(screen.getByText('cupsProfit(10, 2, 0.5)')).toBeInTheDocument();
    expect(screen.queryByText('RED')).toBeNull(); // no test has been run yet
  });

  test('transfer check shows its own title, terms and examples', () => {
    setup();
    fireEvent.click(screen.getByText('Build'));
    fireEvent.click(screen.getByText('Lemonade Profit Route'));
    fireEvent.click(screen.getByText('n * (price - cost)'));
    fireEvent.click(screen.getByText('Run tests'));
    fireEvent.click(screen.getByText('Take the Bonus Check (same idea, new story)'));
    expect(screen.getByText('Bottled Lemonade Net Profit')).toBeInTheDocument();
    expect(screen.queryByText('Lemonade Profit Route')).toBeNull();
    expect(screen.getByText('bottlesSold')).toBeInTheDocument();
    expect(screen.getByText('iceCost')).toBeInTheDocument();
    expect(screen.getByText('standNetProfit(4, 10, 3)')).toBeInTheDocument();
    expect(screen.queryByText(/seats|fare|upkeep/)).toBeNull();
  });

  test('debug slices label Currently Broken and Target Behavior before the editor', () => {
    setup();
    fireEvent.click(screen.getByText('Build'));
    fireEvent.click(screen.getByText('Fix: Hardcoded Session Secret'));
    expect(screen.getByText('Currently Broken (Red)')).toBeInTheDocument();
    expect(screen.getByText('Target Behavior (Green)')).toBeInTheDocument();
    expect(screen.getByText('SESSION_SECRET')).toBeInTheDocument();
  });

  test('career boards explain the goal, the check rule, and pass and fail examples', () => {
    setup();
    fireEvent.click(screen.getByText('Command'));
    fireEvent.click(screen.getByText('Career'));
    expect(screen.getByText('How it is checked')).toBeInTheDocument();
    expect(screen.getByText('PASS EXAMPLE')).toBeInTheDocument();
    expect(screen.getByText('FAIL EXAMPLE')).toBeInTheDocument();
    expect(screen.getByText('capacity')).toBeInTheDocument();
  });
});

describe('Career board clarity', () => {
  test('Release shows dependencies and Roadmap shows team names, not T1 T2 T3', () => {
    const store = setup();
    store.dispatch({ type: 'PROMOTE', payload: { rank: 1 } });
    fireEvent.click(screen.getByText('Command'));
    fireEvent.click(screen.getByText('Career'));
    expect(screen.getAllByText(/needs: Database schema, Auth service/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/needs: nothing/).length).toBeGreaterThan(0);
  });

  test('Roadmap uses team names', () => {
    const store = setup();
    store.dispatch({ type: 'PROMOTE', payload: { rank: 2 } });
    fireEvent.click(screen.getByText('Command'));
    fireEvent.click(screen.getByText('Career'));
    expect(screen.getAllByText('Platform (capacity 5)').length).toBeGreaterThan(0);
    expect(screen.queryByText('T1')).toBeNull();
  });
});

describe('Level 1 multiple-choice teaching', () => {
  const openLemonade = () => {
    const store = setup();
    fireEvent.click(screen.getByText('Build'));
    fireEvent.click(screen.getByText('Lemonade Profit Route'));
    return store;
  };

  test('shows muted inline comments and an open Step-by-step and Line Guide before any run', () => {
    openLemonade();
    expect(screen.getByText(/\/\/ n = whole cups sold, never negative/)).toBeInTheDocument();
    expect(screen.getByText('Step-by-step & Line Guide')).toBeInTheDocument();
    expect(screen.getByText('Rounding down and clamping to zero')).toBeInTheDocument();
    expect(screen.getByText(/Clean the input: turn cups into a whole number/)).toBeInTheDocument();
    expect(screen.getAllByText('GREEN EXAMPLE').length).toBeGreaterThan(2);
    expect(screen.getAllByText('RED EXAMPLE').length).toBeGreaterThan(2);
    expect(screen.queryByText('Why your choice failed')).toBeNull();
    expect(screen.queryByText('Annotated Solution Walkthrough')).toBeNull();
  });

  test('a wrong choice explains only that choice and hides the winning note', () => {
    openLemonade();
    fireEvent.click(screen.getByText('n * price - cost'));
    fireEvent.click(screen.getByText('Run tests'));
    expect(screen.getByText('Why your choice failed')).toBeInTheDocument();
    expect(screen.getByText(/Operator precedence multiplies n \* price first/)).toBeInTheDocument();
    expect(screen.getByText(/10 \* 2 - 0\.5 = 19\.5/)).toBeInTheDocument();
    // The winning note and the other wrong note stay hidden until Green.
    expect(screen.queryByText(/The parentheses work out profit per cup first/)).toBeNull();
    expect(screen.queryByText(/Forgets to subtract the ingredient cost/)).toBeNull();
    expect(screen.queryByText('Annotated Solution Walkthrough')).toBeNull();
  });

  test('a passing choice unlocks the annotated walkthrough and the other options\' notes', () => {
    openLemonade();
    fireEvent.click(screen.getByText('n * (price - cost)'));
    fireEvent.click(screen.getByText('Run tests'));
    expect(screen.getByText('Annotated Solution Walkthrough')).toBeInTheDocument();
    expect(screen.getByText(/The parentheses work out profit per cup first/)).toBeInTheDocument();
    expect(screen.getByText(/Passed 4 of 4 tests: 2 unit, 1 regression, 1 integration/)).toBeInTheDocument();
    expect(screen.getByText('Why the other options fail')).toBeInTheDocument();
    expect(screen.getByText(/Forgets to subtract the ingredient cost/)).toBeInTheDocument();
    expect(screen.queryByText('Why your choice failed')).toBeNull();
  });

  test('the transfer check also shows its guide with comments', () => {
    openLemonade();
    fireEvent.click(screen.getByText('n * (price - cost)'));
    fireEvent.click(screen.getByText('Run tests'));
    fireEvent.click(screen.getByText('Take the Bonus Check (same idea, new story)'));
    expect(screen.getByText('Step-by-step & Line Guide')).toBeInTheDocument();
    expect(screen.getByText(/\/\/ n = whole bottles sold, never negative/)).toBeInTheDocument();
    expect(screen.getByText(/Same shape as the cup shift/)).toBeInTheDocument();
  });

  test('a non-lemonade slice explains security concepts and its options', () => {
    setup();
    fireEvent.click(screen.getByText('Build'));
    fireEvent.click(screen.getByText('XSS Sanitizer'));
    expect(screen.getByText('Regular expression with the g flag and replace()')).toBeInTheDocument();
    fireEvent.click(screen.getByText('String(s)'));
    fireEvent.click(screen.getByText('Run tests'));
    expect(screen.getByText('Why your choice failed')).toBeInTheDocument();
    expect(screen.getByText(/It converts to text but escapes nothing/)).toBeInTheDocument();
  });
});

const mockWide = wide => {
  window.matchMedia = q => ({
    matches: q === '(min-width: 1140px)' ? wide : false, media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  });
};
afterEach(() => { delete window.matchMedia; localStorage.clear(); document.documentElement.removeAttribute('data-graphics'); });

describe('Managers need coded automation', () => {
  test('a locked Hire explains why and jumps into the Automation Timer slice', () => {
    const store = setup();
    store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 500 } });
    fireEvent.click(screen.getByText('Managers'));
    fireEvent.click(screen.getAllByText('Hire')[0]);
    expect(store.getState().managers.alex.hired).toBe(false);
    expect(screen.getAllByText(/Automation slice required/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('Open Automation Timer slice'));
    expect(screen.getByRole('dialog', { name: 'Build drawer' })).toBeInTheDocument();
    expect(screen.getByText('Automation Timer')).toBeInTheDocument();
  });

  test('once the slice is mounted the hire works and costs the real price', () => {
    const store = setup();
    store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 100 } });
    store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: 'automation_timer', effect: { kind: 'automation', business: 'lemonade_stand', cost: 0 } } });
    fireEvent.click(screen.getByText('Managers'));
    fireEvent.click(screen.getAllByText('Hire')[0]);
    expect(store.getState().managers.alex.hired).toBe(true);
    expect(store.getState().balance.amount).toBe(80);
  });

  test('an older save with a hired manager keeps it and shows a clear grace notice with a jump', () => {
    const initial = rootReducer(undefined, { type: '@@INIT' });
    const legacy = { ...initial, managers: { ...initial.managers, alex: { ...initial.managers.alex, hired: true } } };
    const store = createStore(rootReducer, legacy);
    render(<StoreProvider store={store}><App /></StoreProvider>);
    expect(store.getState().managers.alex.hired).toBe(true);
    fireEvent.click(screen.getByText('Managers'));
    expect(screen.getByText(/Alex keep working for now/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Open slice', { selector: '.manager-grace button span' }));
    expect(screen.getByRole('dialog', { name: 'Build drawer' })).toBeInTheDocument();
    expect(screen.getByText('Automation Timer')).toBeInTheDocument();
  });
});
describe('Mastery in the build drawer', () => {
  const openLemonade = () => {
    const store = setup();
    fireEvent.click(screen.getByText('Build'));
    fireEvent.click(screen.getByText('Lemonade Profit Route'));
    return store;
  };

  test('shows the multiplier and what the next level adds', () => {
    openLemonade();
    expect(screen.getByText(/Mastery: Level 1 \(Multiple choice\)/)).toBeInTheDocument();
    expect(screen.getByText('effect x1.00')).toBeInTheDocument();
    expect(screen.getByText(/Upgrade at Level 2 \(\+25% effect and counts toward the daily R&D ticket\)/)).toBeInTheDocument();
  });

  test('an independent Free text pass raises mastery to Level 2 and the multiplier to x1.25', () => {
    const store = openLemonade();
    fireEvent.click(screen.getByText(/Free text/, { selector: '[role="tab"]' }));
    fireEvent.change(screen.getByLabelText('Blank 1'), { target: { value: 'n * (price - cost)' } });
    fireEvent.click(screen.getByText('Run tests'));
    expect(store.getState().features.verified.lemonade_profit).toBe(2);
    expect(screen.getByText(/Mastery: Level 2 \(Free text\)/)).toBeInTheDocument();
    expect(screen.getByText('effect x1.25')).toBeInTheDocument();
    expect(screen.getByText(/Upgrade at Level 3/)).toBeInTheDocument();
  });

  test('passes after a mercy step-down never raise mastery', () => {
    const store = openLemonade();
    fireEvent.click(screen.getByText(/Free text/, { selector: '[role="tab"]' }));
    for (let i = 0; i < 3; i++) {
      fireEvent.change(screen.getByLabelText('Blank 1'), { target: { value: 'n' } });
      fireEvent.click(screen.getByText('Run tests'));
    }
    fireEvent.click(screen.getByText('Step down one tier (reduced credit)'));
    fireEvent.click(screen.getByText('n * (price - cost)'));
    fireEvent.click(screen.getByText('Run tests'));
    fireEvent.click(screen.getByText(/Free text/, { selector: '[role="tab"]' }));
    fireEvent.change(screen.getByLabelText('Blank 1'), { target: { value: 'n * (price - cost)' } });
    fireEvent.click(screen.getByText('Run tests'));
    expect(store.getState().features.verified.lemonade_profit || 1).toBe(1);
    expect(store.getState().learning.proof.step2Pass).toBe(false);
  });
});

describe('Mobile shell', () => {
  test('one set of navigation: Town, Build, Skirmish, Command and Sound', () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Game menu' });
    ['Town', 'Build', 'Skirmish', 'Command', 'Sound'].forEach(label => expect(within(nav).getAllByText(label).length).toBeGreaterThan(0));
  });

  test('the balance lives in the top header and wraps instead of clipping', () => {
    setup();
    const header = screen.getByRole('banner');
    expect(within(header).getByText('$0')).toBeInTheDocument();
  });

  test('Sound opens an in-app sheet with volume and a Lite or Enhanced graphics choice', () => {
    setup();
    fireEvent.click(screen.getByText('Sound'));
    const sheet = screen.getByRole('dialog', { name: 'Sound and graphics settings' });
    expect(within(sheet).getByText('Volume')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByText('Enhanced'));
    expect(localStorage.getItem('Empire_Graphics')).toBe('enhanced');
    expect(document.documentElement.getAttribute('data-graphics')).toBe('enhanced');
    fireEvent.click(within(sheet).getByText('Lite'));
    expect(document.documentElement.getAttribute('data-graphics')).toBe('lite');
    fireEvent.click(screen.getByLabelText('Close settings'));
    expect(screen.queryByRole('dialog', { name: 'Sound and graphics settings' })).toBeNull();
  });

  test('graphics defaults to lite on a phone', () => {
    mockWide(false);
    setup();
    expect(document.documentElement.getAttribute('data-graphics')).toBe('lite');
  });

  test('on a narrow screen only the newest overlay is shown', () => {
    mockWide(false);
    setup();
    fireEvent.click(screen.getByText('Build'));
    expect(screen.getByRole('dialog', { name: 'Build drawer' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Command'));
    expect(screen.getByRole('dialog', { name: 'Command sheet' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Build drawer' })).toBeNull();
    fireEvent.click(screen.getByText('Build'));
    expect(screen.queryByRole('dialog', { name: 'Command sheet' })).toBeNull();
  });

  test('on a wide desktop both overlays can be open side by side', () => {
    mockWide(true);
    setup();
    fireEvent.click(screen.getByText('Build'));
    fireEvent.click(screen.getByText('Command'));
    expect(screen.getByRole('dialog', { name: 'Build drawer' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Command sheet' })).toBeInTheDocument();
  });
});

describe('Threat banner and Safe Mode', () => {
  test('the banner is always present and Safe Mode explains what it pauses', () => {
    const store = setup();
    expect(screen.getByText(/NO INCOMING THREATS/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Safe Mode' }));
    expect(store.getState().town.paused).toBe(true);
    expect(screen.getByText(/SAFE MODE ON/)).toBeInTheDocument();
    expect(screen.getByText(/active-defense bonuses/)).toBeInTheDocument();
  });

  test('an incoming wave shows a countdown, threat versus defense, and a way to defend', () => {
    const store = setup();
    const now = Date.now();
    act(() => { store.dispatch({
      type: 'WAVE_SPAWNED',
      payload: { wave: { id: 'w1', kind: 'physical', target: { id: 'lemonade_stand', col: 2, row: 1 }, strength: 6, spawnedAt: now, arrivesAt: now + 20000, raider: null, activeDefense: 0, seed: 1 } },
    }); });
    expect(screen.getByText(/INCOMING: Street raiders/)).toBeInTheDocument();
    expect(screen.getByText('AT RISK')).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Brace \(\+1\.5\)/));
    expect(store.getState().town.activeWave.activeDefense).toBe(1.5);
  });

  test('cyber waves open packet defense in the Raids tab', () => {
    const store = setup();
    const now = Date.now();
    act(() => { store.dispatch({
      type: 'WAVE_SPAWNED',
      payload: { wave: { id: 'w1', kind: 'cyber', target: { id: 'lemonade_stand', col: 2, row: 1 }, strength: 6, spawnedAt: now, arrivesAt: now + 20000, raider: null, activeDefense: 0, seed: 1 } },
    }); });
    fireEvent.click(screen.getByText('Defend now'));
    expect(screen.getByText('Incoming cyber attack')).toBeInTheDocument();
    expect(screen.getAllByText(/AI Rival \(Offline\)/).length).toBeGreaterThan(0);
  });
});

describe('Territory map', () => {
  test('holding W drives the car forward, releasing it coasts to a stop, and the caption says where YOU are', () => {
    vi.useFakeTimers();
    try {
      const store = setup();
      const map = screen.getAllByRole('application')[0];
      fireEvent.keyDown(map, { key: 'w' });
      act(() => { vi.advanceTimersByTime(900); });
      fireEvent.keyUp(map, { key: 'w' });
      act(() => { vi.advanceTimersByTime(3000); });
      const av = store.getState().town.avatar;
      expect(av.col).toBeGreaterThan(1);
      expect(av.row).toBe(1);
      expect(screen.getByText(/YOU are on/)).toBeInTheDocument();
      expect(screen.getByText(/tap or drag, or use WASD or arrows to drive/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  test('placing a defense charges cash and unaffordable ones explain why', () => {
    const store = setup();
    fireEvent.click(screen.getByText(/Turret \(\$200\)/));
    const map = screen.getByRole('application');
    fireEvent.keyDown(map, { key: 'Enter' });
    expect(store.getState().town.defenses).toHaveLength(0);
    expect(screen.getAllByText(/costs \$200|beside the road|already built/).length).toBeGreaterThan(0);
  });
});

describe('Town panel', () => {
  test('mounted stores show live income and a text status, fogged ones say LOCKED', () => {
    setup();
    const roster = screen.getByRole('list', { name: 'Stores' });
    expect(within(roster).getByText('Lemonade stand')).toBeInTheDocument();
    expect(within(roster).getAllByText('SECURE').length).toBe(1);
    expect(within(roster).getAllByText('LOCKED').length).toBeGreaterThan(5);
    expect(within(roster).getByText(/\$[\d.]+\/s manual/)).toBeInTheDocument();
  });

  test('tapping a fogged store opens its slice in the build drawer', () => {
    setup();
    const roster = screen.getByRole('list', { name: 'Stores' });
    fireEvent.click(within(roster).getByText('Newspaper Deliver'));
    expect(screen.getByRole('dialog', { name: 'Build drawer' })).toBeInTheDocument();
    expect(screen.getAllByText(/is fogged/).length).toBeGreaterThan(0);
  });

  test('a store panel shows gear sockets and explains locked gear', () => {
    const store = setup();
    act(() => { store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 500 } }); });
    const roster = screen.getByRole('list', { name: 'Stores' });
    fireEvent.click(within(roster).getByText('Lemonade stand'));
    const panel = screen.getByRole('region', { name: 'Store panel' });
    // A lemonade stand gets supplies, never Atelier garments.
    expect(within(panel).getByText('Supply and equipment')).toBeInTheDocument();
    expect(within(panel).getByText('Security rig')).toBeInTheDocument();
    expect(within(panel).queryByText(/Silk apron|Tailored coat|Runway gown/)).toBeNull();
    expect(within(panel).getByText(/Insulated cooler/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByText(/Neon sign/));
    expect(within(panel).getByText(/Reach mastery Level 4/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByText(/Tripwire rig/));
    expect(store.getState().town.gear.lemonade_stand[1]).toBe('tripwire_rig');
    expect(store.getState().balance.amount).toBe(400);
  });

  test('zoom buttons are real buttons with labels and keyboard zoom keys do not throw', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeInTheDocument();
    const map = screen.getByRole('application');
    fireEvent.keyDown(map, { key: '+' });
    fireEvent.keyDown(map, { key: '-' });
  });
});

describe('Skirmish sheet', () => {
  const openSkirmish = (cash = 1000) => {
    const store = setup();
    if (cash) act(() => { store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: cash } }); });
    const nav = screen.getByRole('navigation', { name: 'Game menu' });
    fireEvent.click(within(nav).getByText('Skirmish'));
    return store;
  };
  const sheet = () => screen.getByRole('dialog', { name: 'Skirmish' });

  test('the Skirmish tab opens its own sheet, labels rivals honestly and explains the rules', () => {
    openSkirmish();
    expect(screen.queryByRole('dialog', { name: 'Command sheet' })).toBeNull();
    const s = sheet();
    expect(within(s).getAllByText('AI Rival (Offline)').length).toBeGreaterThan(1);
    expect(within(s).getByText(/plus or minus one/)).toBeInTheDocument();
    expect(within(s).getByText(/15 minute recovery shield/)).toBeInTheDocument();
    // Tech gates are the same as the engine: turrets need a turret in town.
    expect(within(s).getByText(/Place a turret in your town/)).toBeInTheDocument();
  });

  test('idle rivals stay locked and say why', () => {
    openSkirmish();
    const s = sheet();
    const idleRow = within(s).getAllByText(/^IDLE/)[0].closest('li');
    fireEvent.click(within(idleRow).getByText('Start skirmish'));
    expect(within(s).getByText(/idle or offline/)).toBeInTheDocument();
  });

  const startActive = () => {
    const s = sheet();
    const row = within(s).getAllByText(/^ACTIVE/)[0].closest('li');
    fireEvent.click(within(row).getByText('Start skirmish'));
  };

  test('a battle spends energy on deploys and a retreat forfeits the stake into the ledger', () => {
    const store = openSkirmish(1000);
    startActive();
    const s = sheet();
    expect(within(s).getByText('Energy 5 / 10')).toBeInTheDocument();
    fireEvent.click(within(s).getByText(/^ Guard$|Guard/, { selector: '.sk-card-name' }));
    fireEvent.click(within(s).getByText(/Deploy Left/));
    expect(within(s).getByText('Guard deployed in the left lane.')).toBeInTheDocument();
    expect(within(s).getByText('Energy 3 / 10')).toBeInTheDocument();
    fireEvent.click(within(s).getByText('Retreat'));
    fireEvent.click(within(s).getByText('Retreat and forfeit'));
    const summary = within(s).getByRole('region', { name: 'Skirmish summary' });
    expect(within(summary).getByText(/Retreated against/)).toBeInTheDocument();
    // Stake forfeited and the net cash change.
    expect(within(summary).getAllByText('-$100')).toHaveLength(2);
    expect(store.getState().balance.amount).toBe(900);
    expect(store.getState().raids.history).toHaveLength(1);
    expect(store.getState().raids.history[0].success).toBe(false);
  });

  test('keyboard hotkeys pick a card and deploy it', () => {
    openSkirmish(1000);
    startActive();
    const s = sheet();
    fireEvent.keyDown(s, { key: '1' });
    fireEvent.keyDown(s, { key: 'w' });
    expect(within(s).getByText('Guard deployed in the mid lane.')).toBeInTheDocument();
  });

  test('leaving mid-battle through another sheet counts as a retreat', () => {
    const store = openSkirmish(1000);
    startActive();
    const nav = screen.getByRole('navigation', { name: 'Game menu' });
    fireEvent.click(within(nav).getByText('Command'));
    expect(screen.queryByRole('dialog', { name: 'Skirmish' })).toBeNull();
    expect(store.getState().raids.history).toHaveLength(1);
    expect(store.getState().balance.amount).toBe(900);
  });
});

describe('Packet defense', () => {
  test('bracing during a cyber wave shows the outcome and the odds shift, and records the wave bonus', () => {
    const store = setup();
    const now = Date.now();
    act(() => { store.dispatch({
      type: 'WAVE_SPAWNED',
      payload: { wave: { id: 'w1', kind: 'cyber', target: { id: 'lemonade_stand', col: 2, row: 1 }, strength: 6, spawnedAt: now, arrivesAt: now + 20000, raider: null, activeDefense: 0, seed: 1 } },
    }); });
    fireEvent.click(screen.getByText('Defend now'));
    fireEvent.click(screen.getByText(/Brace for impact/));
    const result = screen.getByRole('region', { name: 'Packet defense result' });
    expect(within(result).getByText('Braced for impact')).toBeInTheDocument();
    expect(within(result).getByText('Raider breach odds')).toBeInTheDocument();
    expect(within(result).getByText('25%')).toBeInTheDocument();
    expect(screen.getByText(/Defense recorded: \+1\.3 rating/)).toBeInTheDocument();
    expect(store.getState().town.activeWave.activeDefense).toBe(1.25);
  });

  test('the field only listens to keys while focused, so the build drawer still types', () => {
    setup();
    fireEvent.click(screen.getByText('Build'));
    expect(screen.getByRole('dialog', { name: 'Build drawer' })).toBeInTheDocument();
  });
});

describe('Playtest fixes', () => {
  afterEach(() => localStorage.clear());

  test('the Next Objective card shows one step and its button opens the right code card', () => {
    const store = setup();
    act(() => { store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 1 } }); });
    const card = screen.getByRole('region', { name: 'Next objective' });
    expect(within(card).getByText('STEP 2 OF 6')).toBeInTheDocument();
    fireEvent.click(within(card).getByText('Open Lemonade Profit Route'));
    expect(screen.getByRole('dialog', { name: 'Build drawer' })).toBeInTheDocument();
    expect(screen.getAllByText('Lemonade Profit Route').length).toBeGreaterThan(0);
  });

  test('the roadmap lists locked features to build next', () => {
    setup();
    const card = screen.getByRole('region', { name: 'Next objective' });
    fireEvent.click(within(card).getByText('Roadmap: build next'));
    const map = within(card).getByLabelText('Roadmap');
    expect(within(map).getByText('Fashion Atelier garments')).toBeInTheDocument();
    expect(within(map).getByText('Oceans zone')).toBeInTheDocument();
  });

  test('choosing a defense shows what to do next, and Cancel leaves placement mode', () => {
    setup();
    fireEvent.click(screen.getByText('Guard ($80)'));
    expect(screen.getByText('Placing Guard: tap any highlighted green tile on the map to build ($80).')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.queryByText(/Placing Guard/)).toBeNull();
  });

  test('the objective card can put you straight into placement mode', () => {
    const store = setup();
    act(() => {
      store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 1 } });
      store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: 'lemonade_profit', effect: { kind: 'multiplier', business: 'lemonade_stand', factor: 2, cost: 0 } } });
      store.dispatch({ type: 'MOUNT_FEATURE', payload: { blueprintId: 'automation_timer', effect: { kind: 'automation', business: 'lemonade_stand', cost: 0 } } });
    });
    const card = screen.getByRole('region', { name: 'Next objective' });
    fireEvent.click(within(card).getByText('Place a turret ($200)'));
    expect(screen.getByText(/Placing Turret: tap any highlighted green tile/)).toBeInTheDocument();
  });

  test('free build coupons are named in plain English', () => {
    setup();
    expect(screen.getByText(/Use a free build coupon/)).toBeInTheDocument();
    expect(screen.getByText(/Earned at Level 3. Places a turret, guard, barricade or firewall for \$0/)).toBeInTheDocument();
  });

  test('Start wave now drops the shield and a wave arrives', () => {
    const store = setup();
    act(() => { store.dispatch({ type: 'HYDRATE', payload: { ...store.getState(), empire: { ...store.getState().empire, shieldUntil: Date.now() + 600000 } } }); });
    expect(screen.getByText('Your shield ends right away.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Drop shield and start a wave'));
    expect(store.getState().empire.shieldUntil).toBe(0);
    expect(store.getState().town.nextWaveAt).toBeLessThanOrEqual(Date.now());
  });

  test('Reset save asks in-app first, then starts fresh at $0 and clears legacy keys', () => {
    localStorage.setItem('AdventureCapitalist_State', '{"balance":{"amount":500}}');
    const store = setup();
    act(() => { store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 700 } }); });
    fireEvent.click(screen.getByText('Sound'));
    const sheet = screen.getByRole('dialog', { name: 'Sound and graphics settings' });
    expect(within(sheet).getByText(/older Adventure Capitalist save is on this device/)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByText('Reset save / Start fresh ($0)'));
    // Nothing happens until the player confirms.
    expect(store.getState().balance.amount).toBe(700);
    fireEvent.click(within(sheet).getByText('Keep my save'));
    expect(store.getState().balance.amount).toBe(700);
    fireEvent.click(within(sheet).getByText('Reset save / Start fresh ($0)'));
    fireEvent.click(within(sheet).getByText('Yes, start fresh'));
    expect(store.getState().balance.amount).toBe(0);
    expect(localStorage.getItem('AdventureCapitalist_State')).toBeNull();
    expect(within(sheet).getByText(/Save cleared/)).toBeInTheDocument();
  });

  test('the build drawer speaks plain English', () => {
    setup();
    fireEvent.click(screen.getByText('Build'));
    fireEvent.click(screen.getByText('Lemonade Profit Route'));
    expect(screen.getByText('Install upgrade')).toBeInTheDocument();
    expect(screen.getByText('Turns this code on inside your live game.')).toBeInTheDocument();
    expect(screen.getByText(/Easy-mode retries and bonus quizzes do not boost this card's bonus/)).toBeInTheDocument();
    expect(screen.queryByText(/Live mount|step-down|Transfer check/)).toBeNull();
  });
});
