"""雕塑兩種噴吐者 → src/assets/ext/spitter{2,3}.bin/.json、tools/tex/spitter{2,3}_{a,n,r}.webp

用法：python3 tools/sculpt_spitter.py <2|3> [貼圖邊長]（只看造型：<2|3> --preview <圖檔> [head|belly]；只重算綁定：<2|3> --bind）；之後依序執行 node tools/pack_ext.mjs spitter2、node tools/bake_maps.mjs spitter2（3 亦同）
2 為赤膊、肚皮被酸液撐薄的胖子；3 為吊帶工裝、衣服被蝕穿的胖子。骨架、頭、手、腳取自 src/assets/humans.bin 的男性人體，脂肪、裂開的下顎、衣物另外雕塑。
共用 tools/sculpt_crawler.py、sculpt_axeman.py 的函式。單位為公分，腳底為 y=0，+x 為角色左側。
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
import sculpt_crawler as K, sculpt_axeman as X
from sculpt_crawler import A, ROOT, ball, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn
from sculpt_axeman import chain, fold, mix

KIND = int(sys.argv[1]) if sys.argv[1:2] and sys.argv[1] in '23' else 2; CACHE = os.environ.get('CACHE', '/tmp'); SC = 102.
def warp(p):
    """手臂往外讓出肥厚的軀幹，雙腿略微分開"""
    p = np.asarray(p, float) * SC; x, y = np.abs(p[..., 0]), p[..., 1]; p[..., 0] += np.sign(p[..., 0]) * (5.5 * ss(10, 22, x) * ss(95, 110, y) + 2.2 * ss(3, 13, x) * ss(104, 88, y)); return p
X.warp = warp; J = {b: warp(X.BODY['rest'][i]) for b, i in X.ID.items()}; TIP = {b: warp(X.BODY['tip'][i]) for b, i in X.ID.items()}; ex, ey, ez = (float(v) for v in warp(X.BODY['eyeC']))
ARM, LEG = [J['armL'], J['foreL'], J['handL']], [J['thighL'], J['shinL'], J['footL']]; LA, LL = [np.linalg.norm(c[1] - c[0]) for c in (ARM, LEG)]; END = LA + np.linalg.norm(ARM[2] - ARM[1]); G = {}
def grids():
    d = CACHE + '/sp'; os.makedirs(d, exist_ok=True); os.environ['CACHE'] = d; g = X.Grid
    G.update(body=g('body', (-3, -3, -24), (82, 186, 50), 1., .7), hand=g('hand', (52, 90, 10), (74, 122, 44), .25, .22), shoe=g('shoe', (8, -4, -16), (36, 32, 34), .5, .5), head=g('head', (-2, 146, -16), (12, 182, 22), .25, .28)); os.environ['CACHE'] = CACHE
SKIN, RAW, CLOTH, LEATHER, METAL, BOOT, EYEB, VOID, TOOTH, GUM, BILE, SHIRT, BOIL = range(13)

# ── 皮肉 ──
def torso(p, m):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    d = ell(p, (0, 105, 6), (27.5, 25, 26)); d = smin(d, ell(p, (0, 93, 8), (25.5, 14, 22)), 6); d = smin(d, ell(p, (0, 131, .5), (25, 18, 14.5)), 7); d = smin(d, ell(p, (0, 117, -5), (25, 27, 14)), 6)
    d = smin(d, ell(m, (11.5, 127.5, 11), (11.5, 8.2, 8.6), rot(.25, .2, 0)), 3.2); d = smin(d, ell(m, (20.5, 99, -2), (9.5, 8.5, 13)), 4.5); d = smin(d, ell(m, (19, 116, -4), (9, 7.5, 11)), 4)
    d = smin(d, ell(p, (0, 146, -2), (17, 8.5, 11)), 7); d = smin(d, ell(m, (15, 142.5, -1), (14, 7.6, 10.5), rot(0, 0, -.30)), 6); d = smin(d, ell(m, (9.5, 88, -9), (12.5, 13, 11)), 4)
    d = smin(d, ell(p, (-1.5, 92.5, 12.5), (23, 12, 20.5)), 4.); yc = 109 + .011 * (x + 2) ** 2 + (fbm(p * .10 + 6) - .5) * 5; fr = ss(6, 16, z) * ss(25, 15, m[..., 0]) * (1 if KIND == 2 else .75)
    d = d + fr * (1.9 * np.exp(-((y - yc) / 1.5) ** 2) - .9 * np.exp(-((y - yc - 5) / 4.) ** 2)) - (fbm(p * .085 + 12) - .5) * 3.2 * ss(4, 14, z) * ss(82, 90, y) * ss(134, 122, y) # 肚子中段的橫褶、不均勻的脂肪
    # 胸下、腰側、後背的肉褶
    back = ss(6, -4, z); side = ss(8, 17, m[..., 0]); n = (fbm(p * .12 + 3) - .5) * 3
    for yc, k, w in ((108 + .10 * m[..., 0], 1.7, 1.5), (124 - .10 * m[..., 0], 1.5, 1.3), (137 - .15 * m[..., 0], .9, 1.3)): d = d + k * np.exp(-((y - yc - n) / w) ** 2) * np.maximum(back, side * ss(24, 14, z)) * ss(24, 34, m[..., 0] * 0 + 40)
    return d + .9 * np.exp(-((y - 119.5 - .012 * x * x) / 1.2) ** 2) * ss(8, 14, z) * ss(3, 8, m[..., 0]) * ss(24, 18, m[..., 0]) + .8 * np.exp(-(x / 1.4) ** 2) * ss(-4, -10, z) * ss(140, 125, y) + .7 * np.exp(-(x / 1.3) ** 2) * ss(8, 13, z) * ss(119, 124, y) * ss(136, 128, y)
def arm(m):
    da, ta, ua = chain(m, ARM); r = np.interp(ta, [0, 7, 16, LA - 3, LA + 5, LA + 12, END - 4, END + 1], [8.6, 9.0, 8.9, 7.4, 7.0, 6.3, 4.3, 3.6]).astype(np.float32); d = da - r + .5 * np.exp(-((ta - LA + 1) / 1.6) ** 2) + .35 * np.exp(-((ta - END + 1.5) / .9) ** 2); return d, ta, ua
def leg(m): dl, tl, ul = chain(m, LEG); r = np.interp(tl, [0, 10, 26, LL, LL + 14, LL + 38, LL + 48], [13.5, 14, 12, 9, 8.8, 6., 5.8]).astype(np.float32); return dl - r, tl, ul
def flesh(p):
    m = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1); y, z = p[..., 1], p[..., 2]; b = G['body'](m); d = torso(p, m); far = (m[..., 0] > 52) & (y > 89) & (y < 123) & (z > 9); hw = ss(55.5, 58, m[..., 0]) * ss(17, 20, z); hd = G['hand'](m) if far.any() else b; b = np.where(far, b + (hd - b) * hw, b) - .35 * hw
    da, ta, ua = arm(m); dl, tl, ul = leg(m); hand = ss(END - 6, END + 1, ta); fg = cap(m, J['handL'], TIP['f33L'], 7.5); b = np.where(fg > 0, fg + 1, b); a = da + (b - da) * hand; d2 = smin(d, a, 3.2 + 4.5 * ss(13, 0, ta)); d2 = smin(d2, dl, 3.); return d2, d, a, ta, ua, dl, tl, ul
# ── 肚皮撐薄的範圍與裂紋 ──
BC, HC = A(0, 103, 9), A(5, 103.5, 31)
def thin(p):
    """1 為撐到透光的肚皮、喉囊；回傳（肚皮, 喉囊）"""
    n = (fbm(p * .13 + 21) - .5) * .5 + (fbm(p * .5 + 4) - .5) * .16
    if KIND == 3: return ss(1.15, .5, ln((p - HC) / A(15, 13.5, 20)) + n * .8), 0 * n
    return ss(1.12, .52, ln((p - A(1, 102.5, 30)) / A(22.5, 19, 23)) + n), ss(1.1, .74, ln((p - A(0, 141.8, 15)) / A(9.2, 7.0, 9)) + n * .8)
MAPS = {}
def belly_maps():
    """肚皮正面投影圖（x −32–32、y 72–152，每公分 16 格）：分枝血管"""
    from PIL import ImageDraw
    from scipy.ndimage import gaussian_filter
    q = 16; W, H = 64 * q, 80 * q; g = np.random.default_rng(12); im = Image.new('L', (W, H)); D = ImageDraw.Draw(im); to = lambda x, y: ((x + 32) * q, (152 - y) * q)
    def grow(x, y, a, w, n):
        for i in range(n):
            a += g.normal(0, .24); X_, Y_ = x + np.cos(a) * .9, y + np.sin(a) * .9; D.line([to(x, y), to(X_, Y_)], fill=int(min(255, 90 + 150 * w)), width=max(1, int(w * q * .55))); r_ = w * q * .27; c = to(X_, Y_); D.ellipse([c[0] - r_, c[1] - r_, c[0] + r_, c[1] + r_], fill=int(min(255, 90 + 150 * w))); x, y = X_, Y_; w *= .965
            if w > .16 and g.random() < .20: grow(x, y, a + g.choice([-1, 1]) * g.uniform(.45, .95), w * .68, int((n - i) * .8))
            if w < .10: return
    for t in np.linspace(0, 2 * np.pi, 12, endpoint=False) + g.uniform(-.2, .2, 12): x, y = 1 + 23 * np.cos(t), 102 + 20 * np.sin(t); grow(x, y, t + np.pi + g.normal(0, .35), g.uniform(.55, .95), 26)
    for t in (-2.6, -.6, .4, 2.7, 1.6): grow(7 * np.cos(t), 144 + 5 * np.sin(t), t + np.pi + g.normal(0, .3), .42, 11)
    MAPS['vein'] = gaussian_filter(np.asarray(im, np.float32) / 255, 1.2)
def lookup(k, p):
    from scipy.ndimage import map_coordinates
    if not MAPS: belly_maps()
    return map_coordinates(MAPS[k], [(152 - p[..., 1]) * 16, (p[..., 0] + 32) * 16], order=1, mode='constant') * ss(9, 13, p[..., 2])
SORES = []
def sores(p, n2):
    """潰爛的瘡口，值小於 0 為瘡口內"""
    d = np.full(p.shape[:-1], 9., np.float32); near = (p[..., 1] > 78) & (p[..., 1] < 152)
    if near.any() and SORES:
        u = p[near]; e = d[near]; k = (fbm(u * .42 + 19) - .5) * 2.6 + (n2[near] - .5) * 1.5
        for c, s_, a in SORES: q = u - c; e = np.minimum(e, ln(np.stack([q[:, 0] * np.cos(a) + q[:, 1] * np.sin(a), (q[:, 1] * np.cos(a) - q[:, 0] * np.sin(a)) * 1.5, q[:, 2]], -1)) - s_ * (1 + .42 * k))
        d[near] = e
    return d
def seed_sores():
    g = np.random.default_rng(23); out = []; E = np.eye(3, dtype=np.float32) * .3; grad = lambda q: (lambda v: v / (ln(v)[:, None] + 1e-6))(np.stack([field(q + e)[0] - field(q - e)[0] for e in E], -1))
    for c, sd, n, lo, hi in (((13, 97, 27), 3.0, 12, .25, 1.9), ((-14, 115, 24), 2.8, 10, .25, 1.6), ((-9, 88, 28), 3.2, 9, .2, 1.3), ((21, 121, 8), 3.2, 8, .25, 1.5), ((-22, 137, 6), 3.4, 9, .2, 1.3), ((8, 134, 13), 3.5, 7, .2, .9), ((12, 128, -14), 5, 10, .25, 1.7), ((-13, 112, -17), 4, 8, .25, 1.4)) if KIND == 2 else (((9, 108, 30), 3.2, 10, .25, 1.7), ((-1, 97, 31), 3.0, 8, .2, 1.2)):
        p = (A(*c) + g.normal(0, sd, (n, 3))).astype(np.float32)
        for _ in range(14): p = (p - grad(p) * np.clip(field(p)[0], -2, 2)[:, None] * .8).astype(np.float32)
        for q, k, ok in zip(p, g.uniform(0, 1, n) ** 2.2 * (hi - lo) + lo, (field(p)[1] == SKIN) & (np.abs(field(p)[0]) < .3)):
            if ok: out.append((q, float(k), float(g.uniform(0, 3.1))))
    SORES.extend(out); print('瘡口', len(SORES), flush=True)
def peel(p): return ss(.600, .612, fbm(p * .115 + 77) + (fbm(p * .7 + 8) - .5) * .10) * ss(80, 88, p[..., 1]) * ss(147, 138, p[..., 1]) * (KIND == 2)
RUNS = [(-3.9, 157, 116, .62, 1.), (4.0, 156, 127, .46, 2.), (-.9, 143, 111, .50, 3.), (2.1, 150, 135, .5, 4.), (-6.6, 146, 130, .36, 5.), (6.0, 143, 121, .42, 6.), (3.2, 137, 113, .34, 7.)]
def burn(p, n2):
    """嘴角與下巴往胸口流下的灼傷：0–1"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; o = np.zeros(p.shape[:-1], np.float32)
    for c, t, b, w, k in RUNS:
        u = np.clip((t - y) / (t - b), 0, 1); q = np.abs(x - c * (1 + .55 * u) - (vn(np.stack([0 * y + k * 7, y * .13, 0 * y], -1)) - .5) * 3.4 * u) + (n2 - .5) * .9; r = w * (1.15 - .75 * u + .55 * np.exp(-((y - b - 1) / 1.6) ** 2)) * (.7 + .6 * vn(np.stack([0 * y + k * 3, y * .4, 0 * y + 5], -1))); o = np.maximum(o, ss(r + .5, r * .35, q) * ss(b - 1, b + .8, y) * ss(t + .8, t - 1, y))
    return np.maximum(o, ss(1.2, .6, ln((p - A(0, SEAM - 2, 14)) / A(3.9, 2.9, 6)) + (n2 - .5) * .9) * ss(9, 11, z) * .6) * ss(3, 7, z)

# ── 頭：下顎繞著關節打開，中線裂成兩半 ──
SEAM, OPEN, GAP, HZ = ey - 6.95, .42, 0., 6.
def unjaw(p, full=False):
    """把張開、裂開的下顎還原成閉嘴的位置；t 為 0 上顎、1 下顎"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; f = np.maximum(z - HZ, 0); t = np.clip((SEAM - y) / (OPEN * f + .25), 0, 1) * ss(0, 2, z - HZ); t = t * t * (3 - 2 * t) if not full else t * 0 + 1; a = OPEN * t * ss(ey - 32, ey - 21, y) * (1 if full else ss(8.6, 4.4, np.abs(x))); c, s = np.cos(a), np.sin(a); Y = y - (SEAM + 2); Z = z - HZ - 1.2 * a / OPEN * ss(3, 9, z - HZ); q = np.stack([x, Y * c + Z * s + SEAM + 2, -Y * s + Z * c + HZ], -1); g = GAP * t * ss(9, 14, z) * ss(ey - 25, ey - 19, y); q[..., 0] = np.sign(x) * np.maximum(np.abs(x) - g, 0); return q, t, g
_r = np.random.default_rng(31); LOST = {(0, 3), (0, 9), (1, 2), (1, 8)}; ROWS = [[(a, .34 * _r.uniform(.85, 1.15), (.92 if u else .85) * _r.uniform(.8, 1.2), _r.uniform(-.16, .16), _r.uniform(-.10, .12)) for i, a in enumerate(np.linspace(-1.35, 1.35, 12)) if (u, i) not in LOST] for u in (0, 1)]
arch = lambda a: (2.45 * np.sin(a), 12.0 + 3.35 * np.cos(a))
def mouth(p):
    """牙齒、牙齦與舌頭；上排不動，下排與舌頭跟著下顎"""
    d = np.full(p.shape[:-1], 9., np.float32); g = d.copy(); low = unjaw(p, True)[0]
    for u, row in enumerate(ROWS):
        q = p if u == 0 else low; s = 1 if u else -1; y0 = SEAM + (-.25 if u else -.05)
        for a, w, h, tilt, out in row:
            x, z = arch(a); r = (q - A(x + np.sin(a) * out, y0, z + np.cos(a) * out)) @ rot(0, a, tilt); y = r[..., 1] * s; b = np.abs(np.stack([r[..., 0], y - h * .4, r[..., 2]], -1)) - A(w - .13, h * .62 - .12, .13); d = np.minimum(d, ln(np.maximum(b, 0)) + np.minimum(b.max(-1), 0) - .12)
        v = np.linspace(-1.5, 1.5, 11)
        for a, b in zip(v, v[1:]): g = smin(g, cap(q, (arch(a)[0], y0 - s * .5, arch(a)[1]), (arch(b)[0], y0 - s * .5, arch(b)[1]), .50), .2)
    return d, smin(g, ell(low, (0, SEAM - 1.2, 11.6), (1.7, .7, 3.6), rot(.10, 0, 0)), .2)
BOILS = []
def boils(p):
    """第二種：左半邊臉到肩頸、右前臂，從皮膚裡鼓出來的膿包；回傳（距離, 頂端程度 0–1）"""
    d = np.full(p.shape[:-1], 9., np.float32); top = d * 0; near = (p[..., 1] > 112) & ((p[..., 0] > 1) & (p[..., 0] < 24) & (p[..., 1] > 136) | (p[..., 0] < -34))
    if near.any() and BOILS:
        u = p[near]; e, t = d[near], top[near]
        wb = (fbm(u * .9 + 31) - .5)
        for c, n, k in BOILS: q = u - c; l = ln(q) * (1 + .55 * wb) + .12 * k * wb; t = np.where(l - k < e, (q @ n) / (l + 1e-6), t); e = smin(e, l - k, .45)
        d[near], top[near] = e, t
    return d, top
def seed_boils():
    g = np.random.default_rng(8); out = []
    for c, sd, n, lo, hi in (((6.4, ey - 5.0, 8.5), 2.4, 34, .30, 1.9), ((5.6, ey + 2.0, 10), 1.3, 7, .25, .8), ((8.2, ey - 12.5, 6), 2.8, 26, .35, 2.3), ((12, 148, 3), 3.2, 16, .6, 1.7), ((-45, 121, 9), 3.6, 16, .5, 1.5)):
        p = (A(*c) + g.normal(0, sd, (n, 3))).astype(np.float32); E = np.eye(3, dtype=np.float32) * .3; grad = lambda q: (lambda v: v / (ln(v)[:, None] + 1e-6))(np.stack([field(q + e)[0] - field(q - e)[0] for e in E], -1))
        for _ in range(14): p = (p - grad(p) * np.clip(field(p)[0], -2, 2)[:, None] * .8).astype(np.float32)
        d, m, _ = field(p); nn = grad(p)
        for q, v, k in zip(p, nn, g.uniform(0, 1, n) ** 2.6 * (hi - lo) + lo):
            if abs(field(q[None])[0][0]) < .2 and field(q[None])[1][0] == SKIN and ln(q - A(*c)) < sd * 2.4 and all(ln(q - a) > .60 * (k + b) for a, _, b in out): out.append((q - v * k * .60, v, float(k)))
    BOILS.extend(out); print('膿包', len(BOILS), flush=True)
def head(p):
    m = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1); n1, n2 = fbm(p * .5 + 3), fbm(p * 1.8 + 9); q, t, gap = unjaw(p); h = lambda v: np.stack([np.abs(v[..., 0]), v[..., 1], v[..., 2]], -1); mq = h(q); d = G['head'](mq)
    d = smin(d, ell(m, (5.0, ey - 5.6, 8.6), (3.3, 3.9, 4.4), rot(0, 0, .15)), 2.2); sag = .55 * np.sin(p[..., 1] * .9 + n1 * 6); d = smin(d, ell(m + (p[..., :1] > 0) * A(-.5, 1.1, 0), (6.7, ey - 11.6, 8.0), (2.7, 5.4, 4.6), rot(.20, 0, .20)) + sag * .3, 2.2); d = smin(d, ell(m, (8.1, ey - 9.0, 4.0), (2.9, 5.6, 4.2), rot(.1, 0, .12)), 1.6); d = smin(d, ell(q, (.2, ey - 11.6, 12.6), (2.7, 1.9, 3.0)), .9); d = d + .55 * np.exp(-((m[..., 0] - 3.7 - .22 * (SEAM - 2 - p[..., 1])) / .45) ** 2) * ss(SEAM - 1.5, SEAM - 3.5, p[..., 1]) * ss(ey - 17, ey - 14.5, p[..., 1]) * ss(8, 10, p[..., 2]) # 臉頰、往下墜的腮肉、下巴
    if KIND == 3: d = smin(d, ell(q, (0, ey - 3.9, 18.2), (1.35, 1.05, 1.2)), .8) # 大鼻頭
    d = smin(d, cap(m, (1.2, ey + 1.6, ez + .1), (4.0, ey + 1.7, ez - 1.6), .65, .7), .8); d = smin(d, ell(m, (3.2, ey - 2.3, ez - .3), (1.9, .85, 1.3), rot(0, .3, .15)), .7) # 眉骨、浮腫的眼袋
    low = h(unjaw(p, True)[0]); jw = smin(cap(low, (5.6, SEAM - 1.8, 5.5), (2.6, SEAM - 4.9, 12.6), 1.5, 1.45), ell(low, (1.5, SEAM - 4.9, 14.2), (1.75, 1.75, 1.5)), 1.); d = smin(d, jw, 1.3)
    d = d + (n1 - .5) * .5 + (n2 - .5) * .14; return d, q, t, gap, m, n1, n2
def face(p, d, q, t, gap, m, n1, n2, mat, edge):
    """在皮肉上開出眼、嘴與裂開的下顎"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; skin = d.copy(); w = (n2 - .5)
    e = ball(m, (ex, ey, ez - 1.35), 1.18); k = ell(m, (ex, ey - .05, ez + .2), (1.42, .62, 2.), rot(0, 0, -.06)) + w * .22; d = smax(d, -k, .14); mat = np.where((k < .12) & (z > 9), RAW, mat); mat = np.where(e < d, EYEB, mat); d = np.minimum(d, e)
    # 口腔：上唇以下、下唇以上；嘴角被腐蝕往外撕開
    lo = SEAM - OPEN * np.maximum(z - HZ, 0); mid, hh = (SEAM + lo) / 2, np.maximum((SEAM - lo) / 2, .2); half = 3.0 + .9 * (x < 0) + (n1 - .5) * 1.4; o = np.maximum(np.abs(y - mid) - hh * np.sqrt(np.clip(1.04 - (x / half) ** 2, 0, 1)) + w * .5, np.abs(x) - half); o = np.where(z > 8.5, o, 9.); cav = smin(ell(p, (0, SEAM - 2.1, 10.6), (3.0, 3.0, 5.0)), np.maximum(o, 10.5 - z), .3)
    cl = np.abs(x + .3 * np.sin(y * 1.3)) - gap * (.95 + .5 * w); cl = np.where((GAP > 0) & (t > .55) & (z > 9) & (y > ey - 23), cl, 9.); cl = np.maximum(cl, 11.2 - z - ss(ey - 17, ey - 21, y) * -4); cut = np.minimum(cav, cl); lip = np.minimum(o, cl)
    d = d - .16 * np.exp(-((lip - .28) / .2) ** 2) * (np.abs(skin) < 1.2); d = smax(d, -cut, .18); mat = np.where((lip < .30 + .5 * w) & (np.abs(skin) < 1.5), RAW, mat); mat = np.where((cut < .12) & (skin < -.35), np.where((skin < -2.4) & (cav < 0), VOID, RAW), mat); edge = np.minimum(edge, np.where(z > 9, np.abs(lip - .25), 9.))
    T, g = mouth(p); g = np.where(skin < .3, g, 9.); mat = np.where(g < d, GUM, mat); d = smin(d, g, .12); mat = np.where(T < d, TOOTH, mat); d = np.minimum(d, T)
    for a, b, r in () if KIND == 3 else (((-3.0, .8, 13.6), (-2.9, -4.6, 13.4), .22), ((2.9, .5, 13.6), (3.0, -4.4, 13.4), .16)): # 牽著的筋
        s = cap(p, (a[0], SEAM + a[1], a[2]), (b[0], SEAM + b[1], b[2]), r) - .12 * ss(.6, 2, np.abs(y - SEAM + 2)); mat = np.where(s < d, RAW, mat); d = smin(d, s, .2)
    for a, b, r in (((-1.4, .3, 15.2), (-1.5, -3.8, 15.6), .055), ((1.1, .3, 15.3), (1.3, -3.7, 15.6), .045)) if KIND == 3 else (((-1.6, .3, 15.0), (-1.9, -3.9, 15.0), .06), ((.9, .3, 15.2), (1.3, -3.9, 15.1), .045)): # 黏稠的酸液
        s = cap(p, (a[0], SEAM + a[1], a[2]), (b[0], SEAM + b[1], b[2]), r, r * 1.5) + .05 * np.sin(y * 3); mat = np.where(s < d, BILE, mat); d = smin(d, s, .18)
    return d, mat, edge

def belly_hole(p, rag, w): return smin(smin((ln((p - HC) / A(11.5, 12.5, 20)) - 1) * 9, (ln((p - A(-5, 113, 30)) / A(5.5, 8, 20)) - 1) * 6, 1.5), (ln((p - A(14, 95, 28)) / A(8, 4, 20)) - 1) * 5, 1.5) + rag * .55 + w * 5 + 9 * ss(10, 5, p[..., 2])
def outfit(p, m, d, mat, edge, fl, tor, da, ta, ua, bib, line, rag, n1, w):
    """汗衫、吊帶、扣環與縫線"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; onarm = ss(3, -3, da - tor) * (y > 100); dg = A(.35, .93, .1)
    F = fold(p, dg, .16, .9, 2.) * .9 * (1 - onarm) * ss(136, 118, y) + fold(p, dg, .30, 1.2, 4.) * 1.3 * np.exp(-(ln(m - A(23, 133, 1)) / 8) ** 2) + onarm * fold(p, ua, .26, 1.1, np.sign(x)[..., None] * 5.) * 1.0
    r1 = np.sqrt(x * x + (z - 1.5) ** 2); s = fl - .75 - np.maximum(F, -.55); neck = np.where(y > 126, 11.6 + .10 * np.maximum(z, 0) - r1 + (n1 - .5) * 2 - .55 * np.maximum(141 - y, 0) + 1.6 * np.maximum(y - 147, 0), -99.); cut = np.maximum(neck, np.where(onarm > .3, ta - np.where(x > 0, 13., 17.5) + rag * .6, -99.)); cut = np.maximum(cut, 92 - y)
    h2 = np.minimum(belly_hole(p, rag, w) + 1.6, 9.)
    for q, r in (((-15, 134, 12), (4, 3.2, 8)), ((13, 124, -16), (5, 6, 8)), ((-9, 137, -13), (3.4, 5, 7)), ((24, 141, 7), (4.5, 3, 7)), ((-21, 117, 8), (4, 5.5, 9)), ((22, 120, 6), (4, 6.5, 9))): h2 = np.minimum(h2, (ln((p - A(*q)) / A(*r)) - 1) * 4 + rag * .4 + w * 3)
    s = smax(s, -h2, .2); s = smax(s, cut, .2); s = np.where((y > 154) | (onarm > .3) & (ta > 22), 9., s); edge = np.where(s < d + .3, np.minimum(edge, np.minimum(np.abs(cut), np.abs(h2))), edge); mat = np.where(s < d, SHIRT, mat); d = np.minimum(d, s)
    # 吊帶：右側完好，左側從胸前斷開，剩下的一截搭在肩上；後面交叉
    ax = m[..., 0]; fr = z > -1; xs = np.where(fr, 11.0 + .10 * (y - 130), 12.8 - .36 * np.maximum(147 - y, 0)); wd = np.abs(ax - xs) - 1.75; on = np.where(fr, 126.5 - y, 119 - y); on = np.where(fr & (x > 0), 139.5 - y + rag * .35, on); st = np.maximum(np.maximum(np.abs(fl - 1.75) - .30, wd), on); st = np.where((y > 151.5) | (ax > 22), 9., st) - .07 * np.exp(-((wd + .35) / .12) ** 2)
    mat = np.where(st < d, CLOTH, mat); edge = np.where((st < d) & (x > 0) & fr, np.minimum(edge, np.abs(on)), edge); d = np.minimum(d, st)
    for sx, cy in ((-1, 128.2), (1, 123.0)): # 扣環：左邊的還留在垂下的胸片上
        q = np.stack([np.abs(x - sx * 11.0) - 2.15, np.abs(y - cy) - 1.7], -1); fm = np.maximum(ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0), -(ln(np.maximum(q + .55, 0)) + np.minimum((q + .55).max(-1), 0))) - .1; o = np.minimum(fl - 2.75, bib - .75) if sx < 0 else bib - .6; bk = np.where(z > 2, np.minimum(np.maximum(fm, o), np.maximum(ln(np.stack([x - sx * 11.0, y - cy + 3.4], -1)) - .95, o)), 9.); mat = np.where(bk < d, METAL, mat); d = np.minimum(d, bk)
    return d, mat, edge
def field(p, fine=False):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; n1, n2 = fbm(p * .22 + 3), fbm(p * .8 + 9); d, tor, da, ta, ua, dl, tl, ul = flesh(p); m = np.stack([np.abs(x), y, z], -1); tb, tn = thin(p); w = n2 - .5
    d = d + (n1 - .5) * 1.1 * (1 - tb) + w * .25 * (1 - .9 * tb); d = d - tb * .3 
    # 頸部與鼓脹的喉囊
    up = y > 126; Q = None; mat = np.full(d.shape, SKIN, np.int8); edge = np.full(d.shape, 9., np.float32)
    if up.any():
        u = p[up]; h, *Q = head(u); nk = cap(u, (0, 140, -1), (0, 157, 1.8), 10.6, 8.0);
        rolls = []
        for y0, up_, rx, rz, z0, th in ((ey - 16.9, 4.6, 9.6, 10.4, 1.6, 3.6), (ey - 22.6, 5.6, 12.6, 12.0, .4, 4.3)): # 一層層從下巴垂到胸口的肥肉，往耳後收
            t_ = np.linspace(-2.05, 2.05, 15); in_ = 1 - .75 * np.clip((np.abs(t_) - 1.05) / 1., 0, 1) ** 1.5; pt = np.stack([rx * np.sin(t_) * in_, y0 + up_ * (1 - np.cos(t_)) / 1.4 + .5 * np.sin(t_ * 2 + y0), z0 + rz * np.cos(t_) * in_], -1); rl = np.full(len(u), 99., np.float32)
            for i_ in range(14): e_ = 1 - .62 * (t_[i_:i_ + 2] / 2.05) ** 2; rl = smin(rl, cap(u, tuple(pt[i_]), tuple(pt[i_ + 1]), th * e_[0], th * e_[1]), .5)
            rolls.append(rl + (n1[up] - .5) * 1.6 + .30 * np.sin(np.arctan2(u[:, 0], u[:, 2]) * 9 + n1[up] * 9) * ss(-2, 6, u[:, 2]))
        nk = nk - .35 * np.sin(np.arctan2(u[:, 0], u[:, 2]) * 11 + n1[up] * 8) * ss(4, -4, u[:, 2]) * .5; b = smin(d[up], nk, 2.6); b = smin(smin(b, rolls[1], 2.4), rolls[0], 1.25); hb = smin(h + 9 * ss(147.5, 143.5, u[:, 1]), b, 1.1); mh, eh = mat[up], edge[up]; k = u[:, 1] > 146; r = hb
        if k.any(): r = hb.copy(); r[k], mh[k], eh[k] = face(u[k], hb[k], *[v[k] for v in Q], mh[k], eh[k])
        d[up], mat[up], edge[up] = r, mh, eh
    sp = np.where(mat == SKIN, sores(p, n2), 9.); d = d + .60 * ss(.25, -.9, sp) - .22 * np.exp(-((sp - .35) / .35) ** 2); mat = np.where(sp < 0, RAW, mat); edge = np.minimum(edge, np.abs(sp)); pe = peel(p); d = d + .14 * pe * (mat == SKIN)
    nq = p - A(.5, 101.5 , 0); nav = ln(np.stack([nq[..., 0] / 2.3, (nq[..., 1] - .10 * nq[..., 0] ** 2) / .85, 0 * y], -1)) + 9 * (z < 20); d = d + 1.5 * ss(1.25, .2, nav) - .45 * np.exp(-((nq[..., 1] - 1.9 - .06 * nq[..., 0] ** 2) / 1.0) ** 2) * ss(4.2, 1.5, np.abs(nq[..., 0])) * (z > 20) # 陷進肉裡的肚臍
    if KIND == 3: bl, _ = boils(p); k = (bl < d - .02) & (bl < 6); mat = np.where(k, BOIL, mat); d = np.where(bl < 6, smin(d, bl, .75), d)
    fl = d.copy()
    # 長褲：被肚子壓在下面，褲腰外翻
    line = 101.5 - 18.5 * ss(-6, 23, z) + (n1 - .5) * 2.5 + 3 * ss(14, 24, m[..., 0]) * ss(18, 4, z)
    if KIND == 3: line = 109 + (22.5 - 4.5 * ss(3, 13, x)) * ss(18.5, 13.5, m[..., 0]) * ss(0, 6, z) + 17 * ss(17, 9, m[..., 0]) * ss(-1, -7, z) # 吊帶褲的胸片與後片；左上角失去吊帶而垂下
    c = smin(torso(p, m), dl, 3.) - (1.0 if KIND == 2 else 1.9); c = smin(c, chain(m, LEG)[0] - np.interp(tl, [0, 20, LL, LL + 20, LL + 50], [13.8, 13.8, 11.2, 10.6, 10.2]).astype(np.float32), 3.)
    side = np.sign(x) * 7.7; knee, ank = np.exp(-((tl - LL) / 9) ** 2), ss(LL + 16, LL + 36, tl); F = fold(p, ul, .24, 1.1, side[..., None]) * (1.0 + 1.9 * knee + 2.0 * ank) + fold(p, ul, .5, 1.2, side[..., None] + 3) * (.25 + .7 * knee + .8 * ank); cr = np.exp(-(ln(m - A(4, 84, 8)) / 11) ** 2); F += cr * fold(p, A(.5, .86, 0), .22, 1., 4.) * 2.; F = F * ss(line, line - 9, y) if KIND == 2 else F * ss(98, 84, y) + ss(80, 96, y) * (fold(p, A(.25, .97, 0), .15, .9, 3.) * 1.1 * ss(-2, -10, z) + fold(p, A(-.45, .89, 0), .17, 1., 9.) * .9 * ss(12, 22, m[..., 0]) + .55 * fold(p, A(.1, 1, 0), .20, 1.1, 5.) * ss(112, 122, y)); c = c - F; plain = c.copy()
    rag = (vn(p * A(.6, .12, .6) + 5) - .5) * 9 + (vn(p * A(2.4, .5, 2.4)) - .5) * 2.4; foot_ = LL + np.linalg.norm(LEG[2] - LEG[1]); cut = np.maximum(y - line, np.where(y < 45, tl - foot_ + 11.5 + np.where(x > 0, 0, 7) + rag * .7, -99.)); seam = np.abs(np.where((y < 82), np.abs(m[..., 0] - J['thighL'][0] - 13) + 9 * (z > 9), 9.)); wb = np.exp(-((y - line + 3.4) / .22) ** 2)
    hole = np.full(d.shape, 9., np.float32)
    for q_, r in (((17, 57, 14), (6, 6.5, 9)), ((-16, 77, 14), (5, 6, 9)), ((-20, 45, 9), (4, 7, 9)), ((24, 82, 2), (4, 5.5, 8)), ((-9, 84, -19), (5, 4, 7))): hole = np.minimum(hole, (ln((p - A(*q_)) / A(*r)) - 1) * 4)
    if KIND == 3: hole = np.where(y > 86, 9., hole); bh = belly_hole(p, rag, w); hole = np.minimum(hole, bh)
    hole = hole + (rag * .5 + w * 3) * (y < 86); c = smax(c, -hole, .3); c = c + .3 * wb; c = smax(c, cut, .3); c = np.where((m[..., 0] > 40) | (y > (112 if KIND == 2 else 134)), 9., c); c = np.where((KIND == 3) & (y > 92) & (da < tor), 9., c); edge = np.where(c < d + .5, np.minimum(edge, np.minimum(np.abs(cut), np.abs(hole))), edge); under = c < 9; d = np.where(under & (plain < d + .8) & (y < (line if KIND == 2 else 90)), np.maximum(d, plain + .8), d); mat = np.where(c < d, CLOTH, mat); d = np.minimum(d, c)
    if KIND == 3: d, mat, edge = outfit(p, m, d, mat, edge, fl, tor, da, ta, ua, plain, line, rag, n1, w)
    # 皮鞋
    near = (y < 30) & (m[..., 0] < 40)
    if near.any():
        mm, yy = m[near], y[near]; s0 = G['shoe'](mm) - .5; f = J['footL']; lz = mm[:, 2] - f[2]; shaft = np.maximum(cap(mm, (f[0], 6., f[2] - 1), (f[0] - .5, 17, f[2] - .5), 5.9, 6.5), yy - 14.5 - 1.6 * (vn(mm * .8) - .5)); shaft = np.maximum(shaft, -(cap(mm, (f[0], 6., f[2] - 1), (f[0] - .5, 19, f[2] - .5), 5.1, 5.8) + 9 * (yy < 11))); r0 = smin(s0, shaft, 1.6) - .4 * np.abs(2 * vn(mm * A(.4, .9, .4)) - 1) * ss(4, 8, yy) * ss(13, 8, lz); r0 = smin(r0, np.maximum(s0 - .45, yy - 2.6 - .5 * (lz < 1)), .1); r0 = np.maximum(r0 + .3 * np.exp(-((yy - 2.9) / .2) ** 2), -yy) + w[near] * .3
        q_ = mat[near]; dd = d[near]; dd = np.where(yy < 9, np.maximum(dd, s0 + 1.2), dd); q_ = np.where(r0 < dd, BOOT, q_); mat[near] = q_; d[near] = np.minimum(dd, r0)
    if not fine: return d, mat, edge
    sk = (mat == SKIN) * ss(0, .3, edge); t = np.maximum(tb, tn); q = n1[..., None] * 1.8
    d = d - sk * ss(.02, .35, t) * .12 * lookup('vein', p) # 撐出來的血管
    rad = p - BC; an = np.arctan2(rad[..., 1], rad[..., 0]); rr = ln(rad[..., :2] / A(1, .9)); stria = ss(.70, .93, vn(np.stack([an * 11, rr * .10, 0 * an + 2], -1)) * .8 + .25 * vn(np.stack([an * 26, rr * .16, 0 * an], -1))); band = 4 * tb * (1 - tb); d = d + sk * (.09 * stria * np.clip(band + .5 * tb, 0, 1)) + sk * ss(4, 12, z) * ss(80, 90, y) * (vn(p * .62 + 3) - .5) * .34
    d = d + sk * (1 - .35 * t) * ((fbm(p * .55 + 60, 3) - .5) * (.20 - .12 * up) + (ridge(p * 1.3 + q) - .6) * .05 + (ridge(p * 3.6) - .6) * .03 + (vn(p * 10) - .5) * .02) + sk * t * (vn(p * 6) - .5) * .012
    if up.any():
        o = np.abs(m[..., 0] - (1.9 + (ey - 3.6 - y) * .5)); d = d + sk * .16 * np.exp(-(o / .18) ** 2) * ss(-3.2, -4., y - ey) * ss(-7.5, -6.5, y - ey) * ss(10, 12, z); fo = ss(1.8, 2.6, y - ey) * ss(8, 5.5, y - ey) * ss(5, 9, z); d = d + sk * fo * .07 * np.sin((y - ey) * 5 + n1 * 9 + np.cos(x * .7) * 1.4)
    d = d + (mat == RAW) * (.22 * (ridge(p * A(2.2, .7, 2.2)) - .6) + w * .2 - .16 * ss(.66, .84, vn(p * A(3.4, 5.5, 3.4) + 2))) + (mat == TOOTH) * (ridge(p * A(5, .7, 5)) - .6) * .05 + (mat == GUM) * (ridge(p * 3) - .6) * .10
    if KIND == 3:
        sm = np.minimum(np.abs(y - line + 1.4), np.where(z > 0, np.abs(np.maximum(np.abs(x + 2) - 7.2, np.abs(y - 122.5) - 5.2)), 9.)); sm = np.minimum(sm, np.where(np.abs(y - 90) < 9, np.abs(y - 93 - 1.2 * np.sin(x * .1)), 9.)); sm = np.minimum(sm, np.where(y < 108, np.abs(z - 1.5 - 1.5 * np.sin(y * .05)) + 9 * (m[..., 0] < 12), 9.)); d = d + (mat == CLOTH) * (.13 * np.exp(-(sm / .11) ** 2) * (.4 + .6 * (np.sin((x + y + z) * 9) > 0)) - .10 * np.exp(-((sm - .4) / .25) ** 2)) - (mat == SHIRT) * ((vn(p * 3) - .5) * .08 + .12 * ss(.8, 0, edge) * (vn(p * A(9, 2, 9)) - .35)) + (mat == METAL) * w * .12; d = d + (mat == BOIL) * ((ridge(p * 2.2) - .6) * .05 + (vn(p * 9) - .5) * .02)
    cl = mat == CLOTH; d = d + cl * (-.14 * ss(.9, 0, edge) * (vn(p * A(9, 2, 9)) - .35) - (vn(p * 3.2) - .5) * .06 - .08 * np.abs(2 * vn(p * .9 + 7) - 1)) + (mat == BOOT) * ((ridge(p * .8 + 3) - .6) * .14 + (vn(p * 7) - .5) * .05); return d, mat, edge

# ── 顏色（線性） ──
def paint(p, n, mat, edge, ao):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); a, b, c = fbm(p * .13 + 1), fbm(p * .55 + 5), fbm(p * 3 + 2, 3); n1, n2 = fbm(p * .22 + 3), fbm(p * .8 + 9); tb, tn = thin(p); t = np.maximum(tb, tn); q = n1[..., None] * 1.8
    s = mix(A(.172, .168, .112), A(.104, .118, .078), ss(.34, .66, a)); s = mix(s, A(.160, .134, .068), ss(.48, .70, fbm(p * .2 + 40)) * .6); s = mix(s, A(.088, .056, .074), ss(.50, .72, fbm(p * .13 + 31)) * .6); s = mix(s, A(.070, .070, .050), ss(.50, .78, b) * .25)
    low = ss(120, 100, y) * ss(0, -14, z) + ss(LA + 4, END + 6, chain(m, ARM)[1]) * (m[..., 0] > 38) + ss(24, 10, y); s = mix(s, A(.088, .050, .072), np.clip(low, 0, 1) * (.35 + .4 * b)) # 血液沉積
    s = mix(s, A(.062, .050, .075), ss(.85, .95, ridge(p * .33 + q)) * .55 * (1 - t)); s = mix(s, A(.045, .040, .028), ss(.75, .35, ao) * .6)
    # 肚皮：撐薄而蠟白，帶腐敗的青綠、下緣沉積的紫黑與樹枝狀血管紋
    deep = mix(A(.215, .180, .128), A(.150, .138, .092), ss(.36, .62, a)); deep = mix(deep, A(.070, .088, .050), ss(.46, .66, fbm(p * .085 + 13) + (b - .5) * .25) * .75); deep = mix(deep, A(.165, .072, .066), ss(.50, .68, fbm(p * .17 + 51)) * .6); deep = mix(deep, A(.072, .034, .054), ss(98, 84, y + (b - .5) * 14) * .8)
    v = np.clip(lookup('vein', p) * 1.5, 0, 1); s = mix(s, deep, ss(.05, .85, tb) * .85); s = mix(s, A(.056, .040, .052), v * ss(.0, .3, t) * .55); band = 4 * tb * (1 - tb)
    rad = p - BC; an = np.arctan2(rad[..., 1], rad[..., 0]); rr = ln(rad[..., :2] / A(1, .9)); st = ss(.70, .93, vn(np.stack([an * 11, rr * .10, 0 * an + 2], -1)) * .8 + .25 * vn(np.stack([an * 26, rr * .16, 0 * an], -1))); s = mix(s, A(.150, .040, .050), st * np.clip(band + .5 * tb, 0, 1) * .55)
    # 嘴角到胸口的嘔吐物與血漬：暈開、乾掉的髒污，不是線條
    vx = np.abs(x + 1.5 * np.sin(y * .11)); vo = ss(3.5 + .16 * np.maximum(ey - 8 - y, 0), .5, vx + (vn(np.stack([x * .8 + b * 2, y * .10, z * .2], -1)) - .5) * 9 + (b - .5) * 5) * ss(8, 12, z) * ss(ey - 5, ey - 9, y) * ss(108, 134, y); s = mix(s, mix(A(.080, .036, .024), A(.100, .078, .042), ss(.4, .62, fbm(p * .4 + 71))), vo * .55 * ss(.36, .62, fbm(p * .33 + 57) + (c - .5) * .3))
    fold_ = ss(.62, .25, ao) * (y > 80); s = mix(s, A(.110, .030, .026), fold_ * .55) # 肉褶裡磨紅、發炎
    sp = sores(p, n2); s = mix(s, A(.135, .040, .036), ss(2.6, .2, sp + (c - .5)) * .75); s = mix(s, A(.055, .022, .034), np.exp(-((sp - 1.9) / .8) ** 2) * .4); pe = peel(p); s = mix(s, mix(A(.165, .060, .046), A(.105, .034, .030), ss(.4, .6, b)), pe * .8)
    r = .60 + .16 * c - .10 * t - .18 * pe - .12 * vo - .14 * fold_
    hd = y > ey - 15; dy = y - ey; r0 = ln((m - A(ex, ey, ez)) * A(1, 1.2, .7)); s = mix(s, A(.060, .022, .030), ss(3.2, 1.3, r0 + (b - .5)) * .85 * hd); hair = ss(5.4, 7.6, dy + ss(3, -3, z) * 3.5 + np.clip(-z, 0, 8) * .6 + (b - .5) * 3) * hd * ss(.40, .52, fbm(p * .5 + 17)); s = mix(s, A(.026, .024, .018) * (.6 + .9 * ridge(np.stack([x * 5, y, z * 1.4], -1)))[..., None], hair * .85)
    if KIND == 3: g_ = s.mean(-1, keepdims=True); s = np.where((t < .3)[..., None], mix(s, g_ * A(1.34, 1.0, .72), 0 * t + .62), s); by = ln((p - A(8, ey - 7, 7)) * A(1, .7, .8)); s = mix(s, A(.150, .045, .036), ss(8.5, 2.5, by + (b - .5) * 4 + 1.4 * np.maximum(3 - x, 0)) * .60 * (y > 138)); s = mix(s, A(.13, .042, .034), ss(8, 3, ln(p - A(-45, 121, 9))) * .55)
    o = s; rw = mix(A(.135, .026, .018), A(.040, .010, .008), ss(.35, .65, fbm(p * 1.1))); rw = mix(rw, A(.185, .145, .075), ss(.54, .70, b + (c - .5) * .3) * .7); rw = mix(rw, A(.30, .265, .185), ss(.66, .84, vn(p * A(3.4, 5.5, 3.4) + 2)) * .75 * (y < 152)); th = .5 + .5 * np.sin((x + y + z) * 24); cl = mix(A(.040, .044, .032), A(.022, .025, .021), ss(.35, .65, a)); cl = mix(cl, A(.082, .080, .058), ss(.55, .95, ao) * ss(.42, .62, b + (c - .5) * .5) * .5); cl = mix(cl, A(.013, .011, .009), ss(.50, .74, fbm(p * .09 + 30) + (c - .5) * .15) * .8) * (.8 + .25 * th + .3 * (vn(p * 5) - .5))[..., None]; cl = mix(cl, A(.105, .100, .070), ss(.6, .05, edge) * .55 * vn(p * 4)); cl = mix(cl, A(.050, .034, .018), ss(.55, .68, vn(np.stack([x * .5, y * .06, z * .5], -1)) * .7 + c * .3) * ss(60, 84, y) * ss(4, 12, z) * .55)
    if KIND == 3: # 牛仔布：褪色、磨白、油污、血跡；洞口是酸蝕的焦痕
        big, mid = fbm(p * .07 + 30), fbm(p * .30 + 14); wv = .5 + .5 * np.sin((x * .7 + y) * 22); cl = mix(A(.034, .043, .060), A(.054, .066, .084), ss(.32, .68, a)); cl = mix(cl, A(.110, .120, .126), ss(.6, .97, ao) * ss(.46, .66, b + (c - .5) * .5) * .45); sw = mix(A(.205, .190, .150), A(.130, .112, .078), ss(.34, .64, a)); sw = mix(sw, A(.105, .088, .040), ss(.46, .66, fbm(p * .14 + 8)) * .7)
        oil = ss(.50, .70, big + (c - .5) * .2); bd = ss(.60, .69, fbm(p * A(.12, .07, .12) + 44) + (c - .5) * .10 + .10 * ss(118, 146, y) * ss(4, 12, z)); drip = ss(.52, .66, vn(np.stack([x * .55 + b, y * .05, z * .3], -1)) * .75 + c * .3) * ss(5, 12, z) * ss(88, 100, y) * ss(152, 146, y) * ss(15, 8, np.abs(x)); f_ = np.zeros(d_ := y.shape)
        for k_, v_ in (('cl', cl), ('sw', sw)):
            v_ = mix(v_, A(.017, .014, .011), oil * .78); v_ = mix(v_, A(.046, .016, .011), bd * .72); v_ = mix(v_, A(.056, .038, .020), drip * .6); v_ = mix(v_, A(.060, .046, .030), ss(.50, .68, mid) * .45); v_ = v_ * (.80 + .22 * wv + .35 * (vn(p * 5) - .5))[..., None]; v_ = mix(v_, A(.020, .016, .014), ss(.75, .30, ao) * .55); bh = belly_hole(p, (vn(p * A(.6, .12, .6) + 5) - .5) * 9 + (vn(p * A(2.4, .5, 2.4)) - .5) * 2.4, n2 - .5); v_ = mix(v_, A(.070, .036, .022), ss(8, 1.5, bh + (b - .5) * 9) * .75); v_ = mix(v_, A(.030, .010, .008), ss(3.4, .4, bh + (b - .5) * 5) * .8); v_ = mix(v_, A(.20, .18, .13), ss(.45, .05, edge) * (bh > 5) * .5 * vn(p * 4))
            if k_ == 'cl': cl = v_
            else: sw = v_
        o = np.where((mat == SHIRT)[..., None], sw, o); r = np.where(mat == SHIRT, .93, r); _, tp = boils(p); bo = mix(A(.140, .052, .040), A(.150, .092, .055), ss(.55, .90, tp + (b - .5) * .7)); bo = mix(bo, A(.235, .190, .100), ss(.90, .985, tp + (fbm(p * 1.1 + 3) - .5) * .25) * .7); bo = mix(bo, A(.10, .020, .022), ss(.80, .93, ridge(p * 1.2 + 6)) * .5 * (1 - ss(.7, .95, tp))); me = mix(A(.13, .115, .095), A(.080, .034, .015), ss(.40, .58, b * .5 + c * .5)); o = np.where((mat == BOIL)[..., None], bo, np.where((mat == METAL)[..., None], me, o)); r = np.where(mat == BOIL, .40 + .20 * c, np.where(mat == METAL, .55, r))
    gd = np.minimum(np.abs(y - SEAM - .9), 9); te = mix(A(.33, .27, .13), A(.10, .062, .028), np.clip(ss(.5, .72, b) + ss(.55, .72, c) * .5, 0, 1)); gm = mix(A(.105, .030, .026), A(.040, .014, .010), ss(.4, .6, b)); bt = mix(A(.050, .032, .021), A(.016, .013, .010), ss(.35, .65, b)); bt = np.where((y < 2.8)[..., None], A(.012, .011, .010) * (1 + c[..., None]), bt)
    e = m - A(ex, ey, ez - 1.35); e = e / (ln(e)[..., None] + 1e-6); re = ln(e[..., :2] - A(-.05, .02)); ec = mix(A(.26, .20, .085), A(.13, .022, .014), np.maximum(ss(.66, .90, ridge(e * 3 + 2)) * .8, ss(.50, .9, re) * .8)); ec = mix(ec, A(.20, .20, .115), ss(.46, .38, re)); ec = mix(ec, A(.045, .042, .025), ss(.20, .12, re)); bi = mix(A(.105, .050, .030), A(.19, .13, .08), c)
    for i, col, ro in ((RAW, rw, .42), (CLOTH, cl, .92), (BOOT, bt, .68), (EYEB, ec, .22), (VOID, rw * .08, .8), (TOOTH, te, .38), (GUM, gm, .34), (BILE, bi, .16)): k = (mat == i)[..., None]; o = np.where(k, col, o); r = np.where(k[..., 0], ro + .12 * (c - .5), r)
    k = ss(1.1, 0, edge) * (mat == SKIN); o = mix(o, A(.105, .024, .018), k * .75); k2 = ss(2.4, .9, edge) * (mat == SKIN) * (1 - k); o = mix(o, A(.15, .075, .060), k2 * .4); return o * (.78 + .44 * c)[..., None] * (.20 + .80 * ao)[..., None], r + (.95 - r) * ss(.42, .10, ao)

# ── 綁定 ──
def weights(P):
    ID = X.ID; W = np.zeros((len(P), len(ID))); x, y, z = P.T; m = np.stack([np.abs(x), y, z], -1); q = np.concatenate([np.stack(v, 1) for v in ([w[k] for k in (1, 2, 3, 5, 6)] for w in (flesh(P[i:i + 60000].astype(np.float32)) for i in range(0, len(P), 60000)))]); tor, da, ta, dl, tl = q.T
    def put(b, w):
        if b.endswith('L'): W[:, ID[b]] += w * (x >= 0); W[:, ID[b[:-1] + 'R']] += w * (x < 0)
        else: W[:, ID[b]] += w
    aw = ss(3.5, -3.5, da - tor) * ss(0, 13, ta) * ss(17, 22, m[:, 0]) * (y > 86); aw = np.maximum(aw, m[:, 0] > 50); fw = ss(LA - 6, LA + 6, ta); hw = ss(END - 3.5, END + 2, ta); tw = ss(LA + 5, END - 2, ta) * .85
    put('armL', aw * (1 - fw)); put('foreL', aw * fw * (1 - tw) * (1 - hw)); put('twistL', aw * fw * tw * (1 - hw)); Q, _, B, V = X.part('body'); names = sorted(ID, key=ID.get)
    def near(sel, keep, w, main):
        i = np.flatnonzero(w > 0); j0 = np.flatnonzero(sel); t, j = cKDTree(Q[j0]).query(m[i], 6); k = 1 / (t + .25) ** 2; j = j0[j]; M = np.zeros((len(i), len(ID)))
        for e in range(6):
            for c in range(4): np.add.at(M, (np.arange(len(i)), B[j[:, e], c]), k[:, e] * V[j[:, e], c])
        M = M * np.array([keep(b) for b in names]); M[M.sum(1) < 1e-6, ID[main]] = 1; M /= M.sum(1, keepdims=True)
        for e, b in enumerate(names):
            if b.endswith('L') and M[:, e].any(): r_ = x[i] < 0; W[i, e] += M[:, e] * w[i] * ~r_; W[i, ID[b[:-1] + 'R']] += M[:, e] * w[i] * r_
    near(Q[:, 0] > 50, lambda b: b == 'handL' or b[0] == 'f' and b[1].isdigit() and b.endswith('L'), aw * hw, 'handL')
    rest = 1 - aw; hipy = 90 - 6 * ss(4, 20, z) + .30 * m[:, 0]; lw = ss(8, -8, y - hipy) * rest; lw = lw * np.where(z > 8, ss(4, -4, tor + 1.5 - dl * 0 - np.where(y > 80, 0, 99)) * 0 + ss(3, -5, y - (hipy - 4)), 1.); kw = ss(LL - 7, LL + 7, tl); an = ss(15, 8, y - (z - 2) * .08); s_ = ss(-2.5, 2.5, x); t = lw * (1 - kw); W[:, ID['thighL']] += t * s_; W[:, ID['thighR']] += t * (1 - s_); put('shinL', lw * kw * (1 - an)); near((Q[:, 1] < 22) & (Q[:, 0] > 0), lambda b: b in ('footL', 'toeL'), lw * kw * an, 'footL')
    rest = rest - lw; c = .5 * ss(9, 24, m[:, 0]) * ss(126, 140, y); put('clavL', rest * c); rest = rest * (1 - c); u = y - .10 * np.maximum(z, 0) # 肚子跟著腰，不跟著胸口折
    g = [ss(-9, 9, u - v) for v in (101, 114, 129)]; nz = y + .35 * (z - 5); h = ss(152, 160.5, nz); k = ss(141.5, 152, nz) * (1 - h); body = 1 - h - k
    for b, w in (('hips', 1 - g[0]), ('spine1', g[0] * (1 - g[1])), ('spine2', g[0] * g[1] * (1 - g[2])), ('chest', g[0] * g[1] * g[2]), ('neck', None), ('head', None)): put(b, rest * (body * w if w is not None else k if b == 'neck' else h))
    return W / W.sum(1, keepdims=True)
def smooth(P, W, F):
    """相鄰頂點的綁定抹平，關節處不會扯出尖角；手指不動"""
    from scipy.sparse import coo_matrix
    i = np.r_[F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]]; j = np.r_[F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]]; M = coo_matrix((np.ones(len(i)), (i, j)), (len(P),) * 2).tocsr(); M.data[:] = 1; M = M.multiply(1 / np.asarray(M.sum(1))).tocsr(); k = (.6 * ss(56, 50, np.abs(P[:, 0])))[:, None]
    for _ in range(6): W = W * (1 - k) + (M @ W) * k
    return W / W.sum(1, keepdims=True)
def dense(P):
    """臉與手多分一些面與貼圖"""
    c = A(0, ey - 5, 6); r = ln(P - c); Q = P + (P - c) * (.95 * 13 * np.tanh(r / 13) / (r + 1e-6))[:, None]; h = np.stack([np.sign(P[:, 0]) * 57, 0 * P[:, 0] + 110, 0 * P[:, 0] + 20], 1); return Q + (P - h) * (.55 * ss(54, 58, np.abs(P[:, 0])))[:, None]
def main(size, rebind=False):
    name = f'spitter{KIND}'; f = f'{CACHE}/{name}.npz'
    if not rebind:
        P, F = X.mesh((-76, -1, -26), (76, 184, 48), .55, 30000, dense, True); v, F, U = K.unwrap(dense(P), F, size); P = P[v]; N = K.normal(P.astype(np.float32), .2, False); back = (np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * N[F].sum(1)).sum(1) < 0; F[back] = F[back][:, ::-1]; print('頂點', len(P), '翻正', back.sum(), flush=True); assert len(P) < 65536; np.savez(f, P=P, N=N, U=U, F=F)
        for im, s, q in zip(K.textures(P, F, U, N, size, .06), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/{name}_{s}.webp', quality=q, method=6)
    q = np.load(f); P, N, U, F = (q[k] for k in 'PNUF'); W = weights(P); _, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; first = np.zeros(n, int); first[inv] = np.arange(len(P)); W = smooth(P[first], W[first], inv[F])[inv]; out = b''
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    b, w = X.quant(W); x = P / 100; lo, hi = x.min(0), x.max(0); part = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    r5 = lambda v: [round(float(c) / 100, 5) for c in v]; json.dump(dict(height=1.78, rest=[r5(J[b]) for b in X.H['bones']], tip=[r5(TIP[b]) for b in X.H['bones']], parts=dict(skin=part)), open(f'{ROOT}/src/assets/ext/{name}.json', 'w')); open(f'{ROOT}/src/assets/ext/{name}.bin', 'wb').write(out); print('完成', name, len(P), len(F))
AO = ((.6, .25), (1.8, .35), (5., .40))
VIEWS = dict(body=[((0, 90, 4), 95, a, 0) for a in (0, 40, 90, 180)], head=[((0, 158, 6), 17, a, 0) for a in (0, 42, 90)], belly=[((0, 108, 10), 36, a, 0) for a in (0, 45)])
if __name__ == '__main__':
    grids(); belly_maps(); K.field, K.paint = field, paint
    if KIND == 3: seed_boils()
    seed_sores(); K.look.__defaults__ = (AO,)
    if sys.argv[2:3] == ['--preview']: v = (sys.argv[4:] or ['body'])[0]; X.render(sys.argv[3], VIEWS[v], 300 if v != 'body' else 250, 330 if v != 'body' else 400, {'body': .09, 'head': .04, 'belly': .06}[v])
    else: main(int(sys.argv[2]) if sys.argv[2:3] and sys.argv[2].isdigit() else 2048, '--bind' in sys.argv)
