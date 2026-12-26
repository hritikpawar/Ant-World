// Signed-distance-field sculpting toolkit + surface-nets mesher used to build every creature.
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;

export const V = (x, y, z) => [x, y, z];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

export function ellipsoid(px, py, pz, rx, ry, rz) {
  const k0 = Math.hypot(px / rx, py / ry, pz / rz);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
export function cone(px, py, pz, a, b, ra, rb) { // tapered capsule
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz));
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - (ra + (rb - ra) * h);
}
export function rotX(p, c, s) { return [p[0], c * p[1] - s * p[2], s * p[1] + c * p[2]]; }

// hash / value noise
export function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; }
export function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const h = (a, b, c) => hash3(ix + a, iy + b, iz + c);
  return mix(mix(mix(h(0,0,0), h(1,0,0), fx), mix(h(0,1,0), h(1,1,0), fx), fy), mix(mix(h(0,0,1), h(1,0,1), fx), mix(h(0,1,1), h(1,1,1), fx), fy), fz) * 2 - 1;
}
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Mesh f over box [lo,hi] with cell size h. Sparse block evaluation.
export function meshSDF(f, lo, hi, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1);
  const [nx, ny, nz] = n; const g = new Float32Array(nx * ny * nz).fill(1e3);
  const B = 6, diag = B * h * 0.95;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const c = f(lo[0] + (bx + B / 2) * h, lo[1] + (by + B / 2) * h, lo[2] + (bz + B / 2) * h);
    if (Math.abs(c) > diag * 1.35 + h) { // skip far blocks, keep sign
      for (let z = bz; z < Math.min(nz, bz + B); z++) for (let y = by; y < Math.min(ny, by + B); y++) g.fill(c, z * ny * nx + y * nx + bx, z * ny * nx + y * nx + Math.min(nx, bx + B));
      continue;
    }
    for (let z = bz; z < Math.min(nz, bz + B); z++) for (let y = by; y < Math.min(ny, by + B); y++) for (let x = bx; x < Math.min(nx, bx + B); x++)
      g[z * ny * nx + y * nx + x] = f(lo[0] + x * h, lo[1] + y * h, lo[2] + z * h);
  }
  const idx = new Int32Array(nx * ny * nz).fill(-1); const pos = [], tri = [];
  const G = (x, y, z) => g[z * ny * nx + y * nx + x];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let m = 0; const v = [];
    for (let i = 0; i < 8; i++) { const d = G(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2)); v.push(d); if (d < 0) m |= 1 << i; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) { const b = a | bit; if (b === a) continue; if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += (a & 1) + (bit === 1 ? t : 0); sy += ((a >> 1) & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); c++; }
    idx[z * ny * nx + y * nx + x] = pos.length / 3;
    pos.push(lo[0] + (x + sx / c) * h, lo[1] + (y + sy / c) * h, lo[2] + (z + sz / c) * h);
  }
  const I = (x, y, z) => idx[z * ny * nx + y * nx + x];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = G(x, y, z) < 0;
    if (s !== G(x + 1, y, z) < 0) quad(I(x, y - 1, z - 1), I(x, y, z - 1), I(x, y, z), I(x, y - 1, z), !s);
    if (s !== G(x, y + 1, z) < 0) quad(I(x - 1, y, z - 1), I(x - 1, y, z), I(x, y, z), I(x, y, z - 1), !s);
    if (s !== G(x, y, z + 1) < 0) quad(I(x - 1, y - 1, z), I(x, y - 1, z), I(x, y, z), I(x - 1, y, z), !s);
  }
  const P = new Float32Array(pos), N = new Float32Array(pos.length), e = h * 0.35;
  for (let i = 0; i < P.length; i += 3) {
    let gx, gy, gz;
    for (let k = 0; k < 3; k++) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      if (k < 2) { const d = clamp(f(x, y, z), -h, h) * 0.9; P[i] -= gx * d; P[i + 1] -= gy * d; P[i + 2] -= gz * d; }
    }
    N[i] = gx; N[i + 1] = gy; N[i + 2] = gz;
  }
  return { pos: P, nrm: N, idx: new Uint32Array(tri) };
}

export function simplify(m, targetTris, err = 0.02) {
  if (m.idx.length / 3 <= targetTris) return m;
  const [ni] = MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, m.nrm, 3, [0.5, 0.5, 0.5], null, Math.floor(targetTris) * 3, err, []);
  return compact(m, ni);
}
export function compact(m, ni) {
  const map = new Int32Array(m.pos.length / 3).fill(-1), P = [], N = [], I = new Uint32Array(ni.length); let c = 0;
  for (let i = 0; i < ni.length; i++) { const v = ni[i]; if (map[v] < 0) { map[v] = c++; P.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); N.push(m.nrm[v * 3], m.nrm[v * 3 + 1], m.nrm[v * 3 + 2]); } I[i] = map[v]; }
  return { pos: new Float32Array(P), nrm: new Float32Array(N), idx: I };
}
export function mirrorX(m) { const p = m.pos.slice(), n = m.nrm.slice(), t = m.idx.slice(); for (let i = 0; i < p.length; i += 3) { p[i] = -p[i]; n[i] = -n[i]; } for (let i = 0; i < t.length; i += 3) { const a = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = a; } return { pos: p, nrm: n, idx: t }; }

// Pack list of {mesh, part, mask(p,n)->[red,ao,rough,special]} into one buffer object.
export function merge(parts) {
  let nv = 0, ni = 0; for (const p of parts) { nv += p.mesh.pos.length / 3; ni += p.mesh.idx.length; }
  const pos = new Float32Array(nv * 3), nrm = new Int16Array(nv * 4), msk = new Uint8Array(nv * 4), idx = new Uint32Array(ni); let v = 0, k = 0;
  for (const p of parts) {
    const c = p.mesh.pos.length / 3; pos.set(p.mesh.pos, v * 3);
    for (let i = 0; i < c; i++) {
      const P = [p.mesh.pos[i * 3], p.mesh.pos[i * 3 + 1], p.mesh.pos[i * 3 + 2]], N = [p.mesh.nrm[i * 3], p.mesh.nrm[i * 3 + 1], p.mesh.nrm[i * 3 + 2]];
      const w = v + i; nrm[w * 4] = N[0] * 32767; nrm[w * 4 + 1] = N[1] * 32767; nrm[w * 4 + 2] = N[2] * 32767; nrm[w * 4 + 3] = p.part;
      const q = p.mask(P, N); for (let j = 0; j < 4; j++) msk[w * 4 + j] = clamp(q[j]) * 255;
    }
    for (let i = 0; i < p.mesh.idx.length; i++) idx[k + i] = p.mesh.idx[i] + v;
    v += c; k += p.mesh.idx.length;
  }
  return { pos, nrm, msk, idx };
}

// Scatter hair roots over a mesh; returns root,dir*length,width,part arrays
export function scatterHair(mesh, count, rand, fn) {
  const areas = []; let tot = 0; const { pos, nrm, idx } = mesh;
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3; const A = [pos[a], pos[a + 1], pos[a + 2]], u = sub([pos[b], pos[b + 1], pos[b + 2]], A), w = sub([pos[c], pos[c + 1], pos[c + 2]], A); tot += len(cross(u, w)); areas.push(tot); }
  const out = [];
  for (let k = 0; k < count; k++) {
    const r = rand() * tot; let lo = 0, hi = areas.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (areas[m] < r) lo = m + 1; else hi = m; }
    let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v; const t = lo * 3; const q = [0, 0, 0], n = [0, 0, 0];
    for (const [i, s] of [[idx[t], w], [idx[t + 1], u], [idx[t + 2], v]]) for (let j = 0; j < 3; j++) { q[j] += pos[i * 3 + j] * s; n[j] += nrm[i * 3 + j] * s; }
    const h = fn(q, norm(n), rand); if (h) out.push(h);
  }
  return out;
}
