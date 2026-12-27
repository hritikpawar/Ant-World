// Colony simulation: real wood-ant behaviour compressed into game time. No rendering code in here.
import { clamp, mix, rng, dist3 } from '../world/math.js';
import { POI, ENTRANCE, TRAILS, qRot } from '../world/layout.js';
import { RIVAL, WORLD, MOUND } from '../world/field.js';

export const CASTE = {
  worker: { hp: 34, dmg: 5, speed: 7.2, size: 1, head: 1, cost: 5 },
  soldier: { hp: 95, dmg: 13, speed: 6.6, size: 1.28, head: 1.24, cost: 12 },
  queen: { hp: 900, dmg: 9, speed: 1.2, size: 1.45, head: 1, cost: 0 },
};
export const CHAMBERS = {
  granary: { name: 'Granary', cost: 20, work: 26, text: 'Dry store for seeds. Food capacity +250.' },
  nursery2: { name: 'Deep nursery', cost: 45, work: 34, text: 'Warm brood room. Colony size +60, brood grows faster.' },
  barracks: { name: 'Barracks', cost: 40, work: 30, text: 'Colony size +30, and the nurses can raise big-headed soldiers.' },
  resin: { name: 'Resin vault', cost: 60, work: 36, text: 'Wood ants line rooms with pine resin, a natural antiseptic. Everyone heals.' },
  winter: { name: 'Winter hall', cost: 90, work: 46, text: 'The deepest hall. Colony size +100.' },
};
export const BROOD = { egg: 16, larva: 24, pupa: 20 };
const FACTION = { HOME: 0, RIVAL: 1, WILD: 2 };
let UID = 1;
const V = { set: (o, a) => ((o[0] = a[0]), (o[1] = a[1]), (o[2] = a[2]), o) };

export class Sim {
  constructor(world, seed = 77) {
    this.w = world; this.F = world.F; this.R = rng(seed); this.t = 0; this.ants = []; this.beasts = []; this.items = []; this.aphids = []; this.brood = []; this.events = []; this.fx = []; this.grid = new Map(); this.focus = [0, 0, 0];
    this.food = 30; this.cap = 60; this.store = 120; this.soldierShare = 0; this.sites = {}; this.built = new Set(['hall', 'queen', 'nursery']); this.mound = 0; this.stats = { food: 0, kills: 0, lost: 0, dug: 0, born: 0 };
    this.rivalStrength = 26; this.nextRaid = 1e9; this.raidN = 0; this.raidOn = false; this.rivalAlive = true; this.layT = 4; this.rlayT = 0; this.pulse = null; this.cheats = {};
    this.rails(world.home); this.rails(world.rival); this.sources();
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  spark(kind, p, d) { if (this.fx.length < 300) this.fx.push({ kind, p: [p[0], p[1], p[2]], ...d }); }

  // --- floor rails through each tunnel
  rails(n) { for (const e of n.edges) this.rail(n, e.prim); for (const nd of Object.values(n.nodes)) if (nd.room) nd.floor = this.floorBelow(nd.p); else nd.floor = nd.p; }
  floorBelow(p) { const q = [p[0], p[1], p[2]]; for (let i = 0; i < 60; i++) { if (this.F.ground(q[0], q[1], q[2]) < 0.05) break; q[1] -= 0.2; } return q; }
  rail(n, p) { p.rail = p.pts.map((c, i) => { const a = p.pts[Math.max(0, i - 1)], b = p.pts[Math.min(p.pts.length - 1, i + 1)]; let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map((v) => v / l); let w = [t[1] * t[0], t[1] * t[1] - 1, t[1] * t[2]]; const m = Math.hypot(...w); w = m > 0.08 ? w.map((v) => v / m) : [0, 0, 1]; const q = c.slice(); for (let k = 0; k < 24; k++) { if (this.F.ground(q[0], q[1], q[2]) < 0.05) break; for (let j = 0; j < 3; j++) q[j] += w[j] * 0.18; } return q; }); }
  route(n, from, to) { if (from === to) return []; const prev = { [from]: null }, Q = [from]; while (Q.length) { const c = Q.shift(); if (c === to) break; for (const [m, p, d] of n.nodes[c].links) if (!(m in prev) && p.grow >= 0.99 && (!n.nodes[m].room || n.nodes[m].room.grow > 0.2)) { prev[m] = [c, p, d]; Q.push(m); } } if (!(to in prev)) return null; const out = []; let c = to; while (prev[c]) { const [m, p, d] = prev[c]; const s = d > 0 ? p.rail : p.rail.slice().reverse(); out.unshift(...s); c = m; } return out; }

  // --- food in the landscape
  sources() {
    const S = (this.src = []); const H = (x, z) => this.F.height(x, z); const add = (type, x, z, amount, value, name) => S.push({ id: S.length, type, p: [x, H(x, z), z], amount, max: amount, value, name, mark: 0, seen: 0 });
    for (const [x, z] of [[9, 36], [-12, 33], [16, 30]]) add('seed', x, z, 14, 3, 'Grass seeds');
    this.w.L.berries.forEach((b) => add('berry', b.c[0], b.c[2], 40, 4, 'Wild strawberry')); for (const a of this.w.L.acorns.slice(0, 5)) add('acorn', a.p[0], a.p[2], 60, 5, 'Acorn'); add('seed', 36, -30, 22, 3, 'Pine seeds'); add('seed', 14, -62, 30, 4, 'Pine seeds'); add('seed', -30, 66, 22, 3, 'Grass seeds'); add('seed', 86, 30, 26, 3, 'Grass seeds');
    this.piles = []; for (const s of S) if (s.type === 'seed') { s.seeds = []; for (let i = 0; i < s.max; i++) { const a = this.R() * 6.28, d = Math.sqrt(this.R()) * 3.4, x = s.p[0] + Math.cos(a) * d, z = s.p[2] + Math.sin(a) * d; s.seeds.push([x, H(x, z), z, this.R() * 6.28, this.R() < 0.5 ? 'seedA' : 'seedB', 0.8 + this.R() * 0.5]); } }
  }
  addAphids() { // herd on the lower stems and leaves of the sow-thistles
    for (const s of this.w.L.stalks) { if (!s.main) continue; for (let i = 0; i < 17; i++) { const u = 0.06 + this.R() * 0.42, k = u * 12, a = s.pts[k | 0], b = s.pts[Math.min(12, (k | 0) + 1)], f = k % 1, ang = this.R() * 6.28, r = s.r * (1 - u * 0.55); const c = [0, 1, 2].map((j) => mix(a[j], b[j], f)); const p = [c[0] + Math.cos(ang) * (r + 0.02), c[1], c[2] + Math.sin(ang) * (r + 0.02)], n = [Math.cos(ang), 0, Math.sin(ang)]; this.aphids.push({ id: UID++, p, n, f: [0, this.R() < 0.7 ? -1 : 1, 0], s: 0.55 + this.R() * 0.3, dew: this.R(), hp: 10, wob: this.R() * 9 }); } }
  }

  // --- actors
  spawn(col, caste, p, o = {}) {
    const c = CASTE[caste], a = { id: UID++, col, caste, p: p.slice(), n: [0, 1, 0], f: [Math.sin(UID), 0, Math.cos(UID)], v: 0, hp: c.hp, max: c.hp, size: c.size * (0.93 + this.R() * 0.14), st: 'idle', t: this.R() * 2, path: null, pi: 0, goal: null, carry: null, job: null, target: null, atk: 0, bite: 0, mand: 0.12, seed: this.R(), stuck: 0, dead: 0, lat: (this.R() - 0.5) * 1.6, spray: 0, acid: 1, flee: 0, tone: this.R(), born: this.t, hurt: 0, ...o };
    this.ants.push(a); return a;
  }
  populate(workers = 26) {
    const H = this.w.home.nodes, R = this.rivalNest = this.w.rival; this.queen = this.spawn(0, 'queen', H.queen.floor, { st: 'queen' }); this.F.project(this.queen.p, this.queen.n, 1, 6);
    for (let i = 0; i < workers; i++) { const r = ['hall', 'nursery', 'queen'][i % 3]; const a = this.spawn(0, 'worker', this.spot(this.w.home, r)); a.at = r; a.t = this.R() * 6; }
    this.rqueen = this.spawn(1, 'queen', R.nodes.queen.floor, { st: 'queen', hp: 900, max: 900, dmg: 15 }); for (let i = 0; i < 24; i++) this.rivalSpawn(); for (let i = 0; i < 9; i++) this.lay(i % 3 === 0 ? 'larva' : i % 3 === 1 ? 'pupa' : 'egg'); this.addAphids();
    const sp = POI.spider; this.beast('spider', [sp.x, this.F.height(sp.x, sp.z), sp.z], { hp: 1500, dmg: 30, size: 3.1, speed: 11, aggro: 25, reach: 5.2, home: [sp.x, sp.z] }); this.ladybird();
    this.caterpillar([-20, 52]); this.caterpillar([74, 8]);
  }
  ladybird() { const ap = POI.aphids; return this.beast('ladybird', [ap.x + 13, this.F.height(ap.x + 13, ap.z + 8), ap.z + 8], { hp: 170, dmg: 6, size: 2.5, speed: 4.2, aggro: 0, reach: 2.8, home: [ap.x, ap.z] }); }
  rivalSpawn() { const R = this.w.rival, room = ['guard', 'hall', 'queen', 'nursery'][(this.R() * 4) | 0], s = this.R() < 0.38; const a = this.spawn(1, s ? 'soldier' : 'worker', this.spot(R, room)); a.at = room; if (this.R() < 0.38) { const g = this.R() * 6.28, d = 9 + this.R() * 14, x = RIVAL.x + Math.cos(g) * d, z = RIVAL.z + Math.sin(g) * d; a.p = [x, this.F.height(x, z), z]; a.at = 'out'; } return a; }
  beast(kind, p, o) { const b = { id: UID++, kind, col: 2, p: p.slice(), n: [0, 1, 0], f: [0, 0, 1], v: 0, max: o.hp, st: 'wander', t: 2, atk: 0, dead: 0, hurt: 0, lunge: 0, seed: this.R(), ...o }; this.beasts.push(b); return b; }
  caterpillar([x, z]) { const b = this.beast('caterpillar', [x, this.F.height(x, z), z], { hp: 130, dmg: 0, size: 0.85, speed: 1.3, aggro: 0, reach: 1.6, home: [x, z] }); b.trail = []; return b; }
  lay(stage = 'egg') { const i = this.brood.length, k = this.built.has('nursery2') && i % 2 ? 'nursery2' : 'nursery', n = this.w.home.nodes[k].room; const a = i * 2.39996, r = 0.9 + 0.62 * Math.sqrt(i % 60) * 0.95; const p = [n.c[0] + Math.cos(a) * r * 0.8, n.c[1], n.c[2] + Math.sin(a) * r * 0.75]; const f = this.floorBelow(p); const soldier = this.R() < this.soldierShare; const b = { id: UID++, stage, t: 0, p: f, yaw: this.R() * 6.28, fed: 0, soldier, room: k }; this.brood.push(b); return b; }
  spot(n, room) { const r = n.nodes[room].room; if (!r) return n.nodes[room].p.slice(); const a = this.R() * 6.28, d = Math.sqrt(this.R()) * 0.72; return this.floorBelow([r.c[0] + Math.cos(a) * r.r[0] * d, r.c[1], r.c[2] + Math.sin(a) * r.r[2] * d]); }

  // --- navigation
  under(p) { return this.F.height(p[0], p[2]) - p[1] > 1.6; }
  nestAt(p) { for (const n of [this.w.home, this.w.rival]) if (n.inside(p[0], p[1], p[2])) return n; return null; }
  near(n, p) { let b = null, bd = 1e9; for (const [k, v] of Object.entries(n.nodes)) { if (v.room && v.room.grow < 0.6) continue; if (k === 'vent') continue; const d = v.room ? Math.hypot((v.room.c[0] - p[0]) / v.room.r[0], (v.room.c[1] - p[1]) / v.room.r[1], (v.room.c[2] - p[2]) / v.room.r[2]) * 5 : dist3(v.p, p); if (d < bd) { bd = d; b = k; } } return b; }
  // plan from current position to {node,nest,p} or {p} outside
  plan(a, g) {
    const path = [], here = this.under(a.p) ? this.nestAt(a.p) : null, F = this.F; if (here) { const k = this.near(here, a.p); if (g.nest === here) { const r = this.route(here, k, g.node); if (!r) return false; const tr = this.trim(r, a.p); path.push(...tr); if (g.p) path.push(g.p); a.path = path; a.pi = 0; return true; } const r = this.route(here, k, 'out'); if (!r) return false; path.push(...this.trim(r, a.p)); const o = here.nodes.out.p; path.push([o[0], F.height(o[0], o[2] + 2.5), o[2] + 2.5]); }
    const s = path.length ? path[path.length - 1] : a.p; const e = g.nest ? g.nest.nodes.out.p : g.p; path.push(...this.overland(s, e, a.lat)); if (g.nest) { const r = this.route(g.nest, 'out', g.node); if (!r) return false; path.push(...r); if (g.p) path.push(g.p); } a.path = path; a.pi = 0; return true;
  }
  trim(r, p) { let b = 0, bd = 1e9; r.forEach((q, i) => { const d = dist3(q, p); if (d < bd) { bd = d; b = i; } }); return r.slice(b); }
  overland(s, e, lat) { // follow a scent trail when it is a sensible way
    const F = this.F, D = Math.hypot(e[0] - s[0], e[2] - s[2]), out = []; let best = null, bc = D * 1.0; if (D > 22) for (const T of TRAILS) for (const pts of [T, T.slice().reverse()]) { const a = pts[0], b = pts[pts.length - 1]; const c = (Math.hypot(a[0] - s[0], a[1] - s[2]) + Math.hypot(b[0] - e[0], b[1] - e[2])) * 1.25 + pts.slice(1).reduce((q, p, i) => q + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0) * 0.86; if (c < bc) { bc = c; best = pts; } }
    const seg = [[s[0], s[2]], ...(best || []), [e[0], e[2]]]; for (let i = 1; i < seg.length; i++) { const [ax, az] = seg[i - 1], [bx, bz] = seg[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 9)); for (let k = 1; k <= n; k++) { const t = k / n, last = i === seg.length - 1 && k === n, w = last ? 0 : lat * 0.9; let x = mix(ax, bx, t) + (-(bz - az) / (l || 1)) * w, z = mix(az, bz, t) + ((bx - ax) / (l || 1)) * w; const W = WORLD.water, dx = x - W.x, dz = z - W.z, d = Math.hypot(dx, dz), R = W.r * 1.25; if (d < R && !last) { x = W.x + (dx / d) * R; z = W.z + (dz / d) * R; } out.push([x, F.height(x, z), z]); } } return out;
  }
  // steer along path; returns true at the end
  follow(a, dt, sp) { if (!a.path) return true; const P = a.path; if (a.pi >= P.length) { a.path = null; a.v = 0; return true; } const g = P[a.pi]; const last = a.pi === P.length - 1; this.step(a, g, dt, sp, last ? 1 : 0); const d = dist3(a.p, g); if (d < (last ? 0.9 : 1.7)) { a.pi++; a.stuck = 0; a.sd = 1e9; } else { if (d < (a.sd ?? 1e9) - 0.05) { a.sd = d; a.stuck = 0; } else a.stuck += dt; if (a.stuck > 2.2) { a.rail = 1.6; a.stuck = 0; a.sd = 1e9; if (last && d < 3.4) { a.pi++; } } } return a.pi >= P.length; }
  step(a, g, dt, sp, soft) {
    const F = this.F, p = a.p, dx = g[0] - p[0], dy = g[1] - p[1], dz = g[2] - p[2], d = Math.hypot(dx, dy, dz) || 1; const far = Math.hypot(p[0] - this.focus[0], p[1] - this.focus[1], p[2] - this.focus[2]) > this.lodR; let s = sp * (a.carry && !a.player ? 0.82 : 1); if (soft) s *= clamp(d / 2.2, 0.35, 1); a.v = s; const st = Math.min(d, s * dt);
    if (a.rail > 0 || far) { a.rail = Math.max(0, (a.rail || 0) - dt); for (let i = 0; i < 3; i++) p[i] += ([dx, dy, dz][i] / d) * st; if (far && !this.under(p)) p[1] = F.height(p[0], p[2]); const k = 1 - Math.exp(-dt * 9); let n = a.n; const t = [dx / d, dy / d, dz / d]; const u = [-(t[1] * t[0]), 1 - t[1] * t[1], -(t[1] * t[2])], l = Math.hypot(...u); if (l > 0.1) for (let i = 0; i < 3; i++) n[i] = mix(n[i], u[i] / l, k); this.nrm(n); this.face(a, t, k); return; }
    // tangent steering with separation
    let tx = dx / d, ty = dy / d, tz = dz / d; const n = a.n; this.neigh(a, 1.7, (b, q, ex, ey, ez) => { const w = (1.7 - q) * 0.55 * (b.col === a.col ? 1 : 0.2); tx -= (ex / (q + 0.1)) * w; ty -= (ey / (q + 0.1)) * w; tz -= (ez / (q + 0.1)) * w; const side = ex * (n[1] * tz - n[2] * ty) + ey * (n[2] * tx - n[0] * tz) + ez * (n[0] * ty - n[1] * tx); const k = side > 0 ? -0.35 : 0.35; const rx = n[1] * tz - n[2] * ty, ry = n[2] * tx - n[0] * tz, rz = n[0] * ty - n[1] * tx; tx += rx * k * w * 2; ty += ry * k * w * 2; tz += rz * k * w * 2; });
    let dn = tx * n[0] + ty * n[1] + tz * n[2]; tx -= n[0] * dn; ty -= n[1] * dn; tz -= n[2] * dn; let l = Math.hypot(tx, ty, tz); if (l < 0.15) { const q = a.seed > 0.5 ? 1 : -1; tx = a.f[0] + (n[1] * a.f[2] - n[2] * a.f[1]) * q; ty = a.f[1] + (n[2] * a.f[0] - n[0] * a.f[2]) * q; tz = a.f[2] + (n[0] * a.f[1] - n[1] * a.f[0]) * q; l = Math.hypot(tx, ty, tz) || 1; } tx /= l; ty /= l; tz /= l;
    this.face(a, [tx, ty, tz], 1 - Math.exp(-dt * 8)); const al = Math.max(0.25, a.f[0] * tx + a.f[1] * ty + a.f[2] * tz); for (let i = 0; i < 3; i++) p[i] += a.f[i] * st * al; this.settle(a, dt);
  }
  settle(a, dt) { const m = (this._m ||= [0, 1, 0]); this.F.project(a.p, m, a.player ? 0 : 1, 2); if (a.kind) { // big animals level out over the ground their feet span, not the twig under their belly
      const s = a.size * 1.3, F = this.F, [x, , z] = a.p, gx = (F.height(x - s, z) - F.height(x + s, z)) / (2 * s), gz = (F.height(x, z - s) - F.height(x, z + s)) / (2 * s); m[0] = gx + m[0] * 0.15; m[1] = 1 + Math.max(0, m[1]) * 0.15; m[2] = gz + m[2] * 0.15; this.nrm(m); } const k = 1 - Math.exp(-dt * 11), n = a.n; n[0] = mix(n[0], m[0], k); n[1] = mix(n[1], m[1], k); n[2] = mix(n[2], m[2], k); this.nrm(n); }
  nrm(n) { const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
  face(a, t, k) { const f = a.f, n = a.n; if (f[0] * t[0] + f[1] * t[1] + f[2] * t[2] < -0.92) { f[0] += (n[1] * f[2] - n[2] * f[1]) * 0.3; f[1] += (n[2] * f[0] - n[0] * f[2]) * 0.3; f[2] += (n[0] * f[1] - n[1] * f[0]) * 0.3; } for (let i = 0; i < 3; i++) f[i] = mix(f[i], t[i], k); const d = f[0] * n[0] + f[1] * n[1] + f[2] * n[2]; for (let i = 0; i < 3; i++) f[i] -= n[i] * d; this.nrm(f); }

  // --- neighbour grid
  key(x, y, z) { return ((Math.floor(x / 5) & 1023) << 20) | ((Math.floor(y / 5) & 1023) << 10) | (Math.floor(z / 5) & 1023); }
  buildGrid() { const g = this.grid; g.clear(); const put = (a) => { if (a.dead) return; const k = this.key(a.p[0], a.p[1], a.p[2]); let l = g.get(k); if (!l) g.set(k, (l = [])); l.push(a); }; for (const a of this.ants) put(a); for (const b of this.beasts) put(b); }
  neigh(a, r, fn) { const p = a.p; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const l = this.grid.get(this.key(p[0] + i * 5, p[1] + j * 5, p[2] + k * 5)); if (l) for (const b of l) { if (b === a) continue; const x = b.p[0] - p[0], y = b.p[1] - p[1], z = b.p[2] - p[2], q = Math.hypot(x, y, z); if (q < r) fn(b, q, x, y, z); } } }
  hostile(a, b) { return a.col !== b.col && !b.dead && !(a.col === 2 && b.col === 2); }
  foe(a, r) { let best = null, bd = r; const R = Math.ceil(r / 5), p = a.p; for (let i = -R; i <= R; i++) for (let j = -1; j <= 1; j++) for (let k = -R; k <= R; k++) { const l = this.grid.get(this.key(p[0] + i * 5, p[1] + j * 5, p[2] + k * 5)); if (l) for (const b of l) { if (!this.hostile(a, b) || b.kind === 'caterpillar' && a.col === 1) continue; const d = dist3(b.p, p) - (b.kind ? b.size * 0.6 : 0); if (d < bd) { bd = d; best = b; } } } return best; }

  // --- combat
  damage(b, d, from, acid) {
    if (b.dead) return; b.hp -= d; b.hurt = 1; if (from && !b.target && b.st !== 'queen') { b.target = from; } if (from && b.kind === 'caterpillar') b.t = 3;
    this.spark(acid ? 'mist' : 'hit', [b.p[0] + b.n[0] * 0.5 * (b.size || 1), b.p[1] + b.n[1] * 0.5 * (b.size || 1), b.p[2] + b.n[2] * 0.5 * (b.size || 1)], { col: b.col }); if (b.player) this.emit('hurt', { d });
    if (b.hp <= 0) { b.dead = 0.001; b.v = 0; b.path = null; if (b.carry) this.drop(b); this.emit('death', { b, from }); if (b.col === 0) this.stats.lost++; else if (from && from.col === 0) this.stats.kills++; if (b.kind && from?.col === 0) { const val = { spider: 60, ladybird: 20, caterpillar: 16 }[b.kind]; this.src.push({ id: this.src.length, type: 'meat', p: b.p.slice(), amount: val, max: val, value: 5, name: { spider: 'Wolf spider', ladybird: 'Ladybird', caterpillar: 'Caterpillar' }[b.kind], mark: 3, seen: 1, beast: b }); } }
  }
  bite(a, b) { const c = CASTE[a.caste] || a, dmg = (a.dmg || c.dmg) * (0.8 + this.R() * 0.4); a.bite = 1; this.damage(b, dmg, a); }
  sprayAcid(a, dir, power = 1) { a.spray = 1; const o = [a.p[0] + a.n[0] * 0.5, a.p[1] + a.n[1] * 0.5, a.p[2] + a.n[2] * 0.5]; this.spark('acid', o, { d: dir.slice(), n: 44 }); let hit = 0; const cone = (b) => { if (!this.hostile(a, b)) return; const v = [b.p[0] - o[0], b.p[1] - o[1], b.p[2] - o[2]], d = Math.hypot(...v); if (d > 12 + (b.size || 1)) return; const c = (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / (d || 1); if (c > 0.80 || d < 2.2) { this.damage(b, 15 * power, a, 1); b.slow = 2.5; hit++; } }; for (const b of this.ants) cone(b); for (const b of this.beasts) cone(b); return hit; }
  fight(a, dt) {
    const b = a.target; if (!b || b.dead || (b.gone)) { a.target = null; return false; } const d = dist3(a.p, b.p) - (b.kind ? b.size * 0.75 : 0); if (d > 34 && !a.player) { a.target = null; return false; } const reach = 1.55 * a.size;
    if (a.caste === 'soldier' && a.acid > 0.99 && d > 3 && d < 9 && this.R() < dt * 0.6) { const v = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], l = Math.hypot(...v); this.sprayAcid(a, v.map((q) => q / l), 0.6); a.acid = 0; }
    if (d > reach) this.step(a, b.p, dt, (CASTE[a.caste].speed * 1.25) * (a.slow > 0 ? 0.5 : 1), 0); else { a.v = 0; const v = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], l = Math.hypot(...v) || 1; this.face(a, v.map((q) => q / l), 1 - Math.exp(-dt * 10)); a.atk -= dt; const j = Math.sin(this.t * 13 + a.seed * 40) * dt * 0.8; a.p[0] += (a.n[1] * a.f[2] - a.n[2] * a.f[1]) * j; a.p[1] += (a.n[2] * a.f[0] - a.n[0] * a.f[2]) * j; a.p[2] += (a.n[0] * a.f[1] - a.n[1] * a.f[0]) * j; this.settle(a, dt); if (a.atk <= 0) { a.atk = 0.75 + this.R() * 0.4; this.bite(a, b); } } return true;
  }
  drop(a) { a.carry = null; }

  // --- building
  order(id) { const c = CHAMBERS[id]; if (!c || this.sites[id] || this.built.has(id)) return 'Already ordered'; if (this.food < c.cost) return `Needs ${c.cost} food`; const e = this.w.home.edges.find((q) => q.b === id); if (!this.built.has(e.a)) return `Dig the ${CHAMBERS[e.a]?.name || e.a} first`; this.food -= c.cost; this.sites[id] = { id, done: 0, work: c.work, edge: e, room: this.w.home.nodes[id].room, shown: 0, claims: 0 }; this.emit('order', { id }); return null; }
  front(s) { const e = s.edge.prim, k = Math.min(1, s.done / s.work / 0.45); if (k < 1) { const L = e.L * k; let acc = 0; for (let i = 0; i < e.pts.length - 1; i++) { if (acc + e.sl[i] >= L) { const f = (L - acc) / e.sl[i]; return this.floorBelow([0, 1, 2].map((j) => mix(e.pts[i][j], e.pts[i + 1][j], f * 0.6))); } acc += e.sl[i]; } } const r = s.room, g = clamp((s.done / s.work - 0.45) / 0.55), a = this.R() * 6.28; return this.floorBelow([r.c[0] + Math.cos(a) * r.r[0] * g * 0.75, r.c[1] - 0.5, r.c[2] + Math.sin(a) * r.r[2] * g * 0.75]); }
  dig(s, n = 1) { if (s.finished) return; s.done = Math.min(s.work, s.done + n); this.stats.dug += n; if (s.done >= s.work) { s.finished = 1; } s.dirty = 1; }
  siteStep(dt) {
    this.digT = (this.digT || 0) - dt; if (this.digT > 0) return; this.digT = 0.35; for (const s of Object.values(this.sites)) { if (!s.dirty) continue; s.dirty = 0; const k = s.done / s.work, e = s.edge.prim, o = e.grow, r0 = s.room.grow; e.grow = Math.max(o, Math.min(1, 0.06 + k / 0.45)); s.room.grow = k > 0.42 ? Math.max(r0, clamp((k - 0.4) / 0.6, 0.12, 1)) : 0; const n = this.w.home; if (s.room.grow !== r0) n.bake(s.room.lo, s.room.hi); if (e.grow !== o) n.bake(e.lo, e.hi); this.rail(n, e); this.emit('dug', { s });
      if (s.finished) { delete this.sites[s.id]; this.built.add(s.id); const nd = n.nodes[s.id]; nd.floor = this.floorBelow(nd.p); if (s.id === 'granary') this.store += 250; if (s.id === 'nursery2') this.cap += 60; if (s.id === 'winter') this.cap += 100; if (s.id === 'barracks') { this.soldierShare = 0.4; this.cap += 30; } this.emit('built', { id: s.id }); } break; }
  }

  // --- choose work for a home ant
  choose(a) {
    const R = this.R, home = this.w.home; if (a.follow) { a.st = 'follow'; return; } if (a.caste === 'soldier') { const g = R() * 6.28, d = 8 + R() * 22; const x = ENTRANCE.x + Math.cos(g) * d, z = ENTRANCE.z + 7 + Math.sin(g) * d; if (R() < 0.62) { a.st = 'patrol'; this.plan(a, { p: [x, this.F.height(x, z), z] }); } else { a.st = 'wander'; const r = this.built.has('barracks') ? 'barracks' : 'hall'; this.plan(a, { nest: home, node: r, p: this.spot(home, r) }); } return; }
    const sites = Object.values(this.sites); if (sites.length && R() < 0.72) { const s = sites[0], c = this.ants.reduce((n, b) => n + (b.job === s ? 1 : 0), 0); if (c < 18) { const f = this.front(s); a.job = s; a.st = 'godig'; const node = s.edge.a; const r = this.route(home, this.under(a.p) ? this.near(home, a.p) : 'out', node); if (r !== null && this.plan(a, { nest: home, node })) { const e = s.edge.prim, m = Math.min(1, e.grow); a.path.push(...e.rail.slice(0, Math.max(1, Math.floor(e.rail.length * m)))); a.path.push(f); return; } a.job = null; } }
    const q = R(); if (q < 0.17 || (this.brood.length && q < 0.22)) { a.st = 'nurse'; const r = q < 0.06 ? 'queen' : 'nursery'; this.plan(a, { nest: home, node: r, p: this.spot(home, r) }); return; }
    if (q < 0.30) { a.st = 'needle'; const g = R() * 6.28, d = 34 + R() * 16; const x = Math.cos(g) * d, z = Math.sin(g) * d; if (this.F.inWater(x, z)) return; a.st = 'needle'; this.plan(a, { p: [x, this.F.height(x, z), z] }); return; }
    if (q < 0.46 && this.aphids.length) { const b = this.aphids[(R() * this.aphids.length) | 0]; a.st = 'goaphid'; a.job = b; const s = [b.p[0] + b.n[0] * 1.2, 0, b.p[2] + b.n[2] * 1.2]; s[1] = this.F.height(s[0], s[2]); if (this.plan(a, { p: s })) { a.path.push([b.p[0], b.p[1] - 1.0, b.p[2]]); return; } }
    // forage: richer, closer and scent-marked sources win
    let best = null, bw = 0; for (const s of this.src) { if (s.amount <= 0) continue; const d = Math.hypot(s.p[0], s.p[2] - 20); if (d > 78 + s.mark * 30) continue; const w = ((s.value * (1 + s.mark * 2.2)) / (14 + d)) * R(); if (w > bw) { bw = w; best = s; } } if (best && this.food < this.store) { a.st = 'goforage'; a.job = best; const g = R() * 6.28, r = best.type === 'seed' ? 2.2 * R() : 1.4; const x = best.p[0] + Math.cos(g) * r, z = best.p[2] + Math.sin(g) * r; if (this.plan(a, { p: [x, this.F.height(x, z), z] })) return; }
    a.st = 'wander'; const rm = [...this.built]; const r = rm[(R() * rm.length) | 0]; if (this.w.home.nodes[r]) this.plan(a, { nest: home, node: r, p: this.spot(home, r) });
  }
  think(a, dt) {
    const home = this.w.home, sp = CASTE[a.caste].speed * (0.92 + a.seed * 0.28) * (1 + 0.14 * Math.sin(this.t * 1.7 + a.seed * 90) + 0.10 * Math.sin(this.t * 4.3 + a.seed * 50)); a.t -= dt; if (a.acid < 1) a.acid = Math.min(1, a.acid + dt * 0.12);
    if (a.st === 'queen') { a.v = 0; const q = a.wp; if (!q || dist3(a.p, q) < 1.2) { if (a.t < 0) { a.t = 6 + this.R() * 8; const n = a.col ? this.w.rival : home, r = n.nodes.queen.room; const g = this.R() * 6.28; a.wp = this.floorBelow([r.c[0] + Math.cos(g) * r.r[0] * 0.35, r.c[1], r.c[2] + Math.sin(g) * r.r[2] * 0.35]); } } else this.step(a, q, dt, 0.7, 1); if (a.target && !a.target.dead && dist3(a.p, a.target.p) < 3.4) { a.atk -= dt; const b = a.target, v = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], l = Math.hypot(...v) || 1; this.face(a, v.map((x) => x / l), 1 - Math.exp(-dt * 4)); if (a.atk < 0) { a.atk = 1.1; this.bite(a, b); } } else a.target = null; return; }
    // threat response
    a.scan = (a.scan ?? this.R()) - dt; if (a.scan < 0) { a.scan = 0.35 + this.R() * 0.3; if (!a.target) { const r = a.caste === 'soldier' ? 15 : a.follow ? 12 : a.col === 1 ? 10 : 5.5; const b = this.foe(a, r); if (b && !(b.kind === 'caterpillar' && !a.follow && this.R() < 0.7) && !(b.kind === 'spider' && !a.follow && a.caste === 'worker')) { a.target = b; if (a.carry && a.carry !== 'needle') this.drop(a); } } }
    if (a.target && this.fight(a, dt)) return;
    // real ants run in bursts: stop, taste the air, tap antennae with whoever comes the other way
    if (!a.follow && !a.raid && this.rhythm(a, dt)) return;
    if (a.col === 1) return this.rivalThink(a, dt, sp);
    switch (a.st) {
      case 'idle': a.v = 0; if (a.t < 0) this.choose(a); break;
      case 'wander': case 'patrol': case 'nurse': if (this.follow(a, dt, sp * (a.st === 'patrol' ? 0.6 : 0.5))) { a.v = 0; if (a.st === 'nurse' && this.brood.length) { const b = this.brood[(this.R() * this.brood.length) | 0]; if (dist3(b.p, a.p) < 6) b.fed = Math.min(1, b.fed + 0.3); } a.st = 'idle'; a.t = 1.5 + this.R() * (a.caste === 'soldier' ? 5 : 3.5); } break;
      case 'goforage': if (!a.job || a.job.amount <= 0) { a.st = 'idle'; a.t = 0; break; } if (this.follow(a, dt, sp)) { a.st = 'cut'; a.t = 1.2 + this.R() * 1.4; a.v = 0; } break;
      case 'cut': a.v = 0; a.mandT = 1; if (a.t < 0) { const s = a.job; if (s.amount > 0) { s.amount--; a.carry = s.type; a.val = s.value; a.st = 'haul'; this.emit('take', { s }); this.toStore(a); } else { a.st = 'idle'; a.t = 0; } } break;
      case 'haul': if (this.follow(a, dt, sp)) { this.deposit(a.val, a); a.carry = null; if (a.job?.mark > 0) a.job.mark = Math.max(0, a.job.mark - 0.02); a.st = 'idle'; a.t = 0.6 + this.R(); } break;
      case 'goaphid': if (!a.job || a.job.gone) { a.st = 'idle'; a.t = 0; break; } if (this.follow(a, dt, sp)) { a.st = 'milk'; a.t = 2 + this.R() * 2; a.v = 0; } break;
      case 'milk': a.v = 0; a.stroke = 1; if (a.t < 0) { a.stroke = 0; if (a.job.dew > 0.35) { a.job.dew = 0; a.carry = 'honeydew'; a.val = 3; } if (a.carry) { a.st = 'haul'; a.job = null; this.toStore(a); } else { a.st = 'idle'; a.t = 1; } } break;
      case 'needle': if (this.follow(a, dt, sp)) { a.carry = 'needle'; a.st = 'addneedle'; const g = this.R() * 6.28, d = 6 + this.R() * 14, x = Math.cos(g) * d, z = Math.sin(g) * d - 3; this.plan(a, { p: [x, this.F.height(x, z), z] }); } break;
      case 'addneedle': if (this.follow(a, dt, sp * 0.8)) { a.carry = null; this.mound++; this.emit('needle', { p: a.p.slice() }); a.st = 'idle'; a.t = 0.5; } break;
      case 'godig': if (!a.job || a.job.finished) { a.job = null; a.st = 'idle'; a.t = 0; break; } if (this.follow(a, dt, sp)) { a.st = 'digging'; a.t = 1.4 + this.R(); a.v = 0; } break;
      case 'digging': a.mandT = 1; a.v = 0; if (this.R() < dt * 5) this.spark('dust', a.p, {}); if (a.t < 0) { if (a.job && !a.job.finished) { this.dig(a.job, 1); a.carry = 'pellet'; } a.job = null; a.st = 'dump'; const g = -0.6 + this.R() * 4.3, d = 5 + this.R() * 9; const x = ENTRANCE.x + Math.cos(g) * d, z = ENTRANCE.z + 5 + Math.abs(Math.sin(g)) * d; if (!this.plan(a, { p: [x, this.F.height(x, z), z] })) a.st = 'idle'; } break;
      case 'dump': if (this.follow(a, dt, sp)) { this.spark('dust', a.p, {}); a.carry = null; a.st = 'idle'; a.t = 0.2; } break;
      case 'follow': { const L = this.player; if (a.follow && L?.dead) { a.path = null; a.v = 0; break; } if (!a.follow || !L) { a.follow = 0; a.st = 'idle'; a.t = 0.5; break; } const d = dist3(a.p, L.p); if (this.under(a.p) !== this.under(L.p) || d > 40) { if (!a.path || a.rp < this.t) { a.rp = this.t + 2; const n = this.under(L.p) ? this.nestAt(L.p) : null; this.plan(a, n ? { nest: n, node: this.near(n, L.p), p: L.p.slice() } : { p: L.p.slice() }); } this.follow(a, dt, sp * 1.75); } else { a.path = null; const r = 3 + a.seed * 8, g = a.seed * 39.7, slot = [L.p[0] + Math.cos(g) * r, L.p[1], L.p[2] + Math.sin(g) * r]; const e = Math.hypot(slot[0] - a.p[0], slot[2] - a.p[2]); if (e > 2.2) this.step(a, slot, dt, clamp(e * 2.2, 3, sp * 1.9), 0); else a.v = 0; } break; }
      default: a.st = 'idle';
    }
  }
  rhythm(a, dt) {
    if (a.met > 0) a.met -= dt; if (a.greet > 0) { a.greet -= dt; if (a.greet > 0) { a.v = 0; const m = a.mate; if (m && !m.dead) { const v = [m.p[0] - a.p[0], m.p[1] - a.p[1], m.p[2] - a.p[2]], l = Math.hypot(...v) || 1; this.face(a, v.map((x) => x / l), 1 - Math.exp(-dt * 7)); } return true; } a.mate = null; }
    a.beat = (a.beat ?? this.R() * 4) - dt; if (a.beat < 0) { a.halt = !a.halt; a.beat = a.halt ? 0.15 + this.R() * this.R() * (a.carry ? 0.35 : 1.0) : 1.6 + this.R() * 5; if (!a.halt && !(a.met > 0) && a.v > 0 && !a.player) for (const b of this.ants) { if (b === a || b.col !== a.col || b.dead || b.player || b.target || b.st === 'queen' || b.met > 0 || b.follow) continue; const x = b.p[0] - a.p[0], y = b.p[1] - a.p[1], z = b.p[2] - a.p[2], d = Math.hypot(x, y, z); if (d > 3.4 || d < 1.2 || x * a.f[0] + y * a.f[1] + z * a.f[2] < d * 0.45 || a.f[0] * b.f[0] + a.f[1] * b.f[1] + a.f[2] * b.f[2] > 0) continue; const t = 0.5 + this.R() * 0.9; a.greet = b.greet = t; a.met = b.met = 9; a.mate = b; b.mate = a; break; } }
    if (a.halt && ['wander', 'patrol', 'nurse', 'goforage', 'haul', 'goaphid', 'needle', 'addneedle', 'godig', 'dump'].includes(a.st)) { a.v = 0; return true; } return false;
  }
  toStore(a) { const r = this.built.has('granary') ? 'granary' : 'hall'; if (!this.plan(a, { nest: this.w.home, node: r, p: this.spot(this.w.home, r) })) { a.st = 'idle'; a.carry = null; } }
  deposit(v, a) { const o = this.food; this.food = Math.min(this.store, this.food + v); this.stats.food += v; this.emit('deposit', { v, a, full: this.food === o }); }
  rivalThink(a, dt, sp) {
    if (a.raid) { if (this.follow(a, dt, sp * 1.05)) { const t = this.w.home; if (!a.in) { a.in = 1; this.plan(a, { nest: t, node: this.R() < 0.5 ? 'hall' : 'nursery', p: this.spot(t, 'hall') }); } else { a.t2 = (a.t2 || 0) + dt; if (a.t2 > 5) { a.t2 = 0; a.in = 0; const b = this.brood.pop(); if (b) this.emit('stolen', {}); } } } return; }
    if (a.st === 'idle') { a.v = 0; if (a.t < 0) { a.st = 'wander'; const R = this.w.rival; if (this.R() < 0.55) { const g = this.R() * 6.28, d = 7 + this.R() * 26, x = RIVAL.x + Math.cos(g) * d, z = RIVAL.z + Math.sin(g) * d; this.plan(a, { p: [x, this.F.height(x, z), z] }); } else { const k = ['hall', 'guard', 'nursery', 'queen'][(this.R() * 4) | 0]; this.plan(a, { nest: R, node: k, p: this.spot(R, k) }); } } } else if (this.follow(a, dt, sp * 0.6)) { a.st = 'idle'; a.t = 1 + this.R() * 4; }
  }
  raid(n) { this.raidN++; this.raidOn = true; let k = 0; const o = this.w.home.nodes.out.p; const c = this.ants.filter((a) => a.col === 1 && a.st !== 'queen' && !a.dead); while (c.length < n + 6) c.push(this.rivalSpawn()); for (const a of c) { if (k >= n) break; if (this.under(a.p)) { const g = this.R() * 6.28; a.p = [RIVAL.x + Math.cos(g) * 9, 0, RIVAL.z + Math.sin(g) * 9]; a.p[1] = this.F.height(a.p[0], a.p[2]); } a.raid = this.raidN; a.in = 0; a.lat = (this.R() - 0.5) * 9; this.plan(a, { p: [o[0] + (this.R() - 0.5) * 8, this.F.height(o[0], o[2] + 4), o[2] + 4] }); k++; } this.emit('raid', { n: k }); }

  // --- beasts
  beastThink(b, dt) {
    if (b.slow > 0) b.slow -= dt; b.t -= dt; b.atk -= dt; b.lunge = Math.max(0, b.lunge - dt * 2.6); const F = this.F;
    if (b.kind === 'caterpillar') { if (!b.wp || b.t < 0) { b.t = 9 + this.R() * 8; const g = this.R() * 6.28; b.wp = [b.home[0] + Math.cos(g) * 14, 0, b.home[1] + Math.sin(g) * 14]; b.wp[1] = F.height(b.wp[0], b.wp[2]); } b.rail = 0; this.step(b, b.wp, dt, b.hurt > 0.1 ? 2.6 : b.speed, 1); return; }
    if (b.kind === 'ladybird') { if (b.fly > 0) return; const n = this.aphids.filter((a) => !a.gone); if (!b.prey || b.prey.gone) b.prey = n[(this.R() * n.length) | 0]; if (b.hurt > 0.5 && b.hp < b.max * 0.45) { b.flee = 6; } if (b.flee > 0) { b.flee -= dt; const g = Math.atan2(b.p[2] - 0, b.p[0]); this.step(b, [b.p[0] + Math.cos(g) * 9, b.p[1], b.p[2] + Math.sin(g) * 9], dt, 8, 0); return; } if (b.prey) { const q = [b.prey.p[0] + b.prey.n[0] * 2.4, 0, b.prey.p[2] + b.prey.n[2] * 2.4]; q[1] = F.height(q[0], q[2]); const d = Math.hypot(q[0] - b.p[0], q[2] - b.p[2]); if (d > 2.4) this.step(b, q, dt, b.speed, 1); else { b.v = 0; b.eat = (b.eat || 0) + dt; if (b.eat > 9) { b.eat = 0; if (this.aphids.filter((a) => !a.gone).length > 14) { b.prey.gone = 1; this.emit('aphidLost', {}); } b.prey = null; } } } else b.v = 0; if (b.target && dist3(b.p, b.target.p) < b.reach + 0.6 && b.atk < 0) { b.atk = 1.8; this.damage(b.target, b.dmg, b); } return; }
    // wolf spider: sit-and-wait ambusher
    const home = Math.hypot(b.p[0] - b.home[0], b.p[2] - b.home[1]); b.scan = (b.scan || 0) - dt; if (b.scan < 0) { b.scan = 0.5; const f = this.foe(b, b.aggro); b.target = home < 55 ? f : null; if (f && !b.seen) { b.seen = 1; this.emit('spider', {}); } }
    const g = b.target; if (g && !g.dead) { const d = dist3(b.p, g.p); if (d > b.reach) this.step(b, g.p, dt, b.speed * (b.slow > 0 ? 0.5 : 1) * (d < 13 ? 1.5 : 0.8), 0); else { b.v = 0; const v = [g.p[0] - b.p[0], g.p[1] - b.p[1], g.p[2] - b.p[2]], l = Math.hypot(...v) || 1; this.face(b, v.map((x) => x / l), 1 - Math.exp(-dt * 7)); this.settle(b, dt); if (b.atk < 0) { b.atk = 1.35; b.lunge = 1; this.damage(g, b.dmg, b); } } } else { b.hp = Math.min(b.max, b.hp + dt * 4); if (!b.wp || b.t < 0) { b.t = 7 + this.R() * 9; const a = this.R() * 6.28; b.wp = [b.home[0] + Math.cos(a) * 10, 0, b.home[1] + Math.sin(a) * 10]; b.wp[1] = F.height(b.wp[0], b.wp[2]); } if (Math.hypot(b.p[0] - b.wp[0], b.p[2] - b.wp[2]) > 2) this.step(b, b.wp, dt, 3.4, 1); else b.v = 0; }
  }

  // --- main tick
  tick(dt) {
    this.t += dt; this.lodR = this.lodR || 60; this.buildGrid();
    for (const a of this.ants) { a.bite = Math.max(0, a.bite - dt * 3.2); a.hurt = Math.max(0, a.hurt - dt * 2.5); a.spray = Math.max(0, a.spray - dt * 1.4); if (a.slow > 0) a.slow -= dt; if (a.dead) { a.dead += dt; continue; } if (this.built.has('resin') && a.col === 0) a.hp = Math.min(a.max, a.hp + dt * 1.6); if (!a.player) this.think(a, dt); }
    for (const b of this.beasts) { b.hurt = Math.max(0, b.hurt - dt * 2); if (b.dead) { b.dead += dt; continue; } this.beastThink(b, dt); }
    if (this.ants.some((a) => a.dead > 38)) this.ants = this.ants.filter((a) => !(a.dead > 38)); this.beasts = this.beasts.filter((b) => !(b.dead > 240));
    for (const a of this.aphids) a.dew = Math.min(1, a.dew + dt * 0.035); if (this.aphids.length && this.aphids.some((a) => a.gone)) this.aphids = this.aphids.filter((a) => !a.gone);
    for (const s of this.src) if (s.type !== 'meat' && s.amount < s.max) s.amount = Math.min(s.max, s.amount + dt * 0.05);
    this.siteStep(dt); this.life(dt);
    const raiders = this.raidOn && this.ants.filter((a) => a.raid && !a.dead).length; if (this.raidOn && !raiders) { this.raidOn = false; this.emit('raidOver', {}); }
    if (this.rqueen.dead && this.rivalAlive) { this.rivalAlive = false; this.emit('victory', {}); for (const a of this.ants) if (a.col === 1 && !a.dead) { a.raid = 0; a.flee = 1; a.hp = Math.min(a.hp, 14); } }
    if (this.t > this.nextRaid && this.rivalAlive && !this.raidOn) { this.nextRaid = this.t + 230 + this.R() * 80; this.raid(Math.min(34, 9 + this.raidN * 4)); }
  }
  life(dt) {
    const home = this.ants.filter((a) => a.col === 0 && !a.dead).length; this.pop = home; this.soldiers = this.ants.filter((a) => a.col === 0 && !a.dead && a.caste === 'soldier').length; this.layT -= dt; const cost = mix(CASTE.worker.cost, CASTE.soldier.cost, this.soldierShare); if (this.layT < 0) { this.layT = home < 40 ? 4.5 : 6; if (this.queen && !this.queen.dead && this.food >= cost + 2) { const guard = this.soldierShare > 0 && this.soldiers + this.brood.filter((b) => b.soldier).length < 6; if (guard || home + this.brood.length < this.cap) { this.food -= cost; const b = this.lay(); if (guard) b.soldier = true; } } }
    const k = this.built.has('nursery2') ? 1.5 : 1; for (const b of this.brood) { b.t += dt * k * (1 + b.fed * 0.8); if (b.t > BROOD[b.stage]) { b.t = 0; b.fed = 0; if (b.stage === 'egg') b.stage = 'larva'; else if (b.stage === 'larva') b.stage = 'pupa'; else { b.gone = 1; const a = this.spawn(0, b.soldier ? 'soldier' : 'worker', b.p); a.at = 'nursery'; a.t = 1.5; a.pale = 1; this.stats.born++; this.emit('born', { a }); } } } if (this.brood.some((b) => b.gone)) this.brood = this.brood.filter((b) => !b.gone);
    const riv = this.ants.filter((a) => a.col === 1 && !a.dead).length; this.rlayT -= dt; if (this.rivalAlive && this.rlayT < 0) { this.rlayT = 7; if (riv < this.rivalStrength + this.t / 40 && riv < 84) this.rivalSpawn(); }
  }
}
export { FACTION };
