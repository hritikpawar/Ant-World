// Some page hosts refuse unknown binary types. This turns the build's .bin and .exr files into JSON strings (base64).
import { readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
const dir = new URL('../dist/', import.meta.url), A = new URL('assets/', dir);
for (const f of readdirSync(A)) if (/\.(bin|exr)$/.test(f)) { writeFileSync(new URL(f + '.json', A), JSON.stringify(readFileSync(new URL(f, A)).toString('base64'))); unlinkSync(new URL(f, A)); }
const h = new URL('index.html', dir); writeFileSync(h, readFileSync(h, 'utf8').replace('<script type="module"', '<script>globalThis.__ANT_WRAP__ = 1;</script>\n  <script type="module"'));
