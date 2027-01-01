import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from '../../state/StoreProvider';
import { zoneFor, nextZone, threatLevel, DEFENSE_KINDS } from '../../engine/territory';
import { totalSlots, hardenedCount } from '../../engine/mastery';
import { physicalRating, reclaimCost, PHYSICAL_RADIUS, countCyberSlices } from '../../engine/waves';
import { GEAR, validateEquip, unmet, AFFIX_COUNT, slotLayout, gearFor, nicheOf, SOCKET_LABEL } from '../../engine/gear';
import { getSecurityCoverage } from '../../state/reducers/features';
import { selectLayout } from '../../state/selectors';
import { liveRating } from '../../state/waveStep';
import { estimateIncomePerSec } from '../../utils/game';
import { rivalSource } from '../../utils/rivals';
import { rivalVictims } from '../../state/income';
import { townMove, placeDefenseAction, reclaimStoreAction, equipGearAction } from '../../state/actions';
import { Button, Badge, ChoiceGroup, Toggle, Icon } from '../kit/ui';
import { enhancedActive, rendererFor } from '../../utils/graphics';
import { useNow } from '../../utils/useNow';
import { sfx } from '../../utils/audio';
import { EventBus, type TownFrame, type TownEvents } from '../../game/EventBus';
import { PhaserGame } from '../../game/PhaserGame';
import { planTown, resolveTap, money, gearLabel, validTiles, shortReason, placementHint, TOOL_LABEL } from '../../game/townPlan';
import { ZOOM_MAX, ZOOM_MIN, canvasHeight, layoutMode } from '../../game/geometry';
import { stepVehicle, vehicleAt, tileOf, type Vehicle } from '../../game/driving';
import { BAND } from '../../engine/territory';
import type { EmpireState } from '../../state/types';
import '../Command/CommandSheet.css';
import './Town.css';

const townHeight = (w: number) => canvasHeight(layoutMode(w), w);
const prefersReduced = () => typeof window !== 'undefined' && !!window.matchMedia
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TOOLS = [
  { value: 'inspect', label: 'Inspect or build' },
  ...Object.entries(DEFENSE_KINDS).map(([k, d]) => ({ value: k, label: `${d.label} ($${d.cost})` })),
];

type Layout = ReturnType<typeof selectLayout> & { rivalPlots: { id: string; name: string; col: number; row: number }[] };

// Detail panel for one installed store: live income, status, rival pressure, nearby defense, gear and bail.
function StorePanel({ id }: { id: string }) {
  const dispatch = useDispatch();
  const state = useSelector(s => s);
  const now = useNow(1000);
  const [note, setNote] = useState('');
  const store = state.town.stores[id];
  const biz = state.businesses[id];
  const layout = selectLayout(state) as Layout;
  const plan = useMemo(() => planTown(state, layout as never, now), [state, layout, now]);
  const mark = plan.stores.find(s => s.id === id);
  if (!mark || mark.fogged) return null;
  const contested = mark.status === 'contested';
  const income = estimateIncomePerSec(state);
  const cost = reclaimCost(store, income);
  const hardened = hardenedCount(state.features.mounted);
  const cyberCount = countCyberSlices(state.features.mounted);
  const plot = (layout.storePlots as Record<string, { col: number; row: number }>)[id];
  const near = plot ? physicalRating({ defenses: state.town.defenses, target: plot, hardened, kinds: DEFENSE_KINDS }) : 0;
  const lock = !contested ? 'This store is not contested.'
    : state.balance.amount < cost ? `Reclaiming costs $${cost.toLocaleString()}. You have $${Math.floor(state.balance.amount)}.` : '';
  const row = (state.town.gear && state.town.gear[id]) || [];
  const niche = nicheOf(id);
  return (
    <section className="store-panel" aria-label="Store panel">
      <div className="store-head">
        <strong>{biz ? biz.name : id}</strong>
        <Badge status={contested ? 'contested' : 'secure'} />
      </div>
      <dl className="stats mono">
        <dt>Income now</dt><dd>${money(mark.perSec)}/s{mark.auto ? '' : ' while you run it'}</dd>
        <dt>Type</dt><dd>{niche.label}</dd>
        <dt>Status</dt><dd>{mark.statusText}</dd>
        <dt>Competition</dt><dd>{mark.rivalPct > 0 ? `Rival nearby: -${Math.round(mark.rivalPct * 100)}% customers (${mark.rivalName})` : 'No rival in this block'}</dd>
        <dt>Takeover meter</dt><dd>{contested ? store.takeover : 0} / 100</dd>
        <dt>Nearby physical defense</dt><dd>{near.toFixed(1)} (within {PHYSICAL_RADIUS} tiles)</dd>
        <dt>Contested for</dt><dd>{contested ? `${Math.ceil((store.contestedUntil - now) / 1000)}s` : 'not contested'}</dd>
      </dl>
      {mark.rivalPct > 0 && (
        <p className="muted">Win customers back: raise this store's code card to Level 2 to 4, beat that rival in a Skirmish to stun its shop for 15 minutes, or expand into the Oceans zone.</p>
      )}
      <p className="muted">A contested store earns half until the timer ends. It always recovers, or you can pay bail to take it back now.</p>
      <div className="actions">
        <Button variant="primary" locked={!!lock} reason={lock} onBlocked={setNote}
          onClick={() => dispatch(reclaimStoreAction(id))}>Pay bail ${cost.toLocaleString()} and reclaim</Button>
      </div>
      <h3 className="gear-title">Gear sockets</h3>
      <ul className="gear-list">
        {slotLayout(hardened, id).map((kind, i) => {
          const equipped = row[i] || null;
          return (
            <li key={i} className="gear-slot">
              <div className="gear-head">
                <span className={'gear-pip ' + (kind === 'rig' ? 'rig' : 'themed')} aria-hidden="true" />
                <strong>{SOCKET_LABEL[kind as keyof typeof SOCKET_LABEL]}</strong>
                <span className="muted mono">{equipped ? gearLabel(equipped) : 'Empty'}</span>
              </div>
              <div className="gear-options">
                {gearFor(id, kind).map(g => {
                  const item = GEAR[g as keyof typeof GEAR] as { label: string; cost: number; rarity?: string; needs: string | null; physical?: number; cyber?: number };
                  const v = validateEquip({
                    itemId: g, index: i, ownsStore: true, row, cash: state.balance.amount, mounted: state.features.mounted,
                    hardened, cyberCount, businessId: id,
                  });
                  const affixes = item.rarity ? AFFIX_COUNT[item.rarity as keyof typeof AFFIX_COUNT] : 0;
                  const detail = item.rarity ? `${affixes} affixes, +${affixes * 2}% income` : `+${item.physical || 0} physical, +${item.cyber || 0} cyber`;
                  const need = unmet({ need: item.needs, mounted: state.features.mounted, hardened, cyberCount });
                  return (
                    <Button key={g} locked={!v.ok} reason={v.ok ? '' : (v.reason || '')} onBlocked={setNote}
                      onClick={() => { setNote(''); dispatch(equipGearAction({ businessId: id, index: i, itemId: g })); }}>
                      {need ? <Icon name="lock" size={12} /> : null} {item.label} ${item.cost} ({detail})
                    </Button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="notice" role="status">{note}</div>
    </section>
  );
}

// Detail panel for one rival shop: who runs it, whether it is stunned, whose customers it takes, and a Skirmish link.
function RivalPanel({ id, onSkirmish, onClose }: { id: string; onSkirmish: (rivalId: string) => void; onClose: () => void }) {
  const state = useSelector(s => s) as EmpireState;
  const now = useNow(1000);
  const [note, setNote] = useState('');
  const layout = selectLayout(state) as Layout;
  const shop = layout.rivalPlots.find((r: { id: string }) => r.id === id) as { id: string; name: string; col: number; row: number } | undefined;
  if (!shop) return null;
  const power = Math.max(1, estimateIncomePerSec(state));
  const rival = rivalSource.listRivals({ playerPower: power, now }).find((r: { id: string }) => r.id === id);
  const stunnedUntil = (state.raids.rivalShields || {})[id] || 0;
  const stunned = stunnedUntil > now;
  const victims = rivalVictims(state, id, now);
  const ticket = rivalSource.requestRaid({ rivalId: id, player: { power, cash: state.balance.amount }, now, ledger: state.raids });
  const lock = stunned
    ? `${shop.name} is stunned for ${Math.ceil((stunnedUntil - now) / 60000)} more minute(s). It takes no customers until then.`
    : ticket.ok ? '' : ticket.reason;
  return (
    <section className="store-panel rival-panel" aria-label="Rival shop panel">
      <div className="store-head">
        <strong>{shop.name}</strong>
        <span className="rival-tag mono">{rivalSource.label}</span>
        <button type="button" className="drawer-close" aria-label="Close rival panel" onClick={onClose}><Icon name="close" /></button>
      </div>
      <dl className="stats mono">
        <dt>Owner</dt><dd>{rival ? `${rival.name}, power ${rival.power.toFixed(1)}, bracket ${rival.bracket}` : 'Unknown rival'}</dd>
        <dt>Status</dt><dd>{stunned ? `STUNNED, ${Math.ceil((stunnedUntil - now) / 1000)}s left` : rival && rival.idle ? 'ACTIVE SHOP, OWNER IDLE' : 'ACTIVE'}</dd>
        <dt>Taking customers from</dt>
        <dd>{victims.length ? victims.map(v => `${v.name} (-${Math.round(v.pct * 100)}%)`).join(', ') : 'None of your stores right now'}</dd>
      </dl>
      <p className="muted">A rival shop only takes customers from your stores in the same city block, never more than 15%. Beating its owner in a Skirmish stuns the shop for 15 minutes.</p>
      <div className="actions">
        <Button variant="primary" locked={!!lock} reason={lock} onBlocked={setNote} onClick={() => onSkirmish(id)}>Raid in Skirmish</Button>
      </div>
      <div className="notice" role="status">{note}</div>
    </section>
  );
}

interface Props {
  onOpenBuild?: (info?: { col: number; row: number; businessId: string | null }) => void;
  graphics?: string;
  // A tool the objective card asked for. The counter lets the same tool be requested twice.
  requestedTool?: { tool: string; n: number } | null;
  // Opens the Skirmish sheet with this rival highlighted.
  onSkirmish?: (rivalId: string) => void;
}

const KEYS = {
  up: ['arrowup', 'w'], down: ['arrowdown', 's'], left: ['arrowleft', 'a'], right: ['arrowright', 'd'], brake: [' '],
};

// Playable top-down town, drawn by a Phaser scene. The scene paints and reports taps. Every rule runs
// here against the single store, so the keyboard, touch and tests all go through the same code.
export function TownPanel({ onOpenBuild = () => {}, graphics = 'lite', requestedTool = null, onSkirmish = () => {} }: Props) {
  const dispatch = useDispatch();
  const state = useSelector(s => s) as EmpireState;
  const now = useNow(1000);
  const bus = useMemo(() => new EventBus<TownEvents>(), []);
  const [tool, setTool] = useState('inspect');
  const [useSlot, setUseSlot] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedRival, setSelectedRival] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [zoom, setZoom] = useState(1);
  const [toast, setToast] = useState<TownFrame['toast']>(null);
  const reduce = useMemo(prefersReduced, []);
  const { town, features, empire } = state;
  const layout = useMemo(
    () => selectLayout(state) as Layout,
    [town.seed, state.businesses, features] // eslint-disable-line
  );
  const plan = useMemo(() => planTown(state, layout as never, now), [state, layout, now]);
  const mountedCount = layout.mountedIds.length;
  const zone = zoneFor(mountedCount);
  const next = nextZone(mountedCount);
  const slotsFree = totalSlots(features.mounted) - town.defenses.filter(d => d.viaSlot).length;
  const threat = threatLevel(getSecurityCoverage(features), empire.shieldUntil > now);
  const tiles = useMemo(() => validTiles(state, layout as never, tool), [state.town.defenses, layout, tool]); // eslint-disable-line
  const waveRating = town.activeWave ? liveRating(state, town.activeWave) : 0;

  useEffect(() => { if (requestedTool && requestedTool.tool in DEFENSE_KINDS) { setTool(requestedTool.tool); setSelected(null); } }, [requestedTool]);

  // ---- driving ----
  const car = useRef<Vehicle>(vehicleAt(town.avatar.col, town.avatar.row));
  const [carView, setCarView] = useState<Vehicle>(car.current);
  const held = useRef<Set<string>>(new Set());
  const target = useRef<{ col: number; row: number } | null>(null);
  const live = useRef({ state, layout });
  live.current = { state, layout };

  // If the avatar moves without the car (a fresh save, for example), the car jumps to it.
  useEffect(() => {
    const t = tileOf(car.current);
    if (t.col !== town.avatar.col || t.row !== town.avatar.row) {
      if (Math.abs(car.current.speed) < 0.05 && !target.current) { car.current = vehicleAt(town.avatar.col, town.avatar.row, car.current.heading); setCarView(car.current); }
    }
  }, [town.avatar.col, town.avatar.row]);

  useEffect(() => {
    let last = Date.now();
    const t = setInterval(() => {
      const n = Date.now();
      const dt = (n - last) / 1000;
      last = n;
      const h = held.current;
      const has = (k: keyof typeof KEYS) => KEYS[k].some(x => h.has(x));
      const v = car.current;
      if (!h.size && !target.current && Math.abs(v.speed) < 0.02) return;
      if (h.size) target.current = null;
      const forward = has('up');
      const back = has('down');
      const brake = has('brake') || (back && v.speed > 0.3);
      const { state: st, layout: lay } = live.current;
      const env = {
        cols: lay.town.cols, rows: lay.town.rows, maxCol: lay.bands * BAND,
        isRoad: (c: number, r: number) => !!lay.town.tiles[r] && lay.town.tiles[r][c] === 'road',
      };
      const r = stepVehicle(v, { throttle: forward ? 1 : back ? -1 : 0, steer: (has('right') ? 1 : 0) - (has('left') ? 1 : 0), brake, target: target.current }, dt, env);
      if (r.arrived) target.current = null;
      car.current = r.vehicle;
      setCarView(r.vehicle);
      const tile = tileOf(r.vehicle);
      const av = st.town.avatar;
      if (tile.col !== av.col || tile.row !== av.row) dispatch(townMove(tile.col - av.col, tile.row - av.row, lay.bands));
    }, 33);
    return () => clearInterval(t);
  }, [dispatch]);

  const flash = (text: string, ok: boolean, col: number, row: number) => {
    setToast({ text, ok, col, row, at: Date.now() });
  };
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 1700);
    return () => clearTimeout(t);
  }, [toast]);

  const frame: TownFrame = useMemo(() => ({
    plan, now, enhanced: enhancedActive(graphics), reduceMotion: reduce, selectedId: selected,
    recoveryShield: empire.shieldUntil > now, vehicle: carView,
    placement: tool !== 'inspect' ? { tool, tiles } : null, toast, waveRating,
  }), [plan, now, graphics, reduce, selected, empire.shieldUntil, carView, tool, tiles, toast, waveRating]);

  const stateRef = useRef({ state, layout, tool, useSlot, slotsFree });
  stateRef.current = { state, layout, tool, useSlot, slotsFree };

  const act = useCallback((col: number, row: number, drive = true) => {
    const c = stateRef.current;
    const intent = resolveTap({ col, row, tool: c.tool, useSlot: c.useSlot, state: c.state, layout: c.layout as never, slotsFree: c.slotsFree });
    if (intent.type === 'locked' || intent.type === 'invalid') {
      setNotice(intent.message);
      flash(shortReason(intent.message), false, col, row);
      sfx.fail();
      return;
    }
    if (intent.type === 'place') {
      dispatch(placeDefenseAction({ kind: intent.kind, col, row, viaSlot: intent.viaSlot }));
      setNotice(intent.message);
      flash(`${TOOL_LABEL[intent.kind]} built!`, true, col, row);
      sfx.pass();
      return;
    }
    // Tap-and-drive only for open ground and roads. Stores, rival shops and plots are selected, never driven onto.
    if (drive && intent.type === 'blank') target.current = { col, row };
    if (intent.type === 'select-rival') {
      setSelected(null);
      setSelectedRival(intent.id);
      setNotice(`${intent.name}${intent.stunned ? ' is stunned.' : ' is a rival shop.'} See the rival panel below the map.`);
      return;
    }
    setSelectedRival(null);
    if (intent.type === 'select-store') { setSelected(intent.id); setNotice(''); return; }
    setSelected(null);
    setNotice(intent.message);
    if (intent.type === 'open-build') onOpenBuild({ col, row, businessId: intent.businessId });
  }, [dispatch, onOpenBuild]);

  useEffect(() => {
    const offs = [bus.on('tap', c => act(c.col, c.row)), bus.on('zoom-changed', z => setZoom(z.zoom))];
    return () => offs.forEach(o => o());
  }, [bus, act]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (Object.values(KEYS).some(list => list.includes(k))) { e.preventDefault(); held.current.add(k); return; }
    if (k === 'enter') { e.preventDefault(); act(town.avatar.col, town.avatar.row, false); return; }
    if (k === 'escape' && tool !== 'inspect') { e.preventDefault(); setTool('inspect'); return; }
    if (k === '+' || k === '=') { e.preventDefault(); bus.emit('zoom', { dir: 1 }); return; }
    if (k === '-' || k === '_') { e.preventDefault(); bus.emit('zoom', { dir: -1 }); }
  };
  const onKeyUp = (e: React.KeyboardEvent) => { held.current.delete(e.key.toLowerCase()); };
  // Touch-hold D-pad: each button holds one key while pressed.
  const pad = (key: string, label: string, icon: string) => (
    <button type="button" className={'dpad-btn dpad-' + label.toLowerCase()} aria-label={`Drive ${label.toLowerCase()}`}
      onPointerDown={e => { e.preventDefault(); held.current.add(key); }}
      onPointerUp={() => held.current.delete(key)} onPointerLeave={() => held.current.delete(key)} onPointerCancel={() => held.current.delete(key)}
      onContextMenu={e => e.preventDefault()}>
      <Icon name={icon} />
    </button>
  );

  const here = layout.town.tiles[town.avatar.row][town.avatar.col];
  const defensePhys = town.defenses.filter(d => (DEFENSE_KINDS as Record<string, { layer: string }>)[d.kind].layer === 'physical').length;
  const defenseCyber = town.defenses.length - defensePhys;
  const stores = plan.stores;
  const placing = tool !== 'inspect';
  return (
    <section className="territory" id="territory-map" aria-label="Territory map">
      {placing && (
        <div className="place-banner" role="status">
          <Icon name="build" size={14} />
          <span>{placementHint(tool, slotsFree)}</span>
          <Button onClick={() => setTool('inspect')}>Cancel</Button>
        </div>
      )}
      <div className={'town-stage' + (zoom > 1 ? ' zoomed' : '')} role="application" tabIndex={0} onKeyDown={onKeyDown} onKeyUp={onKeyUp}
        onBlur={() => held.current.clear()}
        aria-label={`Town map. W or up arrow drives forward, S or down brakes and reverses, A and D or left and right steer. Enter acts on your tile. Plus and minus zoom. Zone ${zone.name}.`}>
        <PhaserGame kind="town" bus={bus} frame={frame} heightFor={townHeight} renderer={rendererFor(graphics)} label="Town map." />
      </div>
      <div className="town-legend" aria-label="Map legend">
        <span className="lg-item"><span className="lg-car" aria-hidden="true" /> <strong>YOU</strong>: tap or drag, or use WASD or arrows to drive</span>
        <span className="lg-item"><span className="lg-sw lg-store" aria-hidden="true" /> Your store</span>
        <span className="lg-item"><span className="lg-sw lg-fog" aria-hidden="true" /> Locked store</span>
        <span className="lg-item"><span className="lg-sw lg-rival" aria-hidden="true" /> RIVAL shop</span>
        <span className="lg-item"><span className="lg-sw lg-valid" aria-hidden="true" /> Where you can build</span>
      </div>
      <div className="town-drive" role="group" aria-label="Drive">
        <div className="dpad">
          {pad('w', 'Forward', 'arrow-up')}
          {pad('a', 'Left', 'arrow-left')}
          {pad(' ', 'Brake', 'stop')}
          {pad('d', 'Right', 'arrow')}
          {pad('s', 'Back', 'arrow-down')}
        </div>
        <span className="town-zoom">
          <Button aria-label="Zoom out" locked={zoom <= ZOOM_MIN} onClick={() => bus.emit('zoom', { dir: -1 })}><Icon name="minus" /></Button>
          <Button aria-label="Zoom in" locked={zoom >= ZOOM_MAX} onClick={() => bus.emit('zoom', { dir: 1 })}><Icon name="plus" /></Button>
          <Button aria-label="Center on you" onClick={() => bus.emit('recenter')}><Icon name="target" /></Button>
          <Button onClick={() => bus.emit('overview')}>Overview</Button>
        </span>
        <span className="mono muted">Zoom x{zoom}</span>
      </div>
      <div className="town-controls">
        <ChoiceGroup label="Map tool" options={TOOLS} value={tool} onChange={setTool} />
        <div className="town-row">
          <span>Use a free build coupon <span className="mono muted">({slotsFree} left)</span>
            <span className="muted coupon-note"> Earned at Level 3. Places a turret, guard, barricade or firewall for $0.</span></span>
          <Toggle label="Use a free build coupon" checked={useSlot} onChange={setUseSlot} />
        </div>
      </div>
      <div className="caption mono" role="status" aria-live="polite">
        YOU are on {here === 'road' ? 'a road' : here === 'plot' ? 'a plot' : 'a block'} ({town.avatar.col}, {town.avatar.row})
        {' | '}Zone {zone.name} | {mountedCount} installed | {next ? `${next.name} opens at ${next.min} installed` : 'All zones open'} | {threat.label}
        {' | '}Defenses: {defensePhys} physical, {defenseCyber} cyber
      </div>
      <div className="notice" role="status">{notice}</div>
      <ul className="store-roster" aria-label="Stores">
        {stores.map(s => (
          <li key={s.id}>
            <button type="button" className={'roster-item ' + s.status + (selected === s.id ? ' selected' : '')}
              onClick={() => {
                if (s.fogged) { setNotice(`${s.name} is fogged. Code its slice, then buy it for $${s.price.toLocaleString()}.`); onOpenBuild({ col: s.col, row: s.row, businessId: s.id }); return; }
                setSelected(selected === s.id ? null : s.id);
              }}>
              <Icon name={s.fogged ? 'lock' : s.status === 'contested' ? 'alert' : s.status === 'shielded' ? 'shield' : 'check'} size={14} />
              <span className="roster-name">{s.name}{s.rivalPct > 0 && <span className="roster-rival"> Rival nearby: -{Math.round(s.rivalPct * 100)}% customers</span>}</span>
              <span className="mono roster-income">{s.incomeText}</span>
              <span className="mono roster-status">{s.statusText}</span>
            </button>
          </li>
        ))}
      </ul>
      {selected && <StorePanel id={selected} />}
      {selectedRival && <RivalPanel id={selectedRival} onSkirmish={onSkirmish} onClose={() => setSelectedRival(null)} />}
    </section>
  );
}
