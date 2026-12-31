import fs from 'fs';
import path from 'path';
import { generateTown, assignStorePlots, assignAnnexPlots, COLS, ROWS } from './engine/territory';
import {
  toDisplay, fromDisplay, layoutMode, viewFor, tileAtPoint, canvasHeight, displaySize, drawTown, ZOOMS,
} from './components/Command/drawTown';
import { defaultGraphics, loadGraphics, saveGraphics, enhancedActive } from './utils/graphics';

const mockMedia = map => {
  window.matchMedia = q => ({
    matches: !!map[q], media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  });
};
afterEach(() => { delete window.matchMedia; localStorage.clear(); });

describe('map geometry', () => {
  test('zones are lanes on wide screens and a 2 x 2 grid on phones, split at 600px', () => {
    expect(layoutMode(320)).toBe('grid');
    expect(layoutMode(599)).toBe('grid');
    expect(layoutMode(600)).toBe('strip');
    expect(layoutMode(1200)).toBe('strip');
    expect(displaySize('grid', COLS, ROWS)).toEqual({ cols: 12, rows: 24 });
    expect(displaySize('strip', COLS, ROWS)).toEqual({ cols: 24, rows: 12 });
  });

  test('engine and screen tiles map back and forth without losing any tile', () => {
    ['strip', 'grid'].forEach(mode => {
      const seen = new Set();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const d = toDisplay(mode, c, r, ROWS);
          seen.add(`${d.col},${d.row}`);
          expect(fromDisplay(mode, d.col, d.row, COLS, ROWS)).toEqual({ col: c, row: r });
        }
      }
      expect(seen.size).toBe(COLS * ROWS);
    });
    expect(fromDisplay('grid', 12, 0, COLS, ROWS)).toBeNull();
    expect(fromDisplay('strip', -1, 0, COLS, ROWS)).toBeNull();
  });

  test('the four zones form a 2 x 2 block on phones', () => {
    const origin = band => toDisplay('grid', band * 6, 0, ROWS);
    expect(origin(0)).toEqual({ col: 0, row: 0 });
    expect(origin(1)).toEqual({ col: 6, row: 0 });
    expect(origin(2)).toEqual({ col: 0, row: 12 });
    expect(origin(3)).toEqual({ col: 6, row: 12 });
  });

  const avatar = { col: 1, row: 1 };
  const params = (cssW, zoom = 1) => ({ cssW, zoom, avatar, cols: COLS, rows: ROWS });

  test('tiles are true squares and the whole map is visible at zoom 1 on every phone width', () => {
    [320, 375, 430, 599, 600, 768, 1200].forEach(w => {
      const v = viewFor(params(w));
      expect(v.cssH).toBe(canvasHeight(v.mode, w));
      // One tile size for both axes, so a tile is as wide as it is tall by construction.
      expect(v.T * v.visCols).toBeCloseTo(w, 5);
      expect(v.T * v.visRows).toBeCloseTo(v.cssH, 5);
      expect(v.visCols).toBeGreaterThanOrEqual(v.d.cols - 1e-9);
      expect(v.visRows).toBeGreaterThanOrEqual(v.d.rows - 1e-9);
      expect(v.T).toBeGreaterThanOrEqual(12); // readable on a 320px phone
    });
  });

  test('zooming in shows fewer tiles and the camera follows the avatar', () => {
    const wide = viewFor(params(800, 1));
    const near = viewFor({ ...params(800, 2), avatar: { col: 20, row: 10 } });
    expect(near.T).toBeGreaterThan(wide.T);
    expect(near.camX).toBeGreaterThan(0);
    expect(ZOOMS).toEqual([1, 1.5, 2]);
  });

  test('a click lands on the same engine tile that was drawn there', () => {
    [320, 800].forEach(w => {
      [1, 2].forEach(zoom => {
        const p = { ...params(w, zoom), avatar: { col: 3, row: 4 } };
        const v = viewFor(p);
        for (const [c, r] of [[3, 4], [2, 3], [4, 5]]) {
          const d = toDisplay(v.mode, c, r, ROWS);
          const px = (d.col + 0.5 - v.camX) * v.T;
          const py = (d.row + 0.5 - v.camY) * v.T;
          expect(tileAtPoint(px, py, p)).toEqual({ col: c, row: r });
        }
        expect(tileAtPoint(-5, -5, p)).toBeNull();
      });
    });
  });
});

describe('drawTown', () => {
  const makeCtx = () => {
    const calls = { fillText: [], fillRect: 0 };
    const ctx = new Proxy({ calls }, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'fillText') return s => { calls.fillText.push(s); };
        if (k === 'fillRect') return () => { calls.fillRect += 1; };
        return () => {};
      },
      set(t, k, v) { t[k] = v; return true; },
    });
    return ctx;
  };
  const baseTown = { seed: 1337, avatar: { col: 1, row: 1 }, defenses: [], stores: {}, activeWave: null };
  const scene = (extra = {}, mounted = 12) => {
    const town = generateTown(1337);
    const ids = Array.from({ length: mounted }, (_, i) => `s${i}`);
    const storePlots = assignStorePlots(town, ['lemonade_stand', 'newspaper_delivery'], 3);
    return {
      layout: { town, bands: 3, storePlots, annexPlots: assignAnnexPlots(town, ids, 3, storePlots) },
      town: { ...baseTown, ...extra.town },
      businesses: { lemonade_stand: { name: 'Lemonade stand' }, newspaper_delivery: { name: 'Newspaper' } },
      zoom: 1, now: 5000, reduceMotion: false, cssW: 320, dpr: 2, enhanced: false, ...extra.p,
    };
  };

  test('draws every zone label, in both layouts, without throwing', () => {
    [320, 900].forEach(cssW => {
      const ctx = makeCtx();
      drawTown(ctx, scene({ p: { cssW } }));
      expect(ctx.calls.fillRect).toBeGreaterThan(100);
      const labels = ctx.calls.fillText.join(' ');
      expect(labels).toContain('ROADS');
      expect(labels).toContain('OCEANS');
      expect(labels).toContain('SKIES');
      expect(labels).toContain('PLANETS (LOCKED)');
    });
  });

  test('draws contested stores, defenses, every wave kind, and enhanced accents', () => {
    const defenses = ['turret', 'guard', 'barricade', 'firewall'].map((kind, i) => ({ id: kind, kind, col: 2 + i, row: 2 }));
    const stores = { lemonade_stand: { status: 'contested', contestedUntil: 9e9, takeover: 40 } };
    const target = Object.values(assignStorePlots(generateTown(1337), ['lemonade_stand'], 3))[0];
    ['physical', 'cyber', 'bot'].forEach(kind => {
      [320, 900].forEach(cssW => {
        const ctx = makeCtx();
        const town = { defenses, stores, activeWave: { kind, target: { id: 'lemonade_stand', ...target }, strength: 5, spawnedAt: 1000, arrivesAt: 9000, activeDefense: 0 } };
        expect(() => drawTown(ctx, scene({ town, p: { cssW, enhanced: true, now: 4000 } }))).not.toThrow();
        expect(ctx.calls.fillText.join(' ')).toMatch(/RAIDERS|EXPLOIT|RIVAL/);
      });
    });
  });

  test('reduced motion and high zoom still draw', () => {
    const ctx = makeCtx();
    expect(() => drawTown(ctx, scene({ p: { reduceMotion: true, zoom: 2 } }))).not.toThrow();
  });
});

describe('graphics preference', () => {
  test('defaults to lite on phones and with reduced motion, enhanced on large screens', () => {
    mockMedia({});
    expect(defaultGraphics()).toBe('lite');
    mockMedia({ '(min-width: 1100px)': true });
    expect(defaultGraphics()).toBe('enhanced');
    mockMedia({ '(min-width: 1100px)': true, '(prefers-reduced-motion: reduce)': true });
    expect(defaultGraphics()).toBe('lite');
  });

  test('a saved choice wins, and junk is ignored', () => {
    mockMedia({ '(min-width: 1100px)': true });
    saveGraphics('lite');
    expect(loadGraphics()).toBe('lite');
    localStorage.setItem('Empire_Graphics', 'ultra');
    expect(loadGraphics()).toBe('enhanced');
  });

  test('enhanced only draws on wide screens and never with reduced motion', () => {
    mockMedia({ '(min-width: 1100px)': true });
    expect(enhancedActive('enhanced')).toBe(true);
    expect(enhancedActive('lite')).toBe(false);
    mockMedia({});
    expect(enhancedActive('enhanced')).toBe(false);
    mockMedia({ '(min-width: 1100px)': true, '(prefers-reduced-motion: reduce)': true });
    expect(enhancedActive('enhanced')).toBe(false);
  });
});

// Guards for the exact mobile bugs. jsdom has no layout engine, so these check the rules themselves.
describe('mobile CSS guards', () => {
  const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const theme = read('theme.css');
  const app = read('App.css');
  const sheet = read('components/Command/CommandSheet.css');
  const biz = read('components/Business/Business.css');
  const drawer = read('components/BuildDrawer/BuildDrawer.css');

  test('global safety rules', () => {
    expect(theme).toMatch(/\*, \*::before, \*::after \{ box-sizing: border-box; \}/);
    expect(theme).toMatch(/html, body \{ max-width: 100%; overflow-x: hidden; overflow-x: clip; \}/);
    expect(theme).toMatch(/overflow-wrap: anywhere/);
    expect(theme).toMatch(/\.blank-input \{ max-width: 100%/);
    expect(theme).toMatch(/min-height: 44px/);
    expect(theme).toMatch(/env\(safe-area-inset-bottom\)/);
  });

  test('the shell is mobile first: a fixed bottom bar, then a sidebar from 1100px', () => {
    expect(app).toMatch(/\.side-bar \{\s*position: fixed;/);
    expect(app).toMatch(/grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
    expect(app).toMatch(/@media \(min-width: 768px\)/);
    expect(app).toMatch(/@media \(min-width: 1100px\)/);
    expect(app).toMatch(/\.main \{[^}]*calc\(84px \+ env\(safe-area-inset-bottom\)\)/);
    expect(app).toMatch(/clamp\(28px, 8vw, 48px\)/);
    expect(app).not.toMatch(/justify-content: space-between;\s*\}\s*\.side-bar img/);
  });

  test('the command sheet is only pushed beside the build drawer on wide desktops', () => {
    expect(sheet).not.toMatch(/right: min\(560px, 100vw\)/);
    expect(sheet).toMatch(/\.command-sheet\.with-drawer \{ right: 0; \}/);
    const wide = sheet.split('@media (min-width: 1140px)')[1];
    expect(wide).toMatch(/with-drawer \{ right: 560px; \}/);
    expect(sheet).toMatch(/grid-template-areas: "label pct" "bar bar"/);
    expect(sheet).toMatch(/\.rivals li \{ flex-wrap: wrap/);
  });

  test('the map canvas is no longer squashed by CSS', () => {
    expect(sheet).not.toMatch(/height: 130px/);
    expect(sheet).not.toMatch(/aspect-ratio/);
  });

  test('business cards can shrink and use a grid for buy and timer', () => {
    expect(biz).toMatch(/\.business-content \{[^}]*min-width: 0/);
    expect(biz).toMatch(/\.business-buy-and-timer \{[^}]*display: grid;[^}]*grid-template-columns: minmax\(0, 1fr\) auto/);
    expect(biz).not.toMatch(/margin-right: 10px/);
    expect(biz).toMatch(/max-width: calc\(100% - 20px\)/);
    expect(biz).toMatch(/@media \(max-width: 359px\)/);
  });

  test('drawers are full-screen on phones and tidy their ladder', () => {
    expect(drawer).toMatch(/\.build-drawer \{\s*width: 100%;\s*max-width: 100vw;/);
    expect(drawer).toMatch(/\.ladder \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
    expect(drawer).toMatch(/max-height: 100dvh/);
  });

  test('no pill shapes and no emoji anywhere in the shipped source', () => {
    const files = [];
    const walk = dir => fs.readdirSync(dir).forEach(f => {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.(css|js)$/.test(f) && !/\.test\.js$/.test(f) && !/serviceWorker|setupTests/.test(f)) files.push(p);
    });
    walk(__dirname);
    files.forEach(f => {
      const src = fs.readFileSync(f, 'utf8');
      expect(`${f}: ${/border-radius:\s*(50%|\d{2,}px|999)/.test(src)}`).toBe(`${f}: false`);
      expect(`${f}: ${/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(src)}`).toBe(`${f}: false`);
    });
  });
});
