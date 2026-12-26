import * as THREE from 'three';
const A = { f32: Float32Array, i16: Int16Array, u8: Uint8Array, u32: Uint32Array, u16: Uint16Array };
export function unpack(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, out = { meta: head.meta, m: {} };
  for (const [k, o] of Object.entries(head.m)) { out.m[k] = {}; for (const [a, d] of Object.entries(o)) { const T = A[d.t]; out.m[k][a] = (base + d.o) % T.BYTES_PER_ELEMENT ? new T(buf.slice(base + d.o, base + d.o + d.n * T.BYTES_PER_ELEMENT)) : new T(buf, base + d.o, d.n); } }
  return out;
}
export function geo(o) { // static geometry with normals + mask
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.nrm, 4, true)); g.setAttribute('aMask', new THREE.BufferAttribute(o.msk, 4, true)); g.setIndex(new THREE.BufferAttribute(o.idx, 1)); return g;
}
