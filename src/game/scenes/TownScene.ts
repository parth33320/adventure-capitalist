import Phaser from 'phaser';
import { BAND, wavePosition, DEFENSE_KINDS } from '../../engine/territory';
import { PHYSICAL_RADIUS } from '../../engine/waves';
import { GEAR } from '../../engine/gear';
import { EventBus, type TownFrame, type TownEvents } from '../EventBus';
import { TextPool } from '../TextPool';
import {
  TILE, viewFor, clampCenter, toDisplay, tileAtWorld, nextZoom, pinchZoom, ZOOM_MIN, ZOOM_MAX, type View,
} from '../geometry';
import { trafficCars } from '../driving';

// Dark tactical slate. Meaning is carried by shape and text as well as color.
const C = {
  bg: 0x0d1117, surface: 0x161b22, raised: 0x1f2630, border: 0x30363d, road: 0x2b3139, plot: 0x1c222b, block: 0x12171e,
  brass: 0xd4a14b, cyan: 0x38bdf8, green: 0x22c55e, red: 0xef4444, ink: 0xe6edf3, muted: 0x8b949e, contestedFill: 0x3a1d1d,
  rivalFill: 0x2a1518, amber: 0xf59e0b, headlight: 0xfff3b0, glass: 0x1b3a4b,
};
const CSS = { brass: '#D4A14B', cyan: '#38BDF8', green: '#22C55E', red: '#EF4444', ink: '#E6EDF3', muted: '#8B949E', bg: '#0D1117', amber: '#F59E0B' };
const ZONE_TINT = [0x8b949e, 0x38bdf8, 0xd4a14b, 0x22c55e];
const TAP_SLOP = 8;
const TOAST_MS = 1600;
type Pt = { x: number; y: number };

// The Town scene paints one TownFrame and reports taps, hover and zoom. It owns no game state.
export class TownScene extends Phaser.Scene {
  private frame: TownFrame | null = null;
  private zoom = 1;
  private center = { x: 0, y: 0 };
  private follow = true;
  private view!: View;
  private staticG!: Phaser.GameObjects.Graphics;
  private dynG!: Phaser.GameObjects.Graphics;
  private texts!: TextPool;
  private staticKey = '';
  private dirty = true;
  private lastPaint = 0;
  private lastTime = 0;
  private downs = new Map<number, { x: number; y: number }>();
  private pinch: { d0: number; z0: number } | null = null;
  private dragged = false;
  private downAt = 0;
  private hoverKey = '';
  private offs: (() => void)[] = [];
  private painted = false;

  constructor(private bus: EventBus<TownEvents>, private dpr: number) {
    super('TownScene');
  }

  create() {
    this.cameras.main.setBackgroundColor(CSS.bg);
    this.staticG = this.add.graphics().setDepth(0);
    this.dynG = this.add.graphics().setDepth(2);
    this.texts = new TextPool(this);
    this.input.addPointer(1);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    this.input.on('wheel', this.onWheel, this);
    this.offs.push(
      this.bus.on('frame', f => {
        const moved = !this.frame || Math.abs(this.frame.vehicle.speed) > 0.05 || f.vehicle.x !== this.frame.vehicle.x || f.vehicle.y !== this.frame.vehicle.y;
        this.frame = f;
        this.dirty = true;
        // Driving always brings the camera back to the car.
        if (moved && Math.abs(f.vehicle.speed) > 0.05) this.follow = true;
      }),
      this.bus.on('zoom', z => this.setZoom('value' in z ? z.value : nextZoom(this.zoom, z.dir))),
      this.bus.on('resize', r => this.resize(r.width, r.height, r.dpr)),
      this.bus.on('recenter', () => { this.follow = true; this.snapToCar(); }),
      this.bus.on('overview', () => { this.follow = true; this.setZoom(ZOOM_MIN); this.snapToCar(); }),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.offs.forEach(o => o()); this.offs = []; });
    this.applyView();
    this.bus.emit('ready');
  }

  private css() {
    return { w: this.scale.gameSize.width / this.dpr, h: this.scale.gameSize.height / this.dpr };
  }

  private resize(width: number, height: number, dpr: number) {
    this.dpr = dpr;
    this.scale.setGameSize(Math.round(width * dpr), Math.round(height * dpr));
    this.scale.setZoom(1 / dpr);
    this.applyView();
  }

  private applyView() {
    const { w, h } = this.css();
    const plan = this.frame && this.frame.plan;
    this.view = viewFor({ cssW: w, cssH: h, zoom: this.zoom, cols: plan ? plan.cols : 24, rows: plan ? plan.rows : 12 });
    const cam = this.cameras.main;
    cam.setSize(this.scale.gameSize.width, this.scale.gameSize.height);
    cam.setZoom(this.view.scale * this.dpr);
    this.center = clampCenter(this.view, this.center.x, this.center.y);
    cam.centerOn(this.center.x, this.center.y);
    this.dirty = true;
  }

  private setZoom(z: number) {
    const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    if (next === this.zoom) return;
    this.zoom = next;
    this.applyView();
    if (this.follow) this.snapToCar();
    this.bus.emit('zoom-changed', { zoom: this.zoom });
  }

  // A continuous engine position (tile units) to world units in the current layout.
  private worldPos(x: number, y: number): Pt {
    const rows = this.frame ? this.frame.plan.rows : 12;
    const c = Math.floor(x);
    const r = Math.floor(y);
    const d = toDisplay(this.view.mode, c, r, rows);
    return { x: (d.col + (x - c)) * TILE, y: (d.row + (y - r)) * TILE };
  }

  private carTarget() {
    const v = this.frame!.vehicle;
    const p = this.worldPos(v.x, v.y);
    return clampCenter(this.view, p.x, p.y);
  }

  private snapToCar() {
    if (!this.frame || !this.view) return;
    this.center = this.carTarget();
    this.cameras.main.centerOn(this.center.x, this.center.y);
    this.dirty = true;
  }

  // ---- input ----
  private onDown(p: Phaser.Input.Pointer) {
    this.downs.set(p.id, { x: p.x, y: p.y });
    this.dragged = false;
    this.downAt = this.time.now;
    if (this.downs.size === 2) {
      const [a, b] = [...this.downs.values()];
      this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: this.zoom };
      this.dragged = true;
    }
  }

  private tileUnder(p: Phaser.Input.Pointer) {
    if (!this.frame) return null;
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    return tileAtWorld(this.view.mode, w.x, w.y, this.frame.plan.cols, this.frame.plan.rows);
  }

  private onMove(p: Phaser.Input.Pointer) {
    const start = this.downs.get(p.id);
    if (!start) {
      // Mouse hover drives the placement preview.
      if (!p.wasTouch && this.frame && this.frame.placement) {
        const cell = this.tileUnder(p);
        const key = cell ? `${cell.col},${cell.row}` : '';
        if (key !== this.hoverKey) { this.hoverKey = key; this.bus.emit('hover', cell); }
      }
      return;
    }
    if (this.pinch && this.downs.size >= 2) {
      const pts = [...this.downs.entries()].map(([id, s]) => (id === p.id ? { x: p.x, y: p.y } : s));
      this.downs.set(p.id, { x: p.x, y: p.y });
      const [a, b] = pts;
      this.setZoom(pinchZoom(this.pinch.z0, this.pinch.d0, Math.hypot(a.x - b.x, a.y - b.y)));
      return;
    }
    const dx = p.x - start.x;
    const dy = p.y - start.y;
    if (!this.dragged && Math.hypot(dx, dy) / this.dpr < TAP_SLOP) return;
    this.dragged = true;
    this.follow = false;
    const k = this.view.scale * this.dpr;
    this.center = clampCenter(this.view, this.center.x - dx / k, this.center.y - dy / k);
    this.downs.set(p.id, { x: p.x, y: p.y });
    this.cameras.main.centerOn(this.center.x, this.center.y);
    this.dirty = true;
  }

  private onUp(p: Phaser.Input.Pointer) {
    const had = this.downs.delete(p.id);
    if (this.downs.size < 2) this.pinch = null;
    if (!had || this.dragged || !this.frame) return;
    if (this.time.now - this.downAt > 700) return;
    const cell = this.tileUnder(p);
    if (!cell) return;
    // On touch, the last tap is where the placement preview sits.
    if (this.frame.placement) this.hoverKey = `${cell.col},${cell.row}`;
    this.bus.emit('tap', cell);
  }

  private onWheel(_p: unknown, _o: unknown, _dx: number, dy: number) {
    this.setZoom(nextZoom(this.zoom, dy < 0 ? 1 : -1));
  }

  // ---- painting ----
  update(time: number) {
    const f = this.frame;
    if (!f) return;
    const dt = Math.min(0.1, (time - (this.lastTime || time)) / 1000);
    this.lastTime = time;
    // Smooth follow camera. Reduced motion snaps instead of gliding.
    if (this.follow) {
      const t = this.carTarget();
      const k = f.reduceMotion ? 1 : Math.min(1, dt * 6);
      const nx = this.center.x + (t.x - this.center.x) * k;
      const ny = this.center.y + (t.y - this.center.y) * k;
      if (Math.abs(nx - this.center.x) > 0.01 || Math.abs(ny - this.center.y) > 0.01) {
        this.center = { x: nx, y: ny };
        this.cameras.main.centerOn(nx, ny);
        this.dirty = true;
      }
    }
    // Traffic and fights animate continuously unless the player prefers reduced motion.
    const live = !f.reduceMotion;
    if (this.dirty || (live && time - this.lastPaint > 33)) {
      this.paint(f);
      this.dirty = false;
      this.lastPaint = time;
      if (!this.painted) { this.painted = true; this.bus.emit('painted'); }
    }
  }

  // size is in CSS pixels, so labels read the same at every zoom and on every phone.
  private label(s: string, x: number, y: number, color: string, size: number, ox = 0, oy = 0) {
    return this.texts.label(s, x, y, color, size, this.view.scale * this.dpr, this.dpr, ox, oy);
  }

  // A label with a dark plate behind it, so it reads over any tile.
  private plate(s: string, x: number, y: number, color: string, size: number) {
    const k = 1 / this.view.scale;
    const w = (s.length * size * 0.62 + 6) * k;
    const h = (size + 4) * k;
    // Plates never hang off the map edge, so labels like RAIDERS are never cut short.
    const cx = Math.min(this.view.worldW - w / 2, Math.max(w / 2, x));
    const cy = Math.min(this.view.worldH - h / 2, Math.max(h / 2, y));
    this.dynG.fillStyle(C.bg, 0.9).fillRect(cx - w / 2, cy - h / 2, w, h);
    this.label(s, cx, cy, color, size, 0.5, 0.5);
  }

  private rot(cx: number, cy: number, heading: number, pts: [number, number][]): Pt[] {
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    return pts.map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }));
  }

  // Top-down car: body, windshield, headlights. Length runs along the heading.
  private drawCar(cx: number, cy: number, heading: number, body: number, opts: { len: number; wid: number; player?: boolean; lights?: boolean; cone?: boolean }) {
    const g = this.dynG;
    const L = opts.len / 2;
    const W = opts.wid / 2;
    if (opts.cone) {
      g.fillStyle(C.headlight, 0.12).fillPoints(this.rot(cx, cy, heading, [[L, -W * 0.8], [L + opts.len * 1.4, -W * 2.2], [L + opts.len * 1.4, W * 2.2], [L, W * 0.8]]), true);
    }
    g.fillStyle(C.bg, 0.55).fillPoints(this.rot(cx + 1, cy + 1.5, heading, [[-L, -W], [L, -W], [L, W], [-L, W]]), true);
    g.fillStyle(body, 1).fillPoints(this.rot(cx, cy, heading, [[-L, -W], [L * 0.75, -W], [L, -W * 0.7], [L, W * 0.7], [L * 0.75, W], [-L, W]]), true);
    g.lineStyle(opts.player ? 1.5 : 1, opts.player ? C.bg : 0x05070a, 1)
      .strokePoints(this.rot(cx, cy, heading, [[-L, -W], [L * 0.75, -W], [L, -W * 0.7], [L, W * 0.7], [L * 0.75, W], [-L, W]]), true);
    g.fillStyle(C.glass, 1).fillPoints(this.rot(cx, cy, heading, [[L * 0.15, -W * 0.75], [L * 0.6, -W * 0.65], [L * 0.6, W * 0.65], [L * 0.15, W * 0.75]]), true);
    g.fillStyle(C.glass, 0.8).fillPoints(this.rot(cx, cy, heading, [[-L * 0.75, -W * 0.7], [-L * 0.45, -W * 0.7], [-L * 0.45, W * 0.7], [-L * 0.75, W * 0.7]]), true);
    if (opts.lights) {
      const lw = Math.max(1.2, W * 0.35);
      this.rot(cx, cy, heading, [[L - 1, -W + lw], [L - 1, W - lw]]).forEach(p => g.fillStyle(C.headlight, 1).fillRect(p.x - lw / 2, p.y - lw / 2, lw, lw));
      this.rot(cx, cy, heading, [[-L + 0.8, -W + lw], [-L + 0.8, W - lw]]).forEach(p => g.fillStyle(C.red, 1).fillRect(p.x - lw / 2, p.y - lw / 2, lw, lw));
    }
  }

  private paint(f: TownFrame) {
    const plan = f.plan;
    const mode = this.view.mode;
    const rows = plan.rows;
    const now = Date.now();
    const T = this.view.T;
    const key = [plan.seed, plan.bands, mode, f.enhanced].join('|');
    if (key !== this.staticKey) { this.paintStatic(f); this.staticKey = key; }
    this.texts.begin();
    const g = this.dynG;
    g.clear();
    const at = (col: number, row: number) => {
      const d = toDisplay(mode, col, row, rows);
      return { x: d.col * TILE, y: d.row * TILE };
    };
    // Ambient street life, frozen in place under reduced motion.
    trafficCars(plan.tiles, plan.bands, f.reduceMotion ? 0 : now / 1000).forEach(c => {
      const p = this.worldPos(c.x, c.y);
      this.drawCar(p.x, p.y, c.heading, c.tint, { len: c.kind === 'van' ? 17 : 13, wid: 8, lights: T >= 20 });
    });
    // Zone names.
    plan.zones.forEach((z, i) => {
      const o = at(i * BAND, 0);
      const k = 1 / this.view.scale;
      const hy = o.y + rows * TILE - 18 * k;
      g.fillStyle(C.bg, 0.86).fillRect(o.x + 2 * k, hy, (z.label.length * 6.6 + 10) * k, 16 * k);
      this.label(z.label, o.x + 6 * k, hy + 2 * k, z.open ? '#' + ZONE_TINT[i].toString(16).padStart(6, '0') : CSS.muted, 11);
    });
    // Placement mode: emerald outlines on every legal tile.
    if (f.placement) {
      f.placement.tiles.forEach(c => {
        const p = at(c.col, c.row);
        g.lineStyle(1.5, C.green, 0.85).strokeRect(p.x + 3, p.y + 3, TILE - 6, TILE - 6);
        g.lineStyle(1, C.green, 0.6).lineBetween(p.x + 13, p.y + 16, p.x + 19, p.y + 16).lineBetween(p.x + 16, p.y + 13, p.x + 16, p.y + 19);
      });
    }
    // Annex buildings for installed upgrades.
    plan.annex.forEach(a => {
      const p = at(a.col, a.row);
      g.fillStyle(C.cyan, 1).fillRect(p.x + 9, p.y + 9, 14, 14);
      if (T >= 24) this.label('S', p.x + 16, p.y + 16, CSS.bg, 9, 0.5, 0.5);
    });
    // Rival shops: crimson with an amber inner line and a RIVAL badge, so they never look like yours.
    plan.rivals.forEach(r => {
      const p = at(r.col, r.row);
      g.fillStyle(C.rivalFill, 1).fillRect(p.x + 2, p.y + 2, TILE - 4, TILE - 4);
      g.lineStyle(2, r.stunned ? C.muted : C.red, 1).strokeRect(p.x + 2, p.y + 2, TILE - 4, TILE - 4);
      g.lineStyle(1, r.stunned ? C.muted : C.amber, 0.9).strokeRect(p.x + 5.5, p.y + 5.5, TILE - 11, TILE - 11);
      for (let i = 0; i < 3; i++) g.fillStyle(r.stunned ? C.muted : C.amber, 1).fillRect(p.x + 9 + i * 5, p.y + 20, 3, 5 - i);
      this.plate(r.stunned ? 'RIVAL STUNNED' : 'RIVAL', p.x + 16, p.y - 3, r.stunned ? CSS.muted : CSS.amber, 8);
      if (T >= 36) this.label(r.name, p.x + 16, p.y + TILE + 6, CSS.muted, 8, 0.5, 0);
    });
    // Stores.
    plan.stores.forEach(s => {
      const p = at(s.col, s.row);
      const sel = f.selectedId === s.id;
      if (s.fogged) {
        g.fillStyle(0x0a0d12, 0.92).fillRect(p.x + 2, p.y + 2, TILE - 4, TILE - 4);
        g.lineStyle(1, C.muted, 0.6).strokeRect(p.x + 2.5, p.y + 2.5, TILE - 5, TILE - 5);
        this.hatch(g, p.x + 2, p.y + 2, TILE - 4, TILE - 4, 6, C.muted, 0.3);
        if (T >= 24) this.label(s.name.slice(0, 3).toUpperCase(), p.x + 16, p.y + (T >= 36 ? 11 : 16), CSS.muted, 9, 0.5, 0.5);
        if (T >= 36) this.label('LOCKED', p.x + 16, p.y + 23, CSS.muted, 8, 0.5, 0.5);
      } else {
        const hot = s.status === 'contested';
        if (f.enhanced && !f.reduceMotion) g.fillStyle(hot ? C.red : C.brass, 0.14).fillRect(p.x - 2, p.y - 2, TILE + 4, TILE + 4);
        g.fillStyle(hot ? C.contestedFill : C.brass, 1).fillRect(p.x + 2, p.y + 2, TILE - 4, TILE - 4);
        g.lineStyle(hot ? 2 : 1, hot ? C.red : C.ink, 1).strokeRect(p.x + 2.5, p.y + 2.5, TILE - 5, TILE - 5);
        if (T >= 24) this.label(s.name.slice(0, 3).toUpperCase(), p.x + 4, p.y + 4, hot ? CSS.red : CSS.bg, 9);
        this.statusMark(g, s.status, p.x + TILE - 10, p.y + 9);
        const hp = hot ? Math.max(0, 100 - s.takeover) : 100;
        g.fillStyle(C.bg, 1).fillRect(p.x + 4, p.y + TILE - 8, TILE - 8, 3);
        g.fillStyle(hp > 50 ? C.green : C.red, 1).fillRect(p.x + 4, p.y + TILE - 8, ((TILE - 8) * hp) / 100, 3);
        s.slots.forEach((kind, i) => {
          const item = s.gear[i];
          const x = p.x + 5 + i * 8;
          const y = p.y + 17;
          g.lineStyle(1, kind === 'rig' ? C.cyan : C.brass, 1).strokeRect(x + 0.5, y + 0.5, 6, 6);
          if (item && GEAR[item as keyof typeof GEAR]) g.fillStyle(kind === 'rig' ? C.cyan : C.ink, 1).fillRect(x + 2, y + 2, 3, 3);
        });
        // A breached store always says so, at every zoom.
        if (hot) this.plate('CONTESTED', p.x + 16, p.y - 3, CSS.red, 8);
        else if (s.rivalPct > 0 && T >= 28) this.plate(`RIVAL -${Math.round(s.rivalPct * 100)}%`, p.x + 16, p.y - 3, CSS.amber, 8);
      }
      if (T >= 44) {
        const chip = s.fogged ? s.incomeText : `${s.incomeText} ${s.statusText}`;
        const k = 1 / this.view.scale;
        const w = (chip.length * 5.6 + 6) * k;
        const mid = Math.min(this.view.worldW - w / 2, Math.max(w / 2, p.x + 16));
        g.fillStyle(C.bg, 0.88).fillRect(mid - w / 2, p.y + TILE + 1, w, 12 * k);
        this.label(chip, mid, p.y + TILE + 2 * k, s.fogged ? CSS.muted : s.status === 'contested' ? CSS.red : CSS.ink, 9, 0.5, 0);
      }
      if (sel) g.lineStyle(2, C.cyan, 1).strokeRect(p.x - 1, p.y - 1, TILE + 2, TILE + 2);
    });
    // Defenses, with their reach shown during placement and fights.
    const showRange = !!f.placement || !!(plan.wave && !plan.paused);
    plan.defenses.forEach(d => {
      const p = at(d.col, d.row);
      const cx = p.x + 16;
      const cy = p.y + 16;
      const layer = (DEFENSE_KINDS as Record<string, { layer: string }>)[d.kind].layer;
      if (showRange && layer === 'physical' && d.kind !== 'barricade') g.lineStyle(1, C.green, 0.25).strokeCircle(cx, cy, PHYSICAL_RADIUS * TILE);
      this.defenseShape(d.kind, cx, cy, 1);
    });
    // Placement ghost under the pointer or the last tap.
    if (f.placement && this.hoverKey) {
      const [hc, hr] = this.hoverKey.split(',').map(Number);
      const ok = f.placement.tiles.some(t => t.col === hc && t.row === hr);
      const p = at(hc, hr);
      if (ok) {
        this.defenseShape(f.placement.tool, p.x + 16, p.y + 16, 0.5);
        if (f.placement.tool !== 'firewall' && f.placement.tool !== 'barricade') g.lineStyle(1, C.green, 0.5).strokeCircle(p.x + 16, p.y + 16, PHYSICAL_RADIUS * TILE);
      } else {
        g.lineStyle(2, C.red, 0.9).lineBetween(p.x + 8, p.y + 8, p.x + 24, p.y + 24).lineBetween(p.x + 24, p.y + 8, p.x + 8, p.y + 24);
      }
    }
    if (plan.wave && !plan.paused) this.paintWave(f, at, now);
    // The player's car, with a YOU tag.
    const v = this.worldPos(f.vehicle.x, f.vehicle.y);
    this.drawCar(v.x, v.y, f.vehicle.heading, C.ink, { len: 18, wid: 11, player: true, lights: true, cone: f.enhanced && !f.reduceMotion });
    this.plate('YOU', v.x, v.y - 14, CSS.cyan, 9);
    // Floating build note.
    if (f.toast && now - f.toast.at < TOAST_MS) {
      const p = at(f.toast.col, f.toast.row);
      const rise = f.reduceMotion ? 0 : ((now - f.toast.at) / TOAST_MS) * 14;
      this.plate(f.toast.text, p.x + 16, p.y - 8 - rise, f.toast.ok ? CSS.green : CSS.red, 10);
    }
    if (f.enhanced && !f.reduceMotion) g.fillStyle(C.cyan, 0.05).fillRect(0, (now / 40) % this.view.worldH, this.view.worldW, 2);
    this.texts.end();
  }

  private defenseShape(kind: string, cx: number, cy: number, alpha: number) {
    const g = this.dynG;
    const r = 10;
    const big = this.view.T >= 24;
    if (kind === 'turret') {
      g.fillStyle(C.green, alpha).fillTriangle(cx, cy - r, cx + r, cy + r, cx - r, cy + r);
      if (big && alpha === 1) this.label('T', cx, cy + 4, CSS.bg, 9, 0.5, 0.5);
    } else if (kind === 'guard') {
      g.fillStyle(C.green, alpha).fillCircle(cx, cy, r);
      if (big && alpha === 1) this.label('G', cx, cy, CSS.bg, 9, 0.5, 0.5);
    } else if (kind === 'barricade') {
      g.fillStyle(C.brass, alpha).fillRect(cx - 14, cy - 5, 28, 10);
      if (big && alpha === 1) this.label('B', cx, cy, CSS.bg, 9, 0.5, 0.5);
    } else {
      g.fillStyle(C.cyan, alpha).fillPoints([{ x: cx, y: cy - r }, { x: cx + r, y: cy }, { x: cx, y: cy + r }, { x: cx - r, y: cy }], true);
      if (big && alpha === 1) this.label('F', cx, cy, CSS.bg, 9, 0.5, 0.5);
    }
  }

  private statusMark(g: Phaser.GameObjects.Graphics, status: string, x: number, y: number) {
    if (status === 'contested') {
      g.fillStyle(C.red, 1).fillTriangle(x, y - 6, x + 6, y + 5, x - 6, y + 5);
    } else if (status === 'shielded') {
      g.fillStyle(C.cyan, 1).fillPoints([{ x: x - 5, y: y - 5 }, { x: x + 5, y: y - 5 }, { x: x + 5, y: y + 1 }, { x, y: y + 6 }, { x: x - 5, y: y + 1 }], true);
    } else {
      g.fillStyle(C.green, 1).fillRect(x - 5, y - 5, 10, 10);
      g.lineStyle(2, C.bg, 1).beginPath().moveTo(x - 3, y).lineTo(x - 1, y + 3).lineTo(x + 3, y - 3).strokePath();
    }
  }

  // The fight you can see. Attackers lose HP as they pass your defenses, in proportion to the defense
  // rating they face, so what you see matches how the wave resolves when it lands.
  private paintWave(f: TownFrame, at: (c: number, r: number) => Pt, now: number) {
    const g = this.dynG;
    const plan = f.plan;
    const wave = plan.wave!;
    const mode = this.view.mode;
    const total = Math.max(1, wave.arrivesAt - wave.spawnedAt);
    const progress = Math.min(1, Math.max(0, (now - wave.spawnedAt) / total));
    const ratio = Math.min(1, f.waveRating / Math.max(0.1, wave.strength));
    const dmg = progress * ratio;
    const t = at(wave.target.col, wave.target.row);
    const bandStart = Math.floor(wave.target.col / BAND) * BAND;
    const flicker = f.reduceMotion ? 1 : (Math.floor(now / 90) % 2);
    const units = 3;
    // Unit i falls once the damage passes its share. A wave that out-muscles you keeps some units alive.
    const alive = (i: number) => dmg < (i + 1) / units - 1e-6;
    const shooters = (pos: Pt, layer: 'physical' | 'cyber') => plan.defenses.filter(d => {
      const kind = (DEFENSE_KINDS as Record<string, { layer: string }>)[d.kind];
      if (!kind || kind.layer !== layer || d.kind === 'barricade') return false;
      const c = at(d.col, d.row);
      return Math.hypot(c.x + 16 - pos.x, c.y + 16 - pos.y) <= PHYSICAL_RADIUS * TILE;
    });
    if (wave.kind === 'physical') {
      const local = wavePosition({ tiles: plan.tiles, cols: plan.cols, rows: plan.rows } as never, { col: wave.target.col - bandStart, row: wave.target.row } as never, progress);
      const base = toDisplay(mode, bandStart, 0, plan.rows);
      const head = { x: (base.col + local.col) * TILE, y: (base.row + local.row) * TILE + 16 };
      for (let i = 0; i < units; i++) {
        const pos = { x: head.x - i * 9, y: head.y + (f.reduceMotion ? 0 : ((i % 2) * 3)) };
        if (!alive(i)) {
          const diedAt = ((i + 1) / units) / Math.max(0.01, ratio);
          const since = progress - diedAt;
          if (since >= 0 && since < 0.08) g.lineStyle(2, C.red, 1 - since / 0.08).strokeCircle(pos.x, pos.y, 4 + (since / 0.08) * 10);
          continue;
        }
        const fire = shooters(pos, 'physical');
        const kick = fire.length && flicker ? -2 : 0;
        g.fillStyle(C.red, 1).fillRect(pos.x - 4 + kick, pos.y - 4, 8, 8);
        g.lineStyle(1, C.ink, 0.8).strokeRect(pos.x - 4 + kick, pos.y - 4, 8, 8);
        fire.forEach(d => {
          const c = at(d.col, d.row);
          if (flicker) g.lineStyle(1.5, C.headlight, 0.9).lineBetween(c.x + 16, c.y + 16, pos.x, pos.y);
          g.fillStyle(C.headlight, flicker ? 0.9 : 0.4).fillCircle(c.x + 16, c.y + 16, 3);
        });
        const hp = Math.max(0, 1 - Math.max(0, dmg * units - i));
        g.fillStyle(C.bg, 1).fillRect(pos.x - 6, pos.y - 9, 12, 2);
        g.fillStyle(hp > 0.5 ? C.green : C.red, 1).fillRect(pos.x - 6, pos.y - 9, 12 * Math.min(1, hp), 2);
      }
      this.plate('RAIDERS', head.x, head.y - 16, CSS.red, 9);
    } else if (wave.kind === 'cyber') {
      const zoneTop = at(bandStart, 0).y;
      for (let i = 0; i < 4; i++) {
        const k = Math.min(1, Math.max(0, progress * 1.4 - i * 0.12));
        const pos = { x: t.x + 16, y: zoneTop + k * (t.y - zoneTop) };
        if (dmg >= (i + 1) / 4 - 1e-6) continue;
        g.fillStyle(C.red, 1).fillRect(pos.x - 3, pos.y - 3, 6, 6);
        plan.defenses.filter(d => d.kind === 'firewall').forEach(d => {
          const c = at(d.col, d.row);
          if (flicker && Math.hypot(c.x + 16 - pos.x, c.y + 16 - pos.y) < 6 * TILE) g.lineStyle(1.5, C.cyan, 0.9).lineBetween(c.x + 16, c.y + 16, pos.x, pos.y);
        });
      }
      this.plate('EXPLOIT', t.x + 16, t.y - 12, CSS.red, 9);
    } else {
      const start = at(bandStart, wave.target.row);
      g.lineStyle(2, C.red, 1);
      const x1 = start.x + (t.x - start.x) * progress;
      const y = t.y + 16;
      for (let x = start.x; x < x1; x += 10) g.lineBetween(x, y, Math.min(x + 6, x1), y);
      this.plate('RIVAL RAID', x1, t.y - 4, CSS.red, 9);
    }
    g.lineStyle(2, C.red, 1).strokeRect(t.x + 1, t.y + 1, TILE - 2, TILE - 2);
  }

  private hatch(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, step: number, color: number, alpha: number) {
    g.lineStyle(1, color, alpha);
    for (let d = step; d < w + h; d += step) {
      const x1 = d <= w ? x + d : x + w;
      const y1 = d <= w ? y : y + (d - w);
      const x2 = d <= h ? x : x + (d - h);
      const y2 = d <= h ? y + d : y + h;
      g.lineBetween(x1, y1, x2, y2);
    }
  }

  private paintStatic(f: TownFrame) {
    const plan = f.plan;
    const mode = this.view.mode;
    const g = this.staticG;
    g.clear();
    g.fillStyle(C.bg, 1).fillRect(0, 0, this.view.worldW, this.view.worldH);
    for (let r = 0; r < plan.rows; r++) {
      for (let c = 0; c < plan.cols; c++) {
        const d = toDisplay(mode, c, r, plan.rows);
        const x = d.col * TILE;
        const y = d.row * TILE;
        const t = plan.tiles[r][c];
        g.fillStyle(t === 'road' ? C.road : t === 'plot' ? C.plot : C.block, 1).fillRect(x, y, TILE, TILE);
        g.lineStyle(1, f.enhanced ? C.cyan : 0xffffff, f.enhanced ? 0.1 : 0.04).strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
        if (t === 'road') g.fillStyle(f.enhanced ? C.cyan : C.ink, f.enhanced ? 0.22 : 0.12).fillRect(x + TILE / 2 - 1, y + 5, 2, 6);
      }
    }
    plan.zones.forEach((z, i) => {
      const d = toDisplay(mode, i * BAND, 0, plan.rows);
      const x = d.col * TILE;
      const y = d.row * TILE;
      const w = BAND * TILE;
      const h = plan.rows * TILE;
      if (z.open) g.fillStyle(ZONE_TINT[i], 0.07).fillRect(x, y, w, h);
      else { g.fillStyle(0x05070a, 0.74).fillRect(x, y, w, h); this.hatch(g, x, y, w, h, 16, C.muted, 0.25); }
      g.lineStyle(1, C.muted, 0.4).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    });
  }
}
