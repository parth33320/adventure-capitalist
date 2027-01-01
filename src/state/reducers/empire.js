import { BORROW, REPAY, ACCRUE, SHARK_DEAL, DECLINE_OFFER, QUARTER_ROLLED, RAID_SETTLED, PROMOTE, WAVE_RESOLVED, WAVE_FORCED } from '../actionTypes';

export const BURST_MS = 120000;

const initialState = {
  debt: 0,
  rate: 0.05,
  equityOwned: 100,
  burstUntil: 0,
  lastRoll: 0,
  lastMessage: '',
  pendingOffer: null,
  pendingRaid: false,
  shieldUntil: 0,
  rank: 0,
};

export default function(state = initialState, action) {
  switch (action.type) {
    case BORROW:
      return { ...state, debt: state.debt + action.payload.amount, rate: action.payload.rate };
    case REPAY:
      return { ...state, debt: Math.max(0, state.debt - action.payload.amount) };
    case ACCRUE:
      return { ...state, debt: state.debt + state.debt * state.rate * (action.payload.seconds / 3600) };
    case SHARK_DEAL:
      return {
        ...state,
        equityOwned: state.equityOwned - action.payload.equityPct,
        burstUntil: action.payload.at + BURST_MS,
        pendingOffer: null,
        lastMessage: `Deal done: sold ${action.payload.equityPct}% for $${action.payload.cash.toLocaleString()}. Income burst for 2 minutes.`,
      };
    case DECLINE_OFFER:
      return { ...state, pendingOffer: null, lastMessage: 'You stayed bootstrapped.' };
    case QUARTER_ROLLED:
      return {
        ...state,
        lastRoll: action.payload.at,
        lastMessage: action.payload.message,
        pendingOffer: action.payload.offer,
        pendingRaid: !!action.payload.raid,
      };
    case WAVE_FORCED:
      return { ...state, shieldUntil: 0 };
    case RAID_SETTLED:
      return {
        ...state,
        pendingRaid: false,
        shieldUntil: action.payload.shieldUntil || state.shieldUntil,
        lastMessage: action.payload.message,
      };
    case WAVE_RESOLVED:
      return {
        ...state,
        shieldUntil: Math.max(state.shieldUntil, action.payload.outcome.shieldUntil || 0),
        lastMessage: action.payload.outcome.message,
      };
    case PROMOTE:
      return { ...state, rank: Math.max(state.rank, action.payload.rank) };
    default:
      return state;
  }
}
