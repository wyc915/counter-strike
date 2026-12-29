"""雕塑暴君的身體 → 與 sculpt_tyrant.py 的頭一起寫入 src/assets/ext/tyrant.bin/.json、tools/tex/tyrant_{a,n,r}.webp

用法：python3 tools/sculpt_tyrant_body.py [貼圖邊長 [只重算的部位 head|body]]（只看造型：--preview <圖檔>；只重算綁定：--bind）；之後依序執行 node tools/pack_ext.mjs tyrant、node tools/bake_maps.mjs tyrant
手掌與腳掌取自 src/assets/humans.bin 的人體並放大，其餘由一束束肌肉、筋膜與骨板組成；單位為公分，腳底為 y=0，+x 為角色左側。骨甲只長在右側。
"""
import json, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, spline_filter
from scipy.spatial import cKDTree
import sculpt_crawler as K, sculpt_axeman as X, sculpt_tyrant as T
from sculpt_crawler import A, ROOT, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn

HEAD, mix = (K.field, K.paint), T.mix; rng = np.random.default_rng(11); un = lambda v: np.asarray(v, float) / np.linalg.norm(v)
# ── 骨架（左半；名稱與其他怪物共用） ──
J = dict(hips=(0, 117, -4), spine1=(0, 130, -5), spine2=(0, 146, -7), chest=(0, 166, -9), clavL=(9, 192, -6), armL=(41, 187, -7), foreL=(72, 153.5, -4), handL=(99, 124, 7), thighL=(17, 112, -3), shinL=(20.5, 67, 2), footL=(24.5, 15.6, -7)); J = {k: A(*v).astype(float) for k, v in J.items()}
H = {b: X.BODY['rest'][i] for b, i in X.ID.items()}; HT = {b: X.BODY['tip'][i] for b, i in X.ID.items()}
def frame(a, b): a = un(a); b = np.asarray(b, float); b = un(b - a * (a @ b)); return np.stack([a, b, np.cross(a, b)], 1)
HS, FS = 258., 222.; HR = frame(J['handL'] - J['foreL'], (-.15, .2, 1)) @ frame(np.subtract(H['f31L'], H['handL']), np.subtract(H['f21L'], H['f51L'])).T; FR = rot(0, .14, 0).astype(float)
hand = lambda v: (np.asarray(v, float) - H['handL']) @ HR.T * HS + J['handL']
foot = lambda v: (np.asarray(v, float) - H['footL']) @ FR.T * FS + J['footL']
for b in H:
    if b[0] == 'f' and b[1].isdigit() and b[-1] == 'L': J[b] = hand(H[b])
J['toeL'] = foot(H['toeL']); J['twistL'] = (J['foreL'] + J['handL']) / 2; TIP = {b: hand(HT[b]) for b in J if b[1].isdigit()}; TIP['toeL'] = foot(HT['toeL'])
_B = np.frombuffer(X.BIN, np.uint16, X.BODY['pos']['body'][1], X.BODY['pos']['body'][0]).reshape(-1, 3) / 65535 * (np.array(X.BODY['hi']) - X.BODY['lo']) + X.BODY['lo']; _, _F, _I, _W = X.part('body')

# ── 手腳：人體網格 → 距離場 ──
class Grid:
    def __init__(s, name, P, F, lo, hi, step, h):
        f = f"{os.environ.get('CACHE', '/tmp')}/ty_{name}.npz"; s.lo, s.step = A(*lo), step; s.n = np.ceil((A(*hi) - s.lo) / step).astype(int) + 1; s.hi = s.lo + (s.n - 1) * step
        if os.path.exists(f): s.c = np.load(f)['c']; return
        r0 = np.random.default_rng(1); c = P[F].mean(1); F = F[(c > s.lo - 4).all(1) & (c < s.hi + 4).all(1)]; a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; n = np.cross(b - a, c - a); L = ln(n); n = n / (L[:, None] + 1e-12)
        i = np.repeat(np.arange(len(F)), r0.poisson(L / 2 * 3 / h ** 2)); r = r0.random((len(i), 2)); q = r.sum(1) > 1; r[q] = 1 - r[q]; S = a[i] + (b - a)[i] * r[:, :1] + (c - a)[i] * r[:, 1:]; n = n[i]; tree = cKDTree(S)
        g = np.stack(np.meshgrid(*[s.lo[k] + np.arange(s.n[k]) * step for k in range(3)], indexing='ij'), -1).reshape(-1, 3); d, j = tree.query(g, 32, workers=-1); w = np.exp(-(d ** 2 - d[:, :1] ** 2) / (2 * h * h)); v = (w * ((g[:, None] - S[j]) * n[j]).sum(-1)).sum(1) / w.sum(1); v = np.where(np.abs(v) < d[:, 0] * .6, np.sign(v) * d[:, 0] * .6, v)
        s.c = spline_filter(gaussian_filter(np.clip(v, -9, 9).reshape(s.n), .6), 3).astype(np.float32); np.savez(f, c=s.c)
    def __call__(s, m): return map_coordinates(s.c, ((m - s.lo) / s.step).reshape(-1, 3).T, order=3, prefilter=False, mode='nearest').reshape(m.shape[:-1]).astype(np.float32) + ln(np.maximum(np.maximum(s.lo - m, m - s.hi), 0))
G = {}
def grids():
    P = hand(_B); G['hand'] = Grid('hand2', P, _F, (86, 64, -18), (138, 136, 52), .6, .6); P = foot(_B); G['foot'] = Grid('foot2', P, _F, (8, -2, -28), (48, 34, 42), .6, .6)

# ── 肌肉束：(三個控制點, 粗細…) ──
def limb(a, b):
    u = un(b - a); f = un(A(0, 0, 1) - u * u[2]); s = np.cross(f, u); s = s * np.sign(s[0]); return lambda t, ang, r: a + u * t + r * (np.cos(np.radians(ang)) * f + np.sin(np.radians(ang)) * s)
ua, fa, th, sh = limb(J['armL'], J['foreL']), limb(J['foreL'], J['handL']), limb(J['thighL'], J['shinL']), limb(J['shinL'], J['footL'])
M = []
def mus(a, b, c, rs, red=0.): M.append(((A(*a).astype(float), 2 * A(*b).astype(float) - (A(*a) + A(*c)) / 2., A(*c).astype(float)), rs, red))
def fan(a0, a1, b0, b1, c0, c1, n, rs, red=0.):
    for t in np.linspace(0, 1, n): j = lambda q, r: A(*q) * (1 - t) + A(*r) * t + rng.uniform(-.8, .8, 3); mus(j(a0, a1), j(b0, b1), j(c0, c1), [r * rng.uniform(.88, 1.12) for r in rs], red)
fan((4, 183, 17), (5, 156, 18), (20, 183, 20), (20, 160, 19.5), (43, 186, 4), (45, 176, 3), 6, (3.4, 6.0, 5.), .25) # 胸大肌
fan((25, 196, 8), (35, 203, -22), (47, 194, 8), (51, 196, -20), (60, 168, 1), (60, 166, -8), 5, (5, 8.6, 3.6), 1.) # 三角肌
fan((5, 222, -16), (3, 186, -40), (22, 217, -10), (22, 192, -34), (46, 199, -7), (43, 193, -22), 6, (7, 9, 6), .5) # 斜方肌
fan((3, 158, -31), (3, 118, -19), (19, 172, -31), (25, 146, -16), (43, 184, -20), (35, 166, -8), 5, (3.4, 6.8, 5.)) # 背闊肌
for s in (3.6, 8.5): mus((s, 182, -34), (s + 1, 150, -25.), (s, 118, -20), (4, 4.2, 3)) # 豎脊肌
fan((31, 166, 8), (29, 146, -6), (27, 150, 13), (27, 132, 1), (11, 128, 14), (23, 119, 4), 5, (2.5, 4.6, 3.)) # 腹斜肌
mus(ua(-2, 20, 6), ua(21, 14, 8.6), ua(45, 8, 3), (3.5, 7.0, 3.)); mus(ua(0, -45, 7), ua(20, -40, 8.5), ua(43, -20, 4), (3.5, 6.4, 3.)) # 二頭肌
mus(ua(2, 165, 8), ua(20, 165, 9.4), ua(45, 175, 5), (4, 7.2, 3.)); mus(ua(4, 105, 7), ua(23, 105, 9), ua(45, 125, 5), (3.5, 6.4, 2.8)); mus(ua(4, 225, 8), ua(22, 220, 8.6), ua(43, 205, 4.5), (3.5, 6.2, 2.8)); mus(ua(20, 60, 6), ua(32, 58, 8), ua(52, 40, 6), (3, 5., 3.)) # 三頭肌、肱肌
for g, r, t0 in ((5, 6.6, -9), (55, 7.0, -13), (100, 6.6, -6), (150, 6.2, -3), (200, 5.8, -3), (250, 5.8, -3), (310, 6.4, -7)): mus(fa(t0, g, 5.5), fa(12 + rng.uniform(-2, 3), g + 8, 8.2), fa(40, g + 26, 5.0), (3.4, r, 1.9), .2)
mus(ua(41, 180, 6), ua(45, 180, 7.), fa(6, 180, 7.0), (2.6, 3.6, 2.6)) # 肘
mus(th(-4, 25, 8), th(20, 12, 11.8), th(44, 5, 7), (5, 7.6, 3.4)); mus(th(-2, 80, 9), th(22, 62, 12.4), th(44, 45, 7.5), (5.5, 7.8, 3.6)); mus(th(12, -45, 7), th(32, -42, 9.0), th(46, -38, 7), (3.5, 6.6, 3.4)); mus(th(-10, 55, 12), th(16, -20, 11.5), th(49, -75, 7), (2.6, 3.4, 2.2)) # 股四頭、縫匠
mus(th(2, -85, 9.), th(18, -90, 9), th(42, -95, 6), (6.5, 6.6, 2.8)); mus(th(3, -130, 8), th(20, -135, 8.6), th(46, -125, 6.4), (6, 6.8, 2.8)); mus(th(2, 165, 9), th(22, 165, 10.8), th(50, 140, 7), (6, 7.2, 2.8)); mus(th(2, 118, 10), th(22, 112, 11.4), th(48, 95, 7.4), (5, 6.4, 2.6)) # 內收、膕旁
fan((4, 126, -17), (5, 106, -18), (13, 122, -22), (13, 107, -21), (26, 112, -9), (23, 97, -9), 4, (4, 8, 4)) # 臀
mus(sh(1, 28, 6), sh(16, 26, 6.6), sh(47, -10, 4.4), (3.4, 5.0, 2.)); mus(sh(-4, -140, 6), sh(13, -138, 9.0), sh(36, -165, 6), (3.6, 7.4, 2.6)); mus(sh(-4, 145, 6), sh(14, 142, 9.0), sh(36, 168, 6), (3.6, 7.4, 2.6)); mus(sh(3, 85, 6.5), sh(18, 88, 7.2), sh(45, 120, 5), (3., 4.8, 2.)); mus(sh(6, -80, 6), sh(24, -88, 6.2), sh(45, -110, 4.6), (3, 4.4, 2)); mus(sh(30, 180, 6.5), sh(42, 180, 6.4), sh(53, 180, 7), (3.2, 2.1, 2.8)) # 小腿
mus(th(38, 0, 7.5), th(45, 0, 9.4), sh(8, 0, 6.5), (3.2, 4.8, 2.8)) # 膝蓋骨
def bez(a, b, c, n=5): t = np.linspace(0, 1, n + 1)[:, None]; return (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c
MUS = [(Q, r, red, (Q.min(0) - r.max()).astype(np.float32), (Q.max(0) + r.max()).astype(np.float32)) for Q, r, red in ((bez(*q), np.interp(np.linspace(0, 1, 6), (0, .5, 1), rs), red) for q, rs, red in M)]
def muscles(m, d, k=1.15):
    """疊上所有肌束；回傳距離、纖維座標（以肌束軸心為原點，沿走向拉長）與暗紅程度"""
    U = m * A(1, .1, 1); red = np.zeros_like(d); near = np.full_like(d, 9.); nx = near.copy(); lim = (np.maximum(d, 0) + 3) ** 2 # 範圍外比現有表面更近的才需要算
    for k0, (Q, r, rd, lo, hi) in enumerate(MUS):
        o = np.maximum(np.maximum(lo - m, m - hi), 0); i = np.flatnonzero((o * o).sum(-1) < lim)
        if not len(i): continue
        q = m[i]; e = np.full(len(i), 9e3, np.float32); l = 0.; G = []; C = []
        for a, b, s, t in zip(Q, Q[1:], r, r[1:]): v = b - a; h = np.clip(((q - a) @ v) / (v @ v), 0, 1); c = q - a - h[..., None] * v; g = ln(c) - s - (t - s) * h; e = np.minimum(e, g); L = float(ln(v)); G.append(g); C.append(c + k0 * 17.3 + ((l + h * L) * .06)[:, None]); l += L
        o = [np.exp((e - g) / 1.2) for g in G]; u = (sum(a[:, None] * c for a, c in zip(o, C)) / sum(o)[:, None]).astype(np.float32) # 轉折處平滑接合
        j = e < near[i]; nx[i] = np.where(j, near[i], np.minimum(nx[i], e)); near[i[j]] = e[j]; U[i[j]] = u[j]; red[i[j]] = rd; d[i] = smin(d[i], e, k)
    y, z = m[..., 1], m[..., 2]; soft = 1 - .9 * ss(134, 124, y) * ss(88, 96, y) * ss(-6, -12, z) - .45 * ss(150, 158, y) * ss(4, 12, z); d = d + 1.25 * soft * np.exp(-((nx - near) / 1.1) ** 2) * ss(2.2, .4, near) # 肌束之間的溝
    return d, U, red, ss(2.6, .2, near)
BULK = [(ua(4, 0, 0), ua(44, 0, 0), 2.0, 26), (fa(-4, 0, 0), fa(30, 0, 0), 2.0, 24), (th(2, 0, 0), th(40, 0, 0), 1.9, 27), (sh(0, 0, 0), sh(30, 0, 0), 2.3, 22)]
def bulk(m):
    """四肢再加粗的量：中段最多，兩端收掉"""
    o = np.zeros(m.shape[:-1], np.float32)
    for a, b, k, R in BULK: v = b - a; t = ((m - a) @ v) / (v @ v); e = ln(m - a - np.clip(t, 0, 1)[..., None] * v); o = np.maximum(o, k * np.exp(-((t - .5) / .42) ** 2) * ss(R, R * .6, e))
    return o.astype(np.float32)
def torso(m):
    x, y, z = m[..., 0], m[..., 1], m[..., 2]
    d = ell(m, (0, 163, -5), (31, 31, 25)); d = smin(d, ell(m, (0, 138, -2), (23.5, 27, 16.5)), 5.); d = smin(d, ell(m, (0, 116, -5), (26, 16, 16)), 5.); d = smin(d, cap(m, (0, 190, -12), (36, 191, -9), 19, 10.5), 5.); d = smin(d, cap(m, (6, 210, -14), (41, 195, -9), 16, 11), 6.); d = smin(d, cap(m, (0, 181, 5), (38, 189, 0), 14.5, 9.5), 6.); d = smin(d, cap(m, (23, 162, 0), (21, 126, -1), 9.5, 9), 6.); d = smin(d, cap(m, (18, 188, 6), (50, 185, 1), 11.5, 10.5), 5.); d = smin(d, ell(m, (0, 176, 11), (17, 16, 13.5)), 6.)
    d = smin(d, cap(m, tuple(ua(0, 0, 0)), tuple(ua(46, 0, 0)), 10.5, 8), 3.); d = smin(d, cap(m, tuple(fa(0, 0, 0)), tuple(fa(20, 0, 0)), 8.2, 9.5), 2.); d = smin(d, cap(m, tuple(fa(20, 0, 0)), tuple(fa(43, 0, 0)), 9.5, 6.0), 2.)
    d = smin(d, cap(m, tuple(th(-4, 0, 0)), tuple(th(45, 0, 0)), 15.6, 9.6), 3.); d = smin(d, cap(m, tuple(sh(0, 0, 0)), tuple(sh(18, 180, 3)), 8.6, 8.6), 2.); d = smin(d, cap(m, tuple(sh(18, 180, 3)), tuple(sh(54, 0, 0)), 8.6, 5.6), 2.); return d
HUMP = [((5, 203, -23), (31, 32, 22)), ((18, 217, -19), (17, 18, 16)), ((-11, 215, -23), (17, 17, 16)), ((15, 194, -36), (14, 19, 10)), ((-9, 192, -34), (15, 22, 10)), ((25, 202, -24), (14, 17, 14)), ((3, 227, -20), (15, 13, 13))]
def hump(p):
    d = np.full(p.shape[:-1], 60., np.float32); i = np.flatnonzero(((p > A(-72, 130, -90)) & (p < A(80, 280, 45))).all(-1))
    if len(i):
        q = p[i]; e = np.full(len(i), 90., np.float32)
        for c, r in HUMP: e = smin(e, ell(q, c, r), 2.6)
        d[i] = e
    return d
def cells(p, f):
    """最近與次近胞體的距離差：0 為胞膜"""
    q = p * f; i = np.floor(q); a = np.full(q.shape[:-1], 9., np.float32); b = a.copy()
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1): c = i + A(x, y, z); h = c.astype(np.int64) + 500; o = np.stack([K.hash3(h), K.hash3(h + [71, 13, 5]), K.hash3(h + [3, 57, 91])], -1); d = ln(c + o - q); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return b - a

# ── 骨板：有根部、棘線與內凹的爪狀後緣，後緣翹起，一片片往下疊 ──
class Plate:
    def __init__(s, c, n, u, L, W, tips, th=2., lift=4., bone=None, seed=0):
        s.c = A(*c).astype(float); s.n = un(n); s.u = un(A(*u) - s.n * (A(*u) @ s.n)); s.w = np.cross(s.n, s.u); s.L, s.W, s.th, s.lift, s.seed = L, W, th, lift, seed; r = np.random.default_rng(100 + seed)
        tips = [(a if a < .6 else .6 + (a - .6) * .6, b) for a, b in tips]; th += .5; s.lift = lift = lift * .55; s.th = th; s.tips = [A(a * L, b * W) for a, b in tips]; root = [A(-.30 * L, .20 * W), A(-.36 * L, -.12 * W)]; P = [root[1], root[0]] + s.tips; out = []; n = len(P)
        for i in range(n): # 相鄰兩尖之間往內凹
            a, b = P[i], P[(i + 1) % n]; k = r.uniform(.20, .32) * (i > 0); c = (a + b) / 2 * (1 - k) + A(-.05 * L, 0) * k; out += [(1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b for t in np.linspace(0, 1, 6)[:-1]]
        s.P = np.array(out); s.R = max(np.abs(s.P).max(), 1) * 1.25 + 4
    def __call__(s, p, b0):
        q = p - s.c; a, b, h = q @ s.u, q @ s.w, q @ s.n; er = (vn(p * .22 + s.seed * 7) - .5) * 3.2 + (vn(p * .7 + s.seed) - .5) * 1.1; uv = np.stack([a + er * .7, b + er * .7], -1); Q = s.P; d2 = np.full(a.shape, 1e9); ins = np.zeros(a.shape, bool)
        for A0, B0 in zip(Q, np.roll(Q, -1, 0)): v = B0 - A0; t = np.clip(((uv - A0) @ v) / (v @ v), 0, 1); d2 = np.minimum(d2, ((uv - A0 - t[..., None] * v) ** 2).sum(-1)); ins ^= ((A0[1] > uv[..., 1]) != (B0[1] > uv[..., 1])) & (uv[..., 0] < (B0[0] - A0[0]) * (uv[..., 1] - A0[1]) / (B0[1] - A0[1] + 1e-9) + A0[0])
        w = np.sqrt(d2) * np.where(ins, -1, 1); rib = np.full(a.shape, 9.)
        for t in s.tips: v = t + A(.25 * s.L, 0); o = uv + A(.25 * s.L, 0); k = np.clip((o @ v) / (v @ v), 0, 1); rib = np.minimum(rib, ln(o - k[..., None] * v) + 1.2 * k)
        up = np.clip(a / s.L + .3, 0, 1.3); e = np.clip(ln(uv / A(s.L, s.W)), 0, 1.2); H = 1.1 + s.lift * (.55 * up ** 1.6 + .45 * e ** 2.2) + 1.7 * np.exp(-(rib / 1.7) ** 2) + (vn(p * .30 + 3 + s.seed) - .5) * 1.1; T_ = s.th * (.7 + .5 * ss(0, 4, -w)) + 2.2 * ss(.25, -.05, up)
        return smax(smax(b0 - H, H - T_ - b0, .5), np.maximum(w * .75, -h - 9), .6).astype(np.float32)
mir = lambda q: A(-q[0], q[1], q[2]); PL = []
def plate(c, n, u, L, W, tips, th=2., lift=4.): PL.append(Plate(c, n, u, L, W, tips, th, lift, seed=len(PL)))
def on(f, t, ang, L, W, tips, th=2., lift=3.5, left=False): c, n = f(t, ang, 9), f(t, ang, 9) - f(t, ang, 0); u = f(t + 1, ang, 0) - f(t, ang, 0); c, n, u = (c, n, u) if left else (mir(c), mir(n), mir(u)); plate(c, n, u, L, W, tips, th, lift)
plate((-27, 205, 3), (-.30, .76, .55), (-.97, .22, .0), 34, 29, [(-.1, .62), (.42, .74), (.72, .40), (1.05, .16), (.66, -.26), (.55, -.66), (.0, -.60)], 2.8, 10)
plate((-26, 186, 18), (-.30, .36, .88), (-.55, -.84, 0), 30, 34, [(-.15, .60), (.38, .72), (.62, .34), (1.02, .16), (.60, -.14), (.86, -.42), (.30, -.66)], 2.4, 5)
plate((-45, 197, 3), (-.55, .70, .45), (-.84, -.50, .1), 33, 34, [(-.1, .60), (.52, .66), (.72, .30), (1.06, .10), (.66, -.22), (.80, -.60), (.05, -.62)], 2.8, 11)
plate((-37, 205, -21), (-.35, .66, -.66), (-.92, -.25, -.2), 34, 32, [(.0, .60), (.50, .56), (.62, .16), (1.05, .02), (.68, -.30), (.84, -.64), (.05, -.60)], 2.7, 9)
plate((-51, 189, -15), (-.66, .45, -.60), (-.66, -.74, 0), 29, 29, [(.05, .58), (.62, .56), (1.05, .10), (.58, -.26), (.70, -.62), (.05, -.60)], 2.4, 7.5)
on(ua, 15, 78, 28, 32, [(.0, .62), (.55, .62), (.62, .22), (1.05, .04), (.64, -.26), (.84, -.60), (.05, -.62)], 2.6, 9)
on(ua, 31, 100, 20, 24, [(.05, .60), (.62, .42), (1.05, -.05), (.45, -.60)], 2.3, 7.5)
on(fa, 3, 85, 24, 26, [(-.05, .62), (.50, .56), (.66, .12), (1., -.12), (.40, -.62)], 2.4, 8)
on(fa, 17, 95, 22, 24, [(.0, .60), (.72, .50), (.60, .02), (1., -.30), (.20, -.62)], 2.3, 7.5)
on(fa, 30, 80, 20, 21, [(.05, .60), (.55, .32), (1., .04), (.62, -.55)], 2.1, 6)
plate(mir(hand((H['f31L'] + 2 * A(*H['handL'])) / 3) + HR @ frame(np.subtract(H['f31L'], H['handL']), np.subtract(H['f21L'], H['f51L']))[:, 2] * 4.), mir(HR @ frame(np.subtract(H['f31L'], H['handL']), np.subtract(H['f21L'], H['f51L']))[:, 2]), mir(J['handL'] - J['foreL']), 17, 17, [(-.05, .55), (.60, .52), (.70, .08), (1., -.26), (.2, -.60)], 1.6, 2.4)
on(th, 10, 48, 27, 22, [(-.05, .62), (.45, .50), (1., .30), (.62, -.05), (.72, -.50), (.0, -.60)], 2.1, 4)
on(th, 28, 40, 18, 21, [(.1, .60), (.80, .55), (.62, .02), (.98, -.38), (.15, -.62)], 2., 3.6)
on(th, 45, 8, 13, 18, [(-.55, .30), (.0, .62), (.55, .28), (1., .0), (.40, -.40), (.0, -.64)], 2.6, 3)
on(sh, 14, 25, 29, 19, [(-.10, .62), (.30, .42), (.55, .50), (1., .05), (.45, -.34), (-.05, -.62)], 2.1, 3.4)
on(sh, 11, 62, 20, 12, [(-.05, .60), (.55, .40), (1., .0), (.35, -.58)], 1.7, 2.6, True)
RIBS = [((-33, 173), (-19, 164), (-2.5, 166), 2.5), ((-33, 165), (-18, 154.5), (-2.5, 158.5), 2.5), ((-32, 157), (-17, 146.5), (-3, 151), 2.3), ((-30, 149), (-16, 139.5), (-6, 144), 2.1), ((-28, 141), (-17, 133.5), (-9.5, 136.5), 1.7)]
RQ = [(bez(A(*a), 2 * A(*b) - (A(*a) + A(*c)) / 2, A(*c), 8), r) for a, b, c, r in RIBS]
ABS = [(-4.9, 152.6, 11.6, 5.3, 4.3, .12), (4.9, 151.4, 11.6, 5.3, 4.6, -.14), (-4.9, 144.0, 12.6, 5.4, 4.7, .06), (4.9, 142.4, 12.6, 5.5, 4.9, -.06), (-4.6, 134.8, 12.3, 5.1, 5.0, .0), (4.7, 133.2, 12.2, 5.1, 4.9, .0), (-3.9, 123.6, 9.4, 4.2, 7.0, -.12), (4.0, 122.6, 9.2, 4.2, 6.8, .12)] # 外露的腹直肌：左右兩排、由肌腱橫隔成一塊塊
def abdominals(p):
    """一塊塊扁平飽滿的腹肌；回傳（距離, 與相鄰肌塊的間距）"""
    a = np.full(p.shape[:-1], 9., np.float32); b, s_ = a.copy(), a.copy()
    for x, y, z, w, h, t in ABS: q = p - A(x, y, z); q = np.abs(np.stack([q[..., 0] * np.cos(t) + q[..., 1] * np.sin(t), q[..., 1] * np.cos(t) - q[..., 0] * np.sin(t), q[..., 2]], -1)) / A(w, h, 5.4); e = ((q[..., 0] ** 3.2 + q[..., 1] ** 3.2 + q[..., 2] ** 2.3) ** (1 / 2.9) - 1) * 4.; b = np.where(e < a, a, np.minimum(b, e)); a = np.minimum(a, e); s_ = smin(s_, e, .9)
    return s_, b - a
STR = [((9, 211, 6), (27, 210, 6), (47, 196, 4)), ((7, 205, 13), (24, 200, 14), (44, 187, 11)), ((14, 214, -4), (36, 210, -4), (56, 190, -2)), ((50, 199, -8), (58, 184, -4), (66, 164, 2)), ((44, 200, 4), (55, 185, 9), (64, 164, 9)), ((30, 208, 0), (20, 224, -26), (5, 196, -46)), ((9, 238, -10), (19, 222, -36), (16, 180, -44)), ((-14, 228, -12), (-5, 217, -40), (-15, 178, -43)), ((40, 200, -16), (31, 201, -38), (7, 168, -39)), ((-30, 210, -14), (-23, 202, -38), (-5, 168, -39)), ((22, 228, -14), (35, 210, -22), (44, 192, -14)), ((2, 238, -18), (4, 215, -46), (2, 160, -36)), ((36, 206, -8), (18, 207, -42), (-8, 214, -40))]
DENT = [((28, 219, -27), 8.5), ((11, 226, -37), 7), ((26, 192, -43), 8), ((38, 207, -28), 6.5), ((-14, 206, -46), 5.5), ((6, 203, -52), 5), ((-3, 229, -34), 5), ((-20, 188, -42), 5)]

SKIN, RAW, BONE, CORE, NAIL, SAC, PIT = range(7)
def rope(U, n2): return (1.15 * ss(.48, .92, ridge(U * .155 + n2[:, None] * .5 + 2, 2)) - .45 + .5 * ss(.6, .95, ridge(U * .31 + n2[:, None] * .6 + 9, 2))) * .75
def head_near(p): q = ((p - (T.O * 100).astype(np.float32)) / T.SCALE).astype(np.float32); return T.base(q) * T.SCALE, q
def field(p, fine=False): S = p.shape[:-1]; r = body(p.reshape(-1, 3).astype(np.float32), fine); return tuple(q.reshape(S) for q in r)
def body(p, fine):
    n1, n2 = fbm(p * .055 + 3, 3), fbm(p * .22 + 9, 3); w = p + (np.stack([n1, fbm(p * .055 + 31, 3), fbm(p * .055 + 57, 3)], -1) - .5) * 5 * ss(112, 88, np.abs(p[:, 0]))[:, None] * ss(16, 40, p[:, 1])[:, None]; x, y, z = p.T; m = np.stack([np.abs(w[:, 0]), w[:, 1], w[:, 2]], -1).astype(np.float32); m0 = np.stack([np.abs(x), y, z], -1)
    d = torso(m); d, U, red, mk = muscles(m, d); d = d - bulk(m); mat = np.zeros(len(p), np.int8); edge = np.full(len(p), 9., np.float32); hp = hump(p) + (n2 - .5) * 3
    # 駝背：一整團異變組織，表面是胞膜狀的筋膜
    sac = ss(5., -6., hp - d + (n1 - .5) * 14); cel = np.ones(len(p), np.float32); i = np.flatnonzero((np.abs(np.minimum(hp, d)) < 7) & (hp < d + 6)); cel[i] = cells(p[i] * A(1, .72, 1) + (np.stack([n2[i], n1[i] * 2, n2[i]], -1)) * 7, .125 ); 
    for a, r in DENT: hp = hp + 8. * np.exp(-(ln(p - A(*a)) / r) ** 2)
    d = smin(d, hp, 7.); d = d + sac * 1.1 * (ss(0, .45, cel) * -.55 + .5 * ss(.16, 0, cel) * -1.)
    for a, b, c in STR: # 橫跨駝背的粗筋
        Q = bez(A(*a), 2 * A(*b) - (A(*a) + A(*c)) / 2., A(*c), 6); i = np.flatnonzero(((p > Q.min(0) - 9) & (p < Q.max(0) + 9)).all(-1))
        if len(i): e = np.minimum.reduce([ln(p[i] - s - np.clip(((p[i] - s) @ (t - s)) / ((t - s) @ (t - s)), 0, 1)[:, None] * (t - s)) for s, t in zip(Q, Q[1:])]); g = np.exp(-(e / 2.7) ** 2); d[i] = d[i] - 4.6 * g; sac[i] *= 1 - .8 * np.exp(-(e / 3.2) ** 2); red[i] = red[i] * (1 - g) - g
    hn, hq = head_near(p); keep = smax(hn + 2.6, (hq[:, 2] + 2.) * T.SCALE, 2.); d = smin(d, keep, 6.); d = smin(d, smin(cap(m, (0, 206, -8), (0, 203, 15), 15, 9.5), cap(m, (3, 205, 13), (24, 203, -6), 8, 12), 5.), 5.); d = smin(d, cap(m, (0, 223, -14), (0, 211, 14), 15, 8.5), 6.); d = smin(d, cap(m, (0, 189, 13), (5, 177, 15), 15.5, 12.5), 5.); d = smax(d, -(ell(p, (0, 196, 53), (15, 15, 19))), 4.) # 頸部接上頭，下巴前留空
    # 肩、肘、手、腳
    i = np.flatnonzero((m0[:, 0] > 86) & (y < 140)); d[i] = smin(d[i], G['hand'](m0[i]) - .75, 2.6) if len(i) else d[i]; tw = (m0 - J['handL']) @ un(J['handL'] - J['foreL']); d = np.where((m0[:, 0] > 80) & (tw > 4), G['hand'](m0) - .75, d) if len(i) else d
    i = np.flatnonzero(y < 34); d[i] = smin(d[i], G['foot'](m0[i]) - .3 + 9 * ss(17, 33, y[i]), 3.) if len(i) else d[i]; d = np.maximum(d, -y); wr = tw + 3.5; d = d - (.9 * np.exp(-(wr / 1.5) ** 2) - .7 * np.exp(-((wr - 3.) / 1.3) ** 2)) * (m0[:, 0] > 80) # 腕部一圈皺褶
    # 左肩與手臂皮膚剝落，露出肌肉
    fl = np.minimum(ln((p - A(47, 187, 3)) / A(17, 22, 17)), ln((p - A(80, 146, 4)) / A(13, 17, 13))) - 1 + (n2 - .5) * 1.1 + (n1 - .5) * 1.4; raw = ss(.10, -.25, fl); flesh = d.copy()
    # 皮下一束束糾結的肌纖維，溝槽是真的起伏
    d = d + rope(U, n2) * mk * (1 - sac) * ss(6, -4, tw * (m0[:, 0] > 80)) * ss(18, 30, y) * (np.abs(d) < 8)
    # 右胸：肋骨外露
    th_ = np.arctan2(x, z + 7) * 27; q2 = np.stack([th_, y], -1); rib = np.full(len(p), 9., np.float32); near = (x < 4) & (z > -12) & (y > 126) & (y < 184) & (np.abs(d) < 9) & (m0[:, 0] < 40); i = np.flatnonzero(near)
    if len(i):
        bed = ss(1.06, .86, ln((q2[i] - A(-18, 153)) / A(18.5, 20))); d[i] = d[i] + 2.2 * bed; mat[i] = np.where(bed > .45, RAW, mat[i]); e = rib[i]
        for Q, r in RQ:
            g = np.full(len(i), 9e3)
            for k, (s, t) in enumerate(zip(Q, Q[1:])): h = np.clip(((q2[i] - s) @ (t - s)) / ((t - s) @ (t - s)), 0, 1); g = np.minimum(g, ln(q2[i] - s - h[:, None] * (t - s)) - r * (1.15 - .5 * abs((k + h) / 8 - .45)) + r)
            e = np.minimum(e, np.sqrt((g * .9) ** 2 + (flesh[i] - .3) ** 2) - r + (n2[i] - .5) * 1.5)
        rib[i] = e
    # 腹部：暗紅色的異變組織
    c = ln((p[:, :2] - A(0, 137)) / A(10.2, 19.5)) - 1 + (n2 - .5) * .55; c = np.where(z > 2, c, 9.); d = d + 0; d = smax(d, -smax(c * 8, 6. - z, 1.), 1.4) - 1.1 * np.exp(-((c - .16) / .13) ** 2) * (np.abs(d) < 5); mat = np.where((c < .12) & (z > 2), RAW, mat); edge = np.minimum(edge, np.abs(c) * 8)
    i = np.flatnonzero((np.abs(x) < 16) & (y > 112) & (y < 162) & (z > 0))
    if len(i):
        q = p[i] + (n2[i, None] - .5) * 1.6; e, gap = abdominals(q); bed = ell(q, (0, 138, 6), (11, 23, 10.6)); e = smin(e, bed, 1.2) + (ridge(q * A(.62, .07, .62)) - .6) * .75; mat[i] = np.where(e < d[i], CORE, mat[i]); d[i] = smin(d[i], e, .3)
    # 指甲
    for f in range(1, 6):
        a, b = J[f'f{f}3L'], TIP[f'f{f}3L']; u = un(b - a); k = np.flatnonzero(ln(m0 - b) < 8)
        if len(k): nn = HR @ frame(np.subtract(H['f31L'], H['handL']), np.subtract(H['f21L'], H['f51L']))[:, 2]; nn = un(nn - u * (nn @ u)); R = np.stack([np.cross(nn, u), u, nn], 1).astype(np.float32); e = np.maximum(ell(m0[k], tuple(b + u * .3 + nn * 1.0), (1.55, 2.6, 1.5), R), -d[k] - .8); mat[k] = np.where(e < d[k], NAIL, mat[k]); d[k] = smin(d[k], e, .12)
    # 骨甲從皮肉裡長出來，邊緣組織腫起
    bn = rib; b0 = flesh - .2
    for q in PL:
        i = np.flatnonzero((ln(p - q.c) < q.R) & (np.abs(d) < 27))
        if len(i): bn[i] = smin(bn[i], q(p[i], b0[i]), .25)
    d = d - 1.0 * np.exp(-((bn - .9) / 1.0) ** 2) * (np.abs(d) < 2.5) * (mat != CORE); mat = np.where((bn < .9) & (mat == SKIN), RAW, mat); edge = np.minimum(edge, np.abs(bn - .9)); mat = np.where(bn < d, BONE, mat); d = smin(d, bn, .35); mat = np.where((mat == SKIN) & (sac > .5) & (d > -9), SAC, mat)
    if not fine: return d, mat, edge, red, raw, sac, cel, mk, U
    sk, q = np.isin(mat, (SKIN, SAC)), U; hf = ss(-3, 8, tw) * (m0[:, 0] > 80) + ss(22, 12, y); fib = ridge(q * .42 + n2[:, None] * .8); f2 = ridge(q * 1.15 + 4)
    d = d - sk * (1 - sac) * (1 - .8 * hf) * (.25 + .75 * mk) * ((fib - .6) * (.55 + .8 * raw) + (f2 - .6) * (.16 + .30 * raw)); v = ss(.90, .985, ridge(p * .075 + n2[:, None] * .5)) + .6 * ss(.92, .985, ridge(p * .17 + 5 + n2[:, None] * .4)); d = d - sk * v * .42 * (1 - raw)
    d = d + sk * ((ridge(p * .55 + n1[:, None] * 3) - .6) * .22 + (ridge(p * 1.7) - .6) * .09 + (vn(p * 4.2) - .5) * .06); kn = np.zeros(len(p))
    for f in range(1, 6): # 指節皺紋與手背肌腱
        for b in (2, 3): c = J[f'f{f}{b}L']; u = un(TIP[f'f{f}3L'] - J[f'f{f}1L']); r = m0 - c; t = r @ u; kn += np.exp(-(ln(r) / 3.4) ** 2) * np.sin(t * 5.2 + n2 * 6)
        a, b = J['handL'], J[f'f{f}1L']; h = np.clip(((m0 - a) @ (b - a)) / ((b - a) @ (b - a)), .1, 1); d = d - .45 * np.exp(-((ln(m0 - a - h[:, None] * (b - a)) - 3.6) / 2.6) ** 2 * 0 - (np.abs((m0 - a) @ un(np.cross(b - a, HR @ frame(np.subtract(H['f31L'], H['handL']), np.subtract(H['f21L'], H['f51L']))[:, 2]))) / .75) ** 2) * (h > .1) * (h < 1) * (m0[:, 0] > 90) * sk
    d = d + kn * .16 * sk; d = d + (mat == RAW) * ((ridge(q * 1.1) - .6) * .5 + (n2 - .5) * .5) + (mat == CORE) * ((ridge(p * A(1.9, .16, 1.9) + n2[:, None] * .5) - .6) * .24 + (ridge(p * A(4.2, .4, 4.2)) - .6) * .14) - (mat == SAC) * .22 * ss(.10, 0, cel - .02)
    g = p * A(.8, .55, .8); d = d + (mat == BONE) * ((ridge(g * .42 + n1[:, None] * 2) - .6) * .55 + (ridge(g * 1.3 + 7) - .6) * .16 + .45 * ss(.80, .93, vn(p * .62 + 5)) + .16 * ss(.92, .98, ridge(p * .34 + n2[:, None])) + (vn(p * 3) - .5) * .10); return d, mat, edge, red, raw, sac, cel, mk, U
def fieldk(p, fine=False): return field3(p, fine)[:3]
def field3(p, fine): S = p.shape[:-1]; r = body(p.reshape(-1, 3).astype(np.float32), fine); return tuple(q.reshape(S + q.shape[1:]) for q in r)
def paint(p, n, mat, edge, ao):
    parts = [body(p[i:i + 60000].astype(np.float32), False)[3:] for i in range(0, len(p), 60000)] if K.POOL is None else K.POOL.map(extra, [p[i:i + 60000] for i in range(0, len(p), 60000)], 1); red, raw, sac, cel, mk, U = (np.concatenate(q) for q in zip(*parts)); x, y, z = p.T
    a, b, c, n2 = fbm(p * .10 + 1), fbm(p * .42 + 5), fbm(p * 2.4 + 2, 3), fbm(p * .22 + 9, 3); q = U; fib = ridge(q * .42 + n2[:, None] * .8); f2 = ridge(q * 1.15 + 4)
    s = mix(A(.140, .106, .094), A(.074, .053, .048), ss(.34, .64, a)); s = mix(s, A(.112, .056, .054), np.clip(ss(.50, .74, fbm(p * .13 + 31)) * .55 + red * .40, 0, 1)); s = mix(s, A(.078, .060, .082), ss(.50, .68, fbm(p * .075 + 91)) * .60); s = mix(s, A(.150, .118, .078), ss(.52, .70, fbm(p * .16 + 71)) * .45); s = mix(s, A(.205, .165, .136), ss(.55, .30, fib) * .5 * (1 - sac) * mk); s = mix(s, A(.070, .044, .042), ss(.72, .95, fib) * .55 * mk); s = mix(s, A(.085, .046, .058), (ss(.90, .985, ridge(p * .075 + n2[:, None] * .5)) + .6 * ss(.92, .985, ridge(p * .17 + 5 + n2[:, None] * .4))) * .6)
    rp = rope(U, n2) * mk * (1 - sac); s = mix(s, A(.048, .027, .026), ss(.25, 1.6, rp) * .8); s = mix(s, A(.235, .190, .160), ss(-.2, -.68, rp) * .42)
    mu = mix(A(.126, .038, .038), A(.052, .017, .019), ss(.4, .85, fib)); mu = mix(mu, A(.225, .135, .115), ss(.42, .25, f2) * .5); s = mix(s, mu, raw * .82); s = mix(s, A(.095, .026, .026), ss(2.4, .1, edge) * ss(.25, .5, b) * .8)
    s = mix(s, A(.235, .195, .155), np.clip(-red, 0, 1) * .6 * (1 - .5 * ss(.6, .9, fib)))
    sc = mix(A(.066, .030, .038), A(.026, .015, .022), ss(.35, .65, b)); sc = mix(sc, A(.225, .170, .150), ss(.15, .03, cel) * .8); sc = mix(sc, A(.110, .078, .076), ss(.5, .75, a) * .3); s = mix(s, sc, sac * .9)
    m0 = np.stack([np.abs(x), y, z], -1); s = mix(s, A(.090, .062, .052), ss(20, 48, (m0 - J['handL']) @ un(J['handL'] - J['foreL'])) * (m0[:, 0] > 85) * .6)
    g = p * A(.8, .55, .8); n1 = fbm(p * .055 + 3, 3); bo = mix(A(.214, .188, .162), A(.120, .102, .089), ss(.36, .62, b)); bo = mix(bo, A(.070, .053, .040), ss(.70, .92, ridge(g * .42 + n1[:, None] * 2)) * .65); bo = mix(bo, A(.040, .030, .024), ss(.80, .93, vn(p * .62 + 5)) * .8); bo = mix(bo, A(.140, .070, .042), ss(.56, .74, fbm(p * .5 + 61)) * .4); bo = mix(bo, A(.34, .30, .235), ss(.55, .95, ao) * ss(.45, .25, ridge(g * 1.3 + 7)) * .5)
    rw = mix(A(.115, .025, .026), A(.045, .011, .014), ss(.35, .65, b)); rw = mix(rw, A(.19, .10, .088), ss(.42, .22, ridge(q * 1.1)) * .4); gap = abdominals(p + (n2[:, None] - .5) * 1.6)[1]; fa_ = ridge(p * A(1.9, .16, 1.9) + n2[:, None] * .5); co = mix(A(.140, .030, .028), A(.070, .014, .016), ss(.45, .90, fa_)); co = mix(co, A(.205, .090, .072), ss(.45, .22, fa_) * .45); co = mix(co, A(.215, .150, .120), ss(.55, .08, gap) * .55); co = mix(co, A(.050, .012, .014), ss(.52, .72, fbm(p * .30 + 3)) * .45)
    o, r = s, .60 + .16 * c - .14 * raw - .08 * sac
    for i, col, ro in ((BONE, bo, .76), (RAW, rw, .38 + .2 * a), (CORE, co, .40), (NAIL, mix(A(.115, .085, .058), A(.040, .028, .022), ss(.4, .65, b)), .38)): k = (mat == i); o = np.where(k[:, None], col, o); r = np.where(k, ro + .1 * c, r)
    return o * (.84 + .32 * c)[:, None] * (.16 + .84 * ao)[:, None], r + (.97 - r) * ss(.42, .10, ao)
def extra(p): return body(p.astype(np.float32), False)[3:]

# ── 綁定 ──
def weights(P):
    ID = X.ID; n = len(P); Wt = np.zeros((n, len(ID))); x, y, z = P.T; m = np.stack([np.abs(x), y, z], -1); R = np.where(x < 0, 'R', 'L'); u1, u2 = un(J['foreL'] - J['armL']), un(J['handL'] - J['foreL'])
    def put(b, w):
        if b.endswith('L'): Wt[:, ID[b]] += w * (x >= 0); Wt[:, ID[b[:-1] + 'R']] += w * (x < 0)
        else: Wt[:, ID[b]] += w
    ta, tf, td = (m - J['armL']) @ u1, (m - J['foreL']) @ u2, (m - J['handL']) @ u2; da = np.minimum(ln(m - J['armL'] - np.clip(ta, 0, 60)[:, None] * u1), ln(m - J['foreL'] - np.clip(tf, 0, 99)[:, None] * u2)); aw = np.maximum(ss(-15, 17, ta) * ss(27, 17, da), m[:, 0] > 78); fw = ss(-7, 7, tf) * (m[:, 0] > 55); hw = ss(-5, 4, td) * (m[:, 0] > 80); tw = ss(6, 34, tf) * .85
    put('armL', aw * (1 - fw)); put('foreL', aw * fw * (1 - tw) * (1 - hw)); put('twistL', aw * fw * tw * (1 - hw)); lo, hi = 0, 0
    def near(Q, sel, keep, w):
        i = np.flatnonzero(w > 0); t = cKDTree(Q[sel]); d, j = t.query(m[i], 6); k = 1 / (d + .25) ** 2; j = np.flatnonzero(sel)[j]; V = np.zeros((len(i), len(ID)))
        for e in range(6):
            for c in range(4): np.add.at(V, (np.arange(len(i)), _I[j[:, e], c]), k[:, e] * _W[j[:, e], c])
        ok = np.array([keep(b) for b in sorted(ID, key=ID.get)]); V = V * ok; V[V.sum(1) < 1e-6, ID[sel_main]] = 1; V /= V.sum(1, keepdims=True); L = np.array([ID[b[:-1] + 'R'] if b.endswith('L') else ID[b] for b in sorted(ID, key=ID.get)]); s = x[i] < 0; Vr = np.zeros_like(V); [np.add(Vr[:, L[e]], V[:, e], out=Vr[:, L[e]]) for e in range(len(L))]; Wt[i] += np.where(s[:, None], Vr, V) * w[i, None]
    Q = hand(_B); sel_main = 'handL'; near(Q, (Q[:, 0] > 84) & (_B[:, 0] > .45), lambda b: b == 'handL' or b[0] == 'f' and b[1].isdigit() and b.endswith('L'), hw)
    rest = 1 - aw; f = ss(-6, 8, z); line = 106 + (.2 + .42 * f) * m[:, 0]; lw = ss(9, -9, y - line) * rest; kw = ss(8, -8, y - 67 - (z - 2) * .15); an = ss(20, 11, y - (z + 7) * .1); s = ss(-3, 3, x); th_ = lw * (1 - kw); Wt[:, ID['thighL']] += th_ * s; Wt[:, ID['thighR']] += th_ * (1 - s); put('shinL', lw * kw * (1 - an)); Q = foot(_B); sel_main = 'footL'; near(Q, (Q[:, 1] < 40) & (Q[:, 0] > 0), lambda b: b in ('footL', 'toeL'), lw * kw * an)
    rest = rest * 1. - lw; c = .55 * ss(13, 34, m[:, 0]) * ss(160, 180, y); put('clavL', rest * c); rest = rest * (1 - c); g = [ss(-7, 7, y - q) for q in (127, 144, 163)]; put('hips', rest * (1 - g[0])); put('spine1', rest * g[0] * (1 - g[1])); put('spine2', rest * g[1] * (1 - g[2])); put('chest', rest * g[2])
    hn, q = head_near(P.astype(np.float32)); h = ss(-11, -3.5, q[:, 2] + ss(-4, 3, q[:, 1]) * 2) * ss(-15, -7.5, q[:, 1]) * ss(9, 2, hn); Wt = Wt * (1 - h)[:, None]; Wt[:, ID['head']] += h; return Wt
def bind(P):
    """骨板整片跟著根部的皮肉，不被關節拉彎"""
    W = weights(P); d, mt = (np.concatenate(q) for q in zip(*[fieldk(P[i:i + 60000])[:2] for i in range(0, len(P), 60000)])); c = weights(np.array([q.c for q in PL])); best = np.full(len(P), 9.); who = np.full(len(P), -1); b0 = np.zeros(len(P))
    for i, q in enumerate(PL): r = ln(P - q.c) / q.R; k = (r < .8) & (r < best); best[k] = r[k]; who[k] = i
    k = (mt == BONE) & (who >= 0); W[k] = W[k] * .35 + c[who[k]] * .65; W /= W.sum(1, keepdims=True)
    # 相鄰骨片之間平滑過渡，舉臂時不會扯開
    i = np.flatnonzero((cKDTree(P[k]).query(P)[0] < 6) | (ln((np.abs(P) * A(1, 1, 0) + P * A(0, 0, 1) - A(43, 184, -4)) / A(24, 30, 32)) < 1)); i = i[np.abs(P[i, 0]) < 84]; t, j = cKDTree(P).query(P[i], 24); g = np.exp(-(t / 3.5) ** 2); g /= g.sum(1, keepdims=True)
    for _ in range(14): W[i] = np.einsum('ij,ijk->ik', g, W[j])
    return W
def dense(P):
    """手與胸腹、骨甲多分一些面"""
    m = np.abs(P[:, 0]); k = 1 + .75 * ss(88, 96, m); c = np.stack([np.sign(P[:, 0]) * 99, 0 * m + 124, 0 * m + 7], 1); Q = np.where((m > 80)[:, None], c + (P - c) * k[:, None], P); f = ss(12, 6, P[:, 1]); return Q + (Q - A(0, 10, 0)) * A(0, .0, 0) * f[:, None]
VIEWS = [((0, 122, 0), 128, a, 0) for a in (0, -90, 180, 35)]
def use(k):
    if K.POOL is not None: K.POOL.close(); K.POOL = None
    K.field, K.paint = HEAD if k == 'head' else (fieldk, paint)
def main(size, only=()):
    I = json.load(open(ROOT + '/tools/orig/tyrant.json')); parts, out, C = {}, b'', os.environ.get('CACHE', '/tmp')
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    for name in ('skin', 'head'):
        f = f'{C}/typ_{name}.npz'; tag = {'skin': 'body'}.get(name, name)
        if not os.path.exists(f) or not only or tag in only:
            use(tag)
            if name == 'head': K.look.__defaults__ = (((.25, .35), (.7, .35), (1.6, .30)),); P, N, U, F, W = T.head()
            else:
                K.look.__defaults__ = (((1.2, .25), (3.5, .35), (9., .35)),); P, F = X.mesh((-134, -1, -52), (134, 252, 52), .9, 50000, dense, True); v, F, U = K.unwrap(dense(P), F, size); P = P[v]; N = K.normal(P.astype(np.float32), .35, False); print('頂點', len(P), flush=True); W = bind(P)
                for im, s, q in zip(K.textures(P, F, U, N, size, .10), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/tyrant_{s}.webp', quality=q, method=6)
            np.savez(f, P=P, N=N, U=U, F=F, W=W)
        q = np.load(f); P, N, U, F = (q[k] for k in 'PNUF'); x = P / 100; b, w = X.quant(q['W']); lo, hi = x.min(0), x.max(0); assert len(P) < 65536
        parts[name] = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    kids = dict(hips='spine1', spine1='spine2', spine2='chest', chest='clavL', clavL='armL', armL='foreL', foreL='twistL', twistL='handL', handL='f31L', thighL='shinL', shinL='footL', footL='toeL')
    for b, i in X.ID.items():
        l = b[:-1] + 'L' if b.endswith('R') else b
        if l not in J: continue
        e = TIP[l] if l in TIP else J[kids[l]]; s = A(-1, 1, 1) if b.endswith('R') else A(1, 1, 1); I['rest'][i] = [round(float(v) / 100, 5) for v in J[l] * s]; I['tip'][i] = [round(float(v) / 100, 5) for v in e * s]
    for b, q, e in (('neck', (0, 1.97, .09), (0, 2.02, .20)), ('head', (0, 2.02, .20), (0, 2.30, .20)), ('jaw', (0, 2.037, .258), (0, 2.05, .271)), ('eyeL', (.0474, 2.061, .40), (.085, 2.093, .53)), ('eyeR', (-.0474, 2.061, .40), (-.085, 2.093, .53))): I['rest'][X.ID[b]], I['tip'][X.ID[b]] = list(q), list(e) # 頭縮小後的位置
    for u in ('raw', 'pack'): I.pop(u, None)
    I['parts'] = parts; open(ROOT + '/src/assets/ext/tyrant.bin', 'wb').write(out); json.dump(I, open(ROOT + '/src/assets/ext/tyrant.json', 'w'))
if __name__ == '__main__':
    grids()
    if sys.argv[1:2] == ['--bind']: use('body'); f = os.environ.get('CACHE', '/tmp') + '/typ_skin.npz'; q = dict(np.load(f)); q['W'] = bind(q['P']); np.savez(f, **q); main(0, ('none',))
    elif sys.argv[1:2] == ['--preview']: use('body'); K.look.__defaults__ = (((1.2, .25), (3.5, .35), (9., .35)),); X.render(sys.argv[2], VIEWS, 440, 520, .10)
    else: main(int(sys.argv[1]) if len(sys.argv) > 1 else 2048, sys.argv[2:])
