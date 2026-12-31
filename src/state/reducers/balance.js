import { round } from '../../utils/number';
import { INCREASE_BALANCE, DECREASSE_BALANCE, BORROW, REPAY, SHARK_DEAL, QUARTER_ROLLED, RAID_SETTLED, HIRE_MANAGER, TOWN_PLACE_DEFENSE, STORE_RECLAIMED, WAVE_RESOLVED, EQUIP_GEAR } from "../actionTypes";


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
    case HIRE_MANAGER:
      return { amount: round(Math.max(0, state.amount - action.payload.manager.price)) };
    case TOWN_PLACE_DEFENSE:
    case EQUIP_GEAR:
    case STORE_RECLAIMED:
      return { amount: round(Math.max(0, state.amount - (action.payload.cost || 0))) };
    case WAVE_RESOLVED:
      return { amount: round(Math.max(0, state.amount + action.payload.outcome.cashDelta)) };
    default:
      return state;
  }
}
