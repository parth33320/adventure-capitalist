import React, { useState } from 'react';
import { useSelector, useDispatch } from '../../state/StoreProvider';
import { hireManager } from '../../state/actions';
import { objectToList } from '../../utils/game';
import { canHireManager, hasAutomation, requiredSlice, AUTOMATION_TITLES } from '../../engine/automation';
import { Button, Icon } from '../kit/ui';
import './Managers.css';

// A manager needs cash AND the matching automation slice mounted. The root reducer enforces it too.
export function Managers({ onOpenBuild = (_slice) => {} }) {
  const managers = useSelector(state => state.managers);
  const balance = useSelector(state => state.balance);
  const features = useSelector(state => state.features);
  const [showModal, setShowModal] = useState(false);
  const [notice, setNotice] = useState({ text: '', slice: null });
  const dispatch = useDispatch();

  const list = objectToList(managers);
  const verdicts = {};
  list.forEach(m => { verdicts[m.id] = canHireManager({ manager: m, balance: balance.amount, features }); });
  const available = list.some(m => verdicts[m.id].ok);
  const graceList = list.filter(m => m.hired && !hasAutomation(features, m.businessId));

  const jump = slice => { setShowModal(false); onOpenBuild(slice); };
  const sliceName = slice => AUTOMATION_TITLES[slice] || slice;

  return (
    <div>
      <div className={'manager-btn' + (available ? ' active' : '')}
        role="button" tabIndex={0}
        onClick={() => setShowModal(true)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setShowModal(true); }}>
        <span className="mb-inner"><Icon name="person" /> <span>Managers</span></span>
      </div>
      {showModal &&
        <div className="modal">
          <div className="modal-content">
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setShowModal(false)}>
              <Icon name="close" size={24} />
            </button>
            <h2>Managers</h2>
            <p className="sub-title">Managers run a business for you.<br/>
              They need cash and the coded Automation Timer slice.
            </p>

            {graceList.length > 0 && (
              <div className="manager-grace" role="status">
                <Icon name="hint" size={14} /> Automation slice required: {graceList.map(m => m.name).join(', ')} keep working for now, but
                install "{sliceName(requiredSlice(graceList[0].businessId))}" to run them properly.
                <Button variant="accent" onClick={() => jump(requiredSlice(graceList[0].businessId))}>Open slice</Button>
              </div>
            )}

            <div className="manager-list">
              {list.filter(manager => !manager.hired).map(manager => {
                const v = verdicts[manager.id];
                return (
                  <div key={manager.businessId} className="manager">
                    <div className="manager-info">
                      <div className="manager-name">{manager.name}</div>
                      <div className="manager-desc">{manager.description}</div>
                      <div className="manager-price mono">${manager.price.toLocaleString()}</div>
                      {v.needsSlice && (
                        <div className="manager-need">
                          <Icon name="lock" size={12} /> Needs slice: {sliceName(v.needsSlice)}
                        </div>
                      )}
                    </div>
                    <Button variant="primary" locked={!v.ok} reason={v.reason}
                      onBlocked={text => setNotice({ text, slice: v.needsSlice })}
                      onClick={() => { setNotice({ text: '', slice: null }); dispatch(hireManager(manager)); }}>
                      Hire
                    </Button>
                  </div>
                );
              })}
            </div>

            <div className="manager-notice" role="status">
              {notice.text}
              {notice.slice && (
                <Button variant="accent" onClick={() => jump(notice.slice)}>Open {sliceName(notice.slice)} slice</Button>
              )}
            </div>
          </div>
        </div>
      }
    </div>
  );
}
