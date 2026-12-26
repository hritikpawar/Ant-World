// Chapters must always point somewhere reachable and be completable in order.
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld } from '../src/world/layout.js'; import { Sim } from '../src/sim/colony.js'; import { STORY } from '../src/game/story.js';
const mk = () => { const W = buildWorld(); W.home.bake(); W.rival.bake(); const sim = new Sim(W); sim.populate(); const a = sim.spawn(0, 'worker', W.home.nodes.nursery.floor); a.player = true; sim.player = a; const g = { sim, flags: {}, pl: { a }, followers: 0, digSpot: (s) => sim.front(s) }; return g; };
test('every chapter leads along a route the player can walk', () => {
  const g = mk(), S = g.sim; for (const c of STORY) { c.start?.(g); if (c.id === 'dig') S.order('granary'); if (c.id === 'barracks') { S.built.add('hall'); S.order('barracks'); } const t = c.to(g); if (!t) continue; for (const p of [S.w.home.nodes.nursery.floor, [9, S.F.height(9, 40), 40]]) { const d = { p: p.slice(), lat: 0 }; assert.ok(S.plan(d, t), `${c.id} is reachable`); const e = d.path[d.path.length - 1]; assert.ok(e.every(Number.isFinite), c.id); } }
});
test('nothing hangs in the air over a nest mouth', () => { const { sim } = mk(), N = sim.w.L.crumbs; let bad = 0; for (let i = 0; i < N.length; i += 8) if (sim.F.ground(N[i], N[i + 1] - 0.3, N[i + 2]) > 0.9) bad++; assert.ok(bad < 6, `${bad} floating crumbs`); });
test('the player ant is never steered by the colony and keeps her job slot free', () => { const g = mk(), S = g.sim, p = g.pl.a.p.slice(); for (let i = 0; i < 300; i++) S.tick(1 / 30); assert.deepEqual(g.pl.a.p, p); assert.equal(g.pl.a.job, null); });
