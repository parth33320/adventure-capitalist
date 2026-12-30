// Synthesized Web Audio SFX. No audio files. Mute and volume are independent and persisted.
const KEY = 'Empire_Audio';
let ctx = null;
let settings = { muted: false, volume: 0.5 };

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) settings = { ...settings, ...saved };
} catch (e) { /* first run */ }

export const getAudioSettings = () => ({ ...settings });

export const setAudioSettings = patch => {
  settings = { ...settings, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
};

function context() {
  if (ctx) return ctx;
  const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

function tone(freq, duration, { type = 'sine', gain = 0.2, delay = 0, slideTo } = {}) {
  if (settings.muted || settings.volume <= 0) return;
  const c = context();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  g.gain.setValueAtTime(gain * settings.volume, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export const sfx = {
  cash: () => tone(1200, 0.06, { type: 'square', gain: 0.08 }),
  pass: () => { tone(660, 0.12, { delay: 0 }); tone(880, 0.12, { delay: 0.1 }); tone(1320, 0.2, { delay: 0.2 }); },
  fail: () => tone(140, 0.25, { type: 'sawtooth', gain: 0.25, slideTo: 70 }),
  dice: () => { for (let i = 0; i < 5; i++) tone(300 + i * 40, 0.04, { type: 'square', gain: 0.1, delay: i * 0.05 }); },
  raid: () => { tone(900, 0.1, { type: 'triangle' }); tone(900, 0.1, { type: 'triangle', delay: 0.18 }); },
};
