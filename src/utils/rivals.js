import { createOfflineRivalSource } from '../engine/rivalSource';

// The one rival source the game uses. Swap this for an online source later; nothing else changes.
export const rivalSource = createOfflineRivalSource({ seed: 42, count: 5 });
