/** 狙擊鏡畫面：黑色鏡筒、目鏡邊緣的陰影與密位點準心。對局與試射場共用 */
const HALF = Math.tan(23 * Math.PI / 180);
/** 某倍率下畫面高度涵蓋的密位數；相機視角也用同一個換算，刻度才對得上實際距離 */
export const mils = (mag: number) => 2000 * HALF / mag;
/** 某倍率下相機的垂直視角（度） */
export const scopeFov = (mag: number) => 2 * Math.atan(HALF / mag) * 180 / Math.PI;
/** 準心的 SVG 內容：座標單位為密位。外形以畫面高度的比例畫，換倍率時只有刻度跟著變 */
export function reticle(mag: number) {
  const k = mils(mag) / 100, R = 46 * k, n = (v: number) => +v.toFixed(3), far = 900 * k, post = 5.6; // 粗桿從最外側的密位點之後開始
  const ring = (r: number) => `M${n(-far)} ${n(-far)}H${n(far)}V${n(far)}H${n(-far)}ZM${n(r)} 0A${n(r)} ${n(r)} 0 1 0 ${n(-r)} 0A${n(r)} ${n(r)} 0 1 0 ${n(r)} 0Z`;
  const cross = (a: number, b: number) => `M${n(-b)} 0H${n(-a)}M${n(a)} 0H${n(b)}M0 ${n(a)}V${n(b)}`, thick = `${cross(post, R)}`, thin = `${cross(.5, post)}M0 ${n(-R)}V-.5`;
  const line = (d: string, w: number) => `<path d="${d}" stroke="#d6dccb" stroke-opacity=".34" stroke-width="${n(w + .22 * k)}"/><path d="${d}" stroke="#060705" stroke-width="${n(w)}"/>`;
  const dots = [1, 2, 3, 4, 5].flatMap(i => [[i, 0], [-i, 0], [0, i], [0, -i]]).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${n(.2 * k)}"/>`).join('');
  return `<defs><radialGradient id="scope-shade" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${n(R)}"><stop offset=".70" stop-opacity="0"/><stop offset=".88" stop-opacity=".38"/><stop offset=".97" stop-opacity=".88"/><stop offset="1"/></radialGradient></defs>`
    + `<g fill="none">${line(thick, .8 * k)}${line(thin, .16 * k)}</g><g fill="#ff4a30">${dots}</g>` // 夜間準心：密位點與中心以紅光照明
    + `<path d="M-.42 0H.42M0-.42V.42" stroke="#ff4a30" stroke-width="${n(.24 * k)}"/>`
    + `<g id="scope-eye"><circle r="${n(R * 1.12)}" fill="url(#scope-shade)"/></g><path fill-rule="evenodd" d="${ring(R)}"/>`
    + `<circle r="${n(R + .5 * k)}" fill="none" stroke="#3a3d36" stroke-width="${n(.35 * k)}"/><circle r="${n(R + 1.6 * k)}" fill="none" stroke="#191b17" stroke-width="${n(1.2 * k)}"/>`;
}
let drawn = 0;
/** 開鏡時顯示。dx、dy 為轉動視角時眼睛偏離鏡軸的程度（−1 到 1），邊緣陰影往反方向靠 */
export function showScope(mag: number, dx = 0, dy = 0) {
  const e = document.getElementById('scope')!; e.toggleAttribute('hidden', !mag); if (!mag) return;
  if (drawn !== mag) { drawn = mag; const H = mils(mag); e.setAttribute('viewBox', `-.5 ${-H / 2} 1 ${H}`); e.setAttribute('preserveAspectRatio', 'xMidYMid meet'); /* 視框只留 1 寬：一律以畫面高度決定比例，超寬螢幕的刻度也正確 */ e.innerHTML = reticle(mag); }
  const s = mils(mag) * .05; document.getElementById('scope-eye')!.setAttribute('transform', `translate(${(dx * s).toFixed(2)} ${(dy * s).toFixed(2)})`);
}
