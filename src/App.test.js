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
