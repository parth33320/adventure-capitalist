import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createGame, step, isFinished, summarize, oddsShift, clampPaddle, FIELD, PACKET_TOTAL, PADDLE_STEP, BRACE_DEFENSE,
} from '../../engine/packets';
import { sfx } from '../../utils/audio';
import { rendererFor } from '../../utils/graphics';
import { Button, Icon } from '../kit/ui';
import { EventBus } from '../../game/EventBus';
import { PhaserGame } from '../../game/PhaserGame';
import type { PacketEvents, PacketFrame } from '../../game/scenes/PacketDefenseScene';
import { packetHeight } from '../../game/sceneLayout';
import './PacketDefense.css';

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Summary = ReturnType<typeof summarize>;

interface Props {
  onDone: (defense: number) => void;
  // Used to show what the defense does to the raider's odds.
  attackerPower?: number;
  defenderPower?: number;
  graphics?: string;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

// Cyber intercept. A short optional action during cyber raids. It never blocks the Build drawer:
// keys only count while the field has focus, and nothing here is modal.
export function PacketDefense({ onDone, attackerPower = 1, defenderPower = 1, graphics = 'lite' }: Props) {
  const reduce = useMemo(reducedMotion, []);
  const [playing, setPlaying] = useState(!reduce);
  const [summary, setSummary] = useState<Summary | null>(null);
  const bus = useMemo(() => new EventBus<PacketEvents>(), []);
  const game = useRef(createGame(Date.now() % 100000));
  const paddle = useRef(FIELD.width / 2);
  const [frame, setFrame] = useState<PacketFrame>(() => ({
    packets: [], paddleX: FIELD.width / 2, field: FIELD, deflected: 0, leaked: 0,
  }));
  const done = useRef(false);

  const finish = (s: Summary) => {
    if (done.current) return;
    done.current = true;
    setSummary(s);
    setPlaying(false);
    sfx[s.defense >= 0.5 ? 'pass' : 'fail']();
    onDone(s.defense);
  };

  useEffect(() => bus.on('paddle', p => { paddle.current = clampPaddle(p.x); }), [bus]);

  useEffect(() => {
    if (!playing) return undefined;
    sfx.raid();
    let last = Date.now();
    const t = setInterval(() => {
      // Paused while the tab is hidden: offline empires are never attacked.
      if (typeof document !== 'undefined' && document.hidden) { last = Date.now(); return; }
      const now = Date.now();
      const dt = Math.min(50, now - last);
      last = now;
      game.current = step(game.current, dt, paddle.current);
      const g = game.current;
      setFrame({ packets: g.packets, paddleX: paddle.current, field: FIELD, deflected: g.deflected, leaked: g.leaked });
      if (isFinished(g)) { clearInterval(t); finish(summarize(g)); }
    }, 33);
    return () => clearInterval(t);
  }, [playing]); // eslint-disable-line

  const onKeyDown = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') { e.preventDefault(); paddle.current = clampPaddle(paddle.current - PADDLE_STEP); }
    if (k === 'arrowright' || k === 'd') { e.preventDefault(); paddle.current = clampPaddle(paddle.current + PADDLE_STEP); }
  };

  if (summary) {
    const shift = oddsShift(attackerPower, defenderPower, summary.defense);
    return (
      <section className="packet-summary" aria-label="Packet defense result">
        <h4><Icon name={summary.defense >= 0.5 ? 'check' : 'alert'} size={14} /> {summary.braced ? 'Braced for impact' : 'Intercept complete'}</h4>
        <dl className="stats mono">
          {!summary.braced && <><dt>Deflected</dt><dd>{summary.deflected} / {summary.total}</dd><dt>Leaked</dt><dd>{summary.leaked}</dd></>}
          <dt>Defense</dt><dd>{pct(summary.defense)}</dd>
          <dt>Raider breach odds</dt><dd>{pct(shift.before)} to {pct(shift.after)}</dd>
          <dt>Wave defense bonus</dt><dd>+{summary.waveBonus.toFixed(2)} rating</dd>
        </dl>
      </section>
    );
  }

  return (
    <div className="packet-defense">
      <p>Exploit packets are falling toward your store. Slide the firewall bar under them: drag or tap on a phone, move the mouse or use the arrow keys on a desktop. {PACKET_TOTAL} packets.</p>
      {playing ? (
        <div className="packet-stage" role="application" tabIndex={0} onKeyDown={onKeyDown}
          aria-label="Packet defense field. Left and right arrow keys move the firewall bar.">
          <PhaserGame kind="packets" bus={bus} frame={frame} heightFor={packetHeight}
            renderer={rendererFor(graphics)} label="Packet defense field." className="packet-wrap" />
        </div>
      ) : (
        <p className="muted">Reduced motion is on, so the action does not start on its own. You can play anyway or brace instead.</p>
      )}
      <p className="mono" aria-live="polite">Deflected {frame.deflected} / Leaked {frame.leaked}</p>
      <div className="actions">
        {!playing && <Button variant="accent" onClick={() => setPlaying(true)}>Play the intercept</Button>}
        <Button onClick={() => finish(summarize(game.current, true))}>Brace for impact ({pct(BRACE_DEFENSE)} defense)</Button>
      </div>
    </div>
  );
}
