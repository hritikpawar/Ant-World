// Ties simulation, player, camera modes and interface together.
import * as THREE from 'three';
import { G } from '../engine/shading.js';
import { Sim, CHAMBERS } from '../sim/colony.js';
import { Actors } from '../view/actors.js';
import { Particles } from '../view/particles.js';
import { dropMesh } from '../world/flora.js';
import { clamp, mix, dist3, rng } from '../world/math.js';
import { WORLD, MOUND, RIVAL } from '../world/field.js';
import { POI, ENTRANCE } from '../world/layout.js';
import { Player, Input } from './player.js';
import { STORY } from './story.js';
import { Doc } from './doc.js';
import { Sound } from './audio.js';

const FOOD = { seed: 'seed', berry: 'strawberry flesh', acorn: 'acorn meat', meat: 'meat' };
const KEY = 'antworld.save.1';
export class Game {
  constructor(stage, world, canvas) {
    this.stage = stage; this.world = world; this.canvas = canvas; this.input = new Input(canvas); this.snd = new Sound(); this.mode = 'title'; this.flags = {}; this.chapter = 0; this.hold = 0; this.fade = 0; this.fadeT = 1; this.exp = 1.3; this.under = 0; this.path = null; this.pathT = 0; this.acidT = 0; this.biteT = 0; this.slowmo = 1; this.fp = false; this.hurt = 0; this.emp = { x: 7, y: -13, d: 94, tx: 7, ty: -13, td: 94 }; this.camV = new THREE.Vector3(); this.fps = 60; this.slowT = 0; this.fastT = 0; this.tension = 0;
    this.newSim(); this.parts = new Particles(stage.scene, world.F, { low: 250, medium: 500, high: 900, ultra: 1300 }[Object.keys({ low: 1, medium: 1, high: 1, ultra: 1 }).find((k) => k === stage.qname)] || 900); this.drops();
  }
  newSim(seed) { if (this.actors) this.actors.gait.clear(); this.sim = new Sim(this.world, seed); this.sim.populate(); if (!this.actors) this.actors = new Actors(this.stage, this.sim); else this.actors.sim = this.sim; this.pl = new Player(this.sim, this.stage); this.doc = new Doc(this); this.needles0(0); }
  needles0(extra) { const m = this.world.moundSet, r = rng(5); if (!m) return; this.offN = []; for (let i = 0; i < m.n; i++) { const on = r() < 0.66; m.on[i] = on ? 1 : 0; if (!on) this.offN.push(i); } for (let i = 0; i < extra * 3 && this.offN.length; i++) m.on[this.offN.pop()] = 1; m.last.x = 1e9; }
  growMound(p) { const m = this.world.moundSet; if (!m || !this.offN.length) return; for (let k = 0; k < 3; k++) { let b = 0, bd = 1e9; for (let j = 0; j < this.offN.length; j++) { const i = this.offN[j], d = (m.pos[i * 3] - p[0]) ** 2 + (m.pos[i * 3 + 2] - p[2]) ** 2; if (d < bd) { bd = d; b = j; } } m.on[this.offN[b]] = 1; this.offN.splice(b, 1); } m.last.x = 1e9; }
  drops() { const N = 90, s = new THREE.IcosahedronGeometry(1, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', s.attributes.position); const a = (this.dA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4)); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', a); g.instanceCount = 0; const m = dropMesh(g, this.stage.env, 'attribute vec4 iP;', 'wp=position*iP.w+iP.xyz; wn=normalize(position);', [1.25, 0.95, 0.5]); this.stage.scene.add(m); this.dG = g; this.dN = 0; this.actors.dew = (x, y, z, r) => { if (this.dN < N) this.dA.array.set([x, y, z, r], this.dN++ * 4); }; }

  // ---------- start, save, load
  begin(load) {
    if (this.sim.t > 200 || this.started) this.resetWorld(); this.started = true; const s = load ? this.read() : null; this.flags = {}; this.chapter = 0; if (s) this.restore(s); const S = this.sim, H = this.world.home; const a = S.spawn(0, 'worker', S.floorBelow([H.nodes.nursery.room.c[0] + 1.5, H.nodes.nursery.room.c[1], H.nodes.nursery.room.c[2] + 1.5])); a.pale = 1; a.born = S.t - 6; S.F.project(a.p, a.n, 0, 6); if (s && s.chapter > 1) { a.p = [ENTRANCE.x, S.F.height(ENTRANCE.x, ENTRANCE.z + 9), ENTRANCE.z + 9]; a.n = [0, 1, 0]; a.pale = 0; } this.pl.possess(a); this.pl.C = s && s.chapter > 1 ? [0, 0, 1] : [-1, 0, 0.3]; this.pl.setUp([0, 1, 0], 1); this.setMode('play'); this.ui.chapter(STORY[this.chapter]); STORY[this.chapter].start && !s && STORY[this.chapter].start(this); this.fade = 0; this.fadeT = 1; this.saveT = 20;
  }
  resetWorld() { const W = this.world; for (const n of [W.home, W.rival]) for (const p of n.prims) if (n === W.home && (CHAMBERS[p.name] || CHAMBERS[p.b])) { p.grow = 0; } W.home.bake(); this.newSim(); this.stage.terrain.cutDirty = true; }
  read() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
  save() { const S = this.sim; if (this.mode === 'title' || !this.started) return; const n = (c, k) => S.ants.filter((a) => a.col === c && a.caste === k && !a.dead).length; try { localStorage.setItem(KEY, JSON.stringify({ chapter: this.chapter, flags: this.flags, food: S.food | 0, built: [...S.built], w: n(0, 'worker'), s: n(0, 'soldier'), rival: S.rivalAlive, mound: S.mound, stats: S.stats, share: S.soldierShare, spider: S.beasts.some((b) => b.kind === 'spider' && !b.dead) })); } catch { /* storage unavailable */ } }
  restore(s) { const S = this.sim, H = this.world.home; this.chapter = Math.min(s.chapter | 0, STORY.length - 1); this.flags = s.flags || {}; S.food = s.food; S.mound = s.mound || 0; Object.assign(S.stats, s.stats || {}); for (const id of s.built) if (CHAMBERS[id] && !S.built.has(id)) { const e = H.edges.find((q) => q.b === id); e.prim.grow = 1; H.nodes[id].room.grow = 1; S.built.add(id); if (id === 'granary') S.store += 250; if (id === 'nursery2') S.cap += 60; if (id === 'winter') S.cap += 100; if (id === 'barracks') S.cap += 30; } H.bake(); S.rails(H); S.soldierShare = s.share || 0; for (let i = S.ants.filter((a) => a.col === 0).length; i < Math.min(s.w, 180); i++) S.spawn(0, 'worker', S.spot(H, 'hall')); for (let i = 0; i < Math.min(s.s, 60); i++) S.spawn(0, 'soldier', S.spot(H, 'hall')); if (!s.rival) { S.rivalAlive = false; S.rqueen.dead = 99; S.ants = S.ants.filter((a) => a.col === 0); } else if (STORY.findIndex((q) => q.id === 'raid') < this.chapter) S.nextRaid = S.t + 200; if (!s.spider) S.beasts = S.beasts.filter((b) => b.kind !== 'spider'); if (STORY[this.chapter].id === 'raid') S.raid(10); this.needles0(S.mound); this.stage.terrain.cutDirty = true; }
  setMode(m) {
    const o = this.mode; this.mode = m; this.input.enabled = m !== 'title'; this.hold = 0; if (m === 'empire') { document.exitPointerLock?.(); this.stage.terrain.setCut(true); this.stage.shadowR = 74; const k = clamp(1.35 / (innerWidth / innerHeight), 1, 1.75); this.emp.d = 104 * k; this.emp.td = 88 * k; if (k > 1.3) { this.emp.tx = 0; this.emp.ty = -8; } } else if (o === 'empire') { this.stage.terrain.setCut(false); this.stage.shadowR = 34; } if (m === 'play') { if (o !== 'title') this.pl.piv = null; this.input.lock(); } if (m === 'doc') { this.doc.sub = true; this.doc.s = null; } else if (m === 'title') this.doc.sub = false; this.snd.pause(m === 'pause'); this.ui.mode(m, o);
  }

  // ---------- what can the player do right here?
  digSpot(s) { if (s._sd !== (s.done | 0)) { s._sd = s.done | 0; s._sp = this.sim.front(s); } return s._sp; }
  context() {
    const S = this.sim, a = this.pl.a, p = a.p, under = S.under(p); if (a.carry && a.carry !== 'honeydew' && a.carry !== 'needle' && !under) return { kind: 'drop', label: 'Drop it', t: 0 };
    if (S.queen && !S.queen.dead && dist3(p, S.queen.p) < 4.2) return { kind: 'queen', label: this.flags.queen ? 'Groom the queen' : 'Greet the queen', t: 0.9, e: S.queen };
    for (const s of Object.values(S.sites)) { const f = this.digSpot(s), r = s.room; if (dist3(p, f) < 5 || (r.grow > 0.2 && Math.hypot((p[0] - r.c[0]) / r.r[0], (p[1] - r.c[1]) / r.r[1], (p[2] - r.c[2]) / r.r[2]) < 1.1)) return { kind: 'dig', label: `Dig the ${CHAMBERS[s.id].name.toLowerCase()}`, t: 0.42, rep: 1, s }; }
    if (!a.carry) {
      let b = null, bd = 2.6; for (const q of S.aphids) { if (q.gone || q.dew < 0.3) continue; const d = dist3(p, q.p); if (d < bd) { bd = d; b = q; } } if (b) return { kind: 'dew', label: 'Collect honeydew', t: 1.3, e: b };
      if (!under) for (const s of S.src) { if (s.amount < 1) continue; const R = { seed: 4.4, berry: 3.9, acorn: 4.6, meat: 5 }[s.type]; if (Math.hypot(p[0] - s.p[0], p[2] - s.p[2]) < R && Math.abs(p[1] - s.p[1]) < 7) return { kind: 'food', label: { seed: 'Pick up a seed', berry: 'Cut strawberry', acorn: 'Cut acorn', meat: `Cut ${s.name.toLowerCase()}` }[s.type], t: s.type === 'seed' ? 0.25 : 0.75, s }; }
      if (under) { let l = null, ld = 2.4; for (const q of S.brood) { if (q.stage !== 'larva' || q.fed > 0.8) continue; const d = dist3(p, q.p); if (d < ld) { ld = d; l = q; } } if (l && S.food >= 1) return { kind: 'feed', label: 'Feed the larva', t: 0.8, e: l }; }
      if (!under && Math.hypot(p[0], p[2]) > 26) { const n = this.needleAt(p); if (n >= 0) return { kind: 'needle', label: 'Pick up a pine needle', t: 0.3, n }; }
    }
    let m = null, md = 2.5; S.neigh(a, 2.5, (q, d) => { if (!q.kind && q.col === 0 && !q.follow && q.caste !== 'queen' && d < md) { md = d; m = q; } }); if (m) return { kind: 'sister', label: 'Ask her to follow you', t: 0.25, e: m }; return null;
  }
  needleAt(p) { if (!this.nGrid) { const N = this.world.L.needles, g = (this.nGrid = new Map()); for (let i = 0; i < N.length; i += 9) { const k = Math.floor(N[i] / 4) * 1000 + Math.floor(N[i + 2] / 4); let l = g.get(k); if (!l) g.set(k, (l = [])); l.push(i); } } const N = this.world.L.needles, i = Math.floor(p[0] / 4), j = Math.floor(p[2] / 4); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of this.nGrid.get((i + a) * 1000 + j + b) || []) if (Math.hypot(N[n] - p[0], N[n + 2] - p[2]) < 1.9) return n; return -1; }
  act(c) {
    const S = this.sim, a = this.pl.a, sn = this.snd; switch (c.kind) {
      case 'queen': this.flags.queen = 1; sn.greet(); sn.chime(); a.hp = a.max; this.ui.float('You smell of home', c.e.p); break;
      case 'dig': S.dig(c.s, 1); sn.dig(); this.flags.dug = (this.flags.dug || 0) + 1; for (let i = 0; i < 2; i++) S.spark('dust', [a.p[0] + a.f[0] * 1.2, a.p[1] + a.f[1] * 1.2 + 0.2, a.p[2] + a.f[2] * 1.2], {}); break;
      case 'dew': c.e.dew = 0; a.carry = 'honeydew'; a.val = 5; sn.drink(); this.ui.float('Crop full of honeydew', c.e.p); this.flags.dew = (this.flags.dew || 0) + 1; break;
      case 'food': c.s.amount--; c.s.mark = Math.min(3, c.s.mark + 0.5); a.carry = c.s.type; a.val = c.s.value; sn.pick(); break;
      case 'feed': c.e.fed = Math.min(1.5, c.e.fed + 0.8); c.e.t += 4; S.food -= 1; sn.drink(); this.ui.float('Fed', c.e.p); break;
      case 'needle': a.carry = 'needle'; sn.pick(); break;
      case 'sister': this.recruit(c.e); sn.greet(); break;
      case 'drop': a.carry = null; break;
    } this.stats(c.kind);
  }
  stats() {}
  recruit(b) { b.follow = 1; b.st = 'follow'; b.path = null; b.job = null; b.carry = null; b.stroke = 0; b.mandT = 0; }
  get followers() { if (this._ft !== this.sim.t) { this._ft = this.sim.t; this._fn = this.sim.ants.reduce((n, a) => n + (a.follow && !a.dead ? 1 : 0), 0); } return this._fn; }
  rally() { const S = this.sim, p = this.pl.a.p; let n = 0; const room = 60 - this.followers; const l = S.ants.filter((a) => a.col === 0 && !a.dead && !a.player && a.caste !== 'queen' && !a.follow).map((a) => [dist3(a.p, p), a]).filter((q) => q[0] < 34).sort((a, b) => a[0] - b[0]).slice(0, Math.min(18, Math.max(0, room))); for (const [, a] of l) { this.recruit(a); n++; } this.snd.rally(); for (let i = 0; i < 44; i++) { const g = (i / 44) * 6.283, f = this.pl.a.f, u = this.pl.a.n, x = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]]; S.spark('rally', [p[0] + u[0] * 0.5, p[1] + u[1] * 0.5, p[2] + u[2] * 0.5], { n: 1, v: [0, 1, 2].map((k) => (f[k] * Math.cos(g) + x[k] * Math.sin(g)) * 13) }); } this._ft = -1; this.ui.toast(n ? `${n} sisters join you. ${this.followers} in your column.` : this.followers ? 'Everyone near is already with you' : 'No sisters close enough'); this._ft = -1; }
  dismiss() { const n = this.followers; for (const a of this.sim.ants) if (a.follow) { a.follow = 0; a.st = 'idle'; a.t = Math.random() * 2; } this._ft = -1; if (n) this.ui.toast('Your sisters return to their work'); }
  biteNow() {
    const S = this.sim, a = this.pl.a; if (this.biteT > 0) return; this.biteT = 0.36; a.bite = 1; const f = this.aim(3.4, -0.1); if (f) { const v = [f.p[0] - a.p[0], f.p[1] - a.p[1], f.p[2] - a.p[2]], l = Math.hypot(...v) || 1; S.face(a, v.map((q) => q / l), 0.8); S.bite(a, f); if (f.kind) this.pl.shake = Math.max(this.pl.shake, 0.4); this.pl.shake = Math.max(this.pl.shake, 0.35); if (f.dead) this.kill(f); } this.snd.bite(!!f);
  }
  kill(f) { this.slowmo = f.kind === 'spider' || f.caste === 'queen' ? 0.25 : 0.55; this.pl.a.hp = Math.min(this.pl.a.max, this.pl.a.hp + 6); }
  aim(r, cos) { const a = this.pl.a; let b = null, bs = 1e9; const T = (q) => { if (!this.sim.hostile(a, q)) return; const v = [q.p[0] - a.p[0], q.p[1] - a.p[1], q.p[2] - a.p[2]], d = Math.hypot(...v), e = d - (q.kind ? q.size * 0.85 : 0); if (e > r) return; const c = (v[0] * this.pl.C[0] + v[1] * this.pl.C[1] + v[2] * this.pl.C[2]) / (d || 1); if (c < cos && e > 1.6) return; const s = e - c * 2; if (s < bs) { bs = s; b = q; } }; for (const q of this.sim.ants) T(q); for (const q of this.sim.beasts) T(q); return b; }
  spray() { const S = this.sim, a = this.pl.a; if (a.acid < 0.33) { if (this.acidT <= 0) { this.acidT = 1; this.ui.toast('Acid sac empty. It refills in a few seconds.'); } return; } a.acid -= 0.33; const f = this.aim(12, 0.3); const d = f ? [f.p[0] - a.p[0], f.p[1] - a.p[1] + 0.3, f.p[2] - a.p[2]] : this.pl.C.slice(); const l = Math.hypot(...d) || 1, v = d.map((q) => q / l); S.face(a, v, 1); S.sprayAcid(a, v, 1); this.snd.spray(); this.pl.shake = 0.25; if (f?.dead) this.kill(f); }

  // ---------- story
  story(dt) {
    const c = STORY[this.chapter]; if (c.done(this)) { const n = STORY[this.chapter + 1]; if (n) { this.chapter++; this.snd.chime(); this.ui.done(c, n); this.pathT = 0; this.path = null; n.start && n.start(this); this.save(); } }
    this.pathT -= dt; if (this.pathT <= 0) { this.pathT = 1.1; const a = this.pl.a, H = this.world.home, fight = this.sim.raidOn && STORY[this.chapter].id === 'raid'; let g = STORY[this.chapter].to(this); if (a.carry === 'needle') g = { p: [-9, this.sim.F.height(-9, 6), 6] }; else if (a.carry && !fight) g = { nest: H, node: 'hall', p: H.nodes.hall.floor }; this.goal = g ? g.p : null; if (g && !this.sim.sites.x) { const d = { p: a.p.slice(), lat: 0 }; this.path = this.sim.plan(d, g) ? [a.p.slice(), ...d.path, ...(g.then ? [g.then] : [])] : null; } else this.path = null; }
    if (this.path && !this.noTrail) this.trail(dt);
  }
  trail(dt) { // drifting scent along the next stretch of the route
    this.trT = (this.trT || 0) + dt * 34; const P = this.path, a = this.pl.a; if (this.trT < 1) return; let bi = 0, bd = 1e9; for (let i = 0; i < Math.min(P.length, 30); i++) { const d = dist3(P[i], a.p); if (d < bd) { bd = d; bi = i; } } const pts = [a.p, ...P.slice(bi + (bi < P.length - 1 ? 1 : 0))]; let L = [0]; for (let i = 1; i < pts.length && L[i - 1] < 30; i++) L.push(L[i - 1] + dist3(pts[i], pts[i - 1])); const tot = Math.min(30, L[L.length - 1]); if (tot < 2.5) { this.trT = 0; return; }
    while (this.trT >= 1) { this.trT--; const s = 1.6 + Math.random() * (tot - 1.6); let i = 1; while (i < L.length - 1 && L[i] < s) i++; const k = clamp((s - L[i - 1]) / (L[i] - L[i - 1] || 1)), A = pts[i - 1], B = pts[i], q = [0, 1, 2].map((j) => mix(A[j], B[j], k) + (Math.random() - 0.5) * 0.3); const n = [0, 1, 0]; this.sim.F.project(q, n, 0, 3); const l = L[i] - L[i - 1] || 1, h = 0.18 + Math.random() * 0.35; this.parts.emit('scent', [q[0] + n[0] * h, q[1] + n[1] * h, q[2] + n[2] * h], { n: 1, v: [0, 1, 2].map((j) => ((B[j] - A[j]) / l) * 2.6), s: 1.2 }); }
  }
  events() {
    const S = this.sim, me = this.pl.a, sn = this.snd, ui = this.ui, live = this.mode !== 'title'; for (const e of S.events) { switch (e.type) {
      case 'needle': this.growMound(e.p); break; case 'dug': this.stage.terrain.cutDirty = true; break;
      case 'built': this.stage.terrain.cutDirty = true; if (live) { sn.chime(); ui.toast(`${CHAMBERS[e.id].name} finished. ${CHAMBERS[e.id].text}`); } break;
      case 'death': if (e.b === me && live) this.die(); else if (live && dist3(e.b.p, this.camP()) < 25) sn.bite(1); if (e.b.kind === 'spider' && live) { ui.banner('The wolf spider is dead', 'A feast for the whole colony. Cut it up and carry it home.'); sn.chime(); } break;
      case 'hurt': if (live) { this.hurt = 1; this.pl.shake = 0.7; sn.hurt(); } break;
      case 'raid': if (live) { sn.drums(); ui.banner('Black ants are coming', `${e.n} raiders are marching on your nest`); } break; case 'raidOver': if (live) { sn.chime(); ui.toast('The raid is broken'); } break;
      case 'stolen': if (live) ui.toast('Raiders carried off a cocoon'); break; case 'aphidLost': if (live && this.chapter > 3) ui.toast('The ladybird has eaten an aphid'); break; case 'spider': if (live) { sn.drums(); ui.caption('Something heavy is moving in the grass.', 4); } break;
      case 'victory': if (live) { sn.chime(); ui.banner('The black queen has fallen', 'The forest floor belongs to your sisters'); } break; case 'order': if (live) ui.toast(`${CHAMBERS[e.id].name} ordered. Diggers are on their way.`); break;
    } } S.events.length = 0; for (const f of S.fx) this.parts.emit(f.kind, f.p, f); S.fx.length = 0;
  }
  camP() { const c = this.stage.cam.position; return [c.x, c.y, c.z]; }
  die() { this.dead = 3.4; this.fadeT = 0; this.ui.banner('She does not get up', 'But an ant is never alone'); if (this.mode === 'empire') this.setMode('play'); }
  rebirth() { const S = this.sim, o = this.pl.a.p; let a = S.ants.filter((q) => q.follow && !q.dead && dist3(q.p, o) < 45).sort((x, y) => dist3(x.p, o) - dist3(y.p, o))[0] || S.ants.filter((q) => q.col === 0 && !q.dead && q.caste === 'worker' && !q.player && S.under(q.p) && !q.carry)[0] || S.ants.find((q) => q.col === 0 && !q.dead && q.caste === 'worker' && !q.player); if (!a) a = S.spawn(0, 'worker', S.spot(this.world.home, 'nursery')); this.pl.possess(a); this.fadeT = 1; this.ui.toast('You continue as one of her sisters'); this.pathT = 0; }

  // ---------- per frame
  frame(dt) {
    const S = this.sim, I = this.input, st = this.stage, cam = st.cam, m = this.mode; dt = Math.min(dt, 0.05); this.slowmo = mix(this.slowmo, 1, 1 - Math.exp(-dt * 2.2)); I.poll(); if (m !== 'title') this.keys(); const run = m !== 'pause'; const sdt = run ? dt * (m === 'play' ? this.slowmo : 1) : 0;
    if (run) {
      S.focus = this.camP(); S.lodR = 55; const n = Math.max(1, Math.ceil(sdt / 0.034)); for (let i = 0; i < n; i++) S.tick(sdt / n); if (this.pl.a) this.pl.update(sdt, I, m !== 'play' || this.dead > 0); if (m === 'play' && !this.dead) this.playStep(sdt); this.events(); if (m === 'play' || m === 'empire') if (!this.dead) this.story(dt); if (this.dead) { this.dead -= dt; if (this.dead <= 0) { this.dead = 0; this.rebirth(); } } if (m === 'play' && (this.saveT -= dt) < 0) { this.saveT = 15; this.save(); }
    }
    // camera
    let foc = 8, ap = 1, exp = 1.45, fade = 1; const see = G.uSee.value; see.w = 0;
    if (m === 'title' || m === 'doc') { this.doc.update(dt, cam); foc = this.doc.focus; ap = 1.1; fade = this.doc.fade; const c = this.doc.see; if (!S.under(c)) see.set(c[0], c[1], c[2], this.doc.s.d * 0.2 + 0.4); this.fadeNow = fade; this.pl.a && (this.pl.focus = foc); }
    else if (m === 'empire' || (m === 'pause' && this.was === 'empire')) { const e = this.emp; for (const [a, b] of [['x', 'tx'], ['y', 'ty'], ['d', 'td']]) e[a] = mix(e[a], e[b], 1 - Math.exp(-dt * 6)); cam.up.set(0, 1, 0); cam.position.set(e.x, e.y + e.d * 0.14, e.d); cam.lookAt(e.x, e.y, 0); if (cam.fov !== 38) { cam.fov = 38; cam.updateProjectionMatrix(); } foc = e.d; ap = 0.5; exp = 1.55; }
    else if (this.pl.a) { if (m === 'play' && !this.dead) { const s = I.sens * (this.sens || 1) * (this.pl.fp ? 0.8 : 1); if (I.lx || I.ly) this.pl.look(I.lx, I.ly, s); if (I.wheel) { this.pl.want = clamp(this.pl.want * (1 + I.wheel * 0.12), 2.6, 16); } } this.pl.camera(sdt || 0.0001, cam); foc = this.pl.focus; ap = this.pl.ap; if (!this.pl.fp && !S.under(this.pl.a.p)) { const q = this.pl.piv; see.set(q[0], q[1], q[2], 1.35); } }
    cam.updateMatrixWorld(); const cp = this.camP(); const u = m === 'empire' ? 1 : S.F.height(cp[0], cp[2]) - cp[1] > 0.7 ? 1 : 0; this.under = mix(this.under, u, 1 - Math.exp(-dt * 3)); G.uUnder.value = this.under; this.exp = mix(this.exp, exp + (m === 'empire' ? 0 : this.under * 0.25), 1 - Math.exp(-dt * 2));
    this.caves(cp, m); const hero = this.pl.a && m !== 'title' && m !== 'doc' ? this.pl.a.p : cp; G.uHero.value.set(hero[0], hero[1], hero[2], 1);
    // draw lists
    this.dN = 0; this.actors.update(sdt, cam, { fp: m === 'play' && this.pl.fp && !this.pl.a?.dead, fpPitch: -0.05, ready: this.biteT > 0 || this.tension > 0.5, far: m === 'empire' ? 420 : 175 }); this.dA.needsUpdate = true; this.dG.instanceCount = this.dN; this.parts.update(run ? sdt : 0, cam, st.r.domElement.height); st.flora.update(cam.position); st.terrain.update(cam.position, 4); st.terrain.cull(cam.position, m === 'empire' || G.uCut.value > 0.5);
    if (m === 'empire' && st.terrain.cutDirty && (this.cutT = (this.cutT || 0) - dt) < 0) { this.cutT = 0.7; st.terrain.updateCut(); }
    const f = st.post.final.uniforms; this.hurt = Math.max(0, this.hurt - dt * 1.8); const low = this.pl.a && m === 'play' ? clamp(1 - this.pl.a.hp / 45) * 0.5 : 0; f.uHurt.value = Math.max(this.hurt * 0.7, low); this.fade = mix(this.fade, this.fadeT, 1 - Math.exp(-dt * 2.4)); f.uFade.value = clamp(this.fade * (m === 'title' || m === 'doc' ? this.fadeNow : 1) * 1.02); f.uExp.value = this.exp; st.post.foc = foc; this.apK = mix(this.apK ?? 1, m === 'play' && this.tension > 0.5 ? 0.45 : 1, 1 - Math.exp(-dt * 2)); st.post.aperture = ap * this.apK * (this.dofK ?? 1); // wider focus when there is something to fight
    const F = (this._f ||= new THREE.Vector3()); if (m === 'empire') F.set(this.emp.x, 0, 0); else { cam.getWorldDirection(F); F.multiplyScalar(Math.min(16, foc + 6)).add(cam.position); } st.render(dt, F); this.tense(dt); this.snd.update(dt, { under: u, speed: this.pl.a && m === 'play' ? this.pl.v : 0, tension: this.tension > 0.5 }); this.ui.frame(dt); I.end(); this.adapt(dt);
  }
  tense(dt) { this.tnT = (this.tnT || 0) - dt; if (this.tnT < 0) { this.tnT = 0.5; const a = this.pl.a; let k = 0; if (a && this.mode !== 'title') { const f = this.sim.foe(a, 16); if (f && f.kind !== 'caterpillar' && f.kind !== 'ladybird') k = 1; } this._k = k; } this.tension = mix(this.tension, this._k || 0, 1 - Math.exp(-dt * (this._k ? 3 : 0.4))); }
  caves(c, m) { const L = []; for (const n of [this.world.home, this.world.rival]) for (const v of Object.values(n.nodes)) if (v.room && v.room.grow > 0.3) L.push([Math.hypot(v.room.c[0] - c[0], v.room.c[1] - c[1], v.room.c[2] - c[2]), v.room]); L.sort((a, b) => a[0] - b[0]); const o = L.slice(0, m === 'empire' ? 8 : 7).map(([, r]) => ({ p: [r.c[0], r.c[1] + 1.5, r.c[2]], r: m === 'empire' ? 24 : 20, c: m === 'empire' ? [17, 14, 10.5] : [6.9, 6.1, 5.0] })); if (m !== 'empire') o.push({ p: [c[0], c[1] + 0.2, c[2]], r: 11, c: [2.2, 1.8, 1.35] }); this.stage.setCave(o); }
  keys() {
    const I = this.input, m = this.mode; if (I.hit('Escape') && m !== 'pause' && !this.input.wasLocked) { if (m === 'play') { this.pause(); return; } this.setMode('play'); return; } if (m === 'pause') return;
    if (I.hit('Tab', 'KeyB', 'KeyM') && !this.dead) { this.setMode(m === 'empire' ? 'play' : 'empire'); this.snd.ui(); return; } if (I.hit('KeyC') && !this.dead) { this.setMode(m === 'doc' ? 'play' : 'doc'); return; } if (m === 'doc') { if (I.hit('Space', 'KeyN')) this.doc.s = null; return; } if (I.hit('KeyH')) this.ui.toggleHelp();
    if (m === 'empire') { const e = this.emp, s = e.d * 0.011; if (I.lx || I.ly) { if (I.btn[0] || I.touch.look) { e.tx -= I.lx * e.d * 0.00075; e.ty += I.ly * e.d * 0.00075; } } e.tx += I.mx * s; e.ty += I.my * s; if (I.wheel) e.td *= 1 + I.wheel * 0.1; e.td = clamp(e.td, 22, 210); e.tx = clamp(e.tx, -40, 40); e.ty = clamp(e.ty, -44, 16); }
  }
  pause() { this.was = this.mode; this.setMode('pause'); document.exitPointerLock?.(); this.save(); }
  playStep(dt) {
    const I = this.input, S = this.sim, a = this.pl.a; this.biteT -= dt; this.acidT -= dt; if (a.acid < 1) a.acid = Math.min(1, a.acid + dt * 0.13); if (a.dead) return; if (I.hit('KeyV')) { this.pl.fp = !this.pl.fp; this.pl.pitch = this.pl.fp ? 0.1 : 0.3; } if (I.hit('KeyQ')) this.rally(); if (I.hit('KeyX')) this.dismiss(); if (I.hit('KeyF') || (I.hit('Mouse0') && I.locked) || I.hit('Tap')) this.biteNow(); if (I.hit('KeyR') || I.hit('Mouse2')) this.spray();
    const c = (this.ctx = this.context()), E = I.k.KeyE || I.k.Space || I.k.Act; if (E && c && (!this.lock || c.rep)) { if (c.kind !== this.hk) { this.hold = 0; this.hk = c.kind; } this.hold += dt / Math.max(c.t, 0.001); a.mandT = ['dig', 'food', 'needle'].includes(c.kind) ? 1 : 0; a.stroke = ['dew', 'queen', 'sister', 'feed'].includes(c.kind) ? 1 : 0; const q = c.e?.p || c.s?.p; if (q && c.kind !== 'dig') { const v = [q[0] - a.p[0], q[1] - a.p[1], q[2] - a.p[2]], l = Math.hypot(...v) || 1; if (this.pl.v < 0.5) S.face(a, v.map((x) => x / l), 1 - Math.exp(-dt * 7)); } if (this.hold >= 1) { this.act(c); this.hold = 0; if (!c.rep) this.lock = 1; } } else { this.hold = 0; a.stroke = 0; if (!E) this.lock = 0; }
    // arriving home with something
    if (a.carry && a.carry !== 'needle' && S.under(a.p)) { const H = this.world.home, rm = ['hall', 'granary'].filter((k) => S.built.has(k)); for (const k of rm) { const r = H.nodes[k].room; if (Math.hypot((a.p[0] - r.c[0]) / r.r[0], (a.p[1] - r.c[1]) / r.r[1], (a.p[2] - r.c[2]) / r.r[2]) < 0.98) { const o = S.food; S.deposit(a.val, a); a.carry = null; this.flags.loads = (this.flags.loads || 0) + 1; this.snd.store(); this.ui.float(S.food === o ? 'The store is full' : `+${a.val} food`, a.p); break; } } }
    if (a.carry === 'needle' && !S.under(a.p) && Math.hypot(a.p[0], a.p[2]) < 21 && Math.hypot(a.p[0] - ENTRANCE.x, a.p[2] - ENTRANCE.z) > 5) { a.carry = null; S.mound++; for (let i = 0; i < 6; i++) this.growMound(a.p); this.snd.pick(); this.flags.needles = (this.flags.needles || 0) + 1; this.ui.float('The mound grows', a.p); S.spark('dust', a.p, {}); }
    if (this.pl.hitWater) { this.pl.hitWater = 0; this.ui.once('water', 'Surface tension would trap you here. Go around the pool.'); } if (this.pl.edge) { this.pl.edge = 0; this.ui.once('edge', 'Beyond here no scent leads home.'); }
  }
  adapt(dt) { if (this.noAdapt || this.mode === 'pause' || document.hidden) return; const r = this.rawDt || dt; this.fps = mix(this.fps, 1 / Math.max(r, 0.001), 0.04); if (this.fps < 29) { this.slowT += r; this.fastT = 0; } else if (this.fps > 50) { this.fastT += r; this.slowT = 0; } else { this.slowT = Math.max(0, this.slowT - r); } const st = this.stage; if (this.slowT > 1.6) { this.slowT = 0; if (st.dyn > (st.qname === 'low' ? 0.52 : 0.76)) { st.dyn *= 0.88; st.resize(st.vw, st.vh); } else { const o = ['ultra', 'high', 'medium', 'low'], i = o.indexOf(st.qname); if (i >= 0 && i < 3) { this.quality(o[i + 1]); st.dyn = 0.85; st.resize(st.vw, st.vh); } } } if (this.fastT > 9 && st.dyn < 1) { this.fastT = 0; st.dyn = Math.min(1, st.dyn * 1.1); st.resize(st.vw, st.vh); } }
  quality(q) { this.stage.setQuality(q); for (const r of Object.values(this.actors.R)) { r.lodBias = this.stage.q.lod; r.cap = this.stage.q.cap; } this.ui.syncSettings?.(); }
}
