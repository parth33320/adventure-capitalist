import React, { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { zoneFor, nextZone, layoutTiles, threatLevel, ZONES } from '../../engine/territory';
import { getSecurityCoverage } from '../../redux/reducers/features';
import './CommandSheet.css';

const W = 640;
const H = 130;
const TILE = 26;

// Top-down territory strip. Fixed height, so it never shifts the stage. Text caption carries every fact.
export function TerritoryMap() {
  const canvas = useRef(null);
  const features = useSelector(s => s.features);
  const shieldUntil = useSelector(s => s.empire.shieldUntil);
  const ids = Object.keys(features.mounted);
  const zone = zoneFor(ids.length);
  const next = nextZone(ids.length);
  const shielded = shieldUntil > Date.now();
  const threat = threatLevel(getSecurityCoverage(features), shielded);

  useEffect(() => {
    const ctx = canvas.current && canvas.current.getContext && canvas.current.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    // Zone bands: every unlocked zone gets a lane, locked lanes are hatched.
    ZONES.forEach((z, i) => {
      const x = (W / ZONES.length) * i;
      const open = ids.length >= z.min;
      ctx.fillStyle = open ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.35)';
      ctx.fillRect(x, 0, W / ZONES.length, H);
      ctx.strokeStyle = '#30363D';
      ctx.strokeRect(x, 0, W / ZONES.length, H);
      ctx.fillStyle = open ? z.tile : '#484f58';
      ctx.font = '11px monospace';
      ctx.fillText(open ? z.name.toUpperCase() : `${z.name.toUpperCase()} (LOCKED)`, x + 8, 14);
    });
    layoutTiles(ids, 20).forEach(t => {
      const z = zoneFor(t.row * 20 + t.col + 1);
      ctx.fillStyle = z.tile;
      ctx.fillRect(10 + t.col * (TILE + 4), 26 + t.row * (TILE + 4), TILE, TILE);
      ctx.fillStyle = '#0D1117';
      ctx.fillRect(14 + t.col * (TILE + 4), 30 + t.row * (TILE + 4), TILE - 8, TILE - 8);
    });
    // Threat markers: triangles, count equals threat tier.
    ctx.fillStyle = '#EF4444';
    for (let i = 0; i < threat.tier; i++) {
      ctx.beginPath();
      ctx.moveTo(W - 20 - i * 18, H - 8);
      ctx.lineTo(W - 12 - i * 18, H - 22);
      ctx.lineTo(W - 28 - i * 18, H - 22);
      ctx.closePath();
      ctx.fill();
    }
  }, [ids.length, threat.tier]); // eslint-disable-line

  return (
    <section className="territory" aria-label="Territory map">
      <canvas ref={canvas} width={W} height={H} role="img"
        aria-label={`Territory map, zone ${zone.name}, ${ids.length} features mounted`} />
      <div className="caption mono">
        Zone {zone.name} | {ids.length} mounted | {next ? `${next.name} opens at ${next.min} mounted` : 'All zones open'} | {threat.label}
      </div>
    </section>
  );
}
