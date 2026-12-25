import * as THREE from 'three';
import { clamp, damp, lerp, smooth, TAU, Rng } from '../core/util';
import { FOG_FN, G, fsMat, pass } from './shared';
import type { Biome } from '../world/types';

export interface WX { name: string; label: string; cloud: number; dark: number; fog: number; fogH: number; haze: number; rain: number; snow: number; wind: number; wet: number; storm: number; mist?: boolean }
const w = (name: string, label: string, cloud: number, dark: number, fog: number, fogH: number, haze: number, rain: number, snow: number, wind: number, wet: number, storm = 0): WX => ({ name, label, cloud, dark, fog, fogH, haze, rain, snow, wind, wet, storm });
export const WEATHER: Record<string, WX> = {
  clear: w('clear', 'Clear', .12, 0, 0, 80, .00009, 0, 0, .25, 0), scattered: w('scattered', 'Broken cloud', .48, .05, 0, 80, .00012, 0, 0, .4, 0), overcast: w('overcast', 'Overcast', .95, .45, .0002, 200, .0004, 0, 0, .4, 0),
  lightrain: w('lightrain', 'Light rain', .95, .55, .0006, 200, .0009, .35, 0, .5, .75), heavyrain: w('heavyrain', 'Heavy rain', 1, .75, .0016, 240, .0022, 1, 0, .9, 1), storm: w('storm', 'Thunderstorm', 1, .92, .0012, 240, .0018, 1, 0, 1.3, 1, 1),
  lightsnow: w('lightsnow', 'Light snow', .95, .4, .0012, 200, .0011, 0, .4, .35, 0), blizzard: w('blizzard', 'Snowstorm', 1, .6, .008, 160, .0065, 0, 1, 1.6, 0), fog: w('fog', 'Dense fog', .9, .3, .021, 120, .002, 0, 0, .1, .25), mist: w('mist', 'Morning mist', .3, .05, .013, 12, .0006, 0, 0, .12, .15),
};
/** Weather keys that are the same phenomenon in a sub-zero map. */
const ATM = /* glsl */`
const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6),BO=vec3(.65e-6,1.881e-6,.085e-6)*1.4; const float BM=9e-6;
vec2 rs(vec3 o,vec3 d,float r){ float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 dens(float h){ return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.)); }
uniform vec3 ts; vec3 atm(vec3 d,vec3 s){ d.y=max(d.y,.004); d=normalize(d); vec3 o=vec3(0.,6371200.,0.); float t=rs(o,d,6431000.).y; float ds=t/14.; vec3 od=vec3(0.),R=vec3(0.),M=vec3(0.); for(int i=0;i<14;i++){ vec3 p=o+d*(ds*(float(i)+.5)); vec3 dn=dens(length(p)-6371000.)*ds; od+=dn; float sh=rs(p,s,6371000.).x; float gs=(sh>0.&&sh<1e8)?0.:1.; float ls=rs(p,s,6431000.).y/6.; vec3 lo=vec3(0.); for(int j=0;j<6;j++) lo+=dens(max(0.,length(p+s*(ls*(float(j)+.5)))-6371000.))*ls; vec3 ta=BR*(od.x+lo.x)+BM*1.1*(od.y+lo.y)+BO*(od.z+lo.z); vec3 a=exp(-ta)*gs; R+=a*dn.x; M+=a*dn.y; }
 float mu=dot(d,s),g=.76; float pr=.0596831*(1.+mu*mu),pm=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)); return 20.*(R*BR*pr+M*BM*pm)+20.*R*BR*.012+ts*(1.-exp(-(BR*od.x*1.5+BM*od.y*.6))); }
`;
const BR = [5.8e-6, 13.5e-6, 33.1e-6], BO = [.65e-6 * 1.4, 1.881e-6 * 1.4, .085e-6 * 1.4], BM = 9e-6;
type V3 = [number, number, number];
function rs(o: V3, d: V3, r: number) { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - r * r; let h = b * b - c; if (h < 0) return [1e9, -1e9]; h = Math.sqrt(h); return [-b - h, -b + h]; }
const dens = (h: number) => [Math.exp(-h / 8000), Math.exp(-h / 1200), Math.max(0, 1 - Math.abs(h - 25000) / 15000)];
export function sunTrans(s: V3): V3 { const o: V3 = [0, 6371200, 0]; if (s[1] < -.02) return [0, 0, 0]; const L = rs(o, s, 6431000)[1] / 24; const q = [0, 0, 0]; for (let i = 0; i < 24; i++) { const t = L * (i + .5), h = Math.max(0, Math.hypot(s[0] * t, o[1] + s[1] * t, s[2] * t) - 6371000), d = dens(h); for (let k = 0; k < 3; k++) q[k] += d[k] * L; } return [0, 1, 2].map(k => Math.exp(-(BR[k] * q[0] + BM * 1.1 * q[1] + BO[k] * q[2]))) as V3; }
const MS = (s: V3): V3 => { const t = sunTrans([s[0], Math.max(.06, s[1]), s[2]]), k = 1.05 * smooth(-.12, .30, s[1]); return [t[0] * k * .92, t[1] * k * .97, t[2] * k * 1.18]; };
function atmCPU(d: V3, s: V3): V3 { const ms = MS(s); const o: V3 = [0, 6371200, 0]; const t = rs(o, d, 6431000)[1], ds = t / 10; const od = [0, 0, 0], R = [0, 0, 0], M = [0, 0, 0]; for (let i = 0; i < 10; i++) { const q = ds * (i + .5), p: V3 = [d[0] * q, o[1] + d[1] * q, d[2] * q], dn = dens(Math.hypot(...p) - 6371000); for (let k = 0; k < 3; k++) od[k] += dn[k] * ds; const sh = rs(p, s, 6371000)[0]; if (sh > 0 && sh < 1e8) continue; const ls = rs(p, s, 6431000)[1] / 6, lo = [0, 0, 0]; for (let j = 0; j < 6; j++) { const u = ls * (j + .5), e = dens(Math.max(0, Math.hypot(p[0] + s[0] * u, p[1] + s[1] * u, p[2] + s[2] * u) - 6371000)); for (let k = 0; k < 3; k++) lo[k] += e[k] * ls; } for (let k = 0; k < 3; k++) { const a = Math.exp(-(BR[k] * (od[0] + lo[0]) + BM * 1.1 * (od[1] + lo[1]) + BO[k] * (od[2] + lo[2]))); R[k] += a * dn[0] * ds; M[k] += a * dn[1] * ds; } }
  const mu = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], g = .76, pr = .0596831 * (1 + mu * mu), pm = .1193662 * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5)); return [0, 1, 2].map(k => 20 * (R[k] * BR[k] * (pr + .012) + M[k] * BM * pm) + ms[k] * (1 - Math.exp(-(BR[k] * od[0] * 1.5 + BM * od[1] * .6)))) as V3; }

const SKYF = /* glsl */`
uniform sampler2D uSky,uNoise; uniform vec3 uSunC,uAmb,uSunD,uMoonD,uGlow,uGround; uniform float uCov,uDark,uTime,uFlash,uStar,uGrey,uDetail,uBolt,uEnv; uniform vec2 uCOff; uniform vec3 uZen;
vec4 nz(vec2 p){ return texture(uNoise,p); }
float cd(vec2 p){ float a=nz(p).r*.52+nz(p*2.7+.3).g*.27+nz(p*7.3+.7).r*.14; if(uDetail>.5) a+=nz(p*19.).g*.07; else a+=.035; return a; }
vec3 skyc(vec3 d){
 float el=max(d.y,0.); vec2 u=vec2(atan(d.x,-d.z)/6.2831853+.5,sqrt(el)*.98+.01); vec3 c=texture(uSky,u).rgb; c+=uZen*(.35+.65*el)+uGlow*pow(1.-el,6.); vec3 grey=vec3(dot(uAmb,vec3(.33)))*vec3(.96,1.,1.06)*(.72+.38*el)*(1.-.55*uDark); c=mix(c,grey,uGrey);
 float mu=dot(d,uSunD); float cl=0.;
 if(d.y>.012){ vec2 p=d.xz/(d.y+.05)*.13+uCOff; float n=cd(p); float th=mix(.68,.30,uCov); float den=smoothstep(th,th+.17,n)*smoothstep(.01,.10,d.y); vec2 sd=normalize(uSunD.xz+1e-4)*.018*clamp(1.5-uSunD.y,.3,1.5); float n2=cd(p+sd); float lit=clamp(.55+(n-n2)*5.5+(.5-n)*.6,0.,1.); float thick=smoothstep(th,th+.42,n);
  vec3 sc=uSunC*(1.-uGrey*.93); vec3 cc=uAmb*(1.25-.62*thick)*(1.-.5*uDark)+sc*(.085*lit*(1.-.72*thick)+.34*pow(max(mu,0.),14.)*(1.-thick)); cc=mix(cc,grey*(1.32-.85*thick+.55*(n-.5))+uGlow*.8,uGrey*.92); c=mix(c,cc,den*.96); cl=den; }
 if(uStar>.01&&d.y>0.&&uEnv<.5){ vec3 q=d*170.; vec3 i=floor(q); float h=fract(sin(dot(i,vec3(127.1,311.7,74.7)))*43758.5); vec3 f=fract(q)-.5; float s=step(.9962,h)*smoothstep(.30,.0,length(f))*(.4+.6*fract(h*917.))*(.75+.25*sin(uTime*3.+h*900.)); c+=s*uStar*.5*vec3(.85,.92,1.)*(1.-cl)*smoothstep(0.,.25,d.y); float mw=smoothstep(.35,0.,abs(dot(d,normalize(vec3(.5,.35,-.79)))))*nz(d.xz*.7).r; c+=mw*uStar*.010*vec3(.7,.8,1.); 
  float mm=dot(d,uMoonD); float md=smoothstep(.99993,.99996,mm); c+=(md*vec3(1.,.96,.88)*(.65+.6*nz(d.xy*22.).r)*1.6+vec3(.5,.6,.8)*.05*pow(max(mm,0.),700.))*uStar*(1.-cl*.9); }
 float disc=smoothstep(.99990,.99996,mu); if(uEnv<.5) c+=uSunC*disc*26.*(1.-cl)*(1.-uGrey); c+=uSunC*(pow(max(mu,0.),900.)*.35+pow(max(mu,0.),90.)*.02)*(1.-cl*.8)*(1.-uGrey);
 if(uFlash>.001){ c+=vec3(.7,.8,1.)*uFlash*(.35+cl*.8); float az=atan(d.x,-d.z)-uBolt; float pth=(nz(vec2(d.y*.6+uBolt,.3)).r-.5)*.26+(nz(vec2(d.y*3.+uBolt,.7)).g-.5)*.07; if(d.y>0.&&d.y<.42) c+=vec3(.8,.88,1.)*uFlash*9.*smoothstep(.0045,.0,abs(az-pth))*step(.4,uFlash); }
 return c; }
`;
export class Sky {
  biome: Biome; time = 12; wx: WX = { ...WEATHER.clear }; target: WX = WEATHER.clear; sunDir = new THREE.Vector3(); lightDir = new THREE.Vector3(); sunCol = new THREE.Color(); lightCol = new THREE.Color(); amb = new THREE.Color(); exposure = 1; night = 0; flash = 0; onThunder: (dist: number, delay: number) => void = () => { };
  wet = 0; snowAcc = 0; cover = 0; private lut: THREE.WebGLRenderTarget; private lutM: THREE.RawShaderMaterial; dome: THREE.Mesh; private dm: THREE.ShaderMaterial; private pm: THREE.PMREMGenerator; private envScene = new THREE.Scene(); private envRT: THREE.WebGLRenderTarget; private lastEnv = -1e9; private envKey = ''; envSize = 128; private lutSun = new THREE.Vector3(9, 9, 9); private nextBolt = 6; private rng = new Rng(42); private pend: { t: number; k: number }[] = []; skyOcc = 1; envEvery = 1.5;
  constructor(public r: THREE.WebGLRenderer, public scene: THREE.Scene) {
    this.lut = new THREE.WebGLRenderTarget(192, 96, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter }); this.lut.texture.wrapS = THREE.RepeatWrapping;
    this.lutM = fsMat(ATM + `uniform vec3 s; void main(){ float az=(vUv.x-.5)*6.2831853, e=(vUv.y-.01)/.98; e=max(e,0.)*max(e,0.); float c=sqrt(max(0.,1.-e*e)); o=vec4(atm(vec3(sin(az)*c,e,-cos(az)*c),s),1.); }`, { s: { value: this.sunDir }, ts: { value: new THREE.Vector3() } });
    const u: any = { uSky: { value: this.lut.texture }, uNoise: G.uNoise, uSunC: { value: new THREE.Color() }, uAmb: { value: this.amb }, uSunD: { value: this.sunDir }, uMoonD: { value: new THREE.Vector3(.3, .5, -.6).normalize() }, uGlow: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uCov: { value: 0 }, uDark: { value: 0 }, uTime: G.uTime, uFlash: { value: 0 }, uStar: { value: 0 }, uGrey: { value: 0 }, uDetail: { value: 1 }, uCOff: { value: new THREE.Vector2() }, uBolt: { value: 0 }, uEnv: { value: 0 } };
    for (const k of ['uFogCol', 'uFogSun', 'uFogDen', 'uFogH', 'uFogY', 'uHaze', 'uSunDir']) u[k] = (G as any)[k];
    const vs = `out vec3 vD; void main(){ vD=mat3(modelMatrix)*position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*vD,1.); gl_Position=p.xyww; }`;
    this.dm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: vs, fragmentShader: `in vec3 vD; layout(location=0) out vec4 o; ${FOG_FN}\n${SKYF} void main(){ vec3 d=normalize(vD); vec3 c=skyc(normalize(vec3(d.x,max(d.y,.0),d.z))); float t=fogTrans(vec3(d.x,max(d.y,.0),d.z),d.y<=0.?3e4:min(3e4,1500./max(d.y,.03)),cameraPosition.y); t=mix(t,1.,smoothstep(.0,.5,d.y)*(1.-clamp(uFogDen*90.,0.,.85))); c=mix(fogColorDir(d),c,t); o=vec4(min(c,vec3(300.)),1.); }`, side: THREE.BackSide, depthWrite: false, depthTest: true });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.dm); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.dome.layers.enable(3); scene.add(this.dome);
    const eu = { ...u, uEnv: { value: 1 }, uDetail: { value: 0 } }; const em = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: eu, vertexShader: `out vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); }`, fragmentShader: `in vec3 vD; layout(location=0) out vec4 o; ${SKYF} void main(){ vec3 d=normalize(vD); vec3 c=min(skyc(normalize(vec3(d.x,abs(d.y)+.002,d.z))),vec3(30.)); float h=.05+.05*texture(uNoise,vec2(atan(d.x,d.z)*.4,.2)).r; vec3 g=uGround; c=mix(mix(g,g*1.25,smoothstep(-.6,0.,d.y)),c,smoothstep(-.02,.0+h,d.y)); o=vec4(c,1.); }`, side: THREE.BackSide, depthWrite: false }); this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 24), em)); this.pm = new THREE.PMREMGenerator(r);
  }
  setWeather(name: string, instant = false) { this.target = WEATHER[name] || WEATHER.clear; if (instant) { this.wx = { ...this.target }; this.wet = this.target.wet; this.snowAcc = this.biome?.winter ? 1 : this.target.snow > 0 ? .85 : 0; this.cover = this.target.snow; this.lastEnv = -1e9; this.lutSun.set(9, 9, 9); } }
  update(dt: number, cam: THREE.Vector3, real: number) {
    const b = this.biome, W = this.wx, T = this.target, k = 1 - Math.exp(-dt * .06); for (const q of ['cloud', 'dark', 'fog', 'fogH', 'haze', 'rain', 'snow', 'wind', 'storm'] as const) W[q] = lerp(W[q], T[q], k); W.name = T.name; W.label = T.label;
    this.wet = T.wet > this.wet ? Math.min(T.wet, this.wet + dt * .02) : Math.max(T.wet, this.wet - dt * .005 * (W.rain > .1 ? .1 : 1)); this.snowAcc = b.winter ? 1 : clamp(this.snowAcc + dt * (W.snow > .05 ? .006 * W.snow : -.002)); this.cover = clamp(this.cover + dt * (W.snow > .05 ? .012 * W.snow : -.006), b.winter ? .18 : 0, 1);
    // --- sun
    const la = b.lat * Math.PI / 180, de = b.decl * Math.PI / 180, H = (this.time - 12) / 24 * TAU; const se = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(H); const E = Math.cos(de) * Math.sin(-H), N = Math.sin(de) * Math.cos(la) - Math.cos(de) * Math.sin(la) * Math.cos(H); this.sunDir.set(E, se, -N).normalize();
    const el = Math.asin(this.sunDir.y) * 57.3; this.night = 1 - smooth(-7, 3, el); const u = this.dm.uniforms; const s: V3 = [this.sunDir.x, this.sunDir.y, this.sunDir.z];
    if (this.lutSun.distanceTo(this.sunDir) > .0015) { this.lutSun.copy(this.sunDir); this.lutM.uniforms.ts.value.set(...MS(s)); pass(this.r, this.lutM, this.lut); this.r.setRenderTarget(null); }
    const tr = sunTrans(s), up = smooth(-.6, 1.2, el); this.sunCol.setRGB(tr[0], tr[1], tr[2]).multiplyScalar(up); const gr = smooth(.55, 1, W.cloud); const day = 1 - this.night;
    const f = this.sunDir.clone().setY(0).normalize(); const A = atmCPU([f.x * .9995, .03, f.z * .9995], s), B = atmCPU([-f.x * .9995, .03, -f.z * .9995], s), Z = atmCPU([.3, .9539, 0], s), C = atmCPU([-f.z * .9, .43, f.x * .9], s);
    const nz: V3 = [.0011, .0019, .0042], gl = b.skyGlow * this.night * (1 + gr * 2.5); u.uZen.value.setRGB(nz[0], nz[1], nz[2]).multiplyScalar(this.night); u.uGlow.value.setRGB(.030 * gl, .018 * gl, .0085 * gl); const G0 = u.uGlow.value;
    this.amb.setRGB(...[0, 1, 2].map(i => Z[i] * .45 + C[i] * .4 + (A[i] + B[i]) * .075 + nz[i] * this.night) as V3); const dk = lerp(1, lerp(1, .42, W.dark), gr); const al = (this.amb.r + this.amb.g + this.amb.b) / 3 * 1.5;
    u.uSunC.value.copy(this.sunCol).multiplyScalar(6); u.uCov.value = W.cloud; u.uDark.value = W.dark; u.uGrey.value = gr; const co = u.uCOff.value; co.x += dt * .0006 * W.wind; co.y += dt * .0003 * W.wind; u.uStar.value = this.night * (1 - gr); G.uCloudOff.value.copy(co); G.uCloudCov.value = W.cloud; G.uCloudSh.value = smooth(.2, .45, W.cloud) * (1 - gr) * .82 * day;
    // --- key light: sun, handing over to the moon
    const sunI = (1 - gr * .97) * 8.6; if (el > -1.5) { this.lightDir.copy(this.sunDir); if (this.lightDir.y < .03) { this.lightDir.y = .03; this.lightDir.normalize(); } this.lightCol.copy(this.sunCol).multiplyScalar(sunI); } else { this.lightDir.copy(u.uMoonD.value); const mi = .055 * (1 - gr * .85) * smooth(-1.5, -7, el); this.lightCol.setRGB(.55 * mi, .7 * mi, mi); }
    G.uSunDir.value.copy(this.sunDir);
    // --- fog matches the horizon it dissolves into
    const g3 = [0, 1, 2].map(i => lerp(B[i] * .75 + C[i] * .25, al * [.94, 1, 1.07][i] * .92 * dk, gr) + nz[i] * this.night * .8 + [G0.r, G0.g, G0.b][i] * .9); if (this.flash > .01) for (let i = 0; i < 3; i++) g3[i] += this.flash * [.25, .3, .4][i]; G.uFogCol.value.setRGB(...g3 as V3); G.uFogSun.value.setRGB(...[0, 1, 2].map(i => Math.max(0, A[i] - B[i]) * 1.1 * (1 - gr)) as V3); G.uFogDen.value = W.fog; G.uFogH.value = W.fogH; G.uHaze.value = W.haze * (b.viewScale > 1.5 ? .55 : 1); G.uFogY.value = damp(G.uFogY.value, cam.y - 2, 1, dt);
    // --- shared weather state
    G.uWet.value = this.wet * (b.winter ? .3 : 1); G.uPuddle.value = smooth(.35, 1, this.wet) * (b.winter ? .15 : 1); G.uSnow.value = this.snowAcc; G.uSnowRoad.value = this.cover; G.uRain.value = W.rain; G.uNight.value = smooth(2, -5, el) * .999 + (1 - smooth(2, -5, el)) * (gr * W.dark > .5 ? .35 : 0) * day; const h = this.time; G.uLit.value = G.uNight.value * (h > 16 || h < 1 ? .56 : h < 5.5 ? .1 : .38) + (1 - G.uNight.value) * .035; G.uShop.value = h > 7 && h < 23 ? 1 : 0; const wa = 2.1; G.uWind.value.set(Math.cos(wa), Math.sin(wa)).multiplyScalar(W.wind);
    // --- eye adaptation from the scene's own key luminance
    const key = (this.lightCol.r + this.lightCol.g + this.lightCol.b) / 3 * Math.max(.12, this.lightDir.y) * .30 + al * .62 * dk; this.exposure = damp(this.exposure || 1, 1.12 / Math.pow(Math.max(key * lerp(.35, 1, this.skyOcc), .0105), .80), dt > 1 ? 99 : 1.6, dt);
    // --- lightning
    this.flash = Math.max(0, this.flash - dt * 5.5); if (W.storm > .5) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.nextBolt = this.rng.range(5, 17); u.uBolt.value = Math.atan2(cam.x * 0 + this.rng.range(-1, 1), 1) + this.rng.range(-.6, .6) - this.heading * -1; for (const t of [0, .09, .2]) if (t === 0 || this.rng.chance(.6)) this.pend.push({ t, k: this.rng.range(.5, 1.1) }); const d = this.rng.range(.3, 4); this.onThunder(d, d * 2.9); } } this.pend = this.pend.filter(p => (p.t -= dt) > 0 || (this.flash = p.k, false)); u.uFlash.value = this.flash;
    // --- image-based lighting, re-integrated only when the light has moved
    this.dome.position.copy(cam); const gc = b.winter || this.snowAcc > .5 ? [.62, .66, .72] : [.10, .105, .055]; const Ls = Math.max(0, this.lightDir.y); u.uGround.value.setRGB(...[0, 1, 2].map(i => gc[i] * ([this.lightCol.r, this.lightCol.g, this.lightCol.b][i] * Ls * .32 + lerp([this.amb.r, this.amb.g, this.amb.b][i], al * dk, gr) * .8 + [G0.r, G0.g, G0.b][i] * .5)) as V3);
    const kk = `${el.toFixed(el < 8 ? 1 : 0)}|${W.cloud.toFixed(1)}|${W.dark.toFixed(1)}|${this.snowAcc.toFixed(1)}|${this.envSize}`; if (kk !== this.envKey && real - this.lastEnv > this.envEvery) { this.envKey = kk; this.lastEnv = real; const o = this.envRT; const fl = u.uFlash.value; u.uFlash.value = 0; const sm = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; this.envRT = this.pm.fromScene(this.envScene, 0, .1, 100); this.r.shadowMap.autoUpdate = sm; u.uFlash.value = fl; this.scene.environment = this.envRT.texture; o?.dispose(); }
    this.scene.environmentIntensity = 1 + this.flash * 6;
  }
  heading = 0;
}
/** World-space light grid: hundreds of lamps in the world, at most eight evaluated per pixel. */
export class LightGrid {
  tex: THREE.DataTexture; grid: THREE.DataTexture; a: any = new Float32Array(256 * 3 * 4); g: any = new Float32Array(48 * 8 * 48); n = 0; cnt = new Uint8Array(48 * 48); gx = 0; gz = 0; list: { x: number; y: number; z: number; r: number; i: number }[] = [];
  constructor() { const T = (d: any, w: number, h: number, f: any) => { const t = new THREE.DataTexture(d, w, h, f, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }; this.tex = T(this.a, 256, 3, THREE.RGBAFormat); this.grid = T(this.g, 384, 48, THREE.RedFormat); G.uLightTex.value = this.tex; G.uGridTex.value = this.grid; }
  begin(cx: number, cz: number) { this.n = 0; this.g.fill(-1); this.cnt.fill(0); this.list.length = 0; this.gx = Math.floor(cx / 16) * 16 - 384; this.gz = Math.floor(cz / 16) * 16 - 384; G.uGridOrg.value.set(this.gx, this.gz); }
  add(x: number, y: number, z: number, r: number, cr: number, cg: number, cb: number, dx = 0, dy = -1, dz = 0, cos = -2, soft = .5) {
    if (this.n >= 256) return; const i = this.n, a = this.a; const o = i * 4, p = o + 1024, q = o + 2048; const x0 = Math.floor((x - r - this.gx) / 16), x1 = Math.floor((x + r - this.gx) / 16), z0 = Math.floor((z - r - this.gz) / 16), z1 = Math.floor((z + r - this.gz) / 16); if (x1 < 0 || z1 < 0 || x0 > 47 || z0 > 47) return; this.n++;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = r; a[p] = cr; a[p + 1] = cg; a[p + 2] = cb; a[p + 3] = cos; a[q] = dx; a[q + 1] = dy; a[q + 2] = dz; a[q + 3] = soft; this.list.push({ x, y, z, r, i });
    for (let gz = Math.max(0, z0); gz <= Math.min(47, z1); gz++) for (let gx = Math.max(0, x0); gx <= Math.min(47, x1); gx++) { const nx = clamp(x, this.gx + gx * 16, this.gx + gx * 16 + 16) - x, nz = clamp(z, this.gz + gz * 16, this.gz + gz * 16 + 16) - z; if (nx * nx + nz * nz > r * r) continue; const c = gz * 48 + gx; if (this.cnt[c] < 8) this.g[gz * 384 + gx * 8 + this.cnt[c]++] = i; }
  }
  end() { G.uLightsOn.value = this.n ? 1 : 0; this.tex.needsUpdate = true; this.grid.needsUpdate = true; }
}
