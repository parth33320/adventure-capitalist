import { useEffect, useRef, useState } from 'react';
import type Phaser from 'phaser';
import type { EventBus } from './EventBus';
import type { RendererChoice, SceneKind } from './main';

interface Props<F> {
  kind: SceneKind;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  bus: EventBus<any>;
  frame: F;
  // Canvas height from its width. Fixed, so nothing around the canvas moves when panels open.
  heightFor: (width: number) => number;
  renderer: RendererChoice;
  label: string;
  className?: string;
}

// True when a canvas can be created. Test runners and very old browsers say no, and get a text fallback.
const canDraw = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext && c.getContext('2d'));
  } catch (e) {
    return false;
  }
};

const dprNow = () => Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);

// Hosts one Phaser scene. Phaser loads lazily as its own chunk. Changing the renderer restarts the game.
export function PhaserGame<F>({ kind, bus, frame, heightFor, renderer, label, className = '' }: Props<F>) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Phaser.Game | null>(null);
  const latest = useRef(frame);
  const ready = useRef(false);
  const sizeFor = useRef(heightFor);
  const [box, setBox] = useState({ w: 320, h: heightFor(320) });
  const [supported] = useState(canDraw);
  const [painted, setPainted] = useState(false);
  latest.current = frame;
  sizeFor.current = heightFor;

  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    const measure = () => {
      const w = Math.max(240, Math.floor(el.clientWidth || 320));
      setBox(prev => (prev.w === w ? prev : { w, h: sizeFor.current(w) }));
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

  useEffect(() => {
    const el = host.current;
    if (!supported || !el) return undefined;
    let dead = false;
    setPainted(false);
    const offs = [
      bus.on('ready', () => { ready.current = true; bus.emit('frame', latest.current); }),
      bus.on('painted', () => setPainted(true)),
    ];
    import('./main').then(({ startGame }) => {
      if (dead) return;
      const w = Math.max(240, Math.floor(el.clientWidth || 320));
      game.current = startGame({ kind, parent: el, bus, width: w, height: sizeFor.current(w), dpr: dprNow(), renderer });
    });
    return () => {
      dead = true;
      offs.forEach(o => o());
      ready.current = false;
      if (game.current) { game.current.destroy(true); game.current = null; }
    };
  }, [supported, bus, kind, renderer]);

  useEffect(() => {
    if (ready.current) bus.emit('resize', { width: box.w, height: box.h, dpr: dprNow() });
  }, [box, bus]);

  useEffect(() => {
    if (ready.current) bus.emit('frame', frame);
  }, [frame, bus]);

  return (
    <div className={'town-wrap ' + className} ref={host} style={{ height: box.h }}
      data-engine="phaser" data-renderer={renderer} data-painted={painted ? 'yes' : 'no'}>
      {!supported && (
        <p className="muted town-fallback" role="status">
          {label} The picture needs canvas support, which this browser does not offer. Every action is still available from the controls below.
        </p>
      )}
    </div>
  );
}
