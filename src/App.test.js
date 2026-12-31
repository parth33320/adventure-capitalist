import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createStore } from 'redux';
import rootReducer from './redux/reducers';
import App from './App';

const setup = () => {
  const store = createStore(rootReducer);
  render(<Provider store={store}><App /></Provider>);
  return store;
};

test('Build drawer: locked mount explains why, then Red to Green to Live Mount', () => {
  const store = setup();
  fireEvent.click(screen.getByText('Build'));
  fireEvent.click(screen.getByText('Lemonade Profit Route'));

  // Locked until green, and tapping explains why.
  fireEvent.click(screen.getByText('Live mount'));
  expect(screen.getByText(/Turn every test green/)).toBeInTheDocument();

  // Wrong choice is red.
  fireEvent.click(screen.getByText('n * price'));
  fireEvent.click(screen.getByText('Run tests'));
  expect(screen.getByText('RED')).toBeInTheDocument();

  // Right choice is green and mounts.
  fireEvent.click(screen.getByText('n * (price - cost)'));
  fireEvent.click(screen.getByText('Run tests'));
  expect(screen.getByText('GREEN')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Live mount'));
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
    fireEvent.click(screen.getByText('Take the Transfer Check'));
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
    fireEvent.click(screen.getByText('Take the Transfer Check'));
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
