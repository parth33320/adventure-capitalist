import { useState } from 'react';
import { useSelector } from '../../state/StoreProvider';
import { nextObjective, roadmap } from '../../engine/objectives';
import { Button, Icon } from '../kit/ui';
import type { EmpireState } from '../../state/types';
import './Objective.css';

export type ObjectiveAction =
  | { kind: 'stores' | 'wave' | 'skirmish' | 'roadmap'; label: string }
  | { kind: 'build'; id: string; label: string }
  | { kind: 'tool'; tool: string; label: string };

// One clear next step, always visible. The roadmap lists what can be earned after that.
export function ObjectiveCard({ onAction, compact = false }: { onAction: (a: ObjectiveAction) => void; compact?: boolean }) {
  const state = useSelector(s => s) as EmpireState;
  const obj = nextObjective(state);
  const [open, setOpen] = useState(false);
  const items = roadmap(state);
  const run = (a: ObjectiveAction) => { if (a.kind === 'roadmap') setOpen(true); else onAction(a); };
  if (compact) {
    return (
      <p className="objective-compact" role="status"><Icon name="arrow" size={12} /> <span>Next objective: <strong>{obj.title}</strong></span></p>
    );
  }
  return (
    <section className="objective" aria-label="Next objective">
      <div className="objective-head">
        <span className="objective-step mono">{obj.done ? 'DONE' : `STEP ${obj.step} OF ${obj.total}`}</span>
        <strong className="objective-title">{obj.title}</strong>
      </div>
      <p className="objective-detail">{obj.detail}</p>
      <div className="objective-actions">
        {(obj.actions as ObjectiveAction[]).map(a => (
          <Button key={a.label} variant="accent" onClick={() => run(a)}>{a.label}</Button>
        ))}
        <Button aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="map" size={14} /> Roadmap: build next</Button>
      </div>
      {open && (
        <div className="roadmap" aria-label="Roadmap">
          {items.length ? (
            <ul>
              {items.map(i => (
                <li key={i.id}>
                  <Icon name="lock" size={12} />
                  <span><strong>{i.title}</strong><span className="muted"> {i.how}</span></span>
                  {i.build && <Button onClick={() => onAction({ kind: 'build', id: i.build as string, label: 'Open' })}>Open</Button>}
                </li>
              ))}
            </ul>
          ) : <p className="muted">Everything on the roadmap is unlocked.</p>}
        </div>
      )}
    </section>
  );
}
