// GPU-articulated arthropods. All pose data lives in one float texture (16 texels per animal);
// the vertex shader solves the leg IK, so hundreds of fully jointed ants cost a handful of draw calls.
import * as THREE from 'three';
import { patch, depthOf } from './shading.js';

export const STRIDE = 16;
const RIG = /* glsl */`
attribute float aId; uniform highp sampler2D tCrit; uniform vec3 rHead,rPet,rGas,rMand,rScape; uniform vec2 rAnt; uniform vec3 rHip[NLEG]; uniform vec3 rSeg[NLEG]; uniform float rBend;
varying vec3 vLoc; varying vec3 vLocN; varying vec4 vMask; varying vec3 vColA; varying vec3 vColB; varying float vPart; varying float vWet;
vec4 CD(int k){ return texelFetch(tCrit,ivec2(k,int(aId+.5)),0); }
vec3 rx(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z); }
vec3 ry(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z); }
vec3 qrot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void frame(vec3 a,vec3 b,vec3 yref,float L,inout vec3 p,inout vec3 n){ vec3 z=b-a; float l=max(length(z),1e-4); z/=l; vec3 x=normalize(cross(yref,z)); vec3 y=cross(z,x); p.z*=l/L; p=a+x*p.x+y*p.y+z*p.z; n=x*n.x+y*n.y+z*n.z; }
void rig(inout vec3 p,inout vec3 n,int part){
  vec4 d0=CD(0),d1=CD(1),d2=CD(2),d3=CD(3);
  if(part>=10){ int li=(part-10)/3, si=part-10-li*3; vec4 ft=CD(6+li); vec3 H=rHip[li],F=ft.xyz,S=rSeg[li];
    vec3 hv=F-H; hv.y=0.; float hl=max(length(hv),1e-3); vec3 dir=hv/hl; float tk=clamp(hl/((S.x+S.y+S.z)*.62),.25,1.);
    vec3 A=F+normalize(-dir*.85*tk+vec3(0.,.62,0.))*S.z; vec3 e=A-H; float d=length(e); e/=d; float dm=(S.x+S.y)*.985; d=clamp(d,abs(S.x-S.y)+.03,dm); A=H+e*d;
    float x=(S.x*S.x-S.y*S.y+d*d)/(2.*d), h=sqrt(max(S.x*S.x-x*x,0.)); vec3 up=vec3(dir.x*.15,1.,dir.z*.15); vec3 pole=normalize(up-e*dot(up,e)); vec3 K=H+e*x+pole*h;
    if(si==0) frame(H,K,pole,S.x,p,n); else if(si==1) frame(K,A,pole,S.y,p,n); else frame(A,F,vec3(0.,1.,0.)+dir*.4,S.z,p,n);
  } else if(part==9){ p*=d3.w; float s=clamp(-p.z*rBend,0.,1.); float a=d3.y*(.55+.45*s); p=ry(rx(p,a),d3.z); n=ry(rx(n,a),d3.z); vec3 g=rGas-rPet; p+=rPet+ry(rx(g,d3.y*.35),d3.z*.35);
  } else if(part==8){ p=ry(rx(p,d3.y*.35),d3.z*.35)+rPet; n=ry(rx(n,d3.y*.35),d3.z*.35);
  } else if(part>=1){
    if(part==2||part==3){ float s=part==2?1.:-1.; p=ry(p,s*d2.z); n=ry(n,s*d2.z); p+=rMand*vec3(s,1.,1.); }
    else if(part>=4){ float s=part<6?1.:-1.; vec4 a=CD(part<6?4:5); vec3 o=rScape*vec3(s,1.,1.);
      if(part==4||part==6){ p=ry(rx(p,-a.y),s*a.x); n=ry(rx(n,-a.y),s*a.x); }
      else { float bz=p.z/rAnt.y; float c=bz*bz*.5; p=rx(p,c*.55); n=rx(n,c*.9); p=ry(rx(p,-a.w),s*a.z); n=ry(rx(n,-a.w),s*a.z); p+=ry(rx(vec3(0.,0.,rAnt.x),-a.y),s*a.x); }
      p+=o; }
    p*=d3.x; p=ry(rx(p,d2.y),d2.x)+rHead; n=ry(rx(n,d2.y),d2.x);
  }
  if(d2.w>.5&&(part<=1||part==8)) p=vec3(0.,-.2,0.);
  p=d0.xyz+qrot(d1,p*d0.w); n=qrot(d1,n);
}`;
const V_BODY = {
  n: /* glsl */`vec3 objectNormal=aN.xyz; vec3 rP=position; int rPart=int(aN.w*32767.+.5); vLoc=position; vLocN=objectNormal; vMask=aMask; vPart=float(rPart); vec4 cA=CD(14),cB=CD(15); vColA=cA.rgb; vColB=cB.rgb; vWet=cA.w; rig(rP,objectNormal,rPart);
  #ifdef USE_TANGENT
  vec3 objectTangent=vec3(tangent.xyz);
  #endif
  `,
  p: `vec3 transformed=rP;`,
};
const HEAD = `attribute vec4 aN; attribute vec4 aMask;\n${RIG}`;
const HAIR_HEAD = `attribute vec4 aRoot; attribute vec4 aDir; attribute vec2 aT; uniform float uHairW; varying float vEdge; varying float vT; varying float vTone;\n${RIG}`;
const HAIR = {
  n: /* glsl */`vec3 dl=aDir.xyz; int rPart=int(aRoot.w+.5); vec3 rP=aRoot.xyz; vec3 nn=normalize(dl); float hl=length(dl)*CD(0).w; vec3 q0=rP,dn=nn; rig(q0,dn,rPart); 
    float tone=floor(aDir.w)/100.; float wd=fract(aDir.w)*.01*CD(0).w; vTone=tone; vT=aT.x; vMask=vec4(0.); vPart=float(rPart); vLoc=rP; vLocN=nn; vec4 cA=CD(14),cB=CD(15); vColA=cA.rgb; vColB=cB.rgb; vWet=cA.w;
    vec3 hs=fract(sin(vec3(dot(aRoot.xyz,vec3(127.1,311.7,74.7)),dot(aRoot.xyz,vec3(269.5,183.3,246.1)),dot(aRoot.xyz,vec3(113.5,271.9,124.6)))*7.)*43758.5453); vec3 bow=cross(dn,normalize(hs-.5)); vec3 tipB=dn*hl*(aT.x-.10*aT.x*aT.x); vec3 droop=(bow*.20+vec3(0.,-.02,0.))*hl*aT.x*aT.x; vec3 hp=q0+tipB+droop; vec3 vd=normalize(cameraPosition-hp); vEdge=1.-abs(dot(dn,vd)); vec3 sd=normalize(cross(dn,vd)); float pxw=length(cameraPosition-hp)*uHairW; float w=max(wd,pxw); w*=smoothstep(hs.x-.08,hs.x,wd/w*1.5+.10)*smoothstep(.35,.95,length(cameraPosition-hp)); // none right on the lens
    hp+=sd*aT.y*w*(1.-aT.x*.85); vec3 objectNormal=normalize(dn+vd*.35);`,
  p: `vec3 transformed=hp;`,
};

const F_HEAD = /* glsl */`varying vec3 vLoc; varying vec3 vLocN; varying vec4 vMask; varying vec3 vColA; varying vec3 vColB; varying float vPart; varying float vWet; uniform sampler2D tChitin; uniform vec3 uSpec; uniform vec4 uPat; uniform vec3 rEye,rEyeR;
vec3 hexC(vec2 p){ const vec2 s=vec2(1.,1.7320508); vec4 c=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5; vec4 h=vec4(p-c.xy*s,p-(c.zw+.5)*s); vec2 o=dot(h.xy,h.xy)<dot(h.zw,h.zw)?h.xy:h.zw; vec2 a=abs(o); return vec3(o,max(dot(a,s*.5),a.x)); }
vec3 triN(vec3 p,vec3 n,float s){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec2 a=texture2D(tChitin,p.yz*s).xy*2.-1., b=texture2D(tChitin,p.zx*s).xy*2.-1., c=texture2D(tChitin,p.xy*s).xy*2.-1.; return vec3(0.,a)*w.x+vec3(b.y,0.,b.x)*w.y+vec3(c,0.)*w.z; }
float hexD(vec2 p){ p.x*=1.1547; p.y+=mod(floor(p.x),2.)*.5; p=abs(mod(p,1.)-.5); return abs(max(p.x*1.5+p.y,p.y*2.)-1.); }
float gFacet=1.; float gEye=0.,gFine=.5,gThin=0.;`;

export function critterMaterials(opts) {
  const { rig, tex, nleg = 6, chitin, extraColor = '', rough = 0, sss = 0.35, hairColor = [0.62, 0.43, 0.2] } = opts;
  const hips = [], segs = [];
  for (let i = 0; i < nleg; i++) { const l = i >> 1, s = i & 1 ? -1 : 1, h = rig.hips[l]; hips.push(new THREE.Vector3(h[0] * s, h[1], h[2])); segs.push(new THREE.Vector3(...rig.seg[l])); }
  const v3 = (a) => ({ value: new THREE.Vector3(...a) });
  const uniforms = { tCrit: { value: tex }, tChitin: { value: chitin }, uSpec: { value: new THREE.Vector3(...(opts.spec || [1, 1, 1])) }, uPat: { value: new THREE.Vector4(...(opts.pat || [0, 0, 0, 0])) }, rHead: v3(rig.head), rPet: v3(rig.petiole), rGas: v3(rig.gaster), rMand: v3(rig.mand), rScape: v3(rig.scape), rEye: v3(rig.eye || [0, 0, 0]), rEyeR: v3(rig.eyeR || [1, 1, 1]), rAnt: { value: new THREE.Vector2(rig.scapeLen, rig.funLen) }, rHip: { value: hips }, rSeg: { value: segs }, rBend: { value: opts.bend || 1.1 }, uHairW: { value: 0.00036 } };
  const N = `#define NLEG ${nleg}\n`;
  const po = {
    solid: 1, key: 'crit' + nleg + (opts.name || ''), uniforms, vHead: N + HEAD, vNormalFull: V_BODY.n, vPosFull: V_BODY.p, fHead: F_HEAD,
    fColor: /* glsl */`{ float sp=vMask.a; vec3 col=mix(vColA,vColB,vMask.r); float mem=smoothstep(.12,.45,sp)*(1.-step(.7,sp)); col=mix(col,vec3(.42,.27,.13)*(.5+vColB),mem*.55); ${extraColor}
       float fine=texture2D(tChitin,vLoc.xy*3.1+vLoc.zz*2.3).z, blot=texture2D(tChitin,vLoc.zy*.83+vLoc.xx*.6+.37).z; col*=mix(.72,1.28,fine)*mix(.80,1.20,blot); gFine=fine; float amb=vMask.r*smoothstep(.25,.85,blot); col=mix(col,col*vec3(1.22,1.42,1.25),amb*.45); // red-brown shell drifts between maroon and amber
       float seam=smoothstep(.92,.38,vMask.g)*(1.-mem*2.); col*=mix(vec3(1.),vec3(.34,.26,.24),saturate(seam)*(1.-step(.7,sp)));
       gThin=step(9.5,vPart)+step(3.5,vPart)*step(vPart,7.5); float dust=smoothstep(.60,.86,texture2D(tChitin,vLoc.xz*1.7+vLoc.yy*1.3+.11).z+(1.-vMask.g)*.08); col=mix(col,vec3(.235,.175,.120),dust*.22*(1.-step(.75,sp))); gEye=step(.75,sp); col=mix(col,vec3(.010,.008,.007),gEye); gAO=vMask.g; diffuseColor.rgb=col; gTrans=${sss.toFixed(2)}*(vMask.r*.6+gThin*.45)*(1.-gEye); gTransC=vColB*vec3(1.6,1.1,.7); gPile=${opts.pile ? '.30*(1.-gEye)*(1.-gThin*.5)' : '0.'}; }`,
    fRough: `roughnessFactor=mix(clamp(vMask.b+${(rough + (opts.matte ?? 0)).toFixed(2)}+(gFine-.5)*.30,.12,1.),.15,gEye); roughnessFactor*=mix(1.,.55,vWet);`,
    fLit: `{ vec3 kd=kickDir(), kc=kickCol(vWPos), kv=normalize(vViewPosition); float kn=saturate(dot(normal,kd)), kr=pow(1.-saturate(dot(normal,kv)),3.), kh=pow(saturate(dot(normal,normalize(kd+kv))),mix(90.,14.,saturate(roughnessFactor*1.6))); reflectedLight.directDiffuse+=kc*diffuseColor.rgb*kn*.34*gAO; reflectedLight.directSpecular+=kc*(kh*.10+kr*kn*.16)*gAO*(1.-gEye*.4); }
      ` + (opts.pile ? `{ float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.5)*(1.-gEye)*(1.-gThin*.6); reflectedLight.indirectDiffuse+=vec3(${opts.pile.map((v) => v.toFixed(3)).join()})*fr*gAO*(iblIrradiance*gSky*.10+uCaveAmb*(1.-gSky)*.30); }` : ''),
    fNormal: /* glsl */`{ vec3 ln=normalize(vLocN); vec3 pn=triN(vLoc,ln,1.7)*.10+triN(vLoc,ln,4.4)*.20+triN(vLoc,ln,8.6)*.34; ${rig.eye ? `if(gEye>.5){ vec3 e=normalize((vLoc-rEye*vec3(sign(vLoc.x),1.,1.))/rEyeR); vec2 uv=normalize(e.yz+1e-5)*acos(clamp(abs(e.x),0.,1.))*11.5; vec3 h=hexC(uv); float fw=length(fwidth(uv)), k=smoothstep(.75,.18,fw); pn=vec3(0.,h.xy)*.42*k; gFacet=mix(1.,smoothstep(.5,.40,h.z),k*.35); }
       {` : `if(gEye>.5){ vec3 e=ln; vec2 uv=vec2(atan(e.y,e.z)*9.5,e.x*0.+asin(clamp(abs(e.x),0.,1.))*9.5)*2.; float h=hexD(uv); vec2 g=vec2(dFdx(h),dFdy(h)); float fw=length(fwidth(uv)); pn=vec3(0.); normal=normalize(normal+vec3(-g.x,-g.y,0.)*.35*smoothstep(.55,.1,fw)); }
       else {`} // rotate local perturbation into view space using derivative frame
         vec3 ax=normalize(cross(vec3(.13,.95,.21),ln)), ay=cross(ln,ax); vec2 t=vec2(dot(pn,ax),dot(pn,ay)); vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec3 l0=dFdx(vLoc),l1=dFdy(vLoc); vec2 st0=vec2(dot(l0,ax),dot(l0,ay)),st1=vec2(dot(l1,ax),dot(l1,ay)); vec3 Tn=normalize(q0*st1.y-q1*st0.y), Bn=normalize(-q0*st1.x+q1*st0.x); float dt=st0.x*st1.y-st1.x*st0.y; float sg=dt<0.?-1.:1.; normal=normalize(normal+(Tn*t.x+Bn*t.y)*sg*-1.); } }`,
  };
  const body = patch(new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0, clearcoat: opts.clearcoat ?? 0.55, clearcoatRoughness: opts.coatRough ?? 0.28, envMapIntensity: 1 }), po);
  const hair = patch(new THREE.MeshStandardMaterial({ roughness: 0.42, side: THREE.DoubleSide }), {
    solid: 1, key: 'hair' + nleg + (opts.name || ''), uniforms: { ...uniforms, uHairC: { value: new THREE.Color(...hairColor) } }, vHead: N + HAIR_HEAD, vNormalFull: HAIR.n, vPosFull: HAIR.p, fHead: F_HEAD + 'varying float vEdge; varying float vT; varying float vTone; uniform vec3 uHairC;',
    fColor: `vec3 hc=${opts.pile ? 'mix(uHairC,vec3(.30,.292,.28),smoothstep(.12,.05,vColB.r))' : 'uHairC'}; diffuseColor.rgb=mix(hc,vec3(dot(hc,vec3(.4,.4,.2)))*vec3(1.08,1.,.86),.45)*mix(.25,1.05,smoothstep(.3,.95,vEdge))*mix(.22,1.25,vTone)*mix(.45,1.15,vT); gTrans=.45; gTransC=hc*mix(.30,1.1,vTone); gAO=mix(.35,.95,vT);`, fLit: `reflectedLight.directDiffuse+=kickCol(vWPos)*diffuseColor.rgb*mix(.10,.62,vT*vT)*mix(.12,1.25,smoothstep(.35,.95,vEdge))*saturate(dot(normal,kickDir())*.5+.55);`,
  });
  const depth = depthOf({ key: 'critd' + nleg, uniforms, vHead: N + HEAD, vNormalFull: V_BODY.n, vPosFull: V_BODY.p });
  return { body, hair, depth, uniforms };
}

export class CritterRenderer {
  // file: unpacked asset; max: capacity
  constructor(file, max, opts) {
    this.max = max; this.data = new Float32Array(max * STRIDE * 4); this.tex = new THREE.DataTexture(this.data, STRIDE, max, THREE.RGBAFormat, THREE.FloatType);
    this.rig = file.meta.rig; this.nleg = opts.nleg || 6; this.mat = critterMaterials({ ...opts, rig: this.rig, tex: this.tex }); this.group = new THREE.Group(); this.lods = []; this.ranges = opts.ranges || [14, 42, 110, 1e9];
    for (let i = 0; file.m['lod' + i]; i++) {
      const o = file.m['lod' + i], g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(o.nrm, 4, true)); g.setAttribute('aMask', new THREE.BufferAttribute(o.msk, 4, true)); g.setIndex(new THREE.BufferAttribute(o.idx, 1));
      const id = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); id.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aId', id); g.instanceCount = 0;
      const m = new THREE.Mesh(g, this.mat.body); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = this.mat.depth; this.group.add(m); this.lods.push({ m, id, n: 0 });
    }
    if (this.lods.length > 1) { this.lods[0].m.castShadow = false; const L = this.lods[1]; L.m.onBeforeShadow = () => { L.m.geometry.instanceCount = L.sh || 0; }; L.m.onAfterShadow = () => { L.m.geometry.instanceCount = L.n; }; }
    if (file.m.hair) {
      this.hair = []; const { root, dir } = file.m.hair, H = root.length / 4; const mk = (count, segs) => {
        const vn = segs * 2 + 1, R = new Float32Array(count * vn * 4), D = new Float32Array(count * vn * 4), T = new Float32Array(count * vn * 2), I = new Uint32Array(count * (segs * 2 - 1) * 3); let k = 0;
        for (let h = 0; h < count; h++) { for (let v = 0; v < vn; v++) { const q = h * vn + v; R.set(root.subarray(h * 4, h * 4 + 4), q * 4); D.set(dir.subarray(h * 4, h * 4 + 4), q * 4); T[q * 2] = v === vn - 1 ? 1 : (v >> 1) / segs; T[q * 2 + 1] = v === vn - 1 ? 0 : v & 1 ? 1 : -1; } const b = h * vn; for (let s = 0; s < segs - 1; s++) { I[k++] = b + s * 2; I[k++] = b + s * 2 + 1; I[k++] = b + s * 2 + 2; I[k++] = b + s * 2 + 1; I[k++] = b + s * 2 + 3; I[k++] = b + s * 2 + 2; } I[k++] = b + segs * 2 - 2; I[k++] = b + segs * 2 - 1; I[k++] = b + segs * 2; }
        const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * vn * 3), 3)); g.setAttribute('aRoot', new THREE.BufferAttribute(R, 4)); g.setAttribute('aDir', new THREE.BufferAttribute(D, 4)); g.setAttribute('aT', new THREE.BufferAttribute(T, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
        const id = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); id.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aId', id); g.instanceCount = 0; const m = new THREE.Mesh(g, this.mat.hair); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); return { m, id, n: 0 };
      };
      this.hair = [mk(H, 3), mk(Math.floor(H * 0.22), 2)];
    }
    this.lodBias = 1;
  }
  begin() { for (const l of this.lods) l.n = 0; if (this.hair) for (const h of this.hair) h.n = 0; this.q = []; }
  add(row, dist) { this.q.push([row, dist * this.lodBias]); }
  end() { // nearest first, with a budget for the full-detail meshes; full-detail animals cast the next LOD's shadow
    const r = this.ranges, Q = this.q.sort((a, b) => a[1] - b[1]), top = this.cap || 12; const near = [];
    Q.forEach(([row, d], k) => { let i = 0; while (i < this.lods.length - 1 && d > r[i]) i++; if (k >= top && i === 0 && this.lods.length > 1) i = 1; const L = this.lods[i]; L.id.array[L.n++] = row; if (i === 0) near.push(row); if (this.hair) { const h = d < r[0] * 0.62 && k < Math.max(2, top * 0.35) ? this.hair[0] : d < r[0] * 2 && k < top * 3 ? this.hair[1] : null; if (h) h.id.array[h.n++] = row; } });
    if (this.lods.length > 1) { const L = this.lods[1]; let n = L.n; for (const row of near) if (n < this.max) L.id.array[n++] = row; L.sh = n; }
    this.lods.forEach((l, i) => { l.m.geometry.instanceCount = l.n; l.m.visible = l.n > 0 || (i === 1 && l.sh > 0); l.id.needsUpdate = true; }); for (const l of this.hair || []) { l.m.geometry.instanceCount = l.n; l.m.visible = l.n > 0; l.id.needsUpdate = true; } this.tex.needsUpdate = true;
  }
}
