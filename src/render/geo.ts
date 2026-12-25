import * as THREE from 'three';
import { L, LSCALE } from './textures';
type V3 = [number, number, number]; export type Tint = number | V3;
export const hex = (c: number): V3 => { const f = (x: number) => Math.pow(x / 255, 2.2); return [f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255)]; };
/** Emission/behaviour kind stored per vertex and read by the uber shader. */
export const K = { none: 0, window: 1, lamp: 2, sign: 3, red: 4, yellow: 5, green: 6, walk: 7, always: 8, beacon: 9, glass: 10, chrome: 11, retro: 12, paint: 13, tail: 14, head: 15, turnL: 16, turnR: 17, rev: 18, rubber: 19, nosnow: 20, water: 21, pWalk: 22, shop: 23, display: 24 };
export const FL = { tint: 1, shelter: 2, grime: 4, twoSided: 8 };
export interface Mat { l: number; c?: Tint; k?: number; p?: number; f?: number; ao?: number; s?: number }
const c3 = (c: Tint | undefined): V3 => c === undefined ? [1, 1, 1] : typeof c === 'number' ? hex(c) : c;
/** Accumulates merged geometry in the uber-shader layout, with UVs derived from real-world metres. */
export class Geo {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; m: number[] = []; i: number[] = [];
  M = new THREE.Matrix4(); private st: THREE.Matrix4[] = []; private q = new THREE.Vector3(); private nm = new THREE.Matrix3(); private nd = true;
  push() { this.st.push(this.M.clone()); return this; } pop() { this.M = this.st.pop(); this.nd = true; return this; }
  tr(x: number, y: number, z: number) { this.M.multiply(new THREE.Matrix4().makeTranslation(x, y, z)); this.nd = true; return this; }
  ry(a: number) { this.M.multiply(new THREE.Matrix4().makeRotationY(a)); this.nd = true; return this; } rx(a: number) { this.M.multiply(new THREE.Matrix4().makeRotationX(a)); this.nd = true; return this; } rz(a: number) { this.M.multiply(new THREE.Matrix4().makeRotationZ(a)); this.nd = true; return this; }
  sc(x: number, y = x, z = x) { this.M.multiply(new THREE.Matrix4().makeScale(x, y, z)); this.nd = true; return this; }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, m: Mat, ao = 1) {
    const q = this.q.set(x, y, z).applyMatrix4(this.M); this.p.push(q.x, q.y, q.z);
    if (this.nd) { this.nm.getNormalMatrix(this.M); this.nd = false; } q.set(nx, ny, nz).applyMatrix3(this.nm).normalize(); this.n.push(q.x, q.y, q.z);
    this.u.push(u, w); const c = c3(m.c); this.c.push(c[0], c[1], c[2], ao * (m.ao ?? 1)); this.m.push(m.l, m.k || 0, m.p || 0, m.f || 0); return this.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  /** Quad from corner points (counter-clockwise seen from outside). */
  quad(a: V3, b: V3, c: V3, d: V3, m: Mat, uv?: number[], ao?: number[]) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; let l = Math.hypot(n[0], n[1], n[2]);
    if (l < 1e-9) { const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; n = [e1[1] * f[2] - e1[2] * f[1], e1[2] * f[0] - e1[0] * f[2], e1[0] * f[1] - e1[1] * f[0]]; l = Math.hypot(n[0], n[1], n[2]) || 1; }
    const s = 1 / (LSCALE[m.l] * (m.s || 1)); const w = Math.hypot(e1[0], e1[1], e1[2]) * s, hh = Math.hypot(e2[0], e2[1], e2[2]) * s;
    const ax = Math.abs(n[0] / l), ay = Math.abs(n[1] / l); let U = uv;
    if (!U) { if (ay > .7) U = [a[0] * s, a[2] * s, b[0] * s, b[2] * s, c[0] * s, c[2] * s, d[0] * s, d[2] * s]; else if (ax > .7) U = [a[2] * s, a[1] * s, b[2] * s, b[1] * s, c[2] * s, c[1] * s, d[2] * s, d[1] * s]; else if (Math.abs(n[2] / l) > .7) U = [a[0] * s, a[1] * s, b[0] * s, b[1] * s, c[0] * s, c[1] * s, d[0] * s, d[1] * s]; else U = [0, 0, w, 0, w, hh, 0, hh]; }
    const P = [a, b, c, d], ix = P.map((p, i) => this.v(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, U[i * 2], U[i * 2 + 1], m, ao ? ao[i] : 1));
    this.i.push(ix[0], ix[1], ix[2], ix[0], ix[2], ix[3]); return this;
  }
  /** Axis-aligned box; `skip` omits faces (string of xXyYzZ, lower = negative side). */
  box(x: number, y: number, z: number, w: number, h: number, d: number, m: Mat, skip = '') {
    const a = x - w / 2, b = x + w / 2, c = y, e = y + h, f = z - d / 2, g = z + d / 2;
    if (!skip.includes('Z')) this.quad([a, c, g], [b, c, g], [b, e, g], [a, e, g], m); if (!skip.includes('z')) this.quad([b, c, f], [a, c, f], [a, e, f], [b, e, f], m);
    if (!skip.includes('X')) this.quad([b, c, g], [b, c, f], [b, e, f], [b, e, g], m); if (!skip.includes('x')) this.quad([a, c, f], [a, c, g], [a, e, g], [a, e, f], m);
    if (!skip.includes('Y')) this.quad([a, e, g], [b, e, g], [b, e, f], [a, e, f], m); if (!skip.includes('y')) this.quad([a, c, f], [b, c, f], [b, c, g], [a, c, g], m); return this;
  }
  /** Box with rounded edges: used for anything seen from the driver's seat. */
  rbox(x: number, y: number, z: number, w: number, h: number, d: number, r: number, m: Mat, seg = 2) {
    r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4); const N = seg * 2 + 1, s = 1 / (LSCALE[m.l] * (m.s || 1)), hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, cy = y + h / 2;
    const F: [V3, V3, V3][] = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[1, 0, 0], [0, 0, 1], [0, -1, 0]]];
    for (const [U, V, W] of F) {
      const base = this.p.length / 3;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const sd = (k: number) => k <= seg ? [-1, -Math.tan((1 - k / seg) * Math.PI / 4)] : [1, Math.tan((k - seg - 1) / seg * Math.PI / 4)];
        const [sx, ox] = sd(i), [sy, oy] = sd(j); const nx = U[0] * ox + V[0] * oy + W[0], ny = U[1] * ox + V[1] * oy + W[1], nz = U[2] * ox + V[2] * oy + W[2], l = Math.hypot(nx, ny, nz);
        const cx = (U[0] * sx + V[0] * sy + W[0]) * hx, cyy = (U[1] * sx + V[1] * sy + W[1]) * hy, cz = (U[2] * sx + V[2] * sy + W[2]) * hz;
        const px = cx + nx / l * r, py = cyy + ny / l * r, pz = cz + nz / l * r;
        this.v(x + px, cy + py, z + pz, nx / l, ny / l, nz / l, (px * U[0] + py * U[1] + pz * U[2]) * s, (px * V[0] + py * V[1] + pz * V[2]) * s, m);
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i; this.i.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1); }
    } return this;
  }
  /** Surface of revolution around Y. pts = [radius, y][] */
  lathe(pts: [number, number][], seg: number, m: Mat, a0 = 0, a1 = Math.PI * 2) {
    const base = this.p.length / 3, s = 1 / (LSCALE[m.l] * (m.s || 1)); let run = 0;
    for (let j = 0; j < pts.length; j++) {
      const p0 = pts[Math.max(0, j - 1)], p1 = pts[Math.min(pts.length - 1, j + 1)]; let nr = p1[1] - p0[1], ny = p0[0] - p1[0]; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; if (j) run += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
      for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), t = Math.sin(a); this.v(pts[j][0] * c, pts[j][1], pts[j][0] * t, nr * c, ny, nr * t, a * Math.max(.05, pts[j][0]) * s, run * s, m); }
    }
    for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; this.i.push(a, b, a + 1, b, b + 1, a + 1); } return this;
  }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, m: Mat, cap = true) { this.push().tr(x, y, z); const p: [number, number][] = [[r0, 0], [r1, h]]; this.lathe(p, seg, m); if (cap) { this.lathe([[r1, h], [1e-4, h]], seg, m); } return this.pop(); }
  /** Tube swept along a polyline. */
  tube(pts: V3[], r: number | ((t: number) => number), seg: number, m: Mat, closed = false) {
    const base = this.p.length / 3, n = pts.length, s = 1 / (LSCALE[m.l] * (m.s || 1)); let U = new THREE.Vector3(0, 1, 0); const T = new THREE.Vector3(), R = new THREE.Vector3(); let run = 0;
    for (let j = 0; j < n; j++) {
      const a = pts[closed ? (j - 1 + n - 1) % (n - 1) : Math.max(0, j - 1)], b = pts[closed ? (j + 1) % (n - 1) : Math.min(n - 1, j + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (Math.abs(T.dot(U)) > .98) U = Math.abs(T.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); R.crossVectors(T, U).normalize(); const V = new THREE.Vector3().crossVectors(R, T); U = V.clone();
      const rr = typeof r === 'number' ? r : r(j / (n - 1)); if (j) run += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]);
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), q = Math.sin(t); const nx = R.x * c + V.x * q, ny = R.y * c + V.y * q, nz = R.z * c + V.z * q; this.v(pts[j][0] + nx * rr, pts[j][1] + ny * rr, pts[j][2] + nz * rr, nx, ny, nz, i / seg * Math.max(.1, 6.28 * rr * s), run * s, m); }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; this.i.push(a, a + 1, b, a + 1, b + 1, b); } return this;
  }
  /** Smooth grid surface from a position function. */
  grid(nu: number, nv: number, f: (u: number, v: number) => V3 | null, m: Mat | ((u: number, v: number) => Mat), flip = false, uv?: (u: number, v: number, p: V3) => [number, number], ao?: (u: number, v: number) => number) {
    const P: V3[] = [], base = this.p.length / 3; const at = (i: number, j: number) => f(i / nu, j / nv) as V3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at(i, j));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const g = (a: number, b: number) => P[Math.min(nv, Math.max(0, b)) * (nu + 1) + Math.min(nu, Math.max(0, a))]; const a = g(i - 1, j), b = g(i + 1, j), c = g(i, j - 1), d = g(i, j + 1), p = g(i, j);
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let n = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]]; const l = Math.hypot(n[0], n[1], n[2]) || 1, sg = flip ? -1 : 1;
      const M = typeof m === 'function' ? m(i / nu, j / nv) : m, s = 1 / (LSCALE[M.l] * (M.s || 1)); const w = uv ? uv(i / nu, j / nv, p) : [p[0] * s + p[2] * s, p[1] * s + p[2] * s * .3]; this.v(p[0], p[1], p[2], n[0] / l * sg, n[1] / l * sg, n[2] / l * sg, w[0], w[1], M, ao ? ao(i / nu, j / nv) : 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) this.i.push(a, c, b, b, c, d); else this.i.push(a, b, c, b, d, c); } return this;
  }
  /** Flat polygon in XY (z = const) extruded backwards by `d`. */
  extrude(poly: [number, number][], z: number, d: number, m: Mat, side?: Mat) {
    const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1]))), t = THREE.ShapeUtils.triangulateShape(sh.getPoints(), []), s = 1 / (LSCALE[m.l] * (m.s || 1)); const cw = THREE.ShapeUtils.area(sh.getPoints()) < 0; const pp = cw ? [...poly].reverse() : poly;
    const tt = cw ? THREE.ShapeUtils.triangulateShape(pp.map(p => new THREE.Vector2(p[0], p[1])), []) : t;
    for (const [zz, sg] of [[z, 1], [z - d, -1]]) { const b = this.p.length / 3; pp.forEach(p => this.v(p[0], p[1], zz, 0, 0, sg, p[0] * s, p[1] * s, m)); tt.forEach(f => sg > 0 ? this.i.push(b + f[0], b + f[1], b + f[2]) : this.i.push(b + f[0], b + f[2], b + f[1])); }
    for (let i = 0; i < pp.length; i++) { const a = pp[i], b = pp[(i + 1) % pp.length]; this.quad([a[0], a[1], z], [a[0], a[1], z - d], [b[0], b[1], z - d], [b[0], b[1], z], side || m); } return this;
  }
  add(g: Geo) { const b = this.p.length / 3, q = this.q; this.nm.getNormalMatrix(this.M); this.nd = false; for (let i = 0; i < g.p.length; i += 3) { q.set(g.p[i], g.p[i + 1], g.p[i + 2]).applyMatrix4(this.M); this.p.push(q.x, q.y, q.z); q.set(g.n[i], g.n[i + 1], g.n[i + 2]).applyMatrix3(this.nm).normalize(); this.n.push(q.x, q.y, q.z); } const cat = (a: number[], c: number[], o = 0) => { for (let i = 0; i < c.length; i++) a.push(c[i] + o); }; cat(this.u, g.u); cat(this.c, g.c); cat(this.m, g.m); cat(this.i, g.i, b); return this; }
  /** Bakes ambient darkening towards the ground / under ledges into vertex AO. */
  groundAO(h = 1.2, k = .55) { for (let i = 0; i < this.p.length / 3; i++) { const y = this.p[i * 3 + 1]; if (y < h) this.c[i * 4 + 3] *= k + (1 - k) * Math.max(0, y) / h; } return this; }
  get tris() { return this.i.length / 3; }
  build() {
    const g = new THREE.BufferGeometry(), nv = this.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    const n = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) n[i * 4 + k] = Math.round(this.n[i * 3 + k] * 127); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); const c = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) c[i * 4 + k] = Math.min(255, Math.round(Math.sqrt(Math.max(0, this.c[i * 4 + k]) * .5) * 255)); c[i * 4 + 3] = Math.min(255, Math.round(this.c[i * 4 + 3] * 255)); }
    g.setAttribute('aCol', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.m), 4)); g.setIndex(nv > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
/** UV rectangle inside the sign atlas mapped onto a front-facing quad. */
export function signQuad(g: Geo, x: number, y: number, z: number, w: number, h: number, r: number[], kind = K.retro, f = 0) { g.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], { l: L.sign, k: kind, f }, [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]]); }
