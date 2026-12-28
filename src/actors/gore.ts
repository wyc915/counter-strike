import * as THREE from 'three';
import { BONES, boneId, PARENTS } from './body';
import type { Built } from './skins';
/** 斷肢的切面：上臂與大腿中段。順序與 core/limbs.ts 相同 */
export const SEAMS = [['armL', 'foreL', 'handL', .55], ['armR', 'foreR', 'handR', .55], ['thighL', 'shinL', 'footL', .52], ['thighR', 'shinR', 'footR', .52]] as const;
const CHAIN = SEAMS.map(([b]) => BONES.map((_, i) => { for (let k = i; k >= 0; k = PARENTS[k]) if (BONES[k] === b) return true; return false; })), BINS = 20;
interface Seam { /** 切點（靜止姿勢） */ c: THREE.Vector3; /** 往手腳末端的方向 */ u: THREE.Vector3; e1: THREE.Vector3; e2: THREE.Vector3; r: number[] }
const RAW = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, metalness: 0, side: THREE.DoubleSide });
/** 一種外觀的切割資料，所有同外觀的怪物共用；切好的網格只是另一份索引 */
export class Gore {
  private seams: Seam[]; private side = new Map<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, Uint8Array>(); private cuts = new Map<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>(); private caps: THREE.BufferGeometry[][] = [];
  constructor(private B: Built) {
    const A = B.A, up = new THREE.Vector3(0, 0, 1);
    this.seams = SEAMS.map(([a, b, , t]) => { const p = A.rest[boneId(a)], u = A.rest[boneId(b)].clone().sub(p), c = p.clone().addScaledVector(u, t); u.normalize(); const e1 = up.clone().addScaledVector(u, -up.dot(u)).normalize(); return { c, u, e1, e2: u.clone().cross(e1), r: [] }; });
    this.seams.forEach((s, l) => this.profile(s, l));
  }
  /** 每個頂點落在哪一肢的切面之外（1–4），0 為身體 */
  private sides(g: THREE.BufferGeometry) {
    const P = g.attributes.position; let o = this.side.get(P); if (o) return o; o = new Uint8Array(P.count); const I = g.attributes.skinIndex, W = g.attributes.skinWeight, v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) for (let l = 0; l < 4; l++) { let w = 0; for (let k = 0; k < 4; k++) if (CHAIN[l][I.getComponent(i, k)]) w += W.getComponent(i, k); if (w > .5 && v.fromBufferAttribute(P, i).sub(this.seams[l].c).dot(this.seams[l].u) > 0) { o[i] = l + 1; break; } }
    this.side.set(P, o); return o;
  }
  /** 沿切面量出肢體的輪廓，斷面才會剛好填滿 */
  private profile(s: Seam, l: number) {
    const from = (g?: THREE.BufferGeometry | null) => { if (!g) return []; const P = g.attributes.position, o = this.sides(g), I = g.index!.array, out: THREE.Vector3[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(); for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const x = I[i + k], y = I[i + (k + 1) % 3]; if (o[x] !== l + 1 || o[y] === l + 1) continue; a.fromBufferAttribute(P, x); b.fromBufferAttribute(P, y); const da = a.sub(s.c).dot(s.u), db = b.sub(s.c).dot(s.u); if (db < 0) out.push(a.lerp(b, da / (da - db)).clone()); } return out; };
    let q = from(this.B.skin.geo), k = 1; if (q.length < 12) { q = from(this.B.cloth?.geo); k = .92; } const m = q.reduce((t, p) => t.add(p), new THREE.Vector3()).divideScalar(q.length || 1); m.addScaledVector(s.u, -m.dot(s.u)); s.c.add(m);
    const r = new Array<number>(BINS).fill(0); for (const p of q) { p.sub(m); const x = p.dot(s.e1), y = p.dot(s.e2), n = Math.floor((Math.atan2(y, x) / 6.28319 + 1) * BINS) % BINS; r[n] = Math.max(r[n], Math.hypot(x, y) * k); }
    const mean = r.reduce((t, v) => t + v, 0) / Math.max(1, r.filter(v => v).length) || .045; for (let i = 0; i < BINS; i++) if (!r[i]) { let a = 1, b = 1; while (a < BINS && !r[(i - a + BINS) % BINS]) a++; while (b < BINS && !r[(i + b) % BINS]) b++; r[i] = -(((r[(i - a + BINS) % BINS] || mean) * b + (r[(i + b) % BINS] || mean) * a) / (a + b)); }
    s.r = r.map(v => Math.min(Math.abs(v), mean * 1.6));
  }
  private made(g: THREE.BufferGeometry, key: string, keep: (n: number[]) => boolean) {
    let m = this.cuts.get(g); if (!m) this.cuts.set(g, m = new Map()); let o = m.get(key); if (o) return o; const S = this.sides(g), I = g.index!.array, out: number[] = [];
    for (let i = 0; i < I.length; i += 3) if (keep([S[I[i]], S[I[i + 1]], S[I[i + 2]]])) out.push(I[i], I[i + 1], I[i + 2]);
    o = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) o.setAttribute(k, v); o.setIndex(out); m.set(key, o); return o;
  }
  /** 去掉已斷手腳後的身體；跨在切面上的三角形留在身體這側，形成參差的皮肉邊緣 */
  body(g: THREE.BufferGeometry, gone: number) { return gone ? this.made(g, `b${gone}`, n => n.filter(s => s && gone >> s - 1 & 1).length < 2) : g; }
  /** 只留一肢 */
  limb(g: THREE.BufferGeometry, l: number) { return this.made(g, `l${l}`, n => n.filter(s => s === l + 1).length > 1); }
  /** 血肉斷面，掛在該肢的第一根骨頭上；far 為掉下來那一側 */
  cap(l: number, far: boolean) {
    const s = this.seams[l], g = (this.caps[l] ??= [])[+far] ??= stump(s, far, l * 7 + +far * 3), m = new THREE.Mesh(g, RAW); m.position.copy(s.c).sub(this.B.A.rest[boneId(SEAMS[l][0])]); m.castShadow = false; m.receiveShadow = true; return m;
  }
}
/** 參差的肌肉、皮下脂肪、斷骨與垂下的筋肉 */
function stump(s: Seam, far: boolean, seed: number) {
  let n = seed * 91.7 + 1; const R = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647, P: number[] = [], C: number[] = [], I: number[] = [], size = s.r.reduce((a, b) => a + b, 0) / BINS, d = far ? -1 : 1, v = new THREE.Vector3(), c = new THREE.Color();
  const put = (a: number, r: number, h: number, hex: number, k = 1) => { v.set(0, 0, 0).addScaledVector(s.e1, Math.cos(a) * r).addScaledVector(s.e2, Math.sin(a) * r).addScaledVector(s.u, h * d); P.push(v.x, v.y, v.z); c.setHex(hex).multiplyScalar(k); C.push(c.r, c.g, c.b); return P.length / 3 - 1; };
  const N = BINS * 2, rad = (i: number) => { const x = i / 2 - .25, a = Math.floor(x), f = x - a; return s.r[(a + BINS) % BINS] * (1 - f) + s.r[(a + 1) % BINS] * f; }, rows: number[][] = [];
  for (const [k, h, j, hex] of [[1.0, -.30, 0, 0x240504], [1.0, .02, .10, 0x3a0a07], [.90, .10, .10, 0x7a4a2c], [.80, .04, .14, 0x5c0d09], [.60, .16, .22, 0x480806], [.42, .02, .16, 0x660f0b], [.24, .14, .08, 0x2c0403]] as const) { const row: number[] = []; for (let i = 0; i < N; i++) row.push(put((i + .5) / N * 6.28319, rad(i) * k * (1 - R() * .05), size * (h + (R() - .35) * j * 2), hex, .7 + R() * .6)); rows.push(row); }
  for (let j = 1; j < rows.length; j++) for (let i = 0; i < N; i++) { const a = rows[j - 1][i], b = rows[j - 1][(i + 1) % N], e = rows[j][i], f = rows[j][(i + 1) % N]; I.push(a, b, e, b, f, e); }
  // 斷骨：斜口、中間是骨髓
  const bone: number[][] = [[.22, 0, 0xa08a66], [.21, .52, 0xb9a67e], [.12, .50, 0x8a7350], [0, .34, 0x3a0a08]].map(([r, h, hex]) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.28319; return put(a, r * size, size * (h + (h > .4 ? Math.cos(a + seed) * .16 + (R() - .5) * .14 : 0)), hex, .75 + R() * .4); }));
  for (let j = 1; j < bone.length; j++) for (let i = 0; i < 10; i++) { const a = bone[j - 1][i], b = bone[j - 1][(i + 1) % 10], e = bone[j][i], f = bone[j][(i + 1) % 10]; I.push(a, b, e, b, f, e); }
  for (let q = 0; q < 7; q++) { const a = R() * 6.283, r = size * (.35 + R() * .5), L = size * (.35 + R() * .75), w = .10 + R() * .10, t = put(a + (R() - .5) * .8, r * (.8 + R() * .4), L, 0x300504), x = put(a - w, r, 0, 0x5c0d09), y = put(a + w, r, 0, 0x4a0806), z = put(a, r * .78, 0, 0x6a120c); I.push(x, y, t, y, z, t, z, x, t); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
