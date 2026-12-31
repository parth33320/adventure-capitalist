import { useEffect, useRef, useState } from 'react';
import type Phaser from 'phaser';
import type { EventBus, TownFrame } from './EventBus';
import { canvasHeight, layoutMode } from './geometry';

interface Props {
  bus: EventBus;
  frame: TownFrame;
  onTap: (cell: { col: number; row: number }) => void;
  onZoom: (zoom: number) => void;
  label: string;
}

// True when a canvas can be created. Test runners and very old browsers say no, and get a text fallback.
const canDraw = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext && (c.getContext('2d') || c.getContext('webgl')));
  } catch (e) {
    return false;
  }
};

const dprNow = () => Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);

// Hosts the Phaser game. The container has a fixed height derived from its width, so opening a
// panel or the build drawer never shifts the canvas. Phaser is loaded lazily as its own chunk.
export function PhaserGame({ bus, frame, onTap, onZoom, label }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Phaser.Game | null>(null);
  const latest = useRef(frame);
  const ready = useRef(false);
  const [box, setBox] = useState({ w: 320, h: 512 });
  const [supported] = useState(canDraw);
  const [painted, setPainted] = useState(false);
  const cbs = useRef({ onTap, onZoom });
  latest.current = frame;
  cbs.current = { onTap, onZoom };

  // Measure the container, and keep the height a pure function of the width.
  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    const measure = () => {
      const w = Math.max(240, Math.floor(el.clientWidth || 320));
      setBox(prev => (prev.w === w ? prev : { w, h: canvasHeight(layoutMode(w), w) }));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Start the game once.
  useEffect(() => {
    const el = host.current;
    if (!supported || !el) return undefined;
    let dead = false;
    const offs = [
      bus.on('ready', () => { ready.current = true; bus.emit('frame', latest.current); }),
      bus.on('painted', () => setPainted(true)),
      bus.on('tap', c => cbs.current.onTap(c)),
      bus.on('zoom-changed', z => cbs.current.onZoom(z.zoom)),
    ];
    import('./main').then(({ startTownGame }) => {
      if (dead) return;
      const w = Math.max(240, Math.floor(el.clientWidth || 320));
      game.current = startTownGame({ parent: el, bus, width: w, height: canvasHeight(layoutMode(w), w), dpr: dprNow() });
    });
    return () => {
      dead = true;
      offs.forEach(o => o());
      ready.current = false;
      if (game.current) { game.current.destroy(true); game.current = null; }
    };
    // The bus and the callbacks are stable for the life of the panel.
  }, [supported, bus]); // eslint-disable-line

  useEffect(() => {
    if (ready.current) bus.emit('resize', { width: box.w, height: box.h, dpr: dprNow() });
  }, [box, bus]);

  useEffect(() => {
    if (ready.current) bus.emit('frame', frame);
  }, [frame, bus]);

  return (
    <div className="town-wrap" ref={host} style={{ height: box.h }} data-engine="phaser" data-painted={painted ? "yes" : "no"}>
      {!supported && (
        <p className="muted town-fallback" role="status">
          {label} The picture needs canvas support, which this browser does not offer. Every action is still available from the controls below.
        </p>
      )}
    </div>
  );
}
