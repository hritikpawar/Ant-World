import { writeFileSync } from 'fs';
// container: [u32 jsonLen][json][pad4][binary...]; json: {name:{attr:{o,n,t}}, meta}
export function pack(file, objs, meta = {}) {
  const T = { Float32Array: 'f32', Int16Array: 'i16', Uint8Array: 'u8', Uint32Array: 'u32', Uint16Array: 'u16' };
  const head = { meta, m: {} }; const bufs = []; let off = 0;
  for (const [name, o] of Object.entries(objs)) {
    head.m[name] = {};
    for (let [k, a] of Object.entries(o)) {
      if (k === 'idx' && a.length && Math.max.apply(null, [a.reduce((x, y) => Math.max(x, y), 0)]) < 65535) a = new Uint16Array(a);
      const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); head.m[name][k] = { o: off, n: a.length, t: T[a.constructor.name] }; bufs.push(b); off += b.length; const p = (4 - (off % 4)) % 4; if (p) { bufs.push(Buffer.alloc(p)); off += p; }
    }
  }
  let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const l = Buffer.alloc(4); l.writeUInt32LE(j.length); writeFileSync(file, Buffer.concat([l, j, ...bufs])); return 4 + j.length + off;
}
