import React from 'react';
import { useSelector, useDispatch, useStore } from '../../state/StoreProvider';
import { KIND_LABEL } from '../../engine/waves';
import { liveRating } from '../../state/waveStep';
import { setPausedAction, waveDefendedAction, startWaveNowAction } from '../../state/actions';
import { useNow } from '../../utils/useNow';
import { Button, Icon, Toggle } from '../kit/ui';
import './ThreatBanner.css';

const BRACE = 1.5;

// Always-present HUD row with a fixed height, so a wave arriving never shifts the stage.
export function ThreatBanner({ onViewMap, onDefend }) {
  const dispatch = useDispatch();
  const store = useStore();
  const town = useSelector(s => s.town);
  const shieldUntil = useSelector(s => s.empire.shieldUntil);
  const now = useNow(500);
  const wave = town.activeWave;
  const shieldMins = Math.max(0, Math.ceil((shieldUntil - now) / 60000));
  let body;

  if (town.paused) {
    body = (
      <span className="tb-text"><Icon name="lock" size={14} /> <strong>SAFE MODE ON.</strong> Waves are paused, and active-defense bonuses (brace, packet deflection) are paused too.</span>
    );
  } else if (wave) {
    const secs = Math.max(0, Math.ceil((wave.arrivesAt - now) / 1000));
    const rating = liveRating(store.getState(), wave);
    const holding = rating >= wave.strength;
    const braced = wave.activeDefense > 0;
    body = (
      <>
        <span className="tb-text tb-alert">
          <Icon name="alert" size={14} /> <strong>INCOMING: {KIND_LABEL[wave.kind]}</strong> at {wave.target.id.replace(/_/g, ' ')} in <span className="mono">{secs}s</span>.
          Threat <span className="mono">{wave.strength.toFixed(1)}</span> vs defense <span className="mono">{rating.toFixed(1)}</span>
          {' '}<span className={'tb-status ' + (holding ? 'ok' : 'bad')}><Icon name={holding ? 'check' : 'cross'} size={12} /> {holding ? 'HOLDING' : 'AT RISK'}</span>
        </span>
        <span className="tb-actions">
          <Button onClick={onViewMap}>View map</Button>
          {wave.kind === 'physical'
            ? <Button variant="accent" locked={braced} reason="You already braced for this wave." onClick={() => dispatch(waveDefendedAction(BRACE))}>Brace (+{BRACE})</Button>
            : <Button variant="accent" onClick={onDefend}>Defend now</Button>}
        </span>
      </>
    );
  } else if (shieldMins > 0) {
    body = (
      <>
        <span className="tb-text"><Icon name="shield" size={14} /> <strong>RECOVERY SHIELD:</strong> <span className="mono">{shieldMins} min</span> left. No waves while it holds.</span>
        <span className="tb-actions tb-force">
          <Button variant="accent" onClick={() => dispatch(startWaveNowAction(Date.now()))}>Drop shield and start a wave</Button>
          <span className="tb-warn muted">Your shield ends right away.</span>
        </span>
      </>
    );
  } else {
    const wait = town.nextWaveAt ? Math.max(0, Math.ceil((town.nextWaveAt - now) / 1000)) : null;
    body = (
      <>
        <span className="tb-text"><Icon name="check" size={14} /> <strong>NO INCOMING THREATS.</strong>{' '}
          {wait === null ? 'Waves begin once you own a store.' : wait > 0 ? <>Next wave in about <span className="mono">{wait}s</span>.</> : 'A wave may arrive any moment.'}
        </span>
        <span className="tb-actions tb-force">
          <Button variant="accent" onClick={() => dispatch(startWaveNowAction(Date.now()))}>Start wave now</Button>
        </span>
      </>
    );
  }

  return (
    <div className={'threat-banner' + (wave && !town.paused ? ' active' : '')} role="status" aria-live="polite">
      {body}
      <span className="tb-safe">
        <span>Safe Mode</span>
        <Toggle label="Safe Mode" checked={town.paused} onChange={v => dispatch(setPausedAction(v))} />
      </span>
    </div>
  );
}
