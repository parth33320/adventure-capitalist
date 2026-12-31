import React from 'react';
import { Icon } from '../kit/ui';
import { useSelector } from '../../state/StoreProvider';
import './AwayEarningModal.css';
import { round } from '../../utils/number';

export function AwayEarningModal({onClose = () => {}}) {
  const awayEarning = useSelector(state =>  state.awayEarning);

  return (
    <div className="modal">
      <div className="modal-content">
        <button type="button" className="modal-close" aria-label="Close" onClick={() => onClose()}>
          <Icon name="close" size={24} />
        </button>
        <h2>Welcome back!</h2>
        <div className="come-back-info">
          Nice. While you are away for <span className="away-time">{awayEarning.awayDuration}</span>,
          the managers help you earn <span className="earning-amount">${round(awayEarning.amount).toLocaleString()}</span>.<br/><br/>
        </div>
      </div>
    </div>
  );
}
