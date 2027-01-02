import url from './assets/snd/guns.mp3?url';
import type { Surf } from './world/skin';
import { bytes } from './core/bytes';
import index from './assets/snd/guns.json';
import beastUrl from './assets/snd/beasts.mp3?url';
import beastIndex from './assets/snd/beasts.json';

/** 槍聲與換彈聲取自真槍錄音（見 tools/gun_sounds.py），怪物叫聲取自真人與怪物錄音（見 tools/monster_sounds.py），皆為 CC0；其餘由程式合成。 */
type Bank = { buf: AudioBuffer; base: number };
let ctx: AudioContext | null = null, out: GainNode, verb: ConvolverNode, loud: GainNode, duck: GainNode, hall: GainNode, cue: GainNode, song: GainNode, indoor = false, bank: Bank | null = null, beasts: Bank | null = null;
const CLIPS = index as unknown as Record<string, [number, number][]>, CRIES = beastIndex as unknown as Record<string, [number, number][]>, lastTake: Record<string, number> = {};
/** 各槍的相對響度；槍口能量越大越響，經削波後聽感是更厚而不是破音 */
const LOUD: Record<string, number> = { glock17: 1.45, mp5a3: 1.35, m4a1: 2.1, m249: 2.0, akm: 2.25, deagle: 2.35, rem870: 2.6, m82a1: 3.2, scarl: 2.25, aug: 2.0, groza: 2.3, vector: 1.55, m10: 1.5, p90: 1.5, f2000: 2.0, stakeout: 2.8, kar98k: 2.6, awm: 2.95, mg3: 2.25 };
/** 沒有自己錄音的槍：借用構造相近的槍並調整音高；動作聲可逐項指定來源 */
const KIN: Record<string, { from: string; rate: number; acts?: Record<string, [string, number]> }> = {
  m10: { from: 'glock17', rate: .86, acts: { release: ['kar98k.index', 1.25], rackBack: ['m249.lidOpen', 1.35], rackGo: ['kar98k.rackGo', 1.2], slap: ['deagle.seat', 1.3], index: ['rem870.index', 1.3], seat: ['kar98k.seat', 1.2], dry: ['deagle.dry', 1.1] } },
  p90: { from: 'mp5a3', rate: 1.12, acts: { release: ['aug.release', 1.1], seat: ['aug.seat', 1.08] } },
  f2000: { from: 'aug', rate: 1.05 },
  stakeout: { from: 'rem870', rate: .93 },
};
/** 某個音效實際播放的錄音與速度；沒有則為 null */
export function take(name: string): [string, number] | null { if (CLIPS[name]) return [name, 1]; const [id, act] = name.split('.'), k = KIN[id]; if (!k) return null; const [n, r] = act ? k.acts?.[act] ?? [`${k.from}.${act}`, k.rate] : [k.from, k.rate]; return CLIPS[n] ? [n, r] : null; }
let data: Promise<ArrayBuffer> | null = null, cries: Promise<ArrayBuffer> | null = null;
/** 先下載音效檔；解碼要等使用者第一次點擊 */
export const fetchSounds = () => data ??= bytes(url);
export const fetchCries = () => cries ??= bytes(beastUrl);
async function decode(c: BaseAudioContext, file: () => Promise<ArrayBuffer>): Promise<Bank> {
  const buf = await c.decodeAudioData((await file()).slice(0)), d = buf.getChannelData(0), n = buf.sampleRate * .17; let k = 0; // 檔頭的對齊脈衝，抵銷各瀏覽器不同的 mp3 解碼延遲
  for (let i = 1; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i;
  return { buf, base: k / buf.sampleRate };
}
/** 播放一段錄音，回傳音量節點；同名多段時不連續重複 */
function clip(name: string, t: number, vol: number, to: AudioNode, rate = 1, spread = .012): GainNode | null {
  const own = take(name); if (own) { name = own[0]; rate *= own[1]; } const cry = !own, v = CLIPS[name] ?? CRIES[name], from = cry ? beasts : bank; if (!v || !from || !ctx) return null; let i = Math.floor(Math.random() * v.length); if (v.length > 1 && i === lastTake[name]) i = (i + 1) % v.length; lastTake[name] = i;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = from.buf; s.playbackRate.value = rate * (1 + (Math.random() - .5) * 2 * spread); g.gain.value = vol; s.connect(g).connect(to); s.start(t, from.base + v[i][0], v[i][1]); s.onended = () => g.disconnect(); return g;
}
function noise(c: AudioContext, s: number) { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
let nb: AudioBuffer;
/** 配樂的輸出點；第一次點擊前為 null */
/** 瀏覽器是否已准許出聲 */
export const awake = () => ctx?.state === 'running';
export const songOut = () => ctx && { ctx, to: song };
export function unlock() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new AudioContext(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = .001; limit.release.value = .06; limit.connect(ctx.destination);
    duck = ctx.createGain(); comp.connect(duck).connect(limit); out = ctx.createGain(); out.gain.value = .6; out.connect(comp); nb = noise(ctx, 2);
    // 槍聲不經過一般音效的壓縮器，改走柔性削波：能推到滿刻度又不會爆音
    const shape = ctx.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) cv[i] = Math.tanh((i / 1024 - 1) * 4) * .94; shape.curve = cv; shape.oversample = '2x'; loud = ctx.createGain(); loud.gain.value = .25; loud.connect(shape).connect(limit);
    cue = ctx.createGain(); cue.gain.value = .5; cue.connect(limit); // 命中提示不受開槍壓低影響
    song = ctx.createGain(); song.connect(limit); // 音樂和槍聲共用最後的限幅器，開槍時自然被壓低
    decode(ctx, fetchSounds).then(b => { bank = b; }, () => { /* 下載失敗時沿用合成音效 */ }); decode(ctx, fetchCries).then(b => { beasts = b; }, () => { cries = null; /* 同上 */ });
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate); // 開闊地回音
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 3.2) * .5 + (t > .28 && t < .34 ? .5 : 0) + (t > .61 && t < .7 ? .25 : 0)) * Math.min(1, t * 20); } }
    verb = ctx.createConvolver(); verb.buffer = ir; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; const g = ctx.createGain(); g.gain.value = .5; verb.connect(lp).connect(g).connect(out);
    // 室內回音：密集而短，另外接一條只給槍聲用
    const hr = ctx.createBuffer(2, ctx.sampleRate * 1.5, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = hr.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 4.6) * Math.min(1, t * 90); } }
    const hv = ctx.createConvolver(), hl = ctx.createBiquadFilter(), hg = ctx.createGain(); hv.buffer = hr; hl.type = 'lowpass'; hl.frequency.value = 2600; hg.gain.value = .5; hall = ctx.createGain(); hall.connect(hv).connect(hl).connect(hg).connect(limit);
  } catch { ctx = null; }
}
function burst(t: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = .7, wet = 0) {
  const c = ctx!, s = c.createBufferSource(); s.buffer = nb; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur); s.connect(f).connect(g).connect(out);
  if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(verb); } s.start(t, Math.random()); s.stop(t + dur + .02);
}
function tone(t: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02);
}
/** 依聽者位置決定音量與左右聲道；之後的 burst/tone 會走這個輸出 */
let ear = { x: 0, z: 0, yaw: 0 }; export const listen = (x: number, z: number, yaw: number) => { ear = { x, z, yaw }; };
function near(x: number, z: number, reach: number, f: (t: number) => void) {
  if (!ctx) return; const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz); if (d > reach * 6) return; const g = ctx.createGain(), p = ctx.createStereoPanner(), old = out; g.gain.value = Math.min(1, reach / (reach + d * 1.6)); p.pan.value = Math.max(-.85, Math.min(.85, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / (d + 1.5))); g.connect(p).connect(old); out = g; try { f(ctx.currentTime + d / 340); } finally { out = old; } setTimeout(() => p.disconnect(), 4000);
}
/** 喉音：低頻鋸齒波加上抖動與共振 */
function throat(t: number, f: number, dur: number, vol: number, formant: number) { const c = ctx!, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), b = c.createBiquadFilter(), g = c.createGain(), k = .9 + Math.random() * .2; o.type = 'sawtooth'; o.frequency.setValueAtTime(f * k, t); o.frequency.linearRampToValueAtTime(f * k * 1.35, t + dur * .35); o.frequency.exponentialRampToValueAtTime(f * k * .6, t + dur); l.type = 'square'; l.frequency.value = 23 + Math.random() * 14; lg.gain.value = f * .32; l.connect(lg).connect(o.frequency); b.type = 'bandpass'; b.frequency.setValueAtTime(formant, t); b.frequency.linearRampToValueAtTime(formant * 1.6, t + dur * .4); b.frequency.linearRampToValueAtTime(formant * .7, t + dur); b.Q.value = 2.2; g.gain.setValueAtTime(.0005, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .2); g.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(b).connect(g).connect(out); for (const q of [o, l]) { q.start(t); q.stop(t + dur + .05); } burst(t, dur, vol * .5, 'bandpass', formant * 2.4, formant * 1.4, 1.4); }
/** 腐蝕聲：高頻嘶聲加上細碎爆泡 */
function hiss(t: number, dur: number, vol: number) { burst(t, dur, vol, 'highpass', 5200, 3600); burst(t, dur * .8, vol * .5, 'bandpass', 2600, 1700, .8); for (let i = 0; i < dur * 9; i++) { const u = Math.random(); tone(t + u * dur, 260 + Math.random() * 620, 520 + Math.random() * 500, .03 + Math.random() * .03, vol * .55 * (1 - u)); } }
/** 距離對槍聲的影響：close、away 為近距離與遠距離錄音的比例，cut 為高頻截止（Hz），wet 為回音量 */
export function distant(d: number, blocked = false) { const k = Math.max(0, Math.min(1, (d - 8) / 47)), a = k * Math.PI / 2; return { close: Math.cos(a), away: Math.sin(a), cut: Math.max(650, (900 + 15000 * Math.exp(-d / 48)) * (blocked ? .4 : 1)), wet: Math.min(1.1, .12 + d / 110) * (blocked ? 1.3 : 1), vol: blocked ? .65 : 1 }; }
/** 各種腳步：v 為力道、p 為音高微調；reach 越大傳得越遠 */
const STEPS: Record<string, { reach: number; play: (t: number, v: number, p: number) => void }> = {
  boots: { reach: 8, play: (t, v, p) => { burst(t, .055, .42 * v, 'lowpass', 620 * p, 130); burst(t + .012, .05, .13 * v, 'bandpass', 1900 * p, 900, .9); burst(t + .05, .06, .03 * v, 'highpass', 3000, 2200); } },
  walker: { reach: 5, play: (t, v, p) => { burst(t, .07, .55 * v, 'lowpass', 480 * p, 120); burst(t + .06, .26, .25 * v, 'bandpass', 1100 * p, 520, .8); } }, // 拖著腳
  runner: { reach: 7, play: (t, v, p) => { burst(t, .035, .5 * v, 'bandpass', 1300 * p, 480, .8); tone(t, 120 * p, 55, .05, .32 * v); } }, // 赤腳拍地
  crawler: { reach: 4, play: (t, v, p) => { burst(t, .04, .5 * v, 'bandpass', 900 * p, 380, 1); burst(t + .05, .38, .32 * v, 'bandpass', 650 * p, 1300, .7); } }, // 手拍地後拖行
  spitter: { reach: 6, play: (t, v, p) => { burst(t, .08, .4 * v, 'lowpass', 420 * p, 100); burst(t + .03, .10, .22 * v, 'bandpass', 700 * p, 1900, 2.2); tone(t + .05, 190 * p, 90, .06, .14 * v); } }, // 濕黏
  bloater: { reach: 9, play: (t, v, p) => { tone(t, 92 * p, 44, .12, .22 * v); burst(t, .07, .45 * v, 'lowpass', 520 * p, 110); burst(t + .04, .14, .24 * v, 'bandpass', 620 * p, 1500, 2); tone(t + .09, 150 * p, 70, .08, .12 * v); } }, // 沉重又濕黏
  leaper: { reach: 6, play: (t, v, p) => { burst(t, .025, .34 * v, 'bandpass', 2300 * p, 1100, 1.6); burst(t + .03, .03, .26 * v, 'bandpass', 1700 * p, 800, 1.4); tone(t, 130 * p, 60, .05, .22 * v); } }, // 爪子刮地
  brute: { reach: 12, play: (t, v, p) => { tone(t, 78 * p, 36, .17, .26 * v); burst(t, .09, .4 * v, 'lowpass', 480, 100); burst(t + .05, .05, .12 * v, 'bandpass', 3100 * p, 2200, 3); burst(t + .11, .04, .07 * v, 'bandpass', 3700 * p, 2600, 3); } }, // 護甲碰撞
  axeman: { reach: 11, play: (t, v, p) => { tone(t, 88 * p, 40, .15, .30 * v); burst(t, .08, .5 * v, 'lowpass', 520 * p, 100); const d = .10 + Math.random() * .06; burst(t + d, .46, .20 * v, 'bandpass', 2100 * p, 1500, 1.6); burst(t + d + .05, .38, .13 * v, 'bandpass', 4300 * p, 3500, 5); for (let i = 0; i < 4; i++) tone(t + d + Math.random() * .4, 2300 + Math.random() * 900, 2200, .05, .035 * v); } }, // 沉重腳步，接著斧頭刮過地面
  plod: { reach: 11, play: (t, v, p) => { tone(t, 88 * p, 40, .15, .30 * v); burst(t, .08, .5 * v, 'lowpass', 520 * p, 100); } }, // 沉重腳步，武器端在手上
  axerush: { reach: 14, play: (t, v, p) => { tone(t, 96 * p, 40, .13, .42 * v); burst(t, .07, .7 * v, 'lowpass', 700 * p, 110); burst(t + .03, .06, .14 * v, 'bandpass', 1700 * p, 800, .9); } },
  resident: { reach: 5, play: (t, v, p) => { burst(t, .06, .5 * v, 'lowpass', 560 * p, 130); burst(t + .05, .20, .2 * v, 'bandpass', 1300 * p, 640, .8); } }, // 鞋底拖地
  hound: { reach: 6, play: (t, v, p) => { for (const d of [0, .07]) { burst(t + d, .02, .26 * v, 'bandpass', 2700 * p, 1500, 1.8); tone(t + d, 150 * p, 70, .03, .12 * v); } } }, // 前後爪連續點地
  husk: { reach: 6, play: (t, v, p) => { burst(t, .05, .5 * v, 'bandpass', 950 * p, 330, .9); burst(t + .03, .08, .16 * v, 'bandpass', 1700 * p, 900, 1.8); tone(t, 105 * p, 50, .06, .25 * v); } }, // 濕黏的赤腳
  cow: { reach: 11, play: (t, v, p) => { for (const d of [0, .10]) { burst(t + d, .022, .5 * v, 'bandpass', 1250 * p, 640, 2); tone(t + d, 98 * p, 44, .10, .32 * v); } } }, // 蹄子敲地
  croc: { reach: 7, play: (t, v, p) => { burst(t, .05, .45 * v, 'lowpass', 600 * p, 120); tone(t, 80 * p, 40, .09, .2 * v); burst(t + .05, .42, .26 * v, 'bandpass', 820 * p, 520, .7); } }, // 爪子落地，肚皮與尾巴拖行
  ravager: { reach: 16, play: (t, v, p) => { tone(t, 76 * p, 30, .20, .34 * v); burst(t, .11, .5 * v, 'lowpass', 460, 80); burst(t + .04, .05, .12 * v, 'bandpass', 2600 * p, 1800, 3); burst(t + .10, .05, .08 * v, 'bandpass', 3300 * p, 2300, 3); } }, // 骨甲互相摩擦
  tyrant: { reach: 18, play: (t, v, p) => { tone(t, 68 * p, 26, .26, .36 * v); burst(t, .14, .5 * v, 'lowpass', 400, 70); burst(t + .05, .2, .12 * v, 'bandpass', 1200, 500, .8); } },
};
/** 怪物叫聲的情緒：閒晃、發現與追擊、出手、中彈、倒下 */
export type Mood = 'idle' | 'alert' | 'attack' | 'hurt' | 'die';
const LEVEL: Record<Mood, number> = { idle: .5, alert: 1, attack: 1.1, hurt: .85, die: 1.05 };
/** 各怪物叫聲的傳遠程度與音量；synth 為備用合成音 [音高, 長度, 音量, 共振頻率] */
const VOICES: Record<string, { reach: number; vol: number; synth: number[] }> = {
  axeman: { reach: 13, vol: 1.7, synth: [58, 1.3, .7, 300] }, walker: { reach: 9, vol: 1.5, synth: [72, 1.1, .8, 520] }, walker2: { reach: 9, vol: 1.6, synth: [64, 1.2, .8, 480] }, runner: { reach: 12, vol: 1.5, synth: [150, .8, .9, 900] }, crawler: { reach: 8, vol: 1.3, synth: [95, .9, .6, 700] }, spitter: { reach: 9, vol: 1.5, synth: [55, 1.2, .8, 380] },
  bloater: { reach: 12, vol: 1.8, synth: [62, 1, .9, 460] }, leaper: { reach: 13, vol: 1.3, synth: [185, .7, .8, 1300] }, brute: { reach: 16, vol: 2.1, synth: [46, 1.3, 1.1, 330] }, tyrant: { reach: 28, vol: 2.8, synth: [34, 2.4, 1.6, 260] },
  resident: { reach: 9, vol: 1.5, synth: [84, 1, .8, 560] }, resident2: { reach: 10, vol: 1.5, synth: [150, 1, .8, 820] }, hound: { reach: 12, vol: 1.5, synth: [170, .5, .8, 900] }, husk: { reach: 11, vol: 1.6, synth: [90, 1.2, .8, 700] }, cow: { reach: 16, vol: 2, synth: [70, 1.6, 1, 420] }, croc: { reach: 13, vol: 1.9, synth: [40, 1.3, 1, 260] }, ravager: { reach: 26, vol: 2.6, synth: [44, 2, 1.4, 340] },
};
let voiceT: number[] = [];
/** 運轉中的電鋸：每格更新，停止回報就自動靜音 */
interface Motor { o: OscillatorNode; sub: OscillatorNode; n: AudioBufferSourceNode; band: BiquadFilterNode; cut: BiquadFilterNode; g: GainNode; p: StereoPannerNode; at: number }
const motors = new Map<number, Motor>();
function startMotor(): Motor {
  const c = ctx!, o = c.createOscillator(), sub = c.createOscillator(), n = c.createBufferSource(), band = c.createBiquadFilter(), cut = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), a = c.createGain(), b = c.createGain(), e = c.createGain(), puff = c.createGain();
  o.type = 'sawtooth'; sub.type = 'square'; n.buffer = nb; n.loop = true; a.gain.value = .34; b.gain.value = .16; e.gain.value = .5; puff.gain.value = .5; band.type = 'bandpass'; band.Q.value = .8; cut.type = 'lowpass'; cut.Q.value = .5; g.gain.value = 0;
  o.connect(a).connect(cut); sub.connect(b).connect(cut); n.connect(band).connect(e).connect(cut); sub.connect(puff).connect(e.gain); cut.connect(g).connect(p).connect(out); o.start(); sub.start(); n.start(0, Math.random()); return { o, sub, n, band, cut, g, p, at: 0 };
}
const STEP = 2.6; let stepT: number[] = [], headT = -1;
const play = (f: (t: number) => void, delay = 0) => { if (ctx) f(ctx.currentTime + delay); };
export const sfx = {
  /** 在室內開槍時加上牆面回音 */
  room(on: boolean) { indoor = on; },
  /** 自己開槍：全音量，並短暫壓低其他聲音（震耳後的耳鳴感） */
  gun(id: string, size = 1) {
    if (!ctx) return; const t = ctx.currentTime + .001; if (!bank || !take(id)) { sfx.shot(size); return; }
    if (tailOf) { tailOf.gain.setTargetAtTime(tailOf.gain.value * .4, t + .05, .05); } tailOf = clip(id, t, LOUD[id] ?? 2, loud); if (indoor) clip(id, t, .5 + .3 * size, hall);
    const d = duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(.28, t, .004); d.setTargetAtTime(1, t + .22, .25 + .2 * size);
  },
  /** 槍械動作聲；沒有錄音時回傳 false */
  mech(id: string, act: string, vol = 1, d = 0) { if (!ctx) return false; return !!clip(take(`${id}.${act}`) ? `${id}.${act}` : act, ctx.currentTime + d, vol * 1.05, out, 1, .02); },
  /** 彈殼或鏈節落地，kind 為 brass.* */
  drop: (kind: string, x: number, z: number, v = 1) => near(x, z, 2.2, t => { clip(kind, t, .42 * v, out, 1, .07); }),
  /** size：1 為步槍彈，手槍約 .55（錄音尚未載入時使用） */
  shot: (size = 1) => play(t => { burst(t, .012, 1.6 * (.5 + size / 2), 'highpass', 3000, 1500, .7, .4); burst(t, .1 + .06 * size, 1.5 * (.5 + size / 2), 'lowpass', 7000, 350 / size, .7, 1); burst(t + .004, .12 + .2 * size, .55 * size, 'lowpass', 1200, 120, .7, .8); tone(t, 170 / Math.sqrt(size), 45 / size, .13, 1.1 * size); burst(t + .035, .03, .16, 'bandpass', 3800, 2600, 4); }),
  click: (d = 0, f = 3200, v = .3) => play(t => { burst(t, .025, v, 'bandpass', f, f * .7, 3); tone(t, f * .4, f * .3, .02, v * .3, 'square'); }, d),
  clack: (d = 0) => play(t => { burst(t, .05, .5, 'bandpass', 2100, 1100, 2); tone(t, 420, 190, .05, .25, 'triangle'); burst(t + .03, .03, .3, 'bandpass', 3600, 2500, 3); }, d),
  slide: (d = 0, v = .16) => play(t => burst(t, .13, v, 'bandpass', 1600, 3200, 1.2), d),
  /** 手掌或彈匣撞上槍身的悶響 */ thunk: (d = 0, v = 1) => play(t => { tone(t, 165, 72, .07, .5 * v, 'triangle'); burst(t, .045, .42 * v, 'lowpass', 1500, 320); }, d),
  /** 衣料與彈匣袋 */ rustle: (d = 0, v = 1) => play(t => { burst(t, .16, .085 * v, 'bandpass', 2600, 1300, .8); burst(t + .09, .12, .06 * v, 'bandpass', 3400, 1900, .8); }, d),
  /** 空彈匣落地 */ clatter: () => play(t => { [0, .09, .15].forEach((q, i) => { burst(t + q, .04, .2 / (i + 1), 'bandpass', 1900 + i * 500, 900, 2); tone(t + q, 520 + i * 130, 300, .05, .10 / (i + 1), 'triangle'); }); }),
  ping: (dist: number) => play(t => { const v = Math.min(.5, 14 / (dist + 20)); [1180, 1933, 2870, 4120].forEach((f, i) => tone(t, f, f * .995, .9 / (i + 1), v / (i + 1.5))); }, dist / 340.3),
  /** 隊友身上發出的聲音 */ at: (x: number, z: number, reach: number, f: () => void) => near(x, z, reach, f),
  /** 怪物叫聲：依情緒選錄音，越遠越悶、回音越重；blocked 為中間隔著牆。錄音未載入時用合成的低吼 */
  voice: (who: string, mood: Mood, x: number, z: number, blocked = false) => { const V = VOICES[who] ?? VOICES.walker, d = Math.hypot(x - ear.x, z - ear.z); if (!ctx || d > V.reach * 5) return;
    // 成群時只留最近發聲的幾個；倒下與出手優先
    const now = ctx.currentTime; voiceT = voiceT.filter(q => now - q < .7); if (voiceT.length >= (mood === 'die' || mood === 'attack' ? 7 : 4)) return; voiceT.push(now);
    near(x, z, V.reach, t => { const m = distant(d * 1.4, blocked), lp = ctx!.createBiquadFilter(), wet = ctx!.createGain(); lp.type = 'lowpass'; lp.Q.value = .4; lp.frequency.value = m.cut; wet.gain.value = m.wet * .7; lp.connect(out); lp.connect(wet).connect(verb); if (clip(`${who}.${mood}`, t, V.vol * LEVEL[mood] * m.vol, lp, 1, .06)) return; const [f, l, v, q] = V.synth; throat(t, f, mood === 'hurt' ? l * .4 : l, v * LEVEL[mood], q); }); },
  /** 電鋸引擎：rev 為轉速 0–1；bite 為正鋸進東西，轉速被拖慢、聲音變粗 */
  motor: (id: number, x: number, z: number, rev: number, bite = false) => {
    if (!ctx) return; const t = ctx.currentTime; for (const [k, q] of motors) if (t - q.at > 1.5) { q.o.stop(); q.sub.stop(); q.n.stop(); q.p.disconnect(); motors.delete(k); }
    const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz), reach = 9 + 11 * rev; let q = motors.get(id); if (!q) { if (d > 60 || motors.size >= 4) return; motors.set(id, q = startMotor()); } q.at = t;
    const f = (bite ? 88 : 41 + 82 * rev) * (1 + .03 * Math.sin(t * 9 + id) + .05 * (1 - rev) * Math.sin(t * 23) + (bite ? .09 * Math.sin(t * 31) : 0)), v = (.34 + .70 * rev) * (bite ? 1.25 : 1) * reach / (reach + d * 1.6) * Math.max(0, 1 - d / 75); q.o.frequency.setTargetAtTime(f, t, .05); q.sub.frequency.setTargetAtTime(f / 2, t, .05); q.band.frequency.setTargetAtTime(bite ? 2900 : 900 + 1500 * rev, t, .05); q.cut.frequency.setTargetAtTime(Math.min(distant(d * 1.4).cut, 1500 + 3600 * rev), t, .05); q.p.pan.setTargetAtTime(Math.max(-.85, Math.min(.85, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / (d + 1.5))), t, .05);
    q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(v, t, .06); q.g.gain.setTargetAtTime(0, t + .3, .08);
  },
  /** 鋸木刀劈中後來回鋸 */ rasp: (x: number, z: number) => near(x, z, 12, t => { burst(t, .12, .8, 'lowpass', 1100, 160); tone(t, 120, 45, .14, .5); [.09, .21, .33, .45].forEach((q, i) => { burst(t + q, .11, .42, 'bandpass', i % 2 ? 2500 : 1700, i % 2 ? 1800 : 2700, 2.4); burst(t + q, .10, .20, 'bandpass', 5200, 4300, 4); }); }),
  /** 屍體倒地 */ thud: (who: string, x: number, z: number) => near(x, z, (VOICES[who] ?? VOICES.walker).reach, t => { const k = who === 'tyrant' || who === 'ravager' ? 2 : ['brute', 'bloater', 'axeman', 'cow', 'croc'].includes(who) ? 1.5 : who === 'hound' ? .7 : 1; tone(t, 95 / k, 34, .13 * k, .7 * k); burst(t, .10 * k, .7, 'lowpass', 800 / k, 110); burst(t + .05, .16, .16, 'bandpass', 1500, 600, .9); }),
  /** 揮棒的破風聲 */ whoosh: (d = 0) => play(t => { burst(t, .24, .34, 'bandpass', 380, 1500, 1.1); burst(t + .06, .16, .16, 'bandpass', 900, 2600, 1.2); }, d), /** 別人揮棒 */ whooshAt: (x: number, z: number) => near(x, z, 6, t => burst(t + .12, .22, .34, 'bandpass', 420, 1500, 1.1)),
  /** 球棒打中：hard 為牆或金屬，否則是身體的悶響 */ thwack: (x: number, z: number, hard = false) => near(x, z, 9, t => { tone(t, hard ? 420 : 210, hard ? 260 : 70, .07, .8, 'triangle'); burst(t, .035, .9, 'bandpass', hard ? 1500 : 900, hard ? 800 : 300, 1.2); burst(t, .09, .7, 'lowpass', 900, 160); if (hard) tone(t, 640, 560, .10, .25); }),
  /** 長斧橫掃的低沉破風聲 */ cleave: (x: number, z: number) => near(x, z, 11, t => { burst(t, .34, .8, 'bandpass', 240, 1100, 1); burst(t + .05, .22, .3, 'bandpass', 800, 2600, 1.4); }), /** 斧頭砍進地面 */ hack: (x: number, z: number) => near(x, z, 15, t => { tone(t, 110, 34, .22, .9); burst(t, .03, 1, 'highpass', 2600, 1400); burst(t, .16, .7, 'lowpass', 1300, 140); [1480, 2310, 3570].forEach((f, i) => tone(t + .004, f, f * .985, .34 / (i + 1), .16 / (i + 1))); for (let i = 0; i < 6; i++) burst(t + .08 + Math.random() * .3, .03, .10, 'bandpass', 1500 + Math.random() * 1500, 900, 2); }),
  /** 無線電遭到攻擊：兩聲短促的警報，再遠也聽得到 */ alarm: () => play(t => { for (const q of [0, .2]) { tone(t + q, 1240, 1220, .11, .16, 'square'); tone(t + q, 930, 920, .11, .10, 'triangle'); } }),
  swing: (x: number, z: number) => near(x, z, 5, t => burst(t, .18, .35, 'bandpass', 500, 1600, 1)), slam: (x: number, z: number) => near(x, z, 14, t => { tone(t, 85, 28, .4, 1.1); burst(t, .35, .8, 'lowpass', 700, 90); }),
  /** 暴君吐出三團酸液 */ spew: (x: number, z: number) => near(x, z, 20, t => { burst(t, .14, 1, 'lowpass', 900, 130); burst(t + .02, .55, .8, 'bandpass', 480, 1900, 1.1); tone(t, 95, 38, .35, .8); for (let i = 0; i < 14; i++) tone(t + Math.random() * .5, 120 + Math.random() * 300, 70, .07, .2); }),
  /** 反胃蓄力後噴出 */ spit: (x: number, z: number) => near(x, z, 9, t => { if (!clip('spitter.attack', t, 1.6, out, 1.05, .05)) throat(t, 90, .5, .7, 800); burst(t, .08, .7, 'lowpass', 900, 260); burst(t + .02, .34, .5, 'bandpass', 700, 2600, 1.3); for (let i = 0; i < 7; i++) tone(t + Math.random() * .3, 180 + Math.random() * 420, 90, .05, .16); }),
  /** 涉水：腳入水的悶響、撥水聲與滴落；deep 0–1 為水深，越深越低沉、拖得越長 */ wade: (x: number, z: number, pace = 1, deep = .5) => near(x, z, 9, t => { const v = .7 * pace * (.8 + Math.random() * .3), p = 1.15 - deep * .45; burst(t, .09 + .06 * deep, .42 * v, 'lowpass', 900 * p, 170); burst(t + .03, .20 + .22 * deep, .30 * v, 'bandpass', 1150 * p, 480, .8); burst(t + .16, .22, .10 * v, 'highpass', 2600, 1700); for (let i = 0; i < 3; i++) burst(t + .14 + Math.random() * .34, .022, .07 * v, 'bandpass', 1300 + Math.random() * 1500, 800, 5); }),
  /** 子彈入水 */ plop: (x: number, z: number, v = 1) => near(x, z, 9, t => { burst(t, .035, .5 * v, 'highpass', 3200, 1500); burst(t + .008, .15, .5 * v, 'lowpass', 1500, 220); tone(t + .01, 420, 120, .08, .20 * v); burst(t + .10, .24, .12 * v, 'bandpass', 1900, 800, .9); }),
  /** 黏液拍地，接著冒泡腐蝕 */ splash: (x: number, z: number) => near(x, z, 9, t => { burst(t, .10, .9, 'lowpass', 2600, 240); burst(t + .02, .28, .5, 'bandpass', 1500, 420, 1.1); tone(t, 140, 55, .12, .5); for (let i = 0; i < 9; i++) burst(t + .05 + Math.random() * .4, .03, .16, 'bandpass', 1200 + Math.random() * 1800, 700, 4); hiss(t + .06, 4.2, .20); }),
  sizzle: (x: number, z: number, v = 1) => near(x, z, 7, t => hiss(t, .6, .3 * v)),
  /** 手腳被打斷：骨頭斷裂、皮肉撕開，再落下血水 */ sever: (x: number, z: number) => near(x, z, 14, t => { burst(t, .018, 1.1, 'highpass', 2400, 1500); burst(t + .03, .03, .8, 'bandpass', 1300, 700, 2.2); tone(t, 190, 48, .11, .9, 'triangle'); burst(t + .02, .20, .8, 'bandpass', 900, 260, .9); burst(t + .10, .24, .35, 'lowpass', 1500, 300); for (let i = 0; i < 5; i++) burst(t + .22 + Math.random() * .35, .03, .14, 'bandpass', 900 + Math.random() * 900, 500, 4); }),
  /** 起跳前的嘶吼 */ shriek: (x: number, z: number) => near(x, z, 22, t => { if (clip('leaper.alert', t, 1.8, out, 1.12, .05)) return; throat(t, 330, .62, 1.0, 2100); throat(t + .02, 247, .58, .7, 1500); burst(t + .05, .5, .22, 'bandpass', 2600, 4200, 2.2); }),
  /** 撲擊落地或摔落 */ land: (x: number, z: number) => near(x, z, 10, t => { tone(t, 120, 42, .14, .7); burst(t, .10, .7, 'lowpass', 900, 160); burst(t + .03, .12, .22, 'bandpass', 2000, 900, 1.2); }),
  /** 膿囊鼓脹：越來越高的咕嚕聲與嘶吼 */ fuse: (x: number, z: number) => near(x, z, 16, t => { if (!clip('bloater.alert', t, 2, out, 1.2, .04)) throat(t, 105, .8, 1.1, 720); for (let i = 0; i < 12; i++) tone(t + i * .062, 190 + i * 46, 330 + i * 70, .05, .16 + i * .018, 'triangle'); burst(t, .8, .30, 'bandpass', 500, 3200, 1.4); }),
  /** 膿囊爆炸：低頻衝擊、撕裂與血肉落地 */ boom: (x: number, z: number) => near(x, z, 34, t => { tone(t, 120, 24, .65, 1.6); burst(t, .02, 1.5, 'highpass', 2200, 1200); burst(t, .55, 1.5, 'lowpass', 2600, 90); burst(t + .02, .30, .8, 'bandpass', 1300, 260, .8); burst(t + .10, 1.3, .32, 'lowpass', 700, 80); for (let i = 0; i < 11; i++) burst(t + .35 + Math.random() * .9, .05, .22, 'lowpass', 900 + Math.random() * 1200, 200); }),
  flesh: (x: number, z: number) => near(x, z, 14, t => { burst(t, .06, .8, 'lowpass', 1600, 260); tone(t, 150, 60, .07, .5); }),
  /** 子彈打在不同表面：石材碎裂、木板悶裂、鐵板鏘響（偶爾跳彈）、玻璃清脆、布料與橡膠悶噗、泥土沉悶 */
  impact: (surf: Surf, x: number, z: number, v = 1) => near(x, z, surf === 'metal' || surf === 'glass' ? 13 : 10, t => { const k = .92 + Math.random() * .16;
    if (surf === 'wood') { tone(t, 330 * k, 150, .07, .55 * v, 'triangle'); tone(t, 760 * k, 520, .035, .28 * v, 'triangle'); burst(t, .045, .75 * v, 'bandpass', 1500 * k, 700, 1.4); burst(t + .012, .10, .22 * v, 'bandpass', 3200, 1500, 1); }
    else if (surf === 'metal') { burst(t, .018, .7 * v, 'highpass', 3800, 2600); [620, 1410, 2270, 3650, 5100].forEach((f, i) => tone(t, f * k, f * k * .985, .30 / (i * .55 + 1), .30 * v / (i * .7 + 1), i ? 'sine' : 'triangle')); if (Math.random() < .22) { tone(t + .03, 3400 * k, 1100, .42, .10 * v); burst(t + .03, .34, .10 * v, 'bandpass', 4200, 1500, 9); } }
    else if (surf === 'glass') { burst(t, .03, .8 * v, 'highpass', 5200, 3600); for (let i = 0; i < 7; i++) tone(t + .01 + Math.random() * .16, 2600 + Math.random() * 4200, 2500 + Math.random() * 3000, .05 + Math.random() * .10, .10 * v); burst(t + .04, .22, .20 * v, 'highpass', 6500, 5000); }
    else if (surf === 'soft') { burst(t, .055, .75 * v, 'lowpass', 900 * k, 220); tone(t, 170 * k, 80, .06, .4 * v); }
    else if (surf === 'soil') { burst(t, .08, .75 * v, 'lowpass', 1300 * k, 260); burst(t + .03, .16, .12 * v, 'bandpass', 2400, 1200, .8); }
    else { burst(t, .05, .6 * v, 'bandpass', 2600 * k, 900, 1); tone(t, 260 * k, 120, .035, .3 * v, 'triangle'); burst(t + .05, .22, .14 * v, 'highpass', 2500, 1200); } }),
  /** 別人開槍：近處聽到槍本身，越遠高頻越少、回音越重；blocked 為中間隔著建築 */
  far: (x: number, z: number, size = 1, id = '', blocked = false) => near(x, z, 60, t => {
    const c = ctx!, d = Math.hypot(x - ear.x, z - ear.z), m = distant(d, blocked), lp = c.createBiquadFilter(), wet = c.createGain(), v = 1.5 * (.6 + size * .4) * m.vol; lp.type = 'lowpass'; lp.Q.value = .4; lp.frequency.value = m.cut; wet.gain.value = m.wet; lp.connect(out); lp.connect(wet).connect(verb);
    const a = m.close > .05 && clip(id, t, v * m.close, lp), b = m.away > .05 && clip(size > 1.2 ? 'far.heavy' : size < .7 ? 'far.pistol' : 'far.rifle', t, v * m.away, lp); if (a || b) return;
    burst(t, .12, 1.2 * size * m.vol, 'lowpass', Math.min(3500, m.cut), 300, .7, .8); tone(t, 130, 45, .12, .8 * size * m.vol); }),
  /** 打中頭部：清脆的碎裂聲加上短促高音；armor 為打在頭盔上的金屬聲 */
  head: (armor = false) => { if (!ctx || ctx.currentTime - headT < .05) return; headT = ctx.currentTime; const old = out; out = cue; play(t => {
    if (armor) { [2350, 3720, 5480].forEach((f, i) => tone(t, f, f * .985, .34 / (i + 1), .30 / (i + 1))); burst(t, .03, .7, 'bandpass', 4200, 2600, 1.5); return; }
    burst(t, .022, 1.1, 'highpass', 3400, 2200); burst(t + .004, .07, .9, 'bandpass', 1500, 480, 1.2); tone(t, 210, 70, .08, .6); tone(t + .012, 1860, 1840, .11, .20, 'triangle'); tone(t + .012, 2790, 2770, .07, .09); }); out = old; },
  /** 腳步：who 為怪物種類，隊友與自己用 boots；pace 蹲走 .4、走 1、跑 1.6 */
  step: (x: number, z: number, who = 'boots', pace = 1) => { const S = STEPS[who] ?? STEPS.walker; if (!ctx || Math.hypot(x - ear.x, z - ear.z) > S.reach * 5) return;
    // 成群怪物同時踏步時，只留最先的幾個，避免糊成一片
    const now = ctx.currentTime; stepT = stepT.filter(q => now - q < .12); if (S.reach < 10 && who !== 'boots' && stepT.length >= 8) return; stepT.push(now); near(x, z, S.reach, t => S.play(t, STEP * pace * (.85 + Math.random() * .3), .9 + Math.random() * .2)); },
  hurt: () => play(t => { tone(t, 190, 70, .16, .7, 'triangle'); burst(t, .12, .6, 'lowpass', 900, 200); }), pick: () => play(t => { burst(t, .04, .35, 'bandpass', 1800, 900, 2); burst(t + .08, .05, .4, 'bandpass', 2600, 1500, 2); }), beat: () => play(t => { tone(t, 62, 38, .13, .8); tone(t + .17, 54, 34, .15, .6); }), kill: () => play(t => tone(t, 1250, 1240, .06, .12)),
  /** 風聲環境音 */ wind: (on: boolean) => { if (!ctx) return; if (!on) { amb?.stop(); amb = null; return; } if (amb) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); s.buffer = nb; s.loop = true; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = .05; l.frequency.value = .09; lg.gain.value = 170; l.connect(lg).connect(f.frequency); l.start(); s.connect(f).connect(g).connect(out); s.start(); amb = s; },
};
let amb: AudioBufferSourceNode | null = null, tailOf: GainNode | null = null;
