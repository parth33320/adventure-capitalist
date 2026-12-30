import { INCREASE_BALANCE, DECREASSE_BALANCE, BUY_BUSINESS, SET_LAST_RUN, HIRE_MANAGER, MOUNT_FEATURE, RECORD_RESULT, RECORD_EDIT, CONSUME_CRATE } from './actionTypes';

export const increaseBalance = amount => ({
  type: INCREASE_BALANCE,
  payload: {
    amount
  }
});

export const decreaseBalance = amount => ({
  type: DECREASSE_BALANCE,
  payload: {
    amount
  }
});

export const buyBusiness = (businessId, qty) => ({
  type: BUY_BUSINESS,
  payload: {
    businessId,
    qty
  }
});

export const setLastRun = (businessId) => ({
  type: SET_LAST_RUN,
  payload: {
    businessId
  }
});

export const hireManager = (manager) => ({
  type: HIRE_MANAGER,
  payload: {
    manager
  }
});
export const mountFeature = (blueprintId, effect) => ({
  type: MOUNT_FEATURE,
  payload: { blueprintId, effect }
});

// info: { conceptId, pass, level, usedReveal, usedStepDown, isDebug, isTransfer }
export const recordResult = info => ({
  type: RECORD_RESULT,
  payload: info
});

export const recordEdit = chars => ({
  type: RECORD_EDIT,
  payload: { chars, t: Date.now() }
});

export const consumeCrateAction = () => ({
  type: CONSUME_CRATE
});

export const spendTicket = () => ({ type: 'SPEND_TICKET' });
