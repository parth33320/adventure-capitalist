import Phaser from 'phaser';
import type { EventBus, BaseEvents } from '../EventBus';
import { TextPool } from '../TextPool';

export interface PacketFrame {
  packets: { x: number; y: number }[];
  paddleX: number;
  field: { width: number; height: number; paddleW: number };
  deflected: number;
  leaked: number;
}
export interface PacketEvents extends BaseEvents<PacketFrame> {
  paddle: { x: number };
}


const C = { bg: 0x0d1117, grid: 0x30363d, red: 0xef4444, cyan: 0x38bdf8, ink: 0xe6edf3, muted: 0x8b949e };

// Cyber intercept. Packets fall toward your store; slide the firewall bar under them.
// The scene only paints and reports the pointer. The pure packets.js engine decides every hit.
export class PacketDefenseScene extends Phaser.Scene {
  private frame: PacketFrame | null = null;
  private g!: Phaser.GameObjects.Graphics;
  private texts!: TextPool;
  private camZoom = 1;
  private painted = false;
  private dirty = true;
  private offs: (() => void)[] = [];

  constructor(private bus: EventBus<PacketEvents>, private dpr: number) {
    super('PacketDefenseScene');
  }

  create() {
    this.cameras.main.setBackgroundColor('#0D1117');
    this.g = this.add.graphics();
    this.texts = new TextPool(this);
    const report = (p: Phaser.Input.Pointer) => {
      if (!this.frame) return;
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      this.bus.emit('paddle', { x: w.x });
    };
    // Mouse: follow the pointer. Touch: tap or drag anywhere on the field.
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown || !p.wasTouch) report(p); });
    this.input.on('pointerdown', report);
    this.offs.push(
      this.bus.on('frame', f => { this.frame = f; this.dirty = true; this.fit(); }),
      this.bus.on('resize', r => {
        this.dpr = r.dpr;
        this.scale.setGameSize(Math.round(r.width * r.dpr), Math.round(r.height * r.dpr));
        this.scale.setZoom(1 / r.dpr);
        this.fit();
      }),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.offs.forEach(o => o()); this.offs = []; });
    this.bus.emit('ready');
  }

  private fit() {
    const f = this.frame;
    if (!f) return;
    const cam = this.cameras.main;
    const gw = this.scale.gameSize.width;
    const gh = this.scale.gameSize.height;
    cam.setSize(gw, gh);
    const z = Math.min(gw / f.field.width, gh / f.field.height);
    if (z !== this.camZoom) { this.camZoom = z; this.dirty = true; }
    cam.setZoom(z);
    cam.centerOn(f.field.width / 2, f.field.height / 2);
  }

  update() {
    if (!this.frame || !this.dirty) return;
    this.paint(this.frame);
    this.dirty = false;
    if (!this.painted) { this.painted = true; this.bus.emit('painted'); }
  }

  private paint(f: PacketFrame) {
    const g = this.g;
    const { width, height, paddleW } = f.field;
    g.clear();
    this.texts.begin();
    g.fillStyle(C.bg, 1).fillRect(0, 0, width, height);
    g.lineStyle(1, C.grid, 0.6);
    for (let x = 0; x <= width; x += 30) g.lineBetween(x, 0, x, height);
    for (let y = 0; y <= height; y += 30) g.lineBetween(0, y, width, y);
    g.lineStyle(1, C.muted, 1).strokeRect(0.5, 0.5, width - 1, height - 1);
    // Store line the packets are aiming for.
    g.fillStyle(C.red, 0.18).fillRect(0, height - 6, width, 6);
    // Packets: red squares with a white core, so they read without color too.
    f.packets.forEach(p => {
      g.fillStyle(C.red, 1).fillRect(p.x - 5, p.y - 5, 10, 10);
      g.fillStyle(C.ink, 1).fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    });
    // Firewall bar.
    const py = height - 12;
    g.fillStyle(C.cyan, 1).fillRect(f.paddleX - paddleW / 2, py, paddleW, 6);
    g.lineStyle(1, C.ink, 1).strokeRect(f.paddleX - paddleW / 2 + 0.5, py + 0.5, paddleW - 1, 5);
    this.texts.label('FIREWALL', f.paddleX, py - 4, '#38BDF8', 9, this.camZoom, this.dpr, 0.5, 1);
    this.texts.end();
  }
}
