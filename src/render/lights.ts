import * as THREE from 'three';
/** Three nested sun cascades. The nearest refreshes every frame; the outer two take turns so the cost stays flat. */
export class Cascades {
  L: THREE.DirectionalLight[] = []; R = [11, 52, 240]; f = 0; size = 2048; on = true; force = true; private q = new THREE.Vector3(); private X = new THREE.Vector3(); private Y = new THREE.Vector3();
  constructor(scene: THREE.Scene) { for (let i = 0; i < 3; i++) { const l = new THREE.DirectionalLight(0xffffff, i ? 0 : 1); if (i) l.color.setRGB(0, 0, 0); l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.bias = [-.0005, -.0006, -.0011][i]; l.shadow.normalBias = [.012, .05, .22][i]; l.shadow.radius = [2.2, 1.7, 1.2][i]; l.shadow.mapSize.set(2048, 2048); scene.add(l, l.target); this.L.push(l); } }
  config(size: number, dist: number, on: boolean) { this.on = on; for (let i = 0; i < 3; i++) { const l = this.L[i]; const s = i === 2 ? Math.max(512, size) : size; if (l.shadow.mapSize.x !== s) { l.shadow.mapSize.set(s, s); l.shadow.map?.dispose(); l.shadow.map = null; } l.castShadow = on; } this.R = [11, Math.max(30, dist * .22), Math.max(60, dist)]; this.force = true; }
  update(cam: THREE.Vector3, fwd: THREE.Vector3, dir: THREE.Vector3, col: THREE.Color) {
    this.f++; this.L[0].color.copy(col); for (let i = 0; i < 3; i++) {
      const l = this.L[i], due = this.force || i === 0 || (i === 1 ? this.f % 2 === 0 : this.f % 6 === 3); if (!due) continue; const R = this.R[i], s = l.shadow.mapSize.x, c = l.shadow.camera as THREE.OrthographicCamera; const D = i === 2 ? 700 : 260;
      const q = this.q.copy(cam).addScaledVector(fwd, i === 0 ? R * .22 : R * .62); this.X.set(0, 1, 0).cross(dir).normalize(); this.Y.crossVectors(dir, this.X); const tx = 2 * R / s; const a = q.dot(this.X), b = q.dot(this.Y); q.addScaledVector(this.X, Math.round(a / tx) * tx - a).addScaledVector(this.Y, Math.round(b / tx) * tx - b);
      l.target.position.copy(q); l.position.copy(q).addScaledVector(dir, D * .6); l.updateMatrixWorld(); l.target.updateMatrixWorld(); if (c.right !== R || c.far !== D) { c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = D; c.updateProjectionMatrix(); } l.shadow.needsUpdate = true;
    } this.force = false;
  }
}
/** Low/high beam cookies: a real dipped pattern with its kink on the kerb side, hot spots and foreground wash. */
export function beamCookie(high: boolean, warm: number) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), d = g.createImageData(S, S); const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (i + .5) / S * 2 - 1, y = 1 - (j + .5) / S * 2; let v = 0; for (const e of [-.035, .035]) { const X = x - e; if (high) { v += .95 * Math.exp(-(X * X * 26 + (y - .03) ** 2 * 60)) + .42 * Math.exp(-(X * X * 4 + (y + .05) ** 2 * 22)); } else { const cut = -.045 + (X > .02 ? Math.min(.07, (X - .02) * .27) : 0); const k = 1 - sm(cut - .012, cut + .022, y); v += k * (.95 * Math.exp(-(X * X * 14 + (y + .085) ** 2 * 130)) + .40 * Math.exp(-(X * X * 3.2 + (y + .15) ** 2 * 20)) + .11 * Math.exp(-(X * X * 1.8 + (y + .42) ** 2 * 6))) + .006; } } const st = .92 + .08 * Math.sin(x * 60 + y * 9) * Math.exp(-y * y * 8); v = Math.min(1, v * .55 * st) * (1 - sm(.82, .99, Math.hypot(x, y))); const o = (j * S + i) * 4; const f = Math.pow(v, 1 / 2.2) * 255; d.data[o] = f; d.data[o + 1] = f * (1 - warm * .10); d.data[o + 2] = f * (1 - warm * .30); d.data[o + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}
