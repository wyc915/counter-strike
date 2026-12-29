"""把真人與怪物錄音整理成十種怪物的叫聲。

來源（皆為 OpenGameArt 的 CC0 作品，各自解壓到同一個目錄下的子目錄）：
  Zombies Sound Pack、Monster Sound Pack Volume 1、80 CC0 creature SFX
用法：python3 -I tools/monster_sounds.py <存放三包錄音的目錄> [輸出目錄 [只做哪幾種怪物…]]
輸出：src/assets/snd/beasts.mp3 與 beasts.json（每段的起點與長度），格式與 guns.* 相同

每種怪物有 idle（閒晃低吟）、alert（發現與追擊）、attack（出手）、hurt（中彈）、die（倒下）。
做法：變速改變體型感 → 疊上第二、三層錄音 → 喉音顫動與飽和 → 統一響度。
"""
import json, os, re, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = {os.path.splitext(f)[0].lower(): os.path.join(r, f) for r, _, fs in os.walk(sys.argv[1]) for f in fs if f.lower().endswith(('.wav', '.ogg')) and '__MACOSX' not in r}
_c = {}


def load(name):
    """讀成單聲道並切掉頭尾靜音"""
    if name not in _c:
        a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', FILES[name], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
        n = 441; e = np.sqrt((a[:len(a) // n * n].reshape(-1, n) ** 2).mean(1)); on = np.flatnonzero(e > e.max() * .02); a = a[max(0, on[0] - 1) * n:(on[-1] + 2) * n]; _c[name] = a / np.abs(a).max()
    return _c[name]


def pitch(x, k): return resample_poly(x, 1000, max(1, round(1000 * k)))
def filt(x, kind, f): return sosfilt(butter(2, f, kind, fs=SR, output='sos'), x)


def voice(layers, drive=1.6, low=0., cut=None, flutter=0., crisp=0., tail=.10, dur=None, seed=0):
    """layers: (檔名, 音高倍率, 音量, 延遲秒)；low 為胸腔共鳴，flutter 為喉頭顫動，crisp 補中頻，讓小喇叭也聽得到"""
    parts = [(int(d * SR), pitch(load(n), k) * v) for n, k, v, d in layers]; L = max(o + len(x) for o, x in parts); y = np.zeros(L)
    for o, x in parts: y[o:o + len(x)] += x
    if dur: y = y[:int(dur * SR)]
    t = np.arange(len(y)) / SR; r = np.random.default_rng(seed)
    if flutter: f = 24 + 9 * np.interp(t, np.linspace(0, t[-1], 9), r.random(9)); y *= 1 - flutter * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(f) / SR))
    if low: b = filt(y, 'lowpass', 170); y = y + low * b / (np.abs(b).max() + 1e-9) * np.abs(y).max()
    if crisp: b = filt(filt(np.tanh(y / np.abs(y).max() * 5), 'highpass', 320), 'lowpass', 3800); y = y + crisp * b / np.abs(b).max() * np.abs(y).max()
    y = np.tanh(filt(y, 'highpass', 38) / np.abs(y).max() * drive)
    if cut: y = filt(y, 'lowpass', cut)
    n = int(tail * SR); y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; y[:88] *= np.linspace(0, 1, 88)
    # 以最響 0.2 秒的能量統一響度，尖峰再限制
    w = int(.2 * SR); e = np.sqrt(np.convolve(y ** 2, np.ones(w) / w, 'same').max()); y *= .24 / e; return np.tanh(y * 1.1) / 1.1


Z = lambda n, k=1., v=1., d=0.: (f'zombie-{n}', k, v, d)
M = lambda n, k=1., v=1., d=0.: (f'monster-{n}', k, v, d)
C = lambda n, k=1., v=1., d=0.: (n, k, v, d)
S = {}


def beast(who, idle, alert, attack, hurt, die, **o):
    for mood, takes in dict(idle=idle, alert=alert, attack=attack, hurt=hurt, die=die).items(): S[f'{who}.{mood}'] = [voice(t, seed=i, **{**o, **({'tail': .35} if mood == 'die' else {})}) for i, t in enumerate(takes)]


beast('walker', [[Z(17, .92)], [Z(18, .9)], [Z(21, .94)]], [[Z(16, 1)], [Z(20, .95), Z(9, .9, .4)], [Z(1, .92)]], [[Z(12, .95)], [Z(13, .92)], [Z(10, .9)]], [[Z(3, .95)], [Z(6, .95)], [Z(5, .9)]], [[Z(16, .82), Z(15, .8, .5, .25)], [Z(17, .78), Z(23, .85, .4)]], flutter=.15)
beast('walker2', [[Z(16, .84)], [Z(21, .82), C('breath', .7, .3, .2)], [Z(17, .80)]], [[Z(15, .86), Z(1, .84, .5, .1)], [Z(23, .88)], [Z(9, .82)]], [[Z(14, .86)], [Z(2, .84)], [Z(19, .8)]], [[Z(4, .85)], [Z(7, .84)], [Z(22, .85)]], [[Z(18, .72), Z(20, .74, .5, .3)], [Z(21, .7), C('cough_03', .75, .3, .5)]], low=.1, flutter=.25, crisp=.3)
beast('runner', [[Z(9, 1.12), M(4, .9, .3)], [M(13, .95), Z(11, 1.1, .5)], [Z(19, 1.15)]], [[C('scream_01', .92), Z(9, 1.2, .5)], [C('scream_02', .95), M(3, 1, .4)], [Z(19, 1.3), M(12, .9, .7)]], [[M(15, 1.05), Z(11, 1.25, .5)], [M(16, 1), Z(13, 1.3, .5)], [M(14, 1.05), Z(24, 1.2, .6)]], [[M(10, 1), Z(24, 1.25, .7)], [M(8, 1.1), Z(5, 1.35, .6)], [M(9, 1.1), Z(11, 1.4, .5)]], [[C('scream_02', .74), Z(12, 1, .6, .2)], [Z(19, .92), M(1, .8, .7, .15)]], drive=2.)
beast('crawler', [[Z(8, 1.12, .8), C('breath', .85, .7)], [Z(19, 1.06), C('breath', .9, .5, .3)], [Z(10, 1.15)]], [[Z(12, 1.24), Z(9, 1.2, .5)], [Z(8, 1.2)], [Z(9, 1.3), M(12, 1.1, .4)]], [[Z(11, 1.2), M(17, 1.1, .4)], [Z(10, 1.3)], [Z(13, 1.32)]], [[Z(24, 1.35)], [Z(3, 1.35)], [Z(7, 1.2)]], [[Z(8, .98), C('breath', .7, .6, .5)], [Z(19, 1.02), Z(12, 1.05, .5, .3)]], flutter=.3)
beast('spitter', [[Z(20, .82), C('burble_01', .8, .7)], [Z(22, .78), C('burble_02', .8, .8, .1)], [Z(15, .85), C('burble_01', .7, .5, .2)]], [[Z(23, .86), C('burble_02', .95, .6)], [Z(14, .8), C('misc_05', .8, .5, .1)], [Z(1, .78), C('burble_01', 1, .6)]], [[C('cough_01', .75), C('burble_01', .9, .7, .1)], [C('cough_03', .72), C('burble_02', .85, .6)], [Z(14, .9), C('burp_02', .7, .5)]], [[Z(6, .8), C('burble_02', 1.1, .5)], [Z(5, .78), C('eat_02', .8, .5)], [C('cough_02', .7), Z(3, .8, .7)]], [[Z(16, .7), C('burble_01', .62, .9, .3)], [Z(18, .68), C('burble_02', .6, .9, .3)]], low=.1, flutter=.35, crisp=.3)
beast('bloater', [[Z(17, .64), C('burble_01', .6, .7)], [C('burp_02', .5), Z(21, .62, .7)], [Z(18, .60), C('burble_02', .55, .7, .2)]], [[Z(20, .62), M(2, .6, .6)], [Z(23, .6), C('burp_01', .5, .6, .1)], [Z(15, .62), C('monster_04', .8, .6)]], [[Z(14, .62), C('burp_01', .55, .7)], [Z(2, .6), M(5, .6, .5)], [Z(13, .62), M(3, .6, .4)]], [[Z(7, .62), C('misc_02', .7, .6)], [Z(5, .62)], [Z(4, .64), C('burp_01', .7, .4)]], [[Z(16, .55), C('burble_01', .5, .8, .5)], [Z(17, .54), C('burp_02', .42, .7, .4)]], low=.2, flutter=.3, crisp=.7, cut=5200)
beast('leaper', [[C('alien_03', .72), M(13, .8, .4)], [C('bug_04', .6), C('alien_02', .7, .7)], [M(4, .7), C('alien_02', .6, .8, .1)]], [[C('alien_01', .85), M(1, .95, .8)], [C('alien_04', .8), M(11, .9, .8)], [M(2, 1.1), C('scream_01', 1.1, .5)]], [[M(17, .95), C('alien_04', 1, .5)], [M(18, .95), C('scream_01', 1.2, .5)], [M(12, 1), C('alien_01', 1.05, .5)]], [[M(7, 1.05), C('hurt_02', .9, .5)], [M(10, 1.1), C('alien_05', .9, .4)], [M(6, 1.1)]], [[C('scream_01', .68), M(11, .7, .7, .2)], [C('alien_04', .52), M(1, .7, .8, .1)]], drive=2.1, flutter=.2)
beast('brute', [[Z(17, .62), M(9, .5, .3)], [Z(21, .60), C('monster_07', .9, .5)], [Z(18, .58)]], [[Z(16, .66), M(2, .62, .8)], [Z(1, .6), M(1, .6, .7)], [Z(20, .62), M(14, .58, .7)]], [[M(16, .62), Z(12, .66, .7)], [M(15, .6), Z(10, .62, .7)], [M(3, .6), Z(13, .6, .8)]], [[Z(3, .62), M(8, .62, .5)], [Z(6, .60), M(5, .65, .5)], [Z(5, .58)]], [[Z(16, .50), M(2, .48, .7, .2)], [Z(20, .5), Z(17, .5, .7, .5)]], low=.2, drive=2.1, flutter=.2, crisp=.8, cut=7000)
# 幾乎不出聲：平時只有悶在喉嚨裡的粗重呼吸，出手才低吼
beast('axeman', [[C('breath', .50), Z(17, .60, .10, .2)], [C('breath', .44)], [C('breath', .56), Z(18, .55, .08, .3)]], [[C('breath', .62), Z(2, .56, .55, .15)], [C('breath', .55), Z(13, .56, .55, .1)], [Z(10, .54, .7), C('breath', .6, .6)]], [[Z(12, .56), C('breath', .7, .4)], [Z(13, .54), M(9, .5, .3)], [Z(10, .52), M(5, .55, .3)]], [[Z(5, .56)], [Z(4, .54)], [Z(3, .55), M(8, .55, .3)]], [[Z(17, .48), C('breath', .42, .8, .7)], [Z(18, .46), C('breath', .40, .8, .9)]], low=.25, drive=1.7, flutter=.12, crisp=.35, cut=3600)
beast('tyrant', [[Z(17, .42), M(2, .4, .4, .3)], [Z(18, .40), C('monster_04', .55, .6)], [Z(21, .42), M(1, .4, .3, .4)]], [[M(2, .42), Z(16, .44, .9), C('scream_02', .42, .4, .1)], [M(1, .40), Z(20, .42, .9), M(14, .4, .6, .3)], [M(14, .42), M(3, .4, .8, .15), Z(15, .42, .9)]], [[M(16, .44), Z(12, .46, .8)], [M(15, .42), Z(19, .42, .7)], [M(5, .42), Z(9, .44, .8)]], [[Z(3, .44), M(8, .42, .6)], [Z(6, .42), M(9, .42, .5)], [Z(22, .42)]], [[M(2, .32), Z(16, .34, 1, .3), C('scream_02', .3, .4, .4)], [M(1, .32), Z(17, .32, 1, .4)]], low=.3, drive=2.4, flutter=.2, crisp=1., cut=6500)

# 其他怪物各自一檔，共用上面的工具
for f in sorted(os.listdir(os.path.join(ROOT, 'tools/voices'))):
    if f.endswith('.py') and (len(sys.argv) < 4 or f[:-3] in sys.argv[3:]): exec(compile(open(os.path.join(ROOT, 'tools/voices', f)).read(), f, 'exec'))
if len(sys.argv) > 3: S = {k: v for k, v in S.items() if re.sub(r'\d$', '', k.split('.')[0]) in sys.argv[3:]}

# ── 打包：開頭放對齊脈衝，與 guns.mp3 相同 ──
gap = int(.06 * SR); lead = np.zeros(int(.2 * SR)); lead[int(.1 * SR)] = .95; parts, at, idx = [lead], len(lead), {}
for k, v in S.items():
    idx[k] = []
    for x in v: idx[k].append([round(at / SR - .1, 5), round(len(x) / SR, 4)]); parts += [x, np.zeros(gap)]; at += len(x) + gap
all_ = np.concatenate(parts); out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'src/assets/snd')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', os.path.join(out, 'beasts.mp3')], input=all_.astype(np.float32).tobytes(), check=True)
json.dump(idx, open(os.path.join(out, 'beasts.json'), 'w'), separators=(',', ':'))
print(f'{at / SR:.1f}s', os.path.getsize(os.path.join(out, 'beasts.mp3')) // 1024, 'KB')
for k, v in S.items():
    r = []
    for x in v: F = np.abs(np.fft.rfft(x)) ** 2; fr = np.fft.rfftfreq(len(x), 1 / SR); r.append('%.2fs 峰%.2f 重心%4.0f 低頻%2.0f%%' % (len(x) / SR, np.abs(x).max(), (F * fr).sum() / F.sum(), 100 * F[fr < 200].sum() / F.sum()))
    print(k.ljust(15), ' | '.join(r))
