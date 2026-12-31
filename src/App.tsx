import { useSelector } from './state/StoreProvider';

// Phase A placeholder. The real shell arrives in phase B.
export default function App() {
  const cash = useSelector(s => s.balance.amount);
  return <main><h1>Empire.TDD</h1><p>${cash.toLocaleString()}</p></main>;
}
