import React from 'react';
import { Icon, Toggle, Stepper, ChoiceGroup } from '../kit/ui';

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
      <p className="setting-note">Enhanced adds visual polish on large screens only. It never changes gameplay.</p>
    </div>
  );
}
