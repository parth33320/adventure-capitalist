// Mastery: the highest independently verified level of a slice (1 MC, 2 Free text, 3 Expanded, 4 Full code).
// Step-downs and reveals never count, so the bonus cannot be farmed.
export const MASTERY = {
  1: { mult: 1, name: 'Multiple choice', bonus: 'Base effect' },
  2: { mult: 1.25, name: 'Free text', bonus: '+25% effect and counts toward the daily R&D ticket' },
  3: { mult: 1.5, name: 'Expanded', bonus: '+50% effect and 1 free build coupon' },
  4: { mult: 2, name: 'Full code', bonus: '+100% effect, Hardened badge, faster bounce-back if raided, power slider unlocked' },
};

export const TUNE_MAX = 5;
export const TUNE_STEP = 0.03;

const clampLevel = l => Math.min(4, Math.max(1, Math.floor(Number(l)) || 1));

export const masteryMult = level => MASTERY[clampLevel(level)].mult;

export const nextMastery = level => {
  const l = clampLevel(level);
  if (l >= 4) return null;
  return { level: l + 1, text: `Upgrade at Level ${l + 1} (${MASTERY[l + 1].bonus})` };
};

// Level 3 and 4 each add one defense slot. Level 4 is Hardened.
export const slotsFor = level => (clampLevel(level) >= 3 ? 1 : 0);
export const isHardened = level => clampLevel(level) >= 4;

// Tuning is only unlocked at Level 4, and is clamped.
export const tuneFactor = (level, tune) =>
  (clampLevel(level) >= 4 ? 1 + TUNE_STEP * Math.min(TUNE_MAX, Math.max(0, Math.floor(tune) || 0)) : 1);

// Scales an effect by its mastery. The Director still caps the final totals.
export function effectWithMastery(effect, level, tune = 0) {
  const m = masteryMult(level) * tuneFactor(level, tune);
  if (effect.kind === 'multiplier') return { ...effect, factor: effect.factor * m };
  if (effect.kind === 'passive') return { ...effect, perSec: effect.perSec * m };
  if (effect.kind === 'security') return { ...effect, coverage: effect.coverage * m };
  return effect;
}

export const totalSlots = mounted =>
  Object.values(mounted || {}).reduce((s, m) => s + slotsFor(m.mastery), 0);

export const hardenedCount = mounted =>
  Object.values(mounted || {}).filter(m => isHardened(m.mastery)).length;

// Plain-English line for what an effect does at a given mastery.
export function describeEffect(effect, level, tune = 0) {
  const e = effectWithMastery(effect, level, tune);
  const pretty = n => Number(n.toFixed(2)).toString();
  if (e.kind === 'multiplier') return `${e.business.replace(/_/g, ' ')} income x${pretty(e.factor)}`;
  if (e.kind === 'passive') return `+$${pretty(e.perSec)} per second passive income`;
  if (e.kind === 'security') return `+${Math.round(e.coverage * 100)}% security coverage`;
  if (e.kind === 'automation') return 'unlocks hiring managers';
  return '';
}
