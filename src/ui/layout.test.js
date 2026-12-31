import fs from 'fs';
import path from 'path';
import { defaultGraphics, loadGraphics, saveGraphics, enhancedActive } from '../utils/graphics';

const mockMedia = map => {
  window.matchMedia = q => ({
    matches: !!map[q], media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  });
};
afterEach(() => { delete window.matchMedia; localStorage.clear(); });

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
  const app = read('shell.css');
  const sheet = read('Command/CommandSheet.css');
  const biz = read('Business/Business.css');
  const drawer = read('BuildDrawer/BuildDrawer.css');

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
    expect(app).toMatch(/grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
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
      else if (/\.(css|js|jsx|ts|tsx)$/.test(f) && !/\.test\.(js|jsx|ts|tsx)$/.test(f)) files.push(p);
    });
    walk(path.join(__dirname, '..'));
    files.forEach(f => {
      const src = fs.readFileSync(f, 'utf8');
      expect(`${f}: ${/border-radius:\s*(50%|\d{2,}px|999)/.test(src)}`).toBe(`${f}: false`);
      expect(`${f}: ${/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(src)}`).toBe(`${f}: false`);
    });
  });
});

describe('renderer choice', () => {
  test('Lite and phones use Canvas, only desktop Enhanced uses WebGL', async () => {
    const { rendererFor } = await import('../utils/graphics');
    mockMedia({ '(min-width: 1100px)': true });
    expect(rendererFor('lite')).toBe('canvas');
    expect(rendererFor('enhanced')).toBe('auto');
    mockMedia({});
    expect(rendererFor('enhanced')).toBe('canvas');
    mockMedia({ '(min-width: 1100px)': true, '(prefers-reduced-motion: reduce)': true });
    expect(rendererFor('enhanced')).toBe('canvas');
  });
});
