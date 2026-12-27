"""把真槍錄音整理成遊戲音效。

來源：The Free Firearm Sound Library（Ben Jaszczak 等人，CC0 1.0），逐檔說明見該庫的 Master Sheet。
用法：python3 -I tools/gun_sounds.py <錄音庫的 Master Tracks 目錄>
輸出：src/assets/snd/guns.mp3 與 src/assets/snd/guns.json（每段的起點與長度）

槍聲處理：射手後方與近距離兩組麥克風對齊疊合 → 壓縮與飽和（耳朵感受的大聲來自持續能量，不是尖峰）
→ 依口徑加上低頻衝擊 → 加上街道兩側樓房的反射與尾音。
"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 48000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(7)
DIRS = {'A': '1911', 'B': '1917', 'C': 'AK-47', 'D': 'AR-15', 'G': 'Carl Gustav M45_Swedish K', 'K': 'Model 12', 'M': 'Mosin Nagant', 'O': 'Nova', 'P': 'PPSh', 'W': 'Tikka', 'X': 'Walther PPQ'}
cache = {}


def load(name):
    if name not in cache:
        p = os.path.join(sys.argv[1], DIRS[name[0]], name + '.wav')
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        cache[name] = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    return cache[name]


def filt(x, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x, axis=0)
def onset(x, frac=.12): m = np.abs(x).max(1); return int(np.argmax(m > m.max() * frac))
def fade(x, out=.08, inn=0.):
    x = x.copy(); n = min(len(x), int(out * SR)); x[-n:] *= (np.cos(np.linspace(0, np.pi, n)) * .5 + .5)[:, None]
    if inn: k = int(inn * SR); x[:k] *= np.linspace(0, 1, k)[:, None]
    return x


def pitch(x, k):
    """k<1 變低變長"""
    if k == 1: return x
    n = int(round(100 / k)); return resample_poly(x, n, 100, axis=0)


def cut(name, t, dur, pre=.004):
    """取出某次事件：在 t 附近找起音，並保留極短的前緣"""
    x = load(name); a = max(0, int((t - .06) * SR)); w = x[a:a + int((dur + .3) * SR)]; i = max(0, onset(w[:int(.25 * SR)]) - int(pre * SR)); return w[i:i + int(dur * SR)]


def follow(x, att, rel):
    m = np.abs(x).max(1); e = np.empty_like(m); a, r = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR)); v = 0.
    for i, s in enumerate(m): v = s + (v - s) * (a if s > v else r); e[i] = v
    return e


def dense(x, k, cap, drive):
    """向上壓縮再飽和：把爆音後的燃氣聲與回音拉上來"""
    e = follow(x, .0006, .05); e /= e.max(); g = np.minimum((e + 1e-4) ** -k, cap); y = x * g[:, None]; y /= np.abs(y).max(); return np.tanh(y * drive) / np.tanh(drive)


def street():
    """十字路口兩側樓房：數次清楚的反射，接著是漸暗的漫射尾音"""
    n = int(2.4 * SR); ir = np.zeros((n, 2)); t = np.arange(n) / SR
    for ms, g, pan in ((38, .55, -.5), (61, .5, .6), (97, .42, -.7), (142, .36, .4), (205, .30, -.2), (288, .24, .7), (395, .18, -.6), (540, .13, .3), (720, .09, -.3)):
        i, w = int(ms / 1000 * SR), int((.004 + ms / 1000 * .06) * SR); s = rng.standard_normal((w, 2)) * np.exp(-np.linspace(0, 5, w))[:, None]; s = filt(s, 'lowpass', max(900, 6500 - ms * 9), 1); s *= g / np.sqrt((s ** 2).sum(0)); ir[i:i + w] += s * np.array([1 - max(0, pan), 1 + min(0, pan)])
    d = rng.standard_normal((n, 2)); lo, mi = filt(d, 'lowpass', 700), filt(d, 'lowpass', 2600); mix = np.exp(-t * 4)[:, None]
    ir += (lo * 1.3 * (1 - mix) + mi * mix) * (np.exp(-t * 2.6) * np.minimum(1, t / .05) * .0075)[:, None]; return ir


IR = street()


def thump(f0, f1, dur, n):
    t = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-t * 28); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4.2 / dur) * np.minimum(1, t / .0012); return np.repeat(s[:, None], 2, 1)


def shot(takes, dur, k=1., low=1., tail=1., drive=2.6, near=.55, bright=0.):
    """takes：[(後方麥克風, 時刻), (近距離麥克風, 時刻)]"""
    n = int(dur * SR); y = np.zeros((n, 2))
    for i, (name, t) in enumerate(takes):
        x = pitch(cut(name, t, dur + .2, .0015), k); x = x / np.abs(x).max(); x = x[:n]
        if i: x = filt(x, 'highpass', 180) * near
        y[:len(x)] += x
    y = filt(y, 'highpass', 45); y += filt(y, 'highpass', 1700, 1) * (1.5 + bright); dry = dense(y, .34, 7, drive)
    dry += filt(dry, 'highpass', 2200, 1) * (.8 + bright)
    dry += thump(150 * k, 52, .13 * low, n) * .30 * low
    wet = fftconvolve(filt(y / np.abs(y).max(), 'lowpass', 5200, 1), IR, axes=0)[:n]; wet *= .24 * tail / np.sqrt((wet[int(.05 * SR):int(.3 * SR)] ** 2).mean())  * .32
    z = dry * .9 + wet; z = np.tanh(z * 1.25); z /= np.abs(z).max(); return fade(z, min(.7, dur * .4)) * .97


def far(name, t, dur, k=1., cutoff=2600, tail=1.):
    """隔著街區聽到的槍聲：高頻被吸收，回音比直達聲明顯"""
    n = int(dur * SR); x = pitch(cut(name, t, dur + .1, .0015), k)[:n]; y = np.zeros((n, 2)); y[:len(x)] = x / np.abs(x).max(); y = dense(filt(y, 'lowpass', cutoff, 1), .3, 5, 1.8)
    wet = fftconvolve(y, IR, axes=0)[:n]; wet *= .13 * tail / np.sqrt((wet[int(.05 * SR):int(.3 * SR)] ** 2).mean()); z = np.tanh((y * .7 + wet) * 1.2); return fade(z / np.abs(z).max(), .8) * .9


def mech(name, t, dur, vol=.8, k=1., low=0., drive=1.8, pre=.006):
    """換彈動作聲：壓縮後金屬餘響更明顯，low 補上槍身的份量"""
    x = pitch(cut(name, t, dur, pre), k); x = filt(x, 'highpass', 70); x = dense(x / np.abs(x).max(), .22, 4, drive)
    if low: i = int(pre * SR); b = thump(190, 88, .05, len(x) - i) * low; x[i:] += b
    return fade(x / np.abs(x).max(), min(.09, dur * .3), .001) * vol


def brass(f, dur, vol, dull=0., n=3, seed=0):
    """彈殼落地：薄壁圓筒的非諧和共振，彈跳間隔逐次縮短"""
    r = np.random.default_rng(seed); L = int((dur + .45) * SR); y = np.zeros((L, 2)); at, gap, amp = 0., .13 + r.random() * .05, 1.
    for b in range(n):
        m = int(dur * SR); t = np.arange(m) / SR; s = np.zeros(m)
        for j, (q, a) in enumerate(((1, 1), (1.52, .7), (2.31, .8), (3.18, .5), (4.05, .35), (5.4, .2))): s += a * np.sin(2 * np.pi * f * q * (1 + r.uniform(-.03, .03)) * t + r.uniform(0, 6)) * np.exp(-t * (26 + j * 16 + dull * 160) * (1 + b * .4))
        s += r.standard_normal(m) * np.exp(-t * 900) * 1.2; i = int(at * SR); p = r.uniform(.6, 1); y[i:i + m] += (s * amp)[:, None][:L - i] * np.array([p, 1.6 - p]); at += gap; gap *= .62; amp *= .55
    return fade(y / np.abs(y).max(), .1) * vol


# ── 清單 ──
S = {}
R = lambda a, b: [a, b]
S['m4a1'] = [shot(R(('D_27', .5), ('D_31', 7.17)), 2.1, bright=.4), shot(R(('D_29', .63), ('D_32', .7)), 2.1, bright=.4), shot(R(('D_27', 4.78), ('D_31', 12.54)), 2.1, bright=.4)]
S['akm'] = [shot(R(('C_39', 3.76), ('C_25', 4.02)), 2.2, .93, 1.15, 1.05), shot(R(('C_42', 3.89), ('C_28', 7.14)), 2.2, .93, 1.15, 1.05), shot(R(('C_39', 7.26), ('C_25', 11.23)), 2.2, .93, 1.15, 1.05)]
S['glock17'] = [shot(R(('X_38', .91), ('X_39', 1.4)), 1.7, 1, .62, .7, 2.2), shot(R(('X_40', 1.75), ('X_41', 1.0)), 1.7, 1, .62, .7, 2.2), shot(R(('X_38', 6.29), ('X_39', 6.44)), 1.7, 1, .62, .7, 2.2)]
S['mp5a3'] = [shot(R(('G_26', .28), ('G_25', .19)), 1.6, 1.04, .6, .62, 2.1), shot(R(('G_32', 3.49), ('G_31', 3.5)), 1.6, 1.04, .6, .62, 2.1), shot(R(('G_26', 3.07), ('G_25', 2.97)), 1.6, 1.04, .6, .62, 2.1)]
S['deagle'] = [shot(R(('A_35', 1.54), ('M_20', 1.83)), 2.3, .84, 1.25, 1.1, 2.9, .7), shot(R(('A_36', 1.23), ('M_22', 1.18)), 2.3, .84, 1.25, 1.1, 2.9, .7), shot(R(('A_35', 5.45), ('M_20', 10.6)), 2.3, .84, 1.25, 1.1, 2.9, .7)]
S['rem870'] = [shot(R(('O_18', 1.48), ('K_22', .84)), 2.4, .92, 1.5, 1.15, 3), shot(R(('O_20', 1.14), ('K_22', 7.44)), 2.4, .92, 1.5, 1.15, 3), shot(R(('K_21', .68), ('K_19', .56)), 2.4, .92, 1.5, 1.15, 3)]
S['m249'] = [shot(R(('D_29', 5.57), ('D_31', .5)), 2.0, .95, 1.1, .95, 2.9), shot(R(('D_27', 10.16), ('D_32', 5.64)), 2.0, .95, 1.1, .95, 2.9), shot(R(('D_29', .63), ('D_31', 7.17)), 2.0, .95, 1.1, .95, 2.9)]
S['m82a1'] = [shot(R(('W_28', .72), ('M_22', 8.25)), 3.2, .70, 2.0, 1.5, 3.6, .8), shot(R(('B_18', 2.42), ('M_20', 18.73)), 3.2, .70, 2.0, 1.5, 3.6, .8)]
S['scarl'] = [shot(R(('D_29', .63), ('D_31', 12.54)), 2.0, .96, 1.1, 1, 2.6, .55, .2), shot(R(('D_27', 4.78), ('D_32', .7)), 2.0, .96, 1.1, 1, 2.6, .55, .2)]
S['aug'] = [shot(R(('D_27', .5), ('D_32', 5.64)), 2.0, 1.03, .9, 1, 2.5, .5, .5), shot(R(('D_29', 5.57), ('D_31', 7.17)), 2.0, 1.03, .9, 1, 2.5, .5, .5)]
S['groza'] = [shot(R(('C_42', 3.89), ('C_25', 11.23)), 2.1, .97, 1.2, 1, 3.0, .75, .5), shot(R(('C_39', 7.26), ('C_28', 7.14)), 2.1, .97, 1.2, 1, 3.0, .75, .5)]
S['vector'] = [shot(R(('A_35', 1.54), ('A_36', 1.23)), 1.5, .98, .85, .6, 2.2), shot(R(('A_35', 5.45), ('A_36', 1.23)), 1.5, .98, .85, .6, 2.2)]
S['kar98k'] = [shot(R(('W_28', .72), ('M_20', 1.83)), 2.6, .90, 1.4, 1.3, 3.0, .7, .3), shot(R(('B_18', 2.42), ('M_22', 1.18)), 2.6, .90, 1.4, 1.3, 3.0, .7, .3)]
S['awm'] = [shot(R(('W_28', .72), ('M_20', 10.6)), 3.0, .80, 1.7, 1.45, 3.4, .75, .6), shot(R(('B_18', 2.42), ('M_22', 8.25)), 3.0, .80, 1.7, 1.45, 3.4, .75, .6)]
S['mg3'] = [shot(R(('W_28', .72), ('D_31', .5)), 1.8, 1.0, 1.15, .95, 2.9, .6, .2), shot(R(('B_18', 2.42), ('D_32', 5.64)), 1.8, 1.0, 1.15, .95, 2.9, .6, .2)]
S['far.rifle'] = [far('D_25', .74, 2.4), far('C_17', .34, 2.4, .95)]
S['far.pistol'] = [far('X_31', 1.08, 1.9, 1, 3000, .8), far('G_13', 3.0, 1.9, 1, 3000, .8)]
S['far.heavy'] = [far('K_16', .96, 2.8, .9, 1900, 1.2), far('W_24', .77, 3.0, .75, 1700, 1.4)]
M = {
    'm4a1': dict(release=('D_5', 1.34, .22, .55), drag=('D_5', 1.42, .45, .5), index=('D_4', .95, .2, .4), seat=('D_4', 1.26, .4, .95, 1, .5), slap=('D_4', 1.26, .3, .7, .9, .5), bolt=('D_13', .38, .4, 1, 1, .4), rackBack=('D_6', .59, .4, .75), rackGo=('D_13', 1.24, .4, 1, 1, .4), dry=('D_16', .37, .16, .6), mode=('D_20', .36, .12, .5)),
    'akm': dict(release=('C_11', .3, .16, .6), drag=('C_11', .38, .35, .5), index=('C_10', .3, .12, .4, 1.12), seat=('C_10', .3, .3, 1, .94, .6), slap=('C_10', .3, .3, .8, .85, .6), bolt=('C_13', .21, .35, 1, .96, .5), rackBack=('C_12', .27, .34, .85), rackGo=('C_13', .21, .4, 1, .96, .5), dry=('C_7', .33, .16, .65), mode=('C_4', .46, .3, .75)),
    'glock17': dict(release=('X_5', 1.36, .16, .5), drag=('X_5', 1.42, .3, .4), index=('X_4', .92, .1, .35, 1.1), seat=('X_4', .92, .3, .9, 1, .4), slap=('X_4', 3.02, .3, .8, 1, .4), bolt=('X_17', 1.16, .3, 1, 1, .3), rackBack=('X_8', .87, .35, .7), rackGo=('X_11', .78, .3, .95, 1, .3), dry=('X_18', .59, .14, .5), mode=('D_20', .36, .12, .5)),
    'mp5a3': dict(release=('G_9', .46, .2, .55, 1.08), drag=('G_9', 1.21, .3, .5, 1.05), index=('G_8', .52, .12, .4, 1.15), seat=('G_8', .52, .32, .95, 1.05, .4), slap=('G_3', .71, .3, 1, 1.08, .3), bolt=('G_3', .71, .3, 1, 1.08, .3), rackBack=('G_10', .28, .5, .8, 1.08), rackGo=('G_3', 2.4, .32, 1, 1.05, .3), dry=('C_7', .33, .14, .5, 1.15), mode=('D_20', .36, .12, .5, .95)),
    'deagle': dict(release=('A_5', .2, .22, .55, .92), drag=('A_5', .3, .35, .45, .92), index=('A_4', .9, .1, .4, 1.0), seat=('A_4', .9, .32, 1, .88, .6), slap=('A_4', 2.97, .3, .9, .88, .6), bolt=('A_17', .9, .36, 1, .84, .6), rackBack=('A_8', .51, .4, .8, .86), rackGo=('A_11', .76, .36, 1, .84, .6), dry=('X_18', .59, .16, .55, .85), mode=('D_20', .36, .12, .5)),
    'm249': dict(release=('P_7', .15, .3, .65, .9), drag=('P_7', .57, .35, .55, .88), index=('G_8', 1.89, .16, .5, .9), seat=('P_6', .54, .45, 1, .82, .7), slap=('P_6', 2.54, .3, .8, .85, .6), bolt=('G_3', 2.4, .4, 1, .85, .5), rackBack=('P_8', .85, .6, .9, .88), rackGo=('G_3', .71, .4, 1, .85, .5), lidOpen=('G_2', .94, .4, .8, 1.1), lidShut=('G_3', .71, .45, 1, .72, .9), dry=('G_3', 2.4, .3, .9, .9, .5), mode=('C_4', 2.73, .3, .7)),
    'm82a1': dict(release=('W_5', 1.08, .3, .7, .8), drag=('W_5', 1.2, .45, .55, .78), index=('W_4', 1.01, .2, .5, .85), seat=('C_10', .3, .4, 1, .68, .9), slap=('C_10', .3, .35, .9, .72, .8), bolt=('W_12', .53, .5, 1, .72, .8), rackBack=('W_9', .43, .55, .95, .74, .3), rackGo=('W_12', 2.46, .5, 1, .7, .9), dry=('C_7', .33, .2, .75, .8), mode=('C_4', 3.76, .3, .7, .9)),
    'rem870': dict(rackBack=('O_4', 1.09, .34, 1, .96, .4), rackGo=('K_5', 1.1, .34, 1, .96, .5), seat=('K_3', 1.91, .3, .85, 1, .3), index=('K_3', 1.34, .22, .7), dry=('O_8', .25, .18, .7), mode=('D_20', .36, .12, .5)),
}
V = lambda g, k, **o: {a: (*v[:3], v[3] if len(v) > 3 else .8, round((v[4] if len(v) > 4 else 1) * k, 2), *v[5:]) for a, v in {**M[g], **o}.items()}  # 由相近的槍調整音高
M['scarl'] = V('m4a1', .92); M['aug'] = V('m4a1', 1.06, rackBack=('G_10', .28, .5, .8, 1.0), slap=('G_3', .71, .3, 1, 1.0, .3)); M['groza'] = V('akm', 1.05); M['vector'] = V('mp5a3', .92)
M['awm'] = dict(release=('W_5', 1.08, .3, .7, .95), drag=('W_5', 1.2, .45, .55, .92), index=('W_4', 1.01, .2, .5, .95), seat=('W_4', 1.01, .35, 1, .85, .6), slap=('C_10', .3, .35, .9, .8, .6), bolt=('W_12', .53, .45, 1, .88, .5), rackBack=('W_9', .43, .5, .95, .9, .3), rackGo=('W_12', 2.46, .45, 1, .88, .6), dry=('C_7', .33, .2, .7, .9), mode=('C_4', 3.76, .3, .7))
M['kar98k'] = V('awm', 1.12, seat=('K_3', 1.91, .3, .85, 1.1, .3), index=('W_4', 1.01, .2, .6, 1.1)); M['mg3'] = V('m249', 1.06)
for g, d in M.items():
    for a, v in d.items(): S[f'{g}.{a}'] = [mech(v[0], v[1], v[2], *v[3:6])]
S['belt'] = [mech('C_16', t, .16, .6, 1.25) for t in (.53, 1.11, 1.93, 2.59)]
S['brass.small'] = [brass(4300, .22, .8, .1, 3, s) for s in (1, 2, 3)]
S['brass.rifle'] = [brass(3250, .30, .85, 0, 3, s) for s in (4, 5, 6)]
S['brass.steel'] = [brass(3500, .16, .75, .5, 3, s) for s in (7, 8)]
S['brass.big'] = [brass(1850, .55, 1, 0, 4, s) for s in (9, 10)]
S['brass.hull'] = [filt(brass(1500, .10, 1, 1, 3, s), 'lowpass', 3200) for s in (11, 12)]
S['brass.link'] = [brass(5600, .09, .5, .6, 2, s) for s in (13, 14, 15)]

# ── 打包：開頭放一個對齊脈衝，播放端用它抵銷 mp3 的編碼延遲 ──
gap = int(.06 * SR); lead = np.zeros((int(.2 * SR), 2)); lead[int(.1 * SR)] = .95; parts, at, idx = [lead], len(lead), {}
for k, v in S.items():
    idx[k] = []
    for x in v: idx[k].append([round((at / SR) - .1, 5), round(len(x) / SR, 4)]); parts += [x, np.zeros((gap, 2))]; at += len(x) + gap
all_ = np.concatenate(parts); out = os.path.join(ROOT, 'src/assets/snd'); os.makedirs(out, exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '192k', '-joint_stereo', '1', os.path.join(out, 'guns.mp3')], input=all_.astype(np.float32).tobytes(), check=True)
json.dump(idx, open(os.path.join(out, 'guns.json'), 'w'), separators=(',', ':'))
if len(sys.argv) > 2: all_.astype(np.float32).tofile(sys.argv[2])
bad = [k for k, v in S.items() for x in v if not np.isfinite(x).all() or np.abs(x).max() < .3]
print(f'{at / SR:.1f}s', os.path.getsize(os.path.join(out, 'guns.mp3')) // 1024, 'KB', 'bad', bad)
for k in S:
    if '.' in k and not k.startswith('far') or k == 'belt': continue
    x = S[k][0]; m = x.mean(1); f = np.abs(np.fft.rfft(m[:16384] * 1.)); fr = np.fft.rfftfreq(16384, 1 / SR); e = f ** 2; tot = e.sum(); rr = lambda a, b: np.sqrt((x[int(a * SR):int(b * SR)] ** 2).mean())
    print(k.ljust(11), 'rms0-50ms %.2f 50-150 %.3f .3-.6s %.3f 1-1.4s %.4f' % (rr(0, .05), rr(.05, .15), rr(.3, .6), rr(1, 1.4)), 'low<150 %.0f%% mid %.0f%% hi>2k %.0f%%' % (100 * e[fr < 150].sum() / tot, 100 * e[(fr >= 150) & (fr < 2000)].sum() / tot, 100 * e[fr >= 2000].sum() / tot))
