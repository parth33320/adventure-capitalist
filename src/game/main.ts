import Phaser from 'phaser';
import { TownScene } from './scenes/TownScene';
import { SkirmishScene } from './scenes/SkirmishScene';
import { PacketDefenseScene } from './scenes/PacketDefenseScene';
import type { EventBus } from './EventBus';

export type SceneKind = 'town' | 'skirmish' | 'packets';
// 'canvas' for Lite graphics and phones: no software WebGL artifacts, less battery, no context loss.
// 'auto' for desktop Enhanced: WebGL with a Canvas fallback.
export type RendererChoice = 'canvas' | 'auto';

export interface StartOptions {
  kind: SceneKind;
  parent: HTMLElement;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  bus: EventBus<any>;
  width: number;
  height: number;
  dpr: number;
  renderer: RendererChoice;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const makeScene = (kind: SceneKind, bus: EventBus<any>, dpr: number): Phaser.Scene => {
  if (kind === 'skirmish') return new SkirmishScene(bus, dpr);
  if (kind === 'packets') return new PacketDefenseScene(bus, dpr);
  return new TownScene(bus, dpr);
};

// One Phaser game per mounted canvas. The game renders at CSS size times DPR and the canvas is scaled
// back down by 1 / DPR, so shapes and text are crisp on every phone.
// Keyboard input stays with React, so typing in the build drawer never reaches a game.
export function startGame({ kind, parent, bus, width, height, dpr, renderer }: StartOptions): Phaser.Game {
  return new Phaser.Game({
    type: renderer === 'canvas' ? Phaser.CANVAS : Phaser.AUTO,
    parent,
    width: Math.round(width * dpr),
    height: Math.round(height * dpr),
    backgroundColor: '#0D1117',
    banner: false,
    disableContextMenu: true,
    audio: { noAudio: true },
    input: { keyboard: false, gamepad: false, mouse: { preventDefaultWheel: kind === 'town' } },
    fps: { target: 30 },
    render: { antialias: true, roundPixels: false },
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    scene: [makeScene(kind, bus, dpr)],
  });
}
