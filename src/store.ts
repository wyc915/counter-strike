/** 本機儲存；無法使用時遊戲仍可進行 */
export const store = { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 無法儲存 */ } } };
/** 換畫質要重新整理：記一次性的記號，重新整理後直接回遊戲首頁，不再從介紹頁開始 */
export const skipIntro = () => { try { sessionStorage.setItem('skip-intro', '1'); } catch { /* 無法儲存就從介紹頁開始 */ } };
export const skipped = () => { try { const on = !!sessionStorage.getItem('skip-intro'); sessionStorage.removeItem('skip-intro'); return on; } catch { return false; } };
