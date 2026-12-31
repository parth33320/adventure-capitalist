import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from '../../state/StoreProvider';
import { zoneFor, nextZone, threatLevel, DEFENSE_KINDS } from '../../engine/territory';
import { totalSlots, hardenedCount } from '../../engine/mastery';
import { physicalRating, reclaimCost, PHYSICAL_RADIUS, countCyberSlices } from '../../engine/waves';
import { GEAR, validateEquip, unmet, AFFIX_COUNT, slotLayout } from '../../engine/gear';
import { getSecurityCoverage } from '../../state/reducers/features';
import { selectLayout } from '../../state/selectors';
import { estimateIncomePerSec } from '../../utils/game';
import { townMove, placeDefenseAction, reclaimStoreAction, equipGearAction } from '../../state/actions';
import { Button, Badge, ChoiceGroup, Toggle, Icon } from '../kit/ui';
import { enhancedActive, rendererFor } from '../../utils/graphics';
import { useNow } from '../../utils/useNow';
import { EventBus, type TownFrame, type TownEvents } from '../../game/EventBus';
import { PhaserGame } from '../../game/PhaserGame';
import { planTown, resolveTap, money, gearLabel } from '../../game/townPlan';
import { ZOOM_MAX, ZOOM_MIN, canvasHeight, layoutMode } from '../../game/geometry';

const townHeight = (w: number) => canvasHeight(layoutMode(w), w);
import '../Command/CommandSheet.css';
import './Town.css';

const prefersReduced = () => typeof window !== 'undefined' && !!window.matchMedia
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TOOLS = [
  { value: 'inspect', label: 'Inspect or build' },
  ...Object.entries(DEFENSE_KINDS).map(([k, d]) => ({ value: k, label: `${d.label} ($${d.cost})` })),
];

const SLOT_NAME: Record<string, string> = { style: 'Atelier garment', rig: 'Security rig' };

// Detail panel for one mounted store: live income, status, nearby defense, gear sockets and bail.
function StorePanel({ id }: { id: string }) {
  const dispatch = useDispatch();
  const state = useSelector(s => s);
  const now = useNow(1000);
  const [note, setNote] = useState('');
  const store = state.town.stores[id];
  const biz = state.businesses[id];
  const layout: any = selectLayout(state);
  const plan = useMemo(() => planTown(state, layout as never, now), [state, layout, now]);
  const mark = plan.stores.find(s => s.id === id);
  if (!mark || mark.fogged) return null;
  const contested = mark.status === 'contested';
  const income = estimateIncomePerSec(state);
  const cost = reclaimCost(store, income);
  const hardened = hardenedCount(state.features.mounted);
  const cyberCount = countCyberSlices(state.features.mounted);
  const plot = layout.storePlots[id];
  const near = plot ? physicalRating({
    defenses: state.town.defenses, target: plot, hardened, kinds: DEFENSE_KINDS,
  }) : 0;
  const lock = !contested ? 'This store is not contested.'
    : state.balance.amount < cost ? `Reclaiming costs $${cost.toLocaleString()}. You have $${Math.floor(state.balance.amount)}.` : '';
  const row = (state.town.gear && state.town.gear[id]) || [];
  return (
    <section className="store-panel" aria-label="Store panel">
      <div className="store-head">
        <strong>{biz ? biz.name : id}</strong>
        <Badge status={contested ? 'contested' : 'secure'} />
      </div>
      <dl className="stats mono">
        <dt>Income now</dt><dd>${money(mark.perSec)}/s{mark.auto ? '' : ' while you run it'}</dd>
        <dt>Status</dt><dd>{mark.statusText}</dd>
        <dt>Takeover meter</dt><dd>{contested ? store.takeover : 0} / 100</dd>
        <dt>Nearby physical defense</dt><dd>{near.toFixed(1)} (within {PHYSICAL_RADIUS} tiles)</dd>
        <dt>Contested for</dt><dd>{contested ? `${Math.ceil((store.contestedUntil - now) / 1000)}s` : 'not contested'}</dd>
      </dl>
      <p className="muted">A contested store earns half until the timer ends. It always recovers, or you can pay bail to take it back now.</p>
      <div className="actions">
        <Button variant="primary" locked={!!lock} reason={lock} onBlocked={setNote}
          onClick={() => dispatch(reclaimStoreAction(id))}>Pay bail ${cost.toLocaleString()} and reclaim</Button>
      </div>
      <h3 className="gear-title">Gear sockets</h3>
      <ul className="gear-list">
        {slotLayout(hardened).map((kind, i) => {
          const equipped = row[i] || null;
          const options = Object.keys(GEAR).filter(g => GEAR[g as keyof typeof GEAR].slot === kind);
          return (
            <li key={i} className="gear-slot">
              <div className="gear-head">
                <span className={'gear-pip ' + kind} aria-hidden="true" />
                <strong>{SLOT_NAME[kind]}</strong>
                <span className="muted mono">{equipped ? gearLabel(equipped) : 'Empty'}</span>
              </div>
              <div className="gear-options">
                {options.map(g => {
                  const item = GEAR[g as keyof typeof GEAR] as { label: string; cost: number; rarity?: string; needs: string | null; physical?: number; cyber?: number };
                  const v = validateEquip({
                    itemId: g, index: i, ownsStore: true, row, cash: state.balance.amount, mounted: state.features.mounted,
                    hardened, cyberCount,
                  });
                  const reason = v.ok ? '' : (v.reason || '');
                  const detail = item.rarity
                    ? `${AFFIX_COUNT[item.rarity as keyof typeof AFFIX_COUNT]} affixes, +${AFFIX_COUNT[item.rarity as keyof typeof AFFIX_COUNT] * 2}% income`
                    : `+${item.physical || 0} physical, +${item.cyber || 0} cyber`;
                  const need = unmet({ need: item.needs, mounted: state.features.mounted, hardened, cyberCount });
                  return (
                    <Button key={g} locked={!v.ok} reason={reason} onBlocked={setNote}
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

interface Props {
  onOpenBuild?: (info?: { col: number; row: number; businessId: string | null }) => void;
  graphics?: string;
}

// Playable top-down town, drawn by a Phaser scene. The scene paints and reports taps. Every rule runs
// here against the single store, so the keyboard, touch and tests all go through the same code.
export function TownPanel({ onOpenBuild = () => {}, graphics = 'lite' }: Props) {
  const dispatch = useDispatch();
  const state = useSelector(s => s);
  const now = useNow(1000);
  const bus = useMemo(() => new EventBus<TownEvents>(), []);
  const [tool, setTool] = useState('inspect');
  const [useSlot, setUseSlot] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [zoom, setZoom] = useState(1);
  const reduce = useMemo(prefersReduced, []);
  const { town, features, empire } = state;
  const layout = useMemo(
    () => selectLayout(state),
    [town.seed, state.businesses, features] // eslint-disable-line
  );
  const plan = useMemo(() => planTown(state, layout as never, now), [state, layout, now]);
  const mountedCount = layout.mountedIds.length;
  const zone = zoneFor(mountedCount);
  const next = nextZone(mountedCount);
  const slotsFree = totalSlots(features.mounted) - town.defenses.filter(d => d.viaSlot).length;
  const threat = threatLevel(getSecurityCoverage(features), empire.shieldUntil > now);
  const frame: TownFrame = useMemo(() => ({
    plan, now, enhanced: enhancedActive(graphics), reduceMotion: reduce, selectedId: selected,
    recoveryShield: empire.shieldUntil > now,
  }), [plan, now, graphics, reduce, selected, empire.shieldUntil]);

  const stateRef = useRef({ state, layout, tool, useSlot, slotsFree });
  stateRef.current = { state, layout, tool, useSlot, slotsFree };

  const act = useCallback((col: number, row: number) => {
    const c = stateRef.current;
    const intent = resolveTap({ col, row, tool: c.tool, useSlot: c.useSlot, state: c.state, layout: c.layout as never, slotsFree: c.slotsFree });
    if (intent.type === 'locked' || intent.type === 'invalid') { setNotice(intent.message); return; }
    if (intent.type === 'place') {
      dispatch(placeDefenseAction({ kind: intent.kind, col, row, viaSlot: intent.viaSlot }));
      setNotice(intent.message);
      return;
    }
    const av = c.state.town.avatar;
    dispatch(townMove(col - av.col, row - av.row, c.layout.bands));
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
    const dir = ({ arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] } as Record<string, number[]>)[k];
    if (dir) { e.preventDefault(); dispatch(townMove(dir[0], dir[1], layout.bands)); bus.emit('recenter'); return; }
    if (k === 'enter' || k === ' ') { e.preventDefault(); act(town.avatar.col, town.avatar.row); return; }
    if (k === '+' || k === '=') { e.preventDefault(); bus.emit('zoom', { dir: 1 }); return; }
    if (k === '-' || k === '_') { e.preventDefault(); bus.emit('zoom', { dir: -1 }); }
  };

  const here = layout.town.tiles[town.avatar.row][town.avatar.col];
  const defensePhys = town.defenses.filter(d => (DEFENSE_KINDS as Record<string, { layer: string }>)[d.kind].layer === 'physical').length;
  const defenseCyber = town.defenses.length - defensePhys;
  const stores = plan.stores;
  return (
    <section className="territory" id="territory-map" aria-label="Territory map">
      <div className={'town-stage' + (zoom > 1 ? ' zoomed' : '')} role="application" tabIndex={0} onKeyDown={onKeyDown}
        aria-label={`Town map. Arrow keys or WASD move. Enter acts on your tile. Plus and minus zoom. Zone ${zone.name}.`}>
        <PhaserGame kind="town" bus={bus} frame={frame} heightFor={townHeight} renderer={rendererFor(graphics)}
          label="Town map." />
      </div>
      <div className="town-controls">
        <ChoiceGroup label="Map tool" options={TOOLS} value={tool} onChange={setTool} />
        <div className="town-row">
          <span>Use a defense slot <span className="mono muted">({slotsFree} free)</span></span>
          <Toggle label="Use a defense slot" checked={useSlot} onChange={setUseSlot} />
        </div>
        <div className="town-row">
          <span>Zoom <span className="mono muted">x{zoom}</span></span>
          <span className="town-zoom">
            <Button aria-label="Zoom out" locked={zoom <= ZOOM_MIN} onClick={() => bus.emit('zoom', { dir: -1 })}><Icon name="minus" /></Button>
            <Button aria-label="Zoom in" locked={zoom >= ZOOM_MAX} onClick={() => bus.emit('zoom', { dir: 1 })}><Icon name="plus" /></Button>
            <Button aria-label="Center on you" onClick={() => bus.emit('recenter')}><Icon name="target" /></Button>
          </span>
        </div>
      </div>
      <div className="caption mono" role="status" aria-live="polite">
        Zone {zone.name} | {mountedCount} mounted | {next ? `${next.name} opens at ${next.min} mounted` : 'All zones open'} | {threat.label}
        {' | '}You are on {here === 'road' ? 'a road' : here === 'plot' ? 'a plot' : 'a block'} ({town.avatar.col}, {town.avatar.row})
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
              <span className="roster-name">{s.name}</span>
              <span className="mono roster-income">{s.incomeText}</span>
              <span className="mono roster-status">{s.statusText}</span>
            </button>
          </li>
        ))}
      </ul>
      {selected && <StorePanel id={selected} />}
    </section>
  );
}
