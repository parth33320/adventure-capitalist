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
