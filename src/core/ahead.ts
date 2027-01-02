/** 提早下載：建地圖會占住主執行緒好幾秒，這段時間交給背景執行緒下載，兩件事同時進行。
 *  files 的內容會交給 bytes()；cached 只放進瀏覽器快取，之後以一般方式載入圖片時不必再等網路。任何一步失敗，都照原本的方式下載。 */
const jobs = new Map<string, Promise<ArrayBuffer>>();
const CODE = `onmessage=e=>{postMessage(0);for(const [u,k] of e.data)fetch(u).then(r=>{if(!r.ok)throw r.status;return r.arrayBuffer()}).then(b=>k?postMessage([u,b],[b]):postMessage([u]),()=>postMessage([u,null]))}`;
/** 背景執行緒接手後完成；step 於每下載完一個檔案時呼叫，帶入已完成的比例 */
export function ahead(files: string[], cached: string[], step: (k: number) => void = () => { /* 不顯示進度 */ }): Promise<void> {
  const far = (u: string) => !u.startsWith('data:'), a = [...new Set(files.filter(far))], list = [...a.map(u => [new URL(u, location.href).href, 1]), ...[...new Set(cached.filter(far))].map(u => [new URL(u, location.href).href, 0])]; if (!list.length) return Promise.resolve();
  return new Promise(ok => {
    const late = setTimeout(ok, 400), ends = new Map<string, [(b: ArrayBuffer) => void, () => void]>(); let w: Worker, n = 0; try { w = new Worker(URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' }))); } catch { clearTimeout(late); ok(); return; }
    for (const u of a) { const p = new Promise<ArrayBuffer>((yes, no) => { ends.set(new URL(u, location.href).href, [yes, () => no(new Error(u))]); }); p.catch(() => { /* bytes() 會重新下載 */ }); jobs.set(u, p); }
    w.onerror = () => { clearTimeout(late); for (const [, no] of ends.values()) no(); w.terminate(); ok(); };
    w.onmessage = ({ data }: MessageEvent<0 | [string, (ArrayBuffer | null)?]>) => { if (!data) { clearTimeout(late); ok(); return; } const e = ends.get(data[0]); if (e) { if (data[1]) e[0](data[1]); else e[1](); } step(++n / list.length); if (n === list.length) w.terminate(); };
    w.postMessage(list);
  });
}
/** 取用提早下載的內容，只能取一次（之後使用的人可能會改動它）；沒有就是 undefined */
export function early(u: string) { const p = jobs.get(u); jobs.delete(u); return p; }
