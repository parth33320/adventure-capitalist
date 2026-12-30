import { round } from '../../utils/number';
import { INCREASE_BALANCE, DECREASSE_BALANCE, BORROW, REPAY, SHARK_DEAL, QUARTER_ROLLED, RAID_SETTLED } from "../actionTypes";


const initialState = {
  amount: 0
};

export default function(state = initialState, action) {
  switch (action.type) {
    case INCREASE_BALANCE: {
      return {
        amount: round(state.amount + action.payload.amount)
      };
    }
    case DECREASSE_BALANCE: {
      return {
        amount: round(state.amount - action.payload.amount)
      };
    }
    case BORROW:
      return { amount: round(state.amount + action.payload.amount) };
    case REPAY:
      return { amount: round(Math.max(0, state.amount - action.payload.amount)) };
    case SHARK_DEAL:
      return { amount: round(state.amount + action.payload.cash) };
    case QUARTER_ROLLED:
      return { amount: round(Math.max(0, state.amount + action.payload.cashDelta)) };
    case RAID_SETTLED:
      return { amount: round(Math.max(0, state.amount + action.payload.playerDelta)) };
    default:
      return state;
  }
}
