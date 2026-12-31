import React, { useEffect, useRef, useState } from 'react';
import { createGame, step, isFinished, score, PACKET_TOTAL, BRACE_DEFENSE } from '../../engine/packets';
import { sfx } from '../../utils/audio';
import { Button } from '../kit/ui';

const reduced = () => typeof window !== 'undefined' && window.matchMedia
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Optional fast action. Move the mouse or use the arrow keys to deflect packets.
export function PacketGame({ onDone }) {
  const canvas = useRef(null);
  const game = useRef(createGame(Date.now() % 100000));
  const paddle = useRef(150);
  const [stats, setStats] = useState({ deflected: 0, leaked: 0 });
  const [skipMotion] = useState(reduced());

  useEffect(() => {
    if (skipMotion) return undefined;
    sfx.raid();
    let raf;
    let last = performance.now();
    const ctx = canvas.current && canvas.current.getContext && canvas.current.getContext('2d');
    const draw = () => {
      const g = game.current;
      ctx.fillStyle = '#0D1117';
      ctx.fillRect(0, 0, g.width, g.height);
      ctx.fillStyle = '#EF4444';
      g.packets.forEach(p => ctx.fillRect(p.x - 4, p.y - 4, 8, 8));
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(paddle.current - g.paddleW / 2, g.height - 12, g.paddleW, 6);
    };
    const loop = now => {
      const dt = Math.min(50, now - last);
      last = now;
      game.current = step(game.current, dt, paddle.current);
      if (ctx) draw();
      setStats({ deflected: game.current.deflected, leaked: game.current.leaked });
      if (isFinished(game.current)) {
        onDone(score(game.current));
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const key = e => {
      if (e.key === 'ArrowLeft') paddle.current = Math.max(0, paddle.current - 24);
      if (e.key === 'ArrowRight') paddle.current = Math.min(300, paddle.current + 24);
    };
    window.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key); };
    // eslint-disable-next-line
  }, []);

  const onMove = e => {
    const rect = canvas.current.getBoundingClientRect();
    paddle.current = ((e.clientX - rect.left) / rect.width) * 300;
  };

  return (
    <div className="packet-game">
      <p>Incoming packet raid. Deflect {PACKET_TOTAL} packets with the blue bar. Mouse or arrow keys.</p>
      {skipMotion
        ? <p className="muted">Reduced motion is on, so the action is skipped. You can brace for impact instead.</p>
        : <canvas ref={canvas} width="300" height="180" onMouseMove={onMove} role="img"
            aria-label="Packet deflection field" className="packet-canvas" />}
      <p className="mono" aria-live="polite">Deflected {stats.deflected} / Leaked {stats.leaked}</p>
      <Button onClick={() => onDone(BRACE_DEFENSE)}>Brace for impact (25% defense)</Button>
    </div>
  );
}
