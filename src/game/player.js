// Player ant + camera. The camera carries its own "up", so walking onto a wall or ceiling stays intuitive.
import * as THREE from 'three';
import { clamp, mix, dist3 } from '../world/math.js';
import { WORLD } from '../world/field.js';
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };
const V = (a) => new THREE.Vector3(...a);

export class Player {
  constructor(sim, stage) { this.sim = sim; this.stage = stage; this.U = [0, 1, 0]; this.C = [0, 0, -1]; this.pitch = 0.30; this.dist = 5.4; this.want = 5.4; this.fp = false; this.piv = null; this.v = 0; this.ready = 0; this.shake = 0; this.idleLook = 0; this.focus = 6; this.stamina = 1; }
  possess(a) { if (this.a) { this.a.player = false; this.a.mandT = 0; } this.a = a; a.player = true; a.follow = 0; a.job = null; a.path = null; a.target = null; a.st = 'player'; a.max = 130; a.hp = Math.max(a.hp, 130); a.dmg = 15; a.size = Math.max(a.size, 1.08); this.sim.player = a; this.U = a.n.slice(); this.C = a.f.slice(); this.piv = null; this.v = 0; }
  look(dx, dy, s) { const a = -dx * s, c = Math.cos(a), k = Math.sin(a), U = this.U, C = this.C, x = cross(U, C), d = dot(U, C) * (1 - c); for (let i = 0; i < 3; i++) C[i] = C[i] * c + x[i] * k + U[i] * d; nrm(C); this.pitch = clamp(this.pitch + dy * s, this.fp ? -1.2 : -0.55, this.fp ? 1.2 : 1.35); this.idleLook = 0; }
  setUp(T, k) { const U = this.U, o = U.slice(); for (let i = 0; i < 3; i++) U[i] = mix(U[i], T[i], k); if (Math.hypot(...U) < 0.05) { U[0] += this.C[0]; U[1] += this.C[1]; U[2] += this.C[2]; } nrm(U); const ax = cross(o, U), s = Math.hypot(...ax), c = dot(o, U), C = this.C; if (s > 1e-6) { nrm(ax); const x = cross(ax, C), d = dot(ax, C) * (1 - c); for (let i = 0; i < 3; i++) C[i] = C[i] * c + x[i] * s + ax[i] * d; } const d = dot(C, U); for (let i = 0; i < 3; i++) C[i] -= U[i] * d; nrm(C); }
  update(dt, inp, frozen) {
    const a = this.a, S = this.sim; if (!a) return; const mx = frozen ? 0 : inp.mx, my = frozen ? 0 : inp.my, mag = Math.min(1, Math.hypot(mx, my)); this.idleLook += dt;
    if (!a.dead) {
      const under = S.under(a.p); const tilt = under || a.n[1] < 0.72; this.setUp(tilt ? a.n : [0, 1, 0], 1 - Math.exp(-dt * (tilt ? 4.2 : 3)));
      const run = inp.run && this.stamina > 0.02 && mag > 0.1; this.stamina = clamp(this.stamina + (run ? -dt * 0.11 : dt * 0.22)); const top = (run ? 15.5 : 8.6) * (a.carry && a.carry !== 'honeydew' ? 0.80 : 1) * (a.slow > 0 ? 0.6 : 1); this.v = mix(this.v, top * mag, 1 - Math.exp(-dt * (mag > 0.05 ? 7 : 12)));
      if (mag > 0.05) { const R = cross(this.C, this.U), d = [0, 1, 2].map((i) => this.C[i] * my + R[i] * mx); const n = dot(d, a.n); for (let i = 0; i < 3; i++) d[i] -= a.n[i] * n; if (Math.hypot(...d) > 0.05) { nrm(d); S.face(a, d, 1 - Math.exp(-dt * 10)); } if (!this.fp && this.idleLook > 1.6 && Math.abs(mx) > 0.2) { this.turn(dt * mx * 0.75); } }
      else if (this.fp) { const d = this.C.slice(), n = dot(d, a.n); for (let i = 0; i < 3; i++) d[i] -= a.n[i] * n; if (Math.hypot(...d) > 0.1) S.face(a, nrm(d), 1 - Math.exp(-dt * 6)); }
      a.v = this.v; if (this.v > 0.05) { let left = this.v * dt; const n = Math.max(1, Math.ceil(left / 0.22)); for (let i = 0; i < n; i++) { const o = a.p.slice(), st = left / n; for (let k = 0; k < 3; k++) a.p[k] += a.f[k] * st; S.settle(a, dt / n); if (S.F.inWater(a.p[0], a.p[2]) && !this.onProp(a)) { a.p = o; this.v *= 0.5; this.hitWater = 1; break; } const r = Math.hypot(a.p[0], a.p[2]); if (r > WORLD.play) { a.p[0] *= WORLD.play / r; a.p[2] *= WORLD.play / r; this.edge = 1; } } } else S.settle(a, dt);
      S.neigh(a, 1.5, (b, q, ex, ey, ez) => { if (b.kind || b.col !== a.col) { const k = (1.5 - q) * 0.35 / (q + 0.1); a.p[0] -= ex * k; a.p[2] -= ez * k; } }); if (this.sim.t - (a.lastHit || 0) > 6) a.hp = Math.min(a.max, a.hp + dt * 5); if (a.hurt > 0.95) a.lastHit = this.sim.t; a.mandT = 0;
    } else this.v = 0;
  }
  turn(x) { const c = Math.cos(-x), k = Math.sin(-x), U = this.U, C = this.C, q = cross(U, C); for (let i = 0; i < 3; i++) C[i] = C[i] * c + q[i] * k; nrm(C); }
  onProp(a) { return a.p[1] > this.sim.F.height(a.p[0], a.p[2]) + 0.5; }
  camera(dt, cam) {
    const a = this.a, F = this.sim.F, S = a.size, U = this.U, C = this.C; const T = [0, 1, 2].map((i) => a.p[i] + a.n[i] * 0.55 * S + U[i] * 0.25); if (!this.piv || dist3(this.piv, T) > 12) this.piv = T.slice(); const k = 1 - Math.exp(-dt * 13); for (let i = 0; i < 3; i++) this.piv[i] = mix(this.piv[i], T[i], k); this.shake = Math.max(0, this.shake - dt * 2.5); const sh = this.shake * this.shake * 0.25, r = () => (Math.random() - 0.5) * sh; const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    if (this.fp && !a.dead) { const e = [0, 1, 2].map((i) => a.p[i] + a.n[i] * 0.66 * S + a.f[i] * 0.60 * S + r()); cam.position.set(...e); const d = [0, 1, 2].map((i) => C[i] * cp - U[i] * sp); cam.up.set(...U); cam.lookAt(e[0] + d[0], e[1] + d[1], e[2] + d[2]); this.fov = 72; const h = F.raycast(e, d, 60, 0); this.focus = mix(this.focus, clamp(h, 1.4, 40), 1 - Math.exp(-dt * 5)); this.ap = 0.55; }
    else { this.dist = mix(this.dist, this.want, 1 - Math.exp(-dt * 7)); const d = [0, 1, 2].map((i) => -C[i] * cp + U[i] * sp); let D = this.dist, t = 0.3; for (let i = 0; i < 30 && t < D; i++) { const q = F.ground(this.piv[0] + d[0] * t, this.piv[1] + d[1] * t, this.piv[2] + d[2] * t); if (q < 0.24) { D = Math.max(0.9, t - 0.12); break; } t += Math.max(0.12, q * 0.7); } this.cd = D < (this.cd ?? D) ? mix(this.cd ?? D, D, 1 - Math.exp(-dt * 22)) : mix(this.cd ?? D, D, 1 - Math.exp(-dt * 4)); D = this.cd; const e = [0, 1, 2].map((i) => this.piv[i] + d[i] * D + r()); cam.position.set(...e); cam.up.set(...U); const L = [0, 1, 2].map((i) => this.piv[i] + U[i] * D * 0.055); cam.lookAt(...L); this.fov = 50; this.focus = mix(this.focus, Math.max(0.8, D - 0.15), 1 - Math.exp(-dt * 9)); this.ap = clamp(1.25 - this.dist * 0.05, 0.4, 1.0); }
    const f = this.fov + clamp((this.v - 9) * 0.9, 0, 6); if (Math.abs(cam.fov - f) > 0.05) { cam.fov = mix(cam.fov, f, 1 - Math.exp(-dt * 6)); cam.updateProjectionMatrix(); }
  }
}

export class Input {
  constructor(el) {
    this.k = {}; this.mx = this.my = 0; this.run = false; this.press = new Set(); this.lx = this.ly = 0; this.wheel = 0; this.el = el; this.locked = false; this.touch = { x: 0, y: 0, on: false }; this.btn = {}; this.sens = 0.0026; this.drag = null; this.enabled = false;
    addEventListener('keydown', (e) => { const c = e.code; if (e.repeat) { if (this.enabled && ['Tab', 'Space'].includes(c)) e.preventDefault(); return; } if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c) && this.enabled) e.preventDefault(); this.k[c] = 1; this.press.add(c); }); addEventListener('keyup', (e) => { this.k[e.code] = 0; }); addEventListener('blur', () => { this.k = {}; this.btn = {}; });
    el.addEventListener('mousedown', (e) => { this.btn[e.button] = 1; this.press.add('Mouse' + e.button); this.drag = [e.clientX, e.clientY]; this.moved = 0; }); addEventListener('mouseup', (e) => { if (e.button === 0 && this.drag && this.moved < 6 && !this.locked) this.press.add('Tap'); this.btn[e.button] = 0; this.drag = null; }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.locked) { this.lx += e.movementX; this.ly += e.movementY; } else if (this.drag) { const dx = e.clientX - this.drag[0], dy = e.clientY - this.drag[1]; this.lx += dx * 1.4; this.ly += dy * 1.4; this.moved += Math.abs(dx) + Math.abs(dy); this.drag = [e.clientX, e.clientY]; } this.cx = e.clientX; this.cy = e.clientY; }); el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false }); document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.onlock?.(this.locked); });
  }
  lock() { try { const p = this.el.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* sandboxed: drag to look */ } }
  poll() { const k = this.k; this.mx = (k.KeyD || 0) - (k.KeyA || 0); this.my = (k.KeyW || k.ArrowUp || 0) - (k.KeyS || k.ArrowDown || 0); if (this.touch.on) { this.mx += this.touch.x; this.my += this.touch.y; } const l = Math.hypot(this.mx, this.my); if (l > 1) { this.mx /= l; this.my /= l; } this.run = !!(k.ShiftLeft || k.ShiftRight || (this.touch.on && l > 0.96)); if (k.ArrowLeft) this.lx -= 11; if (k.ArrowRight) this.lx += 11; }
  end() { this.press.clear(); this.lx = this.ly = 0; this.wheel = 0; }
  hit(...c) { return c.some((x) => this.press.has(x)); }
}
