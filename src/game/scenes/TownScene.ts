import Phaser from 'phaser';
import { BAND, wavePosition } from '../../engine/territory';
import { GEAR } from '../../engine/gear';
import { EventBus, type TownFrame } from '../EventBus';
import {
  TILE, viewFor, clampCenter, toDisplay, worldOf, tileAtWorld, nextZoom, pinchZoom, ZOOM_MIN, ZOOM_MAX,
  type View,
} from '../geometry';

// Dark tactical slate. Meaning is carried by shape and text as well as color.
const C = {
  bg: 0x0d1117, surface: 0x161b22, raised: 0x1f2630, border: 0x30363d, road: 0x2b3139, plot: 0x1c222b, block: 0x12171e,
  brass: 0xd4a14b, cyan: 0x38bdf8, green: 0x22c55e, red: 0xef4444, ink: 0xe6edf3, muted: 0x8b949e, contestedFill: 0x3a1d1d,
};
const CSS = { brass: '#D4A14B', cyan: '#38BDF8', green: '#22C55E', red: '#EF4444', ink: '#E6EDF3', muted: '#8B949E', bg: '#0D1117' };
const ZONE_TINT = [0x8b949e, 0x38bdf8, 0xd4a14b, 0x22c55e];
const TAP_SLOP = 8;

// The Town scene paints one TownFrame and reports taps and zoom. It owns no game state.
export class TownScene extends Phaser.Scene {
  private frame: TownFrame | null = null;
  private zoom = 1;
  private center = { x: 0, y: 0 };
  private follow = true;
  private view!: View;
  private staticG!: Phaser.GameObjects.Graphics;
  private dynG!: Phaser.GameObjects.Graphics;
  private pool: Phaser.GameObjects.Text[] = [];
  private poolUsed = 0;
  private staticKey = '';
  private dirty = true;
  private lastPaint = 0;
  private downs = new Map<number, { x: number; y: number }>();
  private pinch: { d0: number; z0: number } | null = null;
  private dragged = false;
  private downAt = 0;
  private offs: (() => void)[] = [];
  private painted = false;

  constructor(private bus: EventBus, private dpr: number) {
    super('TownScene');
  }

  create() {
    this.cameras.main.setBackgroundColor(CSS.bg);
    this.staticG = this.add.graphics().setDepth(0);
    this.dynG = this.add.graphics().setDepth(2);
    this.input.addPointer(1);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    this.input.on('wheel', this.onWheel, this);
    this.offs.push(
      this.bus.on('frame', f => { this.frame = f; this.dirty = true; this.followAvatar(); }),
      this.bus.on('zoom', z => this.setZoom('value' in z ? z.value : nextZoom(this.zoom, z.dir))),
      this.bus.on('resize', r => this.resize(r.width, r.height, r.dpr)),
      this.bus.on('recenter', () => { this.follow = true; this.followAvatar(true); }),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.offs.forEach(o => o()); this.offs = []; });
    this.applyView();
    this.bus.emit('ready');
  }

  // CSS size of the canvas. The game runs at CSS size times DPR and the canvas is scaled back by 1 / DPR.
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
    const cols = plan ? plan.cols : 24;
    const rows = plan ? plan.rows : 12;
    this.view = viewFor({ cssW: w, cssH: h, zoom: this.zoom, cols, rows });
    const cam = this.cameras.main;
    cam.setSize(this.scale.gameSize.width, this.scale.gameSize.height);
    cam.setZoom(this.view.scale * this.dpr);
    const c = clampCenter(this.view, this.center.x, this.center.y);
    this.center = c;
    cam.centerOn(c.x, c.y);
    this.dirty = true;
  }

  private setZoom(z: number) {
    const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    if (next === this.zoom) return;
    this.zoom = next;
    this.applyView();
    if (this.follow) this.followAvatar(true);
    this.bus.emit('zoom-changed', { zoom: this.zoom });
  }

  private followAvatar(force = false) {
    if (!this.frame || !this.view) return;
    if (!this.follow && !force) return;
    const a = this.frame.plan.avatar;
    const p = worldOf(this.view.mode, a.col, a.row, this.frame.plan.rows);
    this.center = clampCenter(this.view, p.x, p.y);
    this.cameras.main.centerOn(this.center.x, this.center.y);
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

  private onMove(p: Phaser.Input.Pointer) {
    const start = this.downs.get(p.id);
    if (!start) return;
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
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    const cell = tileAtWorld(this.view.mode, w.x, w.y, this.frame.plan.cols, this.frame.plan.rows);
    if (cell) this.bus.emit('tap', cell);
  }

  private onWheel(_p: unknown, _o: unknown, _dx: number, dy: number) {
    this.setZoom(nextZoom(this.zoom, dy < 0 ? 1 : -1));
  }

  // ---- painting ----
  update(time: number) {
    const f = this.frame;
    if (!f) return;
    const animating = !!f.plan.wave && !f.plan.paused && !f.reduceMotion;
    if (this.dirty || (animating && time - this.lastPaint > 50)) {
      this.paint(f);
      if (!this.painted) { this.painted = true; this.bus.emit('painted'); }
      this.dirty = false;
      this.lastPaint = time;
    }
  }

  private label(s: string, x: number, y: number, color: string, size: number, ox = 0, oy = 0) {
    let t = this.pool[this.poolUsed];
    if (!t) {
      t = this.add.text(0, 0, '', { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '10px' }).setDepth(3);
      t.setResolution(Math.max(2, this.dpr * 2));
      this.pool.push(t);
    }
    this.poolUsed += 1;
    // Sizes are CSS pixels, so text is equally readable at every zoom and on every phone.
    t.setVisible(true).setText(s).setColor(color).setFontSize(Math.max(1, size / this.view.scale)).setOrigin(ox, oy).setPosition(x, y);
    return t;
  }

  private paint(f: TownFrame) {
    const plan = f.plan;
    const mode = this.view.mode;
    const rows = plan.rows;
    const key = [plan.seed, plan.bands, mode, f.enhanced].join('|');
    if (key !== this.staticKey) { this.paintStatic(f); this.staticKey = key; }
    this.poolUsed = 0;
    const g = this.dynG;
    g.clear();
    const at = (col: number, row: number) => {
      const d = toDisplay(mode, col, row, rows);
      return { x: d.col * TILE, y: d.row * TILE };
    };
    // Zone names, drawn above everything else in the zone.
    plan.zones.forEach((z, i) => {
      const o = at(i * BAND, 0);
      const k = 1 / this.view.scale;
      const hy = o.y + rows * TILE - 18 * k;
      g.fillStyle(C.bg, 0.86).fillRect(o.x + 2 * k, hy, (z.label.length * 6.6 + 10) * k, 16 * k);
      this.label(z.label, o.x + 6 * k, hy + 2 * k, z.open ? '#' + ZONE_TINT[i].toString(16).padStart(6, '0') : CSS.muted, 11);
    });
    // Annex buildings for mounted slices.
    plan.annex.forEach(a => {
      const p = at(a.col, a.row);
      g.fillStyle(C.cyan, 1).fillRect(p.x + 9, p.y + 9, 14, 14);
      if (this.view.T >= 24) this.label('S', p.x + 16, p.y + 16, CSS.bg, 9, 0.5, 0.5);
    });
    // Stores.
    // Detail appears as tiles grow: names from 24 CSS px, income chips from 44 CSS px.
    // The store list under the map always carries the same facts as text.
    const T = this.view.T;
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
        // Status mark: shape plus word, never color alone.
        this.statusMark(g, s.status, p.x + TILE - 10, p.y + 9);
        // Takeover or health bar.
        const hp = hot ? Math.max(0, 100 - s.takeover) : 100;
        g.fillStyle(C.bg, 1).fillRect(p.x + 4, p.y + TILE - 8, TILE - 8, 3);
        g.fillStyle(hp > 50 ? C.green : C.red, 1).fillRect(p.x + 4, p.y + TILE - 8, ((TILE - 8) * hp) / 100, 3);
        // Gear sockets: one square per slot. Filled when equipped.
        s.slots.forEach((kind, i) => {
          const item = s.gear[i];
          const x = p.x + 5 + i * 8;
          const y = p.y + 17;
          g.lineStyle(1, kind === 'style' ? C.brass : C.cyan, 1).strokeRect(x + 0.5, y + 0.5, 6, 6);
          if (item && GEAR[item as keyof typeof GEAR]) g.fillStyle(kind === 'style' ? C.ink : C.cyan, 1).fillRect(x + 2, y + 2, 3, 3);
        });
      }
      // Income or price chip under the tile, and the status word for mounted stores.
      if (T >= 44) {
        const chip = s.fogged ? s.incomeText : `${s.incomeText} ${s.statusText}`;
        const k = 1 / this.view.scale;
        const w = (chip.length * 5.6 + 6) * k;
        // Keep the chip inside the map, so edge stores never lose the start of their income.
        const mid = Math.min(this.view.worldW - w / 2, Math.max(w / 2, p.x + 16));
        g.fillStyle(C.bg, 0.88).fillRect(mid - w / 2, p.y + TILE + 1, w, 12 * k);
        this.label(chip, mid, p.y + TILE + 2 * k, s.fogged ? CSS.muted : s.status === 'contested' ? CSS.red : CSS.ink, 9, 0.5, 0);
      }
      if (sel) g.lineStyle(2, C.cyan, 1).strokeRect(p.x - 1, p.y - 1, TILE + 2, TILE + 2);
    });
    // Defenses: triangle turret, circle guard, striped barricade, diamond firewall.
    plan.defenses.forEach(d => {
      const p = at(d.col, d.row);
      const cx = p.x + 16;
      const cy = p.y + 16;
      const r = 10;
      if (d.kind === 'turret') {
        g.fillStyle(C.green, 1).fillTriangle(cx, cy - r, cx + r, cy + r, cx - r, cy + r);
        if (this.view.T >= 24) this.label('T', cx, cy + 4, CSS.bg, 10, 0.5, 0.5);
      } else if (d.kind === 'guard') {
        g.fillStyle(C.green, 1).fillCircle(cx, cy, r);
        if (this.view.T >= 24) this.label('G', cx, cy, CSS.bg, 10, 0.5, 0.5);
      } else if (d.kind === 'barricade') {
        g.fillStyle(C.brass, 1).fillRect(p.x + 2, cy - 5, TILE - 4, 10);
        if (this.view.T >= 24) this.label('B', cx, cy, CSS.bg, 9, 0.5, 0.5);
      } else {
        g.fillStyle(C.cyan, 1).fillPoints([{ x: cx, y: cy - r }, { x: cx + r, y: cy }, { x: cx, y: cy + r }, { x: cx - r, y: cy }] as Phaser.Types.Math.Vector2Like[], true);
        if (this.view.T >= 24) this.label('F', cx, cy, CSS.bg, 10, 0.5, 0.5);
      }
    });
    // Incoming wave.
    if (plan.wave && !plan.paused) this.paintWave(g, f, at);
    // Avatar: white diamond with a dark outline.
    const av = at(plan.avatar.col, plan.avatar.row);
    const ax = av.x + 16;
    const ay = av.y + 16;
    g.fillStyle(C.ink, 1).fillPoints([{ x: ax, y: ay - 9 }, { x: ax + 9, y: ay }, { x: ax, y: ay + 9 }, { x: ax - 9, y: ay }] as Phaser.Types.Math.Vector2Like[], true);
    g.lineStyle(2, C.bg, 1).strokePoints([{ x: ax, y: ay - 9 }, { x: ax + 9, y: ay }, { x: ax, y: ay + 9 }, { x: ax - 9, y: ay }] as Phaser.Types.Math.Vector2Like[], true);
    // Enhanced only: a slow scan line. Skipped with reduced motion.
    if (f.enhanced && !f.reduceMotion) {
      const h = this.view.worldH;
      g.fillStyle(C.cyan, 0.06).fillRect(0, (Date.now() / 40) % h, this.view.worldW, 2);
    }
    for (let i = this.poolUsed; i < this.pool.length; i++) this.pool[i].setVisible(false);
  }

  private statusMark(g: Phaser.GameObjects.Graphics, status: string, x: number, y: number) {
    if (status === 'contested') {
      g.fillStyle(C.red, 1).fillTriangle(x, y - 6, x + 6, y + 5, x - 6, y + 5);
      if (this.view.T >= 24) this.label('!', x, y + 1, CSS.ink, 8, 0.5, 0.5);
    } else if (status === 'shielded') {
      g.fillStyle(C.cyan, 1).fillPoints([{ x: x - 5, y: y - 5 }, { x: x + 5, y: y - 5 }, { x: x + 5, y: y + 1 }, { x, y: y + 6 }, { x: x - 5, y: y + 1 }] as Phaser.Types.Math.Vector2Like[], true);
    } else {
      g.fillStyle(C.green, 1).fillRect(x - 5, y - 5, 10, 10);
      g.lineStyle(2, C.bg, 1).beginPath().moveTo(x - 3, y).lineTo(x - 1, y + 3).lineTo(x + 3, y - 3).strokePath();
    }
  }

  private paintWave(g: Phaser.GameObjects.Graphics, f: TownFrame, at: (c: number, r: number) => { x: number; y: number }) {
    const plan = f.plan;
    const wave = plan.wave!;
    const mode = this.view.mode;
    const total = Math.max(1, wave.arrivesAt - wave.spawnedAt);
    const progress = Math.min(1, Math.max(0, (Date.now() - wave.spawnedAt) / total));
    const t = at(wave.target.col, wave.target.row);
    const bandStart = Math.floor(wave.target.col / BAND) * BAND;
    const start = at(bandStart, wave.target.row);
    if (wave.kind === 'physical') {
      const local = wavePosition({ tiles: plan.tiles, cols: plan.cols, rows: plan.rows } as never, { col: wave.target.col - bandStart, row: wave.target.row } as never, progress);
      const base = toDisplay(mode, bandStart, 0, plan.rows);
      const px = (base.col + local.col) * TILE;
      const py = (base.row + local.row) * TILE;
      g.fillStyle(C.red, 1);
      for (let i = 0; i < 3; i++) g.fillRect(px + 4 + i * 7, py + 13 + (f.reduceMotion ? 0 : (i % 2) * 2), 6, 6);
      this.label('RAIDERS', px, py + 3, CSS.red, 9);
    } else if (wave.kind === 'cyber') {
      const zoneTop = at(bandStart, 0).y;
      g.fillStyle(C.red, 1);
      for (let i = 0; i < 4; i++) {
        const k = Math.min(1, Math.max(0, progress * 1.4 - i * 0.12));
        g.fillRect(t.x + 13, zoneTop + k * (t.y - zoneTop), 6, 6);
      }
      this.label('EXPLOIT', t.x + 2, t.y - 10, CSS.red, 9);
    } else {
      g.lineStyle(2, C.red, 1);
      const x1 = start.x + (t.x - start.x) * progress;
      const y = t.y + 16;
      for (let x = start.x; x < x1; x += 10) g.lineBetween(x, y, Math.min(x + 6, x1), y);
      this.label('RIVAL', x1, t.y - 2, CSS.red, 9);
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
      if (z.open) {
        g.fillStyle(ZONE_TINT[i], 0.07).fillRect(x, y, w, h);
      } else {
        g.fillStyle(0x05070a, 0.74).fillRect(x, y, w, h);
        this.hatch(g, x, y, w, h, 16, C.muted, 0.25);
      }
      g.lineStyle(1, C.muted, 0.4).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    });
  }
}
