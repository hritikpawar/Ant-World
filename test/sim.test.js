import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld } from '../src/world/layout.js'; import { Sim, CHAMBERS } from '../src/sim/colony.js';
const mk = () => { const W = buildWorld(); W.home.bake(); W.rival.bake(); const S = new Sim(W); S.populate(); return S; };
const run = (S, s, f) => { const dt = 1 / 30; for (let i = 0; i < s / dt; i++) { S.tick(dt); f && f(S); S.fx.length = 0; } };
test('the colony feeds itself, grows and digs out every chamber', () => {
  const S = mk(); S.focus = [0, 2, 10]; S.lodR = 45; const t0 = Date.now(); let max = 0; const log = []; run(S, 150); log.push(`150s pop ${S.pop} food ${S.food | 0} brood ${S.brood.length} born ${S.stats.born}`); assert.ok(S.stats.food > 20, 'food income ' + S.stats.food); assert.ok(S.stats.born > 3);
  for (const id of Object.keys(CHAMBERS)) { S.food += 100; assert.equal(S.order(id), null, id); const t = S.t; run(S, 200); log.push(`${id} ${S.built.has(id) ? 'built' : 'NOT BUILT'} by ${(S.t - t) | 0}s pop ${S.pop} food ${S.food | 0}`); assert.ok(S.built.has(id), log.join('\n')); }
  console.log(log.join('\n')); console.log('ms per tick', (Date.now() - t0) / (S.t * 30), 'mound', S.mound);
  const lost = S.ants.filter((a) => !a.dead && a.p.some((v) => !Number.isFinite(v))); assert.equal(lost.length, 0);
  let off = 0; for (const a of S.ants) if (!a.dead && Math.abs(S.F.sdf(...a.p, 1)) > 1.3) off++; console.log('off surface', off, '/', S.ants.length); assert.ok(off < S.ants.length * 0.12);
});
test('a raid is fought and resolved; the rival queen can fall', () => { const S = mk(); S.focus = [0, 2, 20]; for (let i = 0; i < 22; i++) S.spawn(0, 'soldier', S.spot(S.w.home, 'hall')); S.raid(12); run(S, 150); console.log('raid', S.raidOn, 'kills', S.stats.kills, 'lost', S.stats.lost); assert.ok(S.stats.kills > 4); S.damage(S.rqueen, 1e4, S.ants[1]); run(S, 1); assert.ok(!S.rivalAlive); });

test('a full colony can still raise soldiers once the barracks is dug', () => { const S = mk(); S.focus = [0, 2, 20]; for (let i = 0; i < 40; i++) S.spawn(0, 'worker', S.spot(S.w.home, 'hall')); S.food = 100; assert.equal(S.order('barracks'), null); const s = S.sites.barracks; S.dig(s, s.work); S.tick(1 / 30); assert.ok(S.built.has('barracks')); S.cap = 50; S.food = 110; run(S, 110); assert.ok(S.soldiers >= 4, 'soldiers ' + S.soldiers); });
