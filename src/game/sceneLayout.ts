// Pure sizes and coordinates for the skirmish and packet scenes. No Phaser import, so React and
// tests can use them without pulling the game chunk into the main bundle.
export const FIELD_W = 300;
export const FIELD_H = 400;
export const LANE_W = FIELD_W / 3;
// Skirmish y runs 0 (your core, bottom) to 100 (rival core, top).
export const worldY = (y: number) => FIELD_H - 20 - y * ((FIELD_H - 40) / 100);
export const laneAt = (wx: number) => Math.min(2, Math.max(0, Math.floor(wx / LANE_W)));
export const skirmishHeight = (w: number) => Math.min(Math.round(w * 1.25), 520);
export const packetHeight = (w: number) => Math.round(Math.min(w, 560) * 0.6);
