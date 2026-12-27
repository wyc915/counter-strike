/** 把 Mixamo 式骨架的 GLB 怪物轉成遊戲骨架可用的網格 → src/assets/ext/<名稱>.bin / .json，貼圖原稿 → tools/tex/<名稱>_<部位>.webp
 *  node tools/import_monster.mjs <來源.glb> <名稱> <身高 m> <部位,部位…（依網格順序）>
 *  只取網格、權重與貼圖；原檔附的動畫不使用。之後執行 node tools/bake_maps.mjs <名稱> */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder as M } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const [src, name, H, slots] = process.argv.slice(2), root = new URL('..', import.meta.url), parts = slots.split(','), G = JSON.parse(readFileSync(new URL('src/assets/humans.json', root), 'utf8')), BONES = G.bones; await M.ready;
const file = readFileSync(src), n = file.readUInt32LE(12), j = JSON.parse(file.subarray(20, 20 + n)), bin = file.subarray(28 + n);
const view = i => { const v = j.bufferViews[i], e = v.extensions?.EXT_meshopt_compression, o = v.byteOffset ?? 0; if (!e) return bin.subarray(o, o + v.byteLength); const out = new Uint8Array(e.count * e.byteStride), p = e.byteOffset ?? 0; M.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(p, p + e.byteLength), e.mode, e.filter); return out; };
const T = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1] }, S = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], d = view(a.bufferView), [f, s, m] = T[a.componentType], c = S[a.type], st = v.byteStride ?? v.extensions?.EXT_meshopt_compression?.byteStride ?? s * c, D = new DataView(d.buffer, d.byteOffset, d.byteLength), o = []; for (let k = 0; k < a.count; k++) for (let q = 0; q < c; q++) { const x = D[f]((a.byteOffset ?? 0) + k * st + q * s, true); o.push(a.normalized ? Math.max(-1, x / m) : x); } return o; };
/** 骨頭名稱對照；沒列到的（如頭頂）併入父骨頭 */
const side = q => ({ [`${q}UpLeg`]: 'thigh', [`${q}Leg`]: 'shin', [`${q}Foot`]: 'foot', [`${q}ToeBase`]: 'toe', [`${q}Shoulder`]: 'clav', [`${q}Arm`]: 'arm', [`${q}ForeArm`]: 'fore', [`${q}Hand`]: 'hand', ...Object.fromEntries(['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f, i) => [1, 2, 3].map(k => [`${q}Hand${f}${k}`, `f${i + 1}${k}`]))) });
const MAP = { Hips: 'hips', Spine: 'spine1', Spine1: 'spine2', Spine2: 'chest', Neck: 'neck', Head: 'head', ...Object.fromEntries(['Left', 'Right'].flatMap(q => Object.entries(side(q)).map(([a, b]) => [a, b + q[0]]))) };
const clean = s => MAP[s.replace(/^mixamorig:?/, '').replace(/_\d+$/, '')];
/** 綁定姿勢的關節位置：反向綁定矩陣（旋轉 × 等比縮放 × 位移）的原點 */
const joints = m => { const s2 = m[0] ** 2 + m[1] ** 2 + m[2] ** 2; return [0, 1, 2].map(r => -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14]) / s2); };
const meshes = j.nodes.filter(q => q.mesh !== undefined).map(q => { const p = j.meshes[q.mesh].primitives[0], sk = j.skins[q.skin], ibm = read(sk.inverseBindMatrices), names = sk.joints.map(i => clean(j.nodes[i].name)); return { names, at: names.map((_, i) => joints(ibm.slice(i * 16, i * 16 + 16))), idx: read(p.indices), pos: read(p.attributes.POSITION), nrm: read(p.attributes.NORMAL), uv: read(p.attributes.TEXCOORD_0), ji: read(p.attributes.JOINTS_0), jw: read(p.attributes.WEIGHTS_0), img: j.materials[p.material].pbrMetallicRoughness.baseColorTexture.index }; });
// 各網格量化後的座標不同，以共同的關節對齊到第一個網格，再縮放成指定身高、腳底貼地
const A = meshes[0]; for (const m of meshes) { const a = A.names.indexOf('footL'), b = A.names.indexOf('handR'), d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), s = d(A.at[a], A.at[b]) / d(m.at[a], m.at[b]), o = [0, 1, 2].map(k => A.at[a][k] - m.at[a][k] * s), f = p => p.map((x, k) => x * s + o[k % 3]); m.pos = f(m.pos); m.at = m.at.map(f); }
const ys = meshes.flatMap(m => m.pos.filter((_, i) => i % 3 === 1)), y0 = ys.reduce((a, b) => Math.min(a, b)), y1 = ys.reduce((a, b) => Math.max(a, b)), k = +H / (y1 - y0), fit = p => p.map((x, i) => (i % 3 === 1 ? x - y0 : x) * k); for (const m of meshes) { m.pos = fit(m.pos); m.at = m.at.map(fit); }
const rest = BONES.map(b => { const i = A.names.indexOf(b); return i < 0 ? null : A.at[i]; }), id = b => BONES.indexOf(b), mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
for (const s of ['L', 'R']) rest[id('twist' + s)] = mix(rest[id('fore' + s)], rest[id('hand' + s)], .5);
// 顎與眼：預設在頭部前下方，實際位置由外觀設定覆寫
const head = rest[id('head')]; rest[id('jaw')] = [0, head[1] + .02, head[2] + .02]; for (const [s, q] of [['L', 1], ['R', -1]]) rest[id('eye' + s)] = [q * .032, head[1] + .07, head[2] + .09];
const tip = BONES.map((b, i) => { const c = G.parents.indexOf(i), p = G.parents[i]; return c >= 0 && !/^(head|hand)/.test(b) ? rest[c] : b === 'head' ? [0, +H, head[2]] : /^hand/.test(b) ? rest[id('f31' + b.at(-1))] : mix(rest[p], rest[i], 1.8); });
const chunks = []; let at = 0; const put = a => { const pad = (4 - at % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; } const r = [at, a.length]; chunks.push(Buffer.from(a.buffer)); at += a.byteLength; return r; };
const out = { height: +H, rest, tip, parts: {} };
meshes.forEach((m, q) => {
  const N = m.pos.length / 3, lo = [0, 1, 2].map(c => Infinity), hi = [0, 1, 2].map(c => -Infinity); m.pos.forEach((x, i) => { lo[i % 3] = Math.min(lo[i % 3], x); hi[i % 3] = Math.max(hi[i % 3], x); });
  const bone = new Uint8Array(N * 4), w = new Uint8Array(N * 4); for (let i = 0; i < N; i++) { const s = [0, 1, 2, 3].map(c => m.jw[i * 4 + c]), t = s.reduce((a, b) => a + b); let left = 255; for (let c = 3; c >= 0; c--) { const b = m.names[m.ji[i * 4 + c]]; if (s[c] && !b) throw new Error('未對照的骨頭'); bone[i * 4 + c] = b ? id(b) : 0; } const o = [0, 1, 2, 3].sort((a, b) => s[a] - s[b]); o.forEach((c, r) => { const x = r === 3 ? left : Math.round(s[c] / t * 255); w[i * 4 + c] = x; left -= x; }); }
  const uv = m.uv.map((x, i) => i % 2 ? 1 - x : x), bad = uv.filter(x => x < -.001 || x > 1.001).length; if (bad) console.warn(parts[q], 'UV 超出範圍', bad);
  out.parts[parts[q]] = { lo, hi, pos: put(Uint16Array.from(m.pos, (x, i) => Math.round((x - lo[i % 3]) / (hi[i % 3] - lo[i % 3]) * 65535))), nrm: put(Int8Array.from({ length: N * 4 }, (_, i) => i % 4 === 3 ? 0 : Math.round(m.nrm[(i >> 2) * 3 + i % 4] * 127))), uv: put(Uint16Array.from(uv, x => Math.round(Math.min(1, Math.max(0, x)) * 65535))), bone: put(bone), weight: put(w), index: put(Uint16Array.from(m.idx)) };
  const im = j.images[(t => t.extensions?.EXT_texture_webp?.source ?? t.source)(j.textures[m.img])]; if (im.mimeType !== 'image/webp') throw new Error('貼圖請先轉為 webp'); writeFileSync(new URL(`tools/tex/${name}_${parts[q]}.webp`, root), view(im.bufferView)); console.log(parts[q], N, '頂點', m.idx.length / 3, '面');
});
const round = o => JSON.stringify(o, (_k, v) => typeof v === 'number' ? +v.toFixed(5) : v); writeFileSync(new URL(`src/assets/ext/${name}.bin`, root), Buffer.concat(chunks)); writeFileSync(new URL(`src/assets/ext/${name}.json`, root), round(out) + '\n'); console.log('共', at, 'bytes');
