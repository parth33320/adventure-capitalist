// Shapes of the single Empire state. The reducers that produce it are plain JavaScript modules.
export type Effect =
  | { kind: 'multiplier'; business: string; factor: number; cost: number }
  | { kind: 'passive'; perSec: number; cost: number }
  | { kind: 'security'; coverage: number; cost: number }
  | { kind: 'automation'; business: string; cost: number };

export interface BusinessState {
  id: string;
  order: number;
  name: string;
  price: number;
  timeTaken: number;
  quantityPurchased: number;
  hasManager: boolean;
  profit: number;
  icon: string;
  lastRun?: number;
}

export interface ManagerState {
  id: string;
  order: number;
  name: string;
  businessId: string;
  description: string;
  price: number;
  hired: boolean;
}

export interface MountedFeature {
  effect: Effect;
  at: number;
  mastery: number;
  tune: number;
}

export interface TrainingMemory {
  failStreak: Record<string, number>;
  cratesToday: number;
  trace: unknown[];
  rules: unknown[];
  checkpoints: unknown[];
}

export interface ProofState {
  step2Pass: boolean;
  usedReveal: boolean;
  usedMercyStepDown: boolean;
  transferPass: boolean;
  debugCatch: boolean;
  editEvents: { chars: number; t: number }[];
  ticketDay: string | null;
  ticketHeld: boolean;
}

export interface Wave {
  id: string;
  kind: 'physical' | 'cyber' | 'bot';
  target: { id: string; col: number; row: number };
  strength: number;
  spawnedAt: number;
  arrivesAt: number;
  raider: { id: string; name: string; power: number; cash: number; label: string } | null;
  activeDefense: number;
  seed: number;
}

export interface DefensePiece {
  id: string;
  kind: 'turret' | 'guard' | 'barricade' | 'firewall';
  col: number;
  row: number;
  viaSlot: boolean;
}

export interface StoreStatus {
  status: 'ok' | 'contested';
  contestedUntil: number;
  takeover: number;
}

export interface TownState {
  seed: number;
  avatar: { col: number; row: number };
  defenses: DefensePiece[];
  stores: Record<string, StoreStatus>;
  gear: Record<string, (string | null)[]>;
  paused: boolean;
  nextWaveAt: number;
  activeWave: Wave | null;
  waveCount: number;
  botRaids: Record<string, { at: number; success: boolean }[]>;
  lastWave: string;
}

export interface EmpireSlice {
  debt: number;
  rate: number;
  equityOwned: number;
  burstUntil: number;
  lastRoll: number;
  lastMessage: string;
  pendingOffer: { equityPct: number; cash: number } | null;
  pendingRaid: boolean;
  shieldUntil: number;
  rank: number;
}

export interface EmpireState {
  balance: { amount: number };
  businesses: Record<string, BusinessState>;
  managers: Record<string, ManagerState>;
  awayEarning: { amount: number; awayDuration: string };
  features: { mounted: Record<string, MountedFeature>; verified: Record<string, number> };
  learning: { memory: TrainingMemory; proof: ProofState; crateDay: string | null };
  empire: EmpireSlice;
  town: TownState;
  raids: { rivalShields: Record<string, number>; history: { at: number; success: boolean; rivalId: string }[] };
}
