// 地被植物打包：Poly Haven（CC0）的 1K glTF → 找回葉片輪廓、逐株減面、小草與苔蘚拼成一叢 → src/assets/scene/flora.glb
// 用法：node tools/flora.mjs <來源資料夾> [輸出]；來源為 github.com/zuujis-cc0/polyhaven-models-nature* 的 <資產>/1k
// 鏡像的貼圖是 JPG，沒有透明度：黑底的用亮度去背，其餘從 arm 貼圖的底色分出葉片
// 需要（不列入專案相依）：npm i --no-save @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
import { Document, NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { meshopt, prune } from '@gltf-transform/functions';
import { readdirSync, readFileSync, statSync } from 'node:fs'; import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp';
const [src, out = 'src/assets/scene/flora.glb'] = process.argv.slice(2);
// 每件另附一份遠處用的簡化版，名稱加 _far。one＝單株的節點編號；patch＝[叢數, 每叢株數, 半徑 m, 可用節點, 放大]；cut＝去背方式；tri＝每件三角形上限；px＝貼圖邊長
const LIST = [
  { name: 'fern', from: 'fern_02', one: [0, 1, 2, 3], cut: 'rough', tri: 620, px: 512 },
  { name: 'nettle', from: 'nettle_plant', patch: [3, 4, .08, [0, 4, 5], 1], cut: 'black', tri: 2200, px: 512 },
  { name: 'dandelion', from: 'dandelion_01', one: [2, 3, 4], cut: 'black', tri: 520, px: 512 },
  { name: 'celandine', from: 'celandine_01', patch: [2, 5, .26, [0, 1, 4], 1.2], cut: 'black', tri: 900, px: 512 },
  { name: 'dock', from: 'weed_plant_02', one: [0, 1, 2], cut: 'black', tri: 460, px: 512 },
  { name: 'sedge', from: 'grass_medium_01', patch: [3, 12, .25, [2, 3, 4, 5, 6, 7], 1.25], cut: 'black', tri: 900, px: 512 },
  { name: 'tuft', from: 'grass_medium_02', one: [0, 1, 2, 3, 4], cut: 'black', tri: 420, px: 512 },
  { name: 'shrub', from: 'shrub_03', one: [0, 1, 2, 3], cut: 'ao', tri: 900, px: 512 },
  { name: 'heather', from: 'wild_rooibos_bush', one: [2, 3, 4], cut: 'black', tri: 900, px: 512 },
  { name: 'mossrock', from: 'rock_moss_set_02', one: [0, 1, 3, 5, 6], tri: 260, px: 1024 },
  { name: 'branch', from: 'dry_branches_medium_01', one: [0, 1, 2], tri: 320, px: 512 },
  { name: 'bark', from: 'bark_debris_01', one: [0, 1, 2, 3], tri: 130, px: 512 },
];
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), all = new Document(), scene = all.createScene('flora'), buffer = all.createBuffer();
all.createExtension(ALL_EXTENSIONS.find(e => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 一個節點的所有面，套用節點變換後底部中心移到原點 */
function read(n) { const P = [], N = [], U = [], I = [], m = n.getWorldMatrix(), v = [], ap = (a, w) => [0, 1, 2].map(i => m[i] * a[0] + m[4 + i] * a[1] + m[8 + i] * a[2] + (w ? m[12 + i] : 0)); for (const p of n.getMesh().listPrimitives()) { const b = P.length / 3, a = p.getAttribute('POSITION'), q = p.getAttribute('NORMAL'), u = p.getAttribute('TEXCOORD_0'); for (let i = 0; i < a.getCount(); i++) { P.push(...ap(a.getElement(i, v), 1)); const k = ap(q.getElement(i, v), 0), l = Math.hypot(...k) || 1; N.push(...k.map(x => x / l)); U.push(...u.getElement(i, v).slice(0, 2)); } for (const i of p.getIndices().getArray()) I.push(b + i); } const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); } for (let i = 0; i < P.length; i += 3) { P[i] -= (lo[0] + hi[0]) / 2; P[i + 1] -= lo[1]; P[i + 2] -= (lo[2] + hi[2]) / 2; } return { P, N, U, I, H: hi[1] - lo[1] }; }
/** 減面後丟掉沒用到的頂點；零碎的面太多、減不下來時，改用不顧接縫的減面 */
function thin(g, tri) { let I = Uint32Array.from(g.I); const P = Float32Array.from(g.P); for (const e of [.02, .06, .15, .4, 1]) { if (I.length / 3 <= tri * 1.1) break; [I] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, Float32Array.from(g.U), 2, [.6, .6], null, Math.floor(tri) * 3, e, []); } if (I.length / 3 > tri * 1.5) [I] = MeshoptSimplifier.simplifySloppy(Uint32Array.from(g.I), P, 3, null, Math.floor(tri) * 3, 1); const map = new Map(), o = { P: [], N: [], U: [], I: [] }; for (const i of I) { let k = map.get(i); if (k === undefined) { map.set(i, k = map.size); for (const [a, n] of [['P', 3], ['N', 3], ['U', 2]]) for (let j = 0; j < n; j++) o[a].push(g[a][i * n + j]); } o.I.push(k); } return o; }
function patch(parts, n, rad, big, R) { const o = { P: [], N: [], U: [], I: [] }; for (let k = 0; k < n; k++) { const g = parts[Math.floor(R() * parts.length)], a = R() * 6.283, d = Math.sqrt((k + R()) / n) * rad, x = Math.cos(k * 2.4) * d, z = Math.sin(k * 2.4) * d, s = big * (.75 + R() * .5) * (1.1 - .3 * d / rad), c = Math.cos(a), q = Math.sin(a), b = o.P.length / 3; for (let i = 0; i < g.P.length; i += 3) { o.P.push((g.P[i] * c + g.P[i + 2] * q) * s + x, g.P[i + 1] * s - .006, (g.P[i + 2] * c - g.P[i] * q) * s + z); o.N.push(g.N[i] * c + g.N[i + 2] * q, g.N[i + 1], g.N[i + 2] * c - g.N[i] * q); } o.U.push(...g.U); for (const i of g.I) o.I.push(b + i); } return o; }
/** 貼圖去背；透明處補上鄰近葉色，縮小後邊緣才不會發黑 */
async function picture(dir, cut, px) {
  const f = readdirSync(`${dir}/textures`), get = (re, s) => sharp(readFileSync(`${dir}/textures/${f.find(n => re.test(n))}`)).resize(s, s).removeAlpha().raw().toBuffer(); if (!cut) return sharp(await get(/_diff_/, px), { raw: { width: px, height: px, channels: 3 } }).webp({ quality: 74 }).toBuffer();
  const S = 1024, d = await get(/_diff_/, S), m = cut === 'black' ? d : await get(/_arm_/, S), A = new Float32Array(S * S), C = new Float32Array(S * S * 4); for (let i = 0; i < S * S; i++) { const r = m[i * 3], g = m[i * 3 + 1], b = m[i * 3 + 2]; A[i] = cut === 'black' ? step(10, 34, Math.max(r, g, b)) : cut === 'rough' ? 1 - step(205, 240, g) : step(90, 170, r); }
  for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) C[i * 4 + k] = d[i * 3 + k] * A[i], C[i * 4 + 3] = A[i];
  let lv = [{ s: S, c: C }]; while (lv.at(-1).s > 1) { const { s, c } = lv.at(-1), h = s / 2, n = new Float32Array(h * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let k = 0; k < 4; k++) n[(y * h + x) * 4 + k] = (c[(y * 2 * s + x * 2) * 4 + k] + c[(y * 2 * s + x * 2 + 1) * 4 + k] + c[((y * 2 + 1) * s + x * 2) * 4 + k] + c[((y * 2 + 1) * s + x * 2 + 1) * 4 + k]) / 4; lv.push({ s: h, c: n }); }
  const o = Buffer.alloc(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; for (let l = 0; l < lv.length; l++) { const { s, c } = lv[l], j = ((y >> l) * s + (x >> l)) * 4; if (c[j + 3] < (l ? .02 : .6)) continue; for (let k = 0; k < 3; k++) o[i * 4 + k] = Math.min(255, c[j + k] / c[j + 3]); break; } o[i * 4 + 3] = A[i] * 255; }
  return sharp(o, { raw: { width: S, height: S, channels: 4 } }).resize(px, px).webp({ quality: 74, alphaQuality: 80, exact: true }).toBuffer();
}
let sum = 0; for (const [q, L] of LIST.entries()) {
  const dir = `${src}/${L.from}/1k`, d = await io.read(`${dir}/${readdirSync(dir).find(f => f.endsWith('.gltf'))}`), ns = d.getRoot().listNodes().filter(n => n.getMesh()), R = rng(q * 97 + 5), img = await picture(dir, L.cut, L.px);
  const tex = all.createTexture(L.name).setImage(img).setMimeType('image/webp'), mat = all.createMaterial(L.name).setBaseColorTexture(tex).setRoughnessFactor(.9).setMetallicFactor(0); if (L.cut) mat.setAlphaMode('MASK').setAlphaCutoff(.4).setDoubleSided(true);
  let list; if (L.one) list = L.one.map(i => thin(read(ns[i]), L.tri)); else { const [n, k, r, use, big] = L.patch, parts = (use ?? ns.map((_, i) => i)).map(i => thin(read(ns[i]), Math.max(6, L.tri / k * 1.2))); list = Array.from({ length: n }, () => patch(parts, k, r, big, R)); }
  const at = (t, a) => all.createAccessor().setType(t).setArray(a).setBuffer(buffer), put = (g, n) => { const p = all.createPrimitive().setAttribute('POSITION', at('VEC3', Float32Array.from(g.P))).setAttribute('NORMAL', at('VEC3', Float32Array.from(g.N))).setAttribute('TEXCOORD_0', at('VEC2', Float32Array.from(g.U))).setIndices(at('SCALAR', Uint16Array.from(g.I))).setMaterial(mat); scene.addChild(all.createNode(n).setMesh(all.createMesh(n).addPrimitive(p))); };
  const far = list.map(g => thin(g, Math.max(60, L.tri * (L.name === 'sedge' ? .5 : .28)))); list.forEach((g, i) => { put(g, L.name + i); if (L.cut) put(far[i], `${L.name}${i}_far`); });
  sum += img.length; const ex = g => [0, 1, 2].map(a => { let l = 1e9, h = -1e9; for (let i = a; i < g.P.length; i += 3) { l = Math.min(l, g.P[i]); h = Math.max(h, g.P[i]); } return (h - l).toFixed(2); }).join('×'); console.log(L.name.padEnd(11), `${img.length >> 10} KB`, list.map((g, i) => `${g.I.length / 3}/${far[i].I.length / 3} 面 ${ex(g)}`).join('　'));
}
await all.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(out, all); console.log(out, (statSync(out).size / 1048576).toFixed(2), 'MB，貼圖', (sum / 1048576).toFixed(2));
