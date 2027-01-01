import React from 'react';
import { Icon } from '../kit/ui';

export function GuideModal({onClose = () => {}}) {

  return (
    <div className="modal">
      <div className="modal-content">
        <button type="button" className="modal-close" aria-label="Close" onClick={() => onClose()}>
          <Icon name="close" size={24} />
        </button>
        <h2>Welcome!</h2>
        <div>
          <ul>
            <li>Tap the Lemonade stand to start earning.</li>
            <li>Try to do it manually to gain the revenue.</li>
            <li>When having enough money, you will be able to unlock more businesses and managers!</li>
            <li>Open Build to write the code that installs new features into your empire.</li>
            <li>Hire managers to help you do businesses automatically!</li>
          </ul>
          <h3 className="text-center">Happy playing!</h3>
        </div>
      </div>
    </div>
  );
}
