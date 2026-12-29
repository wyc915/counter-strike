/** 供 tools/bake_maps.mjs 開啟：計算人物貼圖並交出原始像素 */
import * as THREE from 'three';
import { Arms } from '../src/actors/arms';
import { baker, loadBodies, setPhoto } from '../src/actors/body';
import { LOOKS, SOLDIER, STAGED } from '../src/actors/monsters';
import { SQUAD } from '../src/actors/squad';
import { buildLook } from '../src/actors/skins';
const r = new THREE.WebGLRenderer(), src = import.meta.glob('../tools/tex/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
await loadBodies(); await Promise.all(Object.entries(src).map(async ([k, u]) => { const t = await new THREE.TextureLoader().loadAsync(u); t.anisotropy = 4; setPhoto(k.split('/').pop()!.replace('.webp', ''), t); }));
export interface Out { name: string; hash: string; size: number; span: number; layers: Record<string, string> }
const b64 = (a: Uint8Array) => { let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
const run = (who: string) => {
  const out: Out[] = [];
  baker.on = (name, hash, t) => {
    const n = t.width, N = n * n, px = (i: number) => { const a = new Uint8Array(N * 4); r.readRenderTargetPixels(t, 0, 0, n, n, a, undefined, i); return a; }, ro = px(1), rough = new Uint8Array(N), h = new Uint16Array(N * 4), v = new Float32Array(N), gray = new Uint8Array(N);
    for (let i = 0; i < N; i++) rough[i] = ro[i * 4];
    r.readRenderTargetPixels(t, 0, 0, n, n, h, undefined, 2); for (let i = 0; i < N; i++) v[i] = THREE.DataUtils.fromHalfFloat(h[i * 4]);
    // 去掉極端值後把高度攤滿 8 位元
    const q = v.slice().sort(), lo = q[Math.floor(N * .0005)], hi = Math.max(lo + 1e-4, q[Math.floor(N * .9995)]); for (let i = 0; i < N; i++) gray[i] = Math.max(0, Math.min(255, Math.round((v[i] - lo) / (hi - lo) * 255)));
    out.push({ name, hash, size: n, span: +((hi - lo) * .012).toFixed(6), layers: { c: b64(px(0)), r: b64(rough), h: b64(gray), ...(t.textures[3] ? { n: b64(px(3)) } : {}) } });
  };
  if (who === 'arms') new Arms(r); else buildLook(r, who === 'soldier' ? SOLDIER : LOOKS[who] ?? STAGED[who] ?? SQUAD[who as keyof typeof SQUAD], 1024, who); return out.filter(o => o.name !== 'soldier-skin'); // 隊員各有自己的皮膚，只共用衣服與護甲
};
Object.assign(window, { bake: run, names: ['arms', ...Object.keys(LOOKS), ...Object.keys(STAGED), 'soldier', ...Object.keys(SQUAD)] });
