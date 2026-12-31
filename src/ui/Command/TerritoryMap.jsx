import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector, useDispatch } from '../../state/StoreProvider';
import {
  zoneFor, nextZone, threatLevel, DEFENSE_KINDS, validatePlacement,
} from '../../engine/territory';
import { totalSlots, hardenedCount } from '../../engine/mastery';
import { physicalRating, storeFactor, reclaimCost, PHYSICAL_RADIUS } from '../../engine/waves';
import { getSecurityCoverage } from '../../state/reducers/features';
import { selectLayout } from '../../state/selectors';
import { estimateIncomePerSec } from '../../utils/game';
import { townMove, placeDefenseAction, reclaimStoreAction } from '../../state/actions';
import { Button, Badge, ChoiceGroup, Toggle, Stepper } from '../kit/ui';
import { drawTown, tileAtPoint, viewFor, ZOOMS } from './drawTown';
import { enhancedActive } from '../../utils/graphics';
import './CommandSheet.css';

const prefersReduced = () => typeof window !== 'undefined' && !!window.matchMedia
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TOOLS = [
  { value: 'inspect', label: 'Inspect or build' },
  ...Object.keys(DEFENSE_KINDS).map(k => ({ value: k, label: `${DEFENSE_KINDS[k].label} ($${DEFENSE_KINDS[k].cost})` })),
];

// Inline panel for one store: health, takeover meter, nearby defense, and reclaim.
function StorePanel({ id, layout }) {
  const dispatch = useDispatch();
  const state = useSelector(s => s);
  const store = state.town.stores[id];
  const biz = state.businesses[id];
  const now = Date.now();
  const contested = !!store && store.status === 'contested' && store.contestedUntil > now;
  const income = estimateIncomePerSec(state);
  const cost = reclaimCost(store, income);
  const plot = layout.storePlots[id];
  const near = plot ? physicalRating({
    defenses: state.town.defenses, target: plot, hardened: hardenedCount(state.features.mounted), kinds: DEFENSE_KINDS,
  }) : 0;
  const lock = !contested ? 'This store is not contested.' : state.balance.amount < cost ? `Reclaiming costs $${cost.toLocaleString()}. You have $${Math.floor(state.balance.amount)}.` : '';
  const [note, setNote] = useState('');
  return (
    <section className="store-panel" aria-label="Store panel">
      <div className="store-head">
        <strong>{biz ? biz.name : id}</strong>
        <Badge status={contested ? 'contested' : 'secure'} />
      </div>
      <dl className="stats mono">
        <dt>Income now</dt><dd>x{storeFactor(store, now)}</dd>
        <dt>Takeover meter</dt><dd>{contested ? store.takeover : 0} / 100</dd>
        <dt>Nearby physical defense</dt><dd>{near.toFixed(1)} (within {PHYSICAL_RADIUS} tiles)</dd>
        <dt>Contested for</dt><dd>{contested ? `${Math.ceil((store.contestedUntil - now) / 1000)}s` : 'not contested'}</dd>
      </dl>
      <p className="muted">A contested store earns less for a while. It always recovers, or you can pay bail to take it back now.</p>
      <div className="actions">
        <Button variant="primary" locked={!!lock} reason={lock} onBlocked={setNote}
          onClick={() => dispatch(reclaimStoreAction(id))}>Pay bail ${cost.toLocaleString()} and reclaim</Button>
      </div>
      <div className="notice" role="status">{note}</div>
    </section>
  );
}

// Playable top-down town. Fixed canvas size, so nothing shifts when panels open.
export function TerritoryMap({ onOpenBuild = () => {}, graphics = 'lite' }) {
  const dispatch = useDispatch();
  const canvas = useRef(null);
  const wrap = useRef(null);
  const [box, setBox] = useState({ w: 320, dpr: 1 });
  const town = useSelector(s => s.town);
  const features = useSelector(s => s.features);
  const businesses = useSelector(s => s.businesses);
  const cash = useSelector(s => s.balance.amount);
  const shieldUntil = useSelector(s => s.empire.shieldUntil);
  const [zoomIdx, setZoomIdx] = useState(0);
  const [tool, setTool] = useState('inspect');
  const [useSlot, setUseSlot] = useState(false);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(Date.now());
  const reduce = useMemo(prefersReduced, []);

  const layout = useMemo(
    () => selectLayout({ town, businesses, features }),
    [town.seed, businesses, features] // eslint-disable-line
  );
  const mountedCount = layout.mountedIds.length;
  const zone = zoneFor(mountedCount);
  const next = nextZone(mountedCount);
  const slotsFree = totalSlots(features.mounted) - town.defenses.filter(d => d.viaSlot).length;
  const threat = threatLevel(getSecurityCoverage(features), shieldUntil > now);
  const zoom = ZOOMS[zoomIdx];

  // Measure the container and re-measure on resize, so the backing store always matches the CSS size.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const measure = () => setBox({
      w: Math.max(240, Math.floor(el.clientWidth || 320)),
      dpr: Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1),
    });
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Animate only when something is moving, and slower with reduced motion.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), town.activeWave ? (reduce ? 1000 : 250) : 2000);
    return () => clearInterval(t);
  }, [town.activeWave, reduce]);

  useEffect(() => {
    const ctx = canvas.current && canvas.current.getContext && canvas.current.getContext('2d');
    if (!ctx) return;
    drawTown(ctx, {
      layout, town, businesses, zoom, now, reduceMotion: reduce,
      cssW: box.w, dpr: box.dpr, enhanced: enhancedActive(graphics),
    });
  }, [layout, town, businesses, zoom, now, reduce, box, graphics]);

  const moveTo = (col, row) => dispatch(townMove(col - town.avatar.col, row - town.avatar.row, layout.bands));

  const storeAt = (col, row) => Object.keys(layout.storePlots)
    .find(id => layout.storePlots[id].col === col && layout.storePlots[id].row === row);

  const act = (col, row) => {
    if (col >= layout.bands * 6) { setNotice('That zone is still locked. Mount more slices to open it.'); return; }
    if (tool !== 'inspect') {
      const v = validatePlacement({
        town: layout.town, kind: tool, col, row, bands: layout.bands, storePlots: layout.storePlots,
        annexPlots: layout.annexPlots, defenses: town.defenses, cash, slotsFree, useSlot,
      });
      if (!v.ok) { setNotice(v.reason); return; }
      dispatch(placeDefenseAction({ kind: tool, col, row, viaSlot: useSlot }));
      setNotice(`${DEFENSE_KINDS[tool].label} placed${useSlot ? ' using a defense slot' : ` for $${v.cost}`}.`);
      return;
    }
    moveTo(col, row);
    const id = storeAt(col, row);
    if (id) { setSelected(id); setNotice(''); return; }
    setSelected(null);
    if (layout.town.tiles[row][col] === 'plot') { setNotice('Unbuilt plot. Opening the build drawer.'); onOpenBuild({ col, row }); return; }
    setNotice('Nothing to build here. Plots sit beside the roads.');
  };

  const viewParams = { cssW: box.w, zoom, avatar: town.avatar, cols: layout.town.cols, rows: layout.town.rows };
  const view = viewFor(viewParams);

  const onClick = e => {
    const rect = canvas.current.getBoundingClientRect();
    const k = rect.width ? box.w / rect.width : 1;
    const tile = tileAtPoint((e.clientX - rect.left) * k, (e.clientY - rect.top) * k, viewParams);
    if (tile) act(tile.col, tile.row);
  };
  const onKeyDown = e => {
    const k = e.key.toLowerCase();
    const dir = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
    if (dir) { e.preventDefault(); dispatch(townMove(dir[0], dir[1], layout.bands)); return; }
    if (k === 'enter' || k === ' ') { e.preventDefault(); act(town.avatar.col, town.avatar.row); }
  };

  const here = layout.town.tiles[town.avatar.row][town.avatar.col];
  const defensePhys = town.defenses.filter(d => DEFENSE_KINDS[d.kind].layer === 'physical').length;
  const defenseCyber = town.defenses.length - defensePhys;

  return (
    <section className="territory" id="territory-map" aria-label="Territory map">
      <div className="town-wrap" ref={wrap}>
        <canvas ref={canvas} width={Math.round(box.w * box.dpr)} height={Math.round(view.cssH * box.dpr)}
          style={{ width: '100%', height: view.cssH }} tabIndex={0} role="application"
          className="town-canvas" onClick={onClick} onKeyDown={onKeyDown}
          aria-label={`Town map. Arrow keys or WASD move. Enter acts on your tile. Zone ${zone.name}.`} />
      </div>
      <div className="town-controls">
        <ChoiceGroup label="Map tool" options={TOOLS} value={tool} onChange={setTool} />
        <div className="town-row">
          <span>Use a defense slot <span className="mono muted">({slotsFree} free)</span></span>
          <Toggle label="Use a defense slot" checked={useSlot} onChange={setUseSlot} />
        </div>
        <div className="town-row">
          <span>Zoom <span className="mono muted">x{zoom}</span></span>
          <Stepper label="Zoom" value={zoomIdx + 1} min={1} max={ZOOMS.length} onChange={v => setZoomIdx(v - 1)} />
        </div>
      </div>
      <div className="caption mono" role="status" aria-live="polite">
        Zone {zone.name} | {mountedCount} mounted | {next ? `${next.name} opens at ${next.min} mounted` : 'All zones open'} | {threat.label}
        {' | '}You are on {here === 'road' ? 'a road' : here === 'plot' ? 'a plot' : 'a block'} ({town.avatar.col}, {town.avatar.row})
        {' | '}Defenses: {defensePhys} physical, {defenseCyber} cyber
      </div>
      <div className="notice" role="status">{notice}</div>
      {selected && <StorePanel id={selected} layout={layout} />}
    </section>
  );
}
