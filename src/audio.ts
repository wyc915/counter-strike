import url from './assets/snd/guns.mp3?url';
import { bytes } from './core/bytes';
import index from './assets/snd/guns.json';

/** 槍聲與換彈聲取自真槍錄音（CC0，見 tools/gun_sounds.py），其餘由程式合成。 */
type Bank = { buf: AudioBuffer; base: number };
let ctx: AudioContext | null = null, out: GainNode, verb: ConvolverNode, loud: GainNode, duck: GainNode, hall: GainNode, indoor = false, bank: Bank | null = null;
const CLIPS = index as unknown as Record<string, [number, number][]>, lastTake: Record<string, number> = {};
/** 各槍的相對響度；槍口能量越大越響，經削波後聽感是更厚而不是破音 */
const LOUD: Record<string, number> = { glock17: 1.45, mp5a3: 1.35, m4a1: 2.1, m249: 2.0, akm: 2.25, deagle: 2.35, rem870: 2.6, m82a1: 3.2, scarl: 2.25, aug: 2.0, groza: 2.3, vector: 1.55, kar98k: 2.6, awm: 2.95, mg3: 2.25 };
let data: Promise<ArrayBuffer> | null = null;
/** 先下載音效檔；解碼要等使用者第一次點擊 */
export const fetchSounds = () => data ??= bytes(url);
async function decode(c: BaseAudioContext): Promise<Bank> {
  const buf = await c.decodeAudioData((await fetchSounds()).slice(0)), d = buf.getChannelData(0), n = buf.sampleRate * .17; let k = 0; // 檔頭的對齊脈衝，抵銷各瀏覽器不同的 mp3 解碼延遲
  for (let i = 1; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i;
  return { buf, base: k / buf.sampleRate };
}
/** 播放一段錄音，回傳音量節點；同名多段時不連續重複 */
function clip(name: string, t: number, vol: number, to: AudioNode, rate = 1, spread = .012): GainNode | null {
  const v = CLIPS[name]; if (!v || !bank || !ctx) return null; let i = Math.floor(Math.random() * v.length); if (v.length > 1 && i === lastTake[name]) i = (i + 1) % v.length; lastTake[name] = i;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bank.buf; s.playbackRate.value = rate * (1 + (Math.random() - .5) * 2 * spread); g.gain.value = vol; s.connect(g).connect(to); s.start(t, bank.base + v[i][0], v[i][1]); s.onended = () => g.disconnect(); return g;
}
function noise(c: AudioContext, s: number) { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
let nb: AudioBuffer;
export function unlock() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new AudioContext(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = .001; limit.release.value = .06; limit.connect(ctx.destination);
    duck = ctx.createGain(); comp.connect(duck).connect(limit); out = ctx.createGain(); out.gain.value = .6; out.connect(comp); nb = noise(ctx, 2);
    // 槍聲不經過一般音效的壓縮器，改走柔性削波：能推到滿刻度又不會爆音
    const shape = ctx.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) cv[i] = Math.tanh((i / 1024 - 1) * 4) * .94; shape.curve = cv; shape.oversample = '2x'; loud = ctx.createGain(); loud.gain.value = .25; loud.connect(shape).connect(limit);
    decode(ctx).then(b => { bank = b; }, () => { /* 下載失敗時沿用合成音效 */ });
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
const play = (f: (t: number) => void, delay = 0) => { if (ctx) f(ctx.currentTime + delay); };
export const sfx = {
  /** 在室內開槍時加上牆面回音 */
  room(on: boolean) { indoor = on; },
  /** 自己開槍：全音量，並短暫壓低其他聲音（震耳後的耳鳴感） */
  gun(id: string, size = 1) {
    if (!ctx) return; const t = ctx.currentTime + .001; if (!bank || !CLIPS[id]) { sfx.shot(size); return; }
    if (tailOf) { tailOf.gain.setTargetAtTime(tailOf.gain.value * .4, t + .05, .05); } tailOf = clip(id, t, LOUD[id] ?? 2, loud); if (indoor) clip(id, t, .5 + .3 * size, hall);
    const d = duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(.28, t, .004); d.setTargetAtTime(1, t + .22, .25 + .2 * size);
  },
  /** 槍械動作聲；沒有錄音時回傳 false */
  mech(id: string, act: string, vol = 1, d = 0) { if (!ctx) return false; return !!clip(CLIPS[`${id}.${act}`] ? `${id}.${act}` : act, ctx.currentTime + d, vol * 1.05, out, 1, .02); },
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
  growl: (type: string, x: number, z: number) => near(x, z, type === 'tyrant' ? 26 : 8, t => { const [f, d, v, q] = ({ walker: [72, 1.1, .8, 520], runner: [150, .8, .9, 900], crawler: [95, .9, .6, 700], spitter: [55, 1.2, .8, 380], brute: [46, 1.3, 1.1, 330], tyrant: [34, 2.4, 1.6, 260] } as Record<string, number[]>)[type] ?? [70, 1, .8, 500]; throat(t, f, d, v, q); }),
  swing: (x: number, z: number) => near(x, z, 5, t => burst(t, .18, .35, 'bandpass', 500, 1600, 1)), slam: (x: number, z: number) => near(x, z, 14, t => { tone(t, 85, 28, .4, 1.1); burst(t, .35, .8, 'lowpass', 700, 90); }),
  /** 反胃蓄力後噴出 */ spit: (x: number, z: number) => near(x, z, 9, t => { throat(t, 90, .5, .7, 800); burst(t, .08, .7, 'lowpass', 900, 260); burst(t + .02, .34, .5, 'bandpass', 700, 2600, 1.3); for (let i = 0; i < 7; i++) tone(t + Math.random() * .3, 180 + Math.random() * 420, 90, .05, .16); }),
  /** 黏液拍地，接著冒泡腐蝕 */ splash: (x: number, z: number) => near(x, z, 9, t => { burst(t, .10, .9, 'lowpass', 2600, 240); burst(t + .02, .28, .5, 'bandpass', 1500, 420, 1.1); tone(t, 140, 55, .12, .5); for (let i = 0; i < 9; i++) burst(t + .05 + Math.random() * .4, .03, .16, 'bandpass', 1200 + Math.random() * 1800, 700, 4); hiss(t + .06, 4.2, .20); }),
  sizzle: (x: number, z: number, v = 1) => near(x, z, 7, t => hiss(t, .6, .3 * v)),
  flesh: (x: number, z: number) => near(x, z, 14, t => { burst(t, .06, .8, 'lowpass', 1600, 260); tone(t, 150, 60, .07, .5); }), wall: (x: number, z: number) => near(x, z, 10, t => { burst(t, .05, .5, 'bandpass', 2600, 900, 1); burst(t + .05, .22, .12, 'highpass', 2500, 1200); }), far: (x: number, z: number, size = 1, id = '') => near(x, z, 60, t => { const by = Math.hypot(x - ear.x, z - ear.z) < 14; if (clip(by && CLIPS[id] ? id : size > 1.2 ? 'far.heavy' : size < .7 ? 'far.pistol' : 'far.rifle', t, 1.5 * (.6 + size * .4), out)) return; burst(t, .12, 1.2 * size, 'lowpass', 3500, 300, .7, .8); tone(t, 130, 45, .12, .8 * size); }),
  step: (x: number, z: number, heavy = 0) => near(x, z, 2.5 + heavy * 14, t => { burst(t, .07, .22 + heavy * .6, 'lowpass', 900 - heavy * 500, 180); if (heavy) tone(t, 70, 32, .18, .7 * heavy); else burst(t + .02, .05, .07, 'highpass', 2600, 1800); }), hurt: () => play(t => { tone(t, 190, 70, .16, .7, 'triangle'); burst(t, .12, .6, 'lowpass', 900, 200); }), pick: () => play(t => { burst(t, .04, .35, 'bandpass', 1800, 900, 2); burst(t + .08, .05, .4, 'bandpass', 2600, 1500, 2); }), beat: () => play(t => { tone(t, 62, 38, .13, .8); tone(t + .17, 54, 34, .15, .6); }), kill: () => play(t => tone(t, 1250, 1240, .06, .12)),
  /** 風聲環境音 */ wind: (on: boolean) => { if (!ctx) return; if (!on) { amb?.stop(); amb = null; return; } if (amb) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); s.buffer = nb; s.loop = true; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = .05; l.frequency.value = .09; lg.gain.value = 170; l.connect(lg).connect(f.frequency); l.start(); s.connect(f).connect(g).connect(out); s.start(); amb = s; },
};
let amb: AudioBufferSourceNode | null = null, tailOf: GainNode | null = null;
