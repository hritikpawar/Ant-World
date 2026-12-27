// Renderer, sun, sky, and per-frame environment glue.
import * as THREE from 'three';
import { G, MAX_CAVE } from './shading.js';
import { Post } from './post.js';
import { tex, bin, loadEnv } from './assets.js';
import { QUALITY } from './quality.js';
import { Terrain } from '../world/terrain.js';
import { buildFlora } from '../world/flora.js';

export class Stage {
  constructor(canvas, qname) {
    this.q = QUALITY[qname]; this.qname = qname; const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!globalThis.__SHOT })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(46, 1, 0.05, 900); this.post = new Post(r, this.q); this.sun = new THREE.DirectionalLight(0xffecd0, 9.0); this.sun.castShadow = true; this.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 2.2; this.scene.add(this.sun, this.sun.target); this.shadowR = 34; this.setSun(2.35, 0.70); this.dyn = 1;
  }
  setQuality(n) { this.q = QUALITY[n]; this.qname = n; const o = this.post; this.post = new Post(this.r, this.q); this.post.foc = o.foc; for (const k of ['uExp', 'uFade', 'uSat', 'uVig']) this.post.final.uniforms[k].value = o.final.uniforms[k].value; o.dispose(); this.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; for (const s of this.flora.sets) { s.bias = this.q.lod; s.last.x = 1e9; } this.resize(this.vw, this.vh); }
  setSun(az, el) { G.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize(); }
  async load(world, on = () => {}) {
    const names = { soilC: ['soil_c.webp', 1], soilN: ['soil_n.jpg'], bark: ['bark_c.webp', 1], barkN: ['bark_n.jpg'], chitin: ['chitin.jpg'], gobo: ['gobo.jpg'], leaf_oak: ['leaf_oak.webp', 1], leaf_oak_n: ['leaf_oak_n.jpg'], leaf_beech: ['leaf_beech.webp', 1], leaf_beech_n: ['leaf_beech_n.jpg'], rock: ['rock_c.webp', 1], rockN: ['rock_n.jpg'], litter: ['litter_c.webp', 1], litterN: ['litter_n.jpg'], moss: ['moss_c.webp', 1], mossN: ['moss_n.jpg'] }; const T = (this.tex = {}); let n = 0; const tot = Object.keys(names).length + 7; const tick = () => on(++n / tot);
    const bins = {}; await Promise.all([...Object.entries(names).map(async ([k, [f, s]]) => { T[k] = await tex(f, !!s); tick(); }), ...['ant', 'queen', 'spider', 'ladybird', 'aphid', 'props'].map(async (b) => { bins[b] = await bin(b + '.bin'); tick(); }), loadEnv('forest.exr').then((e) => { this.env = e; tick(); })]); this.bins = bins;
    G.tGobo.value = T.gobo; const pm = new THREE.PMREMGenerator(this.r); this.scene.environment = pm.fromEquirectangular(this.env).texture; this.scene.environmentIntensity = 1.25; this.scene.environmentRotation.y = this.scene.backgroundRotation.y = 0; pm.dispose(); this.sky();
    this.terrain = new Terrain(world, T); this.scene.add(this.terrain.group); this.flora = buildFlora(world, T, bins.props, this.env, this.q); this.scene.add(this.flora.group); for (const s of this.flora.sets) s.bias = this.q.lod;
  }
  sky() { // HDRI pushed far out of focus, graded toward the haze
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...G, tEnv: { value: this.env } }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: `varying vec3 d; uniform sampler2D tEnv; uniform sampler2D tGobo; uniform vec3 uSunDir,uFogA,uFogB; vec3 e(vec2 u){ return min(texture2D(tEnv,u).rgb,vec3(5.)); } void main(){ vec3 n=normalize(d); vec2 u=vec2(atan(n.z,n.x)*.15915494+.5,asin(clamp(n.y,-1.,1.))*.31830989+.5); vec3 c=vec3(0.); float w=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ float k=exp(-float(x*x+y*y)*.3); c+=e(vec2(fract(u.x+float(x)*.0017),u.y+float(y)*.0034))*k; w+=k; } c/=w; float s=pow(max(0.,dot(n,uSunDir)*.5+.5),5.); vec3 f=mix(uFogA,uFogB,s*.8); float l=dot(c,vec3(.3,.55,.15)); vec3 dk=c*vec3(.50,.62,.50)*smoothstep(-.02,.45,l+.10); vec3 sk=mix(vec3(.55,.74,1.05),vec3(1.15,1.12,1.05),smoothstep(1.2,4.,l))*min(l,3.2)*.62; float gap=smoothstep(.45,1.05,l); float cl=0.,am=.55; vec2 cp=n.xz/(abs(n.y)+.42)*1.7; for(int i=0;i<5;i++){ cl+=am*texture2D(tGobo,cp*.11+.37*float(i)).b; cp*=2.03; am*=.52; } cl=smoothstep(.50,.78,cl); sk=mix(vec3(.30,.50,.92)*mix(1.15,.75,smoothstep(0.,.8,n.y)),vec3(1.55,1.50,1.42),cl)*mix(1.,1.5,s); c=mix(dk,sk,gap); c=mix(c,f,mix(.42,.05,smoothstep(-.04,.30,n.y))); c+=vec3(1.,.90,.72)*pow(max(0.,dot(n,uSunDir)),90.)*2.6; gl_FragColor=vec4(c,1.); }` });
    const s = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10; this.scene.add(s); this.skyMesh = s;
  }
  resize(w, h) { const s = this.q.scale * this.dyn * Math.min(globalThis.devicePixelRatio || 1, 1.5); const W = Math.max(320, Math.round(w * s)), H = Math.max(180, Math.round(h * s)); this.vw = w; this.vh = h; this.r.setSize(W, H, false); this.post.setSize(W, H); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  setCave(list) { for (let i = 0; i < MAX_CAVE; i++) { const l = list[i]; if (l) { G.uCaveP.value[i].set(l.p[0], l.p[1], l.p[2], l.r); G.uCaveC.value[i].set(...l.c); } else G.uCaveC.value[i].set(0, 0, 0); } }
  render(dt, focus) {
    G.uTime.value += dt; const c = this.cam, sun = this.sun, S = this.shadowR, sc = sun.shadow.camera; const tx = (2 * S) / this.q.shadow; const f = (this._f ||= new THREE.Vector3()); f.copy(focus); // snap to texels
    if (sc.right !== S) { sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = 1; sc.far = 260; sc.updateProjectionMatrix(); }
    const d = G.uSunDir.value, q = (this._q ||= new THREE.Quaternion()), m = (this._m ||= new THREE.Matrix4()); m.lookAt(d, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); q.setFromRotationMatrix(m); const iq = q.clone().invert(); f.applyQuaternion(iq); f.x = Math.round(f.x / tx) * tx; f.y = Math.round(f.y / tx) * tx; f.applyQuaternion(q); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(d, 130); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    this.r.info.reset(); this.post.render(this.scene, c, sun);
  }
}
