import * as THREE from 'three';
import { G, mkMat, mkDepth } from './shared';
import { Textures } from './textures';

const UB_V = /* glsl */`
attribute vec4 aCol,aMat,aInst; attribute vec3 aTint; varying vec2 vU; varying vec3 vC; varying float vAO; flat varying vec4 vM; flat varying vec4 vI; varying vec3 vLP; varying vec3 vNW;
#ifdef CAR
attribute vec4 aPiv; mat3 rX(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c);} mat3 rY(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c);} 
#endif
#ifdef PED
attribute vec4 aPiv;
#endif
`;
const CAR_N = `\n#ifdef CAR\nif(aPiv.w>.5){ objectNormal=rX(-aInst.y)*objectNormal; if(aPiv.w>1.5) objectNormal=rY(aInst.z)*objectNormal; }\n#endif\n`;
const CAR_P = /* glsl */`
#ifdef CAR
if(aPiv.w>.5){ transformed-=aPiv.xyz; transformed=rX(-aInst.y)*transformed; if(aPiv.w>1.5) transformed=rY(aInst.z)*transformed; transformed+=aPiv.xyz; }
#endif
#ifdef PED
{ float a=sin(aInst.y+(aPiv.w>2.5?3.14159:0.))*aPiv.x*aInst.z; if(aPiv.w>.5){ vec3 q=transformed; q.y-=aPiv.y; float c=cos(a),s=sin(a); float k=smoothstep(0.,-.15,q.y); float y=q.y*c-q.z*s,z=q.y*s+q.z*c; transformed.y=mix(transformed.y,y+aPiv.y,k); transformed.z=mix(transformed.z,z,k); } transformed.y+=abs(cos(aInst.y))*.03*aInst.z; }
#endif
`;
const UB_VM = CAR_P + /* glsl */`
vU=uv; vM=aMat; vAO=aCol.a; vC=aCol.rgb*aCol.rgb*2.; vI=aInst; vLP=transformed; int fl=int(aMat.w+.5);
#ifdef USE_INSTANCING
if((fl&1)==1) vC*=aTint;
#endif
`;
const UB_VE = `vNW=inverseTransformDirection(transformedNormal,viewMatrix);`;
const UB_F = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uArrC,uArrN; uniform sampler2D uAtlas; varying vec2 vU; varying vec3 vC; varying float vAO; flat varying vec4 vM; flat varying vec4 vI; varying vec3 vLP; varying vec3 vNW;
uniform vec4 uCarLamp; uniform float uDash;
float U_r,U_m,U_ao; vec3 U_n,U_e; float U_cc; float U_refl;
vec3 warmth(float h){ return h<.55?vec3(1.,.62,.28):h<.82?vec3(1.,.80,.55):h<.95?vec3(.85,.93,1.):h<.985?vec3(.45,.6,1.):vec3(1.,.35,.75); }
/* Interior mapping: every window is a real box room with its own lamp, wallpaper and curtains, resolved per pixel. */
void windowRoom(vec2 uv,vec2 sz,float seed,float style,mat3 T,vec3 V,out vec3 alb,out vec3 em){
	float a=h21(vec2(seed*.731+vI.x*17.3,vI.x*3.1+seed*.113)),b=h11(a*91.7+3.),c=h11(a*37.1+7.),d=h11(a*13.7+1.);
	vec3 rd=-vec3(dot(V,T[0]),dot(V,T[1]),max(dot(V,T[2]),.08)); vec3 p=vec3(uv*sz,0.);
	bool off=style>.5&&style<1.5, shop=style>1.5&&style<2.5;
	float dep=shop?6.:off?5.:3.6; vec2 lo=shop?vec2(-3.,-.6):vec2(-.8,-.85), hi=sz+(shop?vec2(3.,.7):vec2(.8,.5));
	vec3 tt=vec3((rd.x>0.?hi.x-p.x:lo.x-p.x)/rd.x,(rd.y>0.?hi.y-p.y:lo.y-p.y)/rd.y,-dep/rd.z); float t=min(min(tt.x,tt.y),tt.z); vec3 q=p+rd*t;
	vec3 wall=mix(vec3(.75,.68,.55),mix(vec3(.55,.66,.62),vec3(.78,.6,.55),d),c); vec3 col=wall;
	if(t==tt.y) col=rd.y>0.?vec3(.9):vec3(.28,.18,.11); else { float hh=(q.y-lo.y)/(hi.y-lo.y); 
		if(t==tt.z){ float fx=floor(q.x*1.3+d*9.); float fh=.22+.45*h11(fx+a*50.); if(shop){ if(a>.62){ col=mix(vec3(.62,.58,.52),vec3(.30,.36,.36),step(.5,d)); if(hh<.34) col=mix(vec3(.30,.20,.12),vec3(.75),step(.31,hh)); float fr=fract(q.x*.42); if(hh>.48&&hh<.74&&fr>.2&&fr<.7) col=mix(vec3(.12),vec3(.55,.48,.38),h11(floor(q.x*.42)+a*9.)); }
			else { float row=floor(hh*6.),fy=fract(hh*6.),ix=floor(q.x*6.),grp=h11(floor(q.x*1.1+row*.37)*3.7+row*11.+a*40.),it=h11(ix*1.7+row*5.3); vec3 hue=mix(vec3(.62,.55,.42),mix(vec3(.50,.20,.14),mix(vec3(.18,.30,.38),vec3(.30,.38,.22),step(.66,grp)),step(.33,grp)),.62); float tall=.45+.42*it; col=fy<.10?vec3(.42,.38,.33):fy<.10+tall*.82&&fract(q.x*6.)>.10?hue*(.65+.6*h11(ix+row)):vec3(.16,.14,.12); } } else if(hh<fh&&h11(fx*3.1+a)>.35) col=mix(vec3(.2,.12,.07),vec3(.45,.4,.36),h11(fx+7.*a)); else if(!off&&abs(q.x-sz.x*.5)<.45&&hh>.52&&hh<.78&&d>.5) col=vec3(.35,.3,.4); } 
		else if(hh<.45&&abs(q.z+dep*.5)<.7&&c>.4) col=vec3(.3,.2,.14); }
	vec3 lp=vec3(sz.x*.5,hi.y-.35,-dep*.45); vec3 l=lp-q; float il=1./(.35+dot(l,l)*.55)*(.45+.55*clamp(-q.z/dep*2.,0.,1.))+.12; if(off) il=.40+.18*step(.5,fract(q.x*.6))*step(fract(q.z*.5),.5);
	bool lit=a<uLit; if(off){ vec2 bq=floor((vWP.xz+uOrigin)/44.); float fr_=h21(vec2(floor(vWP.y/3.3)+bq.x*7.,bq.y*3.+1.)); lit=fr_<uLit*.55?a<.86:a<uLit*.10; } if(shop) lit=uShop>.5||a<.15; if(style>2.5) lit=true;
	vec3 lc=off?mix(vec3(1.,.86,.64),vec3(.86,.95,1.),h21(floor(vWP.yy/3.3)+floor((vWP.xz+uOrigin)/44.)))*.9:shop?vec3(1.,.93,.8):style>2.5?vec3(1.,.75,.42)*.6:warmth(b); vec3 e=col*lc*il*(shop?2.2:1.5);
	/* curtains hang just behind the pane */
	vec2 cp=(p+rd*(-.14/rd.z)).xy/sz; float cur=0.; vec3 cc=mix(vec3(.85,.8,.7),mix(vec3(.6,.25,.2),vec3(.35,.5,.35),d),step(.6,c));
	if(!off&&!shop&&style<2.5){ float w=.10+.2*b; cur=step(cp.x,w*step(.2,d))+step(1.-w*step(.35,b),cp.x); float tulle=step(.45,c)*.62; float fold=.75+.25*sin(cp.x*sz.x*38.+d*6.); cur=clamp(cur,0.,1.); vec3 ce=(cur>.5?cc:vec3(.95))*fold; float ck=max(cur*.93,tulle); if(d>.86) { ck=.95; ce=cc*fold; } e=mix(e,ce*lc*.42*(ck>.9?.55:1.),ck); col=mix(col*.25,ce*.8,ck); }
	else if(off){ float bl=step(1.-.7*c*step(.5,b),cp.y); float sl=.6+.4*step(.4,fract(cp.y*sz.y*16.)); e=mix(e,vec3(.8)*sl*.5,bl*.9); col=mix(col*.25,vec3(.6)*sl,bl); }
	else col*=.3;
	alb=col*.32; em=lit?e*mix(.35,1.,uNight):vec3(0.);
}
`;
const UB_COLOR = /* glsl */`
int lay=int(vM.x+.5), kd=int(vM.y+.5), fg=int(vM.w+.5); vec3 Ng=normalize(vNormal); vec3 Vv=normalize(vViewPosition); mat3 T=tbnD(-vViewPosition,Ng,vU); vec2 uq=vU; float dst=length(vViewPosition);
U_e=vec3(0.); U_m=0.; U_cc=0.; U_refl=0.; vec3 alb; vec4 nr; vec2 dx=dFdx(vU),dy=dFdy(vU);
if(lay==31){ vec4 s=texture2D(uAtlas,vU); if(s.a<.35) discard; alb=s.rgb*vC; nr=vec4(.5,.5,.55,1.); if(kd==3) U_e=alb*(.25+2.2*uNight); if(kd==12) alb*=1.; if(kd==24) U_e=alb*1.5; }
else {
	if(uParallax>.5&&dst<40.&&(lay==2||lay==3||lay==6||lay==27||lay==10)){ vec3 vt=vec3(dot(Vv,T[0]),dot(Vv,T[1]),dot(Vv,T[2])); vec2 st=-vt.xy/max(vt.z,.25)*(lay==3||lay==27?.016:.008); float hh=1.; for(int i=0;i<6;i++){ float hs=textureGrad(uArrC,vec3(uq,vM.x),dx,dy).a; if(hs>=hh) break; hh-=.166; uq+=st*.166*6.*.35; } }
	vec4 cA=textureGrad(uArrC,vec3(uq,vM.x),dx,dy); nr=textureGrad(uArrN,vec3(uq,vM.x),dx,dy); alb=cA.rgb*cA.rgb*vC;
}
vec3 np=vec3(nr.xy*2.-1.,1.); if(kd==0||kd==20||kd==21) np.xy*=1.15; U_n=normalize(T*np); U_r=nr.z; U_ao=nr.w*vAO; float vert=1.-abs(vNW.y);
vec3 wN=U_n*mat3(viewMatrix); vec2 wq=(vWP.xz+uOrigin);
#ifndef CAR
if((fg&4)==4){ /* rain streaks, soot and efflorescence that differ on every instance */
	float hz=dot(vWP.xz+uOrigin,vec2(abs(vNW.z),abs(vNW.x))); float st=texture2D(uNoise,vec2(hz*.125,vLP.y*.006+vI.x*7.)).g, bl=texture2D(uNoise,vec2(hz*.0234375,vLP.y*.03)+vI.x).r, fine=texture2D(uNoise,vec2(hz*.5,vLP.y*.02)).g;
	alb*=mix(1.,.62,smoothstep(.45,.75,st)*vert); alb*=.78+.4*bl; alb=mix(alb,alb*vec3(.80,.72,.62),smoothstep(.52,.72,fine)*.45*vert); alb*=mix(.62,1.,smoothstep(0.,1.4,vLP.y+bl)); }
#endif
if(kd==1||kd==23){ vec3 a2,e2; vec2 sz=max(aSz(vC),vec2(.2)); windowRoom(vU,sz,vM.z+floor(vLP.x*1.7)*3.+floor(vLP.y*.37)*31.+floor(vLP.z*1.7)*7.,kd==23?2.:float(fg>>4),T,Vv,a2,e2); alb=a2; U_e=e2; U_r=.06; float tl=h21(vec2(vM.z,vI.x))-.5; U_n=normalize(Ng+T[0]*(tl*.05+.012*(texture2D(uNoise,vWP.xz*.21+vWP.y*.17).r-.5))+T[1]*.02*(texture2D(uNoise,vWP.xy*.19).g-.5)); U_ao=1.; }
else if(kd==2) { U_e=vC*uNight*9.; alb=vec3(.8); }
else if(kd>=4&&kd<=7||kd==22){ float ph=fract(uTime/40.+vI.y); float R=step(ph,.46)+step(.94,ph)*0.; float gph=ph; bool g=gph>=.50&&gph<.92,y=gph>=.92&&gph<.97||gph>=.47&&gph<.50,r=!g&&!(gph>=.92&&gph<.97); if(gph>.86&&gph<.92) g=g&&fract(uTime*1.4)<.5; bool on=kd==4?r:kd==5?y:kd==6?g:kd==7?(gph<.42&&(gph<.34||fract(uTime*1.4)<.5)):gph>=.42; U_e=on?vC*7.:vec3(0.); alb=vC*.12; U_r=.3; }
else if(kd==8) U_e=vC*3.5;
else if(kd==9) U_e=vC*8.*step(.55,fract(uTime*.5+vI.x));
else if(kd==10){ alb=vec3(.015); U_r=.05; U_ao=1.; }
else if(kd==11){ alb=vec3(.62,.63,.65)*vC; U_m=1.; U_r=.13+.2*nr.z*0.; }
else if(kd==24&&lay!=31){ U_e=vC*uDash; }
#ifdef CAR
else if(kd==13){ alb=vC; U_r=.42; U_cc=1.; U_m=.25; }
else if(kd==14){ alb=vC*.5; U_e=vC*(CARL.y+CARL.x*.18); U_r=.12; U_cc=1.; }
else if(kd==15){ float hb=CARL.x; U_e=vC*hb*14.; alb=mix(vec3(.75),vec3(.16,.17,.19),vM.z); U_m=mix(.6,.92,vM.z); U_r=mix(.15,.07,vM.z); U_cc=1.; }
else if(kd==16||kd==17){ float on=kd==16?CARL.z:CARL.w; U_e=vec3(1.,.32,.02)*on*9.; alb=vC*.6; U_r=.15; U_cc=1.; }
else if(kd==18){ U_e=vec3(1.)*LAMP_REV*5.; alb=vec3(.7); U_r=.15; U_cc=1.; }
#endif
else if(kd==19){ U_r=.9; }
/* weather response */
float up=wN.y; bool shel=(fg&2)==2||kd==1||kd==23||kd==20||lay==31;
#ifndef INTERIOR
if(!shel){ float wet=uWet*vAO; alb*=mix(1.,.6,wet*(1.-U_m)*(kd==13?0.:1.)); U_r=mix(U_r,min(U_r,.22),wet*smoothstep(.2,.9,vNW.y)); U_r=mix(U_r,U_r*.75,wet);
	if(uSnow>.01){ float nn=texture2D(uNoise,wq*.25).r*.65+texture2D(uNoise,wq*2.).g*.35; float sn=smoothstep(.42,.72,vNW.y*.8+up*.25+(nn-.5)*.9-(1.-uSnow)*.9)*step(.001,uSnow); if(lay==16) sn=0.; sn*=smoothstep(.12,.45,vAO)
		#ifdef CAR
		*vI.w
		#endif
		; alb=mix(alb,vec3(.80,.84,.90)*(.9+.15*nn),sn); U_r=mix(U_r,.82,sn); U_m*=1.-sn; U_cc*=1.-sn; U_n=normalize(mix(U_n,Ng+T[0]*(nn-.5)*.35,sn)); U_e*=1.-sn*.6; } }
#endif
diffuseColor.rgb=alb;`;
const SZ = `vec2 aSz(vec3 c){ return sqrt(c*.5).xy*8.; }`;
const UB: any = {
  vPars: UB_V, vNormal: CAR_N, vMain: UB_VM, vEnd: UB_VE, fPars: UB_F + SZ, color: UB_COLOR, rough: 'roughnessFactor=U_r; metalnessFactor=U_m;', normal: 'normal=U_n;', emissive: 'totalEmissiveRadiance=U_e;',
  ao: 'reflectedLight.indirectDiffuse*=U_ao*ENVK; reflectedLight.indirectSpecular*=min(1.,U_ao*1.3)*ENVK;\n#ifdef INTERIOR\nreflectedLight.indirectSpecular*=mix(.45,1.,U_m); reflectedLight.directSpecular*=mix(.5,1.,U_m);\n#endif\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect*=ENVK*min(1.,U_ao*1.3);\n#endif',
};
export class Materials {
  uber: THREE.Material; car: THREE.Material; hero: THREE.Material; interior: THREE.Material; ped: THREE.Material; road: THREE.Material; terrain: THREE.Material; foliage: THREE.Material; bark: THREE.Material; grass: THREE.Material; decal: THREE.Material; carDepth: THREE.Material; pedDepth: THREE.Material; folDepth: THREE.Material; impostor: THREE.Material; impDepth: THREE.Material; track: THREE.Material;
  heroLamp = { value: new THREE.Vector4(0, 0, 0, 0) }; heroRev = { value: 0 }; dash = { value: 1 };
  terr = { uLay: { value: new THREE.Vector4(11, 12, 13, 14) }, uGrassA: { value: new THREE.Color() }, uGrassB: { value: new THREE.Color() }, uCrop: { value: new THREE.Color() }, uCropLay: { value: 18 }, uSnowLine: { value: 1e5 } };
  fol = { uLeaf: { value: null as THREE.Texture }, uImp: { value: null as THREE.Texture }, uImpN: { value: null as THREE.Texture } };
  dec = { value: null as THREE.Texture }; roadTex = { uRC: { value: null as THREE.Texture }, uRN: { value: null as THREE.Texture } };
  constructor(tex: Textures) {
    const lampU = { uCarLamp: this.heroLamp, uDash: this.dash, uHRev: this.heroRev };
    this.uber = mkMat({}, { key: 'uber', ...UB, defines: { ENVK: '1.' }, uniforms: lampU });
    this.uber.side = THREE.FrontSide;
    const bits = `#define CARL vec4(mod(vI.x,2.),step(4.,mod(vI.x,8.)),step(8.,mod(vI.x,16.)),step(16.,mod(vI.x,32.)))\n#define LAMP_REV step(32.,mod(vI.x,64.))\n`;
    const cc = 'material.clearcoat=U_cc; material.clearcoatRoughness=.045;';
    this.car = mkMat({ clearcoat: 1 }, { key: 'car', ...UB, fPars: bits + UB.fPars, phys: cc, defines: { CAR: 1, ENVK: '1.' }, uniforms: lampU }, true);
    this.hero = mkMat({ clearcoat: 1 }, { key: 'hero', ...UB, fPars: 'uniform float uHRev;\n#define CARL uCarLamp\n#define LAMP_REV uHRev\n' + UB.fPars, phys: cc, defines: { CAR: 1, ENVK: '1.' }, uniforms: lampU }, true);
    this.interior = mkMat({}, { key: 'interior', ...UB, defines: { INTERIOR: 1, ENVK: '(uCarOcc*.8)' }, uniforms: lampU, side: THREE.DoubleSide } as any);
    this.ped = mkMat({}, { key: 'ped', ...UB, defines: { PED: 1, ENVK: '1.' }, uniforms: lampU });
    const dp = 'attribute vec4 aInst,aPiv;\n' + UB_V.split('\n').filter(l => l.includes('mat3 rX')).join('').replace('attribute vec4 aPiv;', '');
    this.carDepth = mkDepth('#define CAR\n' + dp, CAR_P, null, 'car'); this.pedDepth = mkDepth('#define PED\nattribute vec4 aInst,aPiv;', CAR_P, null, 'ped');
    // ---------------------------------------------------------------- road
    this.road = mkMat({}, {
      key: 'road', uniforms: this.roadTex, vPars: 'attribute vec4 aRoad,aStyle; varying vec4 vR; flat varying vec4 vS; attribute float aOcc; varying float vOcc;', vMain: 'vR=aRoad; vS=aStyle; vOcc=aOcc;',
      fPars: /* glsl */`precision highp sampler2DArray; uniform sampler2DArray uArrC,uArrN; uniform sampler2D uRC,uRN; varying vec4 vR; flat varying vec4 vS; varying float vOcc; vec3 R_n; float R_r,R_refl;
float ln(float x,float c,float w,float fw){ return smoothstep(w*.5+fw,w*.5-fw,abs(x-c)); }
vec2 ripples(vec2 p,float t){ vec2 s=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(3.+float(k)*2.3)+float(k)*7.7; vec2 i=floor(q),f=fract(q)-.5; float h=h21(i),a=fract(t*1.7+h); vec2 o=f-(vec2(h21(i+3.1),h21(i+9.7))-.5)*.5; float d=length(o); s+=o/max(d,.01)*sin((d-a*.45)*48.)*smoothstep(.1,.0,abs(d-a*.45))*(1.-a); } return s; }`,
      color: /* glsl */`
float lat=vR.x,s=vR.y,hw=vR.z,ln_=vR.w; int surf=int(vS.y+.5),stl=int(vS.x+.5),cen=int(vS.z+.5),edg=int(vS.w+.5); vec3 Ng=normalize(vNormal); vec2 ru=vec2(lat,s)/4.; mat3 T=tbnD(-vViewPosition,Ng,ru); float dst=length(vViewPosition); vec2 wq=vWP.xz+uOrigin;
float n0=texture2D(uNoise,vec2(lat,s)/64.).r,n1=texture2D(uNoise,vec2(lat,s)/12.8).g,n2=texture2D(uNoise,vec2(lat,s)/3.2).r; float lw=hw/ln_; float lc=mod(abs(lat),lw)-lw*.5; float trk=exp(-pow((abs(lc)-.78)/.24,2.)); if(ln_<.9) trk=0.;
vec4 cA; vec4 nr; vec3 alb;
if(surf==3){ cA=texture(uArrC,vec3(ru*1.6,17.)); nr=texture(uArrN,vec3(ru*1.6,17.)); alb=cA.rgb*cA.rgb*mix(.75,1.05,trk*.6+n0*.4); nr.xy=mix(nr.xy,vec2(.5),trk*.45); }
else if(surf==4){ cA=texture(uArrC,vec3(ru*2.5,27.)); nr=texture(uArrN,vec3(ru*2.5,27.)); alb=mix(cA.rgb*cA.rgb,vec3(.115,.108,.10),.28)*(.8+.3*n0); }
else { cA=texture2D(uRC,ru); nr=texture2D(uRN,ru); vec4 cB=texture2D(uRC,ru*.37+.21); alb=mix(cA.rgb*cA.rgb,cB.rgb*cB.rgb,.35)*(surf==2?2.1:1.25); alb*=.72+.55*n0; alb=mix(alb,alb*.72,trk*.6); alb=mix(alb,alb*1.22,smoothstep(.3,0.,abs(lc))*.35);
	float age=surf==1?1.:surf==0?.35:.6; vec2 pc=vec2(floor((lat+hw)/(lw*.5)),floor(s/6.4)); float ph=h21(pc+float(stl)*7.); vec2 pf=vec2(fract((lat+hw)/(lw*.5)),fract(s/6.4)); vec2 pe=min(pf,1.-pf)*vec2(lw*.5,6.4); if(ph<.16*age){ float in_=smoothstep(.12,.16,min(pe.x,pe.y)); alb=mix(alb,vec3(.045,.045,.048)*(.8+.5*n2),in_*.85); alb*=1.-.6*smoothstep(.03,.0,abs(min(pe.x,pe.y)-.14)); }
	float cr=texture2D(uNoise,vec2(lat,s)/9.6+vec2(n1*.03)).b; float cm=smoothstep(.42,.62,n0+age*.12)*age; float ck=smoothstep(.055,.0,cr)*cm; float fc=smoothstep(.05,.0,texture2D(uNoise,vec2(lat,s)/2.4).b)*smoothstep(.56,.7,n1+age*.06)*age; ck=max(ck,fc*.8); if(surf==2) ck=max(ck,smoothstep(.02,.005,abs(fract(s/6.)-.5)-.497+.497)*0.+smoothstep(.02,.008,min(fract(s/6.),1.-fract(s/6.))*6.)); alb*=1.-.72*ck; nr.w*=1.-.5*ck; float sl=smoothstep(.028,.012,abs(lat+.03*(n2-.5)))*age; alb*=1.-.55*sl; }
/* --- painted markings, worn by traffic --- */
float fw=max(fwidth(lat),.004),al=abs(lat); float wear=smoothstep(.25,.55,n2*.6+n1*.55+(1.-trk)*.12-(surf==1?.12:0.)); float mk=0.; vec3 mc=vec3(.72); vec3 yel=vec3(.75,.42,.03);
if(surf!=3&&surf!=4){ 
	if(stl==1){ if(cen==2) { mk=ln(al,.13,.11,fw); mc=yel; } else if(cen==1){ mk=max(ln(lat,-.13,.11,fw)*step(fract(s/12.),.25),ln(lat,.13,.11,fw)*1.); mc=yel; } else if(cen==3){ mk=ln(lat,0.,.12,fw)*step(fract(s/12.),.25); mc=yel; } if(edg>0) { float e=ln(al,hw-.3,.11,fw); mk=max(mk,e); if(e>.01) mc=vec3(.72); } }
	else if(stl==4){ float e=edg>0?ln(al,hw-.3,.11,fw):0.; mk=max(e,cen==2?ln(al,.13,.11,fw):cen>0?ln(lat,0.,.12,fw)*step(fract(s/9.),.34):0.); }
	else { float w=stl==0?.12:.12; if(cen==2) mk=ln(al,.14,w,fw); else if(cen==1) mk=ln(lat,0.,w,fw)*step(fract(s/(stl==0?12.:9.)),stl==0?.3333:.3333); else if(cen==3) mk=ln(lat,0.,w,fw); if(edg==1) mk=max(mk,ln(al,hw-.22,.12,fw)); if(edg==2) mk=max(mk,ln(al,hw-.22,.12,fw)*step(fract(s/4.),.5)); }
	if(ln_>1.5) for(float i=1.;i<3.;i++) if(i<ln_-.5) { float m=ln(al,lw*i,.11,fw)*step(fract(s/12.),.3333); if(m>.01) mc=vec3(.72); mk=max(mk,m); }
	mk*=wear*.92; }
alb=mix(alb,mc*(.8+.3*n2),mk); nr.xy=mix(nr.xy,vec2(.5),mk*.5); R_r=mix(nr.z,.62,mk);
vec3 np=vec3((nr.xy*2.-1.)*(surf>2?1.:.42)*(1.-smoothstep(30.,140.,dst)*.7),1.); float w=uWet*vOcc; float low=n0*.75+n1*.25; float pd=smoothstep(.60-.28*uPuddle,.66-.24*uPuddle,low+trk*.055+(surf==1?.03:0.))*uPuddle*vOcc*smoothstep(0.,.05,w); if(ln_<.9) pd*=.5;
/* --- snow: loose powder, compacted wheel tracks, slush --- */
float sn=0.; if(uSnowRoad>.01){ float cov=uSnowRoad*1.45-.62*trk*(1.25-uSnowRoad)+(n0-.5)*.8+(n1-.5)*.5+smoothstep(hw-.9,hw,al)*.7; sn=smoothstep(.36,.72,cov)*vOcc; float tr=trk*.6; vec4 sA=texture(uArrN,vec3(vec2(lat,s)/5.,16.)); vec3 sc=mix(vec3(.74,.78,.84),vec3(.42,.41,.41),clamp(tr*.75+(1.-sn)*.5+n2*.18,0.,1.)); alb=mix(alb*(1.-.3*uSnowRoad),sc,sn); np=mix(np,vec3((sA.xy*2.-1.)*vec2(.55,.30)*(1.+.5*(1.-trk))+vec2(sin(lat*60.+n2*9.)*.14*trk,0.),1.),sn); R_r=mix(mix(R_r,.35,uSnowRoad*.6),mix(.75,.48,tr),sn); pd*=1.-sn; w*=1.-sn*.8; }
if(surf==3) pd*=.7;
alb*=mix(1.,.52,w*(1.-pd*.3)); R_r=mix(R_r,.32+.12*n2,w*.85); R_r=mix(R_r,.045,pd); np.xy*=mix(1.,.45,w); np.xy*=1.-pd*.97; if(uRain>.02&&dst<26.) np.xy+=ripples(vec2(lat,s),uTime)*.11*uRain*max(pd,w*.25)*(1.-dst/26.);
R_n=normalize(T*np); R_refl=clamp(pd*1.+w*.42+(sn*trk*.06),0.,1.); diffuseColor.rgb=alb;`,
      rough: 'roughnessFactor=R_r; metalnessFactor=0.;', normal: 'normal=R_n;', ao: 'float rao=nr.w*mix(.05,1.,vOcc); reflectedLight.indirectDiffuse*=rao; reflectedLight.indirectSpecular*=mix(.05,1.,vOcc);', out: 'gl_FragColor.a=1.-R_refl*.95;',
    });
    // ---------------------------------------------------------------- terrain
    this.terrain = mkMat({}, {
      key: 'terrain', uniforms: this.terr, vPars: 'attribute vec4 aSplat; varying vec4 vSp; varying vec3 vNW;', vMain: 'vSp=aSplat;', vEnd: 'vNW=inverseTransformDirection(transformedNormal,viewMatrix);',
      fPars: /* glsl */`precision highp sampler2DArray; uniform sampler2DArray uArrC,uArrN; uniform vec4 uLay; uniform float uSnowLine; uniform vec3 uGrassA,uGrassB,uCrop; uniform float uCropLay; varying vec4 vSp; varying vec3 vNW; vec3 E_n; float E_r;
void ly(float l,vec2 p,inout vec4 c,out vec4 n){ vec4 a=texture(uArrC,vec3(p,l)),b=texture(uArrC,vec3(p.yx*.25+.37,l)); c=vec4(mix(a.rgb*a.rgb,b.rgb*b.rgb,.42),a.a); n=texture(uArrN,vec3(p,l)); }`,
      color: /* glsl */`
vec2 wq=vWP.xz+uOrigin; float dst=length(vViewPosition); vec3 Ng=normalize(vNormal); float n0=texture2D(uNoise,wq/512.).r,n1=texture2D(uNoise,wq/64.).g,n2=texture2D(uNoise,wq/16.).r; vec4 cg,ng,c2,n_; ly(uLay.x,wq/4.,cg,ng); vec3 gt=mix(uGrassA,uGrassB,clamp((n0-.5)*2.2+(n1-.5)*1.4+.5,0.,1.)); float gl=dot(cg.rgb,vec3(.33)); vec3 alb=gt*(gl/.055)*.55*(.75+.5*n2)+cg.rgb*.12; vec4 nr=ng; float H=cg.a;
float wd=vSp.x+(n1-.5)*.5*step(.02,vSp.x)*step(vSp.x,.98); float wf=smoothstep(.35,.65,vSp.y+(n1-.5)*.6+(n2-.5)*.3), wc=vSp.z, slope=1.-vNW.y; float hi=smoothstep(110.,420.,vWP.y),wr=smoothstep(.27,.50,slope*(1.+hi*.9)+hi*.06+vSp.w*.5+(n1-.5)*.18+(n2-.5)*.1);
if(wf>.01){ ly(uLay.z,wq/4.,c2,n_); alb=mix(alb,mix(c2.rgb*(.42+.4*n1),alb,.18+.34*smoothstep(.45,.6,n2)),wf); nr=mix(nr,n_,wf); }
if(wc>.01){ ly(uCropLay,wq/4.,c2,n_); float k=smoothstep(.4,.6,wc); alb=mix(alb,c2.rgb*uCrop*(.8+.4*n1),k); nr=mix(nr,n_,k); }
if(wd>.01){ ly(uLay.y,wq/4.,c2,n_); float k=smoothstep(.35,.62,wd+(c2.a-.5)*.3); alb=mix(alb,c2.rgb*1.1,k); nr=mix(nr,n_,k); }
vec3 rkN=vec3(0.); if(wr>.01){ vec3 aw=pow(abs(vNW),vec3(4.)); aw/=aw.x+aw.y+aw.z; vec3 q=vec3(wq.x,vWP.y,wq.y)/8.; vec4 a=texture(uArrC,vec3(q.zy,uLay.w)),b=texture(uArrC,vec3(q.xz,uLay.w)),c=texture(uArrC,vec3(q.xy,uLay.w)); vec4 r=a*aw.x+b*aw.y+c*aw.z; vec4 rb=texture(uArrC,vec3(q.xy*.25+q.zy*.125,uLay.w)); vec4 na=texture(uArrN,vec3(q.zy,uLay.w))*aw.x+texture(uArrN,vec3(q.xz,uLay.w))*aw.y+texture(uArrN,vec3(q.xy,uLay.w))*aw.z; vec3 rk=r.rgb*r.rgb; rk=mix(rk,vec3(dot(rk,vec3(.34)))*vec3(1.02,1.,.97),.72); float far=smoothstep(50.,420.,dst); if(far>.01){ /* ledges, gullies and strata that still read from across a valley */ vec2 rq=vec2(dot(wq,vec2(.8,.6)),vWP.y*2.2+dot(wq,vec2(.3,-.4))); float m0=texture2D(uNoise,rq/900.).r,m1=texture2D(uNoise,rq/260.).g,m2=texture2D(uNoise,rq.yx/110.).r; float m=m0*.45+m1*.35+m2*.2; rk*=mix(1.,.45+1.25*smoothstep(.25,.75,m),far); vec2 e2=vec2(9.,0.); float hx=texture2D(uNoise,(wq+e2.xy)/300.).g-texture2D(uNoise,(wq-e2.xy)/300.).g,hz=texture2D(uNoise,(wq+e2.yx)/300.).g-texture2D(uNoise,(wq-e2.yx)/300.).g; rkN=vec3(hx,0.,hz)*far*wr*5.; }
alb=mix(alb,rk*vec3(.66,.68,.71)*(.70+rb.a*.9),wr); nr=mix(nr,vec4((na.xy-.5)*1.7+.5,na.zw),wr); }
vec3 tx=normalize(cross(vec3(0,0,1),vNW)); vec3 wn=normalize(vNW+(-(nr.x*2.-1.)*-1.)*vec3(1,0,0)*.9+(nr.y*2.-1.)*vec3(0,0,1)*.9); E_r=nr.z;
float sn=0.; float sl=smoothstep(uSnowLine-90.,uSnowLine+160.,vWP.y+(n1-.5)*170.+(n0-.5)*160.); float uSn=max(uSnow,sl); if(uSn>.01){ vec4 s1=texture(uArrN,vec3(wq/8.,16.)),s2=texture(uArrN,vec3(wq/2.,16.)); sn=smoothstep(.35,.62,vNW.y*1.15-.32+(n2-.5)*.55+(n1-.5)*.35-(1.-uSn)*1.1-wr*.25*(1.-sl)+sl*(.10+.55*smoothstep(uSnowLine,uSnowLine+520.,vWP.y))-vSp.x*.12); vec3 snc=vec3(.80,.845,.91)*(.93+.1*n1); vec3 sw=normalize(vNW+vec3(s1.x*2.-1.,0.,s1.y*2.-1.)*.65+vec3(s2.x*2.-1.,0.,s2.y*2.-1.)*.35); alb=mix(alb,snc,sn); wn=normalize(mix(wn,sw,sn)); float gl2=step(.985,texture2D(uNoise,wq*2.).a)*step(dst,30.); E_r=mix(E_r,mix(.86,.25,gl2),sn); }
alb*=mix(1.,.62,uWet*(1.-sn)); E_r=mix(E_r,E_r*.6,uWet*(1.-sn)); E_n=normalize(mat3(viewMatrix)*normalize(mix(wn,vNW,smoothstep(120.,900.,dst)*.6)-rkN)); diffuseColor.rgb=alb;`,
      rough: 'roughnessFactor=E_r; metalnessFactor=0.;', normal: 'normal=E_n;', ao: 'reflectedLight.indirectDiffuse*=nr.w; reflectedLight.indirectSpecular*=.35;',
    });
    // ---------------------------------------------------------------- foliage
    const WIND = `float wph=dot(instanceMatrix[3].xz+uOrigin,vec2(.13,.17)); float wk=WK; transformed.xz+=uWind*(sin(uTime*1.7+wph+transformed.y*.5)*.5+.5+.35*sin(uTime*4.3+wph*3.+transformed.x*2.))*wk;`;
    const folV = 'attribute vec4 aInst; attribute vec3 aTint; varying vec2 vU; varying vec3 vT; varying vec3 vNW; varying float vAO; attribute vec4 aCol; varying vec3 vLP; flat varying float vSeed;';
    const FC = /* glsl */`vec4 lf=texture2D(uLeaf,vU); float la=lf.a*1.25; if(la<.42) discard; vec3 alb=lf.rgb/max(lf.a,.05)*vT; vec3 F_n=normalize(vNormal); float up=normalize(vNW).y;
if(uSnow>.01){ float nn=texture2D(uNoise,vLP.xz*.31+vLP.y*.27+vSeed).r+texture2D(uNoise,vU*3.).g*.45; float sn=smoothstep(.72,1.02,up*.60+nn*.60-(1.-uSnow)*1.2)*SNK*(vU.x>.5&&vU.x<.75&&vU.y<.5?.45:.9); alb=mix(alb,vec3(.78,.83,.90),sn); } alb*=mix(1.,.7,uWet); diffuseColor.rgb=alb;`;
    const FP = 'reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*gSh*TRL*pow(max(dot(-geometryViewDir,directionalLights[0].direction),0.),3.)*RECIPROCAL_PI*2.2;';
    this.foliage = mkMat({ side: THREE.DoubleSide }, { key: 'fol', uniforms: this.fol, defines: { SNK: '1.', TRL: '1.' }, vPars: folV, vMain: `vU=uv; vT=aTint*aCol.rgb*aCol.rgb*2.; vAO=aCol.a; vLP=transformed; vSeed=aInst.x; ` + WIND.replace('WK', 'smoothstep(1.,14.,transformed.y)*.22'), vEnd: 'vNW=inverseTransformDirection(transformedNormal,viewMatrix);', fPars: 'uniform sampler2D uLeaf; varying vec2 vU; varying vec3 vT,vNW,vLP; varying float vAO; flat varying float vSeed;', color: FC, rough: 'roughnessFactor=.72; metalnessFactor=0.;', normal: 'normal=F_n;', ao: 'reflectedLight.indirectDiffuse*=vAO; reflectedLight.indirectSpecular*=vAO*.5;', post: FP });
    this.folDepth = mkDepth('varying vec2 vU2;', `vU2=uv; ` + WIND.replace('WK', 'smoothstep(1.,14.,transformed.y)*.22').replace(/instanceMatrix/g, 'instanceMatrix'), null, 'fol', this.fol);
    const patchCut = (m: THREE.Material, tex: string) => { const o = m.onBeforeCompile; m.onBeforeCompile = (s: any, r) => { o.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D ${tex}; varying vec2 vU2;`).replace('#include <map_fragment>', `if(texture2D(${tex},vU2).a<.38) discard;`); }; m.side = THREE.DoubleSide; };
    patchCut(this.folDepth, 'uLeaf');
    this.impostor = mkMat({ side: THREE.DoubleSide }, { key: 'imp', uniforms: this.fol, defines: { SNK: '1.', TRL: '.7' }, vPars: folV, vMain: `vU=uv; vT=vec3(1.)*mix(vec3(1.),aTint,.8); vAO=mix(.55,1.,smoothstep(0.,1.,uv.y)); vLP=transformed; vSeed=aInst.x;`, vEnd: 'vNW=inverseTransformDirection(transformedNormal,viewMatrix);', fPars: 'uniform sampler2D uImp; varying vec2 vU; varying vec3 vT,vNW,vLP; varying float vAO; flat varying float vSeed;', color: FC.replace('texture2D(uLeaf', 'texture2D(uImp').replace('la<.42', 'la<.36').replace('up*.60', 'up*.52').replace('(vU.x>.5&&vU.x<.75&&vU.y<.5?.45:.9)', '.72'), rough: 'roughnessFactor=.8; metalnessFactor=0.;', normal: 'normal=F_n;', ao: 'reflectedLight.indirectDiffuse*=vAO; reflectedLight.indirectSpecular*=.2;', post: FP });
    this.impDepth = mkDepth('varying vec2 vU2;', 'vU2=uv;', null, 'imp', this.fol); patchCut(this.impDepth, 'uImp');
    // ---------------------------------------------------------------- grass: blades sink into the ground with distance instead of popping
    this.grass = mkMat({ side: THREE.DoubleSide }, {
      key: 'grass', uniforms: this.fol, defines: { TRL: '1.3' }, vPars: 'attribute vec4 aG; attribute vec3 aGC; varying vec2 vU; varying vec3 vT; varying float vH; uniform float uGrassR;',
      vMain: /* glsl */`{ vec3 gp=aG.xyz; float a=fract(aG.w)*6.2831; float sz=floor(aG.w)/32.; vec3 wp=(modelMatrix*vec4(gp,1.)).xyz; float dd=distance(wp,cameraPosition); float fade=1.-smoothstep(uGrassR*.55,uGrassR,dd+fract(aG.w*7.)*uGrassR*.25); float c=cos(a),s=sin(a); vec3 q=transformed*sz; q.y*=fade*(1.-uSnow*.55); vH=uv.y; q=vec3(q.x*c-q.z*s,q.y,q.x*s+q.z*c); q.xz+=uWind*(sin(uTime*2.1+wp.x*.4+wp.z*.3)*.5+.6)*q.y*q.y*.35; transformed=gp+q; if(fade<.01) transformed=vec3(0.,-1e4,0.); vU=uv; vU.x=(floor(fract(aG.w*3.7)*2.)+uv.x)*.25; vU.y=uv.y*.5; vT=aGC; }`,
      vNormal: 'objectNormal=vec3(0.,1.,0.);', fPars: 'uniform sampler2D uLeaf; varying vec2 vU; varying vec3 vT; varying float vH;',
      normal: 'normal=normalize(vNormal);', color: `vec4 lf=texture2D(uLeaf,vU); if(lf.a*1.3<.4) discard; vec3 alb=lf.rgb/max(lf.a,.05)*vT*mix(.35,1.15,vH); alb=mix(alb,vec3(.78,.83,.9),uSnow*smoothstep(.35,.9,vH)*.8); alb*=mix(1.,.7,uWet); diffuseColor.rgb=alb;`, rough: 'roughnessFactor=.8;', ao: 'reflectedLight.indirectDiffuse*=mix(.4,1.,vH); reflectedLight.indirectSpecular*=.25;', post: FP,
    });
    (this.fol as any).uGrassR = { value: 70 };
    // ---------------------------------------------------------------- decals (potholes, manholes, crosswalks, arrows)
    this.decal = mkMat({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, { key: 'decal', uniforms: { uDec: this.dec }, vPars: 'attribute vec4 aDec; varying vec2 vU; flat varying vec4 vD;', vMain: 'vU=uv; vD=aDec;', fPars: 'uniform sampler2D uDec; varying vec2 vU; flat varying vec4 vD; vec3 D_n; float D_r;', color: /* glsl */`vec4 d=texture2D(uDec,vU); vec3 Ng=normalize(vNormal); mat3 T=tbnD(-vViewPosition,Ng,vU); float e=1./1024.; float hx=dot(texture2D(uDec,vU+vec2(e,0.)).rgb-texture2D(uDec,vU-vec2(e,0.)).rgb,vec3(.33)),hy=dot(texture2D(uDec,vU+vec2(0.,e)).rgb-texture2D(uDec,vU-vec2(0.,e)).rgb,vec3(.33)); D_n=normalize(T*vec3(-hx*vD.x,-hy*vD.x,1.)); float a=d.a*vD.z; float nn=texture2D(uNoise,(vWP.xz+uOrigin)*.5).r; a*=mix(1.,smoothstep(.3,.6,nn+.12),vD.y); a*=1.-smoothstep(.3,.75,uSnowRoad+nn*.3-.1); D_r=mix(.85,.12,uWet*.8); diffuseColor=vec4(d.rgb*d.rgb*mix(1.,.6,uWet),a);`, rough: 'roughnessFactor=D_r;', normal: 'normal=D_n;' });
    this.track = mkMat({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }, { key: 'track', vPars: 'attribute vec4 aTr; varying vec4 vTr;', vMain: 'vTr=aTr;', fPars: 'varying vec4 vTr; ', color: `float e=smoothstep(0.,.18,vTr.x)*smoothstep(1.,.82,vTr.x); float tread=.62+.38*sin(vTr.y*95.+sin(vTr.x*18.)*2.)*step(.2,fract(vTr.x*4.)); if(vTr.w>1.5){ float g=.6+.4*step(.18,fract(vTr.x*5.)); diffuseColor=vec4(vec3(.008),clamp(e*g*vTr.z*(1.-uSnowRoad)*.8,0.,.8)); } else { float a=e*vTr.z*max(uSnowRoad*.8,uSnow*step(.5,vTr.w)); a*=mix(.7,1.,tread); vec3 c=mix(vec3(.36,.37,.39),vec3(.58,.61,.66),tread); diffuseColor=vec4(c,clamp(a,0.,.85)); }`, rough: 'roughnessFactor=.5;' });
  }
  setRoad(t: Textures) { this.roadTex.uRC.value = t.road.c; this.roadTex.uRN.value = t.road.n; }
}
