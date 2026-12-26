/** 全程式合成音效，不需下載音檔。 */
let ctx: AudioContext | null = null, out: GainNode, verb: ConvolverNode;
function noise(c: AudioContext, s: number) { const b = c.createBuffer(1, c.sampleRate * s, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
let nb: AudioBuffer;
export function unlock() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new AudioContext(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    out = ctx.createGain(); out.gain.value = .6; out.connect(comp).connect(ctx.destination); nb = noise(ctx, 2);
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate); // 開闊地回音
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 3.2) * .5 + (t > .28 && t < .34 ? .5 : 0) + (t > .61 && t < .7 ? .25 : 0)) * Math.min(1, t * 20); } }
    verb = ctx.createConvolver(); verb.buffer = ir; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; const g = ctx.createGain(); g.gain.value = .5; verb.connect(lp).connect(g).connect(out);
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
const play = (f: (t: number) => void, delay = 0) => { if (ctx) f(ctx.currentTime + delay); };
export const sfx = {
  /** size：1 為步槍彈，手槍約 .55 */
  shot: (size = 1) => play(t => { burst(t, .012, 1.6 * (.5 + size / 2), 'highpass', 3000, 1500, .7, .4); burst(t, .1 + .06 * size, 1.5 * (.5 + size / 2), 'lowpass', 7000, 350 / size, .7, 1); burst(t + .004, .12 + .2 * size, .55 * size, 'lowpass', 1200, 120, .7, .8); tone(t, 170 / Math.sqrt(size), 45 / size, .13, 1.1 * size); burst(t + .035, .03, .16, 'bandpass', 3800, 2600, 4); }),
  click: (d = 0, f = 3200, v = .3) => play(t => { burst(t, .025, v, 'bandpass', f, f * .7, 3); tone(t, f * .4, f * .3, .02, v * .3, 'square'); }, d),
  clack: (d = 0) => play(t => { burst(t, .05, .5, 'bandpass', 2100, 1100, 2); tone(t, 420, 190, .05, .25, 'triangle'); burst(t + .03, .03, .3, 'bandpass', 3600, 2500, 3); }, d),
  slide: (d = 0) => play(t => burst(t, .13, .16, 'bandpass', 1600, 3200, 1.2), d),
  ping: (dist: number) => play(t => { const v = Math.min(.5, 14 / (dist + 20)); [1180, 1933, 2870, 4120].forEach((f, i) => tone(t, f, f * .995, .9 / (i + 1), v / (i + 1.5))); }, dist / 340.3),
  casing: () => play(t => { for (let i = 0; i < 3; i++) tone(t + i * .07 + Math.random() * .02, 5200 + Math.random() * 1400, 4800, .05, .05 / (i + 1)); }, .55),
};
