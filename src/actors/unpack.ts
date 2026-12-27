import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** 由 tools/pack_ext.mjs 產生；pack 每筆為 [輸出位置, 個數, 每筆位元組, 壓縮資料位置, 長度] */
export interface Packed { raw: number; pack: number[][] }
/** 還原壓縮的網格。每筆 8 位元組的是座標（後 2 位元組為補齊），2 位元組的是索引 */
export async function unpack(info: Packed, src: ArrayBuffer): Promise<ArrayBuffer> {
  await MeshoptDecoder.ready; const out = new Uint8Array(info.raw);
  for (const [to, n, size, at, len] of info.pack) {
    const d = new Uint8Array(src, at, len);
    if (size === 2) MeshoptDecoder.decodeIndexBuffer(out.subarray(to, to + n * 2), n, 2, d);
    else if (size === 4) MeshoptDecoder.decodeVertexBuffer(out.subarray(to, to + n * 4), n, 4, d);
    else { const t = new Uint8Array(n * 8); MeshoptDecoder.decodeVertexBuffer(t, n, 8, d); for (let i = 0; i < n; i++) out.set(t.subarray(i * 8, i * 8 + 6), to + i * 6); }
  }
  return out.buffer;
}
