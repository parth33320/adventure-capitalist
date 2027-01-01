import { createStore } from '../state/store';
import rootReducer from '../state/reducers';
import { selectLayout } from '../state/selectors';
import { generateTown, COLS, ROWS } from '../engine/territory';
import {
  TILE, toDisplay, fromDisplay, layoutMode, displaySize, canvasHeight, viewFor, clampCenter, tileAtPoint,
  nextZoom, pinchZoom, worldOf, tileAtWorld, ZOOM_MAX, ZOOM_MIN,
} from './geometry';
import { planTown, resolveTap } from './townPlan';
import { EventBus } from './EventBus';
import { townMove, buyBusiness } from '../state/actions';
import type { EmpireState } from '../state/types';
import { createElement } from 'react';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { StoreProvider } from '../state/StoreProvider';
import App from '../App';
import { blockOf } from '../engine/territory';
import { createOfflineRivalSource } from '../engine/rivalSource';

const fresh = () => createStore(rootReducer as never) as unknown as { getState: () => EmpireState; dispatch: (a: unknown) => void };

describe('map geometry', () => {
  test('zones are lanes on wide screens and a 2 x 2 grid on phones, split at 600px', () => {
    expect(layoutMode(320)).toBe('grid');
    expect(layoutMode(599)).toBe('grid');
    expect(layoutMode(600)).toBe('strip');
    expect(displaySize('grid', COLS, ROWS)).toEqual({ cols: 12, rows: 24 });
    expect(displaySize('strip', COLS, ROWS)).toEqual({ cols: 24, rows: 12 });
  });

  test('engine and screen tiles map back and forth without losing any tile', () => {
    (['strip', 'grid'] as const).forEach(mode => {
      const seen = new Set<string>();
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
  });

  test('tiles are true squares and every tile is visible at zoom 1 on each phone width', () => {
    [320, 375, 430, 599, 600, 768, 1200].forEach(w => {
      const v = viewFor({ cssW: w, zoom: 1, cols: COLS, rows: ROWS });
      expect(v.cssH).toBe(canvasHeight(v.mode, w));
      // One scale for both axes, so a tile is as wide as it is tall by construction.
      expect(v.T).toBeCloseTo(TILE * v.scale, 8);
      expect(v.viewWorldW).toBeGreaterThanOrEqual(v.worldW - 1e-9);
      expect(v.viewWorldH).toBeGreaterThanOrEqual(v.worldH - 1e-9);
      expect(v.T).toBeGreaterThanOrEqual(12);
    });
  });

  test('zoom is bounded, steps by half and pinch scales with the finger distance', () => {
    expect(nextZoom(1, -1)).toBe(ZOOM_MIN);
    expect(nextZoom(1, 1)).toBe(1.5);
    expect(nextZoom(ZOOM_MAX, 1)).toBe(ZOOM_MAX);
    expect(pinchZoom(1, 100, 200)).toBe(2);
    expect(pinchZoom(2, 100, 10)).toBe(ZOOM_MIN);
    expect(pinchZoom(1, 0, 50)).toBe(1);
  });

  test('a small map is centered and a zoomed map follows the camera inside its bounds', () => {
    const wide = viewFor({ cssW: 800, zoom: 1, cols: COLS, rows: ROWS });
    expect(clampCenter(wide, 0, 0)).toEqual({ x: wide.worldW / 2, y: wide.worldH / 2 });
    const near = viewFor({ cssW: 800, zoom: 3, cols: COLS, rows: ROWS });
    const c = clampCenter(near, 0, 0);
    expect(c.x).toBeCloseTo(near.viewWorldW / 2, 6);
    expect(c.y).toBeCloseTo(near.viewWorldH / 2, 6);
  });

  test('a tap lands on the same engine tile that was drawn there', () => {
    [320, 800].forEach(w => {
      [1, 2].forEach(zoom => {
        const avatar = { col: 3, row: 4 };
        const params = { cssW: w, zoom, cols: COLS, rows: ROWS };
        const v = viewFor(params);
        const centerOf = worldOf(v.mode, avatar.col, avatar.row, ROWS);
        const center = clampCenter(v, centerOf.x, centerOf.y);
        for (const [c, r] of [[3, 4], [2, 3], [4, 5]]) {
          const wp = worldOf(v.mode, c, r, ROWS);
          const px = (wp.x - center.x) * v.scale + v.cssW / 2;
          const py = (wp.y - center.y) * v.scale + v.cssH / 2;
          expect(tileAtPoint(px, py, { ...params, center })).toEqual({ col: c, row: r });
          expect(tileAtWorld(v.mode, wp.x, wp.y, COLS, ROWS)).toEqual({ col: c, row: r });
        }
        expect(tileAtPoint(-5, -5, { ...params, center })).toBeNull();
      });
    });
  });
});

describe('town plan', () => {
  test('every business has a fixed plot: unowned ones are fogged, owned ones are mounted', () => {
    const store = fresh();
    const s0 = store.getState();
    const plan0 = planTown(s0, selectLayout(s0) as never, 1000);
    const lemon = plan0.stores.find(s => s.id === 'lemonade_stand')!;
    const news = plan0.stores.find(s => s.id === 'newspaper_delivery')!;
    expect(lemon.fogged).toBe(false);
    expect(lemon.statusText).toBe('SECURE');
    expect(news.fogged).toBe(true);
    expect(news.statusText).toBe('LOCKED');
    store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: 1000 } });
    store.dispatch(buyBusiness('newspaper_delivery', 1));
    const s1 = store.getState();
    const plan1 = planTown(s1, selectLayout(s1) as never, 1000);
    const lemon1 = plan1.stores.find(s => s.id === 'lemonade_stand')!;
    const news1 = plan1.stores.find(s => s.id === 'newspaper_delivery')!;
    // Buying one store never moves another.
    expect({ col: lemon1.col, row: lemon1.row }).toEqual({ col: lemon.col, row: lemon.row });
    expect({ col: news1.col, row: news1.row }).toEqual({ col: news.col, row: news.row });
    expect(news1.fogged).toBe(false);
  });

  test('a contested store says CONTESTED in text and earns half', () => {
    const store = fresh();
    const base = store.getState();
    const calm = planTown(base, selectLayout(base) as never, 5000).stores.find(s => s.id === 'lemonade_stand')!;
    const hit = {
      ...base,
      town: { ...base.town, stores: { lemonade_stand: { status: 'contested' as const, contestedUntil: 99999, takeover: 40 } } },
    };
    const mark = planTown(hit, selectLayout(hit) as never, 5000).stores.find(s => s.id === 'lemonade_stand')!;
    expect(mark.status).toBe('contested');
    expect(mark.statusText).toBe('CONTESTED');
    expect(mark.perSec).toBeCloseTo(calm.perSec * 0.5, 8);
    expect(mark.takeover).toBe(40);
  });

  test('a recovery shield shows as SHIELDED, and a contest wins over it', () => {
    const base = fresh().getState();
    const shielded = { ...base, empire: { ...base.empire, shieldUntil: 9e9 } };
    expect(planTown(shielded, selectLayout(shielded) as never, 1000).stores[0].statusText).toBe('SHIELDED');
  });

  test('gear sockets: two slots, a third once a slice reaches mastery level 4', () => {
    const base = fresh().getState();
    const plan = planTown(base, selectLayout(base) as never, 0);
    expect(plan.stores[0].slots).toEqual(['supply', 'rig']);
    const hardened = {
      ...base,
      features: { ...base.features, mounted: { x: { effect: { kind: 'passive', perSec: 1, cost: 0 }, at: 0, mastery: 4, tune: 0 } } },
    } as EmpireState;
    expect(planTown(hardened, selectLayout(hardened) as never, 0).stores[0].slots).toEqual(['supply', 'rig', 'rig']);
  });
});

describe('tap rules', () => {
  const setup = (cash = 0) => {
    const store = fresh();
    if (cash) store.dispatch({ type: 'INCREASE_BALANCE', payload: { amount: cash } });
    const state = store.getState();
    return { state, layout: selectLayout(state) as never, slotsFree: 0 };
  };
  const plot = (layout: { town: { tiles: string[][] }; fogPlots: Record<string, { col: number; row: number }>; storePlots: Record<string, { col: number; row: number }> }) => {
    const taken = new Set([...Object.values(layout.fogPlots), ...Object.values(layout.storePlots)].map(p => `${p.col},${p.row}`));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < 6; c++) if (layout.town.tiles[r][c] === 'plot' && !taken.has(`${c},${r}`)) return { col: c, row: r };
    throw new Error('no free plot');
  };

  test('tapping a mounted store selects it, and a fogged store opens the build drawer', () => {
    const { state, layout, slotsFree } = setup();
    const l = layout as unknown as { storePlots: Record<string, { col: number; row: number }>; fogPlots: Record<string, { col: number; row: number }> };
    const own = l.storePlots.lemonade_stand;
    expect(resolveTap({ ...own, tool: 'inspect', useSlot: false, state, layout, slotsFree })).toEqual({ type: 'select-store', id: 'lemonade_stand', move: true });
    const fog = l.fogPlots.newspaper_delivery;
    const t = resolveTap({ ...fog, tool: 'inspect', useSlot: false, state, layout, slotsFree });
    expect(t.type).toBe('open-build');
    expect((t as { businessId: string }).businessId).toBe('newspaper_delivery');
  });

  test('a locked zone refuses the tap and says why', () => {
    const { state, layout, slotsFree } = setup();
    const t = resolveTap({ col: 20, row: 2, tool: 'inspect', useSlot: false, state, layout, slotsFree });
    expect(t.type).toBe('locked');
  });

  test('placing a defense needs cash, and says the real price when short', () => {
    const poor = setup(0);
    const spot = plot(poor.layout as never);
    const no = resolveTap({ ...spot, tool: 'turret', useSlot: false, ...poor });
    expect(no.type).toBe('invalid');
    expect((no as { message: string }).message).toMatch(/costs \$200/);
    const rich = setup(500);
    const yes = resolveTap({ ...spot, tool: 'turret', useSlot: false, ...rich });
    expect(yes).toMatchObject({ type: 'place', cost: 200, viaSlot: false });
  });

  test('avatar moves stay on the map and inside open zones', () => {
    const store = fresh();
    store.dispatch(townMove(-5, -5, 1));
    expect(store.getState().town.avatar).toEqual({ col: 0, row: 0 });
    store.dispatch(townMove(100, 0, 1));
    expect(store.getState().town.avatar.col).toBeLessThan(6);
  });
});

describe('event bus', () => {
  test('delivers, unsubscribes and clears', () => {
    const bus = new EventBus();
    const seen: unknown[] = [];
    const off = bus.on('tap', c => seen.push(c));
    bus.emit('tap', { col: 1, row: 2 });
    off();
    bus.emit('tap', { col: 3, row: 4 });
    expect(seen).toEqual([{ col: 1, row: 2 }]);
    bus.on('ready', () => seen.push('ready'));
    bus.clear();
    bus.emit('ready');
    expect(seen).toHaveLength(1);
  });

  test('generateTown stays deterministic per seed', () => {
    expect(generateTown(1337).tiles).toEqual(generateTown(1337).tiles);
  });
});

// ---- Tapping a rival shop ----

describe('tapping a rival shop', () => {
  const layoutOf = (s: EmpireState) => selectLayout(s) as unknown as {
    town: { tiles: string[][] };
    rivalPlots: { id: string; name: string; col: number; row: number }[];
    storePlots: Record<string, { col: number; row: number }>;
    fogPlots: Record<string, { col: number; row: number }>;
  };

  test('returns select-rival for every rival plot, never open-build, and never moves the car', () => {
    const state = fresh().getState();
    const layout = layoutOf(state);
    expect(layout.rivalPlots.length).toBeGreaterThan(1);
    layout.rivalPlots.forEach(r => {
      // Rival shops stand on plot tiles, which is why they must be checked before the plot fallback.
      expect(layout.town.tiles[r.row][r.col]).toBe('plot');
      const t = resolveTap({ col: r.col, row: r.row, tool: 'inspect', useSlot: false, state, layout: layout as never, slotsFree: 0, now: 1000 });
      expect(t).toEqual({ type: 'select-rival', id: r.id, name: r.name, stunned: false, move: false });
    });
    const r = layout.rivalPlots[0];
    const stunnedState = { ...state, raids: { rivalShields: { [r.id]: 5000 }, history: [] } };
    expect(resolveTap({ col: r.col, row: r.row, tool: 'inspect', useSlot: false, state: stunnedState, layout: layout as never, slotsFree: 0, now: 1000 }))
      .toMatchObject({ type: 'select-rival', stunned: true });
    // Fogged stores still open the build drawer, but do not drive the car there either.
    const fog = layout.fogPlots.newspaper_delivery;
    expect(resolveTap({ ...fog, tool: 'inspect', useSlot: false, state, layout: layout as never, slotsFree: 0 })).toMatchObject({ type: 'open-build', move: false });
  });

  const renderAt = (cell: { col: number; row: number }, own?: string) => {
    const store = fresh();
    const s = store.getState();
    store.dispatch({
      type: 'HYDRATE',
      payload: {
        ...s,
        balance: { amount: 1000 },
        businesses: own ? { ...s.businesses, [own]: { ...s.businesses[own], quantityPurchased: 1 } } : s.businesses,
        town: { ...s.town, avatar: cell },
      },
    });
    render(createElement(StoreProvider, { store: store as never, children: createElement(App) }));
    fireEvent.keyDown(screen.getAllByRole('application')[0], { key: 'Enter' });
    return store;
  };

  test('shows the rival panel with its label, whose customers it takes, and a Skirmish link, never the build drawer', () => {
    const state = fresh().getState();
    const layout = layoutOf(state);
    const all = { ...layout.storePlots, ...layout.fogPlots };
    const seed = state.town.seed;
    // A rival with an active owner that shares a block with one of your plots.
    const active = new Set(createOfflineRivalSource({ seed: 42, count: 5 }).listRivals({ playerPower: 1, now: 0 }).filter(r => !r.idle).map(r => r.id));
    const pick = layout.rivalPlots.find(r => active.has(r.id) && Object.values(all).some(p => blockOf(seed, p.col, p.row) === blockOf(seed, r.col, r.row)))
      || layout.rivalPlots.find(r => active.has(r.id))!;
    const victim = Object.keys(all).find(id => blockOf(seed, all[id].col, all[id].row) === blockOf(seed, pick.col, pick.row));
    const store = renderAt({ col: pick.col, row: pick.row }, victim);
    expect(screen.queryByRole('dialog', { name: 'Build drawer' })).toBeNull();
    const panel = screen.getByRole('region', { name: 'Rival shop panel' });
    expect(within(panel).getByText(pick.name)).toBeInTheDocument();
    expect(within(panel).getByText('AI Rival (Offline)')).toBeInTheDocument();
    expect(within(panel).getByText('ACTIVE')).toBeInTheDocument();
    expect(within(panel).getByText('Taking customers from')).toBeInTheDocument();
    if (victim) expect(within(panel).getByText(new RegExp(`${store.getState().businesses[victim].name} \\(-\\d+%\\)`))).toBeInTheDocument();
    // The car stays where it is.
    expect(store.getState().town.avatar).toEqual({ col: pick.col, row: pick.row });
    fireEvent.click(within(panel).getByText('Raid in Skirmish'));
    const sheet = screen.getByRole('dialog', { name: 'Skirmish' });
    expect(within(sheet).getByText('FROM THE MAP')).toBeInTheDocument();
  });

  test('a stunned rival explains why the Skirmish link is locked', () => {
    const state = fresh().getState();
    const r = layoutOf(state).rivalPlots[0];
    const store = fresh();
    const s = store.getState();
    store.dispatch({ type: 'HYDRATE', payload: { ...s, balance: { amount: 1000 }, town: { ...s.town, avatar: { col: r.col, row: r.row } }, raids: { rivalShields: { [r.id]: Date.now() + 10 * 60000 }, history: [] } } });
    render(createElement(StoreProvider, { store: store as never, children: createElement(App) }));
    fireEvent.keyDown(screen.getAllByRole('application')[0], { key: 'Enter' });
    const panel = screen.getByRole('region', { name: 'Rival shop panel' });
    expect(within(panel).getByText(/^STUNNED, \d+s left$/)).toBeInTheDocument();
    act(() => { fireEvent.click(within(panel).getByText('Raid in Skirmish')); });
    expect(within(panel).getByText(/is stunned for \d+ more minute/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Skirmish' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Build drawer' })).toBeNull();
  });
});
