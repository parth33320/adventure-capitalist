import { createBots } from './bots';

// Rival source adapter. The raid and wave engines only ever talk to this interface.
// To add real online multiplayer later, write another source with the same methods:
//   kind, label, online,
//   getRivals({ playerPower }) -> [{ id, name, skill, power, cash, idle, source, label }]
//   submitRaid(result)         -> Promise<{ accepted, online }>
// Nothing in raids.js, waves.js or the map needs to change.
export const OFFLINE_LABEL = 'AI Rival (Offline)';
export const REQUIRED_METHODS = ['getRivals', 'submitRaid'];

export const isRivalSource = s =>
  !!s && typeof s.label === 'string' && REQUIRED_METHODS.every(m => typeof s[m] === 'function');

export function createOfflineRivalSource({ seed = 42, count = 5 } = {}) {
  const bots = createBots(count, seed);
  return {
    kind: 'offline',
    label: OFFLINE_LABEL,
    online: false,
    getRivals({ playerPower }) {
      const base = Math.max(1, playerPower);
      return bots.map((b, i) => {
        const power = Math.max(1, base * Math.pow(2, (b.skill - 0.5) * 5));
        return {
          id: b.id,
          name: `Rival ${i + 1}`,
          skill: b.skill,
          power,
          cash: Math.round(power * 300),
          idle: b.skill < 0.4,
          source: 'offline',
          label: OFFLINE_LABEL,
        };
      });
    },
    // Offline: results stay on this device.
    submitRaid() {
      return Promise.resolve({ accepted: true, online: false });
    },
  };
}
