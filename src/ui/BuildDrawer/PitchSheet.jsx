import React, { useState } from 'react';
import { useSelector, useDispatch } from '../../state/StoreProvider';
import { spendTicket } from '../../state/actions';
import { sanitizePitch, matchTemplate, ticketStatus } from '../../engine/pitch';
import { Button, Icon } from '../kit/ui';

const KEY = 'Empire_PitchQueue';
const today = () => new Date().toISOString().slice(0, 10);

const readQueue = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
};

// Pitches stay on this device until the daily pipeline collects them. No live API calls.
export function PitchSheet() {
  const proof = useSelector(s => s.learning.proof);
  const dispatch = useDispatch();
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [queue, setQueue] = useState(readQueue);
  const status = ticketStatus(proof, today());
  const template = text.length >= 20 ? matchTemplate(text) : null;

  const submit = () => {
    const clean = sanitizePitch(text);
    if (!clean.ok) { setMessage(clean.reason); return; }
    const entry = { text: clean.text, day: today(), status: template ? 'offline-template' : 'queued', template };
    const next = [...queue, entry].slice(-20);
    localStorage.setItem(KEY, JSON.stringify(next));
    setQueue(next);
    if (!template) dispatch(spendTicket());
    setText('');
    setMessage(template
      ? `Matched the "${template}" template. You can build it today without a ticket.`
      : 'Pitch queued for the daily batch.');
  };

  let lock = '';
  if (!template && !proof.ticketHeld) {
    lock = status.missing[0] || 'Your ticket is being prepared.';
  }

  return (
    <div className="pitch">
      <h3>Co-CEO R&amp;D Pitch</h3>
      <p className="muted">One pitch ticket per day, earned by showing you can build. Ideas that fit an existing template skip the ticket.</p>
      <ul className="proof-list">
        {proof.ticketHeld
          ? <li className="pass"><Icon name="check" size={12} /> Ticket ready. Submit one pitch.</li>
          : status.missing.map(m => <li key={m} className="fail"><Icon name="cross" size={12} /> {m}</li>)}
      </ul>
      <textarea className="code-area" rows={4} maxLength={400} aria-label="Pitch text"
        placeholder="Describe the feature you want built (20 to 400 characters)."
        value={text} onChange={e => setText(e.target.value)} />
      {template && <p className="ok"><Icon name="check" size={14} /> Fits the {template} template.</p>}
      <div className="actions">
        <Button variant="primary" locked={!!lock} reason={lock} onBlocked={setMessage} onClick={submit}>Submit pitch</Button>
      </div>
      <div className="notice" role="status">{message}</div>
      {queue.length > 0 && (
        <>
          <h4>Your queue</h4>
          <ul className="queue">{queue.map((q, i) => <li key={i}><span className="mono">{q.status}</span> {q.text}</li>)}</ul>
        </>
      )}
    </div>
  );
}

