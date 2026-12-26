// The physical world as one signed distance field: d>0 is air, d<0 is solid.
// Ants walk on its zero surface, whatever the orientation - ground, tunnel ceilings, stones, stems.
import { clamp, mix, smooth, noise2, noise3, smin, smax, ellipsoid, capsule } from './math.js';

export const WORLD = { half: 240, step: 0.75, play: 158, water: { x: -78, z: 66, r: 30, level: -3.4 }, tree: { x: -96, z: -112, r: 40 } };

export function rawHeight(x, z) {
  let h = noise2(x / 74 + 3.1, z / 74) * 4.6 + noise2(x / 26, z / 26 + 9) * 1.35 + noise2(x / 9.2 + 40, z / 9.2) * 0.42 + noise2(x / 3.7, z / 3.7 + 70) * 0.13;
  const c = Math.hypot(x, z); h = mix(h * 0.35, h, smooth(24, 64, c));
  const e = Math.hypot(x - 108, z + 84); h = mix(h * 0.35, h, smooth(18, 48, e));
  const w = WORLD.water, d = Math.hypot(x - w.x, (z - w.z) * 1.15) + noise2(x / 13, z / 13) * 6; h = mix(-7.2, h, smooth(w.r * 0.45, w.r * 1.45, d));
  const t = WORLD.tree, a = Math.atan2(z - t.z, x - t.x), rd = Math.hypot(x - t.x, z - t.z); h += 9 * smooth(t.r + 46, t.r, rd) * (0.65 + 0.35 * Math.cos(a * 5 + 1));
  h += smooth(150, 235, c) * 9; return h;
}
export const MOUND = { x: 0, z: 0, r: 29, h: 12.5 };
export const RIVAL = { x: 108, z: -84, r: 15, h: 3.6 };
function mound(x, z, m, grow = 1) { const r = Math.hypot(x - m.x, z - m.z) / m.r; if (r >= 1) return 0; const k = 1 - r * r; return m.h * grow * k * k * (1.0 + 0.12 * (1 - r)) + k * noise2(x / 5, z / 5) * 0.55; }

export class Field {
  constructor() {
    const { half, step } = WORLD; this.n = Math.round((2 * half) / step) + 1; this.H = new Float32Array(this.n * this.n); this.nests = []; this.cell = 8; this.hash = new Map(); this.colliders = []; this.dynamic = [];
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) { const x = -half + i * step, z = -half + j * step; this.H[j * this.n + i] = rawHeight(x, z) + mound(x, z, MOUND) + this.crater(x, z); }
  }
  crater(x, z) { const r = Math.hypot(x - RIVAL.x, z - RIVAL.z) / RIVAL.r; if (r > 1.6) return 0; const rim = Math.exp(-(((r - 0.5) / 0.26) ** 2)); return RIVAL.h * rim + noise2(x / 2.6, z / 2.6) * 0.35 * smooth(1.5, 0.6, r); }
  height(x, z) {
    const { half, step } = WORLD; const u = clamp((x + half) / step, 0, this.n - 1.001), v = clamp((z + half) / step, 0, this.n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.H, n = this.n, q = j * n + i;
    return (H[q] * (1 - a) + H[q + 1] * a) * (1 - b) + (H[q + n] * (1 - a) + H[q + n + 1] * a) * b;
  }
  addNest(n) { this.nests.push(n); n.field = this; }
  addCollider(c) { // {lo:[3],hi:[3],d(x,y,z)}
    this.colliders.push(c); c.id = this.colliders.length; const s = this.cell; for (let i = Math.floor((c.lo[0] - 2) / s); i <= Math.floor((c.hi[0] + 2) / s); i++) for (let j = Math.floor((c.lo[2] - 2) / s); j <= Math.floor((c.hi[2] + 2) / s); j++) { const k = i * 4096 + j; let l = this.hash.get(k); if (!l) this.hash.set(k, (l = [])); l.push(c); }
    return c;
  }
  // mode 0: everything; 1: skip thin stems (used by colony ants, which walk around them); 2: ground and large solid things only (camera)
  ground(x, y, z) { for (const n of this.nests) if (n.inside(x, y, z)) return n.sample(x, y, z); return (y - this.height(x, z)) * 0.93; }
  sdf(x, y, z, mode = 0) {
    let d = this.ground(x, y, z); const l = this.hash.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell));
    if (l) for (let i = 0; i < l.length; i++) { const c = l[i]; if ((mode === 1 && c.thin) || (mode === 2 && !c.big) || c.off || x < c.lo[0] - 1.5 || x > c.hi[0] + 1.5 || y < c.lo[1] - 1.5 || y > c.hi[1] + 1.5 || z < c.lo[2] - 1.5 || z > c.hi[2] + 1.5) continue; const q = c.d(x, y, z); if (q < d) d = c.k ? smin(d, q, c.k) : q; }
    return d;
  }
  grad(x, y, z, out, mode = 0, e = 0.2) { // tetrahedral 4-tap gradient
    const a = this.sdf(x + e, y - e, z - e, mode), b = this.sdf(x - e, y - e, z + e, mode), c = this.sdf(x - e, y + e, z - e, mode), d = this.sdf(x + e, y + e, z + e, mode); const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, l = Math.hypot(gx, gy, gz);
    if (l < 1e-6) { out[0] = 0; out[1] = 1; out[2] = 0; } else { out[0] = gx / l; out[1] = gy / l; out[2] = gz / l; } return out;
  }
  // pull p onto the surface; returns residual distance
  project(p, nrm, mode = 0, it = 3) { let d = 0; for (let i = 0; i < it; i++) { d = this.sdf(p[0], p[1], p[2], mode); if (Math.abs(d) < 0.012 && i) break; this.grad(p[0], p[1], p[2], nrm, mode); const s = clamp(d, -1.2, 1.2) * 0.95; p[0] -= nrm[0] * s; p[1] -= nrm[1] * s; p[2] -= nrm[2] * s; } return d; }
  inWater(x, z) { const w = WORLD.water; return Math.hypot(x - w.x, z - w.z) < w.r * 1.6 && this.height(x, z) < w.level + 0.12; }
  raycast(o, dir, max, mode = 0) { let t = 0; for (let i = 0; i < 48 && t < max; i++) { const d = this.sdf(o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t, mode); if (d < 0.05) return t; t += Math.max(0.08, d * 0.85); } return max; }
}

export class Nest {
  // tunnels: capsule chains, chambers: flattened ellipsoids; each has grow 0..1
  constructor(field, o) {
    this.name = o.name; this.h = o.cell || 0.6; this.lo = o.lo; this.dim = [0, 1, 2].map((i) => Math.round((o.hi[i] - o.lo[i]) / this.h) + 1); this.hi = this.lo.map((v, i) => v + (this.dim[i] - 1) * this.h);
    this.g = new Float32Array(this.dim[0] * this.dim[1] * this.dim[2]); this.prims = []; this.C = 16; this.cd = this.dim.map((d) => Math.ceil((d - 1) / this.C)); this.dirty = new Set(); this.field = field; this.nodes = {}; this.edges = []; field.addNest(this); this.base = null;
  }
  inside(x, y, z) { const l = this.lo, h = this.hi; return x > l[0] && x < h[0] && z > l[2] && z < h[2] && y > l[1] && y < h[1]; }
  sample(x, y, z) {
    const h = this.h, l = this.lo, [nx, ny] = this.dim, u = (x - l[0]) / h, v = (y - l[1]) / h, w = (z - l[2]) / h, i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, g = this.g, q = (k * ny + j) * nx + i, r = q + nx * ny;
    return ((g[q] * (1 - a) + g[q + 1] * a) * (1 - b) + (g[q + nx] * (1 - a) + g[q + nx + 1] * a) * b) * (1 - c) + ((g[r] * (1 - a) + g[r + 1] * a) * (1 - b) + (g[r + nx] * (1 - a) + g[r + nx + 1] * a) * b) * c;
  }
  // distance to excavated space (negative inside)
  tunnel(x, y, z, list) {
    let d = 1e3; const w = noise3(x * 0.42, y * 0.42, z * 0.42) * 0.42 + noise3(x * 1.1, y * 1.1, z * 1.1) * 0.17;
    for (const p of list) {
      if (p.grow <= 0) continue; let q;
      if (p.t === 'room') { const s = Math.max(0.12, p.grow); q = ellipsoid(x - p.c[0], y - p.c[1], z - p.c[2], p.r[0] * s, p.r[1] * s, p.r[2] * s); q = smax(q, p.c[1] - p.r[1] * 0.62 * s - y, 1.4); } // flattened floor
      else { const L = p.L * p.grow; q = 1e3; let acc = 0; for (let i = 0; i < p.pts.length - 1; i++) { const a = p.pts[i], b = p.pts[i + 1], l = p.sl[i]; if (acc >= L) break; const f = Math.min(1, (L - acc) / l); const e = [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]; q = Math.min(q, capsule(x, y, z, a, e, p.r, p.r)); acc += l; } }
      d = d > 900 ? q : smin(d, q, 1.1);
    }
    return d + w;
  }
  bake(lo, hi) {
    lo = lo || this.lo; hi = hi || this.hi; const h = this.h, l = this.lo, D = this.dim, [nx, ny, nz] = D; const a = [0, 1, 2].map((i) => clamp(Math.floor((lo[i] - l[i]) / h), 0, D[i] - 1)), b = [0, 1, 2].map((i) => clamp(Math.ceil((hi[i] - l[i]) / h), 0, D[i] - 1));
    const B = 8; // block culling of primitives
    for (let kz = a[2]; kz <= b[2]; kz += B) for (let ky = a[1]; ky <= b[1]; ky += B) for (let kx = a[0]; kx <= b[0]; kx += B) {
      const c = [l[0] + (kx + B / 2) * h, l[1] + (ky + B / 2) * h, l[2] + (kz + B / 2) * h], R = B * h * 0.9 + 3.2; const list = this.prims.filter((p) => p.grow > 0 && c[0] > p.lo[0] - R && c[0] < p.hi[0] + R && c[1] > p.lo[1] - R && c[1] < p.hi[1] + R && c[2] > p.lo[2] - R && c[2] < p.hi[2] + R);
      for (let k = kz; k <= Math.min(b[2], kz + B - 1); k++) for (let i = kx; i <= Math.min(b[0], kx + B - 1); i++) { const x = l[0] + i * h, z = l[2] + k * h, gh = this.field.height(x, z); for (let j = ky; j <= Math.min(b[1], ky + B - 1); j++) { const y = l[1] + j * h; let d = (y - gh) * 0.93; if (list.length && d < 2.5) d = smax(d, -this.tunnel(x, y, z, list), 0.9); this.g[(k * ny + j) * nx + i] = d; } }
    }
    const C = this.C; for (let k = Math.max(0, Math.floor((a[2] - 2) / C)); k <= Math.min(this.cd[2] - 1, Math.floor((b[2] + 2) / C)); k++) for (let j = Math.max(0, Math.floor((a[1] - 2) / C)); j <= Math.min(this.cd[1] - 1, Math.floor((b[1] + 2) / C)); j++) for (let i = Math.max(0, Math.floor((a[0] - 2) / C)); i <= Math.min(this.cd[0] - 1, Math.floor((b[0] + 2) / C)); i++) this.dirty.add((k * this.cd[1] + j) * this.cd[0] + i);
  }
  addRoom(name, c, r, grow = 1) { const p = { t: 'room', name, c, r, grow, lo: c.map((v, i) => v - r[i] - 1), hi: c.map((v, i) => v + r[i] + 1) }; this.prims.push(p); this.nodes[name] = { p: [c[0], c[1] - r[1] * 0.45, c[2]], room: p, links: [] }; return p; }
  addNode(name, p) { this.nodes[name] = { p, links: [] }; }
  addTunnel(a, b, mid, r = 1.9, grow = 1) {
    const A = this.nodes[a].p, Bp = this.nodes[b].p; const ctl = [A, ...mid, Bp], pts = []; // catmull-rom
    for (let i = 0; i < ctl.length - 1; i++) { const p0 = ctl[Math.max(0, i - 1)], p1 = ctl[i], p2 = ctl[i + 1], p3 = ctl[Math.min(ctl.length - 1, i + 2)]; const n = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) / 2.2)); for (let s = 0; s < n; s++) { const t = s / n, t2 = t * t, t3 = t2 * t; pts.push([0, 1, 2].map((q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t2 + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t3))); } } pts.push(Bp.slice());
    const sl = []; let L = 0; for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]); sl.push(d); L += d; }
    const p = { t: 'tube', a, b, pts, sl, L, r, grow, lo: [0, 1, 2].map((i) => Math.min(...pts.map((q) => q[i])) - r - 1), hi: [0, 1, 2].map((i) => Math.max(...pts.map((q) => q[i])) + r + 1) }; this.prims.push(p); const e = { a, b, prim: p }; this.edges.push(e); this.nodes[a].links.push([b, p, 1]); this.nodes[b].links.push([a, p, -1]); return p;
  }
  // waypoint list between nodes (only finished tunnels)
  route(from, to) {
    if (from === to) return [this.nodes[to].p]; const prev = { [from]: null }, q = [from]; while (q.length) { const n = q.shift(); if (n === to) break; for (const [m, p, dir] of this.nodes[n].links) if (!(m in prev) && p.grow >= 0.99) { prev[m] = [n, p, dir]; q.push(m); } }
    if (!(to in prev)) return null; const out = []; let n = to; while (prev[n]) { const [m, p, dir] = prev[n]; const s = dir > 0 ? p.pts.slice() : p.pts.slice().reverse(); out.unshift(...s.filter((_, i) => i % 2 === 0 || i === s.length - 1)); n = m; } return out;
  }
  nearestNode(p) { let b = null, bd = 1e9; for (const [k, n] of Object.entries(this.nodes)) { if (n.room && n.room.grow < 0.5) continue; const d = Math.hypot(n.p[0] - p[0], n.p[1] - p[1], n.p[2] - p[2]); if (d < bd) { bd = d; b = k; } } return b; }

  // surface nets for one chunk -> {pos,nrm,ao,idx} or null
  meshChunk(id) {
    const C = this.C, [cx, cy] = this.cd, ci = id % cx, cj = ((id / cx) | 0) % cy, ck = (id / (cx * cy)) | 0, [nx, ny, nz] = this.dim, g = this.g, h = this.h, l = this.lo; const i0 = ci * C, j0 = cj * C, k0 = ck * C;
    // cells i in [i0-1, i0+C)
    const S = C + 1, idx = new Int32Array(S * S * S).fill(-1), pos = [], tri = []; const G = (i, j, k) => g[(k * ny + j) * nx + i]; const v = new Float32Array(8);
    for (let k = -1; k < C; k++) for (let j = -1; j < C; j++) for (let i = -1; i < C; i++) {
      const x = i0 + i, y = j0 + j, z = k0 + k; if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) continue; let m = 0; for (let q = 0; q < 8; q++) { v[q] = G(x + (q & 1), y + ((q >> 1) & 1), z + (q >> 2)); if (v[q] < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, c = 0; for (let a = 0; a < 8; a++) for (let bit = 1; bit < 8; bit <<= 1) { const b = a | bit; if (b === a || v[a] < 0 === v[b] < 0) continue; const t = v[a] / (v[a] - v[b]); sx += (a & 1) + (bit === 1 ? t : 0); sy += ((a >> 1) & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); c++; }
      idx[((k + 1) * S + j + 1) * S + i + 1] = pos.length / 3; pos.push(l[0] + (x + sx / c) * h, l[1] + (y + sy / c) * h, l[2] + (z + sz / c) * h);
    }
    if (!pos.length) return null; const I = (i, j, k) => idx[((k + 1) * S + j + 1) * S + i + 1]; const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? tri.push(a, c, b, a, d, c) : tri.push(a, b, c, a, c, d); };
    for (let k = 0; k < C; k++) for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = i0 + i, y = j0 + j, z = k0 + k; if (x >= nx - 1 || y >= ny - 1 || z >= nz - 1) continue; const s = G(x, y, z) < 0;
      if (y > 0 && z > 0 && s !== G(x + 1, y, z) < 0) quad(I(i, j - 1, k - 1), I(i, j, k - 1), I(i, j, k), I(i, j - 1, k), !s); if (x > 0 && z > 0 && s !== G(x, y + 1, z) < 0) quad(I(i - 1, j, k - 1), I(i - 1, j, k), I(i, j, k), I(i, j, k - 1), !s); if (x > 0 && y > 0 && s !== G(x, y, z + 1) < 0) quad(I(i - 1, j - 1, k), I(i, j - 1, k), I(i, j, k), I(i - 1, j, k), !s); }
    if (!tri.length) return null; const n = pos.length / 3, nrm = new Float32Array(n * 3), ao = new Float32Array(n), e = h * 0.8; const F = (x, y, z) => (this.inside(x, y, z) ? this.sample(x, y, z) : (y - this.field.height(x, z)) * 0.93);
    for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let a = F(x + e, y, z) - F(x - e, y, z), b = F(x, y + e, z) - F(x, y - e, z), c = F(x, y, z + e) - F(x, y, z - e); const L = Math.hypot(a, b, c) || 1; a /= L; b /= L; c /= L; nrm[i * 3] = a; nrm[i * 3 + 1] = b; nrm[i * 3 + 2] = c; let o = 1; o -= 0.5 * clamp((0.8 - F(x + a * 0.8, y + b * 0.8, z + c * 0.8)) / 0.8); o -= 0.45 * clamp((2.0 - F(x + a * 2, y + b * 2, z + c * 2)) / 2); ao[i] = clamp(o + 0.12, 0.08, 1); }
    return { pos: new Float32Array(pos), nrm, ao, idx: new Uint32Array(tri) };
  }
}

// ---- collider factories
const qinv = (q, x, y, z) => { const [a, b, c, w] = [-q[0], -q[1], -q[2], q[3]]; const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
export const colEllipsoid = (p, q, r, extra = {}) => { const R = Math.max(...r); return { big: R > 1.7, lo: p.map((v) => v - R), hi: p.map((v) => v + R), d: (x, y, z) => { const l = qinv(q, x - p[0], y - p[1], z - p[2]); return ellipsoid(l[0], l[1], l[2], r[0], r[1], r[2]); }, k: 0.5, ...extra }; };
export const colCapsule = (a, b, ra, rb, extra = {}) => ({ lo: [0, 1, 2].map((i) => Math.min(a[i], b[i]) - Math.max(ra, rb)), hi: [0, 1, 2].map((i) => Math.max(a[i], b[i]) + Math.max(ra, rb)), d: (x, y, z) => capsule(x, y, z, a, b, ra, rb), k: 0.35, ...extra });
export const colChain = (pts, r0, r1, extra = {}) => { const n = pts.length - 1, R = Math.max(r0, r1); return { lo: [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])) - R), hi: [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + R), d: (x, y, z) => { let d = 1e3; for (let i = 0; i < n; i++) d = Math.min(d, capsule(x, y, z, pts[i], pts[i + 1], mix(r0, r1, i / n), mix(r0, r1, (i + 1) / n))); return d; }, k: 0.35, ...extra }; };
// curved leaf sheet: surf(u,v)->y in local space, inside(u,v)->signed distance to outline (positive inside)
export const colLeaf = (p, q, s, surf, inside, extra = {}) => { const R = s * 0.62; return { lo: p.map((v) => v - R), hi: p.map((v) => v + R), d: (x, y, z) => { const l = qinv(q, x - p[0], y - p[1], z - p[2]); const u = l[0] / s + 0.5, v = l[2] / s; const e = -inside(u, v) * s, h = (Math.abs(l[1] - surf(clamp(u, 0, 1), clamp(v, -0.3, 0.3)) * s) - 0.10) * 0.8; return e > 0 ? Math.hypot(e, Math.max(h, 0)) : h; }, k: 0.15, leaf: 1, ...extra }; };
export { qinv };
