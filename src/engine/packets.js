import { mulberry32 } from './rng';

// Packet deflection: a short optional action played while a raid is incoming.
// Pure and deterministic so it can be tested without a canvas.
export const PACKET_TOTAL = 12;
const WIDTH = 300;
const HEIGHT = 180;
const PADDLE_W = 64;
const SPAWN_MS = 500;
const SPEED = 80; // px per second

export function createGame(seed = 1) {
  return {
    seed, rng: mulberry32(seed), time: 0, spawned: 0, nextSpawn: 0,
    packets: [], deflected: 0, leaked: 0,
    width: WIDTH, height: HEIGHT, paddleW: PADDLE_W,
  };
}

export const isFinished = g => g.deflected + g.leaked >= PACKET_TOTAL;

// Defense score in 0..1. Used as the raid defense value.
export const score = g => g.deflected / PACKET_TOTAL;

export function step(game, dtMs, paddleX) {
  if (isFinished(game)) return game;
  const g = { ...game, packets: [], time: game.time + dtMs };
  const paddleY = g.height - 12;
  let { deflected, leaked, spawned, nextSpawn } = game;
  const live = game.packets.map(p => ({ ...p, y: p.y + (SPEED * dtMs) / 1000 }));
  live.forEach(p => {
    if (p.y >= paddleY) {
      if (Math.abs(p.x - paddleX) <= g.paddleW / 2) deflected += 1; else leaked += 1;
    } else {
      g.packets.push(p);
    }
  });
  while (spawned < PACKET_TOTAL && g.time >= nextSpawn) {
    g.packets.push({ x: 10 + game.rng() * (g.width - 20), y: 0 });
    spawned += 1;
    nextSpawn += SPAWN_MS;
  }
  return { ...g, deflected, leaked, spawned, nextSpawn };
}

// Reduced-motion and keyboard-free option: brace for impact. Fixed, modest defense.
export const BRACE_DEFENSE = 0.25;
