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
  minus: 'M3 8h10',
  'arrow-up': 'M3 10l5-5 5 5',
  'arrow-down': 'M3 6l5 5 5-5',
  'arrow-left': 'M10 3L5 8l5 5',
  stop: 'M4 4h8v8H4z',
  reset: 'M3 8a5 5 0 105-5H5M5 1L3 3l2 2',
  map: 'M2 4l4-2 4 2 4-2v10l-4 2-4-2-4 2zM6 2v10M10 4v10',
  plus: 'M3 8h10M8 3v10',
  target: 'M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3M8 6.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6z',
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
export function Button({ children, onClick, locked = false, reason = '', onBlocked = (_reason) => {}, variant = 'default', waiting = false, className = '', ...rest }) {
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
    mounted: { icon: 'build', text: 'INSTALLED' },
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

// Geometric business glyphs. Each is a plain SVG on a 24px grid, no illustration and no mascot.
const GLYPHS = {
  lemonade_stand: 'M5 6h14l-2 14H7zM9 6V3h6v3M8 12h8',
  newspaper_delivery: 'M4 5h13v14H4zM17 9h3v10h-3M7 9h7M7 12h7M7 15h4',
  car_wash: 'M3 15l2-6h14l2 6v3H3zM7 18v2M17 18v2M8 12h8',
  pizza_delivery: 'M3 7l18 0-9 14zM9 10h.01M13 11h.01M11 15h.01',
  donut_shop: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 9a3 3 0 100 6 3 3 0 000-6z',
  shrimp_boat: 'M3 14h18l-3 5H6zM12 14V4l5 6h-5M12 7L7 12h5',
  hockey_team: 'M5 3l8 14h5v3H9L3 5zM19 6a2 2 0 11-.01 0',
  movie_studio: 'M3 7h18v13H3zM3 7l3-4h3l-3 4M9 7l3-4h3l-3 4M15 7l3-4h3l-3 4',
  bank: 'M3 9l9-6 9 6zM5 11v7M10 11v7M14 11v7M19 11v7M3 21h18',
  oil_company: 'M12 3c3 4 6 7 6 11a6 6 0 01-12 0c0-4 3-7 6-11zM9 15a3 3 0 003 3',
};
export function Glyph({ id, size = 40 }) {
  return (
    <svg className="glyph" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" focusable="false">
      <path d={GLYPHS[id] || 'M4 4h16v16H4z'} />
    </svg>
  );
}