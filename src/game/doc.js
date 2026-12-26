// A tireless camera operator: finds something worth filming, frames it at macro distance, cuts, repeats.
import { clamp, mix, dist3 } from '../world/math.js';
import { ENTRANCE, POI } from '../world/layout.js';
import { FACTS } from './story.js';
export class Doc {
  constructor(g) { this.g = g; this.i = Math.floor(Math.random() * 3); this.s = null; this.fade = 0; }
  shots() {
    const S = this.g.sim, F = S.F, R = Math.random, pick = (l) => l[(R() * l.length) | 0], at = (x, z, y = 1) => ({ p: [x, F.height(x, z) + y, z], f: [0, 0, 1], v: 0 }); const out = (a) => a.col === 0 && !a.dead && !a.player && !S.under(a.p);
    return [
      () => { const a = pick(S.ants.filter((q) => out(q) && q.st === 'haul')); return a && { e: a, d: 5.5, el: 0.20, az: 0.7 + R(), sp: 0.05, cap: 'A forager brings her find home. Her sisters will follow the scent she leaves.' }; },
      () => ({ e: at(ENTRANCE.x, ENTRANCE.z + 5), d: 24, el: 0.30, az: -0.5 + R() * 0.8, sp: 0.03, cap: 'The mound: thousands of needles, carried here one at a time.' }),
      () => { const a = pick(S.ants.filter((q) => out(q) && q.v > 3)); return a && { e: a, d: 4.2, el: 0.12, az: 2.5, sp: 0.02, cap: pick(FACTS) }; },
      () => { const a = pick(S.aphids); return a && { e: { p: a.p, f: a.n, v: 0 }, d: 6, el: 0.05, az: 0.35, sp: 0.05, cap: 'Aphids turn sap into honeydew. The ants keep them like cattle.' }; },
      () => ({ e: S.queen, d: 7, el: 0.38, az: 0.7, sp: 0.06, cap: 'The queen. Every ant in this nest is her daughter.' }),
      () => { const b = S.beasts.find((q) => q.kind === 'spider' && !q.dead); return b && { e: b, d: 17, el: 0.16, az: 0.35, sp: 0.03, cap: 'A wolf spider waits. She feels footsteps through the ground.' }; },
      () => { const b = pick(S.brood); return b && { e: { p: b.p, f: [0, 0, 1], v: 0 }, d: 6, el: 0.55, az: R() * 6, sp: 0.05, cap: 'In the nursery, eggs, larvae and cocoons are sorted by age.' }; },
      () => { const b = S.beasts.find((q) => q.kind === 'ladybird' && !q.dead); return b && { e: b, d: 9, el: 0.22, az: 0.8, sp: 0.05, cap: 'To an aphid, nothing in the meadow is more dangerous than a ladybird.' }; },
      () => ({ e: at(POI.berries.x, POI.berries.z, 1.5), d: 15, el: 0.2, az: R() * 6, sp: 0.04, cap: 'Wild strawberry: one fruit can feed hundreds of workers.' }),
      () => { const a = pick(S.ants.filter((q) => q.col === 1 && !q.dead && !S.under(q.p))); return a && { e: a, d: 5, el: 0.22, az: 0.7, sp: 0.05, cap: 'The black ants. Their crater lies only a few steps to the east.' }; },
      () => { const a = pick(S.ants.filter((q) => q.target && !q.dead && q.v === 0)); return a && { e: a, d: 5, el: 0.3, az: 0.9, sp: 0.12, cap: 'No quarter is asked. Ant wars are among the largest battles in nature.' }; },
    ];
  }
  next() { const L = this.shots(); for (let k = 0; k < L.length; k++) { const s = L[this.i++ % L.length](); if (s) { s.t = 0; s.len = 9 + Math.random() * 2; s.a = s.az; const f = s.e.f; s.yaw = Math.atan2(f[0], f[2]); s.up = this.g.sim.under(s.e.p); s.c = null; this.s = s; this.cd = null; if (this.sub) this.g.ui.caption(s.cap, 6.5); return; } } }
  update(dt, cam) {
    if (!this.s || this.s.t > this.s.len) this.next(); const s = this.s, g = this.g, F = g.sim.F, e = s.e; s.t += dt; const y = Math.atan2(e.f[0], e.f[2]); if (e.v > 0.5) { let d = y - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); s.yaw += d * Math.min(1, dt * 0.6); } s.a += s.sp * dt;
    if (!s.c) s.c = e.p.slice(); for (let i = 0; i < 3; i++) s.c[i] = mix(s.c[i], e.p[i] + (i === 1 ? 0.5 : 0), 1 - Math.exp(-dt * 6)); if (dist3(s.c, e.p) > 10) s.t = 99; const D = s.d * (1.12 - 0.02 * s.t), a = s.yaw + s.a, ce = Math.cos(s.el), dir = [Math.sin(a) * ce, Math.sin(s.el), Math.cos(a) * ce]; let r = D, t = 0.4; for (let i = 0; i < 30 && t < D; i++) { const q = F.ground(s.c[0] + dir[0] * t, s.c[1] + dir[1] * t, s.c[2] + dir[2] * t); if (q < 0.3) { r = Math.max(1.4, t - 0.2); break; } t += Math.max(0.12, q * 0.7); } this.cd = this.cd == null ? r : mix(this.cd, r, 1 - Math.exp(-dt * 3));
    cam.up.set(0, 1, 0); cam.position.set(s.c[0] + dir[0] * this.cd, s.c[1] + dir[1] * this.cd, s.c[2] + dir[2] * this.cd); const w = 0.05; cam.position.x += Math.sin(s.t * 0.9) * w; cam.position.y += Math.sin(s.t * 1.3) * w * 0.7; cam.lookAt(s.c[0], s.c[1], s.c[2]); if (Math.abs(cam.fov - 40) > 0.1) { cam.fov = 40; cam.updateProjectionMatrix(); } this.focus = this.cd; this.fade = Math.min(clamp(s.t / 0.5), clamp((s.len - s.t) / 0.5)); this.see = s.c;
  }
}
