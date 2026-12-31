// A tiny typed event bus between React and the Phaser scenes. It has no Phaser import, so React,
// tests and the lazy-loaded game chunk can all share it. The state itself lives in the single store:
// React reads it and pushes a plan down, and the scene reports what the player did back up.
import type { TownPlan } from './townPlan';

export interface TownFrame {
  plan: TownPlan;
  now: number;
  enhanced: boolean;
  reduceMotion: boolean;
  selectedId: string | null;
  recoveryShield: boolean;
}

export interface BusEvents {
  // React to scene
  frame: TownFrame;
  zoom: { dir: 1 | -1 } | { value: number };
  resize: { width: number; height: number; dpr: number };
  recenter: undefined;
  // Scene to React
  ready: undefined;
  painted: undefined;
  tap: { col: number; row: number };
  'zoom-changed': { zoom: number };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private handlers: Record<string, Handler<any>[]> = {};

  on<K extends keyof BusEvents>(event: K, handler: Handler<BusEvents[K]>) {
    (this.handlers[event] = this.handlers[event] || []).push(handler);
    return () => this.off(event, handler);
  }

  off<K extends keyof BusEvents>(event: K, handler: Handler<BusEvents[K]>) {
    const list = this.handlers[event];
    if (list) this.handlers[event] = list.filter(h => h !== handler);
  }

  emit<K extends keyof BusEvents>(event: K, payload?: BusEvents[K]) {
    const list = this.handlers[event];
    if (list) [...list].forEach(h => h(payload as BusEvents[K]));
  }

  clear() { this.handlers = {}; }
}
