import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/util';
import { BRIDGE_DROP, Road, extent } from './road';
import type { Biome, RoadSpec } from './types';
export { BRIDGE_DROP };
/** Cross-section height next to the carriageway, relative to the road edge; shared by mesh building and tyre contact. */
export function edgeLevel(r: RoadSpec) { return r.curb ? .1 : -.24; }
export function edgeProfile(r: RoadSpec, e: number) { if (r.curb) return e < .06 ? .14 * e / .06 : e < r.walk + .25 ? .14 : lerp(.14, .1, clamp((e - r.walk - .25) / .8)); const s = r.shoulder; return e < s ? -.05 * e / Math.max(.1, s) : lerp(-.05, -.24, smooth(s, s + 1.5, e)); }
export const crown = (lat: number) => -.012 * Math.abs(lat);

export class Heights {
  constructor(public road: Road, public b: Biome) { this.reach = b.peaks ? b.flat + b.blend * 4 : b.flat + b.blend; } reach = 0;
  private cc = new Map<string, number[]>(); private ccv = -1;
  cand(x: number, z: number) { if (this.ccv !== this.road.version) { this.cc.clear(); this.ccv = this.road.version; } const i = Math.floor(x / 64), j = Math.floor(z / 64), k = i + ',' + j; let c = this.cc.get(k); if (!c) { c = this.road.gather(i * 64 + 32, j * 64 + 32, 46 + this.reach); this.cc.set(k, c); if (this.cc.size > 600) this.cc.clear(); } return c; }
  /** Natural ground height including embankments, cuttings, river valleys and tunnel hills. `cell` widens the road bed for coarse LODs. */
  at(x: number, z: number, cand?: number[], cell = 4, out?: { e: number; d: number; s: number }): number {
    const b = this.b, R = this.road; let base = b.base(x, z); const n = R.nearest(x, z, cand || this.cand(x, z)); if (out) { out.e = 1e4; out.d = 1e4; out.s = -1; }
    if (!n) return base + (b.peaks ? b.peaks(x, z) : 0); const ad = n.dist; const hw = R.at(R.hw, n.s), E = R.at(R.ext, n.s), ry = R.at(R.y, n.s), e = ad - hw; if (out) { out.e = e; out.d = n.d; out.s = n.s; }
    if (b.peaks) base += b.peaks(x, z) * smooth(b.flat + b.blend * .6, b.flat + b.blend * 4, ad);
    const spec = R.spec(n.s), T = crown(hw) + edgeLevel(spec), side = R.at(R.side, n.s); let near = ry + T; const o = e - E;
    if (b.slope && o > 3) { const up = n.d * side > 0; near += up ? Math.min(o - 3, 90) * b.slope * smooth(3, 14, o) : -Math.min(o - 3, 120) * b.slope * .9 * smooth(4, 16, o); }
    let h = lerp(near, base, smooth(b.flat, b.flat + b.blend, ad)); const tun = R.at(R.tun, n.s), br = R.at(R.brg, n.s);
    if (tun > .5) { const c = ry + 12 + (ad - 10) * .55; if (ad > 10.5) h = Math.max(h, lerp(c, h, smooth(50, 130, ad))); }
    if (br > 0) h -= br * BRIDGE_DROP * (1 - .75 * smooth(40, 260, ad)) * (1 + .12 * Math.sin(x * .05) * Math.sin(z * .06));
    const w = 1 - smooth(.5, 3.6 + Math.max(0, cell - 4) * 1.3, o); if (w > 0) h -= (.6 + cell * .05) * w; if (tun > .5 && ad <= 10.5) h = ry - .7; return h;
  }
}
const N = 32; let index: THREE.BufferAttribute;
function tileIndex() { if (index) return index; const a: number[] = [], V = N + 3; for (let j = 0; j < N + 2; j++) for (let i = 0; i < N + 2; i++) { const p = j * V + i; a.push(p, p + V, p + 1, p + 1, p + V, p + V + 1); } return index = new THREE.BufferAttribute(new Uint16Array(a), 1); }
export interface Tile { key: string; mesh: THREE.Mesh; x: number; z: number; size: number; v: number }
/** Quadtree of terrain tiles with skirts. Tiles are rebuilt when newly generated road crosses them. */
export class Terrain {
  tiles = new Map<string, Tile>(); want: { x: number; z: number; size: number; d: number }[] = []; root = 2048; group = new THREE.Group(); detail = 1;
  constructor(public H: Heights, public mat: THREE.Material) { this.root = H.b.viewScale > 1.5 ? 4096 : 2048; }
  select(cx: number, cz: number, view: number) {
    const w: Terrain['want'] = [], min = 128; const rec = (x: number, z: number, s: number) => { const dx = Math.max(0, Math.abs(cx - x - s / 2) - s / 2), dz = Math.max(0, Math.abs(cz - z - s / 2) - s / 2), d = Math.hypot(dx, dz); if (d > view) return; if (s > min && d < s * .95 * this.detail) { const h = s / 2; rec(x, z, h); rec(x + h, z, h); rec(x, z + h, h); rec(x + h, z + h, h); } else w.push({ x, z, size: s, d }); };
    const R = this.root; for (let i = Math.floor((cx - view) / R); i <= Math.floor((cx + view) / R); i++) for (let j = Math.floor((cz - view) / R); j <= Math.floor((cz + view) / R); j++) rec(i * R, j * R, R); w.sort((a, b) => a.d - b.d); this.want = w;
  }
  key(t: { x: number; z: number; size: number }) { return t.size + ':' + t.x + ':' + t.z; }
  /** Builds missing tiles nearest-first until the time budget is spent; stale tiles stay until their replacements exist. */
  update(deadline: number) {
    let done = true; const R = this.H.road;
    for (const t of this.want) { const k = this.key(t), e = this.tiles.get(k); if (e && (e.v === R.version || !this.stale(e))) { e.v = R.version; continue; } if (performance.now() > deadline) { done = false; break; } this.build(t, k, e); }
    if (done) { const keep = new Set(this.want.map(t => this.key(t))); for (const [k, t] of this.tiles) if (!keep.has(k)) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); this.tiles.delete(k); } }
    return done;
  }
  private stale(t: Tile) { const R = this.H.road; const c = R.gather(t.x + t.size / 2, t.z + t.size / 2, t.size / 2 * 1.42 + this.H.reach); const m = c.length ? Math.max(...c) : -1; return m > (t as any).m; }
  private build(t: { x: number; z: number; size: number }, k: string, old?: Tile) {
    const H = this.H, b = H.b, V = N + 3, st = t.size / N, c = H.road.gather(t.x + t.size / 2, t.z + t.size / 2, t.size / 2 * 1.42 + H.reach); let cand = c; if (t.size > 256) cand = c.filter((q, i) => q % 8 === 0); const W = N + 5, hs = new Float64Array(W * W), es = new Float32Array(W * W); const o = { e: 0, d: 0, s: 0 };
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { hs[j * W + i] = H.at(t.x + (i - 2) * st, t.z + (j - 2) * st, cand, st, o); es[j * W + i] = o.e; }
    const pos = new Float32Array(V * V * 3), nor = new Int8Array(V * V * 4), sp = new Uint8Array(V * V * 4); const hc = t.size / 2; let mn = 1e9, mx = -1e9; const sk = st * 1.2 + 1;
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const p = j * V + i, q = (j + 1) * W + i + 1, edge = i === 0 || j === 0 || i === V - 1 || j === V - 1; const ii = clamp(i - 1, 0, N), jj = clamp(j - 1, 0, N), qq = (jj + 2) * W + ii + 2; const h = hs[qq] - (edge ? sk : 0); void q; pos[p * 3] = ii * st - hc; pos[p * 3 + 1] = h; pos[p * 3 + 2] = jj * st - hc; mn = Math.min(mn, h); mx = Math.max(mx, h);
      const nx = hs[qq - 1] - hs[qq + 1], nz = hs[qq - W] - hs[qq + W], ny = 2 * st, l = Math.hypot(nx, ny, nz); nor[p * 4] = nx / l * 127; nor[p * 4 + 1] = ny / l * 127; nor[p * 4 + 2] = nz / l * 127;
      const wx = t.x + ii * st, wz = t.z + jj * st, e = es[qq]; sp[p * 4] = 255 * clamp(Math.max(b.dirt ? b.dirt(wx, wz) : 0, e < 200 ? .75 * (1 - smooth(1.5, 5, e)) : 0)); const cl = smooth(b.clear * .4, b.clear, e); sp[p * 4 + 1] = 255 * clamp(b.forest(wx, wz) * cl); sp[p * 4 + 2] = 255 * clamp(b.crop(wx, wz) * smooth(8, 12, e)); sp[p * 4 + 3] = 0;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aSplat', new THREE.BufferAttribute(sp, 4, true)); g.setIndex(tileIndex()); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (mn + mx) / 2, 0), Math.hypot(hc * 1.42, (mx - mn) / 2)); g.boundingBox = new THREE.Box3(new THREE.Vector3(-hc, mn, -hc), new THREE.Vector3(hc, mx, hc));
    if (old) { this.group.remove(old.mesh); old.mesh.geometry.dispose(); } const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.castShadow = b.viewScale > 1.5 && t.size <= 512; m.userData.ax = t.x + hc; m.userData.az = t.z + hc; this.group.add(m); const T: Tile = { key: k, mesh: m, x: t.x, z: t.z, size: t.size, v: H.road.version }; (T as any).m = c.length ? c.reduce((a, q) => Math.max(a, q), 0) : -1; this.tiles.set(k, T); this.place(m);
  }
  ox = 0; oz = 0;
  place(m: THREE.Object3D) { m.position.set(m.userData.ax - this.ox, 0, m.userData.az - this.oz); m.updateMatrix(); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; }
  rebase(ox: number, oz: number) { this.ox = ox; this.oz = oz; for (const t of this.tiles.values()) this.place(t.mesh); }
  clear() { for (const t of this.tiles.values()) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); } this.tiles.clear(); }
}
