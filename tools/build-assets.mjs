import * as S from './lib/sdf.mjs';
import { pack } from './lib/pack.mjs';
import { buildAnt } from './ant.mjs';
const out = new URL('../public/assets/', import.meta.url).pathname;

export function lods(parts, targets) { // targets in triangles for the whole model
  const tot = parts.reduce((s, p) => s + p.mesh.idx.length / 3 * 0 + (p.w || 1) * Math.sqrt(p.mesh.idx.length), 0);
  return targets.map((t, li) => S.merge(parts.filter((p) => !(li >= 2 && p.skipLow)).map((p) => ({ ...p, mesh: S.simplify(p.mesh, Math.max(li > 2 ? 8 : 16, t * (p.w || 1) * Math.sqrt(p.mesh.idx.length) / tot), [0.004, 0.02, 0.08, 0.3][li] || 0.3) }))));
}
export function hairBuf(h, rand) { // shuffled so that a prefix is a uniform subset
  for (let i = h.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [h[i], h[j]] = [h[j], h[i]]; }
  const root = new Float32Array(h.length * 4), dir = new Float32Array(h.length * 4);
  h.forEach((a, i) => { root.set([a[0], a[1], a[2], a[8]], i * 4); dir.set([a[3], a[4], a[5], Math.floor(a[7] * 100) + a[6] * 100], i * 4); });
  return { root, dir };
}
const which = process.argv[2];
if (!which || which === 'ant') for (const q of [false, true]) {
  const t0 = Date.now(), a = buildAnt({ queen: q });
  const L = lods(a.parts, q ? [74000, 16000, 4000] : [62000, 10500, 2400, 560]);
  const o = {}; L.forEach((l, i) => (o['lod' + i] = l)); o.hair = hairBuf(a.hairs, S.rng(3));
  const n = pack(out + (q ? 'queen' : 'ant') + '.bin', o, { rig: a.rig });
  console.log(q ? 'queen' : 'ant', 'raw', a.parts.reduce((s, p) => s + p.mesh.idx.length / 3, 0), 'lods', L.map((l) => l.idx.length / 3), 'hair', a.hairs.length, (n / 1e6).toFixed(2) + 'MB', Date.now() - t0, 'ms');
}
if (!which || which !== 'ant') { const m = await import('./creatures.mjs').catch((e) => { if (which) throw e; }); m && (await m.build(which, out, { lods, hairBuf })); }
