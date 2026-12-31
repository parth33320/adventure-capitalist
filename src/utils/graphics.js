// Cosmetic graphics preference. Enhanced adds visual polish only; it never changes gameplay.
const KEY = 'Empire_Graphics';

export const matches = query =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;

// Lite on narrow screens and when the player prefers reduced motion. Enhanced on large screens otherwise.
export const defaultGraphics = () =>
  (!matches('(min-width: 1100px)') || matches('(prefers-reduced-motion: reduce)') ? 'lite' : 'enhanced');

export function loadGraphics() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'lite' || saved === 'enhanced') return saved;
  } catch (e) { /* storage unavailable */ }
  return defaultGraphics();
}

export function saveGraphics(value) {
  try { localStorage.setItem(KEY, value); } catch (e) { /* ignore */ }
}

// Enhanced only draws on wide screens and never with reduced motion.
export const enhancedActive = pref =>
  pref === 'enhanced' && matches('(min-width: 1100px)') && !matches('(prefers-reduced-motion: reduce)');

// Phaser renderer. Lite, phones and reduced motion use Canvas: no software WebGL artifacts, less battery,
// and no mobile WebGL context loss. Only desktop Enhanced uses WebGL (AUTO, with a Canvas fallback).
export const rendererFor = pref => (enhancedActive(pref) ? 'auto' : 'canvas');
