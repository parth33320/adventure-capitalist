import { INCREASE_BALANCE, DECREASSE_BALANCE, BUY_BUSINESS, SET_LAST_RUN, HIRE_MANAGER, MOUNT_FEATURE, RECORD_RESULT, RECORD_EDIT, CONSUME_CRATE, BORROW, REPAY, ACCRUE, SHARK_DEAL, DECLINE_OFFER, QUARTER_ROLLED, RAID_SETTLED, PROMOTE, UPGRADE_MASTERY, TUNE_FEATURE, TOWN_MOVE, TOWN_PLACE_DEFENSE, TOWN_SET_PAUSED, WAVE_SCHEDULED, WAVE_SPAWNED, WAVE_DEFENDED, WAVE_RESOLVED, STORE_RECLAIMED, STORES_EXPIRED, EQUIP_GEAR, WAVE_FORCED } from './actionTypes';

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
// masteryLevel is optional. Without it the reducer uses the highest level already verified for this slice.
export const mountFeature = (blueprintId, effect, masteryLevel) => ({
  type: MOUNT_FEATURE,
  payload: { blueprintId, effect, masteryLevel }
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
// kind 'raid' with a rivalId also records the raid in the ledger (shields and bounty history).
export const raidSettledAction = ({ playerDelta, shieldUntil = 0, message, kind = 'defense', rivalId = '', success = false, at = 0, rivalShieldUntil = 0 }) => ({
  type: RAID_SETTLED, payload: { playerDelta, shieldUntil, message, kind, rivalId, success, at, rivalShieldUntil }
});
export const promoteAction = rank => ({ type: PROMOTE, payload: { rank } });

// Mastery: the highest independently verified level of a slice (never from step-downs).
export const upgradeMastery = (blueprintId, level) => ({ type: UPGRADE_MASTERY, payload: { blueprintId, level } });
export const tuneFeature = (blueprintId, value) => ({ type: TUNE_FEATURE, payload: { blueprintId, value } });

// Town and waves. Cash moves inside the same action so it stays atomic.
export const townMove = (dc, dr, bands) => ({ type: TOWN_MOVE, payload: { dc, dr, bands } });
export const placeDefenseAction = ({ kind, col, row, viaSlot }) => ({
  type: TOWN_PLACE_DEFENSE,
  payload: { defense: { id: `${kind}-${col}-${row}`, kind, col, row, viaSlot: !!viaSlot }, cost: 0 }
});
export const setPausedAction = paused => ({ type: TOWN_SET_PAUSED, payload: { paused } });
export const waveScheduledAction = nextWaveAt => ({ type: WAVE_SCHEDULED, payload: { nextWaveAt } });
export const waveSpawnedAction = wave => ({ type: WAVE_SPAWNED, payload: { wave } });
export const waveDefendedAction = amount => ({ type: WAVE_DEFENDED, payload: { amount } });
export const waveResolvedAction = (outcome, nextWaveAt, now) => ({ type: WAVE_RESOLVED, payload: { outcome, nextWaveAt, now } });
export const reclaimStoreAction = businessId => ({ type: STORE_RECLAIMED, payload: { businessId, cost: 0 } });
export const storesExpiredAction = now => ({ type: STORES_EXPIRED, payload: { now } });
export const equipGearAction = ({ businessId, index, itemId }) => ({ type: EQUIP_GEAR, payload: { businessId, index, itemId, cost: 0 } });

// Start wave now: ends your recovery shield right away and makes the next wave due.
export const startWaveNowAction = now => ({ type: WAVE_FORCED, payload: { now } });
