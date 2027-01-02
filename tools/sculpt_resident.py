"""雕塑兩種殭屍居民 → src/assets/ext/resident{,2}.bin/.json、tools/tex/resident{,2}_{a,n,r,ha,hn,hr}.webp、src/assets/tex/resident{,2}_hair.webp

用法：python3 tools/sculpt_resident.py <1|2> [貼圖邊長 [只重算的部位 head skin hair bind…]]（只看造型：<1|2> --preview <圖檔> <body|front|head|mouth|legs|hand>）；之後依序執行 node tools/pack_ext.mjs resident、node tools/bake_maps.mjs resident（2 為 resident2）
1 為穿外套與牛仔褲的中年男性，2 為穿無袖格紋工作衫與及膝短褲的成年女性。骨架、頭、手取自 src/assets/humans.bin 的人體，衣物、傷口與張開的嘴另外雕塑，短髮為自行產生的髮片。
共用 tools/sculpt_crawler.py、sculpt_axeman.py 的函式。單位為公分，腳底為 y=0，+x 為角色左側。
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
import sculpt_crawler as K, sculpt_axeman as X
from sculpt_crawler import A, ROOT, ball, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn
from sculpt_axeman import chain, fold, mix

MAN = sys.argv[1:2] != ['2']; NAME = 'resident' if MAN else 'resident2'; CACHE = os.environ.get('CACHE', '/tmp') + '/' + NAME; os.makedirs(CACHE, exist_ok=True)
X.BODY = X.H['kinds']['sa_m' if MAN else 'la_f']; SC = 17400 / (175 if MAN else 170); X.warp = lambda p: np.asarray(p, float) * SC
J = {b: X.warp(X.BODY['rest'][i]) for b, i in X.ID.items()}; TIP = {b: X.warp(X.BODY['tip'][i]) for b, i in X.ID.items()}
EC, ER = (A(2.93, 163.2, 12.80), 1.58) if MAN else (A(3.12, 162.6, 12.06), 1.62); ex, ey, ez = (float(v) for v in EC) # 眼球中心與半徑
SEAM = ey - (7.05 if MAN else 6.72); NECK = ey - 17.5; OPEN = .22 if MAN else .27; PY, PZ = SEAM + 2.6, 4.6 # 嘴縫高度、頭與身體的接縫、下顎張開的角度與轉軸
ARM, LEG = [J['armL'], J['foreL'], J['handL']], [J['thighL'], J['shinL'], J['footL']]; LA, LL = [np.linalg.norm(c[1] - c[0]) for c in (ARM, LEG)]; END, FOOT = LA + np.linalg.norm(ARM[2] - ARM[1]), LL + np.linalg.norm(LEG[2] - LEG[1]); G = {}
def grids():
    os.environ['CACHE'] = CACHE; g = X.Grid; h = J['handL']
    G.update(body=g('body', (-3, -3, -20), (70, 180, 46), 1., .7), soft=g('soft', (-3, -3, -24), (70, 180, 50), 1., 2.4), hand=g('hand', (h[0] - 7, h[1] - 18, h[2] - 7), (h[0] + 11, h[1] + 9, h[2] + 19), .22, .20), shoe=g('shoe', (8, -4, -12), (32, 30, 28), .5, .45), head=g('head', (-2, ey - 27, -14), (14, ey + 14, 21), .22, .24))
SKIN, RAW, EYEB, VOID, TOOTH, GUM, COAT, SHIRT, JEAN, LEATHER, SOLE, CANVAS, SOCK, BUTTON, NAIL = range(15)
lerp = lambda a, b, t: a + (b - a) * t
def tab(v, a, b): return np.interp(v, a, b).astype(np.float32)

# ── 皮肉：身體、手、頭接成一體，兩個網格共用，接縫才會吻合 ──
def unjaw(p, full=False):
    """把張開的下顎還原成閉嘴的位置；t 為 0 上顎、1 下顎"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; f = np.maximum(z - PZ, 0); t = np.clip((SEAM - y) / (OPEN * f + .25), 0, 1) * ss(-1, 3, z - PZ); t = t * t * (3 - 2 * t) if not full else t * 0 + 1; a = OPEN * t * ss(ey - 25, ey - 14, y) * (1 if full else ss(8.8, 4.2, np.abs(x))); c, s = np.cos(a), np.sin(a); Y, Z = y - PY, z - PZ; return np.stack([x, Y * c + Z * s + PY, -Y * s + Z * c + PZ], -1), t
def crook(p):
    """左右不對稱：鼻樑、嘴與下巴略歪"""
    p = p.copy(); y = p[..., 1]; k = ss(ey - 20, ey - 9, y) * ss(ey + 6, ey, y) * ss(4, 10, p[..., 2]); p[..., 0] += k * (.22 * np.sin((y - ey) * .55 + (.5 if MAN else 2.4))); p[..., 1] += k * .035 * p[..., 0] * (1 if MAN else -1); return p
def flesh(p):
    m = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1); y = p[..., 1]; b = G['body'](m); h = J['handL']; far = (m[..., 0] > h[0] - 6.8) & (y > h[1] - 16) & (y < h[1] + 6) & (p[..., 2] > h[2] - 5)
    if far.any(): u = m[far]; w = ss(-1.5, 1.5, (u - A(*h)) @ (A(*(h - J['foreL'])) / np.linalg.norm(h - J['foreL']))); hd = G['hand'](u); b[far] = b[far] + (hd - b[far]) * w
    up = (y > ey - 24) & (m[..., 0] < 12.5)
    if up.any(): u = unjaw(crook(p[up]))[0]; u[:, 0] = np.abs(u[:, 0]); k = ss(ey - 24, ey - 20, y[up]) * ss(12.5, 9.5, u[:, 0]); b[up] = b[up] + (G['head'](u) - b[up]) * k
    return b
# 傷口：（中心, 半徑, 深度）；值小於 0 為傷口內
WOUNDS = [((8.6, 146.0, 3.2), (3.0, 3.6, 3.0), .5), ((-6.0, ey - 5.6, 12.0), (1.0, 2.3, 2.5), .30), ((2.0, ey + 5.2, 15.0), (1.9, .55, 2.), .16)] if MAN else [((9.2, 142.6, 1.5), (4.6, 3.6, 4.2), .85), ((5.6, ey - 6.0, 11.0), (1.7, 2.3, 2.6), .38), ((-3.6, ey + 4.4, 13.0), (1.3, .75, 2.), .16), ((-42.5, 111.5, 9.5), (3.0, 4.2, 3.4), .55), ((36.5, 119, 3.8), (2.0, 3.0, 2.6), .30), ((-19.0, 34.5, 7.4), (2.8, 5.0, 3.2), .62), ((14.0, 54.5, 11.5), (2.7, 2.1, 2.6), .22), ((-13.5, 53.0, 11.5), (2.0, 2.6, 2.6), .22), ((17.5, 31.5, 8.5), (1.3, 5.0, 3), .26)]
def torn(p, n2):
    w = np.full(p.shape[:-1], 9., np.float32); dep = 0 * w; e = (vn(p * 1.1 + 4) - .5) * .75 + (n2 - .5) * .7
    for c, r, k in WOUNDS: q = (ln((p - A(*c)) / A(*r)) - 1) * min(r) * .7 + e * min(1, min(r)); dep = np.where(q < w, k, dep); w = np.minimum(w, q)
    return w, dep
def wounded(p, d, mat, edge, n2):
    """咬開的傷口：中央凹陷、皮膚邊緣翹起"""
    w, k = torn(p, n2); near = np.abs(d) < 2.5; w = np.where(near, w, 9.); d = d + k * ss(.05, -.55, w) + k * .45 * ss(-.4, -1.2, w) * (vn(p * 1.4 + 8)) - (.10 + .16 * k) * np.exp(-((w - .16) / .13) ** 2); return d, np.where(w < 0, RAW, mat), np.minimum(edge, np.abs(w))
def pores(p, n1, n2):
    """皮膚細節：皺縮、裂紋與毛孔"""
    q = n1[..., None] * 1.6; y = p[..., 1]; d = (ridge(p * 1.15 + q) - .6) * .055 + (ridge(p * 3.4) - .6) * .030 + (vn(p * 9) - .5) * .020 + (fbm(p * .6 + 60, 3) - .5) * .16
    up = y > ey - 24
    if up.any(): u = p[up]; d[up] = d[up] * .30 + (ridge(u * 5.6) - .6) * .016 + (fbm(u * 12, 2) - .5) * .022
    return d - .045 * ss(.88, .96, ridge(p * .42 + q)) * ss(ey - 30, ey - 60, y)

# ── 頭 ──
_r = np.random.default_rng(31 if MAN else 12); LOST = {(0, 4), (1, 9)} if MAN else {(1, 3)}; ROWS = [[(a, (.36 if abs(a) < .9 else .44) * (1 if u == 0 or abs(a) > .9 else .74) * _r.uniform(.92, 1.10), (1.0 if u else 1.02) * _r.uniform(.88, 1.10), _r.uniform(-.11, .11), _r.uniform(-.09, .09)) for i, a in enumerate(np.linspace(-1.42, 1.42, 14)) if (u, i) not in LOST] for u in (0, 1)]
FZ = 11.25 if MAN else 10.85
arch = lambda a, u=0: (2.62 * np.sin(a) * (1 - .06 * u), FZ + (3.45 - .22 * u) * np.cos(a))
def mouth(p):
    d = np.full(p.shape[:-1], 9., np.float32); g = d.copy(); low = unjaw(p, True)[0]
    for u, row in enumerate(ROWS):
        q = p if u == 0 else low; s = 1 if u else -1; y0 = SEAM + (.42 if u == 0 else -.70)
        for a, w, h, tilt, out in row:
            x, z = arch(a, u); r = (q - A(x + np.sin(a) * out, y0, z + np.cos(a) * out)) @ rot(0, a, tilt); y = r[..., 1] * s; b = np.abs(np.stack([r[..., 0] * (1 + .16 * (1 - np.clip(y / h, 0, 1))), y - h * .4, r[..., 2] + .05 * y], -1)) - A(w - .15, h * .62 - .13, .10); d = np.minimum(d, ln(np.maximum(b, 0)) + np.minimum(b.max(-1), 0) - .13)
        v = np.linspace(-1.55, 1.55, 11)
        for a, b in zip(v, v[1:]): (xa, za), (xb, zb) = arch(a, u), arch(b, u); g = smin(g, cap(q, (xa, y0 - s * .48, za - .05), (xb, y0 - s * .48, zb - .05), .46), .2)
    return d, smin(g, ell(low, (.2, SEAM - 1.0, FZ - .2), (1.65, .62, 3.5), rot(.06, 0, .05)), .2)
def lids(m, sg):
    """眼裂的上下緣；sg 為 +1 左眼、-1 右眼，兩眼張開程度不同"""
    u = np.clip((m[..., 0] - ex) / 1.42, -1.2, 1.2); y = m[..., 1] - ey - .10 * u; up, lo = (.58, .48) if MAN else (.56, .52); up = np.where(sg > 0, up, up * .72); s = np.sqrt(np.clip(1 - np.abs(u) ** 2.3, 0, 1)); return np.maximum(np.maximum(y - up * s * (1 - .10 * u), -y - lo * s * (1 + .12 * u)), (np.abs(m[..., 0] - ex) / 1.42 - 1) * 1.4)
def head_field(p, fine=False):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; n1, n2 = fbm(p * .55 + 3), fbm(p * 1.7 + 9); w = n2 - .5; d = flesh(p); c = unjaw(crook(p))[0]; m = np.stack([np.abs(c[..., 0]), c[..., 1], c[..., 2]], -1); L = lambda a, b, e: (a, ey + b, ez + e)
    # 消瘦：眉骨、顴骨與下顎浮出，太陽穴、臉頰、眼窩陷下
    g = 1. if MAN else .62
    d = smin(d, cap(m, L(1.1, 1.75, 1.45), L(4.4, 1.95, .1), .62 * g, .55 * g), .9); d = smin(d, cap(m, L(3.9, -2.7, .55), L(6.1, -1.9, -2.9), .62, .55), 1.1); d = smin(d, cap(m, L(1.6, -11.2, 1.1), L(5.4, -7.8, -5.2), .72, .70), 1.6)
    d = smax(d, -ell(m, L(6.5, -5.7, -1.6), (1.5 + .3 * g, 3.1, 3.2)), 2.2); d = smax(d, -ell(m, L(7.55, 2.6, -2.8), (1.1, 2.5, 2.8)), 1.3); d = smax(d, -ell(m, L(2.5, -1.9, 3.2), (1.7, .55, 1.4), rot(0, 0, -.25)), .8)
    d = d + ((n1 - .5) * .26 + w * .06) * ss(7.2, 6.4, np.abs(x))
    if MAN: d = smin(d, ell(c, (0, ey - 4.4, ez + 4.0), (1.0, .75, .75)), .7) - .10 * np.exp(-(ln((c - A(0, ey - 1.7, ez + 2.9)) / A(.8, 1.1, 1.2))) ** 2) # 厚實的鼻頭與鼻樑骨節
    # 耳：耳輪、對耳輪與耳甲
    q = (np.stack([np.abs(x), y, z], -1) - A(7.75 if MAN else 7.35, ey - 1.9, 3.5)) @ rot(.12, .42, -.06); rr = np.sqrt((q[..., 2] / 1.55) ** 2 + ((q[..., 1] + .1) / 2.85) ** 2); er = ell(q, (0, 0, 0), (.42, 3.05, 1.80 - .0)); er = smin(er, np.maximum(ln(np.stack([(rr - .95) * 1.7, q[..., 0] - .24], -1)) - .18, -q[..., 1] - 1.7), .34); er = er + .20 * np.exp(-((rr - .78) / .11) ** 2) * ss(0, .2, q[..., 0]) * ss(-1.2, -.2, q[..., 1]); er = smax(er, -ell(q, (.62, -.35, .35), (.62, 1.25, .80)), .15); d = smin(d, er, .30)
    skin = d.copy(); mat = np.full(d.shape, SKIN, np.int8); edge = np.full(d.shape, 9., np.float32); d, mat, edge = wounded(p, d, mat, edge, n2)
    if MAN: ear = ell(p, (-8.0, ey + 1.2, 1.5), (2.2, 1.5, 3)) + w * 1.2; d = smax(d, -np.where(np.abs(x) > 6.9, ear, 9.), .15); mat = np.where((ear < .15) & (x < -6.9), RAW, mat); edge = np.where(x < -6.5, np.minimum(edge, np.abs(ear)), edge) # 缺了一角的右耳
    # 眼：眼瞼是包著眼球的一層皮，從眼裂露出眼球
    e = ball(m, (ex, ey, ez), ER); ap = lids(m, np.sign(x)); front = z > ez - .5; sh = np.where(z < ez - 1.2, 9., ball(m, (ex, ey, ez - .03), ER + .26)); d = np.where(front, smin(d, sh, .35), d); cut = np.where(front, ap, 9.); d = smax(d, -np.maximum(cut, -(e + .02)), .07); d = d - .07 * np.exp(-((ap - .10) / .09) ** 2) * front * (np.abs(e - .2) < .6)
    mat = np.where((ap < .11) & front & (e < .5) & (mat == SKIN), RAW, mat); mat = np.where((e < d + .01) & front, EYEB, mat); d = np.where(front, np.minimum(d, e), d); tear = ball(m, (ex - 1.42, ey - .13, ez + 1.02), .20); mat = np.where(tear < d, RAW, mat); d = smin(d, tear, .08)
    # 口腔：乾縮的嘴唇往外翻，露出牙齒與牙齦
    lo = SEAM - OPEN * np.maximum(z - PZ, 0) * .98; mid, hh = (SEAM + lo) / 2 + .10, np.maximum((SEAM - lo) / 2 + .16, .2); half = (2.55 if MAN else 2.35) + (n1 - .5) * .7 + (.35 * (x < 0) if MAN else .30 * (x > 0)); u = np.abs(c[..., 0]) / half; o = np.maximum((np.abs(y - mid) - hh * np.sqrt(np.clip(1.02 - u ** 2.2, 0, 1))), np.abs(c[..., 0]) - half) + w * .30; o = np.where(z > 9, o, 9.); cav = smin(ell(p, (0, SEAM - 1.5, FZ - .6), (2.75, 2.5, 4.6)), np.maximum(o, FZ - .4 - z), .25); cav = np.where((z > 5) & (y > ey - 12), cav, 9.)
    d = d - .13 * np.exp(-((o - .32) / .26) ** 2) * (np.abs(skin) < 1.2); d = smax(d, -cav, .16); mat = np.where((o < .36 + .35 * w) & (np.abs(skin) < 1.4) & (mat == SKIN), RAW, mat); mat = np.where((cav < .10) & (skin < -.4), np.where(skin < -3.2, VOID, RAW), mat); edge = np.minimum(edge, np.where((z > 9) & (y < ey - 4), np.abs(o - .30), 9.))
    T, gm = mouth(p); gm = np.where(skin < .2, gm, 9.); mat = np.where(gm < d, GUM, mat); d = smin(d, gm, .10); mat = np.where(T < d, TOOTH, mat); d = np.minimum(d, T)
    for a, b, r in (((-1.5, .1, 14.6), (-1.7, -2.4, 14.3), .08), ((1.2, .1, 14.7), (1.1, -2.5, 14.5), .055), ((-2.3, 0, 13.9), (-2.45, -2.0, 13.5), .11)): s = cap(p, (a[0], SEAM + a[1], a[2] - (0 if MAN else .4)), (b[0], SEAM + b[1], b[2] - (0 if MAN else .4)), r) - .07 * ss(.4, 1.3, np.abs(y - SEAM + 1.1)); mat = np.where(s < d, RAW, mat); d = smin(d, s, .16)
    d = np.maximum(d, NECK - .9 - y); d = d + .10 * ss(NECK + .1, NECK - .5, y)
    if not fine: return d, mat, edge
    sk = (mat == SKIN) * ss(0, .22, edge); dy = y - ey; mx = m[..., 0]; age = 1. if MAN else .45; d = d + sk * pores(p, n1, n2)
    fo = ss(2.7, 3.5, dy) * ss(8, 6, dy) * ss(6, 10, z); d = d + sk * age * fo * .085 * np.sin(dy * 4.6 + (n1 - .5) * 8 + np.cos(x * .6) * 1.3); d = d + sk * age * .16 * np.exp(-((mx - .55 - .05 * dy) / .15) ** 2) * ss(.6, 1.4, dy) * ss(3.6, 2.6, dy)
    f = np.abs(mx - (1.75 + (-4.0 - (m[..., 1] - ey)) * .34 + w * .35)); my = m[..., 1] - ey; d = d + sk * (.10 + .14 * age) * np.exp(-(f / .22) ** 2) * ss(-3.4, -4.4, my) * ss(-9.6, -8.2, my) * ss(8, 11, z) # 法令紋
    r = ln((m - A(ex, ey, ez + 1)) * A(1, 1.25, .5)); d = d + sk * .055 * np.sin(r * 7.5 + n2 * 5) * ss(1.75, 2.05, r) * ss(3.6, 2.5, r) * ss(1.2, -.4, dy); d = d + sk * age * .07 * np.exp(-((np.sin(np.arctan2(dy + .3, mx - 4.4) * 9) - 1) / .35) ** 2) * ss(4.7, 5.1, mx) * ss(7, 6, mx) * ss(1.8, 1, np.abs(dy)) # 眼袋、魚尾紋
    lipz = ss(1.35, .5, o) * (z > 10) * (mat != TOOTH) * (mat != GUM); d = d + lipz * (.055 * (ridge(np.stack([x * 4.5, y * .8, z], -1)) - .55)) * (np.abs(skin) < 1) # 乾裂的唇紋
    d = d - sk * brow(m, x)[0] * .06; d = d - sk * stubble(p, m) * .045 * (vn(p * 10) > .62)
    fib = np.stack([x * 4 + y * 1.4, (y - x) * .7, z * 4], -1); d = d + (mat == RAW) * ((ridge(fib) - .6) * .11 + w * .12) + (mat == TOOTH) * (ridge(p * A(6, .8, 6)) - .6) * .04 + (mat == GUM) * (ridge(p * 3.2) - .6) * .07; return d, mat, edge
def brow(m, x):
    """眉毛：（濃淡, 眉形範圍）"""
    a, y = m[..., 0], m[..., 1] - ey; c = 2.05 + .42 * np.sin(np.clip((a - 1.0) / 4.2, 0, 1) * 2.6) - .28 * ss(3.6, 5.2, a) - (.15 if MAN else 0); th = (.52 if MAN else .30) * ss(.7, 1.6, a) * ss(5.6, 3.6, a) + .02; k = ss(1.15, .35, np.abs(y - c) / th) * (m[..., 2] > 8) * (a < 5.8); s = np.stack([a * 2.2 + y * 1.2, y * 7.5 - a * 3.4, x * .4], -1); return k * ss(.40, .62, vn(s) * .6 + vn(s * 2.1) * .4), k
def stubble(p, m):
    if not MAN: return 0 * p[..., 0]
    a, y, z = m[..., 0], m[..., 1] - ey, p[..., 2]; b = np.maximum(ss(-5.3, -5.9, y) * ss(-16.5, -13, y) * ss(3, 7, z), ss(.5, -2, y) * ss(4.5, 6, a) * ss(1.2, 2.5, z) * ss(6.5, 4.5, z)); return b * (1 - ss(2.1, 3.2, a) * ss(-8.0, -6.6, y) * ss(9, 11, z) * .5) * (.45 + .55 * ss(.35, .6, fbm(p * .7 + 12)))

# ── 衣著 ──
def shell(c, e, t=.62, deep=3.5):
    """把實心的布料在邊緣（e=0）內側挖空，看得到布的厚度與內裡"""
    return smax(smax(c, e, .12), -np.maximum(c + t, -e - deep), .1)
def ring(p, r0): zc = 1. + (p[..., 1] - 144) * .5; return np.sqrt((p[..., 0] / 1.06) ** 2 + (p[..., 2] - zc) ** 2) - r0, zc
def collar(p, r0, back, fall, tip, gap, n1):
    """衣領：貼著脖子立起，再往外翻下；gap 為前方敞開的角度"""
    y = p[..., 1]; rr, zc = ring(p, r0); front = ss(-2, 7, p[..., 2] - zc); yt = back - .40 * np.maximum(p[..., 2] - zc + 3, 0) + (n1 - .5) * 1.4; st = np.maximum(np.abs(rr - .1) - .40, np.maximum(y - yt, back - 10 - y)); wing = np.maximum((np.abs(rr - .75 - (yt - y) * 1.25) - .52) * .64, np.maximum(y - yt - .1, yt - fall - tip * front - y)); an = np.abs(np.arctan2(p[..., 0], p[..., 2] - zc)); return smax(smin(st, wing, .35), (gap - an) * (r0 + 2), .15)
def rags(p): return (vn(p * A(.6, .12, .6) + 5) - .5) * 9 + (vn(p * A(2.4, .5, 2.4)) - .5) * 2.4
def tears(p, rag, w, L):
    h = np.full(p.shape[:-1], 9., np.float32)
    for q, r in L: h = np.minimum(h, (ln((p - A(*q)) / A(*r)) - 1) * min(r[0], r[1]) * .8)
    return h + rag * .22 + w * 1.6
def body_field(p, fine=False):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); a = m[..., 0]; n1, n2 = fbm(p * .22 + 3), fbm(p * .8 + 9); w = n2 - .5; rag = rags(p); shp = x.shape
    da, ta, ua = chain(m, ARM); dl, tl, ul = chain(m, LEG); soft = G['soft'](m); isarm = ss(3, -3, da - 9) * ss(1, 9, ta) * ss(13, 18, a); d = flesh(p) + w * .22 + (n1 - .5) * .3; mat = np.full(shp, SKIN, np.int8); edge = np.full(shp, 9., np.float32); seam = edge.copy()
    d, mat, edge = wounded(p, d, mat, edge, n2); d = smax(d, y - NECK - .5, .05); side = np.sign(x) * 7.7; knee, ank = np.exp(-((tl - LL) / 9) ** 2), ss(LL + 14, FOOT - 4, tl); dg = A(.35, .93, .1); torso = 1 - isarm
    SE = seam
    def wear(c, id_, e=None, press=.55):
        """穿上一層；底下的東西壓到布料內側"""
        nonlocal d, mat, edge, SE
        d = np.where((c < press) & (e is None or e < -.4 if e is None else e < -.4), np.maximum(d, c + press), d); SE = np.where(c < d, 9., SE); mat = np.where(c < d, id_, mat); edge = np.where((c < d + .02) & (e is not None), np.abs(e) if e is not None else 9., edge); d = np.minimum(d, c)
    def panel(c, q, h, st=True):
        """貼在布料上的裁片：口袋、領片、門襟"""
        nonlocal seam
        if st: seam = np.minimum(seam, np.where(q < .6, np.abs(q + .38), 9.))
        return c - h * ss(.14, -.14, q)
    def box(cx, cy, hw, hh, k, sg=0): q = np.maximum(np.abs((a if not sg else x * sg) - cx) - hw, np.abs(y - cy) - hh); return np.where(k, q, 9.)
    # 牛仔褲
    j = soft - .75; tube = dl - (tab(tl, [0, 14, 28, LL, LL + 14, LL + 30, FOOT], [9.4, 9.6, 8.8, 7.5, 7.4, 7.2, 7.5]) if MAN else tab(tl, [0, 14, 26, LL], [8.9, 9.6, 9.6, 9.4])); j = smin(j, np.where(tl > .5, tube, 9.), 2.6)
    lz_ = .35 + .9 * ss(.36, .62, vn(p * .13 + side[..., None])); du = ul + A(.28, 0, .34) * np.sign(vn(p * .06 + 2) - .5)[..., None]; du /= ln(du)[..., None]; F = (fold(p, du, .21, .85, side[..., None]) * (.70 + 1.1 * knee + 1.2 * ank) + fold(p, du, .46, .95, side[..., None] + 3) * (.18 + .35 * knee + .5 * ank)) * lz_; cr = np.exp(-(ln(m - A(4, 84, 6)) / 9) ** 2); F = F + cr * fold(p, A(.5, .86, 0), .24, 1., 4.) * 1.6; F = F * ss(100, 90, y); j = j - F * (1 if MAN else .72)
    j = panel(j, box(12.6, 86.5, 4.6, 5.4, z < -4), .32); q = np.maximum(ln(np.stack([a - 15.5, y - 98], -1)) - 6.6, 82 - y); j = panel(j, np.where((z > 2) & (y < 97), q, 9.), -.16); fly = np.where((z > 4) & (y > 84), np.abs(x - .2), 9.); j = j - .12 * np.exp(-((fly - .1) / .5) ** 2); os_ = np.where(y < 96, np.abs(z - (.5 + (tl * .04))) + 9 * (a < 13), 9.); ins = np.where((tl > 12) & (a < J['shinL'][0] - 1.5), np.abs(z - 1.5), 9.); j = j - .12 * np.exp(-(os_ / .3) ** 2) - .10 * np.exp(-(ins / .3) ** 2); seam = np.minimum(seam, np.minimum(np.abs(os_ - .4), np.abs(np.where(fly < 5, np.abs(x - 2.6), 9.))))
    if MAN: e = np.maximum(3.6 + .22 * np.maximum(6 - z, 0) * -.4 + rag * .12 - y, -99); e = np.maximum(e, tears(p, rag, w, [((17.4, 50.5, 11), (3.2, 2.2, 5)), ((-13.0, 58, 12), (1.6, 2.6, 5)), ((-21, 30, 6), (1.4, 3.4, 4))]) * -1)
    else: e = np.maximum(tl - (32.5 + np.where(x > 0, 0, 1.6)) + rag * .28, -99)
    hem = np.where(MAN, np.abs(y - 5.4), np.abs(tl - 30.6)); seam = np.minimum(seam, hem) if MAN else seam; top = 100 + 0 * y; j = shell(j, e, .6, 3.); j = np.where((y > 104) | (isarm > .3) | (a > 34), 9., np.maximum(j, y - top)); 
    # 腳：鞋襪
    near = (y < 24) & (a > 6)
    if near.any():
        mm, yy = m[near], y[near]; s0 = G['shoe'](mm) - .25; f = J['footL']; lz, lx = mm[:, 2] - f[2], mm[:, 0] - f[0]; dd, qq = d[near], mat[near]; top_ = (9.2 + .10 * np.abs(lz)) if MAN else 8.4 + .14 * np.maximum(-lz, 0) - .05 * np.maximum(lz, 0)
        sock = np.maximum(cap(mm, (f[0], 6., f[2] - 1), (f[0] - .5, 17, f[2] - 1), 4.6, 5.0) - .35 * fold(mm, A(0, 1, 0), .5, 1.6, 2.), yy - (14.0 if not MAN else 13)) # 襪子
        qq = np.where(sock < dd, SOCK, qq); dd = np.minimum(dd, sock); up = smax(s0, yy - top_, .3); up = up - .22 * np.abs(2 * vn(mm * A(.45, .9, .45)) - 1) * ss(4, 7, yy) * ss(15, 8, lz); ton = np.maximum(np.maximum(np.abs(lx) - 2.1, s0 - .35), np.maximum(3.0 - lz, np.maximum(lz - 10.5, 3.5 - yy))); up = smin(up, ton, .12); toe = np.abs(lz - (11.2 if MAN else 12.2) + .06 * lx * lx); up = up - (.12 * ss(.12, -.12, 11.2 - lz + .06 * lx * lx) if MAN else .16 * ss(.12, -.12, 12.2 - lz + .06 * lx * lx)) * (yy > 1)
        for k_ in range(5): zz = 4.0 + k_ * 1.45; lc = cap(np.stack([np.abs(lx), 0 * lx, lz], -1), (0, 0, zz + .3), (2.3, 0, zz - .1), .20); up = np.minimum(up, np.maximum(lc, s0 - .62) + 9 * (yy < 3)) # 鞋帶
        sole = np.maximum(s0 - (.35 if MAN else .30), yy - (2.2 if MAN else 2.7) - .25 * (lz < 1)); welt = np.where(sole < up, 1, 0); r0 = np.maximum(np.minimum(up, sole), -yy); dd = np.where(yy < top_ - 1.5, np.maximum(dd, s0 + .9), dd); qq = np.where(r0 < dd, np.where(welt | (not MAN) & (lz > 12.2 + .06 * lx * lx), SOLE, LEATHER if MAN else CANVAS), qq); edge[near] = np.where(r0 < dd, 9., edge[near]); d[near] = np.minimum(dd, r0); mat[near] = qq
    d = np.where((j < .7) & (e < -.6) & (y > 9), np.maximum(d, j + .7), d); SE = np.where(j < d, seam, 9.); seam = 9. + 0 * seam; mat = np.where(j < d, JEAN, mat); edge = np.where(j < d, np.abs(e), edge); d = np.minimum(d, j); arch_ = np.exp(-(ln(m - A(19, 129, 1)) / 8) ** 2)
    if MAN:
        # 深色內衫，下襬蓋住褲頭
        s = soft - 1.0 - .9 * ss(106, 98, y) - (fold(p, dg, .15, .9, 2.) * .55 + fold(p, A(.8, .5, 0), .20, 1., 8.) * .45 * ss(112, 98, y) + fold(p, dg, .4, 1., 5.) * .2) * ss(142, 134, y); e2 = np.maximum(y - 146.6 + .46 * np.maximum(z, 0) + .1 * np.maximum(-z, 0), 90.5 + .12 * x + rag * .16 - y); s = s - .16 * np.exp(-((e2 + .9) / .5) ** 2) * (y > 120); s = smax(s, e2, .15); s = np.where((isarm > .5) | (y > 152) | (a > 24), 9., s); wear(s, SHIRT, e2)
        # 外套：前襟敞開，領片外翻
        hang = np.sqrt((x / 1.42) ** 2 + (z + .8) ** 2) - tab(y, [80, 100, 122, 132], [14.0, 13.6, 13.2, 12.0]); c = soft - 2.35 + .45 * ss(126, 136, y); c = smin(c, np.where(y < 136, hang, 9.), 4.); sl = da - tab(ta, [0, 10, LA, LA + 9, END], [6.9, 7.2, 6.8, 6.8, 6.3]); c = smin(c, np.where(ta > .5, sl, 9.), 2.6); elb = np.exp(-((ta - LA) / 7) ** 2); cuffy = ss(END - 12, END - 3, ta)
        F = isarm * (fold(p, ua, .27, 1.1, side[..., None] + 1) * (.8 + 1.7 * elb + 1.1 * cuffy) + fold(p, ua, .55, 1.2, side[..., None] + 5) * (.2 + .45 * elb + .35 * cuffy)) + torso * (fold(m, dg, .13, .9, 2.) * 1.35 + fold(p, A(.8, .5, .2), .17, .6, 6.) * 1.3 * ss(122, 96, y) + fold(p, A(.8, .6, 0), .17, 1., 8.) * .8 * ss(118, 130, y)) + arch_ * fold(p, dg, .22, 1.2, 4.) * 1.3; c = c - F * ss(150, 138, y)
        hw = tab(y, [80, 92, 112, 128, 139, 150], [11.5, 10.0, 7.6, 5.6, 5.0, 7.6]) + np.where(x > 0, .9, -.4) + (n1 - .5) * 2; op = hw - a - 40 * ss(3, -2, z); c = c - 1.3 * ss(-7, 0, op) * ss(143, 128, y); lower = 83.5 + (n1 - .5) * 3 + rag * .10 - y; neck = np.where(y > lerp(147.5, 139, ss(-3, 4, z)), .1 - ring(p, 7.7)[0], -99.); h = tears(p, rag, w, [((-31, 126.5, 5), (3.2, 4.2, 6)), ((17.5, 101, 13), (2.6, 3.4, 8)), ((-9, 118, -14), (2.3, 6.5, 7)), ((43.6, 114, 13), (2.4, 3.0, 6)), ((-19, 88, 4), (3.4, 5.0, 8)), ((14.5, 131.5, 11), (1.5, 2.4, 6))]); cf = np.where((isarm > .3) | (a > 28), ta - END + 1.6 + (n1 - .5) * 1.5, -99.); e3 = np.maximum(np.maximum(op, lower), np.maximum(neck, cf)); e3 = np.maximum(e3, -h)
        c = panel(c, box(14.6, 95.5, 5.2, 6.0, z > 1), .30); q = np.where(z > 1, np.maximum(np.abs(a - 14.6) - 5.4, np.abs(y - 101.0) - 1.9 - .5 * (1 - np.abs(a - 14.6) / 5.4)), 9.); c = panel(c, q, .34); c = panel(c, box(12.6, 124.5, 3.9, 4.6, z > 1, 1), .26); c = panel(c, np.where(z < 0, 134.5 + .02 * a * a - y, 9.), .20); c = panel(c, np.where(isarm > .5, END - 7.6 - ta, 9.), .26)
        c = c + .20 * np.exp(-(np.where((z < 0) & (y < 134), np.abs(x), 9.) / .25) ** 2); sh = np.where((a > 13) & (y > 118), np.abs(a - 19.4 + (y - 136) * .20), 9.); c = c + .24 * np.exp(-(sh / .3) ** 2) - .12 * ss(1.2, .2, np.abs(sh - .9)); seam = np.minimum(seam, np.minimum(np.abs(sh - .5), np.minimum(np.abs(op + .8), np.minimum(np.abs(lower + 1.6), np.abs(cf + 1.2)))))
        lap = 9. + 0 * a; c = shell(c, e3, .62, 2.6); c = np.where(y > 156, 9., c); c = smin(c, np.where((y > 134) & (a < 24), collar(p, 7.6, 154.2, 4.9, 2.4, .62, n1), 9.), .3); d = np.where((c < .62) & (e3 < -2.8), np.maximum(d, c + .62), d); SE = np.where(c < d, seam, SE); mat = np.where(c < d, COAT, mat); edge = np.where(c < d, np.minimum(np.abs(e3), np.where(y > 126, np.abs(lap), 9.)), edge); d = np.minimum(d, c)
        for by in (91, 103, 115, 126): k = np.where((z > 0) & (x < 0), np.maximum(ln(np.stack([a - tab(by, [80, 92, 112, 128], [13.6, 12.1, 9.7, 7.9]), y - by], -1)) - .72, np.abs(c + .05) - .22), 9.); mat = np.where(k < d, BUTTON, mat); d = np.minimum(d, k)
    else:
        # 無袖格紋工作衫：寬鬆直筒，蓋住軀幹
        s = soft - 1.5; hang = np.sqrt((x / 1.22) ** 2 + (z - .9) ** 2) - tab(y, [80, 96, 112, 126, 133, 138], [13.6, 13.6, 14.4, 14.4, 12.6, 9.0]); s = smin(s, np.where(y < 142, hang, 9.), 4.5); box_ = ((a / 1.10) ** 3 + np.abs(z - 2.8) ** 3) ** (1 / 3) - tab(y, [80, 92, 108, 125, 131, 137], [13.4, 14.0, 14.4, 14.4, 12.6, 8.0]); s = smin(s, np.where(y < 142, box_, 9.), 5.)
        F = fold(m * A(1, 1, 1), dg, .14, .9, 2.) * .8 + fold(p, A(.95, .2, .2), .16, .5, 6.) * 1.3 * ss(122, 96, y) + fold(p, A(.7, .7, 0), .20, 1., 8.) * .8 * ss(112, 126, y) + arch_ * fold(p, dg, .24, 1.2, 4.) * .9 * ss(12, 16, a) + fold(p, dg, .42, 1., 5.) * .25; s = s - F * ss(145, 134, y)
        hw = tab(y, [118, 127, 134, 141, 150], [-4.0, -.6, 2.4, 5.2, 7.4]); op = hw - np.abs(x - .4) - 40 * ss(3, -1, z); hole = 9.0 + (n1 - .5) * 1.2 - ln((m - A(23.2, 130.8, 1.8)) * A(1, .88, .8)); lower = 84.5 + 4.5 * ss(9, 17, a) + (n1 - .5) * 3 + rag * .30 - y; neck = np.where(y > lerp(146.0, 137, ss(-3, 4, z)), .1 - ring(p, 7.0)[0], -99.); h = tears(p, rag, w, [((-10.5, 87, 13), (3.0, 5.5, 8)), ((12.5, 108, 12), (2.0, 4.6, 7)), ((8, 121, -11), (2.4, 5.5, 6)), ((-13.5, 110, 9), (1.8, 3.6, 6)), ((14, 90, -9), (3.4, 5, 7))]); e3 = np.maximum(np.maximum(np.maximum(op, hole), np.maximum(lower, neck)), -h)
        pl = np.where((z > 0) & (y < 131), np.abs(x - .4) - 1.45, 9.); s = panel(s, pl, .22); s = panel(s, box(-8.9, 119.5, 3.7, 4.3, z > 0, -1) if False else np.where(z > 0, np.maximum(np.abs(x + 8.6 + .04 * (y - 119)) - 3.7, np.abs(y - 118.5) - 4.4), 9.), .24); lap = 9. + 0 * a; s = panel(s, np.where(z < 0, 134 - y, 9.), .16); seam = np.minimum(seam, np.minimum(np.abs(hole + .8), np.where(y < 96, np.abs(lower + 1.), 9.)))
        s = shell(s, e3, .55, 1.4); s = np.where((y > 151) | (da < 11) & (ta > 7) | (a > 27), 9., s); s = smin(s, np.where((y > 130) & (a < 22), collar(p, 6.9, 150.6, 4.6, 2.2, .42, n1), 9.), .3); d = np.where((s < .6) & (e3 < -1.6), np.maximum(d, s + .6), d); SE = np.where(s < d, seam, SE); mat = np.where(s < d, SHIRT, mat); edge = np.where(s < d, np.minimum(np.abs(e3), np.where(y > 124, np.abs(lap), 9.)), edge); d = np.minimum(d, s)
        for by in (92, 101.5, 111, 120.5): k = np.where(z > 0, np.maximum(ln(np.stack([x - .4, y - by], -1)) - .55, np.abs(s + .02) - .18), 9.); k = np.where(by == 101.5, 9., k); mat = np.where(k < d, BUTTON, mat); d = np.minimum(d, k)
    if not fine: return d, mat, edge
    sk = (mat == SKIN) * ss(0, .3, edge); d = d + sk * pores(p, n1, n2) + (mat == RAW) * (.18 * (ridge(p * A(2.4, .8, 2.4) + n1[..., None]) - .6) + w * .22)
    cl = (mat == JEAN) | (mat == COAT) | (mat == SHIRT); st = np.exp(-(SE / .10) ** 2); d = d + cl * (.10 * st * (.4 + .6 * (np.sin((x + y + z) * 9) > 0)) - .07 * np.exp(-((SE - .35) / .22) ** 2) * (vn(p * 2.2) > .4) - .14 * ss(.8, 0, edge) * (vn(p * A(9, 2, 9)) - .35) - (vn(p * 3.2) - .5) * .05 - .10 * fold(p, dg, .75, .8, 3.) - .07 * np.abs(2 * vn(p * .9 + 7) - 1))
    if MAN: d = d + ((mat == SHIRT) & (edge < 1.4) & (y > 120)) * .03 * np.sin((np.arctan2(x, z) * 9 + y * .2) * 9)
    d = d + (mat == LEATHER) * ((ridge(p * .8 + 3) - .6) * .13 + (vn(p * 7) - .5) * .04) + (mat == CANVAS) * ((vn(p * 8) - .5) * .05 + .02 * np.sin((x + y) * 14)) + (mat == SOLE) * (.05 * np.sin(y * 9) * (y < 2) + (vn(p * 5) - .5) * .06) + (mat == SOCK) * .05 * np.sin((np.arctan2(m[..., 0] - J['footL'][0], z - J['footL'][2])) * 26); return d, mat, edge

# ── 顏色（線性） ──
def blood(p, m, mat, n, b, c):
    """乾涸血跡的濃度 0–1；嘴、下巴、頸、胸口與雙手（男），或臉、左頸、胸口、前臂與雙腿（女）"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; dy = y - ey; da, ta, _ = chain(m, ARM); f = fbm(p * .17 + 21) * .50 + fbm(p * .42 + 27) * .20 + b * .18 + c * .12; drip = vn(np.stack([x * 1.5 + b * 1.4, y * .10, z * 1.5 + 3], -1)) * .62 + vn(np.stack([x * 4.2 + b * 2, y * .22, z * 4.2], -1)) * .26 + c * .12
    drip = np.where(mat == JEAN, vn(np.stack([x * .55 + b * 2.4, y * .13, z * .55 + 3], -1)) * .70 + b * .20 + c * .10, drip)
    mo = ln((p - A(-.5 if MAN else .5, SEAM - 1.6, 14.5)) * A(.60, .58, .42)); k = 1.12 * ss(4.6, .6, mo) * (z > 5); chin = ss(-6, -10, dy) * ss(7.5, 2.5, np.abs(x + (.4 if MAN else -1.2))) * ss(1, 6, z) * ss(-40, -14, dy); k = np.maximum(k, chin * (.45 + .75 * ss(.42, .60, drip)))
    if MAN: hands = ss(END - 9, END - 1, ta) * (m[..., 0] > 30); k = np.maximum(k, hands * 1.05); k = np.maximum(k, .62 * ss(10, 3, ln((p - A(9.5, 146, 4)) * A(.9, .7, .8)))); chest = ss(17, 5, ln((p - A(1, 128, 13)) * A(.95, .55, .6))); k = np.maximum(k, chest * .54); k = np.maximum(k, .62 * ss(13, 4, ln((p - A(-11, 134, 10)) * A(.8, .7, .7)))); k = np.maximum(k, .60 * ss(21, 5, ln((p - A(-12, 80, 10)) * A(.9, .5, .7))) * (.6 + .5 * ss(.42, .58, drip))); k = np.maximum(k, .60 * ss(END - 20, END - 6, ta) * (m[..., 0] > 30)); k = np.maximum(k, .45 * ss(14, 4, ln((p - A(16, 58, 8)) * A(.9, .5, .6))))
    else:
        bite = ln((p - A(9.2, 142.6, 1.5)) * A(.8, .75, .75)); k = np.maximum(k, 1.05 * ss(9, 3, bite)); chest = ss(19, 5, ln((p - A(3.5, 128, 10)) * A(.95, .52, .7))); k = np.maximum(k, chest * (.55 + .4 * ss(.4, .6, drip))); k = np.maximum(k, ss(LA - 3, LA + 10, ta) * (m[..., 0] > 30) * np.where(x < 0, .95, .55) * (.6 + .5 * ss(.4, .6, drip))); k = np.maximum(k, .8 * ss(7, 2, ln(p - A(-42.5, 111.5, 9.5)) * .8)); leg = ss(62, 50, y) * ss(8, 16, y) * (m[..., 0] < 34); k = np.maximum(k, leg * np.where(x > 0, .56, .72) * (.40 + .80 * ss(.44, .60, drip) + .22 * ss(-4, 6, z) - .10)); k = np.maximum(k, .70 * ss(17, 4, ln((p - A(10, 80, 9)) * A(.8, .5, .7))) * (.65 + .5 * ss(.42, .58, drip)) + 0 * y); k = np.maximum(k, .5 * ss(4, 1.5, np.abs(m[..., 0] - ex)) * ss(3, 1, np.abs(dy - 3.2)) * (x < 0) * (z > 8))
    v = k * 1.25 + (f - .5) * 1.9 - .42; edge = ss(.02, .14, v); thick = ss(.20, .62, v + (c - .5) * .3); sp = ss(.765, .80, vn(p * 1.7 + 30) * .72 + vn(p * 4.1) * .28) * ss(.10, .35, k); return np.maximum(edge * np.clip(.55 + thick, 0, 1), sp * .8), thick, edge * (1 - ss(.10, .26, v)) # 濃度、厚薄、乾掉的邊
def palm(p, o, ang, s, seed):
    """抹在衣服上的血手印：四指拖出的長條，愈後面愈淡"""
    c_, s_ = np.cos(ang), np.sin(ang); u = (p[..., 0] - o[0]) * c_ + (p[..., 1] - o[1]) * s_; v = -(p[..., 0] - o[0]) * s_ + (p[..., 1] - o[1]) * c_; u, v = u / s, v / s; r = np.zeros(u.shape, np.float32); v = v + .35 * np.sin(u * .5 + seed)
    for i, (vv, L, st) in enumerate(((-2.7, 9, .6), (-.95, 12.5, 0), (.85, 11.5, .2), (2.5, 8, 1.1))): r = np.maximum(r, ss(.85, .45, np.abs(v - vv - .03 * u * (i - 1.5))) * ss(st - .6, st + .5, u) * ss(L, L * .25, u + 2.5 * (vn(np.stack([u * .25, v * 3.2, 0 * u + seed], -1)) - .5)))
    r = np.maximum(r, .85 * ss(1.1, .75, ln(np.stack([(u + 2.6) / 3.0, v / 3.4], -1)))); return r * ss(.30, .52, vn(np.stack([u * .7, v * 3.2, 0 * u + seed], -1)) * .6 + vn(p * 2.4) * .4) * (np.abs(p[..., 2] - o[2]) < 9)
def paint(p, n, mat, edge, ao):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); a, b, c = fbm(p * .13 + 1), fbm(p * .55 + 5), fbm(p * 3 + 2, 3); n1, n2 = fbm(p * .55 + 3), fbm(p * 1.7 + 9); hd = y > ey - 15; dy = y - ey; j = unjaw(crook(p))[0]; mj = np.stack([np.abs(j[..., 0]), j[..., 1], j[..., 2]], -1); up = ss(ey - 30, ey - 14, y)
    # 皮膚：灰黃、灰綠，血液沉積的紫斑，枯掉的血管
    s = mix(A(.225, .195, .135), A(.140, .138, .098), ss(.36, .62, a * .5 + b * .5)); s = mix(s, A(.215, .170, .088), ss(.46, .66, fbm(p * .3 + 40)) * .55); s = mix(s, A(.128, .078, .088), ss(.48, .66, fbm(p * .24 + 31)) * .75); s = mix(s, A(.110, .108, .076), ss(.54, .74, fbm(p * .9 + 8)) * .35); s = mix(s, A(.150, .070, .058), ss(.56, .72, fbm(p * .7 + 71)) * .45)
    vein = ss(.925, .985, ridge(p * .30 + n1[..., None] * 1.5, 2)); s = mix(s, A(.080, .070, .092), vein * .50); low = ss(24, 6, y) + ss(END - 4, END + 8, chain(m, ARM)[1]) * (m[..., 0] > 30); s = mix(s, A(.105, .062, .082), np.clip(low, 0, 1) * (.35 + .5 * b))
    # 臉：眼周發黑、凹處積垢、嘴邊青紫
    r0 = ln((mj - A(ex - .1, ey - .25, ez + 1)) * A(.92, 1.15, .55)); s = mix(s, A(.050, .020, .026), ss(3.4, 1.35, r0 + (b - .5) * 1.4) * .88 * hd); s = mix(s, A(.115, .052, .050), ss(4.3, 2.6, r0 + (b - .5) * 2) * .40 * hd); s = mix(s, A(.085, .066, .060), ss(4.2, 6.4, mj[..., 0] + (b - .5) * 2) * ss(-1.5, -4, dy) * ss(-11, -7, dy) * .55 * hd); s = mix(s, A(.165, .085, .066), ss(2.0, .7, ln((mj - A(0, ey - 4.1, ez + 3.9)) * A(.8, 1, .8)) + (b - .5)) * .55 * hd); s = mix(s, A(.060, .045, .032), ss(.80, .40, ao) * .55)
    s = mix(s, A(.040, .032, .026), np.where(hd, stubble(p, mj), 0) * (.40 + .50 * (vn(p * 10) > .58))); bw, bk = brow(mj, x); s = mix(s, A(.030, .024, .020) if MAN else A(.048, .022, .014), np.where(hd, np.clip(bw * .95 + bk * .25, 0, 1), 0)); hl = hairline(p) * hd; s = mix(s, (A(.034, .030, .027) if MAN else A(.052, .022, .013)) * (.5 + 1.0 * ridge(np.stack([x * 4.5, y, z * 1.4], -1)))[..., None], hl * .93)
    o, r = s, .70 + .16 * c - .10 * ss(.5, .7, b)
    # 衣物
    big, mid = fbm(p * .08 + 30), fbm(p * .30 + 14); wv = .5 + .5 * np.sin((x * .7 + y) * 20); worn = ss(.55, .97, ao) * ss(.44, .64, b + (c - .5) * .5); grime = ss(.48, .68, big + (c - .5) * .18); stain = ss(.55, .70, mid + (c - .5) * .15); cav = ss(.72, .22, ao) * .6
    je = mix(A(.060, .082, .112) if MAN else A(.066, .088, .110), A(.105, .128, .150) if MAN else A(.112, .134, .148), ss(.34, .64, a)); fade = np.maximum(np.exp(-((y - 66) / 12) ** 2) * ss(3, 9, z), .8 * np.exp(-(ln((m - A(12, 86, -9)) / A(6, 7, 6))) ** 2)); je = mix(je, A(.210, .225, .225), np.clip(fade * .55 + worn * .35, 0, .8)); je = je * (.78 + .30 * wv * .8 + .30 * (vn(p * 5) - .5))[..., None]; je = mix(je, A(.052, .044, .030), np.clip(grime * .55 + stain * .30 + ss(30, 6, y) * .45, 0, .85)); je = mix(je, A(.020, .024, .030), cav * .55); je = mix(je, A(.30, .30, .27), ss(.55, .05, edge) * .75 * vn(p * 4))
    if MAN: co = mix(A(.245, .200, .138), A(.170, .135, .090), ss(.36, .64, a)); co = mix(co, A(.150, .112, .066), ss(.44, .66, big) * .7); co = mix(co, A(.340, .285, .195), worn * .40); co = co * (1.0 + .34 * (vn(p * 5) - .5))[..., None]; co = mix(co, A(.070, .052, .032), np.clip(stain * .22 + grime * .38 + ss(100, 82, y) * .40 + ss(END - 14, END - 2, chain(m, ARM)[1]) * (m[..., 0] > 30) * .5, 0, .9)); co = mix(co, A(.050, .038, .025), cav * .6); co = mix(co, A(.33, .28, .20), ss(.45, .05, edge) * .55 * vn(p * 4)); sh = mix(A(.030, .030, .034), A(.050, .048, .050), ss(.35, .65, a)); sh = mix(sh, A(.080, .072, .060), worn * .4 + stain * .25); sh = sh * (.8 + .5 * (vn(p * 5) - .5) + .2 * wv)[..., None]
    else:
        co = s; u = np.arctan2(x, z + 2.) * 13.5 + (fbm(p * .16 + 5) - .5) * 5; v = y + (fbm(p * .16 + 15) - .5) * 5; tw = .5 + .5 * np.sin((u + v) * 11); band = lambda q, k, w: ss(w + .10, w - .10, np.abs((q / k) % 1 - .5) * k); hx, hy = band(u, 5.2, 1.05), band(v, 5.2, 1.05); tx, ty = band(u + 2.6, 5.2, .16), band(v + 2.6, 5.2, .16)
        sh = mix(A(.215, .030, .022), A(.160, .030, .024), ss(.35, .65, a)); sh = mix(sh, A(.030, .016, .018), (hx * .55 + hy * .55) * (.72 + .35 * tw)); sh = mix(sh, A(.24, .18, .12), np.maximum(tx, ty) * .30 * (.3 + 1.1 * mid)); g = sh.mean(-1, keepdims=True); sh = mix(sh, g * A(1.25, 1.0, .88) + .012, np.clip(.10 + .35 * worn + 1.1 * (big - .35), .05, .8)); sh = sh * (.80 + .22 * tw + .34 * (vn(p * 5) - .5))[..., None]; sh = mix(sh, A(.050, .036, .024), np.clip(grime * .65 + stain * .5, 0, .85)); sh = mix(sh, A(.24, .15, .12), ss(.45, .05, edge) * .5 * vn(p * 4))
    sh = mix(sh, A(.012, .009, .008), cav * .6)
    le = mix(A(.052, .034, .022), A(.020, .015, .012), ss(.35, .65, b)); le = mix(le, A(.120, .088, .058), ss(.55, .72, c) * ss(.7, 1, ao) * .5); so = mix(A(.016, .014, .012), A(.050, .042, .032), ss(.4, .65, b)) if MAN else mix(A(.30, .28, .22), A(.120, .098, .066), ss(.38, .62, b)); ca = mix(A(.235, .225, .195), A(.110, .095, .068), ss(.35, .62, b)); ca = mix(ca, A(.050, .040, .028), ss(.5, .7, mid) * .6); sc = mix(A(.24, .23, .20) if not MAN else A(.045, .045, .048), A(.090, .070, .050), ss(.4, .65, b)); bu = A(.060, .042, .028) * (.7 + .8 * c)[..., None] if MAN else A(.32, .29, .23) * (.6 + .6 * c)[..., None]
    fb = np.stack([x * 4 + y * 1.4, (y - x) * .7, z * 4], -1); rw = mix(A(.165, .030, .022), A(.048, .010, .009), ss(.34, .64, fbm(p * 1.3))); rw = mix(rw, A(.24, .15, .085), ss(.80, .93, ridge(fb)) * .30 + ss(.62, .76, b + (c - .5) * .3) * .30); lip = (np.abs(dy + 8) < 6) & (z > 13.4); rw = np.where(lip[..., None], mix(A(.135, .052, .046), A(.060, .018, .018), ss(.4, .6, n2)), rw)
    root = np.abs(y - SEAM - .1); te = mix(A(.33, .265, .135), A(.105, .064, .030), np.clip(ss(.36, .62, fbm(np.stack([x * 2.6, y * .5, z * 2.6], -1))) * .8 + ss(.55, .72, c) * .5 + ss(.8, .3, ao) * .5, 0, 1)); gm = mix(A(.135, .046, .042), A(.050, .017, .015), ss(.4, .6, n2)); 
    # 混濁的眼球：泛黃的眼白、血絲、蒙上白翳的虹膜
    e = m - A(ex, ey, ez); e = e / (ln(e)[..., None] + 1e-6); re = ln(e[..., :2] - A(-.03 if MAN else .02, .02)); an = np.arctan2(e[..., 1], e[..., 0]); red = np.maximum(ss(.80, .95, ridge(e * 3.1 + 2)) * .75, ss(.42, .80, re) * .75); ec = mix(A(.36, .30, .19), A(.22, .040, .026), red); ir = mix(A(.150, .165, .140), A(.215, .230, .195), vn(np.stack([an * 6, re * 3, 0 * an], -1))); ec = mix(ec, A(.055, .055, .045), ss(.44, .40, re)); ec = mix(ec, ir, ss(.39, .35, re)); ec = mix(ec, A(.105, .115, .100), ss(.17, .11, re))
    for i, col, ro in ((RAW, rw, .52), (JEAN, je, .93), (COAT, co, .93), (SHIRT, sh, .92), (LEATHER, le, .62), (SOLE, so, .80), (CANVAS, ca, .92), (SOCK, sc, .95), (BUTTON, bu, .55), (EYEB, ec, .16), (VOID, rw * .08, .8), (TOOTH, te, .46), (GUM, gm, .62)): k = (mat == i)[..., None]; o = np.where(k, col, o); r = np.where(k[..., 0], ro + .10 * (c - .5), r)
    k = ss(1.1, 0, edge) * (mat == SKIN); o = mix(o, A(.120, .026, .020), k * .80); k2 = ss(3.0, .9, edge) * (mat == SKIN) * (1 - k); o = mix(o, A(.150, .070, .066), k2 * .45)
    if not MAN: sc_ = ss(.62, .72, vn(np.stack([x * 2.6 + y * .9, y * .55 - x * .4, z * 2.6], -1)) * .7 + c * .3) * np.maximum(np.maximum(ss(9, 4, ln((p - A(14, 51, 10)) * A(1, .9, .5))), ss(9, 4, ln((p - A(-13, 52, 10)) * A(1, .8, .5)))), ss(7, 3, ln(p - A(34, 118, 1)) * .8)); o = mix(o, A(.130, .030, .024), sc_ * (mat == SKIN) * .8) # 擦傷
    # 血
    bl, th, rim = blood(p, m, mat, n, b, c); cloth = (mat == JEAN) | (mat == COAT) | (mat == SHIRT) | (mat == CANVAS) | (mat == SOCK); hold = np.where((mat == EYEB) | (mat == VOID), 0, np.where((mat == TOOTH) | (mat == GUM), .55, 1.))
    if MAN: bl = np.maximum(bl, 1.0 * (mat == COAT) * np.maximum(palm(p, (-15.5, 120, 14), -1.25, 1.0, 1.), np.maximum(palm(p, (13.5, 111, 14), -1.9, .95, 5.), palm(p, (-15, 98, 12), -.5, .9, 9.)))); bl = np.maximum(bl, .9 * (mat == JEAN) * palm(p, (13.5, 78, 10), -1.5, 1., 3.))
    else: bl = np.maximum(bl, .9 * np.maximum((mat == SHIRT) * palm(p, (-6.5, 108, 13), -1.2, 1., 4.), (mat == JEAN) * palm(p, (-12, 80, 10), -1.7, .95, 7.)))
    bc = mix(A(.128, .019, .012), A(.044, .0085, .0068), th); bc = mix(bc, A(.022, .007, .006), rim * .55); bc = np.where(cloth[..., None], bc * A(.72, .85, .95), bc); crk = ss(.86, .95, ridge(p * 2.3 + 4)) * (mat == SKIN) * ss(.3, .8, th); bc = mix(bc, o, crk * .55); o = mix(o, bc, np.clip(bl, 0, 1) * hold * .93); r = np.where(cloth, np.where(bl > .4, .80, r), lerp(r, .40 + .30 * (1 - th) + .15 * crk, np.clip(bl, 0, 1) * hold))
    return o * (.80 + .40 * c)[..., None] * np.where(np.isin(mat, (COAT, SHIRT, JEAN)), .42 + .58 * ao, .24 + .76 * ao)[..., None], r + (.95 - r) * ss(.42, .10, ao)

# ── 頭髮 ──
def hairline(p):
    """有頭髮的頭皮：0–1"""
    x, y, z = p[..., 0], p[..., 1] - ey, p[..., 2]; a = np.abs(x); b = fbm(p * .9 + 17); f = tab(z, [-9, -3, 1.0, 4.0, 7.5, 12, 15], [-9.0, -7.0, -.2, 2.0, 4.4, 5.8 if MAN else 6.0, 6.0 if MAN else 6.1]) + (1.5 * np.exp(-((a - 4.6) / 1.5) ** 2) * ss(8, 12, z) if MAN else .7 * np.exp(-((a - 5.4) / 1.3) ** 2) * ss(7, 11, z)); burn = np.maximum(np.abs(z - 3.6) - 1.2, -3.4 - y) if MAN else np.maximum(np.abs(z - 3.4) - .9, -2.4 - y); return np.maximum(ss(-.5, .6, y - f + (b - .5) * 1.6), ss(.3, -.5, burn) * (a > 6)) * (1 - (a > 7.0) * ss(1.5, .6, y) * (z < 2.2) * (z > -2.5))
def hair(n, seg):
    rng = np.random.default_rng(11 if MAN else 23); use('head'); v = rng.normal(size=(14000, 3)); v /= ln(v)[:, None]; c = A(0, ey + 3.5, 1.5); p = (c + v * 15).astype(np.float32)
    for _ in range(40): p -= (v * K.dist(p)[:, None] * .8).astype(np.float32)
    p = p[(hairline(p) > .55) & (p[:, 1] > NECK + 3)]; pick = [0]; d = ln(p - p[0])
    for _ in range(n - 1): i = d.argmax(); pick.append(i); d = np.minimum(d, ln(p - p[i]))
    p = p[pick]; x, y, z = p.T; y = y - ey; back, top, side = ss(4, -3, z), ss(5, 9.5, y), np.sign(x + rng.normal(0, .6, n) - (2.0 if MAN else -2.4)); clump = vn(p * .55 + 3) - .5; tuft = np.stack([vn(p * .45 + 9), vn(p * .45 + 19), vn(p * .45 + 29)], -1) - .5
    if MAN: L = lerp(2.3, 5.4, top) * rng.uniform(.7, 1.25, n); out = lerp(.30, .55, top); fl = np.stack([side * (.30 + .35 * top), -.55 * (1 - top) - .10, np.where(z > 3, .10 - .75 * top, -.25)], -1); wd = lerp(1.05, 1.5, top); off = rng.uniform(.12, .75, n) * lerp(.7, 1.15, top)
    else: fr = ss(5, 11, z) * ss(3, 7, y); L = (lerp(6.0, 11.5, top) + 2.5 * ss(3, 6, np.abs(x)) - 3.6 * fr) * rng.uniform(.70, 1.22, n); out = .42 + 0 * x; fl = np.stack([side * (.45 + .45 * top), -.75 + .45 * top, np.where(z > 3, .55 * fr - .1, -.45 * back)], -1); wd = 1.45 + .35 * top; off = rng.uniform(.15, 1.25, n)
    fl = fl + tuft * (1.5 if MAN else 1.7) + rng.normal(0, .16, (n, 3)); q = p.copy(); path = [q.copy()]; nor = []
    def grad(q): g = np.nan_to_num(K.normal(q, .3, False)); return np.nan_to_num(K.dist(q), nan=9.), np.where(ln(g)[:, None] > .1, g, A(0, 0, 1))
    for s in range(seg):
        dd, g = grad(q); nor.append(g); t = (s + .5) / seg; u = fl - (fl * g).sum(1)[:, None] * g; u = u / (ln(u)[:, None] + .3) + g * (out * (1 - t) ** 1.5)[:, None] + A(0, -1, 0) * (.10 + (.35 if MAN else 1.15) * t) - g * np.clip((dd - off * 1.6) * .5, 0, .8)[:, None] + rng.normal(0, .07, (n, 3)); u /= ln(u)[:, None]; q = (q + u * (L / seg)[:, None]).astype(np.float32)
        for _ in range(3): dd, g = grad(q); q = (q + g * np.clip(off * min(1, (s + 1) / 1.5) - dd, 0, 3)[:, None]).astype(np.float32)
        path.append(q.copy())
    nor.append(nor[-1]); P = np.stack(path, 1); P[:, 0] -= nor[0] * .12
    for _ in range(2): P[:, 1:-1] = P[:, 1:-1] * .5 + (P[:, :-2] + P[:, 2:]) * .25
    q = P[:, 1:].reshape(-1, 3).astype(np.float32); dd, g = grad(q); P[:, 1:] += (g * np.clip(.14 - dd, 0, 3)[:, None]).reshape(n, seg, 3); N = np.stack(nor, 1); R = P - A(0, ey + 2, 0); R /= ln(R)[..., None]; N = N * .45 + R * .6; N /= ln(N)[..., None]; T = np.gradient(P, axis=1); T /= ln(T)[..., None] + 1e-9; S = np.cross(T, N); S /= ln(S)[..., None] + 1e-9; w = (wd * rng.uniform(.75, 1.3, n))[:, None] * np.interp(np.linspace(0, 1, seg + 1), [0, .3, .75, 1], [.8, 1, .9, .55])
    O = np.stack([P - S * w[..., None] / 2, P + S * w[..., None] / 2], 2); NN = np.stack([N - S * .4, N + S * .4], 2); NN /= ln(NN)[..., None]; col = rng.integers(0, 8, n); f = rng.random(n) < .5; U = np.zeros(O.shape[:3] + (2,)); U[..., 0] = (col[:, None, None] + np.where(f[:, None, None], [.97, .03], [.03, .97])) / 8; U[..., 1] = 1 - np.linspace(.004, .996, seg + 1)[None, :, None]
    i = np.arange(n * (seg + 1) * 2).reshape(n, seg + 1, 2); a, b, c, d = i[:, :-1, 0], i[:, :-1, 1], i[:, 1:, 0], i[:, 1:, 1]; F = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([b, d, c], -1).reshape(-1, 3)]); return O.reshape(-1, 3), NN.reshape(-1, 3), U.reshape(-1, 2), F
def strands(out, W=512, HH=512):
    """髮絲貼圖：8 直條，髮尾漸稀；男為灰黑夾白，女為紅褐"""
    rng = np.random.default_rng(5); v = (np.arange(HH) + .5) / HH; al = np.zeros((HH, W), np.float32); col = np.full((HH, W, 3), .02, np.float32); cw = W // 8; X_ = np.arange(cw) + .5; dark, lite = (A(.030, .027, .025), A(.150, .143, .132)) if MAN else (A(.034, .012, .008), A(.130, .044, .022))
    for k in range(8):
        for j in range(34 if k < 6 else 20):
            x0, x1 = rng.uniform(.08, .92), rng.uniform(.04, .96); xc = (x0 + (x1 - x0) * v ** 1.3 + .03 * np.sin(v * rng.uniform(3, 9) + rng.uniform(0, 6))) * cw; end = rng.uniform(.60, 1.); w = rng.uniform(.7, 1.9) * np.clip((end - v) / .35, 0, 1) ** .5 + .15; a = np.clip(w[:, None] - np.abs(X_[None] - xc[:, None]) + .5, 0, 1) * (v < end)[:, None]; g = rng.random() ** (2.6 if MAN else 1.3); c = dark + (lite - dark) * g; l = (.55 + .75 * vn(np.stack([0 * v, v * 7 + j, 0 * v + k], -1)))[:, None, None]; s = np.s_[:, k * cw:(k + 1) * cw]; col[s] = col[s] * (1 - a[..., None]) + c * l * a[..., None]; al[s] = np.maximum(al[s], a)
    im = np.concatenate([np.clip(col, 0, 1) ** (1 / 2.2), al[..., None]], -1); Image.fromarray((im * 255 + .5).astype(np.uint8)).save(out, quality=86, method=6, exact=True)

# ── 綁定 ──
def weights(P, cloth):
    """取最近的人體頂點權重平均；下顎依嘴縫分開，外套與衫襬多跟著髖部，不被大腿整片帶走"""
    W = X.weights(P); W /= W.sum(1, keepdims=True); ID = X.ID; x, y, z = P.T; a = np.abs(x); m = np.stack([a, y, z], 1); hem = ss(82, 98, y) if MAN else ss(82, 96, y); out = body_field(P.astype(np.float32))[1]; top = np.isin(out, (COAT, SHIRT, BUTTON)) & (a < 30) & cloth; k = np.where(top, .45 + .55 * hem, 0)
    for s in 'LR':
        for b in ('thigh', 'shin'): i = ID[b + s]; W[:, ID['hips']] += W[:, i] * k; W[:, i] *= 1 - k
    jaw = ID['jaw']; cl = top & (y > 134); q = W[:, [ID['neck'], ID['head'], jaw]].sum(1) * cl; W[cl[:, None] & np.isin(np.arange(W.shape[1]), [ID['neck'], ID['head'], jaw])[None]] *= .22; W[:, ID['chest']] += q * .78; h = (y > ey - 24) & ~cl; W[:, ID['head']] += W[:, jaw] * h; W[h, jaw] = 0; f = np.maximum(z - PZ, 0); t = np.clip((SEAM - y) / (OPEN * f + .25), 0, 1); T = ss(.25, .75, t) * ss(1.0, 5.0, z - PZ) * ss(8.6, 4.6, a) * ss(ey - 17.5, ey - 12.0, y); rest = 1 - T; W = np.where(h[:, None], W * rest[:, None], W); W[:, jaw] += T * h; return W
def smooth(P, W, F, k):
    """相鄰頂點的綁定抹平，關節處不會扯出尖角"""
    from scipy.sparse import coo_matrix
    _, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; first = np.zeros(n, int); first[inv] = np.arange(len(P)); w = W[first]; g = inv[F]; i = np.r_[g[:, 0], g[:, 1], g[:, 2], g[:, 1], g[:, 2], g[:, 0]]; j = np.r_[g[:, 1], g[:, 2], g[:, 0], g[:, 0], g[:, 1], g[:, 2]]; M = coo_matrix((np.ones(len(i)), (i, j)), (n, n)).tocsr(); M.data[:] = 1; M = M.multiply(1 / np.asarray(M.sum(1))).tocsr(); k = k[first][:, None]
    for _ in range(6): w = w * (1 - k) + (M @ w) * k
    w = w[inv]; return w / w.sum(1, keepdims=True)

# ── 網格 ──
def dense_head(P): c = A(0, ey - 4, 6); return c + (P - c) * (1 + 1.0 * ss(5, 10, P[:, 2]) * ss(ey + 6, ey + 3, P[:, 1]) * ss(ey - 14, ey - 11, P[:, 1]))[:, None]
def dense_body(P): h = J['handL']; c = np.stack([np.sign(P[:, 0]) * (h[0] + 2), 0 * P[:, 0] + h[1] - 5, 0 * P[:, 0] + h[2] + 7], 1); return P + (P - c) * (.8 * ss(20, 13, ln(P - c)) * (np.abs(P[:, 0]) > 30))[:, None]
MODE = {'head': (head_field, paint), 'body': (body_field, paint)}; AO = dict(head=((.25, .30), (.7, .35), (1.8, .35)), body=((.5, .30), (1.5, .35), (4., .35)))
def use(k):
    import multiprocessing as mp
    if K.POOL is not None: K.POOL.close()
    K.field, K.paint = MODE[k]; K.look.__defaults__ = (AO[k],); K.POOL = mp.get_context('fork').Pool(2)
def main(size, only):
    out, parts = b'', {}
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    def add(name, P, N, U, F, W): b, w = X.quant(W); x = P / 100; lo, hi = x.min(0), x.max(0); parts[name] = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    h = J['handL']
    for name, tag, k, box, fine in (('head', 'h', 'head', ((-10.5, NECK - 1.5, -12), (10.5, ey + 13, 20.5), .24, 7600, dense_head, True), .035), ('skin', '', 'body', ((-h[0] - 10, -1, -20), (h[0] + 10, 156, 40), .5, 14500, dense_body, True), .06)):
        f = f'{CACHE}/{name}.npz'
        if not only or name in only:
            use(k); P, F = X.mesh(*box); v, F, U = K.unwrap(box[4](P), F, size); P = P[v]; N = K.normal(P.astype(np.float32), .15, False); back = (np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * N[F].sum(1)).sum(1) < 0; F[back] = F[back][:, ::-1]; print('翻正', back.sum(), flush=True); np.savez(f, P=P, N=N, U=U, F=F)
            for im, s, q in zip(K.textures(P, F, U, N, size, fine), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/{NAME}_{tag}{s}.webp', quality=q, method=6)
        q = np.load(f); P, N, U, F = (q[i] for i in 'PNUF'); W = weights(P, name == 'skin'); lipz = (np.abs(P[:, 0]) < 4.5) & (P[:, 1] > ey - 13) & (P[:, 1] < ey - 4) & (P[:, 2] > 8); add(name, P, N, U, F, smooth(P, W, F, np.where(lipz | (np.abs(P[:, 0]) > h[0] - 1), 0, .6)))
    f = f'{CACHE}/hair.npz'
    if not only or 'hair' in only: P, N, U, F = hair(*((440, 4) if MAN else (500, 5))); np.savez(f, P=P, N=N, U=U, F=F); strands(f'{ROOT}/src/assets/tex/{NAME}_hair.webp')
    q = np.load(f); P, N, U, F = (q[i] for i in 'PNUF'); W = np.zeros((len(P), len(X.ID))); W[:, X.ID['head']] = 1; add('hair', P, N, U, F, W); print({k: v['index'][1] // 3 for k, v in parts.items()})
    r5 = lambda v: [round(float(c) / 100, 5) for c in v]; pad = lambda D: [r5(D[b]) for b in X.H['bones']] + [r5(J['hips'])] * 5; json.dump(dict(height=1.74, rest=pad(J), tip=pad(TIP), parts=parts), open(f'{ROOT}/src/assets/ext/{NAME}.json', 'w')); open(f'{ROOT}/src/assets/ext/{NAME}.bin', 'wb').write(out); print('完成', NAME, len(out))
C_ = (0, ey - 1.5, 5); VIEWS = dict(body=('body', [((0, 88, 4), 92, a, 0) for a in (0, 40, 90, 180)], 250, 420, .09), front=('body', [((0, 118, 4), 34, a, 0) for a in (0, 40, 180)], 420, 520, .07), legs=('body', [((0, 46, 4), 50, a, 0) for a in (0, 90, 180)], 330, 520, .07), head=('head', [(C_, 15.5, a, 0) for a in (0, 40, 90)], 430, 520, .035), mouth=('head', [((0, ey - 5, 12), 7, a, 0) for a in (0, 35)], 640, 560, .03), eye=('head', [((0, ey, 12), 5, 0, 0)], 1100, 560, .03), hand=('body', [((J['handL'][0] + 2, J['handL'][1] - 5, J['handL'][2] + 6), 14, a, 0) for a in (0, 90, 180)], 420, 420, .05))
if __name__ == '__main__':
    grids()
    if sys.argv[2:3] == ['--preview']: k, v, w, h, e = VIEWS[(sys.argv[4:] or ['body'])[0]]; use(k); X.render(sys.argv[3], v, w, h, e)
    else: main(int(sys.argv[2]) if sys.argv[2:3] and sys.argv[2].isdigit() else 2048, sys.argv[3:])
