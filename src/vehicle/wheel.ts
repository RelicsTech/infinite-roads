import { lerp } from '../core/util';
import { FL, Geo, K, Mat } from '../render/geo';
import { L } from '../render/textures';
import { CR, DARK } from './shapes';
import type { CarSpec } from './specs';
type P2 = [number, number];
const RB: Mat = { l: L.plastic, c: [.016, .016, .017], k: K.rubber };
/** Rim designs: spokes, hub and rim half-widths, how far each pair splits, and finish. */
const RIM: Record<string, { n: number; w0: number; w1: number; split: number; lean: number; dish: number; m: Mat; lip: Mat; k: number }> = {
  hatch: { n: 5, w0: .020, w1: .022, split: .17, lean: .05, dish: .16, m: { l: L.paint, c: [.62, .63, .65], k: K.chrome }, lip: { l: L.paint, c: [.02, .02, .022], k: K.paint }, k: .74 },
  euro: { n: 7, w0: .014, w1: .013, split: .15, lean: 0, dish: .20, m: { l: L.paint, c: [.66, .67, .69], k: K.chrome }, lip: CR, k: .765 },
  lux: { n: 12, w0: .011, w1: .009, split: .075, lean: 0, dish: .13, m: { l: L.paint, c: [.78, .79, .80], k: K.chrome }, lip: CR, k: .775 },
  suv: { n: 5, w0: .030, w1: .026, split: .19, lean: 0, dish: .13, m: { l: L.paint, c: [.50, .51, .53], k: K.chrome }, lip: { l: L.paint, c: [.03, .03, .032], k: K.paint }, k: .74 },
  van: { n: 8, w0: .020, w1: .030, split: 0, lean: 0, dish: .10, m: { l: L.paint, c: [.42, .43, .44], k: K.chrome }, lip: { l: L.paint, c: [.30, .31, .32], k: K.paint }, k: .66 },
  truck: { n: 10, w0: .024, w1: .040, split: 0, lean: 0, dish: .34, m: { l: L.paint, c: [.34, .35, .36], k: K.paint }, lip: { l: L.paint, c: [.26, .27, .28], k: K.paint }, k: .57 },
  sport: { n: 10, w0: .013, w1: .009, split: .11, lean: 0, dish: .30, m: { l: L.paint, c: [.045, .045, .048], k: K.paint }, lip: { l: L.paint, c: [.35, .35, .36], k: K.chrome }, k: .795 },
  pickup: { n: 6, w0: .042, w1: .050, split: 0, lean: 0, dish: .17, m: { l: L.paint, c: [.74, .75, .77], k: K.chrome }, lip: CR, k: .63 },
};
/** Tyre with tread blocks and a stepped sidewall, brake disc, and a rim design per car. Outer face towards +x. */
export function wheel(c: Pick<CarSpec, 'id'> & { body: { r: number; ww: number } }, q = 1): Geo {
  const R = c.body.r, w = c.body.ww, g = new Geo(), hi = q > .6;
  if (q < .35) { g.push().rz(-Math.PI / 2); g.lathe([[R * .70, -w * .5], [R, -w * .4], [R, w * .4], [R * .70, w * .5]], 12, RB); g.lathe([[R * .70, w * .46], [R * .55, w * .30], [.0005, w * .34]], 12, { l: L.paint, c: c.id === 'sport' ? [.05, .05, .05] : [.30, .31, .32] }); g.pop(); return g; }
  const old = c.id === 'sov' || c.id === 'eco', S = RIM[c.id] || RIM.euro, rr = R * (c.id === 'sov' ? .60 : c.id === 'eco' ? .63 : S.k), sg = hi ? 56 : 20; g.push().rz(-Math.PI / 2);
  const T: P2[] = [[rr, -w * .46], [rr + .010, -w * .50], [lerp(rr, R, .45), -w * .535], [R * .94, -w * .505], [R * .985, -w * .42], [R, -w * .34], [R, -w * .115], [R * .982, -w * .11], [R * .982, -w * .075], [R, -w * .07], [R, w * .07], [R * .982, w * .075], [R * .982, w * .11], [R, w * .115], [R, w * .34], [R * .985, w * .42], [R * .94, w * .505], [lerp(rr, R, .62), w * .530], [lerp(rr, R, .58), w * .538], [lerp(rr, R, .40), w * .536], [lerp(rr, R, .36), w * .528], [rr + .012, w * .505], [rr + .002, w * .47]]; g.lathe(T, sg, RB);
  if (hi) for (let i = 0; i < 60; i++) { g.push().ry(i / 60 * Math.PI * 2); for (const s of [-1, 1]) g.box(R * .9925, s * w * .30 - .02, s * .004, .012, w * .15, .007, { ...RB, c: [.003, .003, .003] }, 'xy'); g.pop(); }
  // barrel, back plate and disc
  const steel: Mat = { l: L.paint, c: c.id === 'sov' ? [.42, .43, .43] : [.25, .25, .26], k: K.paint }, lip = old ? steel : S.lip; g.lathe([[rr + .006, w * .470], [rr + .004, w * .496], [rr - .004, w * .500], [rr * .965, w * .480], [rr * .945, w * .42]], sg, lip); g.lathe([[rr * .945, w * .42], [rr * .93, w * .1], [rr * .93, -w * .42]], sg, { ...DARK, c: [.05, .05, .052], ao: .7 }); g.lathe([[rr * .94, -w * .16], [.02, -w * .16]], hi ? 32 : 12, DARK);
  if (!old) { g.lathe([[rr * .80, -w * .10], [rr * .80, -w * .03], [rr * .795, -w * .022], [rr * .44, -w * .022], [rr * .43, w * .02], [rr * .2, w * .02]], hi ? 40 : 14, { l: L.paint, c: [.36, .35, .34], k: K.chrome }); if (hi) for (let i = 0; i < 24; i++) for (let j = 0; j < 3; j++) { g.push().ry(i / 24 * 6.2832 + j * .07); g.box(rr * (.52 + j * .10), -w * .022, 0, .006, .0008, .006, DARK, 'y'); g.pop(); } }
  if (c.id === 'sov') { g.lathe([[rr * .95, w * .42], [rr * .93, w * .30], [rr * .86, w * .22], [rr * .72, w * .20], [rr * .52, w * .33], [rr * .30, w * .30]], sg, steel); g.lathe([[rr * .46, w * .31], [rr * .455, w * .38], [rr * .42, w * .43], [rr * .30, w * .50], [.0005, w * .535]], hi ? 30 : 12, CR); if (hi) for (let i = 0; i < 14; i++) { g.push().ry(i / 14 * 6.2832); g.rbox(rr * .775, w * .19, 0, .034, .012, .020, .005, { l: L.paint, c: [.008, .008, .008] }, 1); g.pop(); } }
  else if (c.id === 'eco') { const cv: Mat = { l: L.paint, c: [.42, .43, .44], k: K.paint }; g.lathe([[rr * .985, w * .47], [rr * .95, w * .515], [rr * .80, w * .50], [rr * .55, w * .47], [rr * .34, w * .50], [rr * .26, w * .53], [.0005, w * .54]], sg, cv); if (hi) for (let i = 0; i < 12; i++) { g.push().ry(i / 12 * 6.2832); g.rbox(rr * .72, w * .478, 0, rr * .25, .012, .024, .005, { l: L.paint, c: [.014, .014, .014] }, 1); g.pop(); } }
  else {
    const face = (k: number) => w * lerp(.47 - S.dish, .465, Math.pow(k, .75)), a = rr * .15, d = rr * .965, ns = hi ? 7 : 3;
    for (let i = 0; i < S.n; i++) for (const e of S.split ? [-1, 1] : [0]) {
      const A = i / S.n * 6.2832, wd = hi ? 1 : 1.25; const at = (k: number, side: number, dy: number): [number, number, number] => { const r = lerp(a, d, k), ph = A + e * S.split * Math.pow(k, .8) + S.lean * k + (S.split ? e * .055 * (1 - k) : 0), hw = lerp(S.w0, S.w1, k) * wd * (1 + .5 * Math.max(0, k - .86) / .14) * (1 + .4 * Math.max(0, .16 - k) / .16); const x = r, z = side * hw; return [x * Math.cos(ph) - z * Math.sin(ph), face(k) + dy, x * Math.sin(ph) + z * Math.cos(ph)]; };
      g.grid(4, ns, (u, v) => { const s = u * 2 - 1, cr = .0035 * (1 - s * s) - (Math.abs(s) > .9 ? .003 : 0); return at(v, s, cr); }, S.m, false, () => [0, 0]);
      for (const s of [-1, 1]) g.grid(1, ns, (u, v) => { const p = at(v, s * (1 - .25 * u), -.003 - u * w * lerp(.20, .14, v)); return p; }, { ...S.m, ao: .55 }, s > 0, () => [0, 0]);
    }
    g.lathe([[rr * .24, face(0) - w * .2], [rr * .235, face(0) - .004], [rr * .21, face(0) + .004], [rr * .155, face(0) + .006], [rr * .15, face(0) + .002]], hi ? 28 : 12, S.m); g.lathe([[rr * .15, face(0) + .003], [rr * .13, face(0) + .010], [.0005, face(0) + .012]], hi ? 24 : 8, { l: L.paint, c: [.012, .012, .014], k: K.paint }); if (hi) { g.lathe([[rr * .085, face(0) + .0115], [rr * .08, face(0) + .0135], [rr * .062, face(0) + .0135], [rr * .058, face(0) + .012]], 20, CR); const nb = c.id === 'pickup' ? 6 : 5; for (let i = 0; i < nb; i++) { const p = (i + .5) / nb * 6.2832; g.cyl(Math.cos(p) * rr * .195, face(0) - .002, Math.sin(p) * rr * .195, .0065, .006, .010, 6, DARK); } }
  }
  g.pop(); return g;
}
/** Brake caliper: follows the steering but not the spin. */
export function caliper(c: CarSpec): Geo { const g = new Geo(), S = RIM[c.id]; if (!S || c.id === 'pickup') return g; const rr = c.body.r * S.k, w = c.body.ww, m: Mat = { l: L.paint, c: { sport: [.62, .42, .01], euro: [.03, .10, .30], lux: [.10, .10, .11], suv: [.10, .10, .11], hatch: [.42, .02, .015] }[c.id] as any, k: K.paint, f: FL.shelter }; g.push().rz(-Math.PI / 2); for (let i = -3; i <= 3; i++) { g.push().ry(i * .13 + Math.PI * .5 + 1.2); g.rbox(rr * .69, -w * .13, 0, rr * .32, w * .16, rr * .13, .008, m, 1); g.pop(); } g.pop(); return g; }
