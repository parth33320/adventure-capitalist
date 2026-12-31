import Phaser from 'phaser';
import type { EventBus, BaseEvents } from '../EventBus';
import { TextPool } from '../TextPool';
import { FIELD_W, FIELD_H, LANE_W, worldY, laneAt } from '../sceneLayout';

// What the React panel sends each tick. A slim, plain copy of the pure skirmish state.
export interface SkirmishView {
  units: { id: number; side: 'player' | 'rival'; card: string; lane: number; y: number; hp: number; max: number }[];
  towers: { player: { hp: number; max: number }[]; rival: { hp: number; max: number }[] };
  cores: { player: { hp: number; max: number }; rival: { hp: number; max: number } };
}
export interface SkirmishFrame {
  view: SkirmishView;
  selectedCard: string | null;
  enhanced: boolean;
  reduceMotion: boolean;
  rivalName: string;
}
export interface SkirmishEvents extends BaseEvents<SkirmishFrame> {
  'lane-tap': { lane: number };
}


const C = {
  bg: 0x0d1117, lane: 0x161b22, laneEdge: 0x30363d, zone: 0x38bdf8, ink: 0xe6edf3, muted: 0x8b949e,
  brass: 0xd4a14b, cyan: 0x38bdf8, green: 0x22c55e, red: 0xef4444, rivalFill: 0x3a1d1d,
};
const CSS = { ink: '#E6EDF3', muted: '#8B949E', red: '#EF4444', cyan: '#38BDF8', bg: '#0D1117', brass: '#D4A14B' };

export class SkirmishScene extends Phaser.Scene {
  private frame: SkirmishFrame | null = null;
  private g!: Phaser.GameObjects.Graphics;
  private texts!: TextPool;
  private camZoom = 1;
  private painted = false;
  private dirty = true;
  private offs: (() => void)[] = [];

  constructor(private bus: EventBus<SkirmishEvents>, private dpr: number) {
    super('SkirmishScene');
  }

  create() {
    this.cameras.main.setBackgroundColor(CSS.bg);
    this.g = this.add.graphics();
    this.texts = new TextPool(this);
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      // Taps beside the field still pick the nearest lane, so wide sheets have no dead margins.
      if (w.y < 0 || w.y > FIELD_H) return;
      this.bus.emit('lane-tap', { lane: laneAt(w.x) });
    });
    this.offs.push(
      this.bus.on('frame', f => { this.frame = f; this.dirty = true; }),
      this.bus.on('resize', r => {
        this.dpr = r.dpr;
        this.scale.setGameSize(Math.round(r.width * r.dpr), Math.round(r.height * r.dpr));
        this.scale.setZoom(1 / r.dpr);
        this.fit();
      }),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.offs.forEach(o => o()); this.offs = []; });
    this.fit();
    this.bus.emit('ready');
  }

  private fit() {
    const cam = this.cameras.main;
    const gw = this.scale.gameSize.width;
    const gh = this.scale.gameSize.height;
    cam.setSize(gw, gh);
    this.camZoom = Math.min(gw / FIELD_W, gh / FIELD_H);
    cam.setZoom(this.camZoom);
    cam.centerOn(FIELD_W / 2, FIELD_H / 2);
    this.dirty = true;
  }

  private label(s: string, x: number, y: number, color: string, size: number, ox = 0.5, oy = 0.5) {
    return this.texts.label(s, x, y, color, size, this.camZoom, this.dpr, ox, oy);
  }

  update() {
    if (!this.frame || !this.dirty) return;
    this.paint(this.frame);
    this.dirty = false;
    if (!this.painted) { this.painted = true; this.bus.emit('painted'); }
  }

  private bar(x: number, y: number, w: number, frac: number) {
    const f = Math.max(0, Math.min(1, frac));
    this.g.fillStyle(C.bg, 1).fillRect(x, y, w, 4);
    this.g.fillStyle(f > 0.5 ? C.green : C.red, 1).fillRect(x, y, w * f, 4);
  }

  private paint(f: SkirmishFrame) {
    const g = this.g;
    const v = f.view;
    g.clear();
    this.texts.begin();
    g.fillStyle(C.bg, 1).fillRect(0, 0, FIELD_W, FIELD_H);
    for (let l = 0; l < 3; l++) {
      const x = l * LANE_W;
      g.fillStyle(C.lane, 1).fillRect(x + 6, 8, LANE_W - 12, FIELD_H - 16);
      g.lineStyle(1, C.laneEdge, 1).strokeRect(x + 6.5, 8.5, LANE_W - 13, FIELD_H - 17);
      // Your deploy zone, highlighted when a card is chosen.
      const top = worldY(40);
      g.fillStyle(C.zone, f.selectedCard ? 0.12 : 0.04).fillRect(x + 6, top, LANE_W - 12, worldY(0) - top + 12);
      if (f.enhanced && !f.reduceMotion) g.lineStyle(1, C.cyan, 0.25).strokeRect(x + 8.5, top + 0.5, LANE_W - 17, worldY(0) - top + 9);
      this.label(['LEFT', 'MID', 'RIGHT'][l], x + LANE_W / 2, worldY(46), CSS.muted, 9);
    }
    // Towers and cores. Text names the owner, so side is never shown by color alone.
    (['player', 'rival'] as const).forEach(side => {
      const ty = worldY(side === 'player' ? 8 : 92);
      v.towers[side].forEach((t, l) => {
        const cx = l * LANE_W + LANE_W / 2;
        const down = t.hp <= 0;
        g.fillStyle(down ? C.bg : side === 'player' ? C.brass : C.rivalFill, 1).fillRect(cx - 14, ty - 12, 28, 24);
        g.lineStyle(down ? 1 : 2, down ? C.muted : side === 'player' ? C.ink : C.red, 1).strokeRect(cx - 13.5, ty - 11.5, 27, 23);
        if (down) {
          g.lineStyle(2, C.muted, 1).lineBetween(cx - 12, ty - 10, cx + 12, ty + 10).lineBetween(cx + 12, ty - 10, cx - 12, ty + 10);
          this.label('DOWN', cx, ty + (side === 'player' ? -20 : 20), CSS.muted, 9);
        } else {
          this.bar(cx - 14, ty + (side === 'player' ? -18 : 15), 28, t.hp / t.max);
          this.label(String(Math.ceil(t.hp)), cx, ty, side === 'player' ? CSS.bg : CSS.red, 9);
        }
      });
      const core = v.cores[side];
      const cy = worldY(side === 'player' ? 0 : 100);
      g.fillStyle(side === 'player' ? C.brass : C.rivalFill, 1).fillRect(FIELD_W / 2 - 40, cy - 9, 80, 18);
      g.lineStyle(2, side === 'player' ? C.ink : C.red, 1).strokeRect(FIELD_W / 2 - 39.5, cy - 8.5, 79, 17);
      this.label(`${side === 'player' ? 'YOUR CORE' : 'RIVAL CORE'} ${Math.ceil(core.hp)}`, FIELD_W / 2, cy, side === 'player' ? CSS.bg : CSS.red, 9);
    });
    // Units. Your units point up, rival units point down, and rival units are outlined in red.
    v.units.forEach(u => {
      const cx = u.lane * LANE_W + LANE_W / 2 + (u.id % 3 - 1) * 12;
      const cy = worldY(u.y);
      const mine = u.side === 'player';
      const fill = mine ? (u.card === 'firewall' || u.card === 'packet' ? C.cyan : u.card === 'barricade' ? C.brass : C.green) : C.rivalFill;
      const edge = mine ? C.bg : C.red;
      const r = 8;
      if (u.card === 'turret') {
        g.fillStyle(fill, 1).fillTriangle(cx, cy - r, cx + r, cy + r, cx - r, cy + r);
        g.lineStyle(1.5, edge, 1).strokeTriangle(cx, cy - r, cx + r, cy + r, cx - r, cy + r);
      } else if (u.card === 'guard') {
        g.fillStyle(fill, 1).fillCircle(cx, cy, r - 1);
        g.lineStyle(1.5, edge, 1).strokeCircle(cx, cy, r - 1);
      } else if (u.card === 'barricade') {
        g.fillStyle(fill, 1).fillRect(cx - 22, cy - 4, 44, 8);
        g.lineStyle(1.5, edge, 1).strokeRect(cx - 22, cy - 4, 44, 8);
      } else if (u.card === 'firewall') {
        const pts = [{ x: cx, y: cy - r }, { x: cx + r, y: cy }, { x: cx, y: cy + r }, { x: cx - r, y: cy }];
        g.fillStyle(fill, 1).fillPoints(pts, true);
        g.lineStyle(1.5, edge, 1).strokePoints(pts, true);
      } else {
        g.fillStyle(fill, 1).fillRect(cx - 4, cy - 4, 8, 8);
        g.lineStyle(1.5, edge, 1).strokeRect(cx - 4, cy - 4, 8, 8);
      }
      // Direction chevron: up for you, down for the rival.
      const d = mine ? -1 : 1;
      g.lineStyle(1.5, mine ? C.ink : C.red, 1).beginPath()
        .moveTo(cx - 4, cy + d * (r + 2)).lineTo(cx, cy + d * (r + 6)).lineTo(cx + 4, cy + d * (r + 2)).strokePath();
      this.bar(cx - 9, cy + (mine ? r + 3 : -r - 7), 18, u.hp / u.max);
    });
    this.texts.end();
  }
}
