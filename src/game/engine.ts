import * as THREE from 'three';
import { clamp, damp, nextFrame } from '../core/util';
import { G } from '../render/shared';
import { Textures } from '../render/textures';
import { Materials } from '../render/materials';
import { Atlas, buildDecals, buildLeafAtlas } from '../render/atlas';
import { LightGrid, Sky } from '../render/sky';
import { Gfx, Pipeline } from '../render/pipeline';
import { Cascades } from '../render/lights';
import { World } from '../world/world';
import { TreeLib } from '../world/trees';
import { biome } from '../world/biomes';
import { Traffic } from '../world/traffic';
export interface Quality extends Gfx { tex: number; roadTex: number; aniso: number; shadow: number; shadowDist: number; view: number; detail: number; veg: number; grass: number; particles: number; parallax: boolean; leaf: number; fov: number; fps: number; vsync: boolean; adaptive: boolean; mirrors: number; weatherFx: boolean; refl: number }
/** Owns GPU state: renderer, materials, sky, lights, world streaming and the frame graph. Knows nothing about menus or scoring. */
export class Engine {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(62, 1.78, .07, 9000); tex = new Textures(); mats: Materials; atlas = new Atlas(2048); sky: Sky; grid: LightGrid; pipe: Pipeline; csm: Cascades; world: World; trees = new TreeLib(); traffic: Traffic; q: Quality; ready = false; W = 1280; H = 720; time = 0; gpu = ''; near = 2.4; glass: { scene: THREE.Scene } | null = null; skyOcc = 1; spot: { p: THREE.Vector3; d: THREE.Vector3; c: THREE.Color } = { p: new THREE.Vector3(), d: new THREE.Vector3(0, 0, -1), c: new THREE.Color(0, 0, 0) }; carDelta = new THREE.Matrix4(); fade = 1; scaleDyn = 1; private bakedLeaf = 0; focus = 8;
  extraLights: ((g: LightGrid) => void)[] = [];
  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false }); const r = this.r; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.autoClear = true; r.setPixelRatio(1); r.info.autoReset = false; r.debug.checkShaderErrors = true;
    const gl = r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER)); this.scene.fog = new THREE.FogExp2(0, .0001); this.scene.matrixWorldAutoUpdate = true; this.cam.layers.enable(1);
  }
  async init(q: Quality, tick: (f: number, s: string) => void) {
    this.q = q; const r = this.r; await this.tex.loadPhotos('./', (f, n) => tick(f * .35, 'Loading surface scans  ' + n)); this.mats = new Materials(this.tex); await this.tex.bake(r, q.tex, q.roadTex, q.aniso, f => tick(.35 + f * .25, 'Baking materials on the GPU')); this.mats.setRoad(this.tex);
    G.uAtlas.value = this.atlas.tex; this.mats.dec.value = buildDecals(); tick(.62, 'Pressing leaves'); await nextFrame(); this.leaf(q.leaf); await this.trees.bake(r, this.mats, q.leaf >= 512 ? 512 : 256, f => tick(.62 + f * .3, 'Growing trees'));
    this.sky = new Sky(r, this.scene); this.grid = new LightGrid(); this.pipe = new Pipeline(r); this.csm = new Cascades(this.scene); this.world = new World(this.scene, this.mats, this.atlas); this.traffic = new Traffic(this.world, this.mats, this.atlas, this.scene); this.extraLights.push(g => this.traffic.lights(g, this.cam.matrixWorld.elements[12], this.cam.matrixWorld.elements[14])); this.apply(q); this.ready = true; tick(1, 'Ready');
  }
  private leaf(s: number) { if (this.bakedLeaf === s) return; const o = (this.mats.fol as any).uLeaf.value; const rt = buildLeafAtlas(this.r, this.tex.photos, s); (this.mats.fol as any).uLeaf.value = rt.texture; o?.dispose(); this.bakedLeaf = s; }
  /** Every graphics option ends up here. Cheap ones apply immediately; texture sizes re-bake. */
  async apply(q: Quality) { this.q = q; if (this.tex.size !== q.tex || (this.tex.road.c.image as any).width !== q.roadTex) { await this.tex.bake(this.r, q.tex, q.roadTex, q.aniso); this.mats.setRoad(this.tex); } this.tex.setAniso(this.r, q.aniso); this.leaf(q.leaf); this.csm?.config(q.shadow || 512, q.shadowDist, q.shadow > 0); G.uShTaps.value = q.shadow >= 4096 ? 12 : q.shadow >= 2048 ? 8 : 4; G.uParallax.value = q.parallax ? 1 : 0; const w = this.world; if (w) { w.view = q.view; w.ahead = clamp(q.view, 350, 1100); w.pools.scale.detail = .55 + q.detail * .5; w.pools.scale.big = .8 + q.detail * .2; w.pools.scale.veg = .6 + q.veg * .4; w.pools.lodScale = .5 + q.detail * .5; w.pools.vegKeep = clamp(q.veg); w.vegK = q.veg; w.grassK = q.grass; (this.mats.fol as any).uGrassR.value = 30 + q.grass * 45; w.pools.dirty = true; if (w.terrain) w.terrain.detail = .75 + q.detail * .3; } if (this.sky) this.sky.envEvery = [5, 1.5, .5][q.refl] ?? 1.5; this.resize(this.W, this.H); }
  resize(W: number, H: number) { this.W = Math.max(64, Math.round(W)); this.H = Math.max(64, Math.round(H)); this.r.setSize(this.W, this.H, false); this.cam.aspect = this.W / this.H; this.pipe?.size(this.W, this.H, { ...this.q, scale: this.q.scale * this.scaleDyn }); }
  grassToggle(k: number) { this.world.grassK = k; }
  async load(id: string, seed: number, density: number, o: { weather: string; time: number }, tick: (f: number, s: string) => void) {
    const b = biome(id), w = this.world; this.sky.biome = b; w.clear(); this.atlas.reset(); tick(.02, 'Surveying the route'); await nextFrame(); w.start(b, seed, density); w.terrain.detail = .75 + this.q.detail * .3; tick(.06, 'Painting signs and shop fronts'); await nextFrame(); b.setup?.(w); tick(.14, 'Parking the locals'); await nextFrame(); this.traffic.load(seed); tick(.2, 'Raising buildings'); await nextFrame(); const names = new Set<string>(); for (const t of b.trees) names.add(t[0]); for (const t of b.under || []) names.add(t[0]); for (const n of this.trees.geos.keys()) names.add(n); this.trees.define(w.pools, this.mats, names); this.sky.time = o.time; this.sky.setWeather(o.weather, true); this.sky.exposure = 0; tick(.28, 'Planting the verges');
  }
  /** Builds everything visible from the start position, yielding to the page so the progress bar is honest. */
  async furnish(s: number, tick: (f: number, s: string) => void) { const w = this.world, p = w.road.pos(s); let f = 0, g = 0; while (f < .995 && g++ < 3000) { f = w.update(p.x, p.z, s, Math.sin(p.h), -Math.cos(p.h), 28); tick(f, f < .5 ? 'Laying asphalt' : f < .85 ? 'Furnishing the roadside' : 'Letting the forest grow'); await nextFrame(); } }
  private v = new THREE.Vector3(); private v2 = new THREE.Vector3();
  update(dt: number) { this.time += dt; G.uTime.value = this.time % 7200; const c = this.v.setFromMatrixPosition(this.cam.matrixWorld); this.sky.skyOcc = this.skyOcc; this.sky.heading = Math.atan2(-this.cam.matrixWorld.elements[8], -this.cam.matrixWorld.elements[10]); this.sky.update(dt, c, this.time); }
  lamps() {
    const g = this.grid, w = this.world, c = this.v.setFromMatrixPosition(this.cam.matrixWorld), ox = w.ox, oz = w.oz; g.begin(c.x, c.z); for (const f of this.extraLights) f(g); const n = G.uNight.value; const L: { d: number; l: any }[] = []; const f = this.v2.set(-this.cam.matrixWorld.elements[8], 0, -this.cam.matrixWorld.elements[10]);
    for (const ch of w.chunks.values()) for (const l of ch.lamps) { if (n < .02 && !l.always) continue; const dx = l.x - ox - c.x, dz = l.z - oz - c.z, d = Math.hypot(dx, dz); if (d > 300 || (d > 60 && dx * f.x + dz * f.z < -l.r)) continue; L.push({ d, l }); } L.sort((a, b) => a.d - b.d); let k = 0; const U = this.pipe.U;
    for (const { l } of L) { const m = l.always ? Math.max(n, .6) : n; g.add(l.x - ox, l.y, l.z - oz, l.r, l.c[0] * m, l.c[1] * m, l.c[2] * m, l.dir[0], l.dir[1], l.dir[2], l.cos, l.soft); if (k < 12 && l.r > 14) { U.la.value[k].set(l.x - ox, l.y, l.z - oz, l.r); U.lc.value[k].set(l.c[0] * m, l.c[1] * m, l.c[2] * m); k++; } } U.nl.value = k; g.end();
  }
  render(dst: THREE.WebGLRenderTarget | null = null, before?: () => void) {
    const r = this.r, s = this.sky, p = this.pipe, U = p.U, cam = this.cam; r.info.reset(); cam.updateMatrixWorld(true); const c = this.v.setFromMatrixPosition(cam.matrixWorld), f = this.v2.set(-cam.matrixWorld.elements[8], 0, -cam.matrixWorld.elements[10]).normalize(); this.csm.update(c, f, s.lightDir, s.lightCol); this.lamps(); before?.();
    const g3 = this.world.biome.grade3, W = s.wx; U.exp.value = s.exposure; U.tint.value.set(...g3.tint); U.shad.value.set(...g3.shadow); U.sat.value = g3.sat; U.con.value = g3.con; U.vig.value = .28; U.gr.value = 1; U.sharp.value = this.q.aa === 'taa' ? .38 : .12; U.fade.value = this.fade; U.focus.value = this.focus;
    U.sden.value = clamp(.08 + W.fog * 26 + W.rain * .10 + W.snow * .13 + W.haze * 22, 0, 1) * (this.q.vol > 0 ? this.q.vol : 0); const sp = this.v2.copy(s.sunDir).multiplyScalar(1000).add(c).project(cam); const vis = s.sunDir.y > -.03 && sp.z < 1 && Math.abs(sp.x) < 1.4 && Math.abs(sp.y) < 1.4 ? 1 : 0; U.sunS.value.set(sp.x * .5 + .5, sp.y * .5 + .5, vis * clamp(1.4 - Math.max(Math.abs(sp.x), Math.abs(sp.y)))); const gk = clamp(1 - Math.max(0, W.cloud - .5) * 2) * (1 + W.fog * 40) * 1.2; U.sunC.value.copy(s.sunCol).multiplyScalar(6 * gk); U.hp.value.copy(this.spot.p); U.hd.value.copy(this.spot.d); U.hc.value.copy(this.spot.c);
    p.jitter(cam); r.autoClear = true; r.setRenderTarget(p.hdr); r.setClearColor(0, 1); r.shadowMap.autoUpdate = true; r.render(this.scene, cam); p.finish(cam, this.glass, this.near, this.carDelta, dst); this.carDelta.identity(); cam.clearViewOffset();
  }
  /** Renders any other scene (the garage) through the same post chain, without sun or volumetrics. */
  renderScene(scene: THREE.Scene, cam: THREE.PerspectiveCamera, o: { exposure: number; sharp: number; vig: number; tint: number[]; shadow: number[]; sat: number; con: number }, dst: THREE.WebGLRenderTarget | null) {
    const r = this.r, p = this.pipe, U = p.U; r.info.reset(); U.exp.value = o.exposure; U.tint.value.set(...(o.tint as [number, number, number])); U.shad.value.set(...(o.shadow as [number, number, number])); U.sat.value = o.sat; U.con.value = o.con; U.vig.value = o.vig; U.gr.value = .6; U.sharp.value = this.q.aa === 'taa' ? o.sharp : .1; U.fade.value = this.fade; U.nl.value = 0; U.sden.value = 0; U.sunS.value.z = 0; U.hc.value.setRGB(0, 0, 0); U.focus.value = 7;
    p.jitter(cam); r.autoClear = true; r.setRenderTarget(p.hdr); r.setClearColor(0, 1); r.render(scene, cam); const I = new THREE.Matrix4(); const g = p.g; p.g = { ...g, mblur: 0, dof: 0 }; p.finish(cam, null, 0, I, dst); p.g = g; cam.clearViewOffset();
  }
  dampOcc(t: number, dt: number) { this.skyOcc = damp(this.skyOcc, t, 2.5, dt); }
}
