import { ZONES, BAND, bandOf, wavePosition } from '../../engine/territory';

// The map is drawn in real CSS pixels, so tiles are always true squares and text is always crisp.
// Wide screens show the four zones as lanes side by side. Phones show them as a 2 x 2 grid.
export const ZOOMS = [1, 1.5, 2];
export const NARROW_PX = 600;

const COLORS = {
  bg: '#0D1117', road: '#2b3139', plot: '#1c222b', block: '#12171e', grid: 'rgba(255,255,255,0.04)',
  brass: '#D4A14B', cyan: '#38BDF8', green: '#22C55E', red: '#EF4444', ink: '#E6EDF3', muted: '#8B949E',
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export const layoutMode = cssW => (cssW < NARROW_PX ? 'grid' : 'strip');

export const displaySize = (mode, cols, rows) =>
  (mode === 'grid' ? { cols: 2 * BAND, rows: 2 * rows } : { cols, rows });

// Engine tile to screen tile. In grid mode band 0 and 1 form the top row, 2 and 3 the bottom row.
export function toDisplay(mode, col, row, rows = 12) {
  if (mode !== 'grid') return { col, row };
  const b = Math.floor(col / BAND);
  return { col: (b % 2) * BAND + (col % BAND), row: Math.floor(b / 2) * rows + row };
}

export function fromDisplay(mode, dc, dr, cols = 24, rows = 12) {
  if (mode !== 'grid') return dc >= 0 && dr >= 0 && dc < cols && dr < rows ? { col: dc, row: dr } : null;
  if (dc < 0 || dr < 0 || dc >= 2 * BAND || dr >= 2 * rows) return null;
  const b = Math.floor(dr / rows) * 2 + Math.floor(dc / BAND);
  return { col: b * BAND + (dc % BAND), row: dr % rows };
}

export const canvasHeight = (mode, cssW) =>
  (mode === 'grid' ? Math.min(Math.round(cssW * 1.6), 520) : Math.round(cssW / 2));

// Everything the renderer and the click handler agree on.
export function viewFor({ cssW, zoom, avatar, cols, rows }) {
  const mode = layoutMode(cssW);
  const d = displaySize(mode, cols, rows);
  const cssH = canvasHeight(mode, cssW);
  // Fit by width or height, whichever is tighter, so tiles stay square and the whole map can be seen.
  const T = Math.min(cssW / (d.cols / zoom), cssH / (d.rows / zoom));
  const visCols = cssW / T;
  const visRows = cssH / T;
  const a = toDisplay(mode, avatar.col, avatar.row, rows);
  // When the map is smaller than the canvas it is centered. Otherwise the camera follows the avatar.
  const camX = visCols >= d.cols ? (d.cols - visCols) / 2 : clamp(a.col + 0.5 - visCols / 2, 0, d.cols - visCols);
  const camY = visRows >= d.rows ? (d.rows - visRows) / 2 : clamp(a.row + 0.5 - visRows / 2, 0, d.rows - visRows);  return { mode, d, cssW, cssH, T, camX, camY, visCols, visRows };
}

// Pointer position in CSS pixels to an engine tile, or null when outside the map.
export function tileAtPoint(px, py, params) {
  const v = viewFor(params);
  const dc = Math.floor(px / v.T + v.camX);
  const dr = Math.floor(py / v.T + v.camY);
  return fromDisplay(v.mode, dc, dr, params.cols, params.rows);
}

const text = (ctx, s, x, y, color, size = 10) => {
  ctx.fillStyle = color;
  ctx.font = `${size}px monospace`;
  ctx.fillText(s, x, y);
};

// Draws the whole town. Shapes and letters carry meaning, so color is never the only signal.
export function drawTown(ctx, p) {
  const { layout, town, businesses, zoom, now, reduceMotion, cssW, dpr = 1, enhanced = false } = p;
  const { tiles, cols, rows } = layout.town;
  const v = viewFor({ cssW, zoom, avatar: town.avatar, cols, rows });
  const { T, mode, cssH, camX, camY } = v;
  const sx = dc => (dc - camX) * T;
  const sy = dr => (dr - camY) * T;
  const at = (col, row) => { const d = toDisplay(mode, col, row, rows); return { x: sx(d.col), y: sy(d.row) }; };
  const font = Math.max(8, Math.min(12, T * 0.36));

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, cssW, cssH);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const { x, y } = at(c, r);
      if (x + T < 0 || y + T < 0 || x > cssW || y > cssH) continue;
      const t = tiles[r][c];
      ctx.fillStyle = t === 'road' ? COLORS.road : t === 'plot' ? COLORS.plot : COLORS.block;
      ctx.fillRect(x, y, T, T);
      ctx.strokeStyle = enhanced ? 'rgba(56,189,248,0.10)' : COLORS.grid;
      ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
      if (t === 'road') {
        ctx.fillStyle = enhanced ? 'rgba(56,189,248,0.22)' : 'rgba(230,237,243,0.12)';
        ctx.fillRect(x + T / 2 - 1, y + T * 0.15, 2, T * 0.2);
      }
    }
  }

  // Zone panels: tinted when open, shaded when locked. Labels are drawn last so nothing covers them.
  const zoneLabels = [];
  ZONES.forEach((z, i) => {
    const origin = at(i * BAND, 0);
    const w = BAND * T;
    const h = rows * T;
    if (i < layout.bands) {
      ctx.fillStyle = z.tile;
      ctx.globalAlpha = 0.07;
      ctx.fillRect(origin.x, origin.y, w, h);
      ctx.globalAlpha = 1;
      zoneLabels.push({ s: z.name.toUpperCase(), x: origin.x, y: origin.y + h - 20, color: z.tile });
    } else {
      ctx.fillStyle = 'rgba(5,7,10,0.74)';
      ctx.fillRect(origin.x, origin.y, w, h);
      ctx.strokeStyle = 'rgba(139,148,158,0.25)';
      ctx.save();
      ctx.beginPath();
      ctx.rect(origin.x, origin.y, w, h);
      ctx.clip();
      for (let k = -h; k < w; k += 16) {
        ctx.beginPath();
        ctx.moveTo(origin.x + k, origin.y + h);
        ctx.lineTo(origin.x + k + h, origin.y);
        ctx.stroke();
      }
      ctx.restore();
      zoneLabels.push({ s: `${z.name.toUpperCase()} (LOCKED)`, x: origin.x, y: origin.y + h - 20, color: COLORS.muted });
    }
    ctx.strokeStyle = COLORS.muted;
    ctx.globalAlpha = 0.4;
    ctx.strokeRect(origin.x + 0.5, origin.y + 0.5, w - 1, h - 1);
    ctx.globalAlpha = 1;
  });

  // Mounted slices as small annex buildings.
  Object.keys(layout.annexPlots).forEach(id => {
    const a = layout.annexPlots[id];
    const { x, y } = at(a.col, a.row);
    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(x + T * 0.28, y + T * 0.28, T * 0.44, T * 0.44);
    text(ctx, 'S', x + T * 0.4, y + T * 0.6, COLORS.bg, font);
  });

  // Stores: letter label, health bar and a status mark.
  Object.keys(layout.storePlots).forEach(id => {
    const sp = layout.storePlots[id];
    const st = town.stores[id];
    const contested = !!st && st.status === 'contested' && st.contestedUntil > now;
    const { x, y } = at(sp.col, sp.row);
    if (enhanced) { ctx.shadowColor = contested ? COLORS.red : COLORS.brass; ctx.shadowBlur = 8; }
    ctx.fillStyle = contested ? '#3a1d1d' : COLORS.brass;
    ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = contested ? COLORS.red : COLORS.ink;
    ctx.lineWidth = contested ? 2 : 1;
    ctx.strokeRect(x + 2, y + 2, T - 4, T - 4);
    ctx.lineWidth = 1;
    const name = (businesses[id] ? businesses[id].name : id).slice(0, 3).toUpperCase();
    text(ctx, name, x + 4, y + T * 0.55, contested ? COLORS.red : COLORS.bg, font);
    const hp = contested ? Math.max(0, 100 - st.takeover) : 100;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(x + 4, y + T - 7, T - 8, 3);
    ctx.fillStyle = hp > 50 ? COLORS.green : COLORS.red;
    ctx.fillRect(x + 4, y + T - 7, ((T - 8) * hp) / 100, 3);
    if (contested) text(ctx, '!', x + T - 9, y + 11, COLORS.red, 12);
  });

  // Defenses: triangle turret, circle guard, striped barricade, diamond firewall.
  town.defenses.forEach(d => {
    const { x, y } = at(d.col, d.row);
    const cx = x + T / 2;
    const cy = y + T / 2;
    const r = T * 0.32;
    if (d.kind === 'turret') {
      ctx.fillStyle = COLORS.green;
      ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r); ctx.lineTo(cx - r, cy + r); ctx.closePath(); ctx.fill();
      text(ctx, 'T', cx - 3, cy + r - 2, COLORS.bg, font);
    } else if (d.kind === 'guard') {
      ctx.fillStyle = COLORS.green;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      text(ctx, 'G', cx - 3, cy + 4, COLORS.bg, font);
    } else if (d.kind === 'barricade') {
      ctx.fillStyle = COLORS.brass;
      ctx.fillRect(x + 2, cy - T * 0.15, T - 4, T * 0.3);
      text(ctx, 'B', cx - 3, cy + 3, COLORS.bg, Math.max(8, font - 1));
    } else {
      ctx.fillStyle = COLORS.cyan;
      ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill();
      text(ctx, 'F', cx - 3, cy + 4, COLORS.bg, font);
    }
  });

  // Incoming wave, always drawn inside the zone of its target so the 2 x 2 layout stays readable.
  const wave = town.activeWave;
  if (wave) {
    const total = Math.max(1, wave.arrivesAt - wave.spawnedAt);
    const progress = clamp((now - wave.spawnedAt) / total, 0, 1);
    const t = at(wave.target.col, wave.target.row);
    const bandStart = bandOf(wave.target.col) * BAND;
    const startAt = at(bandStart, wave.target.row);
    ctx.fillStyle = COLORS.red;
    if (wave.kind === 'physical') {
      const local = wavePosition(layout.town, { col: wave.target.col - bandStart, row: wave.target.row }, progress);
      const base = toDisplay(mode, bandStart, 0, rows);
      const px = sx(base.col + local.col);
      const py = sy(base.row + local.row);
      for (let i = 0; i < 3; i++) ctx.fillRect(px + 4 + i * (T * 0.22), py + T * 0.4 + (reduceMotion ? 0 : (i % 2) * 2), T * 0.18, T * 0.18);
      text(ctx, 'RAIDERS', px, py + T * 0.3, COLORS.red, 10);
    } else if (wave.kind === 'cyber') {
      // Packets fall from the top of the target's zone down onto the store.
      const zoneTop = sy(toDisplay(mode, bandStart, 0, rows).row);
      for (let i = 0; i < 4; i++) {
        const k = clamp(progress * 1.4 - i * 0.12, 0, 1);
        ctx.fillRect(t.x + T / 2 - 3, zoneTop + k * (t.y - zoneTop), 6, 6);
      }
      text(ctx, 'EXPLOIT', t.x + 2, t.y - 4, COLORS.red, 10);
    } else {
      ctx.strokeStyle = COLORS.red;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(startAt.x, t.y + T / 2); ctx.lineTo(startAt.x + (t.x - startAt.x) * progress, t.y + T / 2); ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'RIVAL', startAt.x + (t.x - startAt.x) * progress, t.y - 2, COLORS.red, 10);
    }
    ctx.strokeStyle = COLORS.red;
    ctx.strokeRect(t.x + 1, t.y + 1, T - 2, T - 2);
  }

  zoneLabels.forEach(l => {
    ctx.fillStyle = 'rgba(13,17,23,0.86)';
    ctx.fillRect(l.x + 2, l.y + 2, l.s.length * 6.8 + 10, 16);
    text(ctx, l.s, l.x + 6, l.y + 14, l.color, 11);
  });

  // Avatar: a white diamond with a dark outline.
  const av = at(town.avatar.col, town.avatar.row);
  const ax = av.x + T / 2;
  const ay = av.y + T / 2;
  const ar = Math.max(5, T * 0.28);
  ctx.fillStyle = COLORS.ink;
  ctx.strokeStyle = COLORS.bg;
  ctx.beginPath(); ctx.moveTo(ax, ay - ar); ctx.lineTo(ax + ar, ay); ctx.lineTo(ax, ay + ar); ctx.lineTo(ax - ar, ay); ctx.closePath(); ctx.fill(); ctx.stroke();

  // Enhanced only: a slow scan line. Skipped with reduced motion.
  if (enhanced && !reduceMotion) {
    const y = ((now / 40) % cssH);
    ctx.fillStyle = 'rgba(56,189,248,0.06)';
    ctx.fillRect(0, y, cssW, 2);
  }

  ctx.strokeStyle = COLORS.muted;
  ctx.strokeRect(0.5, 0.5, cssW - 1, cssH - 1);
  return v;
}
