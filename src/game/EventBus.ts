// A tiny typed event bus between React and the Phaser scenes. It has no Phaser import, so React,
// tests and the lazy-loaded game chunk can all share it. Game state lives in the single store:
// React reads it and pushes a frame down, and the scene reports what the player did back up.
import type { TownPlan } from './townPlan';

// Events every scene shares.
export interface BaseEvents<F> {
  frame: F;
  resize: { width: number; height: number; dpr: number };
  ready: undefined;
  painted: undefined;
}

export interface TownFrame {
  plan: TownPlan;
  now: number;
  enhanced: boolean;
  reduceMotion: boolean;
  selectedId: string | null;
  recoveryShield: boolean;
}

export interface TownEvents extends BaseEvents<TownFrame> {
  zoom: { dir: 1 | -1 } | { value: number };
  recenter: undefined;
  tap: { col: number; row: number };
  'zoom-changed': { zoom: number };
}

// Kept for older imports.
export type BusEvents = TownEvents;

type Handler<T> = (payload: T) => void;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class EventBus<E extends Record<string, any> = TownEvents> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private handlers: Record<string, Handler<any>[]> = {};

  on<K extends keyof E & string>(event: K, handler: Handler<E[K]>) {
    (this.handlers[event] = this.handlers[event] || []).push(handler);
    return () => this.off(event, handler);
  }

  off<K extends keyof E & string>(event: K, handler: Handler<E[K]>) {
    const list = this.handlers[event];
    if (list) this.handlers[event] = list.filter(h => h !== handler);
  }

  emit<K extends keyof E & string>(event: K, payload?: E[K]) {
    const list = this.handlers[event];
    if (list) [...list].forEach(h => h(payload as E[K]));
  }

  clear() { this.handlers = {}; }
}
