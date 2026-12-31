// Rival source adapter. Every raid, wave and skirmish screen talks to rivals only through this
// interface, so a networked backend can replace the offline bots later without touching any Phaser
// scene or reducer.
//
// Today: LocalBotRivalSource. Bell-curve bots from bots.js, judged by the anti-bullying rules in
// raids.js, simulated entirely on this device. No networking, no URLs, no secrets.
//
// Later (not built): a ColyseusRivalSource would implement the same five methods.
//   getStatus        -> room connection state
//   listRivals       -> players in the matchmaking room, mapped to Rival
//   requestRaid      -> ask the server to validate a raid (it re-runs canRaid with its own ledger)
//   reportDefense    -> send a settled result; the server is the authority online
//   subscribeIncoming-> room messages announcing an incoming raid
// The server address would come from runtime configuration, never from source code.
import { createBots } from './bots';
import { canRaid, bountyFor, stakeFor, bracketOf } from './raids';

export const OFFLINE_LABEL = 'AI Rival (Offline)';
export const IDLE_MS = 20 * 60 * 1000;

export interface Rival {
  id: string;
  name: string;
  skill: number;
  power: number;
  cash: number;
  idle: boolean;
  lastActive: number;
  bracket: number;
  source: 'offline' | 'online';
  label: string;
}

export interface RivalSourceStatus {
  kind: 'offline' | 'online';
  label: string;
  online: boolean;
  connected: boolean;
  detail: string;
}

// The raid ledger lives in the Empire store so a reload never resets shields or bounties.
export interface RaidLedger {
  rivalShields: Record<string, number>;
  history: { at: number; success: boolean; rivalId: string }[];
}

export interface RaidRequest {
  rivalId: string;
  player: { power: number; cash: number };
  now: number;
  ledger: RaidLedger;
}

export type RaidTicket =
  | { ok: true; rival: Rival; stake: number; bounty: number; seed: number }
  | { ok: false; reason: string };

export interface RaidReport {
  kind: 'raid' | 'defense';
  rivalId: string;
  success: boolean;
  at: number;
  playerDelta: number;
}

export interface IncomingRaid {
  rivalId: string;
  name: string;
  label: string;
  kind: 'bot' | 'cyber' | 'physical';
  at: number;
}

export interface RivalSource {
  readonly kind: 'offline' | 'online';
  readonly label: string;
  readonly online: boolean;
  getStatus(): RivalSourceStatus;
  listRivals(query: { playerPower: number; now: number }): Rival[];
  requestRaid(request: RaidRequest): RaidTicket;
  reportDefense(report: RaidReport): Promise<{ accepted: boolean; online: boolean }>;
  subscribeIncoming(handler: (raid: IncomingRaid) => void): () => void;
}

export const REQUIRED_METHODS = ['getStatus', 'listRivals', 'requestRaid', 'reportDefense', 'subscribeIncoming'] as const;

export const isRivalSource = (s: unknown): s is RivalSource =>
  !!s && typeof (s as RivalSource).label === 'string'
  && REQUIRED_METHODS.every(m => typeof (s as unknown as Record<string, unknown>)[m] === 'function');

export class LocalBotRivalSource implements RivalSource {
  readonly kind = 'offline' as const;
  readonly label = OFFLINE_LABEL;
  readonly online = false;
  private bots: ReturnType<typeof createBots>;
  private handlers: ((raid: IncomingRaid) => void)[] = [];
  private reports: RaidReport[] = [];

  constructor({ seed = 42, count = 5 }: { seed?: number; count?: number } = {}) {
    this.bots = createBots(count, seed);
  }

  getStatus(): RivalSourceStatus {
    return {
      kind: this.kind, label: this.label, online: false, connected: true,
      detail: 'Rivals are simulated on this device. They follow the same costs, cooldowns and tech gates as you.',
    };
  }

  // Deterministic per player power: the same bots, scaled around you on a bell curve.
  listRivals({ playerPower, now }: { playerPower: number; now: number }): Rival[] {
    const base = Math.max(1, playerPower);
    return this.bots.map((b, i) => {
      const power = Math.max(1, base * Math.pow(2, (b.skill - 0.5) * 5));
      const idle = b.skill < 0.4;
      return {
        id: b.id,
        name: `Rival ${i + 1}`,
        skill: b.skill,
        power,
        cash: Math.round(power * 300),
        idle,
        lastActive: idle ? now - IDLE_MS : now - 1000,
        bracket: bracketOf(power),
        source: 'offline',
        label: OFFLINE_LABEL,
      };
    });
  }

  // Runs the raids.js rules: active target, +-1 bracket, recovery shield, stake. Bounty if you are a serial raider.
  requestRaid({ rivalId, player, now, ledger }: RaidRequest): RaidTicket {
    const rival = this.listRivals({ playerPower: player.power, now }).find(r => r.id === rivalId);
    if (!rival) return { ok: false, reason: 'That rival is not available.' };
    const check = canRaid({
      attacker: player,
      defender: { power: rival.power, lastActive: rival.lastActive, shieldUntil: ledger.rivalShields[rival.id] || 0 },
      now,
    });
    if (!check.ok) return { ok: false, reason: check.reason as string };
    const bounty = bountyFor(ledger.history, now);
    return { ok: true, rival, stake: check.stake as number, bounty, seed: Math.floor(now % 1e9) ^ rival.id.length * 7919 };
  }

  // Offline: results stay on this device. Online sources would send them to the server.
  reportDefense(report: RaidReport) {
    this.reports = [...this.reports, report].slice(-50);
    return Promise.resolve({ accepted: true, online: false });
  }

  subscribeIncoming(handler: (raid: IncomingRaid) => void) {
    this.handlers.push(handler);
    return () => { this.handlers = this.handlers.filter(h => h !== handler); };
  }

  // Local only. The wave planner on this device announces bot raids through here.
  announceIncoming(raid: IncomingRaid) {
    [...this.handlers].forEach(h => h(raid));
  }

  get reported(): readonly RaidReport[] { return this.reports; }
}

export function createOfflineRivalSource(opts: { seed?: number; count?: number } | number = {}) {
  return new LocalBotRivalSource(typeof opts === 'number' ? { seed: opts } : opts);
}

export { stakeFor };
