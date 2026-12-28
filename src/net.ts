import { tr } from './lang';
/** 連線層：遊戲只認得 Link，換掉信令或傳輸方式不影響其他程式。 */
export type Msg = { t: string; [k: string]: unknown };
export interface Link {
  readonly host: boolean; readonly me: string; readonly code: string;
  /** 房主：送給指定玩家或全部；成員：送給房主 */ send(m: Msg, to?: string, fast?: boolean): void;
  onmsg: (from: string, m: Msg) => void; onleave: (id: string) => void; close(): void;
}
export const solo = (): Link => ({ host: true, me: 'me', code: '', send() { /* 單人 */ }, onmsg() { /* 單人 */ }, onleave() { /* 單人 */ }, close() { /* 單人 */ } });
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PREFIX = 'ruin-exit-';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), v => ABC[v % ABC.length]).join('');
/** 開發測試用：同一瀏覽器的多個分頁，以 ?net=tab 啟用 */
function tabs(code: string, host: boolean): Promise<Link> {
  const ch = new BroadcastChannel(PREFIX + code), me = host ? 'host' : newCode(), k: Link = { host, me, code, send(m, to) { ch.postMessage({ from: me, to: host ? to ?? '*' : 'hosttr(', m }); }, onmsg() { /* 由遊戲設定 */ }, onleave() { /* 由遊戲設定 */ }, close() { ch.postMessage({ from: me, to: host ? ')*' : 'host', bye: true }); ch.close(); } };
  ch.onmessage = e => { const { from, to, m, bye } = e.data; if (from === me || to !== me && to !== '*') return; if (bye) k.onleave(from); else k.onmsg(from, m); }; return Promise.resolve(k);
}
/** WebRTC 點對點：公用信令只用來交換連線資訊，遊戲資料直接在玩家之間傳送 */
async function rtc(code: string, host: boolean): Promise<Link> {
  const { Peer } = await import('peerjs'), env = import.meta.env, opt = env.VITE_PEER_HOST ? { host: env.VITE_PEER_HOST as string, port: +(env.VITE_PEER_PORT ?? 443), path: (env.VITE_PEER_PATH as string) ?? '/', secure: env.VITE_PEER_SECURE !== 'false' } : {};
  const peer = host ? new Peer(PREFIX + code, opt) : new Peer(opt); type Conn = ReturnType<typeof peer.connect>; const conns = new Map<string, { main?: Conn; fast?: Conn }>();
  const k: Link = { host, me: host ? 'host' : '', code, send(m, to, fast) { for (const [id, c] of conns) if (!to || to === id) { const q = fast && c.fast?.open ? c.fast : c.main; if (q?.open) q.send(m); } }, onmsg() { /* 由遊戲設定 */ }, onleave() { /* 由遊戲設定 */ }, close() { peer.destroy(); } };
  const wire = (c: Conn, id: string) => { const fast = c.label === 'fast', e = conns.get(id) ?? {}; e[fast ? 'fast' : 'main'] = c; conns.set(id, e); c.on('data', d => { const m = d as Msg; if (m && typeof m === 'object' && typeof m.t === 'string') k.onmsg(id, m); }); if (!fast) { const bye = () => { if (conns.delete(id)) k.onleave(id); }; c.on('close', bye); c.on('error', bye); c.peerConnection?.addEventListener('iceconnectionstatechange', () => { if (c.peerConnection.iceConnectionState === 'failed') bye(); }); } };
  return new Promise((ok, no) => {
    const timer = setTimeout(() => fail(new Error('timeout')), 15000), fail = (e: Error & { type?: string }) => { clearTimeout(timer); peer.destroy(); no(new Error(e.type === 'peer-unavailable' ? tr('找不到這個房號，請確認房主還在房間裡') : e.type === 'unavailable-id' ? tr('房號重複，請再建立一次') : tr('無法連線，請檢查網路後再試一次'))); }; peer.on('error', e => { if (!peer.destroyed && !conns.size) fail(e); });
    peer.on('open', id => { if (host) { clearTimeout(timer); peer.on('connection', c => c.on('open', () => wire(c, c.peer))); peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); }); ok(k); return; } (k as { me: string }).me = id; const c = peer.connect(PREFIX + code, { reliable: true, label: 'main' }); c.on('open', () => { clearTimeout(timer); wire(c, 'host'); const f = peer.connect(PREFIX + code, { reliable: false, label: 'fast' }); f.on('open', () => wire(f, 'host')); ok(k); }); });
  });
}
export const open = (code: string, host: boolean) => (import.meta.env.DEV && location.search.includes('net=tab') ? tabs : rtc)(code.toUpperCase(), host);
