// Global lighting model shared by every material:
//  - dappled canopy light on the sun, soft sky occlusion near and under the ground
//  - warm chamber lights underground, thin-surface translucency, aerial haze
import * as THREE from 'three';

// Sunlight through a high canopy: shadows are crisp where things touch and melt with distance from the caster.
{
  const C = THREE.ShaderChunk, s = C.shadowmap_pars_fragment, a = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a);
  if (a > 0 && b > a) C.shadowmap_pars_fragment = s.slice(0, a) + /* glsl */`#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
      float an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, bz=0., bn=0.; vec2 uv=shadowCoord.xy; float tx=1./shadowMapSize.x;
      for(int i=0;i<6;i++){ float r=sqrt((float(i)+.5)/6.)*.0075, t=an+float(i)*2.399963; float z=unpackRGBAToDepth(texture2D(shadowMap,uv+vec2(cos(t),sin(t))*r)); if(z<shadowCoord.z-r*.40){ bz+=z; bn+=1.; } }
      if(bn>.5){ float pen=clamp((shadowCoord.z-bz/bn)*.30,tx*1.3,.013), sh=0.; for(int i=0;i<11;i++){ float r=sqrt((float(i)+.5)/11.)*pen, t=an+float(i)*2.399963; sh+=texture2DCompare(shadowMap,uv+vec2(cos(t),sin(t))*r,shadowCoord.z-r*.40); } shadow=sh/11.; }
    ` + s.slice(b);
}
export const MAX_CAVE = 8;
const black = new THREE.DataTexture(new Float32Array([0]), 1, 1, THREE.RedFormat, THREE.FloatType); black.needsUpdate = true;
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;

export const G = {
  uTime: { value: 0 },
  tHeight: { value: black }, uHeightXf: { value: new THREE.Vector4(0, 0, 1, -1000) }, // x = (wx+ox)*s
  tGobo: { value: white }, uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() }, uGobo: { value: 1 },
  uCaveP: { value: Array.from({ length: MAX_CAVE }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uCaveC: { value: Array.from({ length: MAX_CAVE }, () => new THREE.Vector3()) },
  uCaveAmb: { value: new THREE.Vector3(0.47, 0.435, 0.375) },
  uUnder: { value: 0 }, uFogD: { value: 0.0017 }, uFogA: { value: new THREE.Color(0.070, 0.098, 0.088) }, uFogB: { value: new THREE.Color(0.62, 0.57, 0.43) },
  uWind: { value: new THREE.Vector4(1, 0.25, 1, 0) }, uHero: { value: new THREE.Vector4(0, -999, 0, 1) }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, // uSee: keep the line of sight to the hero open
  uCut: { value: 0 }, tCut: { value: black }, uCutXf: { value: new THREE.Vector4(0, 0, 1, 1) }, // curved cut-away surface z=f(x,y) for the empire view
};

export const GLSL_COMMON = /* glsl */`
uniform float uTime; uniform highp sampler2D tHeight; uniform vec4 uHeightXf; uniform sampler2D tGobo; uniform vec3 uSunDir; uniform float uGobo;
float groundH(vec2 p){ vec2 uv=(p+uHeightXf.xy)*uHeightXf.z; return uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1. ? uHeightXf.w : texture2D(tHeight,uv).r; }
float canopy(vec3 p){
  vec3 s=uSunDir; vec3 u=normalize(cross(s,vec3(0.,0.,1.))), v=cross(s,u); vec2 q=vec2(dot(p,u),dot(p,v));
  vec2 sway=vec2(sin(uTime*.31),cos(uTime*.23))*.9;
  float a=texture2D(tGobo,q*.0042+sway*.0009+.31).r; float b=texture2D(tGobo,q*.0131+sway*.004).g;
  return mix(1., a*mix(.45,1.,b), uGobo);
}`;

// whole plants that cross the line of sight to the hero fade out together, so nothing looks sliced
export const SEE_V = /* glsl */`uniform vec4 uSee; varying float vSee;
float seeK(vec3 p,float w){ vec3 a=uSee.xyz-cameraPosition,f=p-cameraPosition; float l=length(a); a/=l; float t=dot(f,a); float k=0.; if(t>0.){ float r=max(0.,length(f-a*t)-w)/max(t,.4)*l; k=smoothstep(uSee.w*1.05,uSee.w*.55,r)*smoothstep(l+.45,l-.5,t); } return max(k,smoothstep(1.7,.8,length(f)-w)); }`;

const FRAG_HEAD = /* glsl */`
varying vec3 vWPos; ${GLSL_COMMON}
uniform vec4 uSee;
void seeThrough(){ if(uSee.w<=0.) return; vec3 a=uSee.xyz-cameraPosition, f=vWPos-cameraPosition; float l=length(a); a/=l; float t=dot(f,a); float r=length(f-a*t)/max(t,.05)*l; float k=max(smoothstep(uSee.w*1.5,uSee.w*.8,r)*smoothstep(l-.5,l-2.6,t),smoothstep(2.2,1.1,length(f))); k=k*1.45-.2; if(k>fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard; }
uniform vec4 uCaveP[${MAX_CAVE}]; uniform vec3 uCaveC[${MAX_CAVE}]; uniform vec3 uCaveAmb; uniform float uUnder; uniform float uFogD; uniform vec3 uFogA; uniform vec3 uFogB; uniform float uCut; uniform highp sampler2D tCut; uniform vec4 uCutXf;
float cutZ(vec3 p){ return texture2D(tCut,clamp((p.xy-uCutXf.xy)*uCutXf.zw,.004,.996)).r; }
float gTrans=0.,gPile=0.; vec3 gTransC=vec3(1.); float gAO=1.; float gSky=1.; float gEmitCave=1.;
// film-style kicker: a soft light behind the subject, on the sun's side of the frame, so animals always carry a bright edge
vec3 kickDir(){ float s=(viewMatrix*vec4(uSunDir,0.)).x; return normalize(vec3(clamp(s*3.,-1.,1.)*.62,.62,-.70)); }
vec3 kickCol(vec3 p){ return mix(vec3(1.,.70,.42)*1.15,vec3(1.,.93,.80)*4.6*mix(.55,1.,canopy(p)),gSky); }
float skyVis(vec3 p){ float d=groundH(p.xz)-p.y; return d>0.? exp(-d*1.1) : mix(.62,1.,smoothstep(0.,9.,-d)); }
`;

export function patch(mat, o = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev.call(mat, sh, r);
    Object.assign(sh.uniforms, G, o.uniforms || {});
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = v.replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nuniform vec4 uWind;uniform vec4 uHero;\n${o.vGround ? GLSL_COMMON : 'uniform float uTime;'}\n${o.vHead || ''}`);
    if (o.vNormal) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vNormal}`);
    if (o.vPos) v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vPos}`);
    if (o.vNormalFull) v = v.replace('#include <beginnormal_vertex>', o.vNormalFull);
    if (o.vPosFull) v = v.replace('#include <begin_vertex>', o.vPosFull);
    v = v.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
      #endif
      wq=modelMatrix*wq; ${o.vWorld || ''} vWPos=wq.xyz; ${o.vWorld ? 'mvPosition=viewMatrix*wq; gl_Position=projectionMatrix*mvPosition;' : ''} }`);
    if (o.vWorld) v = v.replace('#include <worldpos_vertex>', `#if defined(USE_ENVMAP)||defined(DISTANCE)||defined(USE_SHADOWMAP)||defined(USE_TRANSMISSION)||NUM_SPOT_LIGHT_COORDS>0
      vec4 worldPosition=vec4(vWPos,1.);
      #endif`);
    f = f.replace('#include <common>', `#include <common>\n${FRAG_HEAD}\n${o.seeWhole ? 'varying float vSee;' : ''}\n${o.fHead || ''}`);
    f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n if(uCut>.5 && vWPos.z>cutZ(vWPos)) { ${o.noClip ? '' : 'discard;'} }\n${o.solid ? '' : o.seeWhole ? 'if(vSee>.14&&vSee*1.5-.2>=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;' : 'seeThrough();'}\n${o.fStart || ''}`);
    if (o.fColor) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${o.fColor}`);
    if (o.fRough) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.fRough}`);
    if (o.fNormal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.fNormal}`);
    if (o.fEmissive) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.fEmissive}`);
    f = f.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'void RE_IndirectDiffuse_Physical', `void thinLight(const in IncidentLight dl,const in vec3 n,const in vec3 v,inout ReflectedLight r){
        float bl=saturate(-dot(n,dl.direction)*.85+.15); float fw=pow(saturate(dot(v,-dl.direction)),6.); r.directDiffuse+=gTrans*gTransC*dl.color*(bl*RECIPROCAL_PI+fw*.22*gTrans); if(gPile>0.){ float rim=pow(1.-saturate(dot(n,v)),2.4), back=saturate(.5-.5*dot(v,dl.direction)); r.directDiffuse+=gPile*vec3(1.,.93,.80)*dl.color*rim*(.03+.42*back*back); } }
      void RE_IndirectDiffuse_Physical`));
    f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
      .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=canopy(vWPos);')
      .replace(/(getDirectionalLightInfo[\s\S]*?RE_Direct\([^;]*;)/, '$1 if(gTrans+gPile>0.) thinLight(directLight,geometryNormal,geometryViewDir,reflectedLight);')
      + /* glsl */`
      gSky=skyVis(vWPos);
      if(gSky<.985){ float k=1.-gSky; for(int i=0;i<${MAX_CAVE};i++){ vec3 L=uCaveP[i].xyz-vWPos; float d2=dot(L,L), R=uCaveP[i].w; float at=saturate(1.-d2/(R*R)); if(at<=0.) continue; at*=at; at*=1./(1.+d2*.02);
        IncidentLight cl; cl.direction=normalize(L); cl.color=uCaveC[i]*at*k*gAO; cl.visible=true;
        vec3 wn=normalize(mix(geometryNormal,(viewMatrix*vec4(cl.direction,0.)).xyz,.25)); cl.direction=normalize((viewMatrix*vec4(cl.direction,0.)).xyz);
        RE_Direct(cl,geometryPosition,wn,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); if(gTrans>0.) thinLight(cl,geometryNormal,geometryViewDir,reflectedLight);} }`);
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse*=gSky*gAO*vec3(1.0,1.0,.96); reflectedLight.indirectSpecular*=gSky*mix(gAO,1.,.3);
      reflectedLight.indirectDiffuse+=uCaveAmb*(1.-gSky)*gAO*gAO*diffuseColor.rgb*gEmitCave; ${o.fLit || ''}`);
    f = f.replace('#include <opaque_fragment>', `${o.fOut || ''}\n#include <opaque_fragment>`);
    f = f.replace('#include <fog_fragment>', `{ vec3 fd=vWPos-cameraPosition; float fl=length(fd); fd/=fl; float s=pow(saturate(dot(fd,uSunDir)*.5+.5),5.);
      float a=1.-exp(-fl*uFogD*(1.-uUnder)-pow(fl*uFogD*.55*(1.-uUnder),2.)); vec3 fc=mix(uFogA,uFogB,s*.8); float gh=smoothstep(0.,-6.,vWPos.y-groundH(vWPos.xz)); a*=1.-gh;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,saturate(a)); ${o.noFog ? '' : ''} }`);
    sh.vertexShader = v; sh.fragmentShader = f; mat.userData.shader = sh;
    o.after && o.after(sh);
  };
  const key = o.key || (o.key = 'p' + patch._n++); mat.customProgramCacheKey = () => key;
  return mat;
}
patch._n = 0;

// depth material that mirrors a vertex patch (for shadows)
export function depthOf(o = {}, params = {}) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, ...params });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, G, o.uniforms || {}); let v = sh.vertexShader;
    v = v.replace('#include <common>', `#include <common>\nvarying vec3 vWPos;uniform vec4 uWind;uniform vec4 uHero;\n${o.vGround ? GLSL_COMMON : 'uniform float uTime;'}\n${o.vHead || ''}`);
    v = v.replace('#include <beginnormal_vertex>', '');
    if (o.vPosFull) v = v.replace('#include <begin_vertex>', (o.vNormalFull || '') + o.vPosFull);
    if (o.vPos) v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vPos}`);
    if (o.vWorld) v = v.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
      #endif
      wq=modelMatrix*wq; ${o.vWorld} vWPos=wq.xyz; mvPosition=viewMatrix*wq; gl_Position=projectionMatrix*mvPosition; }`);
    if (o.fDepth) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${o.fDepthHead || ''}`).replace('#include <map_fragment>', `#include <map_fragment>\n${o.fDepth}`);
    sh.vertexShader = v;
  };
  const key = (o.key || 'd' + patch._n++) + '_d'; m.customProgramCacheKey = () => key;
  return m;
}
