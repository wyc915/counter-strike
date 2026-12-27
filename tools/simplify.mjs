/** 供 import_monsters.py 呼叫：保留 UV 接縫的減面。stdin：[頂點數, 索引數, 目標索引數] uint32、位置 f32×3、屬性（法線＋UV）f32×5、索引 u32；stdout：新索引 u32 */
import { readFileSync, writeSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready; const b = readFileSync(0), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), [n, m, t] = new Uint32Array(a, 0, 3), P = new Float32Array(a, 12, n * 3), A = new Float32Array(a, 12 + n * 12, n * 5), I = new Uint32Array(a, 12 + n * 32, m);
const [o, e] = S.simplifyWithAttributes(I, P, 3, A, 5, [.4, .4, .4, .8, .8], null, t, 1); console.error('減面', m / 3, '→', o.length / 3, '誤差', e.toFixed(4));
const out = Buffer.from(o.buffer, o.byteOffset, o.byteLength); let k = 0; while (k < out.length) k += writeSync(1, out, k);
