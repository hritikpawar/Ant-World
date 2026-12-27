// Red wood ant (Formica rufa) sculpt: every rigid sclerite is its own part, articulated on the GPU.
import * as S from './lib/sdf.mjs';
const { smin, smax, ellipsoid, cone, clamp, smooth, mix, noise } = S;

export const PART = { THORAX: 0, HEAD: 1, MANDL: 2, MANDR: 3, SCAPEL: 4, FUNL: 5, SCAPER: 6, FUNR: 7, PETIOLE: 8, GASTER: 9, LEG: 10 }; // legs: 10+i*3 femur,tibia,tarsus ; order L1 R1 L2 R2 L3 R3

export function antRig(q) { // q = queen
  const t = q ? 1.25 : 1;
  return {
    head: [0, 0.45 * t, 0.45 * t], petiole: [0, 0.36 * t, -0.15 * t], gaster: [0, 0.40 * t, -0.29 * t],
    mand: [0.135, -0.035, 0.43], scape: [0.07, 0.105, 0.335], scapeLen: 0.44, funLen: 0.60,
    hips: [[0.125 * t, 0.24 * t, 0.34 * t], [0.125 * t, 0.215 * t, 0.12 * t], [0.12 * t, 0.225 * t, -0.05 * t]],
    seg: [[0.50, 0.43, 0.38], [0.52, 0.46, 0.42], [0.62, 0.62, 0.52]].map((a) => a.map((v) => v * (q ? 1.12 : 1))),
    feet: [[0.62, 0, 0.88], [0.90, 0, 0.12], [0.74, 0, -0.80]].map((a) => a.map((v) => v * (q ? 1.15 : 1))),
  };
}

function headSDF(x, y, z) {
  const ax = Math.abs(x);
  const w = mix(0.235, 0.178, smooth(0.1, 0.46, z)); // trapezoid
  let d = ellipsoid(x, y - 0.03, z - 0.19, w, 0.148, 0.235);
  d = smin(d, ellipsoid(ax - 0.07, y - 0.02, z - 0.11, 0.155, 0.135, 0.155), 0.06); // occipital lobes
  d = smin(d, ellipsoid(x, y - 0.005, z - 0.33, 0.165, 0.115, 0.135), 0.08);
  d = smin(d, ellipsoid(ax - 0.095, y + 0.035, z - 0.31, 0.085, 0.085, 0.13), 0.05); // genae
  d = smin(d, ellipsoid(x, y - 0.03, z - 0.425, 0.098, 0.062, 0.062), 0.035); // clypeus
  d = smin(d, ellipsoid(x, y - 0.055, z - 0.425, 0.012, 0.05, 0.055), 0.03); // clypeal carina
  d = smax(d, -(Math.hypot(ax - 0.112, (y - 0.085) * 1, z - 0.392) - 0.012), 0.03);
  d = smin(d, cone(ax, y, z, [0.052, 0.128, 0.36], [0.075, 0.150, 0.24], 0.012, 0.004), 0.022); // frontal carinae
  d = smax(d, -(Math.hypot(ax - 0.082, y - 0.137, z - 0.335) - 0.026), 0.018); // antennal socket
  d = smax(d, -(Math.hypot(x, y - 0.21, z - 0.31) - 0.055), 0.05); // frontal triangle dip
  d = smin(d, cone(x, y, z, [0, 0.0, -0.02], [0, 0.01, 0.06], 0.045, 0.06), 0.05); // neck
  for (const o of [[0, 0.165, 0.175], [0.042, 0.166, 0.13], [-0.042, 0.166, 0.13]]) d = smin(d, ellipsoid(x - o[0], y - o[1], z - o[2], 0.013, 0.012, 0.013), 0.008); // ocelli
  // mouthparts: labium block + maxillary palps
  d = smin(d, ellipsoid(x, y + 0.075, z - 0.37, 0.085, 0.045, 0.09), 0.03);
  d = Math.min(d, cone(ax, y, z, [0.05, -0.09, 0.42], [0.075, -0.15, 0.47], 0.010, 0.009), cone(ax, y, z, [0.075, -0.15, 0.47], [0.07, -0.175, 0.40], 0.009, 0.008), cone(ax, y, z, [0.07, -0.175, 0.40], [0.058, -0.172, 0.33], 0.008, 0.005));
  return d;
}
const eyeSDF = (x, y, z) => ellipsoid(x - 0.180, (y - 0.066) * 0.95 + (z - 0.165) * 0.12, z - 0.165, 0.052, 0.070, 0.086);
function mandSDF(x, y, z) { // left mandible: hinge at origin, sweeping forward and inward (-x)
  const c = (t) => [mix(0, -0.135, t * t * 0.6 + t * 0.4) + 0.03 * Math.sin(t * 3.1), -0.012 * t, 0.205 * t];
  let d = 9; let p = c(0);
  for (let i = 1; i <= 7; i++) { const q = c(i / 7); d = smin(d, cone(x, y, z, p, q, mix(0.043, 0.012, (i - 1) / 7), mix(0.043, 0.012, i / 7)), 0.012); p = q; }
  // blade: triangular plate toward inner margin
  const u = clamp(z / 0.205), cx = c(u)[0];
  const inner = mix(-0.03, -0.105, smooth(0.2, 0.6, u)) * (1 - smooth(0.72, 1.02, u));
  const plate = Math.max(Math.abs(y + 0.012 * u) - mix(0.022, 0.010, u), x - cx, (cx + inner) - x, -z + 0.03, z - 0.2);
  d = smin(d, plate, 0.02);
  for (let i = 0; i < 7; i++) { const t = 0.36 + i * 0.085, b = c(t), n = [b[0] + mix(-0.03, -0.105, smooth(0.2, 0.6, t)) * (1 - smooth(0.72, 1.02, t)), b[1], 0.205 * t]; d = smin(d, cone(x, y, z, [n[0] + 0.012, n[1], n[2]], [n[0] - 0.020 - (i % 2 ? 0 : 0.008), n[1], n[2] + 0.012], 0.011, 0.002), 0.006); }
  return d;
}
const scapeSDF = (L) => (x, y, z) => {
  const t = clamp(z / L); let d = cone(x, y - 0.02 * Math.sin(t * 3.14), z, [0, 0, 0.03], [0, 0, L], 0.0165, 0.0215);
  return Math.min(smin(d, ellipsoid(x, y, z, 0.021, 0.021, 0.021), 0.012), d);
};
const funSDF = (L) => (x, y, z) => { // pedicel + 10 flagellomeres
  let d = 9; let z0 = 0.004; const n = 11;
  for (let i = 0; i < n; i++) { const l = L * (i === 0 ? 0.115 : i === n - 1 ? 0.135 : 0.0835); const r0 = mix(0.0155, 0.0215, i / 10), r1 = r0 * (i === n - 1 ? 0.55 : 1.05); d = smin(d, cone(x, y, z, [0, 0, z0 + r0], [0, 0, z0 + l - r1 * 0.75], r0 * 0.93, r1), 0.010); z0 += l; }
  return d;
};
function thoraxSDF(q) {
  const T = q ? 1.25 : 1;
  return (X, Y, Z) => {
    const x = X / T, y = Y / T, z = Z / T, ax = Math.abs(x);
    let d = ellipsoid(x, y - 0.385, z - 0.30, q ? 0.165 : 0.138, 0.130, 0.165); // pronotum
    d = smin(d, cone(x, y, z, [0, 0.40, 0.36], [0, 0.445, 0.475], 0.085, 0.045), 0.06); // neck collar
    if (q) { d = smin(d, ellipsoid(x, y - 0.44, z - 0.18, 0.185, 0.165, 0.22), 0.05); d = smax(d, -(Math.abs(Math.hypot(ax - 0.0, z + 0.02) - 0.13) - 0.004), 0.012); d = smin(d, ellipsoid(x, y - 0.44, z + 0.03, 0.12, 0.13, 0.08), 0.025); }
    else d = smin(d, ellipsoid(x, y - 0.395, z - 0.155, 0.098, 0.118, 0.125), 0.045); // mesonotum
    d = smin(d, ellipsoid(x, y - 0.30, z - 0.14, 0.108, 0.105, 0.17), 0.05); // mesopleura
    d = smax(d, -(Math.hypot((y - 0.515), (z - 0.045) * 1.0) - 0.030), 0.05); // metanotal groove
    d = smin(d, ellipsoid(x, y - 0.345, z + 0.045, 0.088, 0.112, 0.125), 0.030); // propodeum
    d = smax(d, -(Math.abs(y - 0.33 - (z - 0.2) * 0.75) - 0.0025), 0.014) ; // pleural suture
    d = smax(d, -(Math.abs(z - 0.205 + (y - 0.40) * 0.55) - 0.003), 0.016); // promesonotal suture
    for (const s of [[0.092, 0.35, 0.072], [0.082, 0.36, -0.075]]) d = smin(d, Math.hypot(ax - s[0], y - s[1], z - s[2]) - 0.014, 0.01); // spiracles
    // coxae
    d = smin(d, cone(ax, y, z, [0.072, 0.30, 0.315], [0.120, 0.235, 0.345], 0.062, 0.034), 0.018);
    d = smin(d, cone(ax, y, z, [0.070, 0.265, 0.115], [0.120, 0.215, 0.120], 0.050, 0.032), 0.018);
    d = smin(d, cone(ax, y, z, [0.062, 0.275, -0.035], [0.115, 0.225, -0.050], 0.054, 0.034), 0.018);
    return d * T;
  };
}
const petioleSDF = (T) => (X, Y, Z) => { const x = X / T, y = Y / T, z = Z / T; let d = cone(x, y, z, [0, -0.01, 0.05], [0, 0.01, -0.12], 0.034, 0.030); d = smin(d, ellipsoid(x, y - 0.075, z + 0.045, 0.078, 0.118, 0.030), 0.03); return d * T; };
function gasterSDF(q) {
  const R = q ? [0.42, 0.40, 0.72] : [0.255, 0.235, 0.375], n = q ? 6 : 5;
  const cz = -R[2] * 0.93, edges = q ? [0.20, 0.40, 0.58, 0.75, 0.89] : [0.27, 0.51, 0.71, 0.87];
  return (x, y, z) => {
    const s = clamp((-(z - cz) / R[2] + 1) / 2), yy = y + 0.02 + 0.05 * s * s; // slight droop
    const taper = 1 - 0.16 * smooth(0.5, 1, s) - 0.08 * smooth(0.35, 0, s);
    let d = ellipsoid(x, yy, z - cz, R[0] * taper, R[1] * taper, R[2]);
    let off = 0; const wob = 0.008 * noise(x * 9, y * 9, 3);
    for (const e of edges) { const u = s - e + wob; if (u > -0.2 && u < 0.03) off += (q ? 0.020 : 0.0125) * smooth(-0.17, -0.004, u) * (1 - smooth(-0.003, 0.006, u)); }
    d -= off;
    d = smin(d, cone(x, y, z, [0, 0, 0.012], [0, 0, cz * 0.35], 0.032, 0.07), 0.05);
    d = smin(d, cone(x, yy, z, [0, -0.01, cz * 1.93], [0, -0.015, cz * 2.06], 0.045, 0.016), 0.03); // acidopore
    return d;
  };
}
const femurSDF = (L, k) => (x, y, z) => { const t = clamp(z / L); let d = cone(x, y - 0.012 * Math.sin(t * 3.14), z, [0, 0, 0.055], [0, 0, L - 0.012], 0.030 * k, 0.021 * k) - 0.010 * k * Math.exp(-(((t - 0.36) / 0.22) ** 2)); d = Math.min(d, smin(Math.hypot(x, y, z) - 0.027 * k, cone(x, y, z, [0, 0, 0], [0, -0.002, 0.045], 0.022 * k, 0.019 * k), 0.01)); return smin(d, ellipsoid(x, y, z - L + 0.008, 0.024 * k, 0.027 * k, 0.026 * k), 0.012); };
const tibiaSDF = (L, k) => (x, y, z) => { let d = cone(x, y, z, [0, 0, 0.012], [0, 0, L - 0.01], 0.0165 * k, 0.0235 * k); d = smin(d, cone(x, y, z, [0, 0, 0], [0, -0.004, 0.05], 0.019 * k, 0.017 * k), 0.012); return Math.min(d, cone(x, y, z, [0, -0.012, L - 0.012], [0.006, -0.036, L + 0.045], 0.0075 * k, 0.0025)); };
const tarsusSDF = (L, k) => (x, y, z) => {
  const s = [0, 0.50, 0.66, 0.77, 0.86, 0.965]; let d = 9;
  for (let i = 0; i < 5; i++) { const a = s[i] * L, b = s[i + 1] * L; d = Math.min(d, cone(x, y, z, [0, 0, a + 0.010], [0, 0, b - 0.011], 0.0098 * k, 0.0128 * k), cone(x, y, z, [0, 0, a], [0, 0, a + 0.02], 0.0068 * k, 0.0068 * k)); }
  const ax = Math.abs(x), c = 0.965 * L;
  d = smin(d, cone(ax, y, z, [0.003, 0, c - 0.01], [0.020 * k, 0.010, c + 0.018], 0.006, 0.0045), 0.004); d = smin(d, cone(ax, y, z, [0.020 * k, 0.010, c + 0.018], [0.025 * k, -0.012, c + 0.036], 0.0045, 0.001), 0.004);
  return smin(d, ellipsoid(x, y + 0.003, z - c - 0.008, 0.009, 0.006, 0.012), 0.004);
};

export function buildAnt(opts = {}) {
  const q = !!opts.queen, rig = antRig(q), R = S.rng(opts.seed || 7), T = q ? 1.25 : 1;
  const parts = []; // {mesh, part, mask, sdf}
  const P = (f, lo, hi, h, part, mask, w) => { const mesh = S.meshSDF(f, lo, hi, h); parts.push({ mesh, part, mask: (p, n) => mask(p, n, ao(f, p, n)), w }); return mesh; };
  const ao = (f, p, n) => { let a = 1; for (const [d, k] of [[0.015, 0.35], [0.04, 0.4], [0.09, 0.45]]) a -= k * clamp((d - f(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d)) / d); return clamp(a * 0.85 + 0.15, 0.12, 1); };
  const q1 = opts.detail || 1;
  // mask = [red, ao, rough, special] special: 0 chitin .5 membrane 1 eye
  P(headSDF, [-0.30, -0.24, -0.09], [0.30, 0.24, 0.53], 0.0062 / q1, 1, (p, n, a) => {
    const top = smooth(-0.02, 0.10, p[1]) * smooth(0.36, 0.24, p[2]); return [clamp(1 - top * 1.05 + 0.10 * noise(p[0] * 20, p[1] * 20, p[2] * 20)) * 0.92, a, 0.40, 0]; }, 1.5);
  for (const s of [1, -1]) {
    let m = S.meshSDF(eyeSDF, [0.11, -0.03, 0.05], [0.25, 0.16, 0.28], 0.005 / q1); if (s < 0) m = S.mirrorX(m); parts.push({ mesh: m, part: 1, mask: () => [0, 1, 0.12, 1], w: 1 });
    m = S.meshSDF(mandSDF, [-0.24, -0.06, -0.06], [0.08, 0.06, 0.26], 0.0042 / q1); if (s < 0) m = S.mirrorX(m);
    parts.push({ mesh: m, part: s > 0 ? 2 : 3, mask: (p) => [mix(0.75, 0.15, smooth(0.10, 0.2, p[2])), clamp(0.5 + p[2] * 3), 0.30, 0], w: 1.2 });
    P(scapeSDF(rig.scapeLen), [-0.05, -0.05, -0.04], [0.05, 0.06, rig.scapeLen + 0.04], 0.0055 / q1, s > 0 ? 4 : 6, (p, n, a) => [0.55, a, 0.42, 0], 1);
    P(funSDF(rig.funLen), [-0.04, -0.04, -0.03], [0.04, 0.04, rig.funLen + 0.04], 0.0048 / q1, s > 0 ? 5 : 7, (p, n, a) => [0.30, a, 0.62, 0], 1);
  }
  const tsdf = thoraxSDF(q);
  P(tsdf, [-0.28 * T, 0.12 * T, -0.22 * T], [0.28 * T, 0.66 * T, 0.55 * T], 0.0068 * T / q1, 0, (p, n, a) => {
    const y = p[1] / T, z = p[2] / T; const spot = smooth(0.44, 0.50, y) * (z > 0.2 ? smooth(0.17, 0.10, Math.hypot(p[0] / T * 1.1, z - 0.31)) : smooth(0.09, 0.03, Math.abs(z - 0.13)));
    const cx = smooth(0.27, 0.22, y); return [clamp(1 - (q ? smooth(0.42, 0.46, y) : spot * 0.95) - cx * 0.35 + 0.12 * noise(p[0] * 14, y * 14, z * 14)), a, 0.42, 0]; }, 1.6);
  P(petioleSDF(T), [-0.12 * T, -0.08 * T, -0.17 * T], [0.12 * T, 0.24 * T, 0.10 * T], 0.0060 * T / q1, 8, (p, n, a) => [0.8, a, 0.42, 0], 0.8);
  const gs = gasterSDF(q); const GL = q ? 1.6 : 0.85;
  const RG = q ? 0.72 : 0.375, cz = -RG * 0.93, eds = q ? [0.20, 0.40, 0.58, 0.75, 0.89] : [0.27, 0.51, 0.71, 0.87];
  P(gs, q ? [-0.5, -0.5, -GL] : [-0.3, -0.33, -GL], q ? [0.5, 0.5, 0.06] : [0.3, 0.28, 0.06], (q ? 0.0105 : 0.0068) / q1, 9, (p, n, a) => {
    const s = (-(p[2] - cz) / RG + 1) / 2; let mem = 0; for (const e of eds) mem = Math.max(mem, smooth(q ? 0.045 : 0.02, 0.004, s - e) * (s > e - 0.002 ? 1 : 0) * 0.5);
    return [0.30 * smooth(0.10, 0.0, s), a, 0.36, q ? mem : mem * 0.55]; }, 1.7);
  for (let i = 0; i < 3; i++) {
    const [a, b, c] = rig.seg[i], k = q ? 1.35 : 1.0;
    const mf = S.meshSDF(femurSDF(a, k), [-0.06, -0.06, -0.05], [0.06, 0.07, a + 0.04], 0.0062 / q1), mt = S.meshSDF(tibiaSDF(b, k), [-0.05, -0.06, -0.04], [0.05, 0.05, b + 0.07], 0.0055 / q1), ms = S.meshSDF(tarsusSDF(c, k), [-0.05, -0.04, -0.03], [0.05, 0.04, c + 0.05], 0.0046 / q1);
    for (const s of [0, 1]) {
      const id = 10 + (i * 2 + s) * 3, M = (m) => (s ? S.mirrorX(m) : m);
      parts.push({ mesh: M(mf), part: id, mask: (p) => [mix(0.62, 0.16, smooth(0, 0.16, p[2])) + 0.10 * smooth(a - 0.05, a, p[2]), 0.92, 0.40, 0], w: 1 }, { mesh: M(mt), part: id + 1, mask: (p) => [mix(0.26, 0.17, smooth(0, 0.2, p[2])), 0.95, 0.42, 0], w: 0.9 }, { mesh: M(ms), part: id + 2, mask: () => [0.34, 1, 0.55, 0], w: 1.1 });
    }
  }
  // ---- hair
  const hairs = []; const H = (mesh, part, n, fn) => { for (const h of S.scatterHair(mesh, n, R, fn)) hairs.push([...h, part]); };
  // each hair: x,y,z, dx,dy,dz(len baked), width, tone
  const mk = (p, n, flow, lift, l, w, tone, r) => { const fd = flow[0] * n[0] + flow[1] * n[1] + flow[2] * n[2]; flow = S.norm(S.add(flow, S.mul(n, -fd * 0.98))); const j = [r() - 0.5, r() - 0.5, r() - 0.5]; let d = S.norm(S.add(S.add(S.mul(n, lift), S.mul(flow, 1 - lift * 0.5)), S.mul(j, 0.45))); return [p[0], p[1], p[2], d[0] * l, d[1] * l, d[2] * l, w * 0.62, tone]; };
  const find = (id) => parts.find((p) => p.part === id).mesh, back = [0, 0, -1];
  const hs = q ? 1.2 : 1;
  H(find(9), 9, q ? 8200 : 7000, (p, n, r) => mk(p, n, back, 0.13, (0.024 + r() * 0.020) * hs, 0.0017, 0.45 + r() * 0.35, r));       // pubescence
  H(find(9), 9, q ? 300 : 230, (p, n, r) => mk(p, n, back, 1.6, (0.055 + r() * 0.055) * hs, 0.0030, 0.8 + r() * 0.2, r));             // erect setae
  H(find(0), 0, 2600, (p, n, r) => (p[1] < 0.2 * T ? null : mk(p, n, back, 0.22, 0.024 + r() * 0.022, 0.0020, 0.5 + r() * 0.35, r)));
  H(find(0), 0, 260, (p, n, r) => (n[1] < -0.1 ? null : mk(p, n, back, 1.8, 0.05 + r() * 0.055, 0.0028, 0.8 + r() * 0.2, r)));
  H(find(1), 1, 2200, (p, n, r) => mk(p, n, [0, 0, 1], 0.2, 0.018 + r() * 0.018, 0.0018, 0.5 + r() * 0.35, r));
  H(find(1), 1, 170, (p, n, r) => mk(p, n, [0, 0.2, 1], 1.5, 0.045 + r() * 0.05, 0.0026, 0.8 + r() * 0.2, r));
  H(find(8), 8, 70, (p, n, r) => mk(p, n, [0, 1, 0], 1.2, 0.035 + r() * 0.035, 0.0024, 0.8, r));
  for (const id of [2, 3]) H(find(id), id, 40, (p, n, r) => mk(p, n, [0, 0, 1], 0.9, 0.03 + r() * 0.03, 0.0022, 0.8, r));
  for (const id of [4, 6]) H(find(id), id, 120, (p, n, r) => mk(p, n, [0, 0, 1], 0.7, 0.014 + r() * 0.014, 0.0016, 0.6, r));
  for (const id of [5, 7]) H(find(id), id, 420, (p, n, r) => mk(p, n, [0, 0, 1], 0.8, 0.010 + r() * 0.010, 0.0014, 0.65, r));
  for (let i = 0; i < 6; i++) { const b = 10 + i * 3; H(find(b), b, 90, (p, n, r) => mk(p, n, [0, 0, 1], 0.7, 0.016 + r() * 0.018, 0.0018, 0.6, r)); H(find(b + 1), b + 1, 130, (p, n, r) => mk(p, n, [0, 0, 1], 0.75, 0.018 + r() * 0.02, 0.0020, 0.65, r)); H(find(b + 2), b + 2, 110, (p, n, r) => mk(p, n, [0, 0, 1], 0.8, 0.012 + r() * 0.014, 0.0017, 0.6, r)); }
  return { parts, hairs, rig };
}
