import { clamp, lerp, smooth } from '../core/util';
import type { Shape } from './specs';
export type V3 = [number, number, number];
const cat = (t: [number, number][], x: number) => { let i = 0; while (i < t.length - 2 && x > t[i + 1][0]) i++; const p0 = t[Math.max(0, i - 1)], p1 = t[i], p2 = t[i + 1], p3 = t[Math.min(t.length - 1, i + 2)]; const h = p2[0] - p1[0], u = clamp((x - p1[0]) / h); const d = (p2[1] - p1[1]) / h, a = i ? (p1[1] - p0[1]) / (p1[0] - p0[0]) : d, b = i < t.length - 2 ? (p3[1] - p2[1]) / (p3[0] - p2[0]) : d; const m1 = a * d > 0 ? 2 * a * d / (a + d) : 0, m2 = b * d > 0 ? 2 * b * d / (b + d) : 0; const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * h * (i ? m1 : d) + (3 * u2 - 2 * u3) * p2[1] + (u3 - u2) * h * (i < t.length - 2 ? m2 : d); };
export type Pt = [number, number];
const sm5 = (u: number) => { u = clamp(u); return u * u * (3 - 2 * u); };
/** How a body is sculpted between its outline curves: creases, hollows, flares and the profile of nose and tail. */
export interface Sculpt {
  /** Shoulder crease: metres below the top edge at the nose and tail, depth of the ledge above it, depth of the hollow under it. */
  yc: Pt; sh: number; hol: number;
  /** Lower character line: height at nose and tail, and how proud it stands. */
  yl: Pt; lo: number;
  /** Front and rear wing flare, and how far it fades out. */
  fl: Pt; fw: number;
  waist: number; taper: number; side: Pt[]; front: Pt[]; rear: Pt[];
}
const MOD_SIDE: Pt[] = [[0, .055], [.09, .020], [.28, .002], [.55, 0], [.85, .003], [1, .006]], BOX_SIDE: Pt[] = [[0, .045], [.08, .016], [.35, .002], [.7, 0], [.9, .004], [1, .010]];
const REAR: Pt[] = [[0, .13], [.10, .035], [.26, .002], [.46, .006], [.60, .032], [.80, .050], [.92, .046], [.975, .052], [1, .070]];
const mod = (o: Partial<Sculpt>): Sculpt => ({ yc: [.085, .10], sh: .040, hol: .017, yl: [.30, .40], lo: .012, fl: [.020, .026], fw: .20, waist: .012, taper: .060, side: MOD_SIDE, front: [[0, .11], [.07, .030], [.17, .004], [.34, 0], [.55, .016], [.78, .042], [.90, .070], [.965, .108], [1, .165]], rear: REAR, ...o });
export const SCULPT: Record<string, Sculpt> = {
  sov: { yc: [.050, .045], sh: .020, hol: .0055, yl: [.40, .40], lo: .004, fl: [.004, .004], fw: .08, waist: 0, taper: .022, side: BOX_SIDE, front: [[0, .07], [.08, .028], [.30, .012], [.60, .010], [.93, .004], [.975, .012], [1, .040]], rear: [[0, .07], [.08, .025], [.4, .010], [.9, .006], [.97, .014], [1, .040]] },
  eco: { yc: [.075, .070], sh: .030, hol: .008, yl: [.34, .36], lo: .006, fl: [.011, .011], fw: .11, waist: .004, taper: .045, side: BOX_SIDE, front: [[0, .10], [.10, .018], [.34, 0], [.52, .010], [.60, .030], [.86, .048], [.95, .075], [1, .125]], rear: [[0, .11], [.1, .020], [.4, 0], [.50, .012], [.56, .032], [.9, .042], [.97, .055], [1, .080]] },
  hatch: mod({ yc: [.10, .085], sh: .042, hol: .022, yl: [.28, .42], fl: [.026, .032], fw: .19, waist: .010, taper: .075, rear: [[0, .13], [.1, .035], [.26, 0], [.42, .006], [.50, .030], [.72, .042], [.92, .060], [1, .085]] }),
  euro: mod({}),
  pickup: { yc: [.075, .070], sh: .030, hol: .012, yl: [.62, .62], lo: .007, fl: [.034, .034], fw: .14, waist: .002, taper: .030, side: BOX_SIDE, front: [[0, .09], [.10, .030], [.3, .012], [.88, .004], [.95, .018], [1, .070]], rear: [[0, .07], [.1, .03], [.4, .012], [.94, .008], [1, .022]] },
  suv: mod({ yc: [.115, .115], sh: .046, hol: .020, yl: [.56, .60], lo: .012, fl: [.026, .030], fw: .20, waist: .008, taper: .050, front: [[0, .13], [.08, .040], [.22, .006], [.42, 0], [.62, .014], [.86, .024], [.94, .042], [.98, .070], [1, .110]], rear: [[0, .13], [.08, .04], [.24, .004], [.42, .002], [.50, .028], [.9, .044], [1, .066]] }),
  van: mod({ yc: [.16, .20], sh: .022, hol: .010, yl: [.52, .54], lo: .010, fl: [.016, .016], fw: .14, waist: 0, taper: .012, side: BOX_SIDE, front: [[0, .11], [.08, .035], [.24, .004], [.42, 0], [.60, .020], [.84, .060], [.95, .105], [1, .160]], rear: [[0, .06], [.08, .012], [.24, 0], [.30, .030], [.9, .034], [1, .040]] }),
  lux: mod({ yc: [.090, .095], sh: .038, hol: .013, yl: [.30, .34], lo: .010, fl: [.016, .022], fw: .24, waist: .008, front: [[0, .11], [.07, .030], [.17, .004], [.34, 0], [.55, .010], [.80, .024], [.91, .046], [.97, .080], [1, .130]] }),
  sport: mod({ yc: [.080, .070], sh: .052, hol: .024, yl: [.27, .40], lo: .012, fl: [.034, .056], fw: .30, waist: .030, taper: .070, front: [[0, .09], [.08, .020], [.20, 0], [.42, .010], [.62, .045], [.80, .105], [.92, .175], [1, .255]], rear: [[0, .15], [.12, .050], [.30, .010], [.46, 0], [.62, .010], [.80, .030], [.90, .024], [.96, .002], [1, .010]] }),
};
/** The analytic surface every panel, lamp, seam and cabin trim is laid on. t = metres around the plan outline from the front centre. */
export class Skin {
  pts: [number, number][] = []; ss: number[] = []; P = 0; zf: number; zr: number; hw: number; fa: number; ra: number; y0: number; wr: number; k: Sculpt;
  constructor(public b: Shape, id = 'euro') {
    this.k = SCULPT[id] || SCULPT.euro;
    const hw = this.hw = b.W / 2, zf = this.zf = -(b.wb / 2 + b.fo), zr = this.zr = b.wb / 2 + b.ro; this.fa = -b.wb / 2; this.ra = b.wb / 2; this.y0 = b.clr; this.wr = hw * (1 - b.tum) - .035; const rc = b.rc, br = b.bowF * .55, rr = Math.max(.09, rc * .8); let p: [number, number][] = []; const N = 14; const bar = (z: number) => hw - this.k.taper * Math.pow(Math.abs(z - (zf + zr) / 2) / ((zr - zf) / 2), 3);
    for (let i = 0; i < N; i++) { const x = (hw - rc) * i / N; p.push([x, zf + b.bowF * (x / hw) ** 2]); } const z1 = zf + b.bowF + rc * .95, z2 = zr - br - rr * .95; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2, z0 = zf + b.bowF * ((hw - rc) / hw) ** 2; p.push([hw - rc + Math.sin(a) * (bar(z1) - hw + rc), lerp(z0, z1, 1 - Math.cos(a))]); } for (let i = 1; i < 40; i++) { const z = lerp(z1, z2, i / 40); p.push([bar(z), z]); } for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2, zq = zr - br * ((hw - rr) / hw) ** 2; p.push([hw - rr + Math.cos(a) * (bar(z2) - hw + rr), lerp(z2, zq, Math.sin(a))]); } for (let i = N - 1; i >= 0; i--) { const x = (hw - rr) * i / N; p.push([x, zr - br * (x / hw) ** 2]); }
    for (let k = 0; k < 3; k++) { const q: [number, number][] = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], c = p[i + 1]; q.push([a[0] * .75 + c[0] * .25, a[1] * .75 + c[1] * .25], [a[0] * .25 + c[0] * .75, a[1] * .25 + c[1] * .75]); } q.push(p[p.length - 1]); p = q; } this.pts = p; let s = 0; this.ss = [0]; for (let i = 1; i < p.length; i++) this.ss.push(s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); this.P = s;
  }
  plan(t: number) { const sg = t < 0 ? -1 : 1; t = clamp(Math.abs(t), 0, this.P - 1e-6); let a = 0, b = this.ss.length - 1; while (b - a > 1) { const m = (a + b) >> 1; this.ss[m] > t ? b = m : a = m; } const f = (t - this.ss[a]) / (this.ss[b] - this.ss[a] || 1), p = this.pts[a], q = this.pts[b], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; const p2 = this.pts[Math.min(this.pts.length - 1, b + 2)], p1 = this.pts[Math.max(0, a - 2)]; const dx = p2[0] - p1[0], dz = p2[1] - p1[1], dl = Math.hypot(dx, dz) || l; return { x: sg * lerp(p[0], q[0], f), z: lerp(p[1], q[1], f), nx: sg * dz / dl, nz: -dx / dl }; }
  /** Arc position on the flank for a given z. */
  ts(z: number) { let a = 0, b = this.pts.length - 1; const mid = this.hw * .9; while (b - a > 1) { const m = (a + b) >> 1; const p = this.pts[m]; const zz = p[0] < mid ? (p[1] < 0 ? -1e3 : 1e3) : p[1]; zz > z ? b = m : a = m; } return this.ss[a] + (z - this.pts[a][1]); }
  /** Shoulder (top edge of the flank). */
  ys(z: number) { const b = this.b; return cat([[this.zf - .01, b.nose], [lerp(this.zf, b.zc, .5), lerp(b.nose, b.cowl, b.box > .5 ? .62 : .78)], [b.zc, b.cowl], [lerp(b.zc, b.zd, .5), b.belt], [b.zd, b.deck], [this.zr + .01, b.tail]], z); }
  ins(s: number, nz: number) { const side = cat(this.k.side, s); if (Math.abs(nz) < .02) return side; return lerp(side, cat(nz < 0 ? this.k.front : this.k.rear, s), nz * nz); }
  /** Height of the shoulder crease and of the lower character line. */
  yc(z: number) { const u = (z - this.zf) / (this.zr - this.zf); return this.ys(z) - lerp(this.k.yc[0], this.k.yc[1], u); }
  yl(z: number) { const u = (z - this.zf) / (this.zr - this.zf); return lerp(this.k.yl[0], this.k.yl[1], u); }
  /** Relief of the flank at (z, y), positive outwards. `side` picks which side of a crease an exact hit belongs to. */
  relief(z: number, y: number, side = 0) {
    const k = this.k, ys = this.ys(z), yc = this.yc(z), yl = this.yl(z); let d = 0; const up = y > yc + 1e-6 || (Math.abs(y - yc) <= 1e-6 && side >= 0);
    if (up) { const u = clamp((y - yc) / Math.max(.01, ys - yc)); d -= k.sh * (.5 * u + .5 * u ** 2.6); } else { const q = yc - y; d -= k.hol * (1 - Math.exp(-q / .030)) * Math.exp(-q / .20) * 1.55; }
    if (y > yl) d += k.lo * Math.exp(-(y - yl) / .055); else d += k.lo * (1 - 2.1 * (1 - Math.exp(-(yl - y) / .045)));
    const m = clamp((z - this.fa) / (this.ra - this.fa)); if (z > this.fa && z < this.ra) d -= k.waist * Math.sin(Math.PI * m) ** 2 * (1 - .5 * clamp((y - this.y0) / (ys - this.y0)));
    for (let i = 0; i < 2; i++) { const a = i ? this.ra : this.fa, dz = Math.abs(z - a), rho = Math.hypot(dz, Math.max(0, y - this.b.r)); const w = k.fw * (i ? 1.15 : 1), f = 1 - sm5((rho - this.b.arch - .012) / w); if (f > 0) d = lerp(d, k.fl[i], f * (1 - .92 * smooth(yc - .02, ys, y))); }
    return d;
  }
  /** Point on the body side at arc t and height y, pushed out by `off`. */
  at(t: number, y: number, off = 0, side = 0): V3 { const p = this.plan(t), s = clamp((y - this.y0) / (this.ys(p.z) - this.y0)), k = smooth(.80, .30, Math.abs(p.nz)); let d = off - this.ins(s, p.nz); if (k > 0) d += k * this.relief(p.z, y, side); return [p.x + p.nx * d, y, p.z + p.nz * d]; }
  /** Outward normal at (t, y). side = 1 / -1 looks only above / below, so creases stay sharp. */
  nrm(t: number, y: number, side = 0): V3 {
    const e = .004, z = this.plan(t).z, top = this.ys(z), t1 = Math.min(t + e, this.P), a = this.at(t1, y, 0, side), b = this.at(t1 - e * 2, y, 0, side); const y1 = side < 0 ? y : Math.min(top, y + e), y2 = side > 0 && y1 > y ? y : Math.min(y, y1) - e; const c = this.at(t, y1, 0, side), d = this.at(t, y2, 0, side);
    const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; const n: V3 = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]]; const p = this.plan(t), l = (Math.hypot(...n) || 1) * (n[0] * p.nx + n[2] * p.nz < 0 ? -1 : 1); return [n[0] / l, n[1] / l, n[2] / l];
  }
  sh(t: number): V3 { return this.at(t, this.ys(this.plan(t).z)); }
  bottom(t: number) { const z = this.plan(t).z, x = Math.abs(this.plan(t).x); let y = this.y0; if (x < this.hw * .6) return y; for (const a of [this.fa, this.ra]) { const d = Math.abs(z - a); if (d < this.b.arch) y = Math.max(y, this.b.r + Math.sqrt(this.b.arch ** 2 - d * d)); } return y; }
  roof(z: number) { const b = this.b, m = (b.zrf + b.zrb) / 2, d = (z - m) / ((b.zrb - b.zrf) / 2); return b.H - .02 - (b.type === 'coupe' ? .035 : .018) * d * d - .02; }
  /** Upper edge of the side glasshouse. */
  yu(z: number) { const b = this.b; if (z <= b.zrf) { const u = clamp((z - b.zc) / (b.zrf - b.zc)); return lerp(this.ys(b.zc), this.roof(b.zrf), u + .05 * Math.sin(Math.PI * u)); } if (z >= b.zrb) { const u = clamp((b.zd - z) / (b.zd - b.zrb)); return lerp(this.ys(b.zd), this.roof(b.zrb), u + (b.type === 'coupe' ? .10 : .06) * Math.sin(Math.PI * u)); } return this.roof(z); }
  /** Height of the side glass above the belt at z; zero inside the A and C pillars. */
  pil(z: number) { const b = this.b, s = this; const a = b.zc + b.ap * 1.25, d = b.zd - b.cp; if (z < a || z > d) return 0; const y0 = s.ys(z) + .02; const up = Math.min(s.yu(z - b.ap * .95 * smooth(b.zrf + .1, b.zrf - .1, z)) - .035, s.yu(z + (b.zd - z < b.zd - b.zrb + b.cp ? b.cp * .9 : 0)) - .035); return Math.max(0, up - y0); }
  side(z: number, y: number, off = 0): V3 { const ys = this.ys(z), x0 = this.at(this.ts(z), ys)[0] - .012, u = clamp((y - ys) / (this.b.H - .04 - ys), 0, 1.05); return [lerp(x0, this.wr, u) + .022 * Math.sin(Math.PI * Math.min(1, u)) + off, y, z]; }
  /** Windscreen (front=true) or rear window surface; u in -1..1, v 0 bottom .. 1 top. */
  screen(front: boolean, u: number, v: number, off = 0): V3 { const b = this.b, z0 = front ? b.zc : b.zd, z1 = front ? b.zrf : b.zrb, sg = front ? -1 : 1; const y0 = this.ys(z0), y1 = this.roof(z1); const a = this.side(z0, y0)[0], c = this.side(z1, y1)[0]; const q = 1 - u * u, bow = front ? b.wind : b.wind * .7; const x = lerp(a, c, v) * u, y = lerp(y0 + .015 * q, y1 + .022 * q, v) + (front ? .05 : .06) * (y1 - y0) * Math.sin(Math.PI * v), z = lerp(z0, z1, v) + sg * bow * q * lerp(1.15, .75, v); const nz = y1 - y0, ny = Math.abs(z1 - z0), l = Math.hypot(nz, ny); return [x, y + off * ny / l, z + sg * off * nz / l]; }
}
