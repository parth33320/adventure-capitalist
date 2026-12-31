import { RAID_SETTLED } from '../actionTypes';
// The raid ledger: rival recovery shields and your own raid history (for serial-raider bounties).
// It lives in the store, so shields and bounties survive a reload.
const initialState = { rivalShields: {}, history: [] };
export default function(state = initialState, action) {
  if (action.type !== RAID_SETTLED) return state;
  const { kind, rivalId, success, at, rivalShieldUntil } = action.payload;
  if (kind !== 'raid' || !rivalId) return state;
  return {
    rivalShields: rivalShieldUntil ? { ...state.rivalShields, [rivalId]: rivalShieldUntil } : state.rivalShields,
    history: [...state.history, { at, success: !!success, rivalId }].slice(-20),
  };
}
