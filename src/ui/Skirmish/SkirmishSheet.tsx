import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector, useStore } from '../../state/StoreProvider';
import {
  CARDS, CARD_ORDER, LANES, DURATION_MS, ENERGY_MAX, cardGate, canDeploy, createSkirmish, deploy, stepSkirmish,
  outcomeOf, settleSkirmish, profileFromState, profileFromSkill, towersDown, timeLeft,
} from '../../engine/skirmish';
import { raidOdds } from '../../engine/raids';
import { raidSettledAction } from '../../state/actions';
import { estimateIncomePerSec } from '../../utils/game';
import { rivalSource } from '../../utils/rivals';
import { rendererFor, enhancedActive } from '../../utils/graphics';
import { useNow } from '../../utils/useNow';
import { sfx } from '../../utils/audio';
import { Button, Icon } from '../kit/ui';
import { EventBus } from '../../game/EventBus';
import { PhaserGame } from '../../game/PhaserGame';
import type { SkirmishEvents, SkirmishFrame, SkirmishView } from '../../game/scenes/SkirmishScene';
import { skirmishHeight } from '../../game/sceneLayout';
import type { Rival } from '../../engine/rivalSource';
import '../Command/CommandSheet.css';
import './Skirmish.css';

const LANE_NAMES = ['Left', 'Mid', 'Right'];
const LANE_KEYS = ['q', 'w', 'e'];
const money = (n: number) => `$${Math.round(Math.abs(n)).toLocaleString()}`;
const clock = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sim = any;
type Summary = ReturnType<typeof settleSkirmish> & { rival: Rival; net: number };

const viewOf = (s: Sim): SkirmishView => ({
  units: s.units.map((u: Sim) => ({ id: u.id, side: u.side, card: u.card, lane: u.lane, y: u.y, hp: u.hp, max: u.max })),
  towers: { player: s.player.towers, rival: s.rival.towers },
  cores: { player: s.player.core, rival: s.rival.core },
});

interface Props {
  onClose: () => void;
  withDrawer?: boolean;
  graphics?: string;
  // A rival picked from its shop on the town map. Its row is highlighted.
  focusRivalId?: string | null;
}

// Quick, opt-in lane skirmish against an AI Rival (Offline). Every rule comes from the pure engine and raids.js.
export function SkirmishSheet({ onClose, withDrawer = false, graphics = 'lite', focusRivalId = null }: Props) {
  const dispatch = useDispatch();
  const store = useStore();
  const now = useNow(1000);
  const balance = useSelector(s => s.balance.amount);
  const income = useSelector(estimateIncomePerSec);
  const ledger = useSelector(s => s.raids);
  const playerShieldUntil = useSelector(s => s.empire.shieldUntil);
  const power = Math.max(1, income);
  const [phase, setPhase] = useState<'pick' | 'battle' | 'summary'>('pick');
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmRetreat, setConfirmRetreat] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [tickView, setTickView] = useState<Sim>(null);
  const sim = useRef<Sim>(null);
  const match = useRef<{ rival: Rival; stake: number } | null>(null);
  const bus = useMemo(() => new EventBus<SkirmishEvents>(), []);
  const reduce = useMemo(reducedMotion, []);
  const profile = useMemo(() => profileFromState(store.getState()), [store, phase]); // eslint-disable-line
  const rivals = useMemo(() => rivalSource.listRivals({ playerPower: power, now }), [Math.round(power), Math.floor(now / 60000)]); // eslint-disable-line

  const ticketFor = (r: Rival) => rivalSource.requestRaid({ rivalId: r.id, player: { power, cash: balance }, now, ledger });

  const start = (r: Rival) => {
    const t = ticketFor(r);
    if (!t.ok) { setNote(t.reason); return; }
    match.current = { rival: t.rival, stake: t.stake };
    sim.current = createSkirmish({ seed: t.seed, player: profileFromState(store.getState()), rival: profileFromSkill(t.rival.skill), rivalSkill: t.rival.skill });
    setTickView(sim.current);
    setSelected(null);
    setNote('');
    setConfirmRetreat(false);
    setPhase('battle');
    sfx.raid();
  };

  const settle = useCallback((retreated: boolean) => {
    const m = match.current;
    const s = sim.current;
    if (!m || !s) return;
    const at = Date.now();
    const result = settleSkirmish({ outcome: outcomeOf(s), stake: m.stake, rivalCash: m.rival.cash, history: ledger.history, now: at, retreated });
    const net = Math.max(-store.getState().balance.amount, result.playerDelta);
    const message = result.success
      ? `Skirmish won against ${m.rival.name}: +${money(result.loot)}. They are shielded for 15 minutes.`
      : `Skirmish lost against ${m.rival.name}. You forfeit your ${money(result.stakeLost)} stake${result.bountyPaid ? ` and a ${money(result.bountyPaid)} serial-raider bounty` : ''}.`;
    dispatch(raidSettledAction({
      playerDelta: result.playerDelta, shieldUntil: result.playerShieldUntil, message,
      kind: 'raid', rivalId: m.rival.id, success: result.success, at, rivalShieldUntil: result.rivalShieldUntil,
    }));
    rivalSource.reportDefense({ kind: 'raid', rivalId: m.rival.id, success: result.success, at, playerDelta: result.playerDelta });
    sfx[result.success ? 'pass' : 'fail']();
    setSummary({ ...result, rival: m.rival, net });
    match.current = null;
    setPhase('summary');
  }, [dispatch, ledger.history, store]);

  // The battle clock. Fixed 50ms steps. Paused while the tab is hidden.
  useEffect(() => {
    if (phase !== 'battle') return undefined;
    let last = Date.now();
    const t = setInterval(() => {
      const n = Date.now();
      if (typeof document !== 'undefined' && document.hidden) { last = n; return; }
      sim.current = stepSkirmish(sim.current, Math.min(200, n - last));
      last = n;
      setTickView(sim.current);
      if (sim.current.over) { clearInterval(t); settle(false); }
    }, 50);
    return () => clearInterval(t);
  }, [phase, settle]);

  const deployTo = useCallback((lane: number) => {
    if (!sim.current || phase !== 'battle') return;
    if (!selected) { setNote('Choose a card first, then a lane.'); return; }
    const r = deploy(sim.current, 'player', selected, lane);
    if (!r.ok) { setNote(r.reason); return; }
    sim.current = r.state;
    setTickView(r.state);
    setNote(`${CARDS[selected as keyof typeof CARDS].label} deployed in the ${LANE_NAMES[lane].toLowerCase()} lane.`);
  }, [phase, selected]);

  useEffect(() => bus.on('lane-tap', l => deployTo(l.lane)), [bus, deployTo]);

  // Leaving mid-battle by any route (closing, opening another sheet on a phone) is a retreat.
  const settleRef = useRef(settle);
  settleRef.current = settle;
  useEffect(() => () => { if (match.current) settleRef.current(true); }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (phase !== 'battle') return;
    const target = e.target as HTMLElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    const n = Number(k);
    if (n >= 1 && n <= CARD_ORDER.length) { e.preventDefault(); setSelected(CARD_ORDER[n - 1]); return; }
    const lane = LANE_KEYS.indexOf(k);
    if (lane >= 0) { e.preventDefault(); deployTo(lane); }
  };

  const frame: SkirmishFrame | null = useMemo(() => (tickView ? {
    view: viewOf(tickView), selectedCard: selected, enhanced: enhancedActive(graphics), reduceMotion: reduce, rivalName: match.current ? match.current.rival.name : '',
  } : null), [tickView, selected, graphics, reduce]);

  const close = () => {
    if (phase === 'battle') { setConfirmRetreat(true); return; }
    onClose();
  };

  const s = tickView;
  return (
    <aside className={'command-sheet skirmish-sheet' + (withDrawer ? ' with-drawer' : '')} role="dialog" aria-label="Skirmish" onKeyDown={onKeyDown}>
      <header>
        <h2>Skirmish</h2>
        <button type="button" className="drawer-close" aria-label="Close skirmish" onClick={close}><Icon name="close" /></button>
      </header>
      <div className="drawer-body">
        {phase === 'pick' && (
          <>
            <p className="muted">A {Math.round(DURATION_MS / 1000)} second lane battle. Deploy the same defenses you build in town into three lanes. Break the rival core, or take more towers than you lose.</p>
            <p className="rival-note"><Icon name="hint" size={12} /> <span>Rivals are <strong>{rivalSource.label}</strong>: {rivalSource.getStatus().detail}</span></p>
            <ul className="rules-list">
              <li>Only active rivals inside your power bracket (plus or minus one) can be raided.</li>
              <li>Losing or retreating forfeits your stake to the rival. Serial raiders also pay a bounty.</li>
              <li>A breached side gets a 15 minute recovery shield.</li>
            </ul>
            <h3>Your deck</h3>
            <ul className="deck">
              {CARD_ORDER.map((c, i) => {
                const gate = cardGate(c, profile);
                const d = CARDS[c as keyof typeof CARDS];
                return (
                  <li key={c} className={gate ? 'locked' : ''}>
                    <span className="mono deck-key">{i + 1}</span>
                    <span className="deck-name">{gate ? <Icon name="lock" size={12} /> : null} {d.label}</span>
                    <span className="mono deck-cost">{d.cost} energy</span>
                    {gate && <span className="deck-why muted">{gate}</span>}
                  </li>
                );
              })}
            </ul>
            <dl className="stats mono">
              <dt>Your power</dt><dd>{power.toFixed(1)}</dd>
              <dt>Your recovery shield</dt><dd>{playerShieldUntil > now ? `${Math.ceil((playerShieldUntil - now) / 60000)} min left` : 'None'}</dd>
            </dl>
            <h3>Rivals</h3>
            <ul className="rivals">
              {rivals.map(r => {
                const t = ticketFor(r);
                const shielded = (ledger.rivalShields[r.id] || 0) > now;
                return (
                  <li key={r.id} className={focusRivalId === r.id ? 'focused' : ''} ref={el => { if (el && focusRivalId === r.id && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); }}>
                    <div>
                      <strong>{r.name}</strong>{focusRivalId === r.id && <span className="focus-tag mono"> FROM THE MAP</span>}
                      <span className="mono muted"> power {r.power.toFixed(1)}, bracket {r.bracket}</span>
                      <span className="rival-tag mono">{r.label}</span>
                      <div className="mono muted">
                        {r.idle ? 'IDLE' : 'ACTIVE'}{shielded ? ', SHIELDED' : ''}
                        {t.ok ? `, stake ${money(t.stake)}, base odds ${Math.round(raidOdds(power, r.power, 0) * 100)}%` : ''}
                        {t.ok && t.bounty ? `, bounty risk ${money(t.bounty)}` : ''}
                      </div>
                    </div>
                    <Button variant="primary" locked={!t.ok} reason={t.ok ? '' : t.reason} onBlocked={setNote} onClick={() => start(r)}>Start skirmish</Button>
                  </li>
                );
              })}
            </ul>
            <div className="notice" role="status">{note}</div>
          </>
        )}

        {phase === 'battle' && s && frame && (
          <>
            <div className="sk-hud mono" role="status" aria-live="off">
              <span>vs {match.current ? match.current.rival.name : ''} <span className="rival-tag">{rivalSource.label}</span></span>
              <span>Time {clock(timeLeft(s))}</span>
              <span>Your towers {LANES - towersDown(s.player)} / {LANES}</span>
              <span>Rival towers {LANES - towersDown(s.rival)} / {LANES}</span>
            </div>
            <div className="sk-energy" aria-label={`Energy ${Math.floor(s.player.energy)} of ${ENERGY_MAX}`}>
              <span className="mono">Energy {Math.floor(s.player.energy)} / {ENERGY_MAX}</span>
              <span className="sk-energy-bar" aria-hidden="true"><span style={{ width: `${(s.player.energy / ENERGY_MAX) * 100}%` }} /></span>
            </div>
            <div className="sk-stage">
              <PhaserGame kind="skirmish" bus={bus} frame={frame} heightFor={skirmishHeight} renderer={rendererFor(graphics)}
                label="Skirmish field." className="skirmish-wrap" />
            </div>
            <div className="sk-cards" role="group" aria-label="Cards">
              {CARD_ORDER.map((c, i) => {
                const d = CARDS[c as keyof typeof CARDS];
                const v = canDeploy(s, 'player', c, 0);
                const gate = cardGate(c, s.player.profile);
                const cd = s.player.cooldowns[c];
                return (
                  <button key={c} type="button" className={'sk-card' + (selected === c ? ' selected' : '') + (gate ? ' gated' : '') + (!v.ok && !gate ? ' waiting' : '')}
                    aria-pressed={selected === c} onClick={() => { if (gate) { setNote(gate); return; } setSelected(c); setNote(v.ok ? '' : v.reason); }}>
                    <span className="sk-card-key mono">{i + 1}</span>
                    <span className="sk-card-name">{gate ? <Icon name="lock" size={12} /> : null} {d.label}</span>
                    <span className="sk-card-cost mono">{d.cost} energy{cd > 0 ? `, ${(cd / 1000).toFixed(1)}s` : ''}</span>
                  </button>
                );
              })}
            </div>
            <div className="sk-lanes" role="group" aria-label="Deploy to lane">
              {LANE_NAMES.map((name, l) => (
                <Button key={name} variant="accent" onClick={() => deployTo(l)}>
                  Deploy {name} <span className="mono muted">({LANE_KEYS[l].toUpperCase()})</span>
                </Button>
              ))}
            </div>
            <p className="muted sk-help">Pick a card, then tap a lane on the field or a Deploy button. Keys: 1 to 5 pick a card, Q, W and E deploy.</p>
            <div className="notice" role="status">{note}</div>
            {confirmRetreat ? (
              <div className="card danger sk-confirm">
                <p>Retreat now? A retreat, or leaving this sheet mid-battle, counts as a failed raid. You forfeit your {money(match.current ? match.current.stake : 0)} stake.</p>
                <div className="actions">
                  <Button variant="primary" onClick={() => settle(true)}>Retreat and forfeit</Button>
                  <Button onClick={() => setConfirmRetreat(false)}>Keep fighting</Button>
                </div>
              </div>
            ) : (
              <Button onClick={() => setConfirmRetreat(true)}>Retreat</Button>
            )}
          </>
        )}

        {phase === 'summary' && summary && (
          <section className="sk-summary" aria-label="Skirmish summary">
            <h3><Icon name={summary.success ? 'check' : 'cross'} size={16} /> {summary.success ? 'Victory' : summary.retreated ? 'Retreated' : 'Defeat'} against {summary.rival.name}</h3>
            <dl className="stats mono">
              <dt>Rival towers taken</dt><dd>{summary.towersTaken} / {LANES}</dd>
              <dt>Your towers lost</dt><dd>{summary.towersLost} / {LANES}</dd>
              <dt>Loot</dt><dd>{summary.loot ? `+${money(summary.loot)}` : 'None'}</dd>
              <dt>Stake forfeited</dt><dd>{summary.stakeLost ? `-${money(summary.stakeLost)}` : 'None, you kept it'}</dd>
              <dt>Bounty paid</dt><dd>{summary.bountyPaid ? `-${money(summary.bountyPaid)}` : 'None'}</dd>
              <dt>Net cash change</dt><dd>{summary.net >= 0 ? '+' : '-'}{money(summary.net)}</dd>
              <dt>Rival shield</dt><dd>{summary.rivalShieldUntil ? '15 min recovery shield' : 'None'}</dd>
              <dt>Your shield</dt><dd>{summary.playerShieldUntil ? '15 min recovery shield (your core fell)' : 'Unchanged'}</dd>
            </dl>
            <div className="actions">
              <Button variant="accent" onClick={() => { setSummary(null); setPhase('pick'); }}>Back to rivals</Button>
              <Button onClick={onClose}>Close</Button>
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
