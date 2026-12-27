// Soil: LOD terrain tiles, the live-meshed nest volumes, and the curved cut-away used by the empire view.
import * as THREE from 'three';
import { WORLD } from './field.js';
import { clamp } from './math.js';
import { G, patch } from '../engine/shading.js';

const toHalf = THREE.DataUtils.toHalfFloat;
const SOIL = {
  solid: 1,
  vHead: 'attribute float aAO; varying float vAO; varying vec3 vWN;', vPos: 'vAO=aAO; vWN=normalize(mat3(modelMatrix)*objectNormal);',
  fHead: /* glsl */`varying float vAO; varying vec3 vWN; uniform sampler2D tSoilC,tSoilN,tLit,tLitN,tMs,tMsN; 
  vec3 triW(vec3 n){ vec3 w=pow(abs(n),vec3(5.)); return w/(w.x+w.y+w.z); }
  vec4 tri4(sampler2D t,vec3 p,vec3 w,float s){ vec4 r=vec4(0.); if(w.x>.04) r+=texture2D(t,p.zy*s)*w.x; if(w.y>.04) r+=texture2D(t,p.xz*s)*w.y; if(w.z>.04) r+=texture2D(t,p.xy*s)*w.z; return r/max(1e-3,(w.x>.04?w.x:0.)+(w.y>.04?w.y:0.)+(w.z>.04?w.z:0.)); }
  vec3 bumpT(sampler2D t,vec3 p,vec3 n,vec3 w,float s,float k){ vec3 r=n; vec2 a; if(w.x>.04){ a=(texture2D(t,p.zy*s).xy*2.-1.)*k*w.x; r+=vec3(0.,a.y,a.x);} if(w.y>.04){ a=(texture2D(t,p.xz*s).xy*2.-1.)*k*w.y; r+=vec3(a.x,0.,a.y);} if(w.z>.04){ a=(texture2D(t,p.xy*s).xy*2.-1.)*k*w.z; r+=vec3(a.x,a.y,0.);} return normalize(r); }
  vec3 triNrm(vec3 p,vec3 n,vec3 w,float s,float k){ vec3 r=n; vec2 a; if(w.x>.04){ a=(texture2D(tSoilN,p.zy*s).xy*2.-1.)*k*w.x; r+=vec3(0.,a.y,a.x);} if(w.y>.04){ a=(texture2D(tSoilN,p.xz*s).xy*2.-1.)*k*w.y; r+=vec3(a.x,0.,a.y);} if(w.z>.04){ a=(texture2D(tSoilN,p.xy*s).xy*2.-1.)*k*w.z; r+=vec3(a.x,a.y,0.);} return normalize(r); }
  vec3 sN; float sWet=0.;
  vec3 soil(vec3 p,vec3 n,float ao,float under){ vec3 w=triW(n); float cl=texture2D(tGobo,p.xz*.011+p.y*.013).b, cl2=texture2D(tGobo,p.zx*.045-p.y*.03).b; 
    vec4 c1=tri4(tSoilC,p,w,.078), c2=tri4(tSoilC,p.zyx+7.3,w.zyx,.21); vec4 n1=tri4(tSoilN,p,w,.078);
    vec3 c=c1.rgb*(.55+.9*c2.g*2.2); c=mix(c,c2.rgb*1.15,.28); float cav=n1.b; 
    // strata: humus -> loam -> ochre clay
    float y=p.y+cl2*5.-2.5; vec3 st=mix(vec3(1.12,1.04,.96),vec3(1.40,1.18,.96),smoothstep(-3.,-13.,y)); st=mix(st,vec3(1.62,1.24,.94),smoothstep(-17.,-26.,y)); st=mix(st,vec3(1.34,1.20,1.06),smoothstep(-29.,-37.,y));
    // scanned grit breaks the crumbs up into real mineral soil
    vec3 gr=tri4(tMs,p+3.1,w,.052).rgb; float gl=dot(gr,vec3(.4,.5,.1)); float gk=smoothstep(.10,.20,gl); c*=mix(.62,1.5,gk); c=mix(c,vec3(.30,.27,.23)*(.5+gl*3.),smoothstep(.24,.40,gl)*.55);
    c*=mix(vec3(1.),st,under); c=mix(c,vec3(dot(c,vec3(.35,.5,.15))),.55*under);
    // rotted needles and rootlets: fine up close, whole needles further off
    float dist=length(p-cameraPosition); vec3 l1=tri4(tLit,p,w,.041).rgb; float ln=dot(l1,vec3(.4,.45,.15)); float far=smoothstep(16.,75.,dist);
    float lk=smoothstep(.30,.62,cl*.55+cl2*.35+(ln-.22)*1.1)*(1.-under*.80)*mix(1.,.35,smoothstep(.6,.2,n.y)); c=mix(c,l1*l1*vec3(1.15,1.05,.95)+l1*vec3(.25,.215,.175),lk*.80);
    if(far>.01){ vec3 l2=tri4(tLit,p.zyx,w.zyx,.0068).rgb; c=mix(c,c*(.35+2.6*dot(l2,vec3(.4,.45,.15)))*vec3(1.05,1.,.92),far*(1.-under)); }
    float moss=(1.-under)*smoothstep(.50,.72,cl*.62+cl2*.45)*smoothstep(.55,.9,n.y); vec3 mc=tri4(tMs,p,w,.034).rgb; c=mix(c,mc*mix(vec3(.44,.60,.42),vec3(.62,.72,.50),cl2)*(.45+gl*3.2),moss*.80);
    sWet=smoothstep(1.6,.0,p.y-(${WORLD.water.level.toFixed(2)}))*(1.-under)*step(length(p.xz-vec2(${WORLD.water.x}.,${WORLD.water.z}.)),70.); c*=1.-.55*sWet;
    sN=triNrm(p,n,w,.078,1.15); sN=triNrm(p*1.,sN,w,.31,.55); sN=bumpT(tLitN,p,sN,w,.041,1.3*lk+.25); sN=bumpT(tMsN,p+3.1,sN,w,.052,.9); gAO=ao*mix(1.,cav,.75)*mix(1.,.45+.55*smoothstep(.05,.30,ln),lk*.7); c*=mix(.72,1.18,cl); return mix(vec3(dot(c,vec3(.33,.50,.17))),c,.60)*vec3(1.05,1.0,.85); }`,
  fColor: `{ float under=smoothstep(.4,2.2,groundH(vWPos.xz)-vWPos.y); diffuseColor.rgb=soil(vWPos,normalize(vWN),vAO,under)*1.25; }`,
  fRough: 'roughnessFactor=mix(.93,.28,sWet);', fNormal: 'normal=normalize((viewMatrix*vec4(sN,0.)).xyz);',
};

export class Terrain {
  constructor(world, tex) {
    this.w = world; this.F = world.F; this.group = new THREE.Group(); const u = { tSoilC: { value: tex.soilC }, tSoilN: { value: tex.soilN }, tLit: { value: tex.litter }, tLitN: { value: tex.litterN }, tMs: { value: tex.moss }, tMsN: { value: tex.mossN } };
    this.mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 1 }), { ...SOIL, uniforms: u, key: 'soil' }); this.mat.shadowSide = THREE.FrontSide;
    this.heightTexture(); this.tiles(); this.nests = [world.home, world.rival].map((n) => this.nestView(n)); this.cutaway(u);
  }
  heightTexture() {
    const F = this.F, n = 512, d = new Uint16Array(n * n), h = WORLD.half; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = toHalf(F.height(-h + ((i + 0.5) / n) * 2 * h, -h + ((j + 0.5) / n) * 2 * h));
    const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; G.tHeight.value = t; G.uHeightXf.value.set(h, h, 1 / (2 * h), -1000);
  }
  tiles() {
    const T = 24, F = this.F, nests = [this.w.home, this.w.rival];
    for (let tx = -10; tx < 10; tx++) for (let tz = -10; tz < 10; tz++) {
      const x0 = tx * T + 12, z0 = tz * T + 12; if (x0 + T > 252 || z0 + T > 252) continue; const cx = x0 + 12, cz = z0 + 12; if (nests.some((n) => cx > n.lo[0] && cx < n.hi[0] && cz > n.lo[2] && cz < n.hi[2])) continue;
      const r = Math.hypot(cx, cz), q = r < 130 ? 32 : r < 190 ? 16 : 8, s = T / q, nv = (q + 1) ** 2 + 4 * (q + 1), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), A = new Float32Array(nv).fill(1), I = []; let v = 0; const e = 0.75;
      const put = (x, z, dy) => { P[v * 3] = x; P[v * 3 + 1] = F.height(x, z) + dy; P[v * 3 + 2] = z; const a = F.height(x - e, z) - F.height(x + e, z), c = F.height(x, z - e) - F.height(x, z + e), l = Math.hypot(a, 2 * e, c); N[v * 3] = a / l; N[v * 3 + 1] = (2 * e) / l; N[v * 3 + 2] = c / l; return v++; };
      for (let j = 0; j <= q; j++) for (let i = 0; i <= q; i++) put(x0 + i * s, z0 + j * s, 0); for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const a = j * (q + 1) + i, b = a + 1, c = a + q + 1, d = c + 1; I.push(a, c, b, b, c, d); }
      const skirt = (f) => { let prev = -1, pt = -1; for (let i = 0; i <= q; i++) { const [x, z, top] = f(i); const b = put(x, z, -1.2); if (i) I.push(prev, pt, b, b, pt, top, prev, b, pt, b, top, pt); prev = b; pt = top; } }; skirt((i) => [x0 + i * s, z0, i]); skirt((i) => [x0 + i * s, z0 + T, q * (q + 1) + i]); skirt((i) => [x0, z0 + i * s, i * (q + 1)]); skirt((i) => [x0 + T, z0 + i * s, i * (q + 1) + q]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aAO', new THREE.BufferAttribute(A, 1)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.castShadow = r < 150; this.group.add(m);
    }
  }
  nestView(n) { const g = new THREE.Group(); this.group.add(g); return { n, g, chunks: new Map() }; }
  // remesh dirty chunks within a time budget; near chunks first
  update(focus, budget = 5) {
    const t0 = performance.now(); let did = false;
    for (const v of this.nests) { const n = v.n; if (!n.dirty.size) continue; const ids = [...n.dirty]; if (ids.length > 4 && focus) { const [cx, cy] = n.cd, s = n.C * n.h, D = (id) => { const i = id % cx, j = ((id / cx) | 0) % cy, k = (id / (cx * cy)) | 0; return (n.lo[0] + (i + 0.5) * s - focus.x) ** 2 + (n.lo[1] + (j + 0.5) * s - focus.y) ** 2 + (n.lo[2] + (k + 0.5) * s - focus.z) ** 2; }; ids.sort((a, b) => D(a) - D(b)); }
      for (const id of ids) { n.dirty.delete(id); did = true; const o = n.meshChunk(id); let m = v.chunks.get(id); if (!o) { if (m) { m.geometry.dispose(); v.g.remove(m); v.chunks.delete(id); } } else { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.nrm, 3)); g.setAttribute('aAO', new THREE.BufferAttribute(o.ao, 1)); g.setIndex(new THREE.BufferAttribute(o.idx, 1)); g.computeBoundingSphere(); if (m) { m.geometry.dispose(); m.geometry = g; } else { m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.userData.y = n.lo[1] + ((((id / n.cd[0]) | 0) % n.cd[1]) + 1) * n.C * n.h; m.castShadow = m.userData.y > -6; v.chunks.set(id, m); v.g.add(m); } } if (performance.now() - t0 > budget) return did; } }
    return did;
  }
  // deep chunks cannot be seen from outside, nor from the other nest
  cull(cam, cutaway) { for (const v of this.nests) { const n = v.n, near = cam.x > n.lo[0] - 30 && cam.x < n.hi[0] + 30 && cam.z > n.lo[2] - 30 && cam.z < n.hi[2] + 30, inside = this.F.height(cam.x, cam.z) - cam.y > -4 && near; for (const m of v.chunks.values()) m.visible = cutaway || inside || m.userData.y > -6; } }
  // ---- cut-away
  cutaway(u) {
    const n = this.w.home, N = 96; this.cut = { N, lo: [-120, -62], hi: [120, 18], d: new Uint16Array(N * N) }; const t = new THREE.DataTexture(this.cut.d, N, N, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; this.cut.t = t; G.tCut.value = t; G.uCutXf.value.set(-120, -62, 1 / 240, 1 / 80);
    const [a, b, c] = n.dim; this.vol = new THREE.Data3DTexture(new Uint16Array(a * b * c), a, b, c); Object.assign(this.vol, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 2 });
    const g = new THREE.PlaneGeometry(240, 80, 200, 110); g.translate(0, -22, 0); g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
    const lo = n.lo, hi = n.hi, h = n.h; const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), { ...SOIL, key: 'soilcap', noClip: true, uniforms: { ...u, tVol: { value: this.vol } }, vHead: SOIL.vHead + 'uniform highp sampler2D tCut; uniform vec4 uCutXf; float cz(vec2 p){ return texture2D(tCut,clamp((p-uCutXf.xy)*uCutXf.zw,.004,.996)).r; }',
      vPos: 'transformed.z=cz(position.xy); vec3 cn=normalize(vec3(cz(position.xy-vec2(1.,0.))-cz(position.xy+vec2(1.,0.)),cz(position.xy-vec2(0.,1.))-cz(position.xy+vec2(0.,1.)),2.)); vAO=1.; vWN=cn;',
      fHead: SOIL.fHead + `uniform highp sampler3D tVol; float vd(vec3 p){ vec3 l=vec3(${lo.map((v) => v.toFixed(3)).join()}),q=(p-l)/${h.toFixed(3)}; vec3 D=vec3(${n.dim.map((v) => v.toFixed(1)).join()}); if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,D-1.))) return p.y-groundH(p.xz); return texture(tVol,(q+.5)/D).r; }`,
      fColor: `{ float d=vd(vWPos); if(d>0.) discard; diffuseColor.rgb=soil(vWPos,normalize(vWN),1.,smoothstep(.4,2.2,groundH(vWPos.xz)-vWPos.y))*2.1; float rim=smoothstep(-.9,-.05,d); diffuseColor.rgb*=mix(1.,1.7,rim*.6); gAO=mix(.75,1.,rim); }`,
      fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(.55+.35*sN.y+.25*sN.x)*smoothstep(-75.,8.,vWPos.y); diffuseColor.rgb*=.0;' });
    this.cap = new THREE.Mesh(g, m); this.cap.frustumCulled = false; this.cap.visible = false; this.group.add(this.cap); this.cutDirty = true;
  }
  updateCut() {
    const c = this.cut, n = this.w.home, pts = []; for (const p of n.prims) { if (p.grow < 0.05) continue; if (p.t === 'room') pts.push([p.c[0], p.c[1], p.c[2] + 0.5, 34, p.r[0]]); else p.pts.forEach((q, i) => { if (i / p.pts.length <= p.grow) pts.push([q[0], q[1], q[2], 1, 1.5]); }); }
    for (let j = 0; j < c.N; j++) for (let i = 0; i < c.N; i++) { const x = c.lo[0] + ((i + 0.5) / c.N) * 240, y = c.lo[1] + ((j + 0.5) / c.N) * 80; let w = 0.0006, s = 0; for (const p of pts) { const d2 = Math.max(0.3, Math.hypot(x - p[0], y - p[1]) - p[4] * 0.55), k = p[3] / (d2 * d2 * d2 + 2); w += k; s += k * p[2]; } c.d[j * c.N + i] = toHalf(s / w); }
    c.t.needsUpdate = true; const a = this.vol.image.data, g = n.g; for (let i = 0; i < g.length; i++) a[i] = toHalf(clamp(g[i], -50, 50)); this.vol.needsUpdate = true; this.cutDirty = false;
  }
  setCut(on) { if (on && this.cutDirty) this.updateCut(); G.uCut.value = on ? 1 : 0; this.cap.visible = on; }
}
