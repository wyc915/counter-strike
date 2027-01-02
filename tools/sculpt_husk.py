"""雕塑蒼白者 → src/assets/ext/husk.bin/.json、tools/tex/husk_{a,n,r}.webp

用法：python3 tools/sculpt_husk.py [貼圖邊長]（只看造型：--preview <圖檔> [body|torso|head|hand]；只重算綁定：--bind）；之後依序執行 node tools/pack_ext.mjs husk、node tools/bake_maps.mjs husk
泡過水、潰爛發白的光頭人形：體型與骨架取自 src/assets/humans.bin 的人體，削瘦後另外雕出鎖骨、肋骨、脊椎、筋肉、垂皮與成群的爛孔。
共用 tools/sculpt_crawler.py、sculpt_axeman.py 的函式。單位為公分，腳底為 y=0，+x 為角色左側。
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, map_coordinates, spline_filter
from scipy.spatial import cKDTree
import sculpt_crawler as K, sculpt_axeman as X
from sculpt_crawler import A, ROOT, ball, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn
from sculpt_axeman import chain, fold, mix

CACHE = os.environ.get('CACHE', '/tmp'); SC, HS = 107.9, 102.4; HO = A(0, (SC - HS) * 1.64029, .3).astype(float); R0 = {b: np.array(X.BODY['rest'][i], float) for b, i in X.ID.items()}; un = lambda v: np.asarray(v, float) / np.linalg.norm(v)
_d, _a = un(R0['f31L'] - R0['handL']), un(R0['f21L'] - R0['f51L']); _u1, _u2 = un(R0['foreL'] - R0['armL']), un(R0['handL'] - R0['foreL']); _l1, _l2 = np.linalg.norm(R0['foreL'] - R0['armL']), np.linalg.norm(R0['handL'] - R0['foreL'])
def warp(p):
    """手臂與手指拉長，頭比身體小一號"""
    p = np.asarray(p, float); s = np.where(p[..., :1] < 0, -1., 1.); m = p * np.concatenate([s, s * 0 + 1, s * 0 + 1], -1); on = ss(.17, .24, m[..., 0]) * (m[..., 1] > .85)
    t2 = np.clip((m - R0['foreL']) @ _u2, 0, _l2); t1 = np.where(t2 > 0, _l1, np.clip((m - R0['armL']) @ _u1, 0, _l1)); f = np.maximum((m - R0['handL']) @ _d - .070, 0) * (m[..., 0] > .47) * (m[..., 1] > .9); o = (t1 * on * .10)[..., None] * _u1 + (t2 * on * .08)[..., None] * _u2 + (f * .30)[..., None] * _d
    h = ss(1.475, 1.555, p[..., 1])[..., None]; q = m + o; return ((q * SC) * (1 - h) + (q * HS + HO) * h) * np.concatenate([s, s * 0 + 1, s * 0 + 1], -1)
X.warp = warp; J = {b: warp(X.BODY['rest'][i]) for b, i in X.ID.items()}; TIP = {b: warp(X.BODY['tip'][i]) for b, i in X.ID.items()}; ex, ey, ez = (float(v) for v in warp(X.BODY['eyeC']))
ARM, LEG = [J['armL'], J['foreL'], J['handL']], [J['thighL'], J['shinL'], J['footL']]; LA, LL = [np.linalg.norm(c[1] - c[0]) for c in (ARM, LEG)]; END = LA + np.linalg.norm(ARM[2] - ARM[1]); FOOT = LL + np.linalg.norm(LEG[2] - LEG[1]); G = {}
SKIN, RAW, PIT, CLOTH, TOOTH, GUM, VOID, EYEB, NAIL = range(9)

# ── 人體 → 距離場（左右對稱，只算一半；分塊計算以節省記憶體） ──
class Grid:
    def __init__(s, name, lo, hi, step, h, blur):
        f = f'{CACHE}/hk_{name}.npz'; s.lo, s.step = A(*lo), step; s.n = np.ceil((A(*hi) - s.lo) / step).astype(int) + 1; s.hi = s.lo + (s.n - 1) * step
        if os.path.exists(f): s.c = np.load(f)['c']; return
        g0 = np.random.default_rng(1); P, F = X.part('body')[:2]; c = P[F].mean(1); F = F[(c > s.lo - 6).all(1) & (c < s.hi + 6).all(1)]; a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; n = np.cross(b - a, c - a); L = ln(n); n = n / (L[:, None] + 1e-12)
        i = np.repeat(np.arange(len(F)), g0.poisson(L / 2 * 3 / h ** 2)); r = g0.random((len(i), 2)); q = r.sum(1) > 1; r[q] = 1 - r[q]; Q = a[i] + (b - a)[i] * r[:, :1] + (c - a)[i] * r[:, 1:]; n = n[i]; T = cKDTree(Q); out = []
        g = np.stack(np.meshgrid(*[s.lo[k] + np.arange(s.n[k]) * step for k in range(3)], indexing='ij'), -1).reshape(-1, 3)
        for k in range(0, len(g), 200000): e = g[k:k + 200000]; d, j = T.query(e, 36, workers=2); w = np.exp(-(d ** 2 - d[:, :1] ** 2) / (2 * h * h)); v = (w * ((e[:, None] - Q[j]) * n[j]).sum(-1)).sum(1) / w.sum(1); out.append(np.where(np.abs(v) < d[:, 0] * .6, np.sign(v) * d[:, 0] * .6, v))
        v = np.concatenate(out).reshape(s.n)
        if name == 'head': l = label(v > .5)[0]; far = distance_transform_edt(l != l[-1, -1, -1]) * step; v = np.where(far > 0, np.minimum(v, .5 - far), v) # 封住原模型的口腔與鼻腔
        s.c = spline_filter(gaussian_filter(np.clip(v, -12, 12), blur), 3).astype(np.float32); np.savez(f, c=s.c)
    def __call__(s, m): return map_coordinates(s.c, ((m - s.lo) / s.step).reshape(-1, 3).T, order=3, prefilter=False, mode='nearest').reshape(m.shape[:-1]).astype(np.float32) + ln(np.maximum(np.maximum(s.lo - m, m - s.hi), 0))
def limb(a, b):
    """沿四肢的座標：t 為離起點的距離，ang 0 為正面、90 為外側"""
    u = un(b - a); f = un(A(0, 0, 1) - u * u[2]); s = np.cross(f, u); s = s * np.sign(s[0]); return lambda t, ang, r: a + u * t + r * (np.cos(np.radians(ang)) * f + np.sin(np.radians(ang)) * s)
ua, fa, th, sh = limb(J['armL'], J['foreL']), limb(J['foreL'], J['handL']), limb(J['thighL'], J['shinL']), limb(J['shinL'], J['footL'])
def bez(a, b, c, n=5): a, b, c = (np.asarray(v, float) for v in (a, b, c)); b = 2 * b - (a + c) / 2; t = np.linspace(0, 1, n + 1)[:, None]; return (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c
CORDS, NECK, HOLES = [], [], {}
def ADD(dist, to, a, b, c, rs, k=.9, out=.30):
    """把路徑貼到皮下：中段露出 out 倍粗細，兩端沒入肉裡"""
    Q = bez(a, b, c); R = np.interp(np.linspace(0, 1, 6), (0, .5, 1), rs); show = R * (1 - out * np.array([.1, .75, 1, 1, .75, .1])); E = np.eye(3, dtype=np.float32) * .3
    for _ in range(14): v = np.stack([dist(Q + e) - dist(Q - e) for e in E], -1); v = v / (ln(v)[:, None] + 1e-6); Q = Q - v * np.clip(dist(Q) + show, -2, 2)[:, None] * .7
    to.append((Q, R, k))
def cords():
    neck = lambda q: slim(q.astype(np.float32))
    for a, b, c, rs, k, o in (((5.4, ey - 9.5, -1), (4.4, ey - 14, 3), (1.6, 154, 7), (1.0, 1.05, .7), .8, .55), ((3.0, ey - 9, -7), (4.4, ey - 14, -6.5), (6.4, 156.5, -6), (1.1, 1.2, 1.), 1.2, .40), ((3.0, ey - 13.5, 6), (3.6, 159, 6), (4.6, 155, 6), (.4, .42, .35), .5, .6), ((5.0, ey - 12, 2), (5.6, 159, 2), (7, 155.5, 2), (.4, .42, .35), .5, .6), ((0, ey - 14, 7), (0, 159, 7), (0, 154, 6.5), (1.1, 1.2, 1.1), .8, .62)): ADD(neck, NECK, a, b, c, rs, k, o) # 胸鎖乳突肌、斜方肌、頸闊肌、氣管
    bones()
def bones():
    """削瘦後浮出來的骨頭與筋肉：(路徑, 粗細, 融合程度)；on 取得身體表面上的點"""
    def on(x, y, back=False, h=0.):
        z = np.arange(-24, 24, .1); d = thin(np.stack([0 * z + x, 0 * z + y, z], -1).astype(np.float32))[0]; k = np.flatnonzero(d < 0); return A(x, y, (z[k[0]] - h) if back else (z[k[-1]] + h)).astype(float)
    from functools import partial
    add = partial(ADD, lambda q: thin(q.astype(np.float32))[0], CORDS)
    add(on(1.9, 152.6, h=-.5), on(10, 153.4, h=-.1), J['armL'] + A(-1.5, 3.4, .3), (1.25, .85, 1.0), .8, .60) # 鎖骨
    add(on(9.5, 146.5, True, -.3), on(15, 149.8, True, .1), J['armL'] + A(.3, 3.4, -2.0), (.8, .95, 1.1), 1., .60); add(on(8.6, 147, True, -.4), on(8.2, 138, True, .1), on(11.8, 128.5, True, .1), (.8, .9, 1.3), 1.1, .60); add(on(11.8, 128.5, True, .1), on(15.5, 135, True, -.2), on(18, 141, True, -.6), (1.2, .8, .8), 1.3, .60) # 肩胛
    add(on(11.6, 102.6, h=-.5), A(15.0, 106.2, 2.), on(12, 106.6, True, -.7), (1.3, 1.15, .9), 1.1, .60) # 髂骨
    for i in range(5): t = i / 4; add(on(1.8, 149.5 - t * 12, h=-.55), on(9.5, 147.5 - t * 8.5, h=-.35), A(*J['armL']) + A(-.5, -1.8 - 3.5 * t, 3.2 - 2.0 * t), (.7, 1.25, .9), .55) # 萎縮的胸肌
    for a, r in ((8, 2.0), (52, 2.15), (98, 2.25), (145, 1.9)): add(ua(-3.4, a, 1.9), ua(5.5, a - 2, 4.3), ua(15, 78 + (a - 78) * .35, 3.1), (1.4, r, 1.), .6, .64) # 三角肌
    add(ua(1, -10, 2.6), ua(15, 2, 3.2), ua(27, 6, 1.6), (1.1, 2.3, .85), .6, .64); add(ua(2, -48, 2.8), ua(16, -38, 3.2), ua(27, -22, 1.7), (1.1, 2.0, .8), .6, .64) # 二頭
    add(ua(3, 172, 2.6), ua(13, 170, 3.5), ua(26, 178, 2.4), (1.2, 2.1, .85), .6, .64); add(ua(4, 212, 2.6), ua(14, 215, 3.3), ua(25, 200, 2.2), (1.2, 1.9, .8), .6, .64); add(ua(7, 118, 2.2), ua(16, 120, 3.5), ua(26, 140, 2.2), (1., 1.8, .8), .6, .64) # 三頭
    for g, r, t0 in ((5, 1.45, -4), (48, 1.75, -6), (95, 1.55, -2), (140, 1.4, -1), (190, 1.3, -1), (245, 1.45, -1), (305, 1.6, -3)): add(fa(t0, g, 2.3), fa(7.5, g + 8, 3.0), fa(26, g + 26, 2.2), (.9, r, .42), .6, .64) # 前臂的筋束
    add(ua(26, 180, 1.8), ua(28.5, 180, 2.4), fa(4, 180, 2.), (.9, 1.35, .8), .7, .60) # 肘尖
    for a in (-30, -4, 22): add(fa(21, a + 180, 1.5), fa(25, a + 180, 1.9), fa(29, a + 180, 2.1), (.3, .36, .3), .4, .55)
    add(th(6, 22, 5.), th(24, 10, 5.4), th(43, 4, 3.2), (1.6, 2.3, 1.), .9); add(th(6, 74, 6.), th(26, 58, 5.6), th(42, 38, 3.8), (1.6, 2.4, 1.1), .9); add(th(14, -45, 4.6), th(32, -40, 4.7), th(44, -32, 3.6), (1.2, 2.1, 1.), .9); add(th(-4, 45, 6.5), th(18, -25, 6.6), th(46, -70, 3.8), (.7, .95, .6), .7) # 大腿
    add(th(6, 165, 5.2), th(24, 158, 5.3), th(47, 128, 3.8), (1.6, 2.1, .7), .9); add(th(6, -150, 4.6), th(24, -150, 5.2), th(47, -125, 3.8), (1.6, 2.0, .7), .9)
    add(sh(-3.4, 0, 3.6), sh(-1.0, 0, 4.0), sh(1.6, 0, 3.5), (1.6, 2.2, 1.5), .7, .60); add(sh(2.5, 2, 3.4), sh(5, 2, 3.5), sh(9, 0, 2.7), (.9, .9, .7), .7); add(sh(6, -6, 2.6), sh(22, -6, 2.5), sh(40, -4, 2.2), (.75, .6, .55), .7, .55) # 膝、脛骨
    add(sh(-2, -150, 3.2), sh(10, -148, 4.2), sh(24, -170, 2.4), (1.2, 2.5, .8), .9); add(sh(-2, 150, 3.2), sh(11, 148, 4.0), sh(25, 172, 2.2), (1.2, 2.2, .8), .9); add(sh(24, 180, 2.0), sh(34, 180, 2.3), sh(44, 180, 3.0), (.8, .65, .9), .6, .55); add(sh(4, 60, 3.2), sh(16, 55, 3.4), sh(34, 40, 2.4), (.8, 1.5, .5), .8) # 小腿、跟腱
def grids():
    f = [J[f'f{i}{j}L'] for i in range(1, 6) for j in (1, 2, 3)] + [TIP[f'f{i}3L'] for i in range(1, 6)] + [J['handL']]; lo, hi = np.min(f, 0) - 4, np.max(f, 0) + 4
    G.update(body=Grid('body', (-3, -2, -24), (84, 192, 56), .85, .65, .7), hand=Grid('hand', lo, hi, .25, .22, .5), foot=Grid('foot', (8, -2, -16), (34, 24, 30), .4, .35, .5), head=Grid('head', (-2, 152, -16), (12, 191, 24), .25, .26, .5)); G['hb'] = (lo, hi); cords(); pits()

# ── 皮肉 ──
def thin(p):
    """削瘦的人體；左右形狀略有出入"""
    q = p + (np.stack([fbm(p * .05 + 3, 2), fbm(p * .05 + 31, 2), fbm(p * .05 + 57, 2)], -1) - .5) * 2.2 * (ss(44, 36, np.abs(p[..., 0])) * ss(160, 150, p[..., 1]) * ss(12, 24, p[..., 1]))[..., None]; m = np.stack([np.abs(q[..., 0]), q[..., 1], q[..., 2]], -1).astype(np.float32); x, y, z = m[..., 0], m[..., 1], m[..., 2]
    d = G['body'](m); da, ta, _ = chain(m, ARM); dl, tl, _ = chain(m, LEG); arm = ss(20, 26, x) * (y > 84) * ss(1, 7, ta); leg = ss(100, 88, y - .35 * x) * (1 - arm); tr = 1 - np.maximum(arm, leg); g = lambda c, w: np.exp(-((y - c) / w) ** 2); arch = y - (121.5 - .92 * x - .018 * x * x) # 肋弓線：以下的肚子往內塌
    d = d + tr * (.75 * ss(150, 140, y) + 1.3 * g(110, 10) + .7 * ss(6, 14, x) * g(112, 9) + 2.6 * ss(1.5, -5, arch) * ss(2, 7, z) * ss(98, 105, y) * ss(19, 12, x) + .5 * g(133, 6) * ss(3, 9, z)) + leg * (1.75 * ss(LL + 2, LL - 14, tl) + .45 * ss(LL - 14, LL, tl) + .9 * ss(LL + 4, LL + 12, tl) * ss(LL + 34, LL + 22, tl) + 1.2 * ss(1, -8, z) * ss(82, 92, y)) + arm * (.85 * ss(2, 10, ta) * ss(END - 2, END - 9, ta))
    return d, m, da, ta, dl, tl, arm, leg, arch
def crease(u, a=.5, w=.35, h=2.6): """下垂的皮：上方鼓起、壓著下緣一道深溝"""; return a * np.exp(-(u / w) ** 2) - a * .9 * ss(0, h * .35, u) * ss(h, h * .35, u)
def body(p):
    d, m, da, ta, dl, tl, arm, leg, arch = thin(p); x, y, z = m[..., 0], m[..., 1], m[..., 2]; S = p.shape[:-1]; tr = 1 - np.maximum(arm, leg)
    for Q, r, k in CORDS:
        lo, hi = Q.min(0) - r.max() - 3, Q.max(0) + r.max() + 3; i = np.nonzero(((m > lo) & (m < hi)).all(-1) & (d < 4) & (d > -6))
        if not len(i[0]): continue
        q = m[i]; e = np.full(len(q), 99., np.float32)
        for a, b, s, t in zip(Q, Q[1:], r, r[1:]): v = b - a; h = np.clip(((q - a) @ v) / (v @ v), 0, 1); e = np.minimum(e, ln(q - a - h[:, None] * v) - s - (t - s) * h)
        d[i] = smin(d[i], e, k)
    # 肋骨：由背脊往前下方繞，肋軟骨再往胸骨翹起
    an = np.arctan2(x, z + 1.5); low = ss(138, 118, y); s = y + 9.5 * ss(.65, 2.5, an) * -1 + (2.5 + 9. * low) * ss(.95, .10, an) * -1; q = (s - 112.5 + (vn(np.stack([p[..., 0] * .12, y * .1, z * .12], -1)) - .5) * 2.4) / 3.7; i = np.floor(q); f = q - i; amp = (.55 + .8 * vn(np.stack([i * 3.7, np.sign(p[..., 0]) * 2 + 0 * i, 0 * i], -1))) * ss(.22, .55, fbm(p * .09 + 77, 2)); rib = np.exp(-((f - .5) / .20) ** 2); mk = tr * ss(106, 112, s) * ss(148, 139, s) * ss(-1.5, 2., arch + 2.5 * ss(4, -4, z)) * (1 - .55 * ss(138, 143, y) * ss(2, 7, z)) * ss(2.7, 2.35, an) * ss(26, 20, x)
    d = d + mk * amp * (.30 - .66 * rib) * (1 - .45 * ss(.9, .3, an)); d = d - tr * .75 * np.exp(-((arch - .3) / 1.0) ** 2) * ss(2, 6, z) * ss(3, 6, x) * ss(20, 15, x) # 肋弓
    st = ss(3.2, 1.6, x) * ss(4, 8, z) * ss(122, 127, y) * ss(153, 148, y); d = d + st * (.55 - .35 * np.exp(-((np.mod(y, 3.6) - 1.8) / .8) ** 2)) # 胸骨
    # 脊椎：一節節突起，兩側凹下
    bk = ss(-2, -6, z) * tr; j = (y - 101) / 3.75; f = j - np.floor(j); sp = np.exp(-((f - .5) / .22) ** 2) * np.exp(-(x / 1.05) ** 2); d = d + bk * ss(98, 103, y) * ss(162, 155, y) * (.75 * np.exp(-((x - 0) / 2.2) ** 2) - 1.45 * sp - .75 * np.exp(-((x - 4.4) / 2.) ** 2) * ss(136, 124, y))
    # 鎖骨上下的凹窩、腋下、臀側
    for c, r, a in (((8.5, 157.2, 2.6), (6, 2.6, 3.2), 1.5), ((15, 149.8, 6.5), (4, 2.2, 4), .9), ((0, 154.8, 5.5), (1.7, 2.2, 3), 1.2), ((14, 90, -8), (4, 6, 5), 1.1), ((3.6, 99, 10), (3.5, 5, 4), .3)): d = d + a * np.exp(-(ln((m - A(*c)) / A(*r))) ** 2)
    # 垂皮：腰側、下腹、胸下、上臂內側、臀下、膝上
    X_ = p[..., 0]; wob = (fbm(p * .16 + 12, 3) - .5) * 4.5; side = ss(4, 10, x)
    for yc, sl, a, mk in ((112.5, -.34, .40, side), (108.0, -.22, .46, side), (105.4, .22, .26, ss(2, 6, z)), (133.6, .22, .34, ss(4, 8, z) * ss(3, 7, x) * ss(17, 13, x)), (116.5, -.25, .42, ss(9, 13, x))): d = d + tr * crease(y - yc - sl * x - wob * .7 - .9 * np.sin(X_ * .23 + yc), a, .5) * mk * (.45 + .55 * ss(.36, .60, fbm(p * .11 + yc, 2)))
    d = d + arm * (crease((ta - 13) * -1 + wob * 1.2 + .5 * z, .20, .45, 3.) + crease((ta - 19) * -1 + wob * 1.4 - .4 * z, .16, .4, 2.6)) * ss(.38, .60, fbm(p * .14 + 81, 2)) * ss(-.3, -2.2, (m - A(*J['armL'])) @ A(*un([.45, .55, .6])).astype(np.float32)) # 上臂內側
    patch = ss(.42, .60, fbm(p * .10 + 50, 2)); d = d + leg * (crease((LL - 6.0 - tl) + wob * .8 + .25 * z + .12 * x, .14, .5, 2.6) + crease((LL - 10 - tl) + wob * 1.3 - .3 * x, .14, .45, 3.) * patch) * ss(1, 6, z) + leg * crease((tl - 11) * -1 + wob * 1.4 - .4 * z, .30, .35, 3.) * ss(2, -4, x - 11) * patch
    return d, m, da, ta, dl, tl, arm, leg, arch, tr

# ── 頭：下顎繞著關節打開 ──
SEAM, OPEN, HZ, AZ = ey - 6.95, .50, ez - 7.3, ez - 1.35
def unjaw(p, full=False):
    """把張開的下顎還原成閉嘴的位置；t 為 0 上顎、1 下顎"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; f = np.maximum(z - HZ, 0); t = np.clip((SEAM - y) / (OPEN * f + .25), 0, 1) * ss(0, 2, z - HZ); t = t * t * (3 - 2 * t) if not full else t * 0 + 1; a = OPEN * t * ss(ey - 30, ey - 20, y) * (1 if full else ss(8.2, 4.4, np.abs(x))); c, s = np.cos(a), np.sin(a); Y = y - (SEAM + 2); Z = z - HZ - 1.1 * a / OPEN * ss(3, 9, z - HZ); return np.stack([x, Y * c + Z * s + SEAM + 2, -Y * s + Z * c + HZ], -1), t
_r = np.random.default_rng(77); LOST = {(0, 2), (0, 8), (1, 4), (1, 10), (1, 11)}; SNAP = {(0, 6): .45, (0, 10): .6, (1, 1): .5, (1, 7): .4}
ROWS = [[(a + _r.uniform(-.03, .03), .33 * _r.uniform(.78, 1.2), (1.0 if u else .92) * _r.uniform(.75, 1.3) * SNAP.get((u, i), 1), _r.uniform(-.28, .28), _r.uniform(-.18, .20), _r.uniform(-.16, .12)) for i, a in enumerate(np.linspace(-1.4, 1.4, 13)) if (u, i) not in LOST] for u in (0, 1)]
arch_ = lambda a: (2.45 * np.sin(a), AZ + 3.35 * np.cos(a))
def mouth(p):
    d = np.full(p.shape[:-1], 9., np.float32); g = d.copy(); low = unjaw(p, True)[0]
    for u, row in enumerate(ROWS):
        q = p if u == 0 else low; s = 1 if u else -1; y0 = SEAM + (.05 if u else -.12)
        for a, w, h, tilt, out, up in row: x, z = arch_(a); r = (q - A(x + np.sin(a) * out, y0 + up, z + np.cos(a) * out)) @ rot(0, a, tilt); y = r[..., 1] * s; b = np.abs(np.stack([r[..., 0] * (1 + .10 * y), y - h * .4, r[..., 2]], -1)) - A(w - .12, h * .62 - .11, .13); d = np.minimum(d, ln(np.maximum(b, 0)) + np.minimum(b.max(-1), 0) - .11 + (vn(p * 2.2 + a * 9) - .5) * .11)
        v = np.linspace(-1.55, 1.55, 11)
        for a, b in zip(v, v[1:]): g = smin(g, cap(q, (arch_(a)[0], y0 - s * .55, arch_(a)[1]), (arch_(b)[0], y0 - s * .55, arch_(b)[1]), .46), .2)
    to = ell(low, (.35, SEAM - 1.75, AZ - 1.0), (1.05, .42, 2.8), rot(.12, .14, .12)) + (vn(p * 2.4) - .5) * .28 + .12 * np.exp(-((p[..., 0] - .35) / .16) ** 2); return d, smin(g, to, .2)
def slim(m):
    """頭與削瘦的脖子"""
    x, y, z = m[..., 0], m[..., 1], m[..., 2]; return G['head'](m) + ss(ey - 11, ey - 15, y - .55 * np.maximum(z - 3, 0)) * ss(149, 156, y) * (.55 + .6 * ss(2.0, 5.5, x) * ss(4, -2, z) + .5 * np.exp(-((x - 3.2) / 1.6) ** 2) * ss(3, 5, z))
def head(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; n1, n2 = fbm(p * .5 + 3), fbm(p * 1.7 + 9); q, t = unjaw(p); h = lambda v: np.stack([np.abs(v[..., 0]), v[..., 1], v[..., 2]], -1); m, mq = h(p), h(q); L = lambda X_, Y_, Z_: (X_, ey + Y_, ez + Z_)
    d = slim(mq) + .22 * ss(ey - 3, ey - 6, y); skull = d.copy()
    ear = ss(7.0, 7.5, m[..., 0]) * ss(-3.6, -1.6, z - (ez - 13.5) + 0) * ss(ez - 7, ez - 9, z); d = d + ear * (.10 + .9 * ss(.44, .62, fbm(p * .9 + 17, 3)) * .5 + ss(.6, 2.2, y - ey + .8 * np.sign(x)) * .7) # 萎縮殘破的耳朵
    d = smin(d, cap(m, L(.9, 1.75, -.2), L(4.3, 2.0, -2.0), .62, .72), .8); d = smin(d, cap(m, L(4.0, -2.4, -1.5), L(6.3, -1.2, -5.2), .72, .55), 1.0); d = smin(d, cap(mq, L(1.3, -11.4, -1.3), L(5.6, -7.6, -7.4), .8, .9), 1.2) # 眉骨、顴骨、下顎緣
    d = smax(d, -ell(m, L(6.4, -5.9, -1.4), (2.1, 3.4, 3.4)), 1.7); d = smax(d, -ell(m, L(7.6, 2.4, -3.4), (1.3, 2.7, 3.0)), 1.2); d = smax(d, -ell(m, (ex + .1, ey - .05, ez + 1.15), (1.95, 1.42, 2.6), rot(0, 0, .12)), .7) # 臉頰、太陽穴、眼窩
    ns = ell(p, L(.55, -4.1, 3.6), (1.25, 1.0, 1.9)) + (n2 - .5) * .9; d = smax(d, -ns, .35) # 鼻頭爛掉一角
    return d + (n1 - .5) * .40 + (n2 - .5) * .13, q, t, m, n1, n2, ns
def face(p, d, q, t, m, n1, n2, ns, mat, edge):
    """開出眼與嘴"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; skin = d.copy(); w = n2 - .5; mat = np.where((ns < .22) & (z > 9), RAW, mat); edge = np.minimum(edge, np.where(z > 9, np.abs(ns - .22), 9.)); hol = np.minimum(ell(p, (.55, ey - 3.9, ez + .9), (.42, .62, 1.5)), ell(p, (-.55, ey - 4.3, ez + .8), (.34, .34, 1.7))) + w * .2; d = smax(d, -hol, .12); mat = np.where(hol < .05, VOID, mat)
    e = ball(m, (ex, ey - .05, ez - 1.75), 1.16); k = ell(m, (ex, ey - .10, ez - .2), (1.46, .74, 2.2), rot(0, 0, -.08)) + w * .28 + .12 * np.sign(x); d = smax(d, -k, .14); mat = np.where((k < .13) & (z > 8), RAW, mat); mat = np.where(e < d, EYEB, mat); d = np.minimum(d, e); edge = np.minimum(edge, np.where(z > 8, np.abs(k - .13), 9.))
    lo = SEAM - OPEN * np.maximum(z - HZ, 0); up_ = SEAM + .62 + .25 * np.sin(x * 1.1 + .6); mid, hh = (up_ + lo - .30) / 2, np.maximum((up_ - lo + .30) / 2, .2); half = 3.15 + .75 * (x > 0) + (n1 - .5) * 1.5; o = np.maximum(np.abs(y - mid) - hh * np.sqrt(np.clip(1.05 - (x / half) ** 2, 0, 1)) + w * .55, np.abs(x) - half); o = np.where(z > HZ + 2.3, o, 9.); cav = smin(ell(p, (0, SEAM - 2.2, AZ - 1.6), (2.9, 2.9, 5.0)), np.maximum(o, AZ - 1.6 - z), .3)
    d = d - .16 * np.exp(-((o - .30) / .2) ** 2) * (np.abs(skin) < 1.2); d = smax(d, -cav, .18); mat = np.where((o < .26 + .7 * w) & (np.abs(skin) < 1.5), RAW, mat); mat = np.where((cav < .12) & (skin < -.35), np.where((skin < -2.2) & (cav < 0), VOID, RAW), mat); edge = np.minimum(edge, np.where(z > 9, np.abs(o - .22), 9.))
    T, g = mouth(p); g = np.where(skin < .2, g, 9.); mat = np.where(g < d, GUM, mat); d = smin(d, g, .12); mat = np.where(T < d, TOOTH, mat); d = np.minimum(d, T)
    for a, b, r in (((2.7, .5, .3), (3.0, -3.9, -.5), .16), ((3.2, .3, -.9), (3.4, -3.3, -1.4), .13), ((-1.3, .2, 1.9), (-1.5, -4.3, 1.3), .055), ((.6, .2, 2.1), (.4, -4.6, 1.5), .045)): s = cap(p, (a[0], SEAM + a[1], ez + a[2]), (b[0], SEAM + b[1], ez + b[2]), r) + .05 * np.sin(y * 2.6 + r * 40) - .10 * ss(1., 2.2, np.abs(y - SEAM + 1.9)); mat = np.where(s < d, GUM, mat); d = smin(d, s, .18) # 嘴角與齒間牽著的組織絲
    return d, mat, edge

# ── 爛孔：成群分布在軀幹、肩背、大腿 ──
def flesh(p):
    """尚未開孔的整個身體；回傳距離與各部位座標"""
    r = body(p); d, m, da, ta = r[0], r[1], r[2], r[3]; y = p[..., 1]; m0 = np.stack([np.abs(p[..., 0]), y, p[..., 2]], -1); lo, hi = G['hb']; far = ((m0 > lo) & (m0 < hi)).all(-1)
    if far.any(): k = ss(END - 4, END + .5, chain(m0[far], ARM)[1]); d[far] = d[far] + (G['hand'](m0[far]) + .09 - d[far]) * k
    f = y < 24
    if f.any(): d[f] = d[f] + (G['foot'](m0[f]) + .10 - d[f]) * ss(18, 11, y[f])
    H = None; up = y > 148
    if up.any():
        u = p[up]; h, *H = head(u); ux, uy, uz = u[:, 0], u[:, 1], u[:, 2]; um = np.stack([np.abs(ux), uy, uz], -1)
        for Q, R, k in NECK:
            e = np.full(len(u), 99., np.float32)
            for a, b, s, t in zip(Q, Q[1:], R, R[1:]): v = b - a; q = np.clip(((um - a) @ v) / (v @ v), 0, 1); e = np.minimum(e, ln(um - a - q[:, None] * v) - s - (t - s) * q)
            h = smin(h, e, k)
        h = h - .16 * np.cos(uy * 4.4) * np.exp(-(ux / 1.1) ** 2) * ss(4, 6, uz) * ss(ey - 13, ey - 15, uy) # 氣管的環
        t = ss(152, 158, uy) * ss(12.5, 9.5, um[:, 0]); hb = d[up] * (1 - t) + h * t; d[up] = hb
    return (d,) + r[1:], up, H
def pits():
    """先撒好孔的位置：每一群中心密、外圍疏，大小不一，可互相咬合"""
    f = CACHE + '/hk_pits.npz'
    if os.path.exists(f): HOLES.update(np.load(f))
    else:
        g = np.random.default_rng(23); out = []; E = np.eye(3, dtype=np.float32) * .35; dist = lambda q: flesh(q.astype(np.float32))[0][0]
        for c, sd, n, lo, hi in ((c, sd, int(n * .72), lo, hi) for c, sd, n, lo, hi in (((9, 141, 12), 5.0, 30, .30, 1.75), ((-7, 146, 12), 4.2, 26, .28, 1.45), ((-13, 131, 10), 5.0, 26, .30, 1.7), ((3, 126, 12), 3.6, 16, .28, 1.3), ((10, 112, 8), 5.0, 24, .30, 1.6), ((-6, 107, 10), 4.4, 20, .28, 1.35), ((-22, 151, 2), 3.8, 22, .28, 1.4), ((23, 146, 5), 3.4, 15, .25, 1.1), ((17, 126, 0), 4.0, 15, .28, 1.4), ((-17, 116, -2), 4.4, 18, .28, 1.4),
            ((8, 141, -12), 5.0, 26, .30, 1.7), ((-11, 130, -12), 5.5, 28, .30, 1.8), ((4, 113, -9), 4.6, 18, .28, 1.4), ((-9, 148, -9), 4., 18, .25, 1.3), ((13, 84, 9), 5.4, 22, .30, 1.6), ((-14, 77, 8), 5.4, 20, .30, 1.6), ((-17, 88, -6), 5., 18, .30, 1.5), ((15, 74, -7), 5., 16, .30, 1.4), ((17, 44, -3), 4., 12, .25, 1.1), ((-19, 40, 5), 4., 13, .25, 1.0), ((-34, 139, 2), 3., 9, .22, .75), ((38, 133, 3), 3., 9, .22, .8), ((49, 124, 14), 3., 8, .20, .6), ((-47, 126, 12), 3., 8, .20, .6),
            ((5, 158, 7), 2.6, 9, .2, .6), ((-4, 161, -5), 2.6, 9, .2, .7), ((4.5, ey + 7.5, ez - 4), 2.4, 8, .18, .55), ((-5, ey + 6, ez - 11), 3., 11, .18, .7), ((-5.8, ey - 3.6, ez - 2.6), 1.4, 7, .14, .38))):
            p = A(*c) + g.normal(0, 1, (n, 3)) * sd * g.uniform(.35, 1.15, (n, 1))
            for _ in range(16): v = np.stack([dist(p + e) - dist(p - e) for e in E], -1); v = v / (ln(v)[:, None] + 1e-6); p = p - v * np.clip(dist(p), -2, 2)[:, None] * .8
            far = ln(p - A(*c)) / sd; r = (g.uniform(0, 1, n) ** 1.9 * (hi * 1.35 - lo) + lo * 1.25) * np.interp(far, [0, 1, 2.4], [1.1, .8, .45])
            for q, w, k, a in zip(p, v, r, far):
                if a < 2.8 and abs(dist(q[None])[0]) < .25 and all(ln(q - b[:3]) > .84 * (k + b[6]) for b in out): out.append([*q, *w, k])
        o = np.array(out); t = np.cross(o[:, 3:6], A(.2, 1, .1)); t = t / ln(t)[:, None]; a = g.normal(np.pi / 2, .55, len(o))[:, None]; e1 = t * np.cos(a) + np.cross(o[:, 3:6], t) * np.sin(a); HOLES.update(c=o[:, :3], n=o[:, 3:6], r=o[:, 6], e1=e1, e2=np.cross(o[:, 3:6], e1), k=np.c_[g.uniform(1.0, 1.7, len(o)), g.uniform(0, 6.28, (len(o), 2)), g.uniform(-.5, .5, (len(o), 3))]); np.savez(f, **HOLES); print('爛孔', len(o), flush=True)
    HOLES['tree'] = cKDTree(HOLES['c'])
def holes(p, n2):
    """回傳（最近孔緣的相對位置 w：小於 1 為孔內, 孔半徑, 深度, 組織絲 0–1）"""
    N = len(p); w, R, D, F = np.full(N, 9., np.float32), np.ones(N, np.float32), np.zeros(N, np.float32), np.zeros(N, np.float32); H = HOLES; dd, j = H['tree'].query(p, 3, distance_upper_bound=3.6)
    for k in range(3):
        i = np.flatnonzero(j[:, k] < len(H['c']))
        if not len(i): continue
        h = j[i, k]; v = p[i] - H['c'][h]; nn = (v * H['n'][h]).sum(1); a, b = (v * H['e1'][h]).sum(1), (v * H['e2'][h]).sum(1); q = H['k'][h]; r = H['r'][h]; an = np.arctan2(b, a); e = np.hypot(a / np.sqrt(q[:, 0]), b * np.sqrt(q[:, 0])) / r; e = e * (1 + .16 * np.sin(2 * an + q[:, 1]) + .10 * np.sin(5 * an + q[:, 2])) + (n2[i] - .5) * (.75 + .25 / r) + 3 * (np.abs(nn) > 1.6 + r)
        s = np.zeros(len(i))
        for c, o, wd in ((0., q[:, 3], .075), (.9, q[:, 4], .055), (2.1, q[:, 5], .05)): L = np.abs(a * np.sin(c + q[:, 1]) + b * np.cos(c + q[:, 1]) - o * r + .12 * np.sin(a * 3 + b * 2)); s = np.maximum(s, ss(1., .35, L / (wd + .16 * np.clip(e, 0, 1) ** 3)))
        s = s * (r > .62); dp = np.minimum(.30 + .62 * r, 1.15) * ss(1.02, .70, e) * (1 - .22 * s) + 0; better = e < w[i]; w[i] = np.where(better, e, w[i]); R[i] = np.where(better, r, R[i]); F[i] = np.where(better, s, F[i]); D[i] = np.maximum(D[i], dp)
    return w, R, D, F
def slough(p, n2):
    """表皮剝脫：大於 0 為掉了一層的地方；順著重力方向撕裂"""
    y = p[:, 1]; a = np.abs(p[:, 0]); g = fbm(p * A(.20, .10, .20) + 63, 4) + (n2 - .5) * .10; return (g - .575 - .30 * ss(24, 14, y) - .3 * ss(END - 8, END, chain(np.stack([a, y, p[:, 2]], -1), ARM)[1]) * (a > 30) - .05 * ss(155, 165, y)) * 10

def field(p, fine=False): S = p.shape[:-1]; return tuple(q.reshape(S) for q in solid(p.reshape(-1, 3).astype(np.float32), fine))
def solid(p, fine):
    if not fine: # 離身體很遠的點不必細算
        q = G['body'](np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], -1)); k = q < 9
        if not k.all():
            d, mat, edge = q - 4, np.zeros(len(p), np.int8), np.full(len(p), 9., np.float32)
            if k.any(): d[k], mat[k], edge[k] = solid_(p[k], fine)
            return d, mat, edge
    return solid_(p, fine)
def solid_(p, fine):
    x, y, z = p.T; r, up, H = flesh(p); d, m, da, ta, dl, tl, arm, leg, arch, tr = r; n1, n2 = fbm(p * .22 + 3, 3), fbm(p * .85 + 9, 3); mat = np.zeros(len(p), np.int8); edge = np.full(len(p), 9., np.float32); hw = ss(END - 2, END + 3, ta) * (m[:, 0] > 40); body_ = (1 - hw) * ss(ey - 12, ey - 20, y) * ss(10, 18, y)
    d = d + (n1 - .5) * .75 * body_ + (n2 - .5) * .22 * (1 - .6 * hw) * body_
    near = np.flatnonzero(np.abs(d) < 3.2); w, R, D, F = np.full(len(p), 9., np.float32), np.ones(len(p), np.float32), np.zeros(len(p), np.float32), np.zeros(len(p), np.float32)
    if len(near): w[near], R[near], D[near], F[near] = holes(p[near], n2[near]); sl = slough(p[near], n2[near]); d[near] = d[near] + .17 * ss(-.02, .10, sl) - .30 * np.exp(-((sl + .09) / .09) ** 2)
    e = (w - 1) * R; d = d + D - .16 * np.exp(-((e - .16) / .15) ** 2) * ss(.2, .8, R) + .22 * np.exp(-(e / 1.5) ** 2) * ss(.5, 1.2, R) # 孔緣翹起、周圍的皮往內陷
    w = np.where((y > 78) & (y < 98) & (m[:, 0] < 7), 9., w); mat = np.where(w < .97, PIT, mat); edge = np.minimum(edge, np.abs(e))
    if up.any():
        k = np.flatnonzero(up)[p[up][:, 1] > ey - 17]
        if len(k): q = p[up][:, 1] > ey - 17; d[k], mat[k], edge[k] = face(p[k], d[k], *[v[q] for v in H], mat[k], edge[k])
    # 指甲：長、黑、裂
    lo, hi = G['hb']; m0 = np.stack([np.abs(x), y, z], -1); k = np.flatnonzero(((m0 > lo) & (m0 < hi + 2)).all(1) & (np.abs(d) < 3))
    if len(k):
        q = m0[k]; s = np.sign(x[k]); e = np.full(len(k), 9., np.float32); pal = -un(np.cross(J['f31L'] - J['handL'], J['f21L'] - J['f51L']))
        for f in range(1, 6):
            a, b = J[f'f{f}3L'], TIP[f'f{f}3L']; u = un(b - a); nn = pal if f > 1 else un(np.cross(u, J['f21L'] - J['f11L']) * -1); nn = un(nn - u * (nn @ u)); nn = nn * np.sign(nn @ pal if f > 1 else nn @ A(.3, .6, .6)); Q = np.stack([np.cross(nn, u), u, nn], 1).astype(np.float32); v = (q - (b - u * .15 + nn * .42)) @ Q; long = .75 + .55 * np.sin(f * 2.1 + s * 1.3); t = v[:, 1]; c = np.maximum(np.abs(v[:, 2] + .10 * t * t * (t > 0) + .55 * v[:, 0] ** 2) - .085, np.maximum(np.abs(v[:, 0]) - .50 + .16 * np.clip(t, 0, 2), np.maximum(-t - .95, t - long + .5 * (vn(np.stack([v[:, 0] * 5 + f, 0 * t + s * 3, 0 * t], -1)) - .3)))); e = np.minimum(e, c)
        mat[k] = np.where(e < d[k], NAIL, mat[k]); d[k] = smin(d[k], e, .06)
    # 殘破的布條：腰胯剩下一圈，邊緣撕爛
    g = np.flatnonzero((y > 78) & (y < 110) & (m[:, 0] < 25) & (np.abs(d) < 5))
    if len(g):
        q = p[g]; X_ = x[g]; Y = y[g]; a = np.arctan2(X_, z[g]); rag = (vn(np.stack([np.sin(a) * 6, Y * .10, np.cos(a) * 6], -1)) - .5) * 13 + (vn(np.stack([np.sin(a) * 26, Y * .3, np.cos(a) * 26], -1)) - .5) * 4.5
        mid = ss(7.5, 3.5, np.abs(X_)) * ss(98, 93, Y); c = smin(thin(q)[0], ell(q, (0, 92.5, .6), (11.5, 9.5, 8.6)), 5.) - .50 - (1 - mid) * (.9 * np.maximum(fold(q, A(.3, .95, 0), .20, 1., 4.), -.4) + .5 * fold(q, A(.8, .5, .2), .45, 1., 9.)); top = 100.2 - .13 * X_ + 1.3 * np.sin(a * 2 + 1) + (n1[g] - .5) * 2.; bot = (86.0 + rag * 1.15) * (1 - ss(7.5, 4.5, np.abs(X_))) + 81. * ss(7.5, 4.5, np.abs(X_)); cut = np.maximum(Y - top, bot - Y); hl = (fbm(q * .30 + 71, 3) - .655 - .3 * mid) * 14; c = c - .35 * np.exp(-((Y - top + .9) / .55) ** 2); c = smax(c, np.maximum(cut, hl) * .8, .2); mat[g] = np.where(c < d[g], CLOTH, mat[g]); edge[g] = np.where(c < d[g] + .3, np.minimum(np.abs(cut), np.abs(hl)), edge[g]); d[g] = np.minimum(d[g], c)
    d = np.maximum(d, -y)
    if not fine: return d, mat, edge
    # ── 只有貼圖看得到的細節 ──
    sk = (mat == SKIN) * ss(0, .25, edge); pr = np.maximum(hw, ss(14, 7, y)); hd = ss(ey - 13, ey - 9, y); d = d + sk * ((ridge(p * A(.9, 1.5, .9) + n1[:, None] * 2) - .6) * .16 * (1 - .6 * hd) + (ridge(p * 2.6) - .6) * .055 + (vn(p * 8) - .5) * .022)
    d = d + sk * (.17 * (ridge(np.stack([x * .35, y * 1.15, z * .35], -1) + n1[:, None] * 2.4, 2) - .55) * ss(.42, .60, fbm(p * .13 + 44, 3)) * body_) # 皺縮的皮
    d = d - sk * .16 * veins(p, n1)[0] * (1 - hw * .3)
    d = d + sk * pr * (ridge(p * 1.9 + n2[:, None]) - .6) * .16 # 泡水起皺的手腳
    jt = joints(m, ta, tl); d = d + sk * jt * (.14 * ss(.80, .95, ridge(p * .95 + n2[:, None] * 1.5)))
    for f in range(1, 6):
        for b in (2, 3): c = J[f'f{f}{b}L']; u = un(TIP[f'f{f}3L'] - J[f'f{f}1L']); v = m0 - c; k = np.exp(-(ln(v) / 1.5) ** 2); d = d + sk * k * .06 * np.sin((v @ u) * 13 + n2 * 5)
    if up.any():
        dy = y - ey; mx = np.abs(x); fo = ss(1.9, 2.8, dy) * ss(8.5, 5.5, dy) * ss(4, 8, z); d = d + sk * fo * .075 * (np.sin(dy * 4.1 + n1 * 15 + np.cos(x * .7) * 1.8) - .3) * ss(.42, .62, fbm(p * .6 + 21, 2)); o = np.abs(mx - (1.9 + (-3.6 - dy) * .42)); d = d + sk * .16 * np.exp(-(o / .16) ** 2) * ss(-3.0, -3.8, dy) * ss(-9., -7.5, dy) * ss(9, 11, z); a = ln((m0 - A(ex, ey, ez)) * A(1, 1.25, .6)); d = d + sk * .07 * np.sin(a * 9 + n2 * 5) * ss(1.8, 2.1, a) * ss(3.6, 2.5, a) * hd; d = d + sk * hd * ss(3, -2, dy) * .10 * (ridge(np.stack([x * 2., y * .5, z * 2.], -1) + n1[:, None] * 2) - .6)
    fib = np.stack([x * 2.6 + y * .4, y * .8, z * 2.6], -1); d = d + (mat == PIT) * ((ridge(fib * 1.4) - .6) * .20 + (n2 - .5) * .25) + (mat == RAW) * ((ridge(fib * 1.5) - .6) * .14) + (mat == TOOTH) * ((ridge(p * A(5, .7, 5)) - .6) * .06) + (mat == GUM) * (ridge(p * 3) - .6) * .10 + (mat == NAIL) * (ridge(p * A(4, 4, 4)) - .6) * .05
    d = d + (mat == CLOTH) * ((vn(p * 3.2) - .5) * .08 - .10 * np.abs(2 * vn(p * 1.1 + 7) - 1) - .14 * ss(.9, 0, edge) * (vn(p * A(9, 2, 9)) - .35)); return d, mat, edge
def joints(m, ta, tl):
    """肘、膝、肩、腕、指節：發紅裂開的程度"""
    a = np.exp(-((ta - LA) / 3.6) ** 2) * (m[:, 0] > 28) + .7 * np.exp(-((ta - END) / 2.4) ** 2) * (m[:, 0] > 40) + .9 * np.exp(-((tl - LL) / 4.6) ** 2) * (m[:, 1] < 75) + .8 * np.exp(-((m[:, 1] - 8.5) / 3.2) ** 2); f = 0
    for i in range(1, 6):
        for j in (1, 2, 3): f = np.maximum(f, np.exp(-(ln(m - J[f'f{i}{j}L']) / 1.25) ** 2))
    return np.clip(np.maximum(a, f) + .7 * np.exp(-(ln(m - A(*J['armL']) - A(0, 2, 0)) / 5) ** 2), 0, 1)
def veins(p, n1): q = p + (np.stack([fbm(p * .2 + 5, 2), fbm(p * .2 + 25, 2), fbm(p * .2 + 45, 2)], -1) - .5) * 5; a = ss(.90, .975, ridge(q * A(.085, .055, .085) + 3, 1)); b = ss(.88, .97, ridge(q * A(.20, .14, .20) + 9, 1)); g = ss(.40, .60, fbm(p * .07 + 90, 2)); return np.maximum(a * .9, b * .6) * (.35 + .65 * g), g

# ── 顏色（線性） ──
def paint(p, n, mat, edge, ao):
    if os.environ.get('CLAY'): return np.full((len(p), 3), .25, np.float32) * (.3 + .7 * ao)[:, None], ao * 0 + .7
    x, y, z = p.T; r = body(p.astype(np.float32)); m, da, ta, dl, tl = r[1:6]; a, b, c = fbm(p * .10 + 1, 3), fbm(p * .42 + 5, 3), fbm(p * 2.6 + 2, 3); n1, n2 = fbm(p * .22 + 3, 3), fbm(p * .85 + 9, 3); w, R, D, F = holes(p, n2); sl = slough(p, n2); hw = ss(END - 6, END + 5, ta) * (m[:, 0] > 36); hd = ss(ey - 14, ey - 9, y)
    s = mix(A(.375, .350, .312), A(.245, .245, .232), ss(.34, .64, a)); s = mix(s, A(.300, .260, .190), ss(.48, .72, fbm(p * .16 + 40, 3)) * .45); s = mix(s, A(.180, .195, .160), ss(.50, .72, fbm(p * .09 + 71, 3)) * .55 * ss(155, 110, y)) # 灰白、蠟黃、發綠
    s = mix(s, A(.235, .125, .110), ss(.48, .70, fbm(p * .14 + 31, 3)) * .30); low = ss(-1, -8, z) * ss(158, 140, y) * ss(80, 95, y) + ss(LA + 6, END + 8, ta) * (m[:, 0] > 36) * .62 + ss(40, 8, y); s = mix(s, A(.120, .070, .098), np.clip(low, 0, 1) * ss(.32, .62, b * .6 + a * .45) * .72) # 充血、屍斑
    s = mix(s, A(.150, .100, .125), ss(.53, .66, fbm(p * .24 + 12, 3)) * .60); v, _ = veins(p, n1); s = mix(s, A(.085, .080, .125), np.clip(v, 0, 1) * .72); s = mix(s, A(.360, .335, .275), ss(.52, .72, c * .5 + b * .5) * .35)
    un_ = ss(-.02, .10, sl); s = mix(s, mix(A(.200, .092, .075), A(.225, .170, .130), ss(.4, .62, b)), un_ * .55); s = mix(s, A(.42, .385, .300), np.exp(-((sl + .10) / .09) ** 2) * .55) # 掉皮的底層、捲起的死皮
    jt = joints(m, ta, tl); s = mix(s, A(.205, .062, .050), jt * (.35 + .5 * ss(.40, .62, b))); s = mix(s, A(.060, .012, .010), jt * ss(.80, .95, ridge(p * .95 + n2[:, None] * 1.5)) * .85)
    s = mix(s, A(.058, .045, .032), ss(.75, .35, ao) * .60); fi = np.zeros(len(p))
    for i in range(1, 6): fi = np.maximum(fi, ss(4.2, .4, ln(m - TIP[f'f{i}3L'])))
    s = mix(s, A(.040, .026, .026), fi * .80 * (.6 + .5 * b)); s = mix(s, A(.062, .042, .038), ss(9, 1, y) * .40 * ss(.3, .6, b))
    m0 = np.stack([np.abs(x), y, z], -1); r0 = ln((m0 - A(ex, ey, ez)) * A(1, 1.15, .7)); s = mix(s, A(.060, .022, .030), ss(3.6, 1.4, r0 + (b - .5) * 1.4) * .88 * hd); mo = ln((p - A(0, SEAM - 2.4, ez + .5)) * A(.8, .62, .7)); s = mix(s, A(.090, .020, .017), ss(3.0, 1.5, mo + (b - .5) * 2.4) * .80 * hd * ss(7, 9, z)) # 眼窩、嘴邊
    dr = ss(.47, .60, vn(np.stack([x * 1.7 + b * 1.6, y * .16, z * 1.2], -1)) * .7 + c * .35); s = mix(s, A(.055, .010, .008), dr * .8 * ss(SEAM - 4.5, SEAM - 6, y) * ss(134, 152, y + (a - .5) * 14) * ss(4.6, 1.8, np.abs(x)) * ss(4, 7, z) * .85) # 嘴裡往下流的血
    # 孔的周圍：先一圈發黃壞死，再一圈瘀紅；底下的血水往下淌
    e = (w - 1) * R; s = mix(s, A(.175, .070, .060), ss(1.5, .25, e) * .62 * ss(.15, .5, R)); s = mix(s, A(.300, .245, .150), np.exp(-((e - .20) / .13) ** 2) * .55); s = mix(s, A(.050, .014, .012), ss(.10, .0, e) * .85); run = ss(.56, .68, vn(np.stack([x * 1.9 + n1, y * .10, z * 1.9], -1)) * .75 + c * .28) * ss(.46, .62, fbm(p * .11 + 7, 3)); s = mix(s, A(.095, .038, .026), run * .55 * ss(162, 150, y))
    o = s; ro = .60 + .20 * c - .10 * un_ - .12 * ss(1., 0, e); dk = np.clip(D / np.minimum(.30 + .62 * R, 1.15), 0, 1); pt = mix(A(.135, .030, .022), A(.024, .006, .006), ss(.25, .95, dk + (b - .5) * .5)); pt = mix(pt, A(.150, .060, .040), ss(.62, .80, ridge(np.stack([x * 2.6 + y * .4, y * .8, z * 2.6], -1) * 1.4)) * .35); pt = mix(pt, A(.165, .125, .060), ss(.58, .72, c * .6 + b * .4) * .30); pt = mix(pt, A(.270, .130, .095), F * .85)
    rw = mix(A(.130, .026, .020), A(.034, .008, .007), ss(.35, .65, fbm(p * 1.1, 3))); te = mix(A(.330, .270, .135), A(.085, .050, .024), np.clip(ss(.46, .70, b) + ss(.52, .70, c) * .6, 0, 1)); gm = mix(A(.120, .022, .018), A(.030, .007, .006), ss(.36, .58, b)); gm = gm * (.28 + .72 * ss(-3.6, 1.0, z - ez))[:, None]; cl = mix(A(.098, .090, .076), A(.042, .036, .030), ss(.34, .64, a * .5 + b * .5)); cl = mix(cl, A(.050, .016, .012), ss(.50, .64, fbm(p * .16 + 3, 3)) * .7) * (.7 + .5 * c + .12 * np.sin((x * .6 + y) * 21))[:, None]; cl = mix(cl, A(.135, .125, .095), ss(.5, .05, edge) * .5); nl = mix(A(.022, .017, .014), A(.075, .055, .035), ss(.5, .75, c))
    q = m0 - A(ex, ey - .05, ez - 1.75); q = q / (ln(q)[:, None] + 1e-6); re = ln(q[:, :2] - A(-.04, -.02)); ec = mix(A(.255, .235, .185), A(.150, .035, .028), np.maximum(ss(.68, .92, ridge(q * 3 + 2)) * .75, ss(.55, .95, re) * .85)); ec = mix(ec, A(.285, .295, .275), ss(.50, .40, re)); ec = mix(ec, A(.175, .185, .175), ss(.24, .10, re) * .8)
    for i, col, rr in ((PIT, pt, .56), (RAW, rw, .50), (CLOTH, cl, .93), (TOOTH, te, .38), (GUM, gm, .72), (VOID, rw * .10, .8), (EYEB, ec, .24), (NAIL, nl, .55)): k = (mat == i)[:, None]; o = np.where(k, col, o); ro = np.where(k[:, 0], rr + .14 * (c - .5), ro)
    k = ss(.8, 0, edge) * (mat == SKIN) * hd; o = mix(o, A(.100, .022, .018), k * .70); return o * (.78 + .44 * c)[:, None] * (.20 + .80 * ao)[:, None], ro + (.95 - ro) * ss(.42, .10, ao)

# ── 綁定：取最近的人體頂點 ──
def weights(P):
    ID = X.ID; Q, _, B, V = X.part('body'); x, y, z = P.T; m = np.stack([np.abs(x), y, z], -1); arm = np.array([any(k in b for k in ('arm', 'fore', 'twist', 'hand')) or b[0] == 'f' and b[1].isdigit() for b in sorted(ID, key=ID.get)]); da, ta, _ = chain(m, ARM); W = np.zeros((len(P), len(ID)))
    for sd in (1, -1): # 左右分開找，兩腿內側不會互相黏住
        i = np.flatnonzero(x >= 0 if sd > 0 else x < 0); j0 = np.flatnonzero(Q[:, 0] * sd > -.8); t, j = cKDTree(Q[j0]).query(P[i], 8); k = 1 / (t + .4) ** 2; j = j0[j]
        for e in range(8):
            for c in range(4): np.add.at(W, (i, B[j[:, e], c]), k[:, e] * V[j[:, e], c])
    for b in ('jaw', 'eyeL', 'eyeR'): W[:, ID['head']] += W[:, ID[b]]; W[:, ID[b]] = 0
    W /= W.sum(1, keepdims=True); nz = y + .35 * (z - 3); h = ss(ey - 15, ey - 7.5, nz); nk = ss(ey - 24, ey - 14.5, nz) * (1 - h); up = ss(ey - 25, ey - 15, y)[:, None] * ss(13, 9, np.abs(x))[:, None]; N = np.zeros_like(W); N[:, ID['head']] = h; N[:, ID['neck']] = nk; N[:, ID['chest']] = 1 - h - nk; return W * (1 - up) + N * up
def smooth(P, W, F):
    from scipy.sparse import coo_matrix
    i = np.r_[F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]]; j = np.r_[F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]]; M = coo_matrix((np.ones(len(i)), (i, j)), (len(P),) * 2).tocsr(); M.data[:] = 1; M = M.multiply(1 / np.asarray(M.sum(1))).tocsr(); k = (.55 * ss(END + 4, END - 2, chain(np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], -1), ARM)[1]))[:, None]
    for _ in range(4): W = W * (1 - k) + (M @ W) * k
    return W / W.sum(1, keepdims=True)
def dense(P):
    """臉與手多分一些面與貼圖"""
    c = A(0, ey - 4, 7); r = ln(P - c); Q = P + (P - c) * (1.35 * 13 * np.tanh(r / 13) / (r + 1e-6))[:, None]; f = np.mean([J['f31L'], J['handL']], 0); h = np.stack([np.sign(P[:, 0]) * f[0], 0 * P[:, 0] + f[1], 0 * P[:, 0] + f[2]], 1); return Q + (P - h) * (.75 * ss(f[0] - 27, f[0] - 4, np.abs(P[:, 0])) * (P[:, 1] > 84))[:, None]
FC, _t = A(0, ey - 5, ez - 3), np.linspace(0, 260, 5200); GROW = 1.5 * 11 * np.tanh(_t / 11) + _t
def shrink(Q): v = Q - FC; g = ln(v); return FC + v * (np.interp(g, GROW, _t) / (g + 1e-6))[..., None].astype(np.float32)
def field_big(Q, fine=False): return field(shrink(Q).astype(np.float32), fine)
def pool(f):
    import multiprocessing as mp
    if K.POOL is not None: K.POOL.close()
    K.field = f; K.POOL = mp.get_context('fork').Pool(2)
def mend(P, F):
    """減面後折過頭的三角形：把頂點移到鄰點中間再貼回表面，剩下的細碎面合併掉"""
    P = P.astype(np.float32)
    for it in range(14):
        N = K.normal(P, .2, False); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); d = (c * N[F].sum(1)).sum(1) / (3 * ln(c) + 1e-9); bad = (d < .30) & (ln((P[F].mean(1) - A(0, SEAM - 2.2, ez - .5)) * A(.8, 1, .8)) > 4.3) # 牙齒太薄，不動
        if not bad.any(): break
        v = np.unique(F[bad]); S, n = np.zeros_like(P), np.zeros(len(P))
        for a, b in ((0, 1), (1, 2), (2, 0)): np.add.at(S, F[:, a], P[F[:, b]]); np.add.at(S, F[:, b], P[F[:, a]]); np.add.at(n, F[:, a], 1); np.add.at(n, F[:, b], 1)
        q = P[v] * .4 + .6 * S[v] / n[v, None]
        for _ in range(2): q = q - K.normal(q.astype(np.float32), .1, False) * np.clip(K.dist(q.astype(np.float32)), -.3, .3)[:, None]
        P[v] = q
        if it in (5, 9, 12): # 移不開的：把最短邊併成一點
            m = np.arange(len(P)); E = np.stack([ln(P[F[:, i]] - P[F[:, (i + 1) % 3]]) for i in range(3)], 1)
            for t in np.flatnonzero(bad): i = E[t].argmin(); a, b = m[F[t, i]], m[F[t, (i + 1) % 3]]; m[m == max(a, b)] = min(a, b)
            F = m[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; _, k = np.unique(np.sort(F, 1), axis=0, return_index=True); F = F[np.sort(k)]
    u, F = np.unique(F, return_inverse=True); return P[u], F.reshape(-1, 3)
def main(size, rebind=False):
    f = f'{CACHE}/hk_mesh.npz'
    if not rebind:
        pool(field_big); P, F = X.mesh((-92, -18, -42), (92, 209, 72), .52, 26000, lambda q: dense(shrink(q)), True); pool(field); P, F = mend(shrink(P.astype(np.float32)), F); v, F, U = K.unwrap(dense(P), F, size); P = P[v]; N = K.normal(P.astype(np.float32), .2, False); back = (np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * N[F].sum(1)).sum(1) < 0; F[back] = F[back][:, ::-1]; print('頂點', len(P), '翻正', back.sum(), flush=True); assert len(P) < 65536; np.savez(f, P=P, N=N, U=U, F=F)
        for im, s, q in zip(K.textures(P, F, U, N, size, .055), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/husk_{s}.webp', quality=q, method=6)
    q = np.load(f); P, N, U, F = (q[k] for k in 'PNUF'); W = weights(P); _, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; first = np.zeros(n, int); first[inv] = np.arange(len(P)); W = smooth(P[first], W[first], inv[F])[inv]; out = b''
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    b, w = X.quant(W); x = P / 100; lo, hi = x.min(0), x.max(0); part = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    r5 = lambda v: [round(float(c) / 100, 5) for c in v]; pad = [r5(J['hips'])] * 5; json.dump(dict(height=1.88, rest=[r5(J[b]) for b in X.H['bones']] + pad, tip=[r5(TIP[b]) for b in X.H['bones']] + pad, parts=dict(skin=part)), open(f'{ROOT}/src/assets/ext/husk.json', 'w')); open(f'{ROOT}/src/assets/ext/husk.bin', 'wb').write(out); print('完成', len(P), len(F), '高', round(float(hi[1]), 3), '頭部', [round(v / 100, 4) for v in (ex, ey, ez, SEAM, HZ, AZ)])
AO = ((.5, .25), (1.6, .35), (4.5, .40))
VIEWS = dict(body=[((0, 95, 4), 99, a, 0) for a in (0, 40, 90, 180)], torso=[((0, 128, 4), 34, a, 0) for a in (0, 50, 180)], head=[((0, ey - 2, 6), 16, a, 0) for a in (0, 42, 90)], hand=[(tuple((J['f31L'] + J['handL']) / 2), 13, a, 0) for a in (20, 110)])
if __name__ == '__main__':
    grids(); K.paint = paint; K.look.__defaults__ = (AO,); pool(field)
    if sys.argv[1:2] == ['--preview']: v = (sys.argv[3:] or ['body'])[0]; X.render(sys.argv[2], VIEWS[v], *dict(body=(230, 440), torso=(420, 440), head=(400, 440), hand=(420, 440))[v], dict(body=.09, torso=.06, head=.04, hand=.03)[v])
    else: main(int(sys.argv[1]) if sys.argv[1:2] and sys.argv[1].isdigit() else 2048, '--bind' in sys.argv)
