import React from 'react';
import './ui.css';

// Bespoke SVG icons. No emoji anywhere in the UI.
const PATHS = {
  check: 'M3 8.5l3.2 3.2L13 4.8',
  cross: 'M4 4l8 8M12 4l-8 8',
  lock: 'M5 7V5.5a3 3 0 016 0V7M4 7h8v6H4z',
  wrench: 'M10.5 2.5a3 3 0 00-2.8 4L2.5 11.7l1.8 1.8 5.2-5.2a3 3 0 004-2.8l-1.8 1.8-1.7-.4-.4-1.7z',
  build: 'M2 13h12M4 13V6l4-3 4 3v7M7 13v-4h2v4',
  speaker: 'M2 6h3l4-3v10l-4-3H2zM11.5 5.5a3.5 3.5 0 010 5',
  mute: 'M2 6h3l4-3v10l-4-3H2zM11 6l4 4M15 6l-4 4',
  hint: 'M8 2a4 4 0 00-2 7.4V11h4V9.4A4 4 0 008 2zM6.5 13.5h3',
  arrow: 'M6 3l5 5-5 5',
  close: 'M3 3l10 10M13 3L3 13',
  flask: 'M6 2h4M7 2v4L3 13h10L9 6V2',
  person: 'M8 7.5a2.7 2.7 0 100-5.4 2.7 2.7 0 000 5.4zM2.5 14c0-3 2.4-5 5.5-5s5.5 2 5.5 5',
  alert: 'M8 2l6.5 11.5h-13zM8 6.5v3.5M8 12v.5',
  shield: 'M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z',
};

export function Icon({ name, size = 16 }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 16 16" fill="none"
      stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter"
      aria-hidden="true" focusable="false">
      <path d={PATHS[name] || ''} />
    </svg>
  );
}

// Button with explainable locked state: tapping while locked reports why.
export function Button({ children, onClick, locked = false, reason = '', onBlocked, variant = 'default', waiting = false, className = '', ...rest }) {
  const handle = e => {
    if (waiting) return;
    if (locked) {
      if (onBlocked) onBlocked(reason);
      return;
    }
    if (onClick) onClick(e);
  };
  const state = waiting ? 'waiting' : locked ? 'locked' : 'ready';
  return (
    <button type="button" className={`ui-btn ui-btn-${variant} is-${state}${className ? ' ' + className : ''}`}
      aria-disabled={locked || waiting} onClick={handle} {...rest}>
      {locked && <Icon name="lock" size={14} />}
      {waiting && <span className="ui-spinner" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}

// Custom toggle (not a browser checkbox).
export function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label}
      className={'ui-toggle' + (checked ? ' on' : '')} onClick={() => onChange(!checked)}>
      <span className="ui-toggle-knob" />
      <span className="ui-toggle-text">{checked ? 'ON' : 'OFF'}</span>
    </button>
  );
}

// Custom stepper for numeric values (volume).
export function Stepper({ value, min = 0, max = 10, onChange, label }) {
  return (
    <div className="ui-stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}>-</button>
      <span className="mono" aria-live="polite">{value}</span>
      <button type="button" aria-label={`Increase ${label}`} disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  );
}

// Custom single-choice selector (not a browser radio group).
export function ChoiceGroup({ options, value, onChange, label }) {
  return (
    <div className="ui-choices" role="radiogroup" aria-label={label}>
      {options.map(o => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        return (
          <button type="button" key={opt.value} role="radio" aria-checked={value === opt.value}
            className={'ui-choice' + (value === opt.value ? ' selected' : '')} onClick={() => onChange(opt.value)}>
            <span className="ui-choice-mark">{value === opt.value ? <Icon name="check" size={12} /> : null}</span>
            <code>{opt.label}</code>
          </button>
        );
      })}
    </div>
  );
}

// Collapsible section built from a plain button (no browser details element).
export function Disclosure({ title, defaultOpen = true, children }) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div className="ui-disclosure">
      <button type="button" className="ui-disclosure-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="arrow" size={12} />
        <span>{title}</span>
      </button>
      {open && <div className="ui-disclosure-body">{children}</div>}
    </div>
  );
}
export function Badge({ status }) {
  const map = {
    green: { icon: 'check', text: 'GREEN' },
    red: { icon: 'cross', text: 'RED' },
    mounted: { icon: 'build', text: 'MOUNTED' },
    idle: { icon: 'flask', text: 'NOT RUN' },
    hardened: { icon: 'shield', text: 'HARDENED' },
    contested: { icon: 'alert', text: 'CONTESTED' },
    secure: { icon: 'shield', text: 'SECURE' },
  };
  const m = map[status] || map.idle;
  return (
    <span className={`ui-badge ui-badge-${status}`}>
      <Icon name={m.icon} size={12} />{m.text}
    </span>
  );
}
