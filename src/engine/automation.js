// Managers are earned by coding, not just by paying. A manager needs cash AND its automation slice mounted.
export const AUTOMATION_SLICE = 'automation_timer';
export const AUTOMATION_TITLES = { automation_timer: 'Automation Timer' };

// Which slice automates which business. Today every business shares one cooldown slice (the shared
// automation_timer concept). Point a business at its own slice id here when one exists.
export const AUTOMATION_REQUIRES = {
  lemonade_stand: 'automation_timer',
  newspaper_delivery: 'automation_timer',
  car_wash: 'automation_timer',
  pizza_delivery: 'automation_timer',
  donut_shop: 'automation_timer',
  shrimp_boat: 'automation_timer',
  hockey_team: 'automation_timer',
  movie_studio: 'automation_timer',
  bank: 'automation_timer',
  oil_company: 'automation_timer',
};

export const requiredSlice = businessId => AUTOMATION_REQUIRES[businessId] || AUTOMATION_SLICE;

export const hasAutomation = (features, businessId) =>
  !!(features && features.mounted && features.mounted[requiredSlice(businessId)]);

// Single source of truth for hiring. Used by the UI and by the root reducer guard.
export function canHireManager({ manager, balance, features }) {
  if (!manager) return { ok: false, reason: 'Unknown manager.', needsSlice: null };
  if (manager.hired) return { ok: false, reason: 'Already hired.', needsSlice: null };
  const slice = requiredSlice(manager.businessId);
  if (!hasAutomation(features, manager.businessId)) {
    return {
      ok: false,
      needsSlice: slice,
      reason: `Automation slice required: build and install "${AUTOMATION_TITLES[slice] || slice}" first.`,
    };
  }
  if (balance < manager.price) {
    return { ok: false, needsSlice: null, reason: `You need $${manager.price.toLocaleString()} to hire ${manager.name}.` };
  }
  return { ok: true, reason: '', needsSlice: null };
}
