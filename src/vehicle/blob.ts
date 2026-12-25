import * as THREE from 'three';
import { mkMat } from '../render/shared';
/** Soft occlusion under vehicles: the part of the contact shadow that sky light, not sunlight, would leave. */
let mat: THREE.Material;
export const blobMat = () => mat ||= mkMat({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }, { key: 'blob', vPars: 'varying vec2 vU; varying vec3 vSz;', vMain: 'vU=position.xz*2.;\n#ifdef USE_INSTANCING\nvSz=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));\n#else\nvSz=vec3(length(modelMatrix[0].xyz),1.,length(modelMatrix[2].xyz));\n#endif\n', fPars: 'varying vec2 vU; varying vec3 vSz;', color: 'vec2 e=(1.-abs(vU))*vSz.xz*.5; vec2 k=smoothstep(vec2(0.),vec2(.62),e); float a=k.x*k.y; a=a*a*(3.-2.*a); diffuseColor=vec4(0.,0.,0.,a*.93);', out: 'gl_FragColor.rgb=vec3(0.);' });
export const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export function blob(w: number, l: number) { const m = new THREE.Mesh(blobGeo, blobMat()); m.scale.set(w + .5, 1, l + .5); m.position.y = .012; m.renderOrder = 2; return m; }
