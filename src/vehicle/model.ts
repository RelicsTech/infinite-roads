import * as THREE from 'three';
import { Geo } from '../render/geo';
import { mkMat } from '../render/shared';
import type { Materials } from '../render/materials';
import { CarParts, buildBody } from './body';
import { caliper } from './wheel';
import { Cabin } from './interior';
import { blob } from './blob';
import type { CarSpec } from './specs';
type V3 = [number, number, number];
const zp = (g: THREE.BufferGeometry) => { g.setAttribute('aPiv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 4), 4)); return g; };
/** One-off instanced mesh, so the player's car shares the traffic shader and paint tint. */
export function inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, depth?: THREE.Material) { const m = new THREE.InstancedMesh(geo, mat, n); const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), t = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); geo.setAttribute('aInst', a); geo.setAttribute('aTint', t); const I = new THREE.Matrix4(); for (let i = 0; i < n; i++) m.setMatrixAt(i, I); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; if (depth) m.customDepthMaterial = depth; return m; }
let glassMat: THREE.Material = null;
/** Exterior glazing for the hero car: tinted, and more mirror-like at grazing angles. */
export const carGlass = () => glassMat ||= mkMat({ transparent: true, depthWrite: false, color: 0x05080a, roughness: .03, metalness: 0, side: THREE.DoubleSide }, { key: 'cglass', defines: { ENVK: '1.' }, out: 'float gf=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),4.); gl_FragColor=vec4(gl_FragColor.rgb,mix(.70,.98,gf));' });
/** The player's car as separate movable parts: shell, four wheels, glazing, and a cabin built on demand. */
export class CarModel {
  root = new THREE.Group(); parts: CarParts; body: THREE.InstancedMesh; wheels: THREE.InstancedMesh; calipers: THREE.InstancedMesh; glass: THREE.Mesh; paint: V3; private m = new THREE.Matrix4(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private q = new THREE.Quaternion(); private one = new THREE.Vector3(1, 1, 1); private p = new THREE.Vector3(); steer = 0; spin = [0, 0, 0, 0]; travel = [0, 0, 0, 0]; cabin: Cabin; shade: THREE.Mesh;
  constructor(public spec: CarSpec, public mats: Materials, plate: number[]) {
    this.parts = buildBody(spec, plate, 1); this.body = inst(zp(this.parts.body.build()), mats.hero, 1, mats.carDepth); this.wheels = inst(zp(this.parts.wheel.build()), mats.hero, 4, mats.carDepth); this.calipers = inst(zp(caliper(spec).build()), mats.hero, 4); this.calipers.castShadow = false; this.root.add(this.calipers); this.glass = new THREE.Mesh(this.parts.glass.build(), carGlass()); this.glass.renderOrder = 5; this.root.add(this.body, this.wheels, this.glass); this.cabin = new Cabin(spec, this.parts.s, mats); this.root.add(this.cabin.root); this.shade = blob(spec.body.W, spec.body.L); this.root.add(this.shade); this.setPaint(spec.colors[0][1]); this.pose();
  }
  setPaint(c: V3) { this.paint = c; const t = this.body.geometry.getAttribute('aTint') as THREE.BufferAttribute; t.setXYZ(0, ...c); t.needsUpdate = true; }
  setSnow(k: number) { for (const w of [this.body, this.wheels]) { const a = w.geometry.getAttribute('aInst') as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) a.setW(i, k); a.needsUpdate = true; } }
  /** Wheel placement from suspension travel, steer angle and rotation. */
  pose() { this.parts.wheelsAt.forEach((w, i) => { const l = i % 2 === 0; this.e.set(-this.spin[i], (i < 2 ? -this.steer : 0), 0, 'YXZ'); this.q.setFromEuler(this.e); this.m.compose(this.p.set(w[0], w[1] + this.travel[i], w[2]), this.q, this.one); if (l) this.m.multiply(ROT); this.wheels.setMatrixAt(i, this.m); this.e.set(0, i < 2 ? -this.steer : 0, 0, 'YXZ'); this.q.setFromEuler(this.e); this.m.compose(this.p, this.q, this.one); if (l) this.m.multiply(ROT); this.calipers.setMatrixAt(i, this.m); }); this.wheels.instanceMatrix.needsUpdate = this.calipers.instanceMatrix.needsUpdate = true; }
  dispose() { this.root.removeFromParent(); this.cabin.dispose(); for (const o of [this.body, this.wheels, this.calipers, this.glass]) o.geometry.dispose(); this.body.dispose(); this.wheels.dispose(); this.calipers.dispose(); }
}
const ROT = new THREE.Matrix4().makeRotationY(Math.PI);
export const newGeo = () => new Geo();
