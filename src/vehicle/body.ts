import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/util';
import { FL, Geo, K, Mat, signQuad } from '../render/geo';
import { L } from '../render/textures';
import { faces } from './faces';
import { BK, CR, CLEAR, DARK, GB, GL, PA, SEAM, Shapes, mirror, surf } from './shapes';
import { Skin, V3 } from './skin';
import type { CarSpec } from './specs';
import { wheel } from './wheel';
export { Skin, mirror }; export { commercial } from './commercial'; export { wheel };
export interface CarParts { body: Geo; glass: Geo; wheel: Geo; s: Skin; wheelsAt: V3[] }
/** Builds a complete exterior. q = 1 for the player's car, about .55 for nearby traffic, .22 for distant traffic. */
export function buildBody(c: CarSpec, plate: number[], q = 1): CarParts {
  const b = c.body, s = new Skin(b, c.id), g = new Geo(), gl = new Geo(), S = new Shapes(s, q), hi = q > .6, mid = q > .4;
  const old = c.id === 'sov', roofM = c.id === 'hatch' ? GB : PA, trim = c.id === 'sov' || c.id === 'lux' || c.id === 'suv' ? CR : c.id === 'eco' || c.id === 'pickup' ? BK : GB;
  // --- flanks, nose and tail in one skin, with the wheel arches cut into its lower edge
  const T: number[] = [0]; { const st = hi ? .042 : mid ? .10 : .24, add = (v: number) => { if (v > 0 && v < s.P) T.push(v); }, near = (z: number) => Math.min(Math.abs(z - s.fa), Math.abs(z - s.ra)) < b.arch + .03; for (let t = st; t < s.P; t += st) { const p = s.plan(t); if (!(near(p.z) && p.x > s.hw * .8)) add(t); } const n = hi ? 26 : mid ? 12 : 6; for (const a of [s.fa, s.ra]) { const t0 = s.ts(a); add(t0 - b.arch - .010); add(t0 + b.arch + .010); for (let i = 0; i <= n; i++) add(t0 - Math.cos(i / n * Math.PI) * b.arch * .9999); } T.push(s.P); T.sort((a, d) => a - d); }
  const R3 = hi ? [3, 10, 6] : mid ? [1, 5, 3] : [1, 2, 1], clad = b.type === 'suv';
  const band = (h: Geo, n: number, lo: (z: number, y: number) => number, up: (z: number, y: number) => number, sd: [number, number], m: Mat) => surf(h, T.length - 1, n, (i, j) => { const t = T[i], z = s.plan(t).z, yb = s.bottom(t), y1 = Math.max(yb, up(z, yb)), y0 = Math.min(y1, Math.max(yb, lo(z, yb))), v = j / n, y = lerp(y0, y1, v), k = j === 0 ? sd[0] : j === n ? sd[1] : 0; return { p: s.at(t, y, 0, k), n: s.nrm(t, y, k), ao: lerp(.42, 1, clamp((y - s.y0 + .03) / .24)) }; }, m);
  mirror(g, h => {
    band(h, R3[0], (_, y) => y, z => s.yl(z), [0, -1], clad ? BK : PA); band(h, R3[1], z => s.yl(z), z => s.yc(z), [1, -1], PA); band(h, R3[2], z => s.yc(z), z => s.ys(z), [1, -1], PA);
    // sill return, so no light leaks under the car
    surf(h, T.length - 1, 1, (i, j) => { const t = T[i], y = s.bottom(t); return { p: s.at(t, y, j ? -.16 : 0), n: [0, -1, 0], ao: .3 }; }, DARK);
    for (const a of [s.fa, s.ra]) {
      const n = hi ? 26 : mid ? 12 : 6, t0 = s.ts(a), P = (an: number, R: number, off: number) => { const y = b.r + Math.sin(an) * R; return s.at(t0 - Math.cos(an) * R, Math.max(b.clr, y), off); }; const w = clad ? .055 : b.type === 'pickup' ? .040 : .014, up = clad ? .013 : b.type === 'pickup' ? .012 : .005;
      if (mid) h.grid(n, 4, (u, v) => { const an = u * Math.PI; return P(an, b.arch + w * v, v === 0 ? up * .6 : v === 1 ? .0005 : up); }, clad ? BK : PA, true, () => [0, 0]);
      h.grid(n, 1, (u, v) => { const p = P(u * Math.PI, b.arch, up * .6); return [p[0] - v * .03, p[1], p[2]]; }, clad ? BK : PA, false, () => [0, 0]); h.grid(n, 2, (u, v) => { const p = P(u * Math.PI, b.arch, 0); return [p[0] - .028 - v * .40, p[1] + (v > .4 ? .025 : 0), p[2]]; }, DARK, false, () => [0, 0]); const X = P(0, b.arch, 0)[0] - .42; for (const e of [-1, 1]) { const z = a + e * b.arch, x1 = P(0, b.arch, 0)[0] - .01, y1 = b.r + .02, Q: V3[] = [[X, b.clr - .03, z], [x1, b.clr - .03, z], [x1, y1, z], [X, y1, z]]; h.quad(Q[0], Q[1], Q[2], Q[3], DARK); h.quad(Q[3], Q[2], Q[1], Q[0], DARK); }
      h.quad([X, b.clr - .02, a + b.arch], [X, b.clr - .02, a - b.arch], [X, b.r + b.arch + .03, a - b.arch], [X, b.r + b.arch + .03, a + b.arch], DARK);
    }
  });
  g.quad([-s.hw + .12, b.clr + .012, s.zf + .16], [s.hw - .12, b.clr + .012, s.zf + .16], [s.hw - .12, b.clr + .012, s.zr - .16], [-s.hw + .12, b.clr + .012, s.zr - .16], DARK);
  lid(true); if (b.type === 'pickup') bed(g, s); else lid(false);
  glasshouse();
  mirror(g, h => { faces(c, s, S, h); doors(h); doorMirror(h); }); faces(c, s, S, g, true);
  // plates
  if (c.id !== 'none') { const us = c.id === 'pickup', w = us ? .31 : .50, h2 = us ? .155 : .112, yf = { sov: .37, pickup: .50, eco: .365, hatch: .33, euro: .365, suv: .47, lux: .30, sport: .265 }[c.id] ?? .35, yr = { sov: .60, pickup: .545, eco: .63, hatch: .50, suv: .80, sport: .42, euro: .55, lux: .52 }[c.id] ?? .55, stf = us ? .115 : .024, str = us ? .125 : .014; const f = s.at(0, yf + h2 / 2, stf), r = s.at(s.P, yr + h2 / 2, str); g.rbox(0, yf - .007, f[2] + .012, w + .018, h2 + .014, .022, .006, BK, 1); g.push().tr(0, 0, f[2] - .0005).ry(Math.PI); signQuad(g, 0, yf, .0, w, h2, plate); g.pop(); g.rbox(0, yr - .007, r[2] - .012, w + .018, h2 + .014, .022, .006, BK, 1); signQuad(g, 0, yr, r[2] + .0005, w, h2, plate); }
  const X = b.tr / 2; return { body: g, glass: gl, wheel: wheel(c, q), s, wheelsAt: [[-X, b.r, s.fa], [X, b.r, s.fa], [-X, b.r, s.ra], [X, b.r, s.ra]] };

  /** Bonnet or boot: a Coons patch stretched between the shoulder lines, with its own creases. */
  function lid(front: boolean) {
    const zE = front ? b.zc : b.zd; let tc = 0; { let best = 9; for (let i = 0; i <= 300; i++) { const t = (front ? 0 : s.P / 2) + i / 300 * s.P / 2, p = s.plan(t); if (front ? p.z > 0 : p.z < 0) continue; const e = Math.abs(Math.abs(p.nx) - Math.abs(p.nz)); if (e < best && (front ? p.nz < 0 : p.nz > 0)) { best = e; tc = t; } } }
    const tE = s.ts(zE), P = s.P, F = (u: number): V3 => { const t = front ? tc * Math.abs(u) : P - (P - tc) * Math.abs(u), p = s.sh(t); return [Math.sign(u) * Math.abs(p[0]) || 0, p[1], p[2]]; }, Sd = (w: number): V3 => s.sh(lerp(tc, tE, w)), eY = s.ys(zE), eX = s.sh(tE)[0], C = (u: number): V3 => { const qx = 1 - u * u; return [u * eX, eY + .012 * qx, zE + (front ? -1 : 1) * b.wind * (front ? 1.2 : .8) * qx]; }, crn = F(1), id = c.id;
    const f = (uu: number, w: number): V3 => {
      const u = uu * 2 - 1, k = Math.abs(u), A = F(u), B = C(u), l = Sd(w), o: V3 = [0, 0, 0]; for (let i = 0; i < 3; i++) { const L0 = i === 0 ? -l[0] : l[i], c0 = i === 0 ? -crn[0] : crn[i], c1 = i === 0 ? -eX : i === 1 ? eY : zE, d1 = i === 0 ? eX : c1; o[i] = lerp(A[i], B[i], w) + lerp(L0, l[i], uu) - lerp(lerp(c0, crn[i], uu), lerp(c1, d1, uu), w); }
      const e = 1 - k ** 4, sw = Math.sin(Math.PI * clamp(w * .92 + .06)); o[1] += b.hoodB * (front ? 1 : .5) * e * sw; if (!front) return o;
      // power dome: a raised centre between two creases that converge towards the nose
      const kc = lerp(id === 'pickup' ? .60 : .46, id === 'pickup' ? .66 : .70, w), hgt = { sov: .010, eco: .010, hatch: .015, euro: .016, pickup: .030, suv: .020, lux: .014, sport: 0 }[id] ?? 0, ed = id === 'sov' || id === 'eco' ? .14 : .11; o[1] += hgt * smooth(-.5, .5, (kc - k) / ed) * clamp(w / .16) * (1 - .55 * w); if (id === 'sport') o[1] += .040 * (1 - k ** 8) * Math.exp(-(((k - .82) / .17) ** 2)) * Math.sin(Math.PI * clamp(w * .82 + .02)) - .012 * Math.exp(-((k / .5) ** 2)) * sw; return o;
    };
    if (!front && (b.type === 'hatch' || b.type === 'suv')) { g.grid(12, 3, f as any, PA, true, () => [0, 0]); return; }
    const nu = hi ? 64 : mid ? 18 : 8, nv = hi ? 20 : mid ? 8 : 4; g.grid(nu, nv, f, PA, front, (u, w) => [u * 2, w * 2]);
    if (mid) { const ln = (A: (t: number) => [number, number], n: number) => { for (let i = 0; i < n; i++) { const p = f(...A(i / n)), r = f(...A((i + 1) / n)), dx = r[0] - p[0], dz = r[2] - p[2], l = Math.hypot(dx, dz) || 1, wx = -dz / l * .0028, wz = dx / l * .0028, y = .0024, Q: V3[] = [[p[0] - wx, p[1] + y, p[2] - wz], [p[0] + wx, p[1] + y, p[2] + wz], [r[0] + wx, r[1] + y, r[2] + wz], [r[0] - wx, r[1] + y, r[2] - wz]]; g.quad(Q[0], Q[1], Q[2], Q[3], SEAM); g.quad(Q[3], Q[2], Q[1], Q[0], SEAM); } }; const e = .028, w0 = front ? .045 : .97, n = hi ? 24 : 8; ln(t => [e + .02 * (1 - t), lerp(.045, .97, t)], n); ln(t => [1 - e - .02 * (1 - t), lerp(.045, .97, t)], n); ln(t => [lerp(e + (front ? .02 : 0), 1 - e - (front ? .02 : 0), t), w0], n + 8); }
    if (front) g.grid(hi ? 24 : 8, 1, (u, w) => { const p = C(u * 2 - 1), r = s.screen(true, u * 2 - 1, .015); return w < .5 ? [p[0], p[1] + .003, p[2] - .03] : [r[0], r[1] - .004, r[2]]; }, { ...BK, c: [.018, .018, .019], f: FL.shelter }, true);
  }
  function glasshouse() {
    const za = b.zc + b.ap * 1.25, zd = b.zd - b.cp, nz = hi ? 48 : mid ? 20 : 8, zs: number[] = [b.zc, za - 1e-4]; for (let i = 0; i <= nz; i++) zs.push(lerp(za + 1e-4, zd - 1e-4, i / nz)); zs.push(zd + 1e-4); for (let i = 1; i <= 6; i++) zs.push(lerp(zd, b.zd, i / 6)); const N = zs.length - 1, pil = (z: number) => s.pil(z), win = (z: number) => z > za && z < zd;
    const row = (G: Geo, lo: (z: number) => number, up: (z: number) => number, m: Mat, off: number, n = 1, Z = zs) => { const NN = Z.length - 1; G.grid(NN, n, (u, v) => { const z = Z[Math.round(u * NN)], a = lo(z); return s.side(z, lerp(a, Math.max(a, up(z)), v), off); }, m, true, () => [0, 0]); }; void N;
    const zw = zs.filter(win); mirror(g, h => {
      row(h, z => win(z) ? s.ys(z) + .018 + pil(z) : s.ys(z) - .004, z => s.yu(z), roofM === GB && !hi ? PA : b.type === 'hatch' && c.id === 'hatch' ? GB : PA, 0, 3);
      row(h, z => s.ys(z) - .005, z => s.ys(z) + .020, trim === CR ? CR : { ...BK, f: FL.shelter }, .0045, 2, zw); if (mid) row(h, z => s.ys(z) + .012 + pil(z), z => s.ys(z) + .026 + pil(z), trim, .0045, 2, zw);
      for (const z of [za, zd]) if (mid) { const y0 = s.ys(z), y1 = y0 + .02 + pil(z + (z === za ? 1 : -1) * 2e-4); if (y1 - y0 > .03) h.grid(1, 5, (u, v) => { const zz = z + (u - .5) * .016; return s.side(zz, lerp(y0, y1, v), .0045); }, trim, true); }
      for (const p of b.bp) { const w = b.doors === 2 ? .03 : .042; h.grid(1, 6, (u, v) => { const z = p + (u - .5) * 2 * w; return s.side(z, lerp(s.ys(z) + .015, s.ys(z) + .02 + pil(z), v), .0035); }, GB, true); }
      if (b.type === 'sedan' && mid) { const p = zd - (old ? .16 : .24), top = s.ys(p) + .02 + pil(p); h.grid(1, 4, (u, v) => { const z = p + (u - .5) * .026; return s.side(z, lerp(s.ys(z) + .015, top, v), .004); }, old ? trim : GB, true); }
      if (mid) { const Z = zs.filter((z, i) => i % 2 === 0 || !win(z)), pts = Z.map(z => { const p = s.side(z, s.yu(z) - .002, .003); return p; }); h.tube(pts, old ? .0075 : .0042, 5, old ? CR : { ...BK, c: [.012, .012, .012] }); }
    });
    const van = c.id === 'van', side = (h: Geo, m: Mat, off: number, Z: number[]) => row(h, z => s.ys(z) + .012, z => s.ys(z) + .02 + pil(z), m, off, 4, Z); mirror(gl, h => side(h, GL, -.004, van ? zw.filter(z => z < b.bp[0]) : zw)); if (van) mirror(g, h => { const Z = zw.filter(z => z > b.bp[0] - .2); side(h, PA, .001, Z); if (mid) for (const y of [1.60, 1.95]) row(h, () => y, () => y + .012, SEAM, .0035, 1, Z); });
    for (const f of [true, false]) { const m = hi ? 24 : mid ? 10 : 6, top = b.type === 'hatch' || b.type === 'suv', lo = f || !top ? 0 : .10; const sc = (G: Geo, u0: number, u1: number, v0: number, v1: number, mt: Mat, off: number, nu = m, nv = hi ? 8 : 3) => G.grid(nu, nv, (u, v) => s.screen(f, lerp(u0, u1, u), lerp(v0, v1, v), off), mt, f, () => [0, 0]); sc(gl, -.962, .962, lo + .02, .97, GL, 0); const e: Mat = { ...GB, f: FL.shelter }; sc(g, -.968, -.945, lo, .97, e, .0015, 1); sc(g, .945, .968, lo, .97, e, .0015, 1); sc(g, -.968, .968, .95, .982, e, .0015, m, 1); sc(g, -.968, .968, lo, lo + .025, e, .0015, m, 1); const pm = c.id === 'hatch' ? GB : PA; sc(g, -1.0, -.965, 0, 1, pm, .001, 2); sc(g, .965, 1.0, 0, 1, pm, .001, 2); sc(g, -1, 1, .978, 1, roofM, .001, m, 1); if (!f && top) sc(g, -1, 1, 0, .1, PA, .001, m, 2); }
    const rf = (u: number, v: number, off = 0): V3 => { const U = u * 2 - 1, k = Math.abs(U), fr = s.screen(true, U, 1), bk = s.screen(false, U, 1), x = lerp(s.side(b.zrf, s.roof(b.zrf))[0], s.side(b.zrb, s.roof(b.zrb))[0], v) * (Math.sign(U) * (1 - (1 - k) ** 1.15)); return [x, s.roof(lerp(b.zrf, b.zrb, v)) + .022 * (1 - U * U) + .016 * Math.pow(1 - k, .35) * Math.min(1, Math.sin(Math.PI * v) * 4) + .004 * (1 - k ** 8) + off, lerp(fr[2], bk[2], v)]; };
    g.grid(hi ? 26 : mid ? 12 : 6, hi ? 18 : mid ? 7 : 3, (u, v) => rf(u, v), roofM, true, () => [0, 0]);
    if (mid && (c.id === 'lux' || c.id === 'suv')) g.grid(12, 10, (u, v) => rf(lerp(.13, .87, u), lerp(.06, .82, v), .0035), GB, true, () => [0, 0]);
    if (hi && c.led) { const p = rf(.5, .93); g.grid(8, 8, (u, v) => { const a = u * 6.2832, k = Math.pow(1 - v, .7), z = Math.sin(a), sg = Math.cos(a) * .016; return [p[0] + sg * k * (1 - .4 * v), p[1] + v * .058 - .004, p[2] + z * .075 * k + v * .045]; }, c.id === 'hatch' ? GB : PA, true, () => [0, 0]); }
  }
  /** Shut lines, handles and the filler flap. */
  function doors(h: Geo) {
    if (!mid) return; const y0 = b.clr + (clad ? .12 : .09), pk = b.type === 'pickup', d0 = c.id === 'van' ? s.fa + b.arch + .10 : b.zc + (b.type === 'coupe' ? .12 : .08), B0 = b.bp[0] ?? b.zd - .75, top = (z: number) => s.ys(z) - .002, V = (P: [number, number][]) => S.cut(h, P.map(p => [s.ts(p[0]), p[1]] as [number, number]));
    const hd = (z: number) => { const y = s.yc(z) - (pk ? .075 : .050), t = s.ts(z), m = old || pk || c.id === 'lux' ? CR : c.id === 'eco' ? BK : PA; S.blade(h, t - .085, t + .085, y - .020, y + .020, { ...DARK, c: [.02, .02, .02] }, { r: .018 }); S.mount(h, t, y, .010, () => h.rbox(0, 0, 0, .205, .018, .022, .008, m, hi ? 2 : 1)); };
    V([[d0 - .03, y0], [d0 - .02, lerp(y0, top(d0), .5)], [d0, top(d0)]]);
    if (b.doors >= 4) { const e = pk ? b.zd - .12 : Math.min(s.ra - .12, b.zd - b.cp * .5); V([[B0, y0], [B0, top(B0)]]); if (pk) V([[e, y0], [e, top(e)]]); else { const P: [number, number][] = [[s.ra - b.arch - .035, y0]]; for (let i = 0; i <= 8; i++) { const z = lerp(s.ra - b.arch - .035, e, i / 8), dz = z - s.ra, R = b.arch + .035; P.push([z, Math.max(y0, b.r + Math.sqrt(Math.max(0, R * R - dz * dz)))]); } P.push([e + .02, top(e)]); V(P); } V([[d0 - .03, y0], [pk ? e : s.ra - b.arch - .035, y0]]); hd(B0 - .17); hd(e - (pk ? .17 : .13)); }
    else { const e = d0 + 1.16; V([[e - .02, y0], [e, .55], [e + .05, top(e)]]); V([[d0 - .03, y0], [e - .02, y0]]); hd(e - .16); }
    // filler flap
    { const z = s.ra + (pk ? -.62 : b.arch * .55), t = s.ts(z), y = pk ? 1.02 : Math.max(b.r + b.arch + .10, s.yc(z) - .10), r = .062, P: [number, number][] = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * 6.2832, k = Math.pow(Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4, -.25); P.push([t + Math.cos(a) * r * k, y + Math.sin(a) * r * k * .86]); } if (hi && b.type !== 'coupe' && y + r < s.yc(z)) S.cut(h, P, .004); }
  }
  function doorMirror(h: Geo) {
    const y = s.ys(b.zc + .16) + .07, x = s.side(b.zc + .16, y)[0], big = b.type === 'pickup', mw = old ? .15 : big ? .20 : .19, mh = old ? .10 : big ? .22 : .125, md = old ? .05 : .13, cx = x + .035 + mw / 2, cy = y - (old ? .02 : 0) + mh / 2, cz = b.zc + .17, m = old ? CR : c.id === 'eco' || big ? BK : c.id === 'hatch' || c.id === 'sport' ? GB : PA; const n = hi ? 28 : mid ? 14 : 8, nv = hi ? 8 : 4, ex = old ? 5 : 3.2;
    h.grid(n, nv, (u, v) => { const a = u * 6.2832, k = Math.pow(Math.abs(Math.cos(a)) ** ex + Math.abs(Math.sin(a)) ** ex, -1 / ex), w = v, sc = Math.pow(Math.max(0, 1 - Math.pow(w, 2.3)), 1 / 2.3), X = Math.cos(a) * k * mw / 2 * lerp(.0, 1, sc), Y = Math.sin(a) * k * mh / 2 * sc; return [cx + X + (1 - sc) * -mw * .10, cy + Y - (1 - sc) * mh * .12, cz + md / 2 - md * 1.25 * w]; }, m, true, () => [0, 0]);
    h.quad([cx - mw * .46, cy - mh * .44, cz + md / 2 - .004], [cx + mw * .46, cy - mh * .44, cz + md / 2 - .004], [cx + mw * .46, cy + mh * .44, cz + md / 2 - .004], [cx - mw * .46, cy + mh * .44, cz + md / 2 - .004], { l: L.paint, c: [.8, .85, .9], k: K.chrome });
    if (mid && !old && !big && c.id !== 'eco') h.grid(6, 1, (u, v) => { const a = lerp(-.1, .75, u), k = Math.pow(Math.cos(a) ** ex + Math.abs(Math.sin(a)) ** ex, -1 / ex); void k; const w = .42 + .30 * (1 - u); const sc = Math.pow(1 - Math.pow(w, 2.3), 1 / 2.3); return [cx + mw * .505 * sc * Math.cos(a * .9) - (1 - sc) * mw * .1, cy + mh * (-.02 + v * .07), cz + md / 2 - md * 1.25 * w - .003]; }, CLEAR, true, () => [0, 0]);
    h.tube([[x - .02, y - .015, cz + .02], [x + .03, y - .008, cz], [cx - mw * .22, cy - mh * .34, cz - .005]], old ? .009 : .017, 8, old ? CR : BK);
  }
}
function bed(g: Geo, s: Skin) { const b = s.b, z0 = b.zd + .10, z1 = s.zr - .10, fl = .78, x = s.hw - .13, m: Mat = { l: L.corrugated, c: [.07, .07, .072], f: FL.grime }, cap: Mat = { l: L.plastic, c: [.03, .03, .03] }; g.quad([-x, fl, z1], [x, fl, z1], [x, fl, z0], [-x, fl, z0], m); mirror(g, h => { h.quad([x, fl, z0], [x, fl, z1], [x, b.deck - .01, z1], [x, b.deck - .01, z0], m); const n = 20; h.grid(n, 1, (u, v) => { const z = lerp(b.zd + .02, s.zr - .03, u), p = s.at(s.ts(Math.min(z, s.zr - .16)), s.ys(z)); return v < .5 ? [x - .01, s.ys(z) + .006, z] : [Math.max(p[0], x), s.ys(z) + .006, z]; }, cap, false); h.box(x - .10, fl, s.ra, .24, .20, .95, m, 'y'); }); g.quad([x, fl, z0], [-x, fl, z0], [-x, b.deck, z0], [x, b.deck, z0], { ...m }); g.quad([-x, fl, z0 - .001], [x, fl, z0 - .001], [x, b.deck, z0 - .001], [-x, b.deck, z0 - .001], m); g.quad([x, fl, z1], [-x, fl, z1], [-x, b.tail, z1], [x, b.tail, z1], m); g.box(0, b.tail - .02, s.zr - .09, x * 2, .03, .10, cap); g.box(0, b.deck, z0 - .03, x * 2, .02, .1, cap); }
/** Flattens a car into a single instanced mesh with wheel pivots for traffic and car parks. */
export function mergeCar(p: CarParts): THREE.BufferGeometry {
  const g = new Geo(); g.add(p.body); g.add(p.glass); const piv: number[] = new Array(g.p.length / 3 * 4).fill(0); p.wheelsAt.forEach((w, i) => { const n0 = g.p.length / 3; if (i % 2) { g.push().tr(...w); g.add(p.wheel); g.pop(); } else { const m = new Geo(); m.push().ry(Math.PI); m.add(p.wheel); m.pop(); g.push().tr(...w); g.add(m); g.pop(); } for (let k = n0; k < g.p.length / 3; k++) piv.push(w[0], w[1], w[2], i < 2 ? 2 : 1); }); const o = g.build(); o.setAttribute('aPiv', new THREE.BufferAttribute(new Float32Array(piv), 4)); return o;
}
