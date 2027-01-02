import { early } from './ahead';
/** 讀取素材。試玩頁把模型內嵌成 data: 網址，而該頁不允許對它 fetch，因此自行解碼 */
export async function bytes(u: string): Promise<ArrayBuffer> {
  const had = early(u); if (had) try { return await had; } catch { /* 改用下面的方式再下載一次 */ }
  if (!u.startsWith('data:')) { const r = await fetch(u); if (!r.ok) throw new Error(`讀取失敗 ${r.status}：${u}`); return r.arrayBuffer(); }
  const s = atob(u.slice(u.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer;
}
