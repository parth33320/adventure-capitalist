// Pure top-down driving and street traffic. No Phaser and no DOM, so it is unit-tested directly.
// Positions are in engine tile units: x = column, y = row, a tile's centre is (col + 0.5, row + 0.5).
import { BAND } from '../engine/territory';

export interface Vehicle { x: number; y: number; heading: number; speed: number }
export interface DriveInput {
  // -1 reverse .. 1 full throttle
  throttle: number;
  // -1 left .. 1 right
  steer: number;
  brake: boolean;
  // Tap-and-drive: steer toward this tile's centre.
  target?: { col: number; row: number } | null;
}
export interface DriveEnv {
  cols: number;
  rows: number;
  // Columns at or past this are locked zones.
  maxCol: number;
  isRoad: (col: number, row: number) => boolean;
}

export const DRIVE = {
  accel: 7,
  brake: 16,
  drag: 2.4,
  maxRoad: 6,
  maxOff: 2.8,
  reverseMax: 2.2,
  turn: 3.4,
  edge: 0.2,
  arrive: 0.35,
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const tileOf = (v: Vehicle) => ({ col: Math.floor(v.x), row: Math.floor(v.y) });
export const vehicleAt = (col: number, row: number, heading = 0): Vehicle => ({ x: col + 0.5, y: row + 0.5, heading, speed: 0 });
export const isIdle = (v: Vehicle) => Math.abs(v.speed) < 0.02;

// Turns a tap target into throttle and steering, like a simple autopilot.
export function autopilot(v: Vehicle, target: { col: number; row: number }) {
  const tx = target.col + 0.5;
  const ty = target.row + 0.5;
  const dist = Math.hypot(tx - v.x, ty - v.y);
  if (dist < DRIVE.arrive) return { throttle: 0, steer: 0, brake: true, arrived: true };
  const diff = wrapAngle(Math.atan2(ty - v.y, tx - v.x) - v.heading);
  // Slow down near the target and for sharp turns, like a real driver, so the car never circles it.
  const desired = Math.abs(diff) > 1.2 ? 0.8 : clamp(dist * 1.6, 0.6, DRIVE.maxRoad);
  const steer = clamp(diff * 2.2, -1, 1);
  if (v.speed > desired + 0.2) return { throttle: 0, steer, brake: true, arrived: false };
  return { throttle: v.speed < desired ? 1 : 0, steer, brake: false, arrived: false };
}

// One physics step. Roads are fast, plots and blocks are slow, and the car never leaves the open map.
export function stepVehicle(v: Vehicle, input: DriveInput, dtSec: number, env: DriveEnv) {
  const dt = clamp(dtSec, 0, 0.1);
  let { throttle, steer, brake } = input;
  let arrived = false;
  if (input.target) {
    const a = autopilot(v, input.target);
    ({ throttle, steer, brake } = a);
    arrived = a.arrived;
  }
  throttle = clamp(throttle, -1, 1);
  steer = clamp(steer, -1, 1);
  const onRoad = env.isRoad(Math.floor(v.x), Math.floor(v.y));
  const max = onRoad ? DRIVE.maxRoad : DRIVE.maxOff;
  let speed = v.speed;
  if (brake) speed -= Math.sign(speed) * Math.min(Math.abs(speed), DRIVE.brake * dt);
  else if (throttle !== 0) speed += throttle * DRIVE.accel * dt;
  else speed -= Math.sign(speed) * Math.min(Math.abs(speed), DRIVE.drag * dt);
  // Off-road, the car sheds speed down to the slower limit.
  if (speed > max) speed = Math.max(max, speed - DRIVE.brake * dt);
  speed = clamp(speed, -DRIVE.reverseMax, DRIVE.maxRoad);
  // Steering only bites while rolling, and reverses when backing up.
  const grip = clamp(Math.abs(speed) / 2, 0, 1) * Math.sign(speed);
  const heading = wrapAngle(v.heading + steer * DRIVE.turn * grip * dt);
  let x = v.x + Math.cos(heading) * speed * dt;
  let y = v.y + Math.sin(heading) * speed * dt;
  const maxX = Math.min(env.cols, env.maxCol) - DRIVE.edge;
  const maxY = env.rows - DRIVE.edge;
  const cx = clamp(x, DRIVE.edge, maxX);
  const cy = clamp(y, DRIVE.edge, maxY);
  // Hitting the map edge or a locked zone is a soft bump, never a teleport.
  if (cx !== x || cy !== y) speed *= 0.2;
  x = cx;
  y = cy;
  return { vehicle: { x, y, heading, speed }, arrived };
}

// ---- Ambient street traffic. Deterministic per seed and time, drawn only, never simulated. ----
export interface TrafficCar { x: number; y: number; heading: number; kind: 'car' | 'van'; tint: number }

// Rows and columns that are road along their whole length inside the open zones.
export function roadLanes(tiles: string[][], maxCol: number) {
  const rows: number[] = [];
  const cols: number[] = [];
  tiles.forEach((row, r) => { if (row.slice(0, maxCol).every(t => t === 'road')) rows.push(r); });
  for (let c = 0; c < maxCol; c++) if (tiles.every(row => row[c] === 'road')) cols.push(c);
  return { rows, cols };
}

const TINTS = [0x8b949e, 0x38bdf8, 0xd4a14b, 0xe6edf3, 0x22c55e];

export function trafficCars(tiles: string[][], bands: number, tSec: number, count = 6): TrafficCar[] {
  const maxCol = Math.min(tiles[0].length, bands * BAND);
  const lanes = roadLanes(tiles, maxCol);
  const all = [...lanes.rows.map(r => ({ kind: 'row' as const, i: r })), ...lanes.cols.map(c => ({ kind: 'col' as const, i: c }))];
  if (!all.length) return [];
  const out: TrafficCar[] = [];
  for (let n = 0; n < count; n++) {
    const lane = all[n % all.length];
    const dir = n % 2 === 0 ? 1 : -1;
    const speed = 1.2 + ((n * 37) % 10) / 10;
    const len = lane.kind === 'row' ? maxCol : tiles.length;
    const start = (n * 7.3) % len;
    let p = (start + dir * speed * tSec) % len;
    if (p < 0) p += len;
    // Drive on the right: offset from the lane centre by direction.
    const side = 0.5 + 0.22 * dir;
    const car: TrafficCar = lane.kind === 'row'
      ? { x: p, y: lane.i + side, heading: dir > 0 ? 0 : Math.PI, kind: n % 3 === 2 ? 'van' : 'car', tint: TINTS[n % TINTS.length] }
      : { x: lane.i + (1 - side), y: p, heading: dir > 0 ? Math.PI / 2 : -Math.PI / 2, kind: n % 3 === 2 ? 'van' : 'car', tint: TINTS[n % TINTS.length] };
    out.push(car);
  }
  return out;
}
