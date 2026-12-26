/** 本機儲存；無法使用時遊戲仍可進行 */
export const store = { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 無法儲存 */ } } };
