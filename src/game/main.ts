import Phaser from 'phaser';
import { TownScene } from './scenes/TownScene';
import type { EventBus } from './EventBus';

export interface StartOptions {
  parent: HTMLElement;
  bus: EventBus;
  width: number;
  height: number;
  dpr: number;
}

// One Phaser game per mounted canvas. The game renders at CSS size times DPR and the canvas is scaled
// back down by 1 / DPR, so tiles are crisp on every phone and stay true squares.
// Keyboard input stays with React, so typing in the build drawer never reaches the game.
export function startTownGame({ parent, bus, width, height, dpr }: StartOptions): Phaser.Game {
  const g = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: Math.round(width * dpr),
    height: Math.round(height * dpr),
    backgroundColor: '#0D1117',
    banner: false,
    disableContextMenu: true,
    audio: { noAudio: true },
    input: { keyboard: false, gamepad: false, mouse: { preventDefaultWheel: true } },
    fps: { target: 30 },
    render: { antialias: true, roundPixels: false },
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    scene: [new TownScene(bus, dpr)],
  });
  return g;
}
