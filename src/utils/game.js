import { millisecondsToStr } from './time';
import { getMultiplier } from '../state/reducers/features';

// closeTime: when the player last left (ms). Defaults to now, which earns nothing extra.
export const processBackgroundCalculating = (state, closeTime) => {

  let earning = 0;
  const now = (new Date()).getTime();
  closeTime = closeTime || now;
  // Older or partial saves may lack slices. A missing slice stays missing, so the reducer fills in its
  // defaults. Writing an empty {} here would replace every default business with nothing.
  const hadBusinesses = !!state.businesses;
  const list = hadBusinesses ? state.businesses : {};
  state.balance = state.balance || { amount: 0 };

  Object.values(list).forEach(item => {
    // auto running businesses
    if (item.quantityPurchased && item.hasManager && item.lastRun) {
      const elapsedSeconds = Math.floor((now - item.lastRun)/1000);
      const completedTimes = Math.floor(elapsedSeconds/item.timeTaken);
      earning += completedTimes * item.profit * getMultiplier(state.features, item.id);
      // Set new lastRun
      item.lastRun += completedTimes*item.timeTaken*1000;
    }
    if (item.quantityPurchased && item.hasManager && !item.lastRun) {
      item.lastRun = now;
    }

    // businesses that started but not completed when window closing.
    if (item.quantityPurchased && !item.hasManager && item.lastRun 
      && (closeTime - item.lastRun) < item.timeTaken * 1000)  {
      if ((now - item.lastRun) >= item.timeTaken * 1000) {
        earning += item.profit * getMultiplier(state.features, item.id);
      }
    }
    list[item.id] = item;
  });
  if (hadBusinesses) state.businesses = list;
  
  state.balance.amount += earning;
  
  state.awayEarning = {
    amount: earning,
    awayDuration: millisecondsToStr(now - closeTime)
  };
  return state;
}

// Only applicable for this game data Objects, values are objects and have order property
export const objectToList = object => Object.values(object).sort((a, b) =>  a.order - b.order);

// Rough income per second used for borrowing limits, raid power and event sizing.
export const estimateIncomePerSec = state => {
  const business = Object.values(state.businesses).reduce((sum, b) => {
    if (!b.quantityPurchased) return sum;
    const perCycle = b.profit * getMultiplier(state.features, b.id);
    return sum + (perCycle / b.timeTaken) * (b.hasManager ? 1 : 0.4);
  }, 0);
  const passive = Object.values((state.features && state.features.mounted) || {})
    .filter(m => m.effect.kind === 'passive')
    .reduce((s, m) => s + m.effect.perSec, 0);
  return business + passive;
};
