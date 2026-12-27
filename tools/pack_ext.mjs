/** 壓縮外部模型的網格（meshopt，無損）→ 覆寫 src/assets/ext/*.bin，並在 json 記下 raw、pack；已壓縮的會略過。
 *  轉入模型後執行：node tools/pack_ext.mjs [怪物…]；載入時由 src/actors/unpack.ts 還原成原本的排列。 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder as E } from 'meshoptimizer';
await E.ready; const dir = new URL('../src/assets/ext/', import.meta.url), want = process.argv.slice(2);
for (const f of readdirSync(dir).filter(f => f.endsWith('.bin'))) {
  const name = f.slice(0, -4), J = new URL(name + '.json', dir), info = JSON.parse(readFileSync(J, 'utf8')); if (info.pack || want.length && !want.includes(name)) continue;
  const b = new Uint8Array(readFileSync(new URL(f, dir))), chunks = [], pack = []; let at = 0;
  for (const p of Object.values(info.parts)) {
    const n = p.pos[1] / 3, get = (o, l) => b.slice(o, o + l), idx = new Uint32Array(new Uint16Array(b.buffer, ...p.index)), pos = new Uint8Array(n * 8); for (let i = 0; i < n; i++) pos.set(get(p.pos[0] + i * 6, 6), i * 8);
    let [remap, tail] = E.reorderMesh(idx, true, true); for (let i = 0; i < n; i++) if (remap[i] === 0xffffffff) remap[i] = tail++; // 依使用順序重排，相鄰頂點相近才壓得小；未使用的頂點排到最後
    const move = (d, s) => { const o = new Uint8Array(d.length); for (let i = 0; i < n; i++) o.set(d.subarray(i * s, i * s + s), remap[i] * s); return o; };
    const put = (out, count, stride, data) => { pack.push([out, count, stride, at, data.length]); chunks.push(data); at += data.length; };
    put(p.pos[0], n, 8, E.encodeVertexBuffer(move(pos, 8), n, 8)); for (const k of ['nrm', 'uv', 'bone', 'weight']) put(p[k][0], n, 4, E.encodeVertexBuffer(move(get(p[k][0], n * 4), 4), n, 4));
    put(p.index[0], p.index[1], 2, E.encodeIndexBuffer(new Uint8Array(Uint16Array.from(idx).buffer), p.index[1], 2));
  }
  writeFileSync(new URL(f, dir), Buffer.concat(chunks)); writeFileSync(J, JSON.stringify({ ...info, raw: b.length, pack }) + '\n'); console.log(name, b.length, '→', at);
}
