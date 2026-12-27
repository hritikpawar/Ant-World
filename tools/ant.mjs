// Red wood ant (Formica rufa) sculpt: every rigid sclerite is its own part, articulated on the GPU.
import * as S from './lib/sdf.mjs';
const { smin, smax, ellipsoid, cone, clamp, smooth, mix, noise } = S;

export const PART = { THORAX: 0, HEAD: 1, MANDL: 2, MANDR: 3, SCAPEL: 4, FUNL: 5, SCAPER: 6, FUNR: 7, PETIOLE: 8, GASTER: 9, LEG: 10 }; // legs: 10+i*3 femur,tibia,tarsus ; order L1 R1 L2 R2 L3 R3

export function antRig(q) { // q = queen
  const t = q ? 1.25 : 1;
  return {
    head: [0, 0.45 * t, 0.45 * t], petiole: [0, 0.36 * t, -0.15 * t], gaster: [0, 0.40 * t, -0.29 * t],
    mand: [0.135, -0.035, 0.43], scape: [0.076, 0.126, 0.346], eye: [0.180, 0.066, 0.165], eyeR: [0.052, 0.072, 0.086], scapeLen: 0.44, funLen: 0.60,
    hips: [[0.125 * t, 0.24 * t, 0.34 * t], [0.125 * t, 0.215 * t, 0.12 * t], [0.12 * t, 0.225 * t, -0.05 * t]],
    seg: [[0.50, 0.43, 0.38], [0.52, 0.46, 0.42], [0.62, 0.62, 0.52]].map((a) => a.map((v) => v * (q ? 1.12 : 1))),
    feet: [[0.62, 0, 0.88], [0.90, 0, 0.12], [0.74, 0, -0.80]].map((a) => a.map((v) => v * (q ? 1.15 : 1))),
  };
}

// a chain of tapered capsules: pts = [x, y, z, radius]
const chain = (x, y, z, pts, k = 0.02) => { let d = 9; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; d = smin(d, cone(x, y, z, a, b, a[3], b[3]), k); } return d; };
// one smooth limb along z whose radius and bow follow the points without bulging between them
const tube = (x, y, z, pts) => {
  const n = pts.length, zc = clamp(z, pts[0][2], pts[n - 1][2]); let i = 0; while (i < n - 2 && zc > pts[i + 1][2]) i++;
  const g = (k, j) => (pts[Math.min(n - 1, j + 1)][k] - pts[Math.max(0, j - 1)][k]) / (pts[Math.min(n - 1, j + 1)][2] - pts[Math.max(0, j - 1)][2]);
  const a = pts[i], b = pts[i + 1], h = b[2] - a[2], t = (zc - a[2]) / h, t2 = t * t, t3 = t2 * t, H = (k) => a[k] * (2 * t3 - 3 * t2 + 1) + g(k, i) * h * (t3 - 2 * t2 + t) + b[k] * (3 * t2 - 2 * t3) + g(k, i + 1) * h * (t3 - t2);
  return (Math.hypot(x - H(0), y - H(1), z - zc) - H(3)) * 0.96;
};
// engraved line where g = 0
const cut = (g, w, depth, m = 1) => (m <= 0 ? 0 : depth * m * Math.exp(-(g / w) * (g / w)));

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
  { // antennal socket: a shallow cup with a raised rim, just big enough for the ball of the scape
    const sx = ax - 0.077, sy = y - 0.134, sz = z - 0.348, h = sx * 0.28 + sy * 0.84 + sz * 0.46, r = Math.sqrt(Math.max(0, sx * sx + sy * sy + sz * sz - h * h));
    d = smin(d, Math.hypot(r - 0.0275, h * 0.9) - 0.0065, 0.012); d = smax(d, -(Math.hypot(sx, sy, sz) - 0.0235), 0.006);
  }
  d = smax(d, -(Math.hypot(x, y - 0.21, z - 0.31) - 0.055), 0.05); // frontal triangle dip
  d = smin(d, cone(x, y, z, [0, 0.0, -0.02], [0, 0.01, 0.06], 0.045, 0.06), 0.05); // neck
  d += cut(z - 0.374 - (ax / 0.11) ** 4 * 0.050, 0.0060, 0.0034, smooth(-0.03, 0.02, y) * smooth(0.125, 0.10, ax)); // clypeal suture
  d += cut(x, 0.0055, 0.0032, smooth(0.09, 0.12, y) * smooth(0.13, 0.17, z) * smooth(0.37, 0.34, z)); // frontal line
  d += cut(eyeSDF(ax, y, z), 0.009, 0.0075); // orbit
  d += cut(ax - 0.045 - (z - 0.2) * 0.12, 0.007, 0.005, smooth(-0.04, -0.08, y)); // gular sutures
  for (const o of [[0, 0.165, 0.175], [0.042, 0.166, 0.13], [-0.042, 0.166, 0.13]]) d = smin(d, ellipsoid(x - o[0], y - o[1], z - o[2], 0.013, 0.012, 0.013), 0.008); // ocelli
  // mouthparts: labium block + maxillary palps
  d = smin(d, ellipsoid(x, y + 0.075, z - 0.37, 0.085, 0.045, 0.09), 0.03);
  d = Math.min(d, cone(ax, y, z, [0.05, -0.09, 0.42], [0.075, -0.15, 0.47], 0.010, 0.009), cone(ax, y, z, [0.075, -0.15, 0.47], [0.07, -0.175, 0.40], 0.009, 0.008), cone(ax, y, z, [0.07, -0.175, 0.40], [0.058, -0.172, 0.33], 0.008, 0.005));
  return d;
}
const eyeSDF = (x, y, z) => ellipsoid(x - 0.180, y - 0.066, z - 0.165, 0.052, 0.072, 0.086);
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
const scapeSDF = (L) => (x, y, z) => { // ball, thin neck, then a gently bowed club
  const pt = (t, r) => [0, 0.018 * Math.sin(t * 3.14) * (1 - t * 0.3), t * L, r];
  const d = tube(x, y, z, [pt(0.05, 0.0105), pt(0.11, 0.0120), pt(0.22, 0.0150), pt(0.45, 0.0168), pt(0.75, 0.0196), pt(0.95, 0.0212), pt(1, 0.0175)]);
  return smin(d, ellipsoid(x, y, z, 0.0205, 0.0205, 0.0195), 0.006);
};
const funSDF = (L) => (x, y, z) => { // pedicel + 10 flagellomeres
  let d = 9; let z0 = 0.004; const n = 11;
  for (let i = 0; i < n; i++) { const l = L * (i === 0 ? 0.115 : i === n - 1 ? 0.135 : 0.0835); const r0 = mix(0.0155, 0.0215, i / 10), r1 = r0 * (i === n - 1 ? 0.55 : 1.05); d = smin(d, cone(x, y, z, [0, 0, z0 + r0], [0, 0, z0 + l - r1 * 0.75], r0 * 0.93, r1), 0.010); z0 += l; }
  return d;
};
function thoraxSDF(q) {
  const T = q ? 1.25 : 1;
  return (X, Y, Z) => {
    const x = X / T, y = Y / T, z = Z / T, ax = Math.abs(x), side = smooth(0.03, 0.06, ax);
    let d = ellipsoid(x, y - 0.385, z - 0.30, q ? 0.165 : 0.138, 0.130, 0.165); // pronotum
    d = smin(d, cone(x, y, z, [0, 0.40, 0.36], [0, 0.445, 0.475], 0.085, 0.045), 0.05); // neck collar
    if (q) { d = smin(d, ellipsoid(x, y - 0.44, z - 0.18, 0.185, 0.165, 0.22), 0.05); d = smin(d, ellipsoid(x, y - 0.44, z + 0.03, 0.12, 0.13, 0.08), 0.025); }
    else d = smin(d, ellipsoid(x, y - 0.398, z - 0.150, 0.097, 0.118, 0.112), 0.022); // mesonotum
    d = smin(d, ellipsoid(x, y - 0.30, z - 0.14, 0.112, 0.108, 0.135), 0.028); // mesopleura
    d = smax(d, -(Math.hypot((y - 0.515), (z - 0.045) * 1.0) - 0.032), 0.035); // metanotal groove
    d = smin(d, ellipsoid(x, y - 0.345, z + 0.050, 0.090, 0.114, 0.118), 0.020); // propodeum
    d = smin(d, ellipsoid(ax - 0.066, y - 0.262, z + 0.055, 0.034, 0.036, 0.075), 0.018); // metapleural gland bulla
    // seams between the plates
    d += cut(z - 0.215 + (y - 0.40) * 0.62, 0.0085, 0.013, smooth(0.27, 0.32, y)); // promesonotal
    d += cut(y - 0.392 - (z - 0.14) * 0.30, 0.0075, 0.009, side * smooth(0.035, 0.06, z) * smooth(0.235, 0.205, z)); // mesonotum over mesopleuron
    d += cut(z - 0.036 - (y - 0.3) * 0.16, 0.0080, 0.012, side * smooth(0.465, 0.43, y)); // meso over metapleuron
    d += cut(z - 0.064, 0.0055, 0.006, smooth(0.40, 0.43, y)) + cut(z - 0.022, 0.0055, 0.007, smooth(0.40, 0.43, y)); // metanotum
    d += cut(y - 0.268 - (z - 0.14) * 0.42, 0.0060, 0.005, side * smooth(0.05, 0.08, z) * smooth(0.24, 0.21, z)); // oblique mesopleural furrow
    d += cut(y - 0.300 + (z + 0.05) * 0.25, 0.0065, 0.006, side * smooth(0.02, 0.0, z)); // propodeum over metapleuron
    d += cut(z - 0.415 + (y - 0.42) * 0.5, 0.0070, 0.008); // collar
    if (q) d += cut(ax - 0.095, 0.007, 0.006, smooth(0.5, 0.54, y) * smooth(0.0, 0.04, z)) + cut(z + 0.0, 0.007, 0.010, smooth(0.42, 0.46, y)); // wing scars, scutellum
    for (const s of [[0.090, 0.408, 0.044], [0.083, 0.362, -0.072]]) { const r = Math.hypot(ax - s[0], y - s[1], z - s[2]); d = smin(d, r - 0.0125, 0.008) + 0.010 * Math.exp(-((Math.hypot(y - s[1], z - s[2]) / 0.0048) ** 2)) * side; } // spiracles
    // coxae: free cones sitting in their own sockets
    const c = Math.min(chain(ax, y, z, [[0.066, 0.318, 0.312, 0.050], [0.090, 0.280, 0.328, 0.056], [0.112, 0.250, 0.342, 0.036], [0.122, 0.236, 0.348, 0.024]], 0.02), chain(ax, y, z, [[0.066, 0.272, 0.112, 0.044], [0.092, 0.240, 0.117, 0.046], [0.114, 0.219, 0.121, 0.032], [0.123, 0.212, 0.122, 0.023]], 0.02), chain(ax, y, z, [[0.058, 0.285, -0.028, 0.046], [0.086, 0.250, -0.040, 0.050], [0.109, 0.231, -0.049, 0.033], [0.118, 0.224, -0.052, 0.024]], 0.02));
    return Math.min(smax(d, -(c - 0.0055), 0.012), c) * T;
  };
}
const petioleSDF = (T) => (X, Y, Z) => { // peduncle carrying an upright scale with a thin, faintly notched crest
  const x = X / T, y = Y / T, z = Z / T, u = clamp((y + 0.03) / 0.19), e = ellipsoid(x, y - 0.068 + 0.010 * Math.exp(-((x / 0.028) ** 2)) * smooth(0.10, 0.145, y), 0, mix(0.052, 0.080, smooth(0, 0.6, u)), 0.094, 1);
  const sc = smax(e, Math.abs(z + 0.045 - 0.016 * u) - mix(0.036, 0.0065, smooth(0.05, 1, u)), 0.014);
  let d = cone(x, y, z, [0, -0.01, 0.05], [0, 0.01, -0.12], 0.033, 0.029); d = smin(d, sc, 0.022); d += cut(z - 0.030, 0.006, 0.006); return d * T;
};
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
// Legs. local z runs down the limb, +y is the outer side of the bend; limbs are flattened sideways.
const femurSDF = (L, k) => (X, Y, z) => {
  const x = (X / k) * 1.20, y = Y / k, w = (t, r) => [0, 0.013 * Math.sin(Math.min(1, Math.max(0, t)) * 3.14), t * L, r];
  let d = tube(x, y, z, [w(0.135, 0.0140), w(0.20, 0.0225), w(0.32, 0.0290), w(0.46, 0.0285), w(0.64, 0.0225), w(0.82, 0.0172), w(0.95, 0.0165)]);
  d = smin(d, ellipsoid(Math.abs(x) - 0.0105, y - 0.001, z - L + 0.004, 0.0088, 0.0185, 0.024), 0.008); // condyles either side of the knee
  d = smax(d, -(Math.hypot(y + 0.014, z - L - 0.012) - 0.013), 0.006);
  const tr = chain(x, y, z, [[0, 0, -0.004, 0.0225], [0, 0.001, 0.022, 0.0215], [0, 0.002, 0.046, 0.0165]], 0.014); // trochanter
  return Math.min(smax(d, -(tr - 0.004), 0.006), tr) * k * 0.88;
};
const tibiaSDF = (L, k, fore) => (X, Y, z) => {
  const x = (X / k) * 1.14, y = Y / k, w = (t, r, o = 0) => [0, o - 0.006 * Math.sin(t * 3.14), t * L, r];
  let d = tube(x, y, z, [w(0, 0.0145), w(0.05, 0.0118, 0.003), w(0.12, 0.0150, 0.004), w(0.30, 0.0185, 0.002), w(0.60, 0.0205), w(0.88, 0.0212), w(0.975, 0.0185)]);
  d += cut(z - 0.965 * L, 0.004, 0.003);
  const e = L * 0.965; // antenna comb on the fore leg, a plain spur on the others
  const sp = fore ? chain(X / k, y, z, [[0, -0.014, e, 0.0075], [0.002, -0.034, e + 0.022, 0.0062], [0.002, -0.036, e + 0.050, 0.0046], [0.001, -0.024, e + 0.074, 0.0016]], 0.006) : cone(X / k, y, z, [0, -0.013, e], [0.004, -0.031, e + 0.052], 0.0058, 0.0014);
  return Math.min(d, sp) * k * 0.90;
};
const tarsusSDF = (L, k) => (x, y, z) => {
  const s = [0, 0.50, 0.66, 0.775, 0.865, 0.965]; let d = 9;
  for (let i = 0; i < 5; i++) { const a = s[i] * L, b = s[i + 1] * L; d = Math.min(d, chain(x, y, z, [[0, 0, a + 0.006, 0.0062 * k], [0, 0, a + (b - a) * 0.35, 0.0088 * k], [0, 0, b - 0.012, 0.0118 * k]], 0.008), cone(x, y, z, [0, 0, a - 0.006], [0, 0, a + 0.02], 0.0056 * k, 0.0056 * k)); }
  const ax = Math.abs(x), c = 0.965 * L;
  d = smin(d, chain(ax, y, z, [[0.004, 0.002, c - 0.008, 0.0062], [0.016 * k, 0.011, c + 0.012, 0.0050], [0.027 * k, 0.006, c + 0.030, 0.0034], [0.031 * k, -0.013, c + 0.042, 0.0010]], 0.004), 0.004); // hooked claws
  return smin(d, ellipsoid(x, y + 0.002, z - c - 0.010, 0.0095, 0.0055, 0.013), 0.004); // sticky pad between them
};

export function buildAnt(opts = {}) {
  const q = !!opts.queen, rig = antRig(q), R = S.rng(opts.seed || 7), T = q ? 1.25 : 1;
  const parts = []; // {mesh, part, mask, sdf}
  const P = (f, lo, hi, h, part, mask, w) => { const mesh = S.meshSDF(f, lo, hi, h); parts.push({ mesh, part, mask: (p, n) => mask(p, n, ao(f, p, n)), w }); return mesh; };
  const ao = (f, p, n) => { let a = 1; for (const [d, k] of [[0.015, 0.35], [0.04, 0.4], [0.09, 0.45]]) a -= k * clamp((d - f(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d)) / d); return clamp(a * 0.85 + 0.15, 0.12, 1); };
  const q1 = opts.detail || 1;
  // mask = [red, ao, rough, special] special: 0 chitin .5 membrane 1 eye
  P(headSDF, [-0.30, -0.24, -0.09], [0.30, 0.24, 0.53], 0.0052 / q1, 1, (p, n, a) => {
    const top = smooth(-0.02, 0.10, p[1]) * smooth(0.36, 0.24, p[2]); return [clamp(1 - top * 1.05 + 0.10 * noise(p[0] * 20, p[1] * 20, p[2] * 20)) * 0.92, a, 0.40, 0]; }, 1.5);
  for (const s of [1, -1]) {
    let m = S.meshSDF(eyeSDF, [0.11, -0.03, 0.05], [0.25, 0.16, 0.28], 0.005 / q1); if (s < 0) m = S.mirrorX(m); parts.push({ mesh: m, part: 1, mask: () => [0, 1, 0.12, 1], w: 1 });
    m = S.meshSDF(mandSDF, [-0.24, -0.06, -0.06], [0.08, 0.06, 0.26], 0.0042 / q1); if (s < 0) m = S.mirrorX(m);
    parts.push({ mesh: m, part: s > 0 ? 2 : 3, mask: (p) => [mix(0.75, 0.15, smooth(0.10, 0.2, p[2])), clamp(0.5 + p[2] * 3), 0.30, 0], w: 1.2 });
    P(scapeSDF(rig.scapeLen), [-0.05, -0.05, -0.04], [0.05, 0.06, rig.scapeLen + 0.04], 0.0046 / q1, s > 0 ? 4 : 6, (p, n, a) => [0.55, a, 0.42, 0], 1);
    P(funSDF(rig.funLen), [-0.04, -0.04, -0.03], [0.04, 0.04, rig.funLen + 0.04], 0.0048 / q1, s > 0 ? 5 : 7, (p, n, a) => [0.30, a, 0.62, 0], 1);
  }
  const tsdf = thoraxSDF(q);
  P(tsdf, [-0.28 * T, 0.12 * T, -0.22 * T], [0.28 * T, 0.66 * T, 0.55 * T], 0.0054 * T / q1, 0, (p, n, a) => {
    const y = p[1] / T, z = p[2] / T; const spot = smooth(0.44, 0.50, y) * (z > 0.2 ? smooth(0.17, 0.10, Math.hypot(p[0] / T * 1.1, z - 0.31)) : smooth(0.09, 0.03, Math.abs(z - 0.13)));
    const cx = smooth(0.27, 0.22, y); return [clamp(1 - (q ? smooth(0.42, 0.46, y) : spot * 0.95) - cx * 0.35 + 0.12 * noise(p[0] * 14, y * 14, z * 14)), a, 0.42, 0]; }, 1.6);
  P(petioleSDF(T), [-0.12 * T, -0.08 * T, -0.17 * T], [0.12 * T, 0.24 * T, 0.10 * T], 0.0048 * T / q1, 8, (p, n, a) => [0.85 - 0.45 * smooth(0.07 * T, 0.15 * T, p[1]), a, 0.42, 0], 0.9);
  const gs = gasterSDF(q); const GL = q ? 1.6 : 0.85;
  const RG = q ? 0.72 : 0.375, cz = -RG * 0.93, eds = q ? [0.20, 0.40, 0.58, 0.75, 0.89] : [0.27, 0.51, 0.71, 0.87];
  P(gs, q ? [-0.5, -0.5, -GL] : [-0.3, -0.33, -GL], q ? [0.5, 0.5, 0.06] : [0.3, 0.28, 0.06], (q ? 0.0105 : 0.0068) / q1, 9, (p, n, a) => {
    const s = (-(p[2] - cz) / RG + 1) / 2; let mem = 0; for (const e of eds) mem = Math.max(mem, smooth(q ? 0.045 : 0.02, 0.004, s - e) * (s > e - 0.002 ? 1 : 0) * 0.5);
    return [0.30 * smooth(0.10, 0.0, s), a, 0.36, q ? mem : mem * 0.55]; }, 1.7);
  for (let i = 0; i < 3; i++) {
    const [a, b, c] = rig.seg[i], k = q ? 1.35 : 1.0;
    const mf = S.meshSDF(femurSDF(a, k), [-0.06, -0.06, -0.05], [0.06, 0.07, a + 0.04], 0.0052 / q1), mt = S.meshSDF(tibiaSDF(b, k, i === 0), [-0.05, -0.07, -0.04], [0.05, 0.05, b + 0.10], 0.0048 / q1), ms = S.meshSDF(tarsusSDF(c, k), [-0.05, -0.04, -0.03], [0.06, 0.04, c + 0.06], 0.0040 / q1);
    for (const s of [0, 1]) {
      const id = 10 + (i * 2 + s) * 3, M = (m) => (s ? S.mirrorX(m) : m);
      parts.push({ mesh: M(mf), part: id, mask: (p) => [mix(0.72, 0.20, smooth(0.03, 0.17, p[2])) - 0.10 * smooth(a - 0.07, a - 0.01, p[2]), mix(0.95, 0.55, Math.exp(-(((p[2] - 0.055) / 0.014) ** 2))) * mix(1, 0.6, smooth(a - 0.02, a + 0.02, p[2])), 0.40, 0], w: 1.15 }, { mesh: M(mt), part: id + 1, mask: (p) => [mix(0.20, 0.34, smooth(0.02, 0.12, p[2])) - 0.12 * smooth(b * 0.4, b, p[2]), mix(0.6, 0.97, smooth(0, 0.035, p[2])), 0.42, 0], w: 1.05 }, { mesh: M(ms), part: id + 2, mask: (p) => { const u = p[2] / c; let j = 1; for (const e of [0.5, 0.66, 0.775, 0.865]) j = Math.min(j, Math.abs(u - e) / 0.03); return [0.40, 0.55 + 0.45 * clamp(j), 0.52, 0]; }, w: 1.25 });
    }
  }
  // ---- hair
  const hairs = []; const H = (mesh, part, n, fn) => { for (const h of S.scatterHair(mesh, n, R, fn)) hairs.push([...h, part]); };
  // each hair: x,y,z, dx,dy,dz(len baked), width, tone
  const mk = (p, n, flow, lift, l, w, tone, r) => { const fd = flow[0] * n[0] + flow[1] * n[1] + flow[2] * n[2]; flow = S.norm(S.add(flow, S.mul(n, -fd * 0.98))); const j = [r() - 0.5, r() - 0.5, r() - 0.5]; let d = S.norm(S.add(S.add(S.mul(n, lift), S.mul(flow, 1 - lift * 0.5)), S.mul(j, lift < 0.5 ? 0.22 : 0.5))); return [p[0], p[1], p[2], d[0] * l, d[1] * l, d[2] * l, w, tone]; };
  const find = (id) => parts.find((p) => p.part === id).mesh, back = [0, 0, -1];
  const hs = q ? 1.2 : 1;
  H(find(9), 9, q ? 10500 : 9000, (p, n, r) => mk(p, n, back, 0.12, (0.020 + r() * 0.018) * hs, 0.0011, 0.45 + r() * 0.35, r));     // silky pubescence
  H(find(9), 9, q ? 340 : 260, (p, n, r) => mk(p, n, back, 1.5, (0.05 + r() * 0.05) * hs, 0.0022, 0.8 + r() * 0.2, r));             // erect setae
  H(find(0), 0, 3400, (p, n, r) => (p[1] < 0.2 * T ? null : mk(p, n, back, 0.13, 0.015 + r() * 0.013, 0.0010, 0.4 + r() * 0.35, r)));
  H(find(0), 0, 230, (p, n, r) => (n[1] < 0.15 ? null : mk(p, n, back, 1.7, 0.04 + r() * 0.05, 0.0021, 0.8 + r() * 0.2, r)));
  H(find(1), 1, 3000, (p, n, r) => mk(p, n, [0, 0, 1], 0.12, 0.012 + r() * 0.011, 0.0009, 0.4 + r() * 0.35, r));
  H(find(1), 1, 120, (p, n, r) => mk(p, n, [0, 0.2, 1], 1.5, 0.035 + r() * 0.045, 0.0020, 0.8 + r() * 0.2, r));
  for (let i = 0; i < 26; i++) { const x = (i / 25 - 0.5) * 0.17, z = 0.468 - x * x * 3; hairs.push([x, 0.022, z, x * 0.12, -0.012 - R() * 0.01, 0.045 + R() * 0.035, 0.0013, 0.95, 1]); } // fringe over the jaws
  H(find(8), 8, 260, (p, n, r) => mk(p, n, [0, 1, 0], 0.35, 0.016 + r() * 0.016, 0.0013, 0.6, r));
  for (let i = 0; i < 22; i++) { const a = (i / 21 - 0.5) * 2.5; hairs.push([Math.sin(a) * 0.076 * T, (0.068 + Math.cos(a) * 0.089) * T, -0.031 * T, Math.sin(a) * 0.035, Math.cos(a) * 0.04 + 0.01, (R() - 0.7) * 0.02, 0.0014, 0.85, 8]); } // along the crest of the scale
  for (const id of [2, 3]) H(find(id), id, 90, (p, n, r) => mk(p, n, [0, 0, 1], 0.6, 0.02 + r() * 0.025, 0.0014, 0.8, r));
  for (const id of [4, 6]) H(find(id), id, 420, (p, n, r) => mk(p, n, [0, 0, 1], 0.14, 0.008 + r() * 0.007, 0.0008, 0.35, r));
  for (const id of [5, 7]) H(find(id), id, 900, (p, n, r) => mk(p, n, [0, 0, 1], 0.3, 0.007 + r() * 0.006, 0.0008, 0.45, r));
  for (let i = 0; i < 6; i++) {
    const b = 10 + i * 3, li = i >> 1, tl = rig.seg[li][1], sl = rig.seg[li][2], K = q ? 1.35 : 1;
    H(find(b), b, 380, (p, n, r) => mk(p, n, [0, 0, 1], 0.13, 0.009 + r() * 0.008, 0.0008, 0.25 + r() * 0.2, r)); H(find(b + 1), b + 1, 460, (p, n, r) => mk(p, n, [0, 0, 1], 0.17, 0.010 + r() * 0.010, 0.0009, 0.25 + r() * 0.25, r)); H(find(b + 2), b + 2, 330, (p, n, r) => mk(p, n, [0, 0, 1], 0.25, 0.008 + r() * 0.008, 0.0009, 0.3 + r() * 0.25, r));
    for (let j = 0; j < 11; j++) for (const e of [1, -1]) { const t = 0.32 + j * 0.06; hairs.push([e * 0.008 * K, -0.020 * K, tl * t, e * 0.006, -0.017 - R() * 0.006, 0.022, 0.0018, 0.35, b + 1]); } // paired bristles under the shin
    for (const u of [0.10, 0.2, 0.3, 0.4, 0.485, 0.645, 0.76, 0.85]) for (const e of [1, -1]) hairs.push([e * 0.006 * K, -0.008 * K, sl * u, e * 0.007, -0.010, 0.018, 0.0015, 0.35, b + 2]);
  }
  return { parts, hairs, rig };
}
