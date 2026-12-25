import * as THREE from 'three';
import { clamp } from '../core/util';
export const ST = 13; // x y z ry sx sy sz seed phase r g b shear
export interface PropDef { lods: { geo: THREE.BufferGeometry; mat: THREE.Material; depth?: THREE.Material; dist: number; cast?: boolean }[]; max: number; grow?: boolean; r?: number; cls?: 'veg' | 'detail' | 'big' }
export class InstSet { data = new Map<string, number[]>(); constructor(public x: number, public z: number, public r: number) { } add(t: string, v: number[]) { let a = this.data.get(t); if (!a) this.data.set(t, a = []); for (let i = 0; i < ST; i++) a.push(v[i] || 0); } }
class Buf {
  mesh: THREE.InstancedMesh; n = 0; cap = 0;
  constructor(public scene: THREE.Object3D, public geo: THREE.BufferGeometry, public mat: THREE.Material, public depth: THREE.Material, public cast: boolean, cap: number) { this.geo = geo.clone(); this.make(cap); }
  make(cap: number) {
    const old = this.mesh; const im = this.mesh = new THREE.InstancedMesh(this.geo, this.mat, cap); const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), t = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); a.setUsage(THREE.DynamicDrawUsage); t.setUsage(THREE.DynamicDrawUsage); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (old) { (im.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array); a.array.set(this.geo.getAttribute('aInst').array); t.array.set(this.geo.getAttribute('aTint').array); this.scene.remove(old); old.dispose(); const g = this.geo.clone(); this.geo.dispose(); this.geo = g; im.geometry = g; }
    this.geo.setAttribute('aInst', a); this.geo.setAttribute('aTint', t); im.frustumCulled = false; im.castShadow = this.cast; im.receiveShadow = true; if (this.depth) im.customDepthMaterial = this.depth; im.count = 0; im.matrixAutoUpdate = false; this.cap = cap; this.scene.add(im);
  }
  push(d: ArrayLike<number>, o: number, ox: number, oz: number, k: number) {
    if (this.n >= this.cap) this.make(this.cap * 2); const m = this.mesh.instanceMatrix.array as Float32Array, i = this.n * 16, c = Math.cos(d[o + 3]), s = Math.sin(d[o + 3]), sx = d[o + 4] * k, sy = d[o + 5] * k, sz = d[o + 6] * k;
    m[i] = c * sx; m[i + 1] = d[o + 12] * sx; m[i + 2] = -s * sx; m[i + 3] = 0; m[i + 4] = 0; m[i + 5] = sy; m[i + 6] = 0; m[i + 7] = 0; m[i + 8] = s * sz; m[i + 9] = 0; m[i + 10] = c * sz; m[i + 11] = 0; m[i + 12] = d[o] - ox; m[i + 13] = d[o + 1]; m[i + 14] = d[o + 2] - oz; m[i + 15] = 1;
    const a = this.geo.getAttribute('aInst').array as Float32Array, t = this.geo.getAttribute('aTint').array as Float32Array, q = this.n * 4, p = this.n * 3; a[q] = d[o + 7]; a[q + 1] = d[o + 8]; a[q + 2] = 0; a[q + 3] = 1; t[p] = d[o + 9]; t[p + 1] = d[o + 10]; t[p + 2] = d[o + 11]; this.n++;
  }
  flush() { const im = this.mesh; im.count = this.n; im.visible = this.n > 0; if (this.n) for (const [a, k] of [[im.instanceMatrix, 16], [this.geo.getAttribute('aInst'), 4], [this.geo.getAttribute('aTint'), 3]] as any) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; } }
}
/** Every repeated object in the world is drawn from here: one instanced draw per type and LOD, refilled as the camera moves. */
export class Pools {
  defs = new Map<string, { def: PropDef; bufs: Buf[] }>(); last = { x: 1e9, z: 1e9, a: 9 }; dirty = true; scale = { veg: 1, detail: 1, big: 1 }; lodScale = 1; vegKeep = 1;
  constructor(public scene: THREE.Object3D) { }
  define(name: string, def: PropDef) { this.defs.set(name, { def, bufs: def.lods.map(l => new Buf(this.scene, l.geo, l.mat, l.depth, l.cast !== false, 16)) }); }
  clear() { for (const d of this.defs.values()) for (const b of d.bufs) { this.scene.remove(b.mesh); b.mesh.dispose(); b.geo.dispose(); } this.defs.clear(); this.dirty = true; }
  update(sets: Iterable<InstSet>, cx: number, cz: number, fx: number, fz: number, ox: number, oz: number, viewMax: number) {
    const a = Math.atan2(fx, fz), L = this.last; let da = Math.abs(a - L.a); if (da > Math.PI) da = 2 * Math.PI - da; if (!this.dirty && Math.hypot(cx - L.x, cz - L.z) < 5 && da < .12) return; this.dirty = false; L.x = cx; L.z = cz; L.a = a;
    for (const d of this.defs.values()) for (const b of d.bufs) b.n = 0;
    for (const s of sets) {
      const dx = s.x - cx, dz = s.z - cz, dd = Math.hypot(dx, dz); if (dd - s.r > viewMax) continue; const fwd = dx * fx + dz * fz; if (dd - s.r > 90 && fwd + s.r < -40) { if (dd - s.r > 170) continue; } else if (dd - s.r > 130 && (fwd + s.r * 1.5) < .42 * (dd - s.r)) continue;
      for (const [t, arr] of s.data) {
        const p = this.defs.get(t); if (!p) continue; const tw = this.defs.get(t + '~w'); const def = p.def, max = Math.min(viewMax, def.max * this.scale[def.cls || 'detail']); if (dd - s.r > max) continue; const lk = this.lodScale;
        for (let o = 0, idx = 0; o < arr.length; o += ST, idx++) {
          const ex = arr[o] - cx, ez = arr[o + 2] - cz, d = Math.sqrt(ex * ex + ez * ez); if (d > max) continue; if (def.cls === 'veg' && arr[o + 7] > this.vegKeep) continue;
          let l = 0; while (l < def.lods.length - 1 && d > def.lods[l].dist * lk) l++; const k = def.grow ? clamp((max - d) / (max * .12)) : 1; const kk = k * k * (3 - 2 * k) || .001; p.bufs[l].push(arr, o, ox, oz, kk); if (tw && l === 0) tw.bufs[0].push(arr, o, ox, oz, kk);
        }
      }
    }
    for (const d of this.defs.values()) for (const b of d.bufs) b.flush();
  }
}
