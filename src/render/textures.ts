import * as THREE from 'three';
import { G, fsMat, pass } from './shared';

/** Material library. Every static object samples one texture array, so a whole city block is a single draw call. `s` = metres per repeat. */
export const L = {
  concrete: 0, plaster: 1, brick: 2, stone: 3, planks: 4, wood: 5, rooftile: 6, corrugated: 7, paint: 8, asphalt: 9, pavers: 10, grass: 11, dirt: 12, forest: 13,
  rock: 14, mossrock: 15, snow: 16, gravel: 17, crop: 18, barkOak: 19, barkPine: 20, birch: 21, leather: 22, plastic: 23, fabric: 24, shingle: 25, panel: 26, cobble: 27,
  sign: 31,
};
export const LSCALE: number[] = []; const sc = (l: number, s: number) => { LSCALE[l] = s; };
sc(0, 4); sc(1, 4); sc(2, 2); sc(3, 3); sc(4, 1.6); sc(5, 1.2); sc(6, 2); sc(7, 1.6); sc(8, 2); sc(9, 4); sc(10, 2.4); sc(11, 3); sc(12, 3); sc(13, 4); sc(14, 7); sc(15, 5); sc(16, 5); sc(17, 2.5); sc(18, 4); sc(19, 1.6); sc(20, 1.2); sc(21, 1.2); sc(22, .35); sc(23, .22); sc(24, .3); sc(25, 2); sc(26, 3); sc(27, 1.6); sc(31, 1);
const NL = 28;
const PHOTO: Record<number, string> = { 4: 'planks', 5: 'wood', 11: 'grass', 12: 'dirt', 13: 'forest', 14: 'rock', 15: 'mossrock', 16: 'snow', 19: 'bark_oak', 20: 'bark_pine', 21: 'bark_birch', 24: 'fabric' };

const NOISE = /* glsl */`
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 h2(vec2 p){ return vec2(h(p),h(p+57.3)); }
float vn(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); 
 return mix(mix(h(mod(i,n)),h(mod(i+vec2(1,0),n)),f.x),mix(h(mod(i+vec2(0,1),n)),h(mod(i+vec2(1,1),n)),f.x),f.y); }
float fb(vec2 uv,float n,int o){ float s=0.,a=.5; for(int i=0;i<o;i++){ s+=a*vn(uv*n+float(i)*0.,n); n*=2.; a*=.5; } return s/(1.-a*2.+.0001); }
vec3 wo(vec2 uv,float n){ vec2 p=uv*n,i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 c=mod(i+g,n); vec2 r=g+.1+.8*h2(c)-f; float d=dot(r,r); if(d<a){b=a;a=d;id=h(c+3.1);} else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
float crack(vec2 uv,float n,float w){ vec2 q=uv+.03*vec2(fb(uv,8.,4),fb(uv+.37,8.,4)); vec3 v=wo(q,n); return 1.-smoothstep(0.,w,v.y-v.x); }
`;
const BAKE = /* glsl */`
uniform int id; uniform sampler2D photo; uniform sampler2D photoN; uniform float usePhoto;
${NOISE}
/* returns linear-ish albedo in rgb and height in a */
vec4 mat(vec2 u,out float ro){ ro=.85; vec3 c=vec3(.5); float H=.5; float n1=fb(u,4.,6),n2=fb(u+.31,32.,4),n3=vn(u*256.,256.);
 if(id==0){ float st=fb(u*vec2(1.,1.)+.13,3.,5); float pit=smoothstep(.72,.8,vn(u*96.,96.))*smoothstep(.45,.6,n1); float form=smoothstep(.012,.0,abs(fract(u.y*2.)-.5)-.49+.5*0.);
   c=vec3(.47,.465,.45)*(.72+.34*st+.12*n2+.08*n3); c*=1.-.35*pit; float ck=crack(u,3.,.018)*smoothstep(.5,.7,fb(u+.7,3.,3)); c*=1.-.5*ck; c=mix(c,c*vec3(.86,.8,.7),smoothstep(.55,.75,fb(u+.5,5.,4))*.6); H=.6+.1*n2-.35*pit-.6*ck+.05*n3; ro=.88-.06*st; }
 else if(id==1){ float g=fb(u,64.,3); c=vec3(.62)*(.86+.12*n1+.1*g); float ch=smoothstep(.66,.70,fb(u+.2,6.,5)); c=mix(c,vec3(.42,.4,.37)*(.8+.3*n2),ch*.75); H=.5+.25*g-.25*ch; ro=.92; }
 else if(id==2){ vec2 p=u*vec2(8.,26.); float r=floor(p.y); p.x+=.5*mod(r,2.); vec2 b=vec2(mod(floor(p.x),8.),r),f=fract(p); vec2 e=min(f,1.-f)*vec2(.25,.077); float w=.0055+.003*(n2-.5); float m=smoothstep(w,w+.004,min(e.x,e.y)); float t=h(b);
   vec3 br=mix(vec3(.40,.16,.105),vec3(.50,.235,.15),t)*(.7+.5*n2)*(.85+.3*h(b+9.)); br=mix(br,vec3(.2,.1,.08),step(.93,h(b+4.))*.6); c=mix(vec3(.46,.44,.41)*(.8+.3*n2),br,m); H=mix(.15,.6+.15*n2+.1*t,m); ro=mix(.95,.82,m); }
 else if(id==3){ vec2 q=u*vec2(1.,1.); vec3 v=wo(q+.012*vec2(n1,n2),7.); float e=smoothstep(.03,.13,v.y-v.x); vec3 sc=mix(vec3(.38,.35,.30),vec3(.55,.51,.44),v.z)*(.65+.6*n2)*(.8+.4*n1); c=mix(vec3(.36,.34,.30)*(.7+.4*n2),sc,e); H=mix(.1,.55+.25*n2+.2*v.z,e); ro=.9; }
 else if(id==6){ vec2 p=u*vec2(9.,7.); float r=floor(p.y); vec2 f=fract(p); float t=h(vec2(floor(p.x),r)); float arch=sqrt(max(0.,1.-pow(f.x*2.-1.,2.))); float lip=smoothstep(0.,.12,f.y); c=mix(vec3(.42,.17,.10),vec3(.56,.28,.17),t)*(.6+.55*n2)*(.45+.55*arch)*mix(.45,1.,lip); c=mix(c,vec3(.3,.29,.24),smoothstep(.6,.75,n1)*.5); H=arch*.6+.35*(1.-f.y); ro=.85; }
 else if(id==7){ float w=sin(u.x*6.2831853*16.); c=vec3(.5)*(.85+.2*n1); float rs=smoothstep(.58,.74,fb(u*vec2(1.,1.),5.,6)); c=mix(c,vec3(.33,.17,.09)*(.6+.8*n2),rs*.55); H=.5+.4*w; ro=mix(.45,.85,rs); }
 else if(id==8){ c=vec3(.62)*(.95+.05*n1+.02*n3); H=.5+.03*n2; ro=.45+.1*n1; }
 else if(id==9){ vec3 a=wo(u,150.); vec3 a2=wo(u+.17,75.); float ag=1.-smoothstep(.0,.55,a.x); float ag2=(1.-smoothstep(0.,.42,a2.x))*step(.62,a2.z); float tone=mix(.5,1.3,a.z);
   c=vec3(.085,.085,.09)*(.75+.5*n1); c=mix(c,vec3(.19,.185,.18)*tone,ag*.55); c=mix(c,vec3(.27,.26,.25)*mix(.6,1.2,a2.z),ag2*.6); H=.3+.35*ag+.3*ag2+.1*n2; ro=.9-.08*ag2; }
 else if(id==10){ vec2 p=u*vec2(6.,6.); float r=floor(p.y); vec2 b=vec2(floor(p.x),r),f=fract(p); vec2 e=min(f,1.-f); float m=smoothstep(.012,.035,min(e.x,e.y)); float t=h(b); c=vec3(.42,.41,.39)*(.72+.35*t)*(.75+.4*n2); c=mix(vec3(.16,.15,.13),c,m); c*=1.-.4*smoothstep(.6,.72,n1); H=mix(.1,.6+.08*t+.08*n2,m); ro=.88; }
 else if(id==17){ vec3 a=wo(u,74.),b=wo(u+.4,130.); float s=(1.-smoothstep(.1,.6,a.x))*step(.35,a.z),s2=1.-smoothstep(.1,.6,b.x); c=vec3(.30,.275,.245)*(.62+.5*n1+.25*n2); c=mix(c,vec3(.36,.335,.30)*(.6+.7*a.z),s*.6); c=mix(c,vec3(.38,.36,.33)*(.6+.6*b.z),s2*.4); H=.3+s*.4+.25*s2; ro=.93; }
 else if(id==18){ float w=fract(u.x*5.+.02*n2); float row=smoothstep(.0,.25,w)*smoothstep(1.,.75,w); c=mix(vec3(.2,.14,.09)*(.7+.5*n2),vec3(.34,.33,.12)*(.6+.7*n3),row*.85); H=row*.7+.2*n3; ro=.95; }
 else if(id==22){ vec3 a=wo(u,34.); float cr=smoothstep(.0,.22,a.y-a.x); c=vec3(.5)*(.9+.12*cr); H=.4+.4*cr+.1*n1; ro=.58-.08*cr; }
 else if(id==23){ vec3 a=wo(u,46.); float cr=smoothstep(.0,.35,a.y-a.x); c=vec3(.5)*(.96+.05*cr); H=.45+.28*cr+.1*n2; ro=.66; }
 else if(id==25){ vec2 p=u*vec2(7.,14.); float r=floor(p.y); p.x+=.5*mod(r,2.); vec2 b=vec2(mod(floor(p.x),7.),r),f=fract(p); float t=h(b); float e=smoothstep(0.,.04,min(f.x,1.-f.x)); c=vec3(.25,.24,.235)*(.6+.6*t)*(.6+.7*n3)*mix(.5,1.,e)*mix(.45,1.,smoothstep(0.,.18,f.y)); H=.3+.5*(1.-f.y)+.15*n3; ro=.93; }
 else if(id==26){ vec2 f=fract(u*vec2(2.,1.)); vec2 e=min(f,1.-f)*vec2(1.5,3.); float m=smoothstep(.008,.02,min(e.x,e.y)); c=vec3(.58)*(.93+.08*n1)*mix(.25,1.,m); H=mix(.1,.6,m); ro=.42+.12*n1; }
 else if(id==27){ vec2 q=u*vec2(12.,12.); q.x+=.5*mod(floor(q.y),2.); vec2 b=vec2(mod(floor(q.x),12.),floor(q.y)); vec2 f=fract(q)-.5; f+=.12*(h2(b)-.5); float d=pow(pow(abs(f.x),3.5)+pow(abs(f.y),3.5),1./3.5); float s=1.-smoothstep(.33,.47,d); c=vec3(.31,.30,.29)*(.55+.7*h(b+2.))*(.7+.5*n2)*mix(.35,1.,s); H=s*(.75-d*.5)+.1*n2; ro=mix(.95,.7,s); }
 return vec4(c,H); }
`;
const FRAG_C = BAKE + `void main(){ float ro; if(usePhoto>.5){ vec3 c=pow(texture(photo,vUv).rgb,vec3(2.2)); float l=dot(c,vec3(.3,.6,.1)); o=vec4(sqrt(c),clamp(l*1.6,0.,1.)); } else { vec4 m=mat(vUv,ro); o=vec4(sqrt(clamp(m.rgb,0.,1.)),m.a); } }`;
const FRAG_N = BAKE + `uniform float px; uniform float str; void main(){ float ro,r2; if(usePhoto>.5){ vec3 n=texture(photoN,vUv).rgb; o=vec4(n.rg,n.b,1.); return; }
 vec4 a=mat(vUv,ro); float e=1./px; float x=mat(vUv+vec2(e,0),r2).a-mat(vUv-vec2(e,0),r2).a,y=mat(vUv+vec2(0,e),r2).a-mat(vUv-vec2(0,e),r2).a; vec3 n=normalize(vec3(-x*str,-y*str,1.)); o=vec4(n.xy*.5+.5,ro,.55+.45*smoothstep(.0,.5,a.a)); }`;
const STR: Record<number, number> = { 0: 3, 1: 3, 2: 5, 3: 6, 6: 6, 7: 9, 8: .4, 9: 3.2, 10: 4, 17: 3, 18: 4, 22: 2.2, 23: 1.3, 25: 4, 26: 3, 27: 7 };

export class Textures {
  road: { c: THREE.Texture; n: THREE.Texture }; private rts: THREE.WebGLRenderTarget[] = []; photos: Record<string, THREE.Texture> = {}; leaf: THREE.Texture; size = 0;
  async loadPhotos(base: string, tick: (f: number, n: string) => void) {
    const names: string[] = []; for (const k in PHOTO) names.push(PHOTO[k] + '_c', PHOTO[k] + '_n'); names.push('leaf_ash', 'leaf_aspen', 'leaf_oak', 'leaf_pine');
    let done = 0; const ld = new THREE.TextureLoader();
    await Promise.all(names.map(async n => { const t = await ld.loadAsync(`${base}tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 1; this.photos[n] = t; tick(++done / names.length, n); }));
  }
  /** Bakes (or re-bakes, when the quality setting changes) every surface material on the GPU. */
  async bake(r: THREE.WebGLRenderer, size: number, roadSize: number, aniso: number, tick?: (f: number) => void) {
    if (this.size !== size) {
      this.rts.forEach(x => x.dispose()); this.rts = []; this.size = size;
      const mk = () => { const t = new THREE.WebGLArrayRenderTarget(size, size, NL, { depthBuffer: false }); const x = t.texture; x.format = THREE.RGBAFormat; x.type = THREE.UnsignedByteType; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; this.rts.push(t); return t; };
      const A = mk(), B = mk();
      const u = { id: { value: 0 }, photo: { value: null }, photoN: { value: null }, usePhoto: { value: 0 }, px: { value: Math.min(size, 1024) }, str: { value: 1 } };
      const mc = fsMat(FRAG_C, u), mn = fsMat(FRAG_N, u);
      for (let i = 0; i < NL; i++) {
        const p = PHOTO[i]; u.id.value = i; u.usePhoto.value = p ? 1 : 0; u.photo.value = p ? this.photos[p + '_c'] : null; u.photoN.value = p ? this.photos[p + '_n'] : null; u.str.value = STR[i] || 1;
        const last = i === NL - 1; A.texture.generateMipmaps = last; B.texture.generateMipmaps = last;
        pass(r, mc, A as any, i); pass(r, mn, B as any, i);
        if (tick && i % 3 === 2) { r.getContext().flush(); tick((i + 1) / (NL + 6)); await new Promise(q => setTimeout(q, 0)); }
      }
      r.setRenderTarget(null); mc.dispose(); mn.dispose(); G.uArrC.value = A.texture; G.uArrN.value = B.texture;
    }
    if (!this.road || this.road.c.image.width !== roadSize) {
      if (this.road) { (this.road as any).a.dispose(); (this.road as any).b.dispose(); }
      const o: any = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true };
      const a = new THREE.WebGLRenderTarget(roadSize, roadSize, o), b = new THREE.WebGLRenderTarget(roadSize, roadSize, o);
      const u = { id: { value: 9 }, photo: { value: null }, photoN: { value: null }, usePhoto: { value: 0 }, px: { value: roadSize }, str: { value: roadSize / 1024 * 3.2 } };
      const mc = fsMat(FRAG_C, u), mn = fsMat(FRAG_N, u); pass(r, mc, a); pass(r, mn, b); r.setRenderTarget(null); mc.dispose(); mn.dispose();
      this.road = { c: a.texture, n: b.texture, a, b } as any;
    }
    if (!G.uNoise.value) {
      const n = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
      const m = fsMat(NOISE + `void main(){ vec3 w=wo(vUv,24.); o=vec4(fb(vUv,8.,6),fb(vUv+.4,16.,5),w.y-w.x,h(floor(vUv*512.))); }`); pass(r, m, n); r.setRenderTarget(null); m.dispose(); G.uNoise.value = n.texture;
    }
    this.setAniso(r, aniso); tick?.(1);
  }
  setAniso(r: THREE.WebGLRenderer, a: number) {
    a = Math.min(a, r.capabilities.getMaxAnisotropy());
    for (const t of [G.uArrC.value, G.uArrN.value, this.road?.c, this.road?.n]) if (t && t.anisotropy !== a) {
      t.anisotropy = a; const p: any = r.properties.get(t); const gl = r.getContext() as WebGL2RenderingContext; const e = gl.getExtension('EXT_texture_filter_anisotropic');
      if (p.__webglTexture && e) { const tgt = (t as any).isDataArrayTexture || t === G.uArrC.value || t === G.uArrN.value ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; gl.bindTexture(tgt, p.__webglTexture); gl.texParameterf(tgt, e.TEXTURE_MAX_ANISOTROPY_EXT, a); r.resetState(); }
    }
  }
}
