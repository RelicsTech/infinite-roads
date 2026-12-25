import * as THREE from 'three';
/** A far-distance copy of a mesh: vertices of the same material that fall in one small cell become one, and triangles that collapse are dropped. */
export function simplify(src: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const P = src.getAttribute('position'), N = src.getAttribute('normal'), names = Object.keys(src.attributes), keys = names.filter(n => !['position', 'normal', 'uv', 'aUv'].includes(n)).map(n => src.getAttribute(n)); const seen = new Map<string, number>(), keep: number[] = [], sum: number[] = [], to = new Uint32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), side = ax >= ay && ax >= az ? (nx > 0 ? 1 : 2) : ay >= az ? (ny > 0 ? 3 : 4) : nz > 0 ? 5 : 6;
    let k = `${Math.round(P.getX(i) / cell)},${Math.round(P.getY(i) / cell)},${Math.round(P.getZ(i) / cell)},${side}`; for (const a of keys) for (let c = 0; c < a.itemSize; c++) k += ',' + (a.array[i * a.itemSize + c]).toFixed(2); let j = seen.get(k); if (j === undefined) { j = keep.length; seen.set(k, j); keep.push(i); sum.push(0, 0, 0, 0); } to[i] = j; sum[j * 4] += P.getX(i); sum[j * 4 + 1] += P.getY(i); sum[j * 4 + 2] += P.getZ(i); sum[j * 4 + 3]++;
  }
  const g = new THREE.BufferGeometry(); for (const n of names) { const a = src.getAttribute(n) as THREE.BufferAttribute, o = new (a.array.constructor as any)(keep.length * a.itemSize); keep.forEach((i, j) => { for (let c = 0; c < a.itemSize; c++) o[j * a.itemSize + c] = n === 'position' ? sum[j * 4 + c] / sum[j * 4 + 3] : a.array[i * a.itemSize + c]; }); g.setAttribute(n, new THREE.BufferAttribute(o, a.itemSize, a.normalized)); }
  const I = src.index, idx: number[] = [], n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const [a, b, c] = [0, 1, 2].map(q => to[I ? I.getX(i + q) : i + q]); if (a !== b && b !== c && a !== c) idx.push(a, b, c); } g.setIndex(idx); g.computeBoundingSphere(); return g;
}
