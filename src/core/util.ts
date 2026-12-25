export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;

/** Integer hash -> [0,1). Every random decision in the world derives from this, so a route seed always rebuilds the same road. */
export function hash(...n: number[]): number {
  let h = 0x9e3779b9;
  for (const v of n) { h ^= Math.floor(v) | 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13; }
  return (h >>> 0) / 4294967296;
}
export class Rng {
  s: number;
  constructor(...seed: number[]) { this.s = Math.floor(hash(...seed) * 4294967296) >>> 0; }
  next() { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: T[]): T { return a[Math.floor(this.next() * a.length)]; }
  sign() { return this.next() < .5 ? -1 : 1; }
}
/** 2D gradient noise in doubles; stable at any distance from the start of the route. */
const G2 = Array.from({ length: 32 }, (_, i) => [Math.cos(i / 32 * TAU), Math.sin(i / 32 * TAU)]);
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const g = (a: number, b: number, dx: number, dy: number) => {
    let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(seed | 0, 974711) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177);
    const v = G2[(h ^ (h >>> 16)) & 31]; return v[0] * dx + v[1] * dy;
  };
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  return 1.5 * lerp(lerp(g(xi, yi, xf, yf), g(xi + 1, yi, xf - 1, yf), u), lerp(g(xi, yi + 1, xf, yf - 1), g(xi + 1, yi + 1, xf - 1, yf - 1), u), v);
}
export function fbm2(x: number, y: number, oct: number, seed = 0) { let a = .5, s = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, y, seed + i * 17); x *= 2.03; y *= 2.03; a *= .5; } return s; }
export function ridged(x: number, y: number, oct: number, seed = 0) { let a = .5, s = 0, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise2(x, y, seed + i * 31)); n *= n; s += n * a * w; w = clamp(n * 1.6); x *= 2.07; y *= 2.07; a *= .5; } return s; }
export const fmtDist = (m: number, mi = false) => mi ? (m / 1609.344).toFixed(1) + ' mi' : (m / 1000).toFixed(1) + ' km';
export const fmtTime = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} h ${m} min` : m ? `${m} min` : `${Math.floor(s)} s`; };
export const nextFrame = () => new Promise<void>(r => setTimeout(r, 0));
