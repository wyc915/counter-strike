import { tr } from './lang';
import calm from './assets/music/calm.mp3?url';
import menu from './assets/music/menu.mp3?url';
import boss from './assets/music/boss.mp3?url';
import length from './assets/music/music.json';
import { songOut } from './audio';
import { bytes } from './core/bytes';
import { store } from './store';

/** 配樂（CC0，來源與循環處理見 tools/music.py） */
export type Song = keyof typeof SONGS;
const SONGS = { menu: { url: menu, vol: .8, fade: 2.5 }, calm: { url: calm, vol: .62, fade: 4 }, boss: { url: boss, vol: .85, fade: 1.2 } };
const LEVELS = [['關', 0], ['小', .4], ['中', .7], ['大', 1]] as const;
type Deck = { s: AudioBufferSourceNode; g: GainNode };
const files = new Map<Song, Promise<ArrayBuffer>>();
let first = true, level = LEVELS.findIndex(l => l[0] === store.get('music')), now: Song | null = null, deck: Deck | null = null;
if (level < 0) level = 2;
const fetchSong = (n: Song) => { let p = files.get(n); if (!p) { p = bytes(SONGS[n].url); p.catch(() => files.delete(n)); files.set(n, p); } return p; };
/** 不必等點擊就能先解碼；只留一首，拿去播放後就放掉（一首約 30 MB） */
let early: { n: Song; buf: Promise<AudioBuffer> } | null = null;
const decoded = (n: Song, ctx: BaseAudioContext) => { const e = early; if (e?.n === n) { early = null; return e.buf.catch(() => decode(n, ctx)); } return decode(n, ctx); };
const decode = (n: Song, ctx: BaseAudioContext) => fetchSong(n).then(b => ctx.decodeAudioData(b.slice(0)));
/** 淡出後釋放：解碼後的一首歌佔數十 MB，只留正在播的 */
function fade(d: Deck, ctx: AudioContext, s: number) { const t = ctx.currentTime; d.g.gain.cancelScheduledValues(t); d.g.gain.setTargetAtTime(0, t, s / 4); d.s.stop(t + s * 1.6); d.s.onended = () => { d.s.disconnect(); d.g.disconnect(); }; }
export const music = {
  get on() { return LEVELS[level][1] > 0; },
  get now() { return now; },
  get label() { return tr('音樂：{0}', tr(LEVELS[level][0])); },
  /** 切換音量：關、小、中、大 */
  next() { level = (level + 1) % LEVELS.length; store.set('music', LEVELS[level][0]); const o = songOut(); if (o) o.to.gain.setTargetAtTime(document.hidden ? 0 : LEVELS[level][1], o.ctx.currentTime, .08); if (!LEVELS[level][1]) this.play(null); return this.label; },
  /** 先下載，之後切換才不會等 */
  prefetch(...l: Song[]) { if (LEVELS[level][1]) for (const n of l) fetchSong(n).catch(() => 0); },
  /** 開頁就下載並解碼，第一次點擊時能立刻出聲 */
  ready(n: Song) { if (!LEVELS[level][1] || early) return; early = { n, buf: decode(n, new OfflineAudioContext(2, 1, 44100)) }; early.buf.catch(() => 0); },
  /** 換成指定的曲子，null 為安靜；每幀呼叫也沒關係。瀏覽器要等第一次點擊後才准出聲 */
  play(want: Song | null) {
    const o = songOut(); if (!o || !LEVELS[level][1]) want = null; if (want === now) return; now = want; if (!o) return; const { ctx, to } = o;
    if (deck) { fade(deck, ctx, want ? SONGS[want].fade : 2); deck = null; } if (!want) return; const S = SONGS[want]; to.gain.value = document.hidden ? 0 : LEVELS[level][1];
    const rise = first ? .4 : S.fade; decoded(want, ctx).then(buf => { if (now !== want || deck) return; const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = buf; s.loop = true; s.loopStart = .3; s.loopEnd = .3 + length[want]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(S.vol, t + rise); s.connect(g).connect(to); s.start(); deck = { s, g }; first = false; }).catch(() => { /* 下載或解碼失敗就沒有音樂，不影響遊戲 */ });
  },
};
document.addEventListener('visibilitychange', () => { const o = songOut(); if (o) o.to.gain.setTargetAtTime(document.hidden ? 0 : LEVELS[level][1], o.ctx.currentTime, .15); });
