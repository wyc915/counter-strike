/** 瞄準鏡畫面：黑色鏡筒與準心（狙擊鏡為密位點，3 倍以下為圓環）。對局與試射場共用 */
const HALF = Math.tan(23 * Math.PI / 180);
/** 某倍率下畫面高度涵蓋的密位數；相機視角也用同一個換算，刻度才對得上實際距離 */
export const mils = (mag: number) => 2000 * HALF / mag;
/** 某倍率下相機的垂直視角（度） */
export const scopeFov = (mag: number) => 2 * Math.atan(HALF / mag) * 180 / Math.PI;
/** 準心的 SVG 內容：座標單位為密位。粗細與鏡筒以畫面高度的比例畫，換倍率時只有刻度跟著變 */
export function reticle(mag: number) {
  const k = mils(mag) / 84.8, n = (v: number) => +v.toFixed(3), R = n(39 * k), F = n(900 * k), w = (v: number) => n(v * k);
  const dots = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map(i => `<circle cx="${i}" cy="0" r="${w(.13)}"/><circle cx="0" cy="${i}" r="${w(.13)}"/>`).join('');
  if (mag < 3) return `<path fill-rule="evenodd" d="M${-F} ${-F}H${F}V${F}H${-F}ZM${R} 0A${R} ${R} 0 1 0 ${-R} 0A${R} ${R} 0 1 0 ${R} 0Z"/><path d="M${-R} 0H-60M60 0H${R}M0 60V${R}" stroke="#000" stroke-width="${w(.5)}"/><path d="M-60 0H-12M12 0H60M0 12V60" stroke="#000" stroke-width="${w(.12)}"/><circle r="12" fill="none" stroke="#000" stroke-width="${w(.16)}"/><circle r="${w(.16)}"/>`; // 低倍率：圓環加中心點，密位點會小到看不見
  return `<path fill-rule="evenodd" d="M${-F} ${-F}H${F}V${F}H${-F}ZM${R} 0A${R} ${R} 0 1 0 ${-R} 0A${R} ${R} 0 1 0 ${R} 0Z"/><path d="M${-R} 0H-6M6 0H${R}M0 ${-R}V-6M0 6V${R}" stroke="#000" stroke-width="${w(.55)}"/><path d="M-6 0H6M0-6V6" stroke="#000" stroke-width="${w(.07)}"/>${dots}`;
}
let drawn = 0;
/** 開鏡時顯示；mag 為 0 時收起 */
export function showScope(mag: number) {
  const e = document.getElementById('scope')!; e.toggleAttribute('hidden', !mag); if (!mag) return;
  if (drawn !== mag) { drawn = mag; const H = mils(mag); e.setAttribute('viewBox', `-.5 ${-H / 2} 1 ${H}`); e.setAttribute('preserveAspectRatio', 'xMidYMid meet'); /* 視框只留 1 寬：一律以畫面高度決定比例，超寬螢幕的刻度也正確 */ e.innerHTML = reticle(mag); }
}
