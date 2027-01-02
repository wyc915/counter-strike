"""殭屍犬：真狗的吠叫、低吼與哀鳴，降調後疊上濕喘與喉音，聽起來喉嚨破損。
錄音皆為 OpenGameArt 的 CC0 作品，放在 <錄音目錄>/dog（flac 先轉成 dogx-<名稱>.wav）：
  Dog barking mono（Brandon Morris／HaelDB）、Dog sounds（pauliuw）、Dog Growl（bonebrah）、Dog Snarl Grunt Grumble、Dog Grunt（qubodup）
"""
_n = lambda s: int(s * SR)
def _cut(key, src, a, b):
    """擷取一段並淡入淡出"""
    x = load(src)[_n(a):_n(b)].copy(); f = min(len(x) // 4, _n(.03)); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f); _c[key] = x / np.abs(x).max()
def _chain(key, names, lap=.10, swell=None):
    """數段低吼交疊接長，再加上起伏"""
    y = np.zeros(0)
    for n in names:
        x = load(n); k = min(_n(lap), len(y), len(x)); z = np.zeros(len(y) + len(x) - k); z[:len(y)] = y
        if k: z[len(y) - k:len(y)] *= np.cos(np.linspace(0, np.pi / 2, k))
        x = x.copy(); x[:k] *= np.sin(np.linspace(0, np.pi / 2, k)); z[len(z) - len(x):] += x; y = z
    if swell: y = y * np.interp(np.linspace(0, 1, len(y)), np.linspace(0, 1, len(swell)), swell)
    _c[key] = y / np.abs(y).max()
for i, (a, b) in enumerate(((0, .24), (.46, .74), (1.04, 1.34), (1.62, 1.90))): _cut(f'hd-bark{i}', 'dog_barking_mono', a, b)
for i, (a, b) in enumerate(((.80, 1.72), (1.72, 2.62), (.02, .36))): _cut(f'hd-whine{i}', 'sad dog 1', a, b)
_cut('hd-yelp0', 'dog 1', 4.52, 4.92); _cut('hd-yelp1', 'sad dog', .08, .38); _cut('hd-yelp2', 'dog 1', .22, .62); _cut('hd-whine3', 'sad dog', 1.72, 2.62)
_chain('hd-growl0', ['dogx-growl2', 'dogx-grumble', 'dogx-growl2'], .14, [.5, .8, 1, .7, .9, .4]); _chain('hd-growl1', ['dogx-grunt', 'dogx-snarl', 'dogx-growl2'], .12, [.35, .7, 1, .9, .5]); _chain('hd-growl2', ['dogx-grumble', 'dogx-grunt', 'dogx-grumble'], .10, [.6, 1, .6, .9, .3])
_chain('hd-snarl', ['dogx-snarl', 'dog-growl'], .16, [.5, 1, 1, .7])
# 上下顎咬合：短促的硬響加一點濕聲
_r = np.random.default_rng(3); _t = np.arange(_n(.09)) / SR; _k = _r.normal(size=len(_t)); _c['hd-snap'] = filt(_k, 'bandpass', [1300, 5200]) * np.exp(-_t * 95) * 1.4 + np.sin(2 * np.pi * 310 * _t) * np.exp(-_t * 70) * .7; _c['hd-snap'] /= np.abs(_c['hd-snap']).max()
_d = lambda n, k=1., v=1., t=0.: (f'hd-{n}', k, v, t)
beast('hound',
      [[_d('growl0', .88), C('breath', 1.0, .22, .3)], [_d('growl2', .84), C('burble_01', .9, .22, .2)], [_d('growl1', .90), C('breath', 1.15, .25)]],
      [[_d('bark0', .80), _d('bark1', .78, .95, .34), _d('bark2', .82, 1., .66), _d('snarl', .80, .45, .10)], [_d('snarl', .84, .7), _d('bark3', .76, 1., .30), _d('bark0', .74, 1., .60), _d('bark2', .78, .9, .96)], [_d('growl1', .92, .7), _d('bark1', .84, 1., .55), _d('bark3', .82, 1., .84)]],
      [[_d('snarl', 1.06, .9), _d('snap', 1., 1.1, .31), M(17, 1.2, .25)], [_d('growl1', 1.5, .9), _d('bark2', .92, .7, .06), _d('snap', .9, 1.1, .32)], [_d('bark0', .94, .9), _d('snarl', 1.2, .7, .08), _d('snap', 1.1, 1., .30)]],
      [[_d('yelp0', .82), C('breath', 1.3, .15)], [_d('yelp1', .74), _d('bark3', .9, .30, .05)], [_d('yelp2', .86)]],
      [[_d('yelp1', .66), _d('whine0', .74, .8, .30), _d('whine1', .62, .55, 1.35), C('burble_01', .9, .35, 1.0)], [_d('yelp0', .66), _d('whine3', .56, .8, .34), _d('whine1', .58, .5, 1.55), C('breath', .8, .4, 1.5)]],
      drive=2.0, flutter=.28, crisp=.25, low=.12)
