import Phaser from 'phaser';

// Reusable labels that stay crisp in both renderers. Each label is rasterized at device pixels
// (CSS size times DPR) with resolution 1, then scaled down by the camera zoom. That gives the same
// on-screen size under WebGL and Canvas, which treat a Text resolution above 1 differently.
export class TextPool {
  private pool: Phaser.GameObjects.Text[] = [];
  private used = 0;

  constructor(private scene: Phaser.Scene, private depth = 3) {}

  begin() { this.used = 0; }

  // size is in CSS pixels. camZoom is the camera zoom (device pixels per world unit).
  label(s: string, x: number, y: number, color: string, size: number, camZoom: number, dpr: number, ox = 0, oy = 0) {
    let t = this.pool[this.used];
    if (!t) {
      t = this.scene.add.text(0, 0, '', { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '10px' }).setDepth(this.depth);
      t.setResolution(1);
      this.pool.push(t);
    }
    this.used += 1;
    const px = Math.max(6, Math.round(size * dpr));
    if (t.style.fontSize !== `${px}px`) t.setFontSize(px);
    t.setVisible(true).setText(s).setColor(color).setOrigin(ox, oy).setPosition(x, y).setScale(1 / camZoom);
    return t;
  }

  end() {
    for (let i = this.used; i < this.pool.length; i++) this.pool[i].setVisible(false);
  }
}
