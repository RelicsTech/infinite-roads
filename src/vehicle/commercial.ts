import * as THREE from 'three';
import { clamp, lerp } from '../core/util';
import { Geo, K, Mat, signQuad } from '../render/geo';
import { L } from '../render/textures';
import { buildBody, mergeCar } from './body';
import { AMBER, BK, CR, DARK, DC, GB, GL, GLOW, HEAD, LENS, PA, RED, REV, SEAM, mirror } from './shapes';
import type { V3 } from './skin';
import { VAN } from './specs';
import { wheel } from './wheel';
/** Large bodies for traffic: a rounded plan outline swept upwards, with a raked nose and a crowned roof. */
interface Box { w: number; zf: number; zr: number; y0: number; y1: number; rc: number; rb: number; rr: number; rake: number; rakeY: number; bow: number; tum: number }
class Shell {
  tf: number; ts: number; P: number;
  constructor(public b: Box) { const a = Math.PI / 2; this.tf = b.w - b.rc; this.ts = this.tf + a * b.rc; this.P = this.ts + (b.zr - b.zf - b.rc - b.rb) + a * b.rb + b.w - b.rb; }
  /** Arc position on the flank for a given z. */
  z(z: number) { return this.ts + z - this.b.zf - this.b.rc; }
  at(t: number, y: number, off = 0): V3 {
    const b = this.b, a = Math.PI / 2, sl = b.zr - b.zf - b.rc - b.rb; let x: number, z: number, nx: number, nz: number; const q = t - this.ts - sl;
    if (t < this.tf) { x = t; z = b.zf; nx = 0; nz = -1; } else if (t < this.ts) { const k = (t - this.tf) / b.rc; x = b.w - b.rc + Math.sin(k) * b.rc; z = b.zf + b.rc - Math.cos(k) * b.rc; nx = Math.sin(k); nz = -Math.cos(k); } else if (q < 0) { x = b.w; z = b.zf + b.rc + t - this.ts; nx = 1; nz = 0; } else if (q < a * b.rb) { const k = q / b.rb; x = b.w - b.rb + Math.cos(k) * b.rb; z = b.zr - b.rb + Math.sin(k) * b.rb; nx = Math.cos(k); nz = Math.sin(k); } else { x = Math.max(0, b.w - b.rb - (q - a * b.rb)); z = b.zr; nx = 0; nz = 1; }
    const up = clamp((y - b.rakeY) / (b.y1 - b.rakeY)), front = clamp((b.zf + 1.2 - z) / 1.2); const e = clamp((y - b.y1 + b.rr) / b.rr), round = b.rr * (1 - Math.sqrt(Math.max(0, 1 - e * e))), ins = -off + b.tum * up + round; x -= nx * ins; z -= nz * ins; z += front * (b.rake * up ** 1.25 + b.bow * (x / b.w) ** 2); return [Math.max(0, x), y, z];
  }
  body(g: Geo, m: Mat, hi: boolean) {
    const T: number[] = [], add = (a: number, b: number, n: number) => { for (let i = 0; i < n; i++) T.push(lerp(a, b, i / n)); }, a = Math.PI / 2, b = this.b, e0 = this.P - (b.w - b.rb), e1 = e0 - a * b.rb; add(0, this.tf, hi ? 4 : 2); add(this.tf, this.ts, hi ? 7 : 3); add(this.ts, e1, hi ? 10 : 4); add(e1, e0, hi ? 6 : 2); add(e0, this.P, 2); T.push(this.P); const Y = [b.y0, lerp(b.y0, b.y1, .35), lerp(b.y0, b.y1, .7), b.y1 - b.rr]; for (let i = 1, n = hi ? 5 : 2; i <= n; i++) Y.push(b.y1 - b.rr + Math.sin(i / n * a) * b.rr);
    g.grid(T.length - 1, Y.length - 1, (u, v) => this.at(T[Math.round(u * (T.length - 1))], Y[Math.round(v * (Y.length - 1))]), m, true, () => [0, 0]); g.grid(T.length - 1, 2, (u, v) => { const p = this.at(T[Math.round(u * (T.length - 1))], b.y1); return [p[0] * (1 - v), p[1] + .05 * (1 - (1 - v) ** 2), lerp(p[2], clamp(p[2], b.zf + .7, b.zr - .5), v)]; }, m, true, () => [0, 0]); g.grid(T.length - 1, 1, (u, v) => { const p = this.at(T[Math.round(u * (T.length - 1))], b.y0); return [p[0] * (1 - v), p[1], p[2]]; }, DARK, false, () => [0, 0]);
  }
  /** A panel lying on the surface between two arc positions and two heights. */
  patch(g: Geo, t0: number, t1: number, y0: number, y1: number, m: Mat, off = .006, nu = 0, nv = 0) { const n = nu || Math.max(1, Math.min(14, Math.ceil(Math.abs(t1 - t0) / .16))); g.grid(n, nv || Math.max(1, Math.ceil((y1 - y0) / .4)), (u, v) => this.at(lerp(t0, t1, u), lerp(y0, y1, v), off), m, true, () => [0, 0]); }
  frame(g: Geo, t0: number, t1: number, y0: number, y1: number, w: number, m: Mat, off = .010) { this.patch(g, t0, t1, y0, y0 + w, m, off); this.patch(g, t0, t1, y1 - w, y1, m, off); this.patch(g, t0, t0 + w, y0, y1, m, off); this.patch(g, t1 - w, t1, y0, y1, m, off); }
}
const GREY: Mat = { l: L.plastic, c: [.055, .056, .06] }, WHITE: Mat = { l: L.paint, c: [.72, .72, .70], k: K.paint }, ALU: Mat = { l: L.paint, c: [.46, .47, .48], k: K.paint }, WARM: Mat = { l: L.paint, c: [1.5, 1.35, 1.1], k: K.lamp, f: 2 };
function arches(g: Geo, S: Shell, zs: number[], r: number, off: number) { for (const z of zs) { const n = 14, R = r * 1.20; g.grid(n, 1, (u, v) => { const a = u * Math.PI, k = v ? 1 : 0, y = Math.max(S.b.y0, r + Math.sin(a) * R * k); return S.at(S.z(z - Math.cos(a) * R * (k || .02)), y, off); }, DARK, true, () => [0, 0]); g.grid(n, 1, (u, v) => { const a = u * Math.PI, q = R + v * .05; return S.at(S.z(z - Math.cos(a) * q), Math.max(S.b.y0, r + Math.sin(a) * q), off + .012); }, BK, true, () => [0, 0]); } }
function bus(g: Geo, q: number, plate: number[]) {
  const hi = q > .4, S = new Shell({ w: 1.265, zf: -6, zr: 6, y0: .32, y1: 3.02, rc: .34, rb: .22, rr: .20, rake: .16, rakeY: .95, bow: .10, tum: .035 }), r = .48, ax = [-3.4, 2.9]; const z = (v: number) => S.z(v);
  mirror(g, h => {
    S.body(h, PA, hi); S.patch(h, 0, S.ts + .06, 1.02, 2.46, GL, .006, hi ? 14 : 6, 4); S.patch(h, 0, S.ts - .22, 2.50, 2.80, GB, .007); S.patch(h, S.ts + .10, z(5.62), 1.22, 2.46, GL, .006, 12, 3);
    for (let i = 0; i <= 7; i++) { const zz = lerp(-5.52, 5.62, i / 7); S.patch(h, z(zz) - .035, z(zz) + .035, 1.22, 2.46, GB, .012); if (hi && i < 7) S.patch(h, z(zz + .1), z(zz + 1.48), 2.06, 2.075, GB, .012); } S.patch(h, z(-5.6), z(5.7), 2.46, 2.52, BK, .012); S.patch(h, z(-5.6), z(5.7), 1.17, 1.22, BK, .012);
    S.patch(h, z(-5.5), z(5.6), .34, .40, GREY, .010); S.patch(h, 0, S.ts, .32, .50, GREY, .014); if (hi) for (const v of [-4.4, -2.2, -.9, .4, 1.7, 4.1]) S.patch(h, z(v), z(v) + .010, .42, 1.16, SEAM, .004); arches(h, S, ax, r, .010);
    // lamps
    S.patch(h, .62, S.ts - .10, .60, .82, { ...GL }, .010, 6); S.patch(h, .68, .88, .64, .78, HEAD, .020); S.patch(h, .92, 1.08, .64, .78, HEAD, .020); S.patch(h, 1.12, S.ts - .13, .64, .78, AMBER, .018); const P = S.P, e = P - S.b.w; for (const [a, b, m] of [[.55, .78, RED], [.80, .96, AMBER], [.98, 1.08, REV], [1.10, 1.32, GLOW]] as [number, number, Mat][]) S.patch(h, e - .02, e + .13, a, b, m, .014, 2);
    S.patch(h, e + .32, P, 1.62, 2.44, GL, .006, 4); S.patch(h, e + .24, P, .62, 1.40, GREY, .006, 2); if (hi) for (let i = 0; i < 7; i++) S.patch(h, e + .30, P, .70 + i * .095, .73 + i * .095, BK, .016, 1);
    h.tube([[1.18, 2.60, -5.78], [1.40, 2.62, -6.12], [1.46, 2.36, -6.16]], .022, 6, BK); h.rbox(1.46, 1.86, -6.16, .20, .46, .10, .03, BK, 1); if (hi) for (let i = 0; i < 6; i++) { const a = S.at(z(-4.7 + i * 1.7), 2.40, -.25); h.box(a[0], a[1], a[2], .06, .03, 1.1, WARM); }
  });
  for (const v of [-4.85, .1, 4.3]) { const w = v < -4 ? .5 : .62; for (const e of [-1, 1]) { const a = z(v + (e < 0 ? -w : .02)), b2 = z(v + (e < 0 ? -.02 : w)); S.patch(g, a, b2, .42, 2.48, GL, .016, 2, 3); S.frame(g, a, b2, .42, 2.48, .035, BK, .022); } } { const M = new Geo(); mirror(M, h => S.patch(h, 0, .72, 2.54, 2.76, { l: L.paint, c: [1.6, .75, .12], k: K.always, f: 2 }, .013, 3)); g.add(M); }
  if (hi) for (const e of [-1, 1]) { const a = S.at(.30, 1.04, .03), b = S.at(.95, 1.62, .03); g.tube([[e * a[0] - .25, a[1], a[2]], [e * b[0] * .55, b[1], b[2]]], .011, 5, BK); } g.rbox(0, 3.02, 1.6, 1.7, .20, 2.6, .08, WHITE, 2); if (hi) g.rbox(0, 3.02, -2.6, 1.5, .16, 1.6, .07, WHITE, 2); signQuad(g, 0, .44, 6.012, .52, .11, plate); g.push().tr(0, 0, -6.03).ry(Math.PI); signQuad(g, 0, .36, 0, .52, .11, plate); g.pop(); return { w: 1.265, r, ax };
}
function truck(g: Geo, q: number, plate: number[]) {
  const hi = q > .4, r = .51, ax = [-6.6, -3.0, 4.4, 5.6, 6.8], S = new Shell({ w: 1.25, zf: -8, zr: -5.72, y0: .62, y1: 3.42, rc: .36, rb: .12, rr: .22, rake: .26, rakeY: 1.55, bow: .12, tum: .05 }), z = (v: number) => S.z(v), T = new Shell({ w: 1.275, zf: -4.1, zr: 8.05, y0: 1.02, y1: 3.80, rc: .07, rb: .04, rr: .05, rake: 0, rakeY: 1, bow: 0, tum: 0 });
  mirror(g, h => {
    S.body(h, PA, hi); S.patch(h, 0, S.ts - .02, 1.98, 2.92, GL, .006, hi ? 12 : 5, 4); S.patch(h, 0, S.ts - .05, 1.92, 1.98, BK, .012); S.patch(h, S.ts + .16, z(-6.42), 1.98, 2.86, GL, .006, 3, 3); S.frame(h, S.ts + .13, z(-6.40), 1.95, 2.89, .035, BK, .010);
    // visor, grille, corner deflectors, bumper with lamps
    h.grid(8, 1, (u, v) => { const p = S.at(u * (S.ts - .1), 3.02, .02 + v * .22); return [p[0], p[1] - v * .10, p[2]]; }, GB, false); h.grid(8, 1, (u, v) => { const p = S.at(u * (S.ts - .1), 3.02, .02 + v * .22); return [p[0], p[1] - v * .10, p[2]]; }, GB, true); S.patch(h, 0, .80, 1.06, 1.84, GB, .008, 4); if (hi) for (let i = 0; i < 6; i++) S.patch(h, 0, .78, 1.10 + i * .122, 1.15 + i * .122, i ? DC : CR, .022, 3); S.patch(h, S.tf + .12, S.ts - .06, .98, 1.86, GREY, .010, 4);
    S.patch(h, 0, S.ts + .10, .36, .98, { ...GREY }, .05, 10); for (const y of [.36, .98]) h.grid(10, 1, (u, v) => S.at(u * (S.ts + .1), y, .05 * (1 - v)), GREY, y > .5); S.patch(h, .70, S.ts - .10, .60, .86, GL, .058, 6); S.patch(h, .75, .93, .65, .81, HEAD, .066); S.patch(h, .97, 1.13, .65, .81, LENS, .066); S.patch(h, 1.17, S.ts - .13, .65, .81, AMBER, .064); S.patch(h, .72, .92, .42, .51, LENS, .056); S.patch(h, 0, .60, .42, .60, GB, .056);
    S.patch(h, S.ts + .10, S.ts + .112, 1.10, 1.96, SEAM, .004); S.patch(h, z(-6.34), z(-6.328), 1.10, 2.92, SEAM, .004); S.patch(h, z(-6.62), z(-6.44), 1.72, 1.77, BK, .014); arches(h, S, [-6.6], r, .012);
    h.tube([[1.16, 2.86, -7.35], [1.42, 2.88, -7.62], [1.44, 2.6, -7.66]], .022, 6, BK); h.rbox(1.44, 1.95, -7.66, .20, .82, .13, .035, BK, 1); for (const y of [.42, .72]) h.box(1.14, y, -6.95 + (y > .5 ? .06 : 0), .22, .04, .42, BK);
    // roof deflector
    h.grid(5, 5, (u, v) => { const k = v; return [u * lerp(.92, 1.10, k), 3.40 + .42 * Math.sin(k * Math.PI / 2) - .04 * u * u, lerp(-7.05, -5.85, k)]; }, PA, true); h.grid(5, 1, (u, v) => { const k = u; return [lerp(.92, 1.10, k), lerp(3.30, 3.36 + .42 * Math.sin(k * Math.PI / 2), v), lerp(-7.05, -5.85, k)]; }, PA, true);
    // chassis, tank, skirts, trailer
    h.box(.42, .78, .8, .10, .24, 13.4, DARK); h.push().tr(.98, .72, -5.05).rx(Math.PI / 2); h.lathe([[.0005, 0], [.30, .01], [.30, 1.15], [.0005, 1.16]], hi ? 18 : 10, ALU); h.pop(); h.grid(6, 1, (u, v) => { const a = u * Math.PI, R = r * 1.14; return [v ? 1.25 : .72, r + Math.sin(a) * R + .02, -3.0 - Math.cos(a) * R]; }, BK, false); h.grid(6, 1, (u, v) => { const a = u * Math.PI, R = r * 1.14; return [v ? 1.25 : .72, r + Math.sin(a) * R + .02, -3.0 - Math.cos(a) * R]; }, BK, true);
    T.body(h, WHITE, false); const tz = (v: number) => T.z(v); T.patch(h, tz(-3.95), tz(7.95), 1.02, 1.16, ALU, .012); T.patch(h, tz(-3.95), tz(7.95), 3.62, 3.79, ALU, .010); T.patch(h, tz(-3.9), tz(7.9), 1.75, 2.35, PA, .004); if (hi) for (let i = 0; i <= 12; i++) { const v = lerp(-3.9, 7.9, i / 12); T.patch(h, tz(v) - .02, tz(v) + .02, 1.05, 3.65, i % 6 ? { ...WHITE, c: [.58, .58, .57] } : ALU, .012); } for (let i = 0; i < 6; i++) T.patch(h, tz(-3.2 + i * 2), tz(-3.05 + i * 2), 1.06, 1.11, { l: L.paint, c: [1.1, .5, .06], k: K.retro }, .018);
    h.quad([1.22, .46, 3.4], [1.22, .46, -1.9], [1.22, .98, -1.9], [1.22, .98, 3.4], GREY); h.quad([1.22, .46, -1.9], [1.22, .46, 3.4], [1.22, .98, 3.4], [1.22, .98, -1.9], GREY); h.box(.9, .30, 7.45, .62, .52, .02, BK);
    const zr = 8.055; h.quad([.02, 1.18, zr], [1.20, 1.18, zr], [1.20, 3.62, zr], [.02, 3.62, zr], { ...WHITE, c: [.62, .62, .61] }); h.quad([0, 1.16, zr + .002], [.014, 1.16, zr + .002], [.014, 3.64, zr + .002], [0, 3.64, zr + .002], SEAM); if (hi) { for (const x of [.22, .92]) { h.box(x, 1.20, zr + .02, .035, 2.40, .035, ALU); h.box(x, 1.50, zr + .035, .05, .05, .16, ALU); } for (const y of [1.5, 2.4, 3.3]) h.box(1.20, y, zr + .01, .10, .06, .03, ALU); }
    h.rbox(.0, .60, 8.0, 2.40, .15, .09, .02, GREY, 1); h.rbox(1.0, .78, 8.03, .34, .17, .06, .015, RED, 1); h.rbox(1.0, .80, 8.045, .12, .12, .06, .015, GLOW, 1); h.rbox(.78, .78, 8.035, .10, .17, .06, .015, AMBER, 1); h.quad([.30, .985, 8.066], [1.2, .985, 8.066], [1.2, 1.06, 8.066], [.30, 1.06, 8.066], { l: L.paint, c: [.6, .05, .04], k: K.retro });
  });
  if (hi) for (const x of [-.55, .25]) { const a = S.at(Math.abs(x), 2.0, .03), b = S.at(Math.abs(x + .5), 2.50, .03); g.tube([[x, a[1], a[2]], [x + .5, b[1], b[2]]], .011, 5, BK); } signQuad(g, 0, .63, 8.055, .52, .11, plate); g.push().tr(0, 0, -8.07).ry(Math.PI); signQuad(g, 0, .45, 0, .52, .11, plate); g.pop(); return { w: 1.25, r, ax };
}
export function commercial(k: 'van' | 'truck' | 'bus', q: number, plate: number[]): THREE.BufferGeometry {
  if (k === 'van') return mergeCar(buildBody(VAN, plate, q)); const g = new Geo(), d = k === 'bus' ? bus(g, q, plate) : truck(g, q, plate); const p: number[] = new Array(g.p.length / 3 * 4).fill(0), wh = wheel({ id: 'truck', body: { r: d.r, ww: .30 } }, q > .4 ? .5 : .2);
  d.ax.forEach((z, i) => { for (const e of [-1, 1]) { const x = e * (d.w - .19); g.push().tr(x, d.r, z); if (e < 0) g.ry(Math.PI); g.add(wh); g.pop(); while (p.length < g.p.length / 3 * 4) p.push(x, d.r, z, i === 0 ? 2 : 1); } }); const o = g.build(); o.setAttribute('aPiv', new THREE.BufferAttribute(new Float32Array(p), 4)); return o;
}
