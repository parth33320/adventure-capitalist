import React, { useState } from 'react';
import { Icon, Toggle, Stepper, ChoiceGroup, Button } from '../kit/ui';
import { useStore } from '../../state/StoreProvider';
import { resetSave, hasLegacySave } from '../../state/persistence';

// Start fresh, with an in-app confirmation step. No browser dialogs.
function ResetSave({ idPrefix }) {
  const store = useStore();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const legacy = hasLegacySave();
  return (
    <div className="reset-save" aria-label={`${idPrefix} reset save`}>
      <h3>Save file</h3>
      {legacy && (
        <p className="setting-note">
          An older Adventure Capitalist save is on this device. The game loads it once when no newer save exists,
          which is why you may have started with cash and managers already running. Starting fresh removes it too.
        </p>
      )}
      {!confirming && (
        <Button onClick={() => { setConfirming(true); setDone(false); }}><Icon name="reset" size={14} /> Reset save / Start fresh ($0)</Button>
      )}
      {confirming && (
        <div className="reset-confirm" role="group" aria-label="Confirm reset">
          <p>This deletes your cash, stores, installed upgrades, town and raid history on this device. Sound and graphics settings stay.</p>
          <div className="actions">
            <Button variant="primary" onClick={() => { resetSave(store); setConfirming(false); setDone(true); }}>Yes, start fresh</Button>
            <Button onClick={() => setConfirming(false)}>Keep my save</Button>
          </div>
        </div>
      )}
      {done && <p className="setting-note" role="status"><Icon name="check" size={12} /> Save cleared. You are starting fresh at $0.</p>}
    </div>
  );
}

// Sound and graphics settings. Rendered inline in the desktop sidebar and inside a sheet on phones.
export function SettingsPanel({ audio, onAudio, graphics, onGraphics, idPrefix = 'settings' }) {
  return (
    <div className="settings-panel">
      <div className="setting-row">
        <span><Icon name={audio.muted ? 'mute' : 'speaker'} /> Sound effects</span>
        <Toggle label={`${idPrefix} sound`} checked={!audio.muted} onChange={on => onAudio({ muted: !on })} />
      </div>
      <div className="setting-row">
        <span>Volume</span>
        <Stepper label={`${idPrefix} volume`} value={Math.round(audio.volume * 10)} onChange={v => onAudio({ volume: v / 10 })} />
      </div>
      <div className="setting-row">
        <span>Graphics</span>
        <ChoiceGroup label={`${idPrefix} graphics`} value={graphics} onChange={onGraphics}
          options={[{ value: 'lite', label: 'Lite' }, { value: 'enhanced', label: 'Enhanced' }]} />
      </div>
      <p className="setting-note">Lite draws with the simple Canvas renderer: smooth on phones and easy on battery. Enhanced adds glow and light effects on large screens only. Neither changes gameplay.</p>
      <ResetSave idPrefix={idPrefix} />
    </div>
  );
}
