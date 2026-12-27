#!/usr/bin/env python3
"""Procedural material synthesis. Everything tiles. Bark, litter and moss are photo scans: see scans.py."""
import numpy as np, os, sys
from numba import njit
from PIL import Image
from scipy import ndimage as nd
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
rng = np.random.default_rng(11)

def fbm(n, base=4, octs=6, gain=.5, seed=0, aniso=(1, 1)):
    r = np.random.default_rng(seed); out = np.zeros((n, n)); a = 1; tot = 0; f = base
    for _ in range(octs):
        gx, gy = max(1, int(f * aniso[0])), max(1, int(f * aniso[1]))
        if max(gx, gy) > n // 2: break
        g = r.standard_normal((gy, gx)); g = np.pad(g, 2, mode='wrap')
        yy, xx = np.meshgrid(np.arange(n) * gy / n + 2, np.arange(n) * gx / n + 2, indexing='ij')
        out += a * nd.map_coordinates(g, [yy, xx], order=3, mode='nearest'); tot += a; a *= gain; f *= 2
    out /= tot; return out / (np.abs(out).max() + 1e-9)

def blur(h, s): return nd.gaussian_filter(h, s, mode='wrap')
def normal(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k
    l = np.sqrt(gx * gx + gy * gy + 1); return np.stack([-gx / l, gy / l, 1 / l], -1)
def cavity(h, scales):
    ao = np.ones_like(h)
    for s, k in scales: ao *= np.clip(1 - k * np.maximum(blur(h, s) - h, 0), 0, 1)
    return ao
def save_rgb(name, c, q=88): Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q, subsampling=0 if name.endswith('jpg') else None, optimize=True) if name.endswith('jpg') else Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q, method=6)
def save_n(name, n, extra, q=90): save_rgb(name, np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, extra], -1), q)
def hexc(s): return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)])

@njit(cache=True)
def stamp(H, C, NZ, cx, cy, rx, ry, rz, rot, z0, cid, w1, w2, pw):
    n = H.shape[0]
    for i in range(len(cx)):
        R = int(max(rx[i], ry[i]) * 1.35) + 2; c, s = np.cos(rot[i]), np.sin(rot[i])
        hb = H[int(cy[i]) % n, int(cx[i]) % n]
        for y in range(-R, R + 1):
            for x in range(-R, R + 1):
                u = (c * x + s * y) / rx[i]; v = (-s * x + c * y) / ry[i]
                a = np.arctan2(v, u); k = 1 + .09 * np.sin(a * 3 + w1[i]) + .06 * np.sin(a * 5 + w2[i]) + .035 * np.sin(a * 8 + w1[i] * 3)
                d = (abs(u) ** pw[i] + abs(v) ** pw[i]) ** (1 / pw[i]) / k
                if d < 1:
                    px = (int(cx[i]) + x) % n; py = (int(cy[i]) + y) % n
                    h = hb * .82 + z0[i] + rz[i] * (1 - d ** 2.4) ** .5 * (1 + .30 * NZ[(y + int(w1[i] * 160)) % n, (x + int(w2[i] * 160)) % n])
                    if h > H[py, px]: H[py, px] = h; C[py, px] = cid[i]

def soil():
    n = 1024; H = fbm(n, 3, 7, .55, 1) * 16; C = -np.ones((n, n), np.int64)
    N = 70000; r = 1.6 * (1 - rng.random(N)) ** (-1 / 1.75); r = np.clip(r, 1.6, 60); o = np.argsort(-r); r = r[o]
    big = r > 24; r[big] *= rng.random(big.sum()) * .5 + .55
    asp = rng.uniform(.62, 1, N)
    stamp(H, C, fbm(n, 60, 4, .72, 3) * 1.6, rng.random(N) * n, rng.random(N) * n, r, r * asp, r * rng.uniform(.55, 1.0, N), rng.random(N) * 6.28, -r * .35, np.arange(N), rng.random(N) * 6.28, rng.random(N) * 6.28, rng.uniform(1.8, 3.0, N))
    # fibres: rotted needles and rootlets
    M = 420; L = rng.uniform(25, 120, M); idb = N
    Hf = H.copy()
    for i in range(M):
        x, y, a = rng.random() * n, rng.random() * n, rng.random() * 6.28; w = rng.uniform(1.0, 2.6); k = rng.normal(0, .012); base = blur_at(H, x, y); t = rng.uniform(0, 1)
        for s in np.arange(0, L[i], .6):
            a += k * .6; x += np.cos(a) * .6; y += np.sin(a) * .6; W = int(w + 2)
            for dy in range(-W, W + 1):
                for dx in range(-W, W + 1):
                    d = np.hypot(dx, dy) / w
                    if d < 1:
                        px, py = int(x + dx) % n, int(y + dy) % n; h = base + 5 + w * 1.6 * np.sqrt(1 - d * d)
                        if h > H[py, px]: H[py, px] = h; C[py, px] = idb + i
    H += fbm(n, 64, 4, .7, 5) * .9
    pal = np.stack([hexc(c) for c in ['4a3423', '3a281b', '5a4029', '6b4c30', '2c1f16', '7a5b3b', '4f3a2a', '856a4a', '33261c']]); pr = np.array([.2, .19, .17, .11, .14, .06, .08, .02, .03])
    cc = pal[rng.choice(len(pal), N, p=pr)] * rng.uniform(.72, 1.22, (N, 1))
    qz = (rng.random(N) < .018); cc[qz] = np.array([.55, .49, .41]) * rng.uniform(.8, 1.3, (qz.sum(), 1))
    fc = np.array([.36, .22, .11]) * rng.uniform(.6, 1.7, (M, 1)); cc = np.concatenate([cc, fc, [[.17, .115, .075]]])
    col = cc[C]; col = col * (1 + .22 * fbm(n, 40, 5, .7, 9)[..., None]) * (1 + .18 * fbm(n, 3, 4, .5, 10)[..., None])
    ao = cavity(H, [(3, .085), (9, .045), (24, .022)]); col *= (.45 + .55 * ao[..., None])
    Hs = blur(H, .7); save_rgb('soil_c.webp', col ** (1 / 1.0), 90); save_n('soil_n.jpg', normal(Hs, .62), ao)
    h = (H - H.min()) / (H.max() - H.min()); Image.fromarray((h * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, 'soil_h.webp'), quality=90)
    return col

def blur_at(H, x, y): return H[int(y) % H.shape[0], int(x) % H.shape[0]]

def voro(n, k, seed, sx=1., sy=1., warp=None):
    r = np.random.default_rng(seed); p = r.random((k, 2)) * n; P = np.concatenate([p + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    from scipy.spatial import cKDTree
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    if warp is not None: yy += warp[0]; xx += warp[1]
    t = cKDTree(P * [sy, sx]); d, i = t.query(np.stack([yy * sy, xx * sx], -1).reshape(-1, 2), k=2, workers=-1)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), (i[:, 0] % k).reshape(n, n)

def bark():
    n = 1024; w = (fbm(n, 6, 5, .55, 21) * 34, fbm(n, 8, 5, .55, 22) * 26)
    d1, d2, c = voro(n, 85, 23, 1.0, .42, w); e = d2 - d1; r = np.random.default_rng(5)
    plate = np.clip((e + fbm(n, 24, 5, .7, 28) * 13 - 4) / 26, 0, 1) ** .6; tone = r.random(85)[c]
    lay = fbm(n, 5, 6, .55, 24) * .5 + .5; steps = np.floor(lay * 7) / 7 + np.clip((lay * 7 % 1) * 5, 0, 1) / 7
    H = plate * 26 + steps * 13 * plate + tone * 7 * plate + fbm(n, 22, 6, .72, 25, (1, .45)) * 7
    crack = 1 - plate
    col = np.array([.36, .235, .155]) * (1 - lay[..., None] * .35) + np.array([.17, .075, .03]) * (steps[..., None] - .4) * plate[..., None]
    col = col * (.75 + .5 * tone[..., None]) * (1 + .25 * fbm(n, 30, 5, .7, 26)[..., None]); col = col * (1 - crack[..., None] * .75)
    lich = np.clip(fbm(n, 6, 6, .62, 27) * 3 - .9, 0, 1)[..., None] * plate[..., None]; col = col * (1 - lich * .55) + np.array([.30, .34, .24]) * lich * .55
    ao = cavity(H, [(4, .07), (14, .035), (30, .02)]); col *= .35 + .65 * ao[..., None]
    save_rgb('bark_c.webp', col, 86); save_n('bark_n.jpg', normal(blur(H, .8), .75), ao, 86)

def chitin():
    n = 512; w = (fbm(n, 8, 3, .5, 31) * 9, fbm(n, 8, 3, .5, 32) * 9); d1, d2, c = voro(n, 1500, 33, 1, .62, w)
    H = np.clip((d2 - d1) / 5, 0, 1) ** .6 * 3 + fbm(n, 60, 3, .6, 34) * 1.3; pits = np.zeros((n, n)); P = rng.integers(0, n, (300, 2)); pits[P[:, 0], P[:, 1]] = 1; H -= blur(pits, 1.7) * 38
    save_n('chitin.jpg', normal(blur(H, .9), .5), np.clip(.5 + .33 * fbm(n, 5, 6, .6, 35), 0, 1), 90)

def gobo():
    n = 512; r = np.random.default_rng(41); yy, xx = np.mgrid[0:n, 0:n]
    def layer(k, rad, soft):
        a = np.zeros((n * 1, n * 1))
        for _ in range(k):
            cx, cy, R = r.random() * n, r.random() * n, rad * r.uniform(.5, 1.3); an = r.random() * 6.28; w = r.uniform(.35, .6); R2 = int(R + 2)
            y, x = np.mgrid[-R2:R2 + 1, -R2:R2 + 1]; u = x * np.cos(an) + y * np.sin(an); v = -x * np.sin(an) + y * np.cos(an); m = (np.abs(v) < R * w * np.clip(1 - (u / R) ** 2, 0, 1))
            yi, xi = (y + int(cy)) % n, (x + int(cx)) % n; a[yi[m], xi[m]] = 1
        return blur(a, soft)
    big = fbm(n, 3, 4, .55, 42); a = layer(1050, 17, 2.6); a = a * np.clip(1.0 + big * 2.1, 0, 1); A = np.clip(1 - a, 0, 1); A = A * A * (3 - 2 * A)
    B = np.clip(1 - layer(420, 22, 1.8) * np.clip(.55 + fbm(n, 4, 3, .5, 44) * 1.6, 0, 1), 0, 1)
    cl = fbm(n, 4, 6, .6, 45) * .5 + .5; print('gobo light fraction', A.mean(), B.mean()); save_rgb('gobo.jpg', np.stack([A, B, cl], -1), 88)

def leaf(kind):
    W, Hh = 1024, 512; r = np.random.default_rng(51 if kind == 'oak' else 57); yy, xx = np.mgrid[0:Hh, 0:W].astype(float); u = xx / W; v = (yy - Hh / 2) / (Hh / 2)  # stem at u=.0 tip at 1
    mid = .025 * np.sin(u * 5.0 + .4) - .012; v = v - mid; s = np.sign(v) ; av = np.abs(v); t = (u - .12) / .86
    if kind == 'oak':
        nl = 5; env = .70 * np.sin(np.clip(t, 0, 1) ** 1.12 * np.pi) ** .62 * (0.62 + .5 * t); ph = np.where(s > 0, 0, .42); slope = av * .10
        lob = np.abs(np.sin(((t - slope) * nl + ph) * np.pi)) ** .75; half = env * (.36 + .64 * lob) ; base = (ph, slope, nl)
    else:
        env = .74 * np.sin(np.clip(t, 0, 1) ** .82 * np.pi) ** .78; nl = 9; ph = np.where(s > 0, 0, .5); slope = av * .26; half = env * (1 + .018 * np.sin((t - slope) * nl * 2 * np.pi * 3))
    inside = (half - av) * Hh / 2; stem = (u < .16) * (.016 * Hh / 2 * 1.3 - av * Hh / 2) + (u >= .16) * -99; stem = np.where(u > .004, stem, -99); inside = np.where((t > 0) & (t < 1), inside, -99); sd = np.maximum(inside, stem)
    holes = np.full((Hh, W), -99.)
    for _ in range(5 if kind == 'oak' else 4): hx, hy, hr = r.uniform(.3, .85), r.uniform(-.4, .4), r.uniform(4, 13); holes = np.maximum(holes, hr * (1 + .25 * np.sin(np.arctan2(v - hy, (u - hx) * 2) * 5 + hx * 9)) - np.hypot((u - hx) * W, (v - hy) * Hh / 2))
    sd = np.minimum(sd, -holes); alpha = np.clip(sd + .5, 0, 1)
    # venation height
    mw = np.clip(1 - u * .85, .1, 1) * 7.5; vm = np.clip(1 - (av * Hh / 2) / mw, 0, 1)
    q = (t - slope * (1.0 if kind != 'oak' else 1)) * nl + ph; fr = np.abs(q - np.round(q - (.5 if kind == 'oak' else 0)) - (.5 if kind == 'oak' else 0)); lat = fr / nl * W; lw = 3.8 * np.clip(1.15 - av / (half + .05), .15, 1); vl = np.clip(1 - lat / lw, 0, 1) * (t > 0)
    n2 = 1024; w = (fbm(n2, 10, 3, .5, 52) * 7, fbm(n2, 10, 3, .5, 53) * 7); d1, d2, _ = voro(n2, 1500, 54, 1, 1, w); e1 = np.clip(1 - (d2 - d1) / 2.4, 0, 1)[:Hh, :W]; d1, d2, _ = voro(n2, 9000, 55, 1, 1); e2 = np.clip(1 - (d2 - d1) / 1.7, 0, 1)[:Hh, :W]
    vein = np.maximum.reduce([vm * 1.0, vl * .85, e1 * .42, e2 * .2]); H = -blur(vein, .8) * 7 + (fbm(1024, 6, 5, .55, 56)[:Hh, :W]) * 5 + np.clip(fr * 2, 0, .8) * 9
    f1 = fbm(1024, 4, 6, .6, 58)[:Hh, :W]; f2 = fbm(1024, 14, 5, .65, 59)[:Hh, :W]
    b1, b2, b3 = (hexc('8a5a30'), hexc('5e3a1f'), hexc('a9793f')) if kind == 'oak' else (hexc('a8622a'), hexc('6d3a1a'), hexc('c98d45'))
    col = b1 + (b2 - b1) * np.clip(f1 * 1.6 + .25, 0, 1)[..., None]; col = col + (b3 - col) * np.clip(f2 * 1.5 - .15, 0, 1)[..., None] * .7
    col = col * (1 - .16 * e2[..., None]) + vein[..., None] ** 1.4 * np.array([.30, .23, .13]) ; edge = np.clip(1 - sd / 16, 0, 1)[..., None]; col *= 1 - .42 * edge
    sp = np.clip(fbm(1024, 22, 3, .5, 60)[:Hh, :W] * 5 - 2.4, 0, 1)[..., None]; col *= 1 - .6 * sp
    # bleed colour outside
    rgba = np.concatenate([np.clip(col, 0, 1), alpha[..., None]], -1); Image.fromarray((rgba * 255 + .5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, f'leaf_{kind}.webp'), quality=88, method=6, exact=True)
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * .5; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * .5; l = np.sqrt(gx ** 2 + gy ** 2 + 1); save_rgb(f'leaf_{kind}_n.jpg', np.stack([-gx / l * .5 + .5, gy / l * .5 + .5, np.clip(vein, 0, 1)], -1), 86)

def rock():
    n = 512; H = fbm(n, 4, 8, .58, 71) * 22 + np.abs(fbm(n, 5, 6, .6, 72)) * -14 + fbm(n, 90, 2, .6, 73) * 1.2; f = fbm(n, 60, 3, .8, 74); g = fbm(n, 5, 5, .55, 75)
    col = np.array([.40, .375, .34]) * (1 + .22 * g[..., None]) * (1 + .28 * f[..., None]); col += np.clip(fbm(n, 90, 2, .7, 76) * 3 - 1.3, 0, 1)[..., None] * .25; ao = cavity(H, [(4, .06), (12, .03)]); col *= .5 + .5 * ao[..., None]
    save_rgb('rock_c.webp', col, 86); save_n('rock_n.jpg', normal(blur(H, .8), .6), ao, 86)

def cloud():  # soft noise for misc shader use
    pass
want = sys.argv[1:] or ['soil', 'chitin', 'gobo', 'oak', 'beech', 'rock']
for w in want: print(w, flush=True); (leaf(w) if w in ('oak', 'beech') else globals()[w]())
