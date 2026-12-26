import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { unpack } from './pack.js';

const BASE = (globalThis.__ANT_ASSETS__ && null) || './assets/';
const embedded = () => globalThis.__ANT_ASSETS__;
function b64(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }
export async function bytes(name) { const e = embedded(); if (e) return b64(e[name]); if (globalThis.__ANT_WRAP__ && /\.(bin|exr)$/.test(name)) { const w = await fetch(BASE + name + '.json'); if (!w.ok) throw new Error('Missing asset ' + name); return b64(await w.json()); } const r = await fetch(BASE + name); if (!r.ok) throw new Error('Missing asset ' + name); return r.arrayBuffer(); }
export async function bin(name) { return unpack(await bytes(name)); }
export async function image(name) { const b = new Blob([await bytes(name)], { type: name.endsWith('jpg') ? 'image/jpeg' : 'image/webp' }); return createImageBitmap(b, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
export async function tex(name, srgb, aniso = 8) { const im = await image(name); const t = new THREE.Texture(im); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

export async function loadEnv(name) { // 512x256 CC0 forest HDRI, cleaned of clipped speckles and softened
  const l = new EXRLoader(); l.setDataType(THREE.FloatType); const d = l.parse(await bytes(name)); const w = d.width, h = d.height, s = d.data, o = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = (Math.min(h - 1, Math.max(0, y + j)) * w + ((x + i + w) % w)) * 4, R = s[q], Gg = s[q + 1], B = s[q + 2]; const k = (i || j ? 0.6 : 1); if (!(R >= 0 && Gg >= 0 && B >= 0)) continue; const m = Math.max(R, Gg, B), f = m > 14 ? 14 / m : 1; r += R * k * f; g += Gg * k * f; b += B * k * f; c += k; } const q = (y * w + x) * 4; c = c || 1; o[q] = r / c; o[q + 1] = g / c; o[q + 2] = b / c; o[q + 3] = 1; }
  const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true; return t;
}
