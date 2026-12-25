import { clamp, hash, lerp, Rng, smooth } from '../core/util';
import type { Biome, SectionType } from './types';
/** How far the ground falls away under a bridge. */
export const BRIDGE_DROP = 9;
export const DS = 2, CH = 48, CLEN = DS * CH;
export interface Plan { i: number; sec: SectionType; k: number; n: number; secId: number; junction: boolean; name: string; s0: number }
/** One endless ribbon. Samples every 2 m; everything is a pure function of (seed, distance), generated ahead and trimmed behind. */
export class Road {
  x: number[] = []; y: number[] = []; z: number[] = []; h: number[] = []; k: number[] = []; hw: number[] = []; ext: number[] = []; tun: number[] = []; brg: number[] = []; side: number[] = [];
  base = 0; plans = new Map<number, Plan>(); private planned = -1; private secId = 0; private last = ''; private st = { mode: 0, left: 60, k: 0, L: 0, t: 0, tr: 0, sign: 1, ext: 1, vy: 0 }; private rng: Rng; private prng: Rng;
  private cells = new Map<string, number[]>(); private seen = new Map<string, number>(); version = 0;
  constructor(public seed: number, public b: Biome, public density = 1) {
    this.rng = new Rng(seed, 11); this.prng = new Rng(seed, 23); this.x.push(0); this.z.push(0); this.y.push(b.base(0, 0)); this.h.push(0); this.k.push(0); this.pushAttr(0); this.index(0);
  }
  get end() { return this.base + this.x.length - 1; } get length() { return this.end * DS; }
  plan(i: number): Plan {
    while (this.planned < i) {
      const pr = this.prng, c = this.b.sections.filter(s => (s.id !== this.last || this.b.sections.length < 2) && (!s.after || s.after.includes(this.last)) && s.w > 0 && (s.min || 0) <= this.planned + 1); // whatever has not been seen for a while becomes steadily more likely, so every kind of place turns up within a few kilometres
      const W = c.map(s => s.w * Math.min(6, .3 + ((this.secId - (this.seen.get(s.id) ?? -2)) / this.b.sections.length) ** 1.7)); let t = pr.next() * W.reduce((a, w) => a + w, 0); let sec = c[0]; if (this.secId) for (const [q, s] of c.entries()) { t -= W[q]; if (t <= 0) { sec = s; break; } }
      const n = pr.int(sec.len[0], sec.len[1]); const id = this.secId++; const name = sec.name ? this.b.names(new Rng(this.seed, id, 5)) : ''; let since = 2; const s0 = this.planned + 1;
      for (let k = 0; k < n; k++) { let j = false; if (sec.junction && k > 0 && k < n - 1 && since >= 2) { j = pr.chance(sec.junction * this.density); } since = j ? 0 : since + 1; this.plans.set(++this.planned, { i: this.planned, sec, k, n, secId: id, junction: j, name, s0 }); }
      this.last = sec.id; this.seen.set(sec.id, id);
    } return this.plans.get(i);
  }
  private pushAttr(i: number) {
    const s = i * DS, c = Math.floor(s / CLEN), p = this.plan(Math.max(0, c)), a = p.sec, r = a.road; const u = s - c * CLEN; const nb = (f: (t: SectionType) => number) => { let v = f(a); if (u < 24 && c > 0) v = lerp((f(this.plan(c - 1).sec) + v) / 2, v, smooth(0, 24, u)); if (u > CLEN - 24) v = lerp(v, (f(this.plan(c + 1).sec) + v) / 2, smooth(CLEN - 24, CLEN, u)); return v; };
    this.hw.push(nb(t => t.road.hw)); this.ext.push(nb(t => extent(t.road))); this.tun.push(a.tunnel ? 1 : 0);
    let br = 0; if (a.bridge) { const L = p.n * CLEN, q = p.k * CLEN + u; br = smooth(20, 48, q) * smooth(20, 48, L - q); } this.brg.push(br); this.side.push(Math.sin(s * .0021 + this.seed % 7) > 0 ? 1 : -1); void r;
  }
  private straightAhead(s: number, L: number) { for (let c = Math.floor(s / CLEN); c <= Math.floor((s + L) / CLEN); c++) { const p = this.plan(c); if (p.junction || p.sec.bridge) return true; } return false; }
  extend(toS: number) {
    const st = this.st, r = this.rng; let grew = false;
    while (this.length < toS) {
      const n = this.x.length - 1, s = this.length, T = this.plan(Math.floor(s / CLEN)).sec.turn; let k = 0;
      if (st.mode === 0) { st.left -= DS; if (st.left <= 0) {
        const ang = r.range(T.ang[0], T.ang[1]) * Math.PI / 180, R = r.range(T.r[0], T.r[1]); const tr = clamp(R * .45, 9, 60), L = R * ang + tr; if (this.straightAhead(s, L + 16)) st.left = 12; else {
          const h = this.h[n], mx = T.max * Math.PI / 180; let sg = h + ang > mx ? -1 : h - ang < -mx ? 1 : r.next() < .5 + .3 * (Math.abs(h) < .2 ? st.ext : -Math.sign(h)) ? 1 : -1; if (Math.abs(h) > .8 * mx) { sg = -Math.sign(h); st.ext = Math.sign(h); }
          st.mode = 1; st.L = L; st.t = 0; st.tr = tr; st.k = sg / R; } } }
      if (st.mode === 1) { st.t += DS; k = st.k * Math.min(1, st.t / st.tr, (st.L - st.t) / st.tr); if (st.t >= st.L) { st.mode = 0; st.left = r.range(T.straight[0], T.straight[1]); k = 0; } }
      const h = this.h[n] + k * DS, hm = (h + this.h[n]) / 2, x = this.x[n] + Math.sin(hm) * DS, z = this.z[n] - Math.cos(hm) * DS; const b = this.b, i = this.end + 1;
      const p = this.plan(Math.floor(i * DS / CLEN)); const ty = b.base(x, z) * b.hill; const flat = p.junction || p.sec.bridge; let want = clamp((ty - this.y[n]) * .012, -b.grade, b.grade); if (flat) want *= .15; st.vy += clamp(want - st.vy, -.0011 * DS, .0011 * DS); // vertical curvature limit keeps crests drivable
      this.x.push(x); this.z.push(z); this.h.push(h); this.k.push(k); this.y.push(this.y[n] + st.vy * DS); this.pushAttr(i); this.index(i); grew = true;
    } if (grew) this.version++; return grew;
  }
  private key(x: number, z: number) { return Math.floor(x / 64) + ',' + Math.floor(z / 64); }
  private index(i: number) { if (i % 4) return; const n = i - this.base, k = this.key(this.x[n], this.z[n]); const a = this.cells.get(k); a ? a.push(i) : this.cells.set(k, [i]); }
  trim(s: number) { const i = Math.floor(s / CLEN) * CH; const d = i - this.base; if (d < CH * 4) return; for (const a of [this.x, this.y, this.z, this.h, this.k, this.hw, this.ext, this.tun, this.brg, this.side]) a.splice(0, d); this.base = i; for (const [k, a] of this.cells) { const f = a.filter(q => q >= i); f.length ? this.cells.set(k, f) : this.cells.delete(k); } for (const k of this.plans.keys()) if (k < i / CH - 4) this.plans.delete(k); }
  at(a: number[], s: number) { const f = clamp(s / DS - this.base, 0, a.length - 1.001), i = Math.floor(f); return lerp(a[i], a[i + 1], f - i); }
  /** World position at (distance, lateral offset, up). Lateral is positive to the right of travel. */
  pos(s: number, lat = 0, up = 0) { const f = clamp(s / DS - this.base, 0, this.x.length - 1.001), i = Math.floor(f), t = f - i, h = lerp(this.h[i], this.h[i + 1], t); return { x: lerp(this.x[i], this.x[i + 1], t) + Math.cos(h) * lat, y: lerp(this.y[i], this.y[i + 1], t) + up, z: lerp(this.z[i], this.z[i + 1], t) + Math.sin(h) * lat, h }; }
  slope(s: number) { return (this.at(this.y, s + 2) - this.at(this.y, s - 2)) / 4; }
  /** Samples (every 8 m) whose cell overlaps a square; terrain tiles reuse one list for all of their vertices. */
  gather(x: number, z: number, r: number) { const o: number[] = []; const a = Math.floor((x - r) / 64), b = Math.floor((x + r) / 64), c = Math.floor((z - r) / 64), d = Math.floor((z + r) / 64); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const q = this.cells.get(i + ',' + j); if (q) for (const e of q) o.push(e); } return o; }
  /** Nearest point on the ribbon -> {s, d (signed lateral), dist}. */
  nearest(x: number, z: number, cand: number[]) {
    let bi = -1, bd = 1e18; for (let q = 0; q < cand.length; q++) { const n = cand[q] - this.base; if (n < 0 || n >= this.x.length) continue; const dx = this.x[n] - x, dz = this.z[n] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = n; } } if (bi < 0) return null; return this.refine(x, z, bi);
  }
  refine(x: number, z: number, bi: number) {
    let bd = 1e18, b = bi; for (let n = Math.max(0, bi - 5); n <= Math.min(this.x.length - 1, bi + 5); n++) { const dx = this.x[n] - x, dz = this.z[n] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; b = n; } }
    const h = this.h[b], dx = x - this.x[b], dz = z - this.z[b]; const f = dx * Math.sin(h) - dz * Math.cos(h), d = dx * Math.cos(h) + dz * Math.sin(h); const s = (this.base + b) * DS + clamp(f, -DS, DS); const dist = Math.abs(f) <= DS ? Math.abs(d) : Math.hypot(dx, dz); return { s, d: Math.abs(f) <= DS ? d : Math.sign(d || 1) * dist, dist };
  }
  /** Fast tracking from a known distance (vehicles). */
  track(x: number, z: number, s: number) { let n = clamp(Math.round(s / DS) - this.base, 0, this.x.length - 1); const D = (i: number) => (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; let d = D(n); for (let g = 0; g < 400; g++) { if (n + 1 < this.x.length && D(n + 1) < d) d = D(++n); else if (n > 0 && D(n - 1) < d) d = D(--n); else break; } return this.refine(x, z, n); }
  /** Running lanes on one side of the centre line: how many and how wide, leaving out any kerbside parking. */
  lanes(s: number) { const sp = this.spec(s), hw = Math.max(2.4, this.at(this.hw, s) - (sp.park || 0)), n = Math.max(1, Math.floor(sp.lanes + .01)); return { n, lw: hw / n, sp, hw }; }
  /** Middle of a lane, moving in early where the street ahead is narrower. */
  laneLat(s: number, dir: number, lane: number) { let m = 1e9; for (const a of [0, 26, 52]) { const q = this.lanes(Math.max(0, s + dir * a)); m = Math.min(m, (Math.min(lane, q.n - 1) + .5) * q.lw * (q.n === 1 && q.lw < 2.6 ? 1.12 : 1)); } return dir * m; }
  /** Level of the water under a bridge at arc length s, far below everything elsewhere. */
  water(s: number) { const p = this.plan(Math.max(0, Math.floor(s / CLEN))); return p.sec.bridge ? this.pos((p.s0 + p.n / 2) * CLEN).y - BRIDGE_DROP + 1.3 : -1e9; }
  spec(s: number) { return this.plan(Math.max(0, Math.floor(s / CLEN))).sec.road; }
  seedAt(i: number) { return hash(this.seed, i, 3) * 1e9; }
}
/** Distance from road edge to where natural terrain takes over. */
export const extent = (r: { curb: boolean; walk: number; shoulder: number }) => r.curb ? r.walk + 1.2 : r.shoulder + 1.5;
