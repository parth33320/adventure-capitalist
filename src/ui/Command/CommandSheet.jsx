import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from '../../state/StoreProvider';
import { quarterOdds, rollQuarter, sharkTankDeal, borrow } from '../../engine/dice';
import { applyEvent, debtTier } from '../../engine/events';
import { mulberry32 } from '../../engine/rng';
import {
  resolveRaid, settleRaid, bracketOf, pickIncomingRaider, stakeFor, raidOdds,
} from '../../engine/raids';
import { RANKS, CHALLENGES, rankPerk } from '../../engine/career';
import {
  borrowAction, repayAction, sharkDealAction, declineOfferAction, quarterRolledAction,
  raidSettledAction, promoteAction, waveDefendedAction,
} from '../../state/actions';
import { estimateIncomePerSec } from '../../utils/game';
import { getSecurityCoverage } from '../../state/reducers/features';
import { sfx } from '../../utils/audio';
import { rivalSource } from '../../utils/rivals';
import { Button, Icon, Badge, Stepper } from '../kit/ui';
import { PacketDefense } from './PacketDefense';
import { BOARDS } from './CareerBoards';
import '../BuildDrawer/Briefing.css';
import './CommandSheet.css';

const ROLL_COOLDOWN_MS = 30000;
const LOAN_STEPS = [100, 500, 1000, 5000, 25000, 100000];

const useNow = (ms = 1000) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
};

function useEmpire() {
  const balance = useSelector(s => s.balance.amount);
  const income = useSelector(estimateIncomePerSec);
  const features = useSelector(s => s.features);
  const empire = useSelector(s => s.empire);
  const businesses = useSelector(s => s.businesses);
  const owned = Object.values(businesses).filter(b => b.quantityPurchased > 0).length;
  const diversification = owned / Object.keys(businesses).length;
  const security = getSecurityCoverage(features);
  return { balance, income, empire, diversification, security };
}

function Quarter({ gotoRaids }) {
  const dispatch = useDispatch();
  const now = useNow();
  const { balance, income, empire, diversification, security } = useEmpire();
  const [notice, setNotice] = useState('');
  const tier = debtTier(empire.debt, balance, income);
  const inputs = { debt: Math.min(1, tier.ratio), security, diversification };
  const odds = useMemo(() => quarterOdds(inputs), [inputs.debt, security, diversification]); // eslint-disable-line
  const wait = Math.max(0, empire.lastRoll + ROLL_COOLDOWN_MS - now);
  const lock = wait > 0 ? `The market is closed for ${Math.ceil(wait / 1000)} more second(s).` : '';

  const roll = () => {
    const seed = Date.now();
    const { event } = rollQuarter(inputs, seed);
    const out = applyEvent({ cash: balance, incomePerSec: income, security, diversification, seed }, event.id);
    let raid = out.raid;
    let message = `${event.label}. ${out.message}`;
    if (raid && typeof document !== 'undefined' && document.hidden) {
      raid = false;
      message = `${event.label}. You were away, and offline empires cannot be raided.`;
    }
    dispatch(quarterRolledAction({ message, cashDelta: out.cashDelta, offer: out.offer || null, raid, eventId: event.id }));
    sfx.dice();
    if (raid) gotoRaids();
  };

  const offer = empire.pendingOffer;
  const dealState = { cash: balance, equityOwned: empire.equityOwned, debt: empire.debt, incomePerSec: income, rate: empire.rate };
  const dealOk = offer && sharkTankDeal(dealState, offer);
  const dealReason = offer && !dealOk ? 'Selling this would drop you below 51% ownership.' : '';

  return (
    <div>
      <h3>Market Quarter Dice</h3>
      <p className="muted">Odds shift with your debt, security coverage and how many businesses you run.</p>
      <ul className="odds">
        {odds.map(o => (
          <li key={o.id}>
            <span>{o.label}</span>
            <span className="bar" aria-hidden="true"><i style={{ width: `${o.probability * 100}%` }} /></span>
            <span className="mono">{(o.probability * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
      <div className="actions">
        <Button variant="primary" locked={!!lock} reason={lock} onBlocked={setNotice} onClick={roll}>Roll the quarter</Button>
      </div>
      <div className="notice" role="status">{notice || empire.lastMessage}</div>
      {offer && (
        <div className="card">
          <h4>Shark Tank offer</h4>
          <p className="mono">${offer.cash.toLocaleString()} for {offer.equityPct}% equity. You own {empire.equityOwned}%.</p>
          <p className="muted">Investors take their share of your business income, but you get a 2-minute income burst.</p>
          <div className="actions">
            <Button variant="primary" locked={!!dealReason} reason={dealReason} onBlocked={setNotice}
              onClick={() => dispatch(sharkDealAction(offer.equityPct, offer.cash))}>Take the deal</Button>
            <Button onClick={() => dispatch(declineOfferAction())}>Stay bootstrapped</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Debt() {
  const dispatch = useDispatch();
  const { balance, income, empire } = useEmpire();
  const [step, setStep] = useState(1);
  const [notice, setNotice] = useState('');
  const amount = LOAN_STEPS[step];
  const tier = debtTier(empire.debt, balance, income);
  const loan = borrow({ cash: balance, debt: empire.debt, incomePerSec: income, equityOwned: empire.equityOwned, rate: empire.rate }, amount, 0.05);
  const limit = Math.max(0, Math.floor(balance * 2 + income * 600 - empire.debt));
  const repayAmount = Math.min(amount, Math.ceil(empire.debt));
  const repayLock = empire.debt <= 0 ? 'You have no debt.' : balance < repayAmount ? `You need $${repayAmount.toLocaleString()} in cash.` : '';

  return (
    <div>
      <h3>Debt and Leverage</h3>
      <p className="muted">Borrow to out-expand rivals. Interest compounds into your debt every 10 seconds.</p>
      <dl className="stats mono">
        <dt>Debt</dt><dd>${Math.round(empire.debt).toLocaleString()}</dd>
        <dt>Rate</dt><dd>{(empire.rate * 100).toFixed(1)}% per hour</dd>
        <dt>Borrow limit</dt><dd>${limit.toLocaleString()}</dd>
        <dt>Status</dt>
        <dd className={'tier tier-' + tier.tier}>
          <Icon name={tier.tier === 'distressed' ? 'cross' : tier.tier === 'none' ? 'check' : 'hint'} size={12} /> {tier.label}
        </dd>
      </dl>
      <div className="board-row"><span>Amount <span className="mono">${amount.toLocaleString()}</span></span>
        <Stepper label="Loan size" value={step} min={0} max={LOAN_STEPS.length - 1} onChange={setStep} /></div>
      <div className="actions">
        <Button variant="primary" locked={!loan} reason={`Over your limit. You can borrow up to $${limit.toLocaleString()}.`}
          onBlocked={setNotice} onClick={() => dispatch(borrowAction(amount, 0.05))}>Borrow</Button>
        <Button locked={!!repayLock} reason={repayLock} onBlocked={setNotice}
          onClick={() => dispatch(repayAction(repayAmount))}>Repay ${repayAmount.toLocaleString()}</Button>
      </div>
      <div className="notice" role="status">{notice}</div>
    </div>
  );
}

function Raids() {
  const dispatch = useDispatch();
  const now = useNow();
  const { balance, income, empire } = useEmpire();
  const wave = useSelector(s => s.town.activeWave);
  const ledger = useSelector(s => s.raids);
  const [packetScore, setPacketScore] = useState(null);
  const power = Math.max(1, income);
  const [message, setMessage] = useState('');
  const graphics = typeof document !== 'undefined' ? document.documentElement.getAttribute('data-graphics') || 'lite' : 'lite';
  const rivals = useMemo(() => rivalSource.listRivals({ playerPower: power, now }), [Math.round(power), Math.floor(now / 60000)]); // eslint-disable-line
  const myBracket = bracketOf(power);
  const ticketFor = rival => rivalSource.requestRaid({ rivalId: rival.id, player: { power, cash: balance }, now, ledger });
  // Quick raid: an instant roll under the same raids.js rules as a skirmish. The ledger keeps shields and bounties.
  const raid = rival => {
    const ticket = ticketFor(rival);
    if (!ticket.ok) { setMessage(ticket.reason); return; }
    const rng = mulberry32(Date.now());
    const { success } = resolveRaid({ attackerPower: power, defenderPower: rival.power, defense: rival.skill * 0.4, rng });
    const s = settleRaid({ success, stake: ticket.stake, defenderCash: rival.cash, now, bountyOnAttacker: ticket.bounty });
    const playerDelta = success ? s.attackerDelta : s.attackerDelta - s.bountyPaid;
    dispatch(raidSettledAction({
      playerDelta, kind: 'raid', rivalId: rival.id, success, at: now, rivalShieldUntil: success ? s.defenderShieldUntil : 0,
      message: success
        ? `Raid on ${rival.name} succeeded: +$${s.attackerDelta.toLocaleString()}. They are shielded for 15 minutes.`
        : `Raid on ${rival.name} failed. You forfeit your $${ticket.stake.toLocaleString()} stake${s.bountyPaid ? ` and a $${s.bountyPaid.toLocaleString()} serial-raider bounty` : ''}.`,
    }));
    rivalSource.reportDefense({ kind: 'raid', rivalId: rival.id, success, at: now, playerDelta });
    sfx[success ? 'pass' : 'fail']();
  };
  const raider = useMemo(() => pickIncomingRaider({
    rivals: rivals.filter(r => !r.idle), player: { power, shieldUntil: empire.shieldUntil }, now, rng: mulberry32(Math.floor(now / 60000) + 5),
  }), [rivals, empire.shieldUntil]); // eslint-disable-line
  const defend = defense => {
    const rng = mulberry32(Date.now() + 5);
    if (!raider) {
      dispatch(raidSettledAction({ playerDelta: 0, message: 'No rival in your power bracket could reach you. The raid fizzles.' }));
      return;
    }
    const { success } = resolveRaid({ attackerPower: raider.power, defenderPower: power, defense, rng });
    const s = settleRaid({ success, stake: stakeFor(raider.cash), defenderCash: balance, now });
    dispatch(raidSettledAction({
      playerDelta: s.defenderDelta,
      shieldUntil: success ? s.defenderShieldUntil : 0,
      message: success
        ? `${raider.name} breached you for $${(-s.defenderDelta).toLocaleString()}. A recovery shield protects you for 15 minutes.`
        : `You repelled ${raider.name} and kept their $${s.defenderDelta.toLocaleString()} stake.`,
    }));
    rivalSource.reportDefense({ kind: 'defense', rivalId: raider.id, success: !success, at: now, playerDelta: s.defenderDelta });
    sfx[success ? 'fail' : 'pass']();
  };
  const shieldMins = Math.max(0, Math.ceil((empire.shieldUntil - now) / 60000));
  const waveRaider = wave && wave.raider ? wave.raider.power : power * 1.2;
  return (
    <div>
      <h3>Raids</h3>
      <p className="muted">Only active empires in your power bracket can be raided. Failed raiders forfeit a stake. Serial raiders pay a bounty. For a full lane battle, open Skirmish.</p>
      <p className="rival-note"><Icon name="hint" size={12} /> <span>Rivals are <strong>{rivalSource.label}</strong>: {rivalSource.getStatus().detail}</span></p>
      <dl className="stats mono">
        <dt>Your power</dt><dd>{power.toFixed(1)} (bracket {myBracket})</dd>
        <dt>Recovery shield</dt>
        <dd><Icon name={shieldMins ? 'lock' : 'cross'} size={12} /> {shieldMins ? `${shieldMins} min left` : 'None'}</dd>
      </dl>
      {wave && wave.kind !== 'physical' && (
        <div className="card danger"><h4>Incoming {wave.kind === 'cyber' ? 'cyber attack' : 'rival raid'}</h4>
          <PacketDefense graphics={graphics} attackerPower={waveRaider} defenderPower={power}
            onDone={s => { setPacketScore(s); dispatch(waveDefendedAction(Math.round(s * 5 * 100) / 100)); }} />
          {packetScore !== null && <p className="ok"><Icon name="check" size={14} /> Defense recorded: +{(packetScore * 5).toFixed(1)} rating for this wave.</p>}
        </div>
      )}
      {empire.pendingRaid && (
        <div className="card danger"><h4>Incoming raid</h4>
          <PacketDefense graphics={graphics} attackerPower={raider ? raider.power : power} defenderPower={power} onDone={defend} />
        </div>
      )}
      <ul className="rivals">
        {rivals.map(r => {
          const shielded = (ledger.rivalShields[r.id] || 0) > now;
          const ticket = ticketFor(r);
          return (
            <li key={r.id}>
              <div>
                <strong>{r.name}</strong>
                <span className="mono muted"> power {r.power.toFixed(1)}, bracket {r.bracket}</span>
                <span className="rival-tag mono">{r.label}</span>
                <div className="mono muted">
                  {r.idle ? 'IDLE' : 'ACTIVE'}{shielded ? ', SHIELDED' : ''}
                  {ticket.ok ? `, stake $${ticket.stake}, win chance ${(raidOdds(power, r.power, r.skill * 0.4) * 100).toFixed(0)}%` : ''}
                </div>
              </div>
              <Button locked={!ticket.ok} reason={ticket.ok ? '' : ticket.reason} onBlocked={setMessage} onClick={() => raid(r)}>Raid</Button>
            </li>
          );
        })}
      </ul>
      <div className="notice" role="status">{message || empire.lastMessage}</div>
    </div>
  );
}

function Career() {
  const dispatch = useDispatch();
  const { empire } = useEmpire();
  const [results, setResults] = useState({});
  const next = empire.rank + 1;
  const challenge = CHALLENGES[next];
  const Board = BOARDS[next];

  const onCheck = r => {
    setResults({ ...results, [next]: r });
    if (r.pass) { dispatch(promoteAction(next)); sfx.pass(); } else sfx.fail();
  };

  return (
    <div>
      <h3>Career ladder</h3>
      <ol className="ranks">
        {RANKS.map((name, i) => (
          <li key={name} className={i <= empire.rank ? 'done' : i === next ? 'current' : ''}>
            <Icon name={i <= empire.rank ? 'check' : i === next ? 'arrow' : 'lock'} size={12} /> {name}
          </li>
        ))}
      </ol>
      <p className="mono">Perk: business income x{rankPerk(empire.rank).toFixed(1)}</p>
      {challenge ? (
        <div className="card">
          <h4>{RANKS[next]}: {challenge.title}</h4>
          <p className="muted">{challenge.goal}</p>
          <Board key={next} onCheck={onCheck} result={results[next]} />
        </div>
      ) : <p className="ok"><Icon name="check" size={14} /> You are CEO. Every board is cleared.</p>}
    </div>
  );
}

export function CommandSheet({ onClose, withDrawer, initialTab = 'quarter' }) {
  const pendingRaid = useSelector(s => s.empire.pendingRaid);
  const [tab, setTab] = useState(initialTab);
  useEffect(() => { if (pendingRaid) setTab('raids'); }, [pendingRaid]);
  const tabs = [['quarter', 'Quarter'], ['debt', 'Debt'], ['raids', 'Raids'], ['career', 'Career']];

  return (
    <aside className={'command-sheet' + (withDrawer ? ' with-drawer' : '')} role="dialog" aria-label="Command sheet">
      <header>
        <h2>Command</h2>
        {pendingRaid && <Badge status="red" />}
        <button type="button" className="drawer-close" aria-label="Close command sheet" onClick={onClose}><Icon name="close" /></button>
      </header>
      <nav className="drawer-tabs">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" className={'ui-tab' + (tab === id ? ' active' : '')} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>
      <div className="drawer-body">
        {tab === 'quarter' && <Quarter gotoRaids={() => setTab('raids')} />}
        {tab === 'debt' && <Debt />}
        {tab === 'raids' && <Raids />}
        {tab === 'career' && <Career />}
      </div>
    </aside>
  );
}
