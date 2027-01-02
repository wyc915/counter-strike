# 殭屍牛：破碎的低哞、喉音呼吸、怒吼、受擊短哞、垂死長哞。
# 除了共用的錄音，另用 OpenGameArt 兩件 CC0 作品（各自解壓到錄音目錄下的子目錄）：
#   Sci-Fi Aliens and Cows Pack（qubodup）https://opengameart.org/content/sci-fi-aliens-and-cows-pack
#   Yak Imitation（AntumDeluge）https://opengameart.org/content/yak-imitation
# 牛的聲道約 40 公分，人聲錄音降調後仍缺少胸腔與長喉管的共鳴，因此底層以聲門脈衝＋長聲道共振合成
def _low(name, dur, f0, gap, rough=.5, breath=.10, seed=0):
    """name 登記成一段錄音；f0、gap 為沿時間平均分布的音高（Hz）與張口程度（0 閉口悶哼、1 全開）；rough 為破音"""
    r = np.random.default_rng(900 + seed); n = int(dur * SR); t = np.linspace(0, 1, n); wob = lambda k, s: np.interp(t, np.linspace(0, 1, k), r.normal(0, s, k))
    f = np.interp(t, np.linspace(0, 1, len(f0)), f0) * (1 + wob(int(dur * 9) + 2, .018) + wob(int(dur * 60) + 2, .012 + .03 * rough)); ph = np.cumsum(f) / SR; k = np.floor(ph).astype(int); u = ph - k
    # 每個聲門週期強弱不一，隔拍加重就成了裂開的低吼
    amp = 1 + rough * (.55 * (k % 2) - .3) + r.normal(0, .10 + .30 * rough, k.max() + 2)[k]; g = np.where(u < .42, .5 - .5 * np.cos(np.pi * u / .42), np.where(u < .56, np.cos(np.pi / 2 * (u - .42) / .14), 0)); src = np.diff(g * amp, prepend=0) * 60; src += filt(r.normal(0, 1, n), 'lowpass', 4200) * (breath + .5 * breath * (u < .5))
    o = np.interp(t, np.linspace(0, 1, len(gap)), gap); y = np.zeros(n); H = 1024; w = np.hanning(2 * H); fr = np.fft.rfftfreq(2 * H, 1 / SR); src = np.pad(src, (H, 2 * H)); out = np.zeros(len(src))
    for i in range(0, len(src) - 2 * H, H):
        q = o[min(n - 1, max(0, i))]; F = [190 + 210 * q, 560 + 260 * q, 1120 + 120 * q, 1650, 2300, 3000]; G = [1, .22 + .62 * q, .06 + .40 * q, .03 + .26 * q, .015 + .15 * q, .01 + .09 * q]; h = sum(a / (1 + ((fr - c) / (45 + .055 * c)) ** 2) ** .8 for c, a in zip(F, G)); out[i:i + 2 * H] += np.fft.irfft(np.fft.rfft(src[i:i + 2 * H] * w) * h)
    y = out[H:H + n]; e = np.minimum(1, t * dur / .09) * np.minimum(1, (1 - t) * dur / .22) * (.55 + .45 * o) * (1 + wob(int(dur * 7) + 2, .12)); y = y * e; _c[name] = y / np.abs(y).max()


_low('cow_i1', 2.3, [78, 86, 90, 82, 66], [0, .1, .35, .2, 0], .55, .10, 1)
_low('cow_i2', 1.5, [58, 62, 55, 50], [0, .15, .1, 0], .9, .22, 2)
_low('cow_i3', 2.7, [70, 74, 92, 88, 60, 52], [0, 0, .3, .45, .2, 0], .7, .16, 3)
_low('cow_a1', 2.0, [95, 128, 142, 138, 104], [.05, .5, 1, .9, .3], .55, .10, 4)
_low('cow_a2', 1.7, [82, 118, 150, 126, 84], [.1, .8, 1, .8, .2], .85, .14, 5)
_low('cow_a3', 2.2, [104, 122, 116, 152, 110], [0, .4, .7, 1, .4], .7, .10, 6)
_low('cow_r1', 1.05, [92, 150, 138, 84], [.5, 1, 1, .4], .95, .2, 7)
_low('cow_r2', .95, [110, 164, 130, 90], [.6, 1, .9, .3], 1., .2, 8)
_low('cow_r3', 1.15, [74, 120, 128, 76], [.4, .9, 1, .5], 1.1, .25, 9)
_low('cow_h1', .46, [150, 178, 120], [.6, 1, .3], .6, .15, 10)
_low('cow_h2', .40, [132, 160, 98], [.5, .9, .2], .8, .15, 11)
_low('cow_h3', .52, [118, 186, 130], [.3, 1, .4], .7, .2, 12)
_low('cow_d1', 3.1, [140, 156, 128, 104, 82, 60, 46], [.7, 1, .8, .6, .4, .2, 0], .8, .16, 13)
_low('cow_d2', 3.4, [118, 134, 142, 96, 88, 54, 42], [.4, .9, 1, .5, .5, .15, 0], .95, .2, 14)
beast('cow',
      [[C('cow_i1'), C('moo-notification', .52, .30, .25), C('breath', .42, .25, 1.2)], [C('cow_i2', 1, .8), C('breath', .38, .8, .2), C('yak_grunt', .8, .5, .1)], [C('cow_i3'), Z(17, .46, .25, .5), C('nose', .5, .35, 2.0)]],
      [[C('cow_a1'), C('moo-notification', .66, .45, .15), M(2, .5, .25, .3)], [C('cow_a2'), Z(16, .56, .45, .1), C('yak_grunt', .9, .4)], [C('cow_a3'), C('moo-notification', .58, .4, .3), C('breath', .5, .4, 1.3)]],
      [[C('nose', .55, .55), C('cow_r1', 1, 1, .06), M(16, .5, .50, .05)], [C('cow_r2'), M(15, .48, .55, .02), C('yak_grunt', 1.1, .4)], [C('cow_r3'), M(3, .5, .5, .04), Z(12, .55, .4, .05)]],
      [[C('cow_h1'), M(9, .62, .3)], [C('cow_h2'), Z(5, .62, .3)], [C('cow_h3'), C('nose', .7, .4, .04)]],
      [[C('cow_d1'), C('moo-notification', .44, .35, .5), C('breath', .32, .45, 2.0)], [C('cow_d2'), Z(18, .42, .35, .4), C('breath', .30, .45, 2.3)]],
      low=.22, drive=1.7, flutter=.24, crisp=.55, cut=5200)
