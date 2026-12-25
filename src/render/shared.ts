import * as THREE from 'three';
const v = <T>(value: T) => ({ value });
/** Uniforms shared by reference across every material in the game. */
export const G = {
  uTime: v(0), uFrame: v(0), uWet: v(0), uPuddle: v(0), uSnow: v(0), uSnowRoad: v(0), uNight: v(0), uLit: v(0), uShop: v(1),
  uOrigin: v(new THREE.Vector2()), uSunDir: v(new THREE.Vector3(0, 1, 0)), uWind: v(new THREE.Vector2(1, 0)),
  uFogCol: v(new THREE.Color()), uFogSun: v(new THREE.Color()), uFogDen: v(0), uFogH: v(60), uFogY: v(0), uHaze: v(0),
  uLightTex: v<THREE.Texture>(null), uGridTex: v<THREE.Texture>(null), uGridOrg: v(new THREE.Vector2()), uLightsOn: v(0),
  uNoise: v<THREE.Texture>(null), uArrC: v<THREE.Texture>(null), uArrN: v<THREE.Texture>(null), uAtlas: v<THREE.Texture>(null),
  uCloudSh: v(0), uCloudOff: v(new THREE.Vector2()), uCloudCov: v(0.4), uShTaps: v(8), uCarOcc: v(1), uParallax: v(1), uShFade: v(1), uRain: v(0), uHeadPos: v(new THREE.Vector3()),
};
const S = THREE.ShaderChunk as any;
export const FOG_FN = /* glsl */`
uniform vec3 uFogCol,uFogSun; uniform float uFogDen,uFogH,uFogY,uHaze; uniform vec3 uSunDir;
vec3 fogColorDir(vec3 d){ float mu=max(dot(d,uSunDir),0.); float m2=mu*mu; float m8=m2*m2*m2*m2; return uFogCol+uFogSun*(m2*.12+m8*.33+m8*m8*m8*.55); }
float fogTrans(vec3 d,float dist,float cy){ float k=d.y*dist/uFogH; float e=abs(k)<1e-3?1.:(1.-exp(-clamp(k,-20.,20.)))/k;
  float od=(uHaze+uFogDen*exp(-clamp((cy-uFogY)/uFogH,-1.5,20.))*e)*dist; return exp(-od); }
`;
S.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif`;
S.fog_vertex = `#ifdef USE_FOG\nvFogV=mvPosition.xyz;\n#endif`;
S.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogV;\n#ifndef FOGFN\n#define FOGFN\n${FOG_FN}\n#endif\n#endif`;
S.fog_fragment = `#ifdef USE_FOG
{ float fd=length(vFogV); vec3 fdir=(vFogV/fd)*mat3(viewMatrix); float ft=fogTrans(fdir,fd,cameraPosition.y);
#ifdef FOG_ADDITIVE
 gl_FragColor.rgb*=ft;
#else
 gl_FragColor.rgb=mix(fogColorDir(fdir),gl_FragColor.rgb,ft);
#endif
#ifdef OPAQUE
 gl_FragColor.a=1.-(1.-gl_FragColor.a)*ft;
#endif
}
#endif`;
// --- shadow filter: rotated Vogel disk, temporally jittered so TAA resolves it into a soft penumbra
S.shadowmap_pars_fragment = S.shadowmap_pars_fragment.replace(/float getShadow\([\s\S]*?\n\t}\n/, `
	uniform float uShTaps; uniform float uFrame;
	float ignS(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 sc ) {
		sc.xyz/=sc.w; sc.z+=shadowBias;
		if(sc.x<0.||sc.x>1.||sc.y<0.||sc.y>1.||sc.z>1.) return 1.;
		float a=ignS(gl_FragCoord.xy+uFrame*vec2(5.588,3.17))*6.2831853, s=0.;
		for(int i=0;i<16;i++){ if(float(i)>=uShTaps) break; float r=sqrt((float(i)+.5)/uShTaps)*shadowRadius; float t=a+float(i)*2.3999632;
			s+=texture2DCompare(shadowMap, sc.xy+vec2(cos(t),sin(t))*r/shadowMapSize, sc.z); }
		return mix(1.,s/uShTaps,shadowIntensity);
	}
`);
if (!S.shadowmap_pars_fragment.includes('ignS')) throw new Error('shadow patch failed');
// --- lighting: one sun/moon with three cascades + a world-space light grid instead of per-light uniforms
const lfb: string = S.lights_fragment_begin; const d0 = lfb.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), d1 = lfb.indexOf('#if ( NUM_RECT_AREA_LIGHTS');
S.lights_fragment_begin = lfb.slice(0, d0) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
{
	getDirectionalLightInfo( directionalLights[0], directLight ); float sh=1.;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS >= 3
	if(receiveShadow){
		float dj=.06*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))));
		vec3 c0=vDirectionalShadowCoord[0].xyz,c1=vDirectionalShadowCoord[1].xyz,c2=vDirectionalShadowCoord[2].xyz;
		vec2 a0=abs(c0.xy-.5),a1=abs(c1.xy-.5),a2=abs(c2.xy-.5); DirectionalLightShadow s;
		if(max(a0.x,a0.y)<.42+dj&&c0.z<1.){ s=directionalLightShadows[0]; sh=getShadow(directionalShadowMap[0],s.shadowMapSize,1.,s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[0]); }
		else if(max(a1.x,a1.y)<.42+dj&&c1.z<1.){ s=directionalLightShadows[1]; sh=getShadow(directionalShadowMap[1],s.shadowMapSize,1.,s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[1]); }
		else if(max(a2.x,a2.y)<.49){ s=directionalLightShadows[2]; sh=getShadow(directionalShadowMap[2],s.shadowMapSize,1.,s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[2]);
			sh=mix(sh,1.,smoothstep(.36,.49,max(a2.x,a2.y))); }
	}
	#endif
	#ifdef CLOUD_SHADOW
	sh*=cloudShadow(vWP);
	#endif
	gSh=sh*SUN_OCC; directLight.color*=gSh;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#endif
#if defined( RE_Direct ) && defined( LGRID )
if(uLightsOn>.5){
	vec3 lwp=geometryPosition*mat3(viewMatrix)+cameraPosition; vec2 gc=(lwp.xz-uGridOrg)/16.;
	if(gc.x>=0.&&gc.y>=0.&&gc.x<48.&&gc.y<48.){ ivec2 ic=ivec2(gc);
		for(int k=0;k<8;k++){ float id=texelFetch(uGridTex,ivec2(ic.x*8+k,ic.y),0).r; if(id<0.) break;
			vec4 la=texelFetch(uLightTex,ivec2(int(id),0),0), lb=texelFetch(uLightTex,ivec2(int(id),1),0), lc=texelFetch(uLightTex,ivec2(int(id),2),0);
			vec3 L=la.xyz-lwp; float d2=dot(L,L), r2=la.w*la.w; if(d2>r2) continue; float w=1.-d2*d2/(r2*r2); vec3 ln=L/sqrt(d2);
			float at=w*w/(d2+.6)*smoothstep(lb.w,lb.w+lc.w,dot(-ln,lc.xyz)); 
#ifdef INTERIOR
at*=smoothstep(.93,.62,ln.y)*.6;
#endif
if(at<1e-4) continue;
			directLight.color=lb.rgb*at; directLight.direction=mat3(viewMatrix)*ln; directLight.visible=true;
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		} }
}
#endif
` + lfb.slice(d1);

export const COMMON_FRAG = /* glsl */`
#define LGRID
#ifndef SUN_OCC
#define SUN_OCC 1.
#endif
uniform highp sampler2D uLightTex,uGridTex; uniform vec2 uGridOrg; uniform float uLightsOn;
uniform float uTime,uWet,uPuddle,uSnow,uSnowRoad,uNight,uLit,uShop,uCarOcc,uParallax; uniform vec2 uOrigin,uWind; uniform sampler2D uNoise;
uniform float uCloudSh,uCloudCov; uniform vec2 uCloudOff;
uniform float uRain;
varying vec3 vWP; float gSh=1.;
float h11(float p){ return fract(sin(p*127.1)*43758.5453); }
float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
#define CLOUD_SHADOW
float cloudShadow(vec3 wp){ if(uCloudSh<.01) return 1.; vec2 p=(wp.xz+uOrigin)/4096.*2.+uCloudOff; float n=texture2D(uNoise,p).r*.6+texture2D(uNoise,p*4.).g*.4; return 1.-uCloudSh*smoothstep(.62-uCloudCov*.45,.78-uCloudCov*.45,n); }
/* tangent frame from derivatives, so merged geometry needs no tangent attribute */
mat3 tbnD(vec3 p,vec3 N,vec2 uv){ vec3 a=dFdx(p),b=dFdy(p); vec2 c=dFdx(uv),d=dFdy(uv); vec3 q=cross(b,N),r=cross(N,a); vec3 T=q*c.x+r*d.x,B=q*c.y+r*d.y; float s=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); return mat3(T*s,B*s,N); }
`;
export interface Hooks { key: string; vPars?: string; vNormal?: string; vMain?: string; vEnd?: string; fPars?: string; color?: string; rough?: string; normal?: string; emissive?: string; phys?: string; ao?: string; post?: string; out?: string; uniforms?: Record<string, { value: any }>; defines?: Record<string, any>; }
const all: THREE.Material[] = [];
export const allMaterials = all;
/** Builds a PBR material wired into the global lighting/fog/weather uniforms with optional GLSL injected at each stage. */
export function mkMat(params: any, h: Hooks, physical = false): THREE.MeshStandardMaterial {
  const m: any = physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  if (h.defines) m.defines = { ...(m.defines || {}), ...h.defines };
  m.onBeforeCompile = (sh: any) => {
    Object.assign(sh.uniforms, G, h.uniforms || {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime,uSnow; uniform vec2 uWind,uOrigin;\n${h.vPars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${h.vNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${h.vMain || ''}`)
      .replace('#include <worldpos_vertex>', `vec4 worldPosition=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nworldPosition=instanceMatrix*worldPosition;\n#endif\nworldPosition=modelMatrix*worldPosition; vWP=worldPosition.xyz;\n${h.vEnd || ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON_FRAG}\n${h.fPars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${h.color || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${h.rough || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${h.normal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${h.emissive || ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${h.phys || ''}`)
      .replace('#include <aomap_fragment>', h.ao || '')
      .replace('#include <transmission_fragment>', h.post || '')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${h.out || ''}`);
  };
  m.customProgramCacheKey = () => h.key;
  all.push(m); return m;
}
/** Depth-only twin of a material whose vertices move (wind, wheels) or which is alpha-cut. */
export function mkDepth(vPars: string, vMain: string, map?: THREE.Texture, key = '', uniforms = {}) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: map || null, alphaTest: map ? .4 : 0, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, G, uniforms); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec2 uWind,uOrigin;\n${vPars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vMain}`); };
  m.customProgramCacheKey = () => 'depth' + key; return m;
}
export const FS_VERT = `out vec2 vUv; void main(){ vUv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(vUv*2.-1.,0.,1.); }`;
const fsGeo = new THREE.BufferGeometry(); fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); fsGeo.setDrawRange(0, 3);
const fsMesh = new THREE.Mesh(fsGeo); fsMesh.frustumCulled = false; const fsScene = new THREE.Scene(); fsScene.add(fsMesh); const fsCam = new THREE.Camera();
export function fsMat(frag: string, uniforms: Record<string, any> = {}, extra: any = {}) {
  return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;' + FS_VERT, fragmentShader: `precision highp float; precision highp int; precision highp sampler2DArray; in vec2 vUv; layout(location=0) out vec4 o;\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...extra });
}
/** Full-screen pass into a target (or an array layer of it). */
export function pass(r: THREE.WebGLRenderer, mat: THREE.Material, rt: THREE.WebGLRenderTarget | null, layer = 0) {
  fsMesh.material = mat; const ac = r.autoClear, sa = r.shadowMap.autoUpdate, sn = r.shadowMap.needsUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
  r.setRenderTarget(rt, layer); r.render(fsScene, fsCam); r.autoClear = ac; r.shadowMap.autoUpdate = sa; r.shadowMap.needsUpdate = sn;
}

/* Sky fill is mixed towards grey: eyes adapt to blue shade, cameras balance it, and raw skylight turns tarmac navy. */
THREE.ShaderChunk.lights_fragment_end = THREE.ShaderChunk.lights_fragment_end.replace('RE_IndirectDiffuse( irradiance', '\n#ifdef INTERIOR\n#define SKYSAT .18\nradiance = mix( vec3( dot( radiance, vec3( .30, .50, .20 ) ) ), radiance, .4 );\n#else\n#define SKYSAT .52\n#endif\niblIrradiance = mix( vec3( dot( iblIrradiance, vec3( .30, .50, .20 ) ) ), iblIrradiance, SKYSAT );\n\tRE_IndirectDiffuse( irradiance');
