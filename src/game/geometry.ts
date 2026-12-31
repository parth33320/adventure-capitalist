// Pure town geometry. No Phaser and no DOM, so it is unit-tested directly and shared by the scene.
// Tiles are true squares: one world unit size (TILE) on both axes, and the camera scales both together.
import { BAND } from '../engine/territory';

export const TILE = 32;
export const NARROW_PX = 600;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const ZOOM_STEP = 0.5;
// The three preset zooms the old canvas offered, kept for the zoom buttons.
export const ZOOMS = [1, 1.5, 2];

export type LayoutMode = 'strip' | 'grid';
export interface Cell { col: number; row: number }

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Wide screens show the four zones as lanes side by side. Phones stack them in a 2 x 2 grid.
export const layoutMode = (cssW: number): LayoutMode => (cssW < NARROW_PX ? 'grid' : 'strip');

export const displaySize = (mode: LayoutMode, cols: number, rows: number) =>
  (mode === 'grid' ? { cols: 2 * BAND, rows: 2 * rows } : { cols, rows });

// Engine tile to screen tile. In grid mode bands 0 and 1 form the top row, bands 2 and 3 the bottom row.
export function toDisplay(mode: LayoutMode, col: number, row: number, rows = 12): Cell {
  if (mode !== 'grid') return { col, row };
  const b = Math.floor(col / BAND);
  return { col: (b % 2) * BAND + (col % BAND), row: Math.floor(b / 2) * rows + row };
}

export function fromDisplay(mode: LayoutMode, dc: number, dr: number, cols = 24, rows = 12): Cell | null {
  if (mode !== 'grid') return dc >= 0 && dr >= 0 && dc < cols && dr < rows ? { col: dc, row: dr } : null;
  if (dc < 0 || dr < 0 || dc >= 2 * BAND || dr >= 2 * rows) return null;
  const b = Math.floor(dr / rows) * 2 + Math.floor(dc / BAND);
  return { col: b * BAND + (dc % BAND), row: dr % rows };
}

// The canvas height is fixed from the width, so opening a panel never moves the canvas.
export const canvasHeight = (mode: LayoutMode, cssW: number) =>
  (mode === 'grid' ? Math.min(Math.round(cssW * 1.6), 520) : Math.round(cssW / 2));

export interface ViewParams { cssW: number; cssH?: number; zoom: number; cols: number; rows: number }
export interface View {
  mode: LayoutMode;
  d: { cols: number; rows: number };
  worldW: number;
  worldH: number;
  cssW: number;
  cssH: number;
  fit: number;
  // CSS pixels per world unit at the current zoom. One value for both axes, so tiles stay square.
  scale: number;
  // CSS pixels per tile.
  T: number;
  viewWorldW: number;
  viewWorldH: number;
}

export function viewFor({ cssW, cssH, zoom, cols, rows }: ViewParams): View {
  const mode = layoutMode(cssW);
  const d = displaySize(mode, cols, rows);
  const h = cssH || canvasHeight(mode, cssW);
  const worldW = d.cols * TILE;
  const worldH = d.rows * TILE;
  // Fit the whole map by width or height, whichever is tighter. Zoom 1 always shows every tile.
  const fit = Math.min(cssW / worldW, h / worldH);
  const scale = fit * clamp(zoom, ZOOM_MIN, ZOOM_MAX);
  return { mode, d, worldW, worldH, cssW, cssH: h, fit, scale, T: TILE * scale, viewWorldW: cssW / scale, viewWorldH: h / scale };
}

// Where the camera should look (world units). A map smaller than the view is centered.
export function clampCenter(v: View, cx: number, cy: number) {
  const hx = v.viewWorldW / 2;
  const hy = v.viewWorldH / 2;
  return {
    x: v.viewWorldW >= v.worldW ? v.worldW / 2 : clamp(cx, hx, v.worldW - hx),
    y: v.viewWorldH >= v.worldH ? v.worldH / 2 : clamp(cy, hy, v.worldH - hy),
  };
}

// World coordinates of the centre of an engine tile.
export function worldOf(mode: LayoutMode, col: number, row: number, rows = 12) {
  const d = toDisplay(mode, col, row, rows);
  return { x: (d.col + 0.5) * TILE, y: (d.row + 0.5) * TILE };
}

// A point in world units to an engine tile, or null outside the map.
export function tileAtWorld(mode: LayoutMode, wx: number, wy: number, cols = 24, rows = 12): Cell | null {
  return fromDisplay(mode, Math.floor(wx / TILE), Math.floor(wy / TILE), cols, rows);
}

// A pointer position in CSS pixels (relative to the canvas) to an engine tile.
export function tileAtPoint(px: number, py: number, params: ViewParams & { center: { x: number; y: number } }) {
  const v = viewFor(params);
  const c = clampCenter(v, params.center.x, params.center.y);
  const wx = (px - v.cssW / 2) / v.scale + c.x;
  const wy = (py - v.cssH / 2) / v.scale + c.y;
  return tileAtWorld(v.mode, wx, wy, params.cols, params.rows);
}

export const nextZoom = (zoom: number, dir: 1 | -1) => clamp(Math.round((zoom + dir * ZOOM_STEP) * 100) / 100, ZOOM_MIN, ZOOM_MAX);

// Pinch: the zoom after two fingers move from distance d0 to d1.
export const pinchZoom = (zoom: number, d0: number, d1: number) => (d0 > 0 ? clamp(zoom * (d1 / d0), ZOOM_MIN, ZOOM_MAX) : zoom);
