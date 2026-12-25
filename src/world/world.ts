import * as THREE from 'three';
import { clamp, hash, noise2, Rng, smooth } from '../core/util';
import type { Materials } from '../render/materials';
import { InstSet, Pools } from '../render/pool';
import { Atlas } from '../render/atlas';
import { Chunk, buildChunk, Junction } from './chunk';
import { CLEN, Road } from './road';
import { crown, edgeProfile, Heights, Terrain } from './terrain';
import type { Biome } from './types';
const CELL = 64;
/** Owns the streamed world: road ribbon, terrain quadtree, furnished chunks and vegetation cells, all built inside a per-frame time budget. */
export class World {
  road: Road; H: Heights; terrain: Terrain; pools: Pools; root = new THREE.Group(); chunks = new Map<number, Chunk>(); cells = new Map<string, InstSet>(); ox = 0; oz = 0; view = 900; ahead = 900; behind = 230; tuft: THREE.BufferGeometry; grassK = 1; vegK = 1; density = 1;
  private occ = new Map<string, { i: number; x: number; z: number; r: number }[]>(); private job: { gen: Generator<void>; c: Chunk } | null = null; private cellQ: [number, number, number][] = []; private lastCell = ''; private lastRoadV = -1; gaps = new Map<number, [number, number, number][]>(); private selAt = { x: 1e9, z: 1e9 }; stats = { chunks: 0, cells: 0, tiles: 0 }; /** True while the player drives back the way they came. */ flip = false;
  constructor(public scene: THREE.Scene, public mats: Materials, public atlas: Atlas) { this.pools = new Pools(this.root); scene.add(this.root); const g = new THREE.BufferGeometry(); const p: number[] = [], u: number[] = [], n: number[] = [], ix: number[] = []; for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + .3, c = Math.cos(a) * .55, s = Math.sin(a) * .55, b = p.length / 3; p.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); u.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) n.push(0, 1, 0); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); this.tuft = g; }
  biome: Biome;
  start(b: Biome, seed: number, density: number) { this.clear(); this.biome = b; this.density = density; this.road = new Road(seed, b, density); this.H = new Heights(this.road, b); this.terrain = new Terrain(this.H, this.mats.terrain); this.root.add(this.terrain.group); this.road.extend(this.ahead + 1500); const t = b.terr, u = this.mats.terr; u.uLay.value.set(...t.lay); u.uGrassA.value.setHex(t.a); u.uGrassB.value.setHex(t.b); u.uCrop.value.setHex(t.crop).multiplyScalar(2.6); u.uCropLay.value = t.cropLay; u.uSnowLine.value = b.id === 'alpine' ? 235 : 1e5; }
  clear() { for (const c of this.chunks.values()) { this.root.remove(c.group); c.dispose(); } this.chunks.clear(); this.cells.clear(); this.occ.clear(); this.job = null; this.cellQ = []; this.lastCell = ''; this.gaps.clear(); this.ox = this.oz = 0; this.selAt.x = 1e9; if (this.terrain) { this.terrain.clear(); this.root.remove(this.terrain.group); } this.pools?.clear(); }
  /** Drops everything planted or built but keeps the road, so a density change shows at once. */
  replant() { for (const c of this.chunks.values()) { this.root.remove(c.group); c.dispose(); } this.chunks.clear(); this.cells.clear(); this.occ.clear(); this.gaps.clear(); this.job = null; this.cellQ = []; this.lastCell = ''; this.pools.dirty = true; }
  // --- spatial bookkeeping
  occupy(i: number, x: number, z: number, r: number, dry = false) { const k0 = Math.floor((x - r - 30) / 64), k1 = Math.floor((x + r + 30) / 64), j0 = Math.floor((z - r - 30) / 64), j1 = Math.floor((z + r + 30) / 64); for (let a = k0; a <= k1; a++) for (let b = j0; b <= j1; b++) for (const o of this.occ.get(a + ',' + b) || []) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) return false; if (dry) return true; const k = Math.floor(x / 64) + ',' + Math.floor(z / 64); const a = this.occ.get(k); const e = { i, x, z, r }; a ? a.push(e) : this.occ.set(k, [e]); return true; }
  force(i: number, x: number, z: number, r: number) { const k = Math.floor(x / 64) + ',' + Math.floor(z / 64), a = this.occ.get(k), e = { i, x, z, r }; a ? a.push(e) : this.occ.set(k, [e]); }
  occupyLine(i: number, x: number, z: number, dx: number, dz: number, len: number, r: number) { for (let t = 0; t < len; t += r * 1.6) this.force(i, x + dx * t, z + dz * t, r); }
  blockedGrass(x: number, z: number) { const a = Math.floor(x / 64), b = Math.floor(z / 64); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.occ.get((a + i) + ',' + (b + j)) || []) if ((o.x - x) ** 2 + (o.z - z) ** 2 < o.r * o.r * .8) return true; return false; }
  /** Snowbank openings for driveways. */
  addGap(chunk: number, s: number, side: number, hw: number) { const a = this.gaps.get(chunk) || []; a.push([s, side, hw]); this.gaps.set(chunk, a); }
  gap(_i: number, s: number, side: number) { let k = 1; const c = Math.floor(s / CLEN); for (const i of [c - 1, c, c + 1]) for (const g of this.gaps.get(i) || []) if (g[1] === side) k = Math.min(k, smooth(g[2], g[2] + 2.5, Math.abs(s - g[0]))); return k; }
  /** Ground height for placement and tyres: road, kerbs and verges are exact; beyond them, terrain. */
  groundY(x: number, z: number, hint?: number) {
    const R = this.road, n = hint !== undefined ? R.track(x, z, hint) : R.nearest(x, z, this.H.cand(x, z)); if (!n) return this.H.at(x, z); const hw = R.at(R.hw, n.s), E = R.at(R.ext, n.s), e = n.dist - hw; if (e > E + 5) return this.H.at(x, z); const y = R.at(R.y, n.s); if (e <= 0) return y + crown(n.d); const sp = R.spec(n.s); if (R.at(R.tun, n.s) > .5 || R.at(R.brg, n.s) > 0) return y + .14 * smooth(0, .06, e); let p = edgeProfile(sp, e); const J = this.junctionAt(n.s); if (J && Math.abs(J.s - n.s) < J.hw + 3) p *= .08; return y + crown(hw) + p;
  }
  junctionAt(s: number): Junction | null { const c = this.chunks.get(Math.floor(s / CLEN)); return c?.junction || null; }
  // --- streaming
  /** Returns 0..1 completeness of what should be visible from (x,z) at road distance s. */
  update(x: number, z: number, s: number, fx: number, fz: number, budget: number) {
    const t0 = performance.now(), dl = t0 + budget, R = this.road; if (Math.abs(x - this.ox) > 1500 || Math.abs(z - this.oz) > 1500) this.rebase(Math.round(x / 2048) * 2048, Math.round(z / 2048) * 2048);
    if (R.length < s + this.ahead + 1200) R.extend(s + this.ahead + 1600); if (s - R.base * 2 > 90000) R.trim(s - 60000);
    const fw = this.flip ? this.behind : this.ahead, bk = this.flip ? this.ahead : this.behind; const c0 = Math.max(Math.ceil(R.base / 48), Math.floor((s - bk) / CLEN)), c1 = Math.floor((s + fw) / CLEN), cs = Math.floor(s / CLEN); let missing = 0;
    for (const [i, c] of this.chunks) if (i < c0 - 1 || i > c1 + 2) { this.root.remove(c.group); c.dispose(); this.chunks.delete(i); this.gaps.delete(i); this.pools.dirty = true; for (const [k, a] of this.occ) { const f = a.filter(o => o.i !== i); f.length ? this.occ.set(k, f) : this.occ.delete(k); } }
    if (Math.hypot(x - this.selAt.x, z - this.selAt.z) > 24 || this.lastRoadV !== R.version) { this.terrain.select(x, z, this.view * this.biome.viewScale); this.selAt = { x, z }; this.lastRoadV = R.version; }
    const order: number[] = []; const up = () => { for (let i = cs; i <= c1; i++) order.push(i); }, dn = () => { for (let i = cs - 1; i >= c0; i--) order.push(i); }; if (this.flip) { order.push(cs); dn(); up(); } else { up(); dn(); } const need = order.filter(i => !this.chunks.has(i) && this.job?.c.i !== i); missing = need.length + (this.job ? .8 : 0); let first = true;
    while (performance.now() < dl || first) { first = false; if (!this.job) { const i = need.shift(); if (i === undefined) break; const c = new Chunk(i, R.plan(i)); this.job = { c, gen: buildChunk(this, c) }; } const r = this.job.gen.next(); if (r.done) { const c = this.job.c; c.group.userData = { ax: c.ax, az: c.az }; this.place(c.group); this.root.add(c.group); this.chunks.set(c.i, c); this.pools.dirty = true; this.job = null; } }
    const tOk = this.terrain.update(performance.now() + Math.max(1, (dl - performance.now()) * .7 + 1)); this.vegCells(x, z, dl);
    this.pools.update(this.sets(), x, z, fx, fz, this.ox, this.oz, this.view); this.stats.chunks = this.chunks.size; this.stats.cells = this.cells.size; this.stats.tiles = this.terrain.tiles.size;
    const total = c1 - c0 + 1 + this.terrain.want.length * .2 + 30; const left = missing + (tOk ? 0 : this.terrain.want.filter(t => !this.terrain.tiles.has(this.terrain.key(t))).length * .2) + Math.min(30, this.cellQ.length * .15); return clamp(1 - left / total);
  }
  get busy() { return !!this.job || this.cellQ.length > 0; }
  *sets(): Iterable<InstSet> { for (const c of this.chunks.values()) yield c.set; yield* this.cells.values(); }
  private vegCells(x: number, z: number, dl: number) {
    const R = Math.min(this.view, 200 + 420 * this.vegK), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), k = cx + ',' + cz; if (k !== this.lastCell) { this.lastCell = k; const n = Math.ceil(R / CELL); this.cellQ = []; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const d = Math.hypot(i, j) * CELL; if (d < R && !this.cells.has((cx + i) + ',' + (cz + j))) this.cellQ.push([cx + i, cz + j, d]); } this.cellQ.sort((a, b) => a[2] - b[2]); for (const [q, c] of this.cells) if (Math.hypot(c.x - x, c.z - z) > R + 140) { this.cells.delete(q); this.pools.dirty = true; } }
    let n = 0; while (this.cellQ.length && (n++ < 1 || performance.now() < dl)) { const [i, j] = this.cellQ[0]; const cand = this.H.cand((i + .5) * CELL, (j + .5) * CELL); /* wait for the chunks here so buildings claim their plots first */ if (cand.length) { const a = Math.floor(Math.min(...cand) * 2 / CLEN), b = Math.floor(Math.max(...cand) * 2 / CLEN); let ok = true; for (let q = a; q <= b; q++) if (!this.chunks.has(q) && q * CLEN < this.road.length && q >= this.minChunk() && q <= this.maxChunk()) ok = false; if (!ok) { this.cellQ.push(this.cellQ.shift()); if (n > 6) break; continue; } } this.cellQ.shift(); this.fillCell(i, j); }
  }
  private minChunk() { return Math.min(...this.chunks.keys()); } private maxChunk() { return Math.max(...this.chunks.keys()); }
  private fillCell(i: number, j: number) {
    const b = this.biome, set = new InstSet((i + .5) * CELL, (j + .5) * CELL, CELL * .8), r = new Rng(this.road.seed, i, j, 31), n = Math.floor(b.treeDensity * 46); const o = { e: 0, d: 0, s: 0 }, tot = b.trees.reduce((a, t) => a + t[1], 0); const cand = this.H.cand(set.x, set.z);
    const put = (n2: number, list: [string, number][], tt: number, prob: (x: number, z: number) => number, clear: number, sc: [number, number]) => { for (let q = 0; q < n2; q++) { const x = (i + r.next()) * CELL, z = (j + r.next()) * CELL, u = r.next(), t0 = r.next() * tt, s = r.range(...sc), ry = r.next() * 6.28, sd = r.next(), c = r.next(), c2 = r.next(); if (u > prob(x, z)) continue; const y = this.H.at(x, z, cand, 4, o); if (o.e < clear * (.7 + c * .6)) continue; if (o.s >= 0 && this.road.at(this.road.brg, o.s) > 0 && Math.abs(o.d) < 400 && o.e < 400) { if (this.H.at(x, z, cand) < this.road.at(this.road.y, o.s) - 6) continue; } if (o.s >= 0 && o.e < 420 && y < this.road.water(o.s) + (o.e < 60 ? 2.5 : .5)) continue; if (o.s >= 0 && this.road.at(this.road.tun, o.s) > .5 && o.e < 16) continue; if (this.blockedGrass(x, z)) continue; let t = t0, k = 0; while (k < list.length - 1 && (t -= list[k][1]) > 0) k++; const v = .82 + c * .34; set.add(list[k][0], [x, y - .08, z, ry, s, s * (.88 + c2 * .24), s, sd, 0, v * (1 + (c2 - .5) * .16), v, v * (1 - (c2 - .5) * .12)]); } };
    put(n, b.trees, tot, (x, z) => { const f = b.forest(x, z), c = b.crop(x, z); return f > .02 ? f * f : c > .4 ? 0 : b.fieldTrees; }, b.clear, [.72, 1.25]); if (b.under) put(Math.floor(n * .9), b.under, b.under.reduce((a, t) => a + t[1], 0), (x, z) => .15 + b.forest(x, z) * .7 - b.crop(x, z), b.clear * .55, [.6, 1.3]); this.cells.set(i + ',' + j, set); this.pools.dirty = true;
  }
  place(m: THREE.Object3D) { m.position.set(m.userData.ax - this.ox, 0, m.userData.az - this.oz); m.updateMatrixWorld(true); }
  onRebase: (dx: number, dz: number) => void = () => { };
  rebase(ox: number, oz: number) { const dx = ox - this.ox, dz = oz - this.oz; this.ox = ox; this.oz = oz; this.terrain.rebase(ox, oz); for (const c of this.chunks.values()) this.place(c.group); this.pools.dirty = true; this.onRebase(dx, dz); }
}
export { hash, noise2 };
