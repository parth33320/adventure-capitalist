import { INCREASE_BALANCE, DECREASSE_BALANCE, BUY_BUSINESS, SET_LAST_RUN, HIRE_MANAGER, MOUNT_FEATURE, RECORD_RESULT, RECORD_EDIT, CONSUME_CRATE, BORROW, REPAY, ACCRUE, SHARK_DEAL, DECLINE_OFFER, QUARTER_ROLLED, RAID_SETTLED, PROMOTE } from './actionTypes';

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

// Macro layer. Each action moves cash and empire state together so it is atomic.
export const borrowAction = (amount, rate) => ({ type: BORROW, payload: { amount, rate } });
export const repayAction = amount => ({ type: REPAY, payload: { amount } });
export const accrueAction = seconds => ({ type: ACCRUE, payload: { seconds } });
export const sharkDealAction = (equityPct, cash) => ({ type: SHARK_DEAL, payload: { equityPct, cash, at: Date.now() } });
export const declineOfferAction = () => ({ type: DECLINE_OFFER });
export const quarterRolledAction = ({ message, cashDelta = 0, offer = null, raid = false, eventId }) => ({
  type: QUARTER_ROLLED, payload: { message, cashDelta, offer, raid, eventId, at: Date.now() }
});
export const raidSettledAction = ({ playerDelta, shieldUntil = 0, message }) => ({
  type: RAID_SETTLED, payload: { playerDelta, shieldUntil, message }
});
export const promoteAction = rank => ({ type: PROMOTE, payload: { rank } });