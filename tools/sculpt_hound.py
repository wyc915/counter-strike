"""雕塑殭屍犬 → src/assets/ext/hound.bin/.json、tools/tex/hound_{a,n,r}.webp

用法：python3 tools/sculpt_hound.py [貼圖邊長]（只看造型：--preview <圖檔> [body|head|side|rear]；只重算綁定：--bind）；之後依序執行 node tools/pack_ext.mjs hound、node tools/bake_maps.mjs hound
頭骨、肋籠、肩胛到腳掌的肌束與四肢骨節以距離場描述，外面包一層皮；剝皮處把皮切開，露出底下的肌束與肋骨。
牙齒、爪子與口水絲另外做成細網格再併入。共用 tools/sculpt_crawler.py、sculpt_axeman.py 的函式。單位為公分，腳底為 y=0，+z 為頭的方向，+x 為左側。
"""
import json, multiprocessing as mp, os, sys
import numpy as np
from scipy.spatial import cKDTree
import sculpt_crawler as K, sculpt_axeman as X
from sculpt_crawler import A, ROOT, ell, fbm, ln, ridge, rot, smax, smin, ss, vn

mix, un, CACHE, TAILS = X.mix, lambda v: np.asarray(v, float) / np.linalg.norm(v), os.environ.get('CACHE', '/tmp'), ['tail1', 'tail2', 'tail3', 'tail4', 'tail5']
def cap(p, a, b, r0, r1=None): return K.cap(p, a, b, r0, r1).astype(np.float32)
# ── 骨架（左半；名稱與其他怪物共用） ──
HS = 1.07 # 頭的大小
HO, HR, OPEN = A(0, 74.1, 42.), rot(.13, 0, 0), .46 # 頭的原點與低頭角度、雕塑時張嘴的角度
TMJ = A(0, -.6, -1.); world = lambda q: np.asarray(q, float) @ HR.T * HS + HO
J = dict(hips=(0, 54, -27), spine1=(0, 55.5, -15), spine2=(0, 56, -2), chest=(0, 55, 10), neck=(0, 57, 22), head=(0, 72.6, 36.8), clavL=(5.6, 58.5, 11.5), armL=(8.8, 46, 18.6), foreL=(9., 33, 9.2), handL=(8.9, 13, 11.4), f31L=(9.1, 4.6, 14.6), thighL=(7.6, 48, -26.5), shinL=(8.8, 33.4, -17.2), footL=(8.6, 14.6, -34.4), toeL=(8.8, 4.6, -31.4),
         tail1=(0, 56.5, -36), tail2=(0, 53, -44.5), tail3=(0, 46, -52), tail4=(0, 37.5, -58), tail5=(0, 28.5, -63)); J = {k: A(*v).astype(float) for k, v in J.items()}
J['jaw'], J['eyeL'], J['twistL'] = world(TMJ), world((3.05, 2.75, 4.7)), (J['foreL'] + J['handL']) / 2; TAILTIP = A(0, 19.5, -68.5)
KIDS = dict(hips='spine1', spine1='spine2', spine2='chest', chest='neck', neck='head', clavL='armL', armL='foreL', foreL='twistL', twistL='handL', handL='f31L', thighL='shinL', shinL='footL', footL='toeL', tail1='tail2', tail2='tail3', tail3='tail4', tail4='tail5')

# ── 肌束：(起點, 中點, 止點, 粗細) ──
rng = np.random.default_rng(4); M = []
def mus(a, b, c, r, bone=0): a, b, c = (A(*v).astype(float) for v in (a, b, c)); M.append((a, 2 * b - (a + c) / 2, c, r, bone))
def fan(a0, a1, b0, b1, c0, c1, n, r):
    for t in np.linspace(0, 1, n): j = lambda q, w: A(*q) * (1 - t) + A(*w) * t + rng.uniform(-.3, .3, 3); mus(j(a0, a1), j(b0, b1), j(c0, c1), [v * rng.uniform(.88, 1.12) for v in r])
mus((4.3, 71, 38), (6.9, 62, 31), (8.4, 48, 22.5), (1.6, 2.2, 1.7)); mus((3.6, 67, 39.5), (4.0, 57.5, 31), (2.0, 45.5, 24.5), (1.4, 1.9, 1.5)); mus((2.6, 75.5, 34), (5.0, 69, 26.5), (4.4, 62, 16), (1.8, 2.7, 1.9)); mus((4.6, 72.5, 36), (6.6, 63.5, 26.5), (8.0, 54, 18.5), (1.3, 1.6, 1.3)); mus((.9, 65.5, 40), (1.2, 57, 32.5), (.9, 47, 26), (1.1, 1.4, 1.1)) # 頸
mus((5.2, 61, 14.5), (8.0, 54.5, 19), (8.9, 46.5, 21.3), (1.3, 2.2, 1.5)); mus((5.4, 60.8, 8), (8.4, 54.5, 13.4), (9.6, 46.5, 18), (1.5, 2.3, 1.2)); mus((7.9, 57, 11.4), (10.1, 50.4, 14), (10.4, 42.5, 16), (.9, 1.7, .9)) # 肩胛
mus((5.9, 57.5, 5), (9.2, 47.5, 5.2), (9.1, 35.6, 6.6), (1.7, 3.2, 1.3)); mus((8.9, 47.5, 15), (11., 42.5, 11), (9.7, 35.6, 7.4), (1.3, 2.3, 1.2)); mus((8.4, 46, 10), (10.3, 41.5, 7.4), (9.2, 35.2, 6.4), (1.2, 2.0, 1.1)) # 肱三頭
mus((8.6, 46, 21.5), (9.4, 40, 18.2), (8.6, 32, 11.6), (1.4, 2.0, 1.1)); fan((1.2, 47, 25.4), (1.4, 40, 24), (4.6, 42.5, 24), (4.6, 38.2, 20.5), (8.6, 41, 18.6), (8., 37.2, 14.5), 3, (1.5, 2.1, 1.3)); fan((1.6, 37, 19), (1.8, 34.6, 9), (3.2, 35.4, 6), (3.6, 35.2, 0), (3.2, 38.4, -10), (4.4, 40., -11), 2, (1.4, 2.0, 1.2)) # 二頭、胸肌
fan((2.8, 60, -13), (3.4, 59.6, 1), (8.4, 53, -5), (8.0, 54.5, 3), (8.6, 43.5, 6), (8.4, 47, 8), 3, (1., 1.7, 1.3)); fan((7.4, 46, 3), (6.8, 44.5, -7), (7.2, 42.5, 0), (6.4, 42, -10), (5.2, 39, -5), (4.6, 41.5, -15), 3, (.8, 1.35, .9)) # 背闊、鋸肌
fan((5.6, 53, -10), (5.6, 54, -18), (6.0, 47.6, -13), (5.7, 50, -19), (4.0, 43.5, -18), (4.4, 47, -22), 3, (1., 1.7, 1.1)); mus((2.1, 61, 8), (2.7, 60, -8), (2.6, 58.8, -26), (1.3, 1.8, 1.5)) # 腹斜、背最長
mus((9.4, 34.6, 11), (10.3, 28, 12.7), (9.2, 15, 13.), (1.1, 1.75, .6)); mus((10.1, 34, 8.8), (10.8, 27.4, 9.8), (9.9, 14, 11.6), (1., 1.45, .55)); mus((9.6, 35, 6.2), (9.7, 27.6, 6.7), (9.2, 14.4, 9.3), (1.1, 1.65, .7)); mus((7.6, 33, 9.4), (7.4, 27, 9.8), (8.1, 14.2, 11), (1.1, 1.6, .6)) # 前臂
mus((3.2, 58, -23), (7.4, 55, -26), (8.8, 47.5, -26.5), (1.9, 3., 1.9)); mus((2.6, 57, -31), (6.6, 53.5, -32), (8.6, 47, -29), (1.8, 2.8, 1.8)); mus((6., 55.6, -18), (8.7, 50.4, -18.6), (9.8, 42, -18), (1.4, 2.0, 1.2)) # 臀
mus((5.8, 53.5, -34), (10.4, 45, -29), (10.1, 33.6, -19), (1.8, 3.3, 1.5)); mus((5.6, 50.5, -36.2), (10.1, 40.5, -31), (9.8, 27.5, -24), (1.7, 2.8, 1.)); mus((4.2, 50, -37), (7.6, 40, -35), (7.7, 27.5, -26.5), (1.7, 2.5, .9)); mus((3., 48, -34), (5.4, 40.5, -31), (6.7, 31, -22.5), (1.8, 2.5, 1.2)) # 膕旁
mus((8.4, 48.5, -23), (10.5, 42.4, -20), (9.5, 34.4, -15), (1.7, 3.0, 1.5)); mus((6.9, 50, -20), (8.5, 42.6, -15.5), (8.7, 35, -14), (1.6, 2.5, 1.3)); mus((5.8, 53, -18.5), (6.2, 44, -13.6), (7.2, 33.6, -14.8), (1.1, 1.4, .9)); mus((4., 46, -25), (6.2, 40, -22), (7.4, 33, -18), (1.6, 2.4, 1.3)) # 股四頭、縫匠、內收
mus((8.7, 33.4, -20.6), (9.5, 27.6, -25.6), (8.65, 17.4, -35.4), (1.6, 2.35, .75)); mus((9.4, 31.6, -16.6), (9.8, 25.6, -21.4), (8.9, 14.6, -32), (1.2, 1.7, .6)); mus((7.7, 31, -19.4), (7.6, 24.6, -25.4), (8.1, 15.6, -33.6), (1.2, 1.6, .65)); mus((10., 30.6, -19), (10.3, 24.4, -24.4), (9.5, 14.8, -33.2), (.9, 1.1, .5)) # 小腿
def face(*v): *k, r = v; mus(*(world(q) for q in k), r)
for z in (-3.4, -1., 1.4): face((1., 5.3, z - .6), (3.3, 3.8, z * .8), (4.0, .8, 1.2 + z * .3), (.9, 1.35, .7)) # 顳肌
for i, z in enumerate((3.4, 1.6, -.2)): face((4.5 - .1 * i, .4, z), (5.1, -2.2, z - .5), (3.8, -5.0 - .4 * i, z * .7 - .6), (.65, 1.25, .75)) # 咬肌
face((1.7, 2.7, 5.8), (2.5, 1.3, 8.2), (2.2, -.6, 10.2), (.4, .7, .4)); face((2.0, 1.9, 8.6), (2.45, .3, 7.2), (3.5, -1.8, 5.2), (.4, .6, .5)); face((3.2, .9, 6.0), (3.9, -1.2, 4.9), (3.5, -4.6, 4.6), (.4, .65, .4)); face((1.0, 5.0, 4.4), (2.7, 5.1, 3.2), (4.2, 3.4, 2.4), (.4, .7, .4)) # 提唇肌、頰肌、眼輪
def bez(a, b, c, n=6): t = np.linspace(0, 1, n + 1)[:, None]; return (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c
MUS = [(Q, r, (Q.min(0) - r.max()).astype(np.float32), (Q.max(0) + r.max()).astype(np.float32)) for Q, r in ((bez(a, b, c), np.interp(np.linspace(0, 1, 7), (0, .5, 1), r)) for a, b, c, r, _ in M)]
def muscles(m, d, s):
    """疊上肌束：d 為剝皮後的肉、s 為包著皮的外形；另回傳纖維座標、兩端肌腱的程度"""
    U = m * A(1, .1, 1); ten = np.zeros_like(d); near = np.full_like(d, 9.); lim = (np.maximum(s, 0) + 3.2) ** 2
    for k0, (Q, r, lo, hi) in enumerate(MUS):
        o = np.maximum(np.maximum(lo - m, m - hi), 0); i = np.flatnonzero((o * o).sum(-1) < lim)
        if not len(i): continue
        q = m[i]; e = np.full(len(i), 9e3, np.float32); l = 0.; tot = sum(float(ln(b - a)) for a, b in zip(Q, Q[1:])); G, C, T = [], [], []
        for a, b, x, y in zip(Q, Q[1:], r, r[1:]): v = b - a; h = np.clip(((q - a) @ v) / (v @ v), 0, 1); c = q - a - h[..., None] * v; g = ln(c) - x - (y - x) * h; e = np.minimum(e, g); L = float(ln(v)); G.append(g); C.append(c + k0 * 17.3 + ((l + h * L) * .10)[:, None]); T.append((l + h * L) / tot); l += L
        o = [np.exp((e - g) / .5) for g in G]; w = sum(o); u = (sum(a[:, None] * c for a, c in zip(o, C)) / w[:, None]).astype(np.float32); t = sum(a * c for a, c in zip(o, T)) / w
        j = e < near[i]; near[i[j]] = e[j]; U[i[j]] = u[j]; ten[i[j]] = (ss(.74, .98, t) + ss(.16, 0, t))[j]; d[i] = smin(d[i], e, .85); s[i] = smin(s[i], e, 2.5)
    return d, s, U, ten, ss(1.4, .1, near)

# ── 軀幹、四肢骨節 ──
def cage(m): return ell(m / A(1, 1, 1) * np.stack([1 / (.60 + .40 * ss(33, 50, m[:, 1])), 0 * m[:, 0] + 1, 0 * m[:, 0] + 1], -1), (0, 47.4, 6.5), (8.3, 12.9, 19.5)) * .85
def trunk(m):
    d = cage(m); d = smin(d, K.cap(m * A(.92, 1, 1), (0, 53.2, -6), (0, 53, -25), 6.2, 5.6), 4.); d = smin(d, ell(m, (0, 48.6, -10), (5.4, 7.2, 13)), 3.); d = smin(d, ell(m, (0, 52, -28.5), (6.2, 6.6, 8.8)), 3.); d = smin(d, cap(m, (0, 57.4, 14), (3.4, 57, 11.5), 4., 3.4), 3.) # 肋籠、腰、腹、骨盆、鬐甲
    d = smin(d, K.cap(m * A(1.14, 1, 1), (0, 53, 17), (0, 71, 36), 9.4, 6.0), 4.5); return d
SPINE = [A(0, y, z) for y, z in zip(np.interp(np.linspace(16, -34, 14), [-34, -20, 0, 10, 16], [58.0, 59.6, 60.6, 62., 62.2]), np.linspace(16, -34, 14))]
def limbs(m):
    d = np.minimum(cap(m, J['foreL'], J['handL'], 2.35, 1.65), cap(m, J['shinL'], J['footL'], 2.3, 1.4)); d = smin(d, cap(m, J['armL'], J['foreL'], 2.8, 2.4), 1.); d = smin(d, cap(m, J['thighL'], J['shinL'], 4.2, 3.0), 1.); x, y, z = m.T
    for c, r in (((9.1, 35.6, 5.7), 1.35), ((8.9, 33.2, 9.2), 2.35), ((8.7, 34.6, -14.4), 1.75), ((8.8, 32.6, -17.), 2.5), ((8.6, 17.4, -35.7), .95), ((8.6, 14.6, -34), 1.85), ((8.9, 13.2, 11.4), 1.95), ((8.9, 13.6, 9.2), .95), ((9.7, 46.4, 20), 1.6)): d = smin(d, K.ball(m, c, r), 1.) # 肘、膝、跟、腕
    return d
TOES = [(-3.05, -.2, -.35), (-1.12, 1.5, .02), (1.12, 1.5, -.02), (3.05, -.2, .35)]
def paw(m, a, b, w0, fwd):
    """掌骨、四趾與肉墊；a 為腕或跗，b 為趾根"""
    x0 = b[0]; d = smin(cap(m, a + A(-.75, -.6, 0), b + A(-.9, .2, -.7), w0, 1.5), cap(m, a + A(.75, -.6, 0), b + A(.9, .2, -.7), w0, 1.5), .7)
    for x, f, s in TOES: k = b + A(x * .92, .1, f * .8); e = b + A(x * 1.18, -2.0, 3.1 + f); n = (k + e) / 2 + A(0, 1.0, .35); t = smin(cap(m, b + A(x * .55, .2, -1.6), k, .85, .98), smin(cap(m, k, n, .98, 1.02), cap(m, n, e, 1.02, 1.0), .4), .5); d = smin(d, t, .16)
    d = smin(d, ell(m, tuple(b + A(0, -3.0, .2)), (2.3, 1.4, 2.0)), .5); return d
PF, PH = (J['handL'], J['f31L'], 1.35, 1), (J['footL'] + A(0, -1, 0), J['toeL'], 1.2, 1)
CLAWS = [(b + A(x * 1.2, -1.75, 4.0 + f), b + A(x * 1.24, -2.0, 4.9 + f), b + A(x * 1.27, -3.3, 5.6 + f), .54) for b in (J['f31L'], J['toeL']) for x, f, s in TOES] + [(A(7.15, 9.6, 12.2), A(6.5, 9.1, 13.2), A(6.5, 7.7, 13.6), .36)]
TAIL = [J[b] for b in TAILS] + [TAILTIP]; TR = [2.3, 1.75, 1.45, 1.1, .8, .34]
def tail(p):
    d = np.full(len(p), 99., np.float32); T = d * 0; at = 0.
    for a, b, r, s in zip(TAIL, TAIL[1:], TR, TR[1:]): v = b - a; L = ln(v); h = np.clip(((p - a) @ v) / (v @ v), 0, 1); e = ln(p - a - h[:, None] * v) - r - (s - r) * h; k = e < d; T = np.where(k, at + h * L, T); d = smin(d, e, .8); at += L
    return d, T / at

# ── 頭（頭部座標：z 朝鼻尖、y 朝上） ──
JR = rot(OPEN, 0, 0); JH = rot(OPEN * .5, 0, 0); jl = lambda q: (q - TMJ) @ JR + TMJ; jw = lambda q: (np.asarray(q, float) - TMJ) @ JR.T + TMJ
EY = A(3.05, 2.75, 4.7)
def head(q, n2):
    m = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1); x, y, z = m.T
    d = ell(m, (0, 1.5, -1.2), (4.5, 4.6, 5.8)); d = smin(d, ell(m, (2.5, 2.4, -.9), (2.3, 3.4, 4.2)), 1.); d = smin(d, cap(m, (0, 5.3, .5), (0, 4.5, -6), .8, .9), 1.); d = smin(d, cap(m, (3.8, 1.0, 3.8), (4.8, .4, .6), .7, .75), 1.5); d = smin(d, cap(m, (4.8, .4, .6), (4.1, .3, -2.6), .75, .7), 1.5); d = smin(d, cap(m, (1.1, 3.9, 4.0), (3.6, 4.0, 3.3), 1.0, .85), 1.4)
    mz = cap(m, (1.1, .8, 4.2), (.95, .5, 12.7), 2.45, 1.85); mz = smin(mz, cap(m, (0, 2.5, 4.6), (0, 1.75, 13.2), .95, .85), .8); mz = smin(mz, cap(m, (2.45, -.7, 5.2), (1.9, -.95, 12.4), 1.3, 1.15), .7); d = smin(d, mz, 1.1); d = smax(d, -ell(m, (3.7, 1.6, 7.0), (1.3, 1.2, 2.2)), .9) # 吻部、上唇
    d = smin(d, ell(m, (0, 1.05, 14.1), (1.75, 1.35, 1.25)), .35); pal = K.cap(m * A(.8, 1, 1), (0, -2.35, 1.5), (0, -2.1, 13.0), 1.45, 1.05); d = smax(d, -pal, .25) # 鼻頭、上顎
    h = (q - TMJ) @ JH + TMJ; mh = np.stack([np.abs(h[:, 0]), h[:, 1], h[:, 2]], -1); d = smin(d, ell(mh, (3.7, -1.9, .9), (1.55, 3.5, 3.2)), .9) # 咬肌
    j = jl(q); mj = np.stack([np.abs(j[:, 0]), j[:, 1], j[:, 2]], -1); w = smin(cap(mj, (3.5, -2.7, .4), (1.45, -3.0, 12.2), 1.15, .92), ell(mj, (0, -3.1, 12.7), (1.75, 1.0, 1.4)), .8); w = smin(w, cap(mj, (3.6, -.8, -1.2), (3.5, -2.8, .8), 1.2, 1.2), .8); w = smin(w, ell(mj, (0, -3.7, 6.), (2.5, .75, 6.4)), .8); w = smin(w, cap(mj, (0, -4.0, 3), (0, -5.4, -3.6), 2.4, 3.2), 1.)
    d2 = smin(d, w, .5); mem = np.maximum(np.maximum(ell(mh, (2.9, -1.9, 3.6), (.75, 4.0, 2.4)), z - 5.4), -9) ; d2 = smin(d2, mem, .7) # 嘴角的皮膜
    jy = j[:, 1] + .5 * ss(4, 12, j[:, 2]) - .5 * np.sin(np.clip(j[:, 2], 3, 13) * .55); tg = ell(np.stack([j[:, 0] - .3 * ss(8, 13, j[:, 2]), jy, j[:, 2]], -1), (0, -2.35, 7.6), (1.45, .50, 6.)) + .10 * np.exp(-(j[:, 0] / .22) ** 2); return d2, d, w, tg, j
EARP = [A(3.2, 4.4), A(4.8, 5.0), A(6.3, 4.6), A(7.6, 3.2), A(8.4, 1.1), A(8.8, -1.4), A(8.6, -4.0)]
def ears(q, n2):
    m = np.abs(q[:, 0]); y, z = q[:, 1], q[:, 2]; u = np.stack([m + .10 * np.minimum((z - .2) ** 2, 9) * ss(4.5, 1.5, y) + .35 * np.sin(z * 1.1 + y * .5) * ss(5, 2, y), y], -1); d = np.full(len(q), 99., np.float32); T = d * 0; at = 0.
    for a, b in zip(EARP, EARP[1:]): v = b - a; L = ln(v); h = np.clip(((u - a) @ v) / (v @ v), 0, 1); e = ln(u - a - h[:, None] * v); k = e < d; T = np.where(k, at + h * L, T); d = smin(d, e, .25); at += L
    t = T / at; zc = np.interp(t, [0, .3, 1], [-2.2, -1.3, 1.3]); W = np.interp(t, [0, .15, .35, .55, .72, .86, .95, 1], [1.2, 1.9, 2.5, 2.65, 2.3, 1.6, .8, .1]) - .5 * n2 - (q[:, 0] > 0) * 1.3 * ss(.5, .75, vn(np.stack([y * .9, z * .9 + 3, 0 * y], -1))) * (t > .45); return smax(d - .40 + .14 * t, (np.abs(z - zc) - W) * .8, .5), t
# 牙齒：(根, 尖, 根部半徑 x、z, 上下)；大小、歪斜與缺牙不規則
def _teeth():
    r = np.random.default_rng(21); o = []
    for s in (-1, 1):
        for up in (1, 0):
            T = [(1.62, 12.5, 2.7, .50, .60)] + [(x, z, l, .24, .22) for x, z, l in ((.32, 14.05, .75), (.88, 13.85, .85), (1.32, 13.35, 1.0))] + [(x, z, l, .27, w) for x, z, l, w in ((1.95, 10.6, .75, .42), (2.15, 9.1, 1.0, .55), (2.4, 7.5, 1.25, .70), (2.65, 5.7, 1.5, .85))] if up else [(1.28, 12.9, 2.35, .46, .54)] + [(x, z, l, .20, .20) for x, z, l in ((.28, 13.6, .6), (.72, 13.5, .7))] + [(x, z, l, .25, w) for x, z, l, w in ((1.62, 10.8, .6, .38), (1.85, 9.3, .85, .5), (2.1, 7.7, 1.05, .62), (2.4, 5.9, 1.3, .85))]
            for i, (x, z, l, a, b) in enumerate(T):
                if i and r.random() < .16: continue
                if s < 0 and up and i == 0: l *= .74 # 右上犬齒斷過
                l *= r.uniform(.68, .98); y0 = -.95 if up else -2.35; sg = -1 if up else 1; p0 = A(s * x, y0, z); tip = p0 + A(s * (.30 if i else .42) + r.uniform(-.14, .14), sg * (l + .5), (-.55 if i == 0 else 0) + r.uniform(-.2, .2)); mid = (p0 + tip) / 2 + A(s * .12, 0, .34 if i == 0 else 0); f = (lambda v: v) if up else jw; o.append((world(f(p0)), world(f(mid)), world(f(tip)), a, b, i == 0))
    return o
TEETH = _teeth(); side = lambda q, s: A(q[0] * s, q[1], q[2])
SPIT = [(world(jw((1.75, -2.6, 11.6))), 5.2, .10, .4), (world(jw((-1.2, -3.3, 13.4))), 3.4, .085, -.3), (world(jw((2.5, -2.7, 7.6))), 2.6, .08, .2)]
STR = [(world((1.9, -1.3, 10.4)), world(jw((1.8, -2.2, 10.9))), .07), (world((-2.3, -1.2, 7.6)), world(jw((-2.1, -2.2, 7.9))), .08), (world((2.6, -1.2, 6.4)), world(jw((2.5, -2.2, 6.6))), .09)]
def horn(p, a, b, c, r, rz=None, n=5):
    """彎曲漸尖的錐；回傳距離"""
    Q = bez(a, 2 * b - (a + c) / 2, c, n); R = np.linspace(1, .12, n + 1) ** .8 * r; d = np.full(len(p), 99., np.float32); k = 1. if rz is None else r / rz; S = A(1, 1, k)
    for u, v, s, t in zip(Q, Q[1:], R, R[1:]): d = np.minimum(d, K.cap(p * S, u * S, v * S, s, t))
    return d
FINE = False # 牙、爪、口水另做網格，取網格時不算

SKIN, RAW, BONE, TOOTH, GUM, EYE, VOID, NOSE, CLAW, SPITM, TONGUE, PAD = range(12)
# 剝皮的範圍：(兩端, 半徑, 哪一側)；1 左 -1 右 0 兩側
WOUND = [((7.5, 64.5, 31), (8.4, 55.5, 23.5), 4.6, 1), ((10., 52, 15.5), (10.6, 41, 11.), 5.9, 1), ((9.4, 49.5, -2), (7.4, 44.5, -10), 5.2, 1), ((9.2, 52, 3), (9.2, 47, 0), 2.4, 1), ((11.2, 31.5, 11), (10.6, 18, 12), 2.1, 1), ((9, 47.5, -34), (11, 36, -26), 5.2, 1), ((10.6, 32, -24), (9.6, 20.5, -31.5), 2.3, 1), ((8.8, 43, 24), (4.6, 47, 26.5), 2.4, 1),
         ((10.9, 30.5, 11.2), (10.1, 21, 12.4), 1.35, -1), ((11.4, 43, -27), (10.6, 34, -20.5), 2.3, -1), ((9.4, 47, 2), (8.8, 44, -2.5), 2.6, -1), ((6.5, 64, 30), (7.9, 58, 26), 2.0, -1), ((9.4, 25, -24.5), (9.2, 19, -32), 1.1, -1), ((3.2, 61.5, 3), (4.4, 60, -3), 1.5, 1), ((7.2, 56, -27), (8., 53, -30), 1.6, -1)]
FACE = [((4.2, 3.2, 3.2), (3.4, 4.0, 4.4)), ((4.4, -1.6, 2.6), (2.6, 4.6, 4.0)), ((2.6, .2, 7.6), (1.5, 1.6, 2.8)), ((2.0, 5.4, 2.4), (2.4, 2.0, 2.6))]
def wound(p, q, n1, n2):
    """到剝皮邊緣的距離（公分，負為剝開）；邊緣參差"""
    w = np.full(len(p), 9., np.float32)
    for a, b, r, s in WOUND: a, b = (A(v[0] * s, v[1], v[2]) for v in (a, b)); w = smin(w, cap(p, a, b, r), .9)
    f = np.full(len(p), 9., np.float32)
    for c, r in FACE: f = smin(f, ell(q, c, r), .7)
    w = np.minimum(w, f); t = tail(p)[1]; w = np.minimum(w, np.where((p[:, 2] < -48), (.70 - t) * 30, 9.))
    sp = (.755 - fbm(p * .17 + 41, 3)) * 34; w = np.minimum(w, np.where(p[:, 1] > 20, sp, 9.)) # 零星潰瘍
    return w + (n2 - .5) * 1.7 + (n1 - .5) * 3.4 + (vn(p * 1.9 + 7) - .5) * .5
def flow(p, q):
    """毛流方向：臉往後、身體往後下、四肢往下"""
    m = np.abs(p[:, 0]); leg = ss(44, 34, p[:, 1]) * ss(3, 6, m); hd = ss(-7, -2, q[:, 2]) * ss(-9, -5, q[:, 1]); f = np.stack([np.sign(p[:, 0]) * .15, -.35 - 1.6 * leg - .35 * ss(3, 9, m), -1. + .9 * leg], -1); f = f * (1 - hd)[:, None] + (A(0, .10, -1.) @ HR.T) * hd[:, None]; t = p[:, 2] < -38; f[t] = A(0, -.75, -.65); return (f / ln(f)[:, None]).astype(np.float32)
def fur(p, f, k, L=.85, seed=0.):
    """沿毛流拉長的雜訊"""
    return sum(vn(p * k + f * (t * L * k) + seed) for t in (-1, -.5, 0, .5, 1)) / 5
def body(p, fine):
    n1, n2 = fbm(p * .12 + 3, 3), fbm(p * .5 + 9, 3); m = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], -1); x, y, z = m.T; n = len(p); q = ((p - HO) @ HR / HS).astype(np.float32)
    tor = trunk(m); lm = limbs(m); d = smin(tor, lm, 1.2); s = d.copy(); d, s, U, ten, mk = muscles(m, d, s); sp = np.full(n, 9., np.float32)
    for a, b in zip(SPINE, SPINE[1:]): sp = np.minimum(sp, cap(m, a, a + A(0, .5, -.5), .85)); s = smin(s, cap(m, a, b, .75), 1.2)
    s = smin(s, sp, 1.); i = np.flatnonzero(y < 17); f = np.full(n, 9., np.float32)
    if len(i): f[i] = np.minimum(paw(m[i], *PF), paw(m[i], *PH))
    s = smin(s, f, .6); d = smin(d, f + .15, .9); td, tt = tail(p); td = td + .16 * np.cos(tt * 78) * ss(.35, .75, tt); s = smin(s, td, 2.); d = smin(d, td + .12, 1.6)
    # 肋骨
    zr = (z + 14 - (60 - y) * .20) / 3.7; ri = np.clip(np.round(zr), 0, 8); rz = (zr - ri) * 3.7; cg = cage(m); on = ss(60, 57, y) * ss(36.5, 39.5, y + .10 * z); rz = rz + (n2 - .5) * 1.3 + .35 * np.sin(ri * 5.1); rib = np.sqrt((rz * .92) ** 2 + (cg - .1) ** 2) - .80 - .22 * np.sin(ri * 2.3 + y * .2) + 3 * (1 - on); s = s - .34 * np.exp(-(rz / .85) ** 2) * on * ss(4, 1.5, tor) * ss(8, 5, z)
    s = s - .32 * (.25 + .75 * ss(5, 15, y)) - (n1 - .5) * .7 * ss(16, 30, y) - (n2 - .5) * .22; w = wound(p, q, n1, n2); hollow = (p[:, 0] > 0) * ss(2., -1.6, cap(p, (9.2, 50, -1.5), (7.2, 45, -11), 4.8) + (n2 - .5) * 1.6) + (p[:, 0] < 0) * ss(1.4, -1.0, cap(p, (-9.2, 47, 1), (-8.6, 45, -2), 1.6) + (n2 - .5) * 1.2) # 肉已剝落、露出肋骨的地方
    d = np.where(hollow > 0, d + (np.maximum(d, cg + .65) - d) * hollow, d)
    # 頭
    hi = np.flatnonzero((q[:, 2] > -13) & (y > 55)); tg = np.full(n, 9., np.float32); hd = tg.copy(); ear = tg.copy(); up = tg.copy(); lowj = tg.copy(); et = np.zeros(n); jq = q.copy()
    if len(hi):
        a, b, c, t, j = head(q[hi], n2[hi]); hd[hi] = a; up[hi] = b; lowj[hi] = c; tg[hi] = t; jq[hi] = j; e, et[hi] = ears(q[hi], n2[hi] - .5); ear[hi] = e; s[hi] = smin(s[hi], a - .02 - (n2[hi] - .5) * .2, 1.6); d[hi] = smin(d[hi], a + .28, 1.2)
        mq = np.stack([np.abs(q[hi, 0]), q[hi, 1], q[hi, 2]], -1); cut = np.maximum(K.cap(mq * A(.8, 1, 1), (0, -2.6, 2.4), (0, -2.4, 13), 1.35, 1.1) , -9) ; cj = np.stack([j[:, 0] * .8, j[:, 1], j[:, 2]], -1); cut = np.minimum(cut, K.cap(cj, (0, -1.7, 2.4), (0, -1.6, 13), 1.35, 1.)); s[hi] = smax(s[hi], -cut, .3); d[hi] = smax(d[hi], -cut, .3)
    mouth = np.full(n, 9., np.float32)
    if len(hi): mouth[hi] = cut
    skin = s.copy(); lip = w - .55; s = s - (.30 + .55 * ss(.45, .75, vn(p * .55 + 19))) * (1 - .55 * ss(58, 64, y) * ss(24, 30, z)) * np.exp(-(lip / .5) ** 2) * ss(-.4, .3, w); d = d + .25 * ss(-.2, -2.2, w) * (1 - hollow); s = smax(s, -w * .8, .16) # 皮緣翻起
    mat = np.where(d < s, RAW, SKIN).astype(np.int8); edge = np.where(mat == SKIN, np.abs(w), 9.).astype(np.float32); o = np.minimum(s, d); k = (rib < o) & (hollow > .25) & (rib < 9); o = np.where(hollow > .1, smin(o, rib + 2 * (1 - hollow), .18), o); mat = np.where(k, BONE, mat)
    # 眼
    if len(hi):
        qh = q[hi]; mq = np.stack([np.abs(qh[:, 0]), qh[:, 1], qh[:, 2]], -1); left = qh[:, 0] > 0; e = K.ball(mq, EY - A(.12, 0, .42), 1.12) - .10 * left; ax = un(A(.48, .12, .87)); sl = ell(mq, tuple(EY + ax * .9), (1.12, .60, 1.7), rot(0, .50, -.18)); sl = np.where(left, ell(mq, tuple(EY + ax * .7), (1.22, .92, 1.7), rot(0, .5, -.1)), sl) + (n2[hi] - .5) * .3
        lid = K.ball(mq, EY - A(.12, 0, .36), 1.44 - .06 * left); oh = smin(o[hi], lid, .5); oh = smax(oh, -sl, .18); mh = mat[hi]; mh = np.where((sl < .18) & (oh < .6), RAW, mh); mh = np.where(e < oh, EYE, mh); oh = np.minimum(oh, e); o[hi] = oh; edge[hi] = np.where(left, edge[hi], np.minimum(edge[hi], np.abs(sl) + .25))
        # 鼻頭、鼻孔
        ns = ell(mq, (0, 1.05, 14.3), (1.78, 1.34, 1.25)); nh = ell(mq, (.76, 1.0, 15.4), (.36, .42, .9), rot(0, .35, .5)); sl2 = ell(mq, (1.32, .75, 15.1), (.5, .14, .6)); oh = smax(oh, -np.minimum(nh, sl2), .12) + .10 * np.exp(-(qh[:, 0] / .10) ** 2) * (ns < .3); mh = np.where((ns < .12) & (oh > -1), NOSE, mh); mh = np.where(np.minimum(nh, sl2) < .02, VOID, mh)
        # 口腔：牙齦、舌
        c = mouth[hi]; gum = (c < .5) & (skin[hi] > -9); mh = np.where((c < .42) & (mh != EYE) & (mh != NOSE), GUM, mh); mh = np.where((c < .3) & (qh[:, 2] < 2.6), VOID, mh); t = tg[hi] + (n2[hi] - .5) * .2; mh = np.where(t < oh, TONGUE, mh); oh = smin(oh, t, .12); o[hi] = oh; mat[hi] = mh
        g = 9 * np.ones(len(hi), np.float32) # 齒根隆起
        for a, b, c, r, rz, big in TEETH: g = np.minimum(g, ln((p[hi] - a - (b - a) * -.25) * A(1, .8, .8)) - r - (.35 if big else .12))
        near = np.abs(oh) < 1.6; k = near & (g < .5) & (mh != TONGUE); mat[hi] = np.where(k & (g < .28), GUM, mat[hi]); o[hi] = np.where(near, smin(oh, g, .3), oh); j = np.flatnonzero(ear < 2.5); o[j] = smin(o[j], ear[j], .5); mat[j] = np.where((ear[j] < o[j] + .25) & (ear[j] < .4) & (et[j] > .12), SKIN, mat[j]); edge[j] = np.where((ear[j] < .4) & (et[j] > .2), 9, edge[j])
    # 肉墊
    pb = (y < 1.0) & (mat == SKIN); mat = np.where(pb, PAD, mat); o = np.maximum(o, .02 - y)
    if FINE:
        for a, b, c, r, rz, big in TEETH: i = np.flatnonzero(ln(p - b) < 3.2); t = horn(p[i], a, b, c, r, rz); mat[i] = np.where(t < o[i] + .03, TOOTH, mat[i]); o[i] = np.minimum(o[i], t)
        for a, b, c, r in CLAWS: i = np.flatnonzero(ln(m - b) < 3); t = horn(m[i], a, b, c, r); mat[i] = np.where(t < o[i] + .03, CLAW, mat[i]); o[i] = np.minimum(o[i], t)
        for a, L, r, k in SPIT: i = np.flatnonzero((ln(p[:, [0, 2]] - a[[0, 2]]) < 1.5) & (y > a[1] - L - 1) & (y < a[1] + .8)); t = strand(p[i], *drool(a, L, r, k)); mat[i] = np.where(t < o[i] + .02, SPITM, mat[i]); o[i] = np.minimum(o[i], t)
        for a, b, r in STR: i = np.flatnonzero(ln(p - (a + b) / 2) < 4); t = strand(p[i], *web(a, b, r)); mat[i] = np.where(t < o[i] + .02, SPITM, mat[i]); o[i] = np.minimum(o[i], t)
    if not fine: return o, mat, edge, U, ten, mk, w, q, et, hollow
    sk, rw = (mat == SKIN) * 1., (mat == RAW) * 1.; fl = flow(p, q); body_ = ss(6, 14, y)
    # 毛：一撮撮的短毛順著毛流；皮上的皺褶與血管
    h = fur(p, fl, 5.5, .40) * .7 + fur(p, fl, 2.4, .8, 5.) * .3; thin = ss(.40, .60, fbm(p * .20 + 23)) * .55 + .45 * ss(26, 14, y); o = o - sk * (h - .5) * (.26 - .10 * thin); wr = ridge(p * A(.55, .9, .55) + n1[:, None] * 2); o = o - sk * (wr - .6) * (.10 + .20 * thin); o = o + sk * thin * (ridge(p * 2.6) - .6) * .07
    fib = ridge(U * 1.7 + n2[:, None] * .7); f2 = ridge(U * 5.2 + 4); o = o - rw * ((fib - .6) * .26 + (f2 - .6) * .15 + (n2 - .5) * .15); o = o + (mat == GUM) * (fbm(p * 5, 3) - .5) * .10 + (mat == TONGUE) * (vn(p * 7) - .5) * .06 + (mat == NOSE) * np.minimum(cell(p * 5.5), .35) * -.10 + (mat == BONE) * ((ridge(p * 1.4) - .6) * .10 + (vn(p * 5) - .5) * .04) + (mat == TOOTH) * ((vn(p * A(9, 2, 9)) - .5) * .04) + (mat == PAD) * (vn(p * 5) - .5) * .12 + (mat == CLAW) * (vn(p * A(8, 8, 2)) - .5) * .05
    return o, mat, edge, U, ten, mk, w, q, et, hollow
def cell(p):
    i = np.floor(p); a = np.full(len(p), 9., np.float32)
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1): c = i + A(x, y, z); h = c.astype(np.int64) + 5000; a = np.minimum(a, ln(c + np.stack([K.hash3(h), K.hash3(h + [71, 13, 5]), K.hash3(h + [3, 57, 91])], -1) - p))
    return a
def drool(a, L, r, k): t = np.linspace(0, 1, 9); return np.stack([a[0] + k * .5 * np.sin(t * 2.6), a[1] + .15 - t * L, a[2] + .25 * np.sin(t * 3.4) * k], 1), r * np.interp(t, [0, .1, .5, .85, .95, 1], [2.2, 1., .55, .8, 1.9, 1.])
def web(a, b, r): t = np.linspace(0, 1, 7)[:, None]; return a + (b - a) * t + A(0, 0, .35) * np.sin(t * np.pi), r * np.interp(t[:, 0], [0, .15, .5, .85, 1], [2.4, 1, .6, 1, 2.4])
def strand(p, Q, R):
    d = np.full(len(p), 99., np.float32)
    for a, b, s, t in zip(Q, Q[1:], R, R[1:]): d = np.minimum(d, K.cap(p, a, b, s, t))
    return d
def field(p, fine=False): S = p.shape[:-1]; r = body(p.reshape(-1, 3).astype(np.float32), fine); return tuple(v.reshape(S) for v in r[:3])

# ── 顏色（線性） ──
def paint(p, n, mat, edge, ao):
    ks = [p[i:i + 40000] for i in range(0, len(p), 40000)]; parts = [extra(k) for k in ks] if K.POOL is None else K.POOL.map(tint, ks, 1); U, ten, mk, w, q, et, hollow, fr, fr2 = (np.concatenate(v) for v in zip(*parts)); x, y, z = p.T; ax = np.abs(x)
    a, b, c, n2 = fbm(p * .10 + 1), fbm(p * .42 + 5), fbm(p * 2.2 + 2, 3), fbm(p * .5 + 9, 3); fib = ridge(U * 1.7 + n2[:, None] * .7); f2 = ridge(U * 5.2 + 4)
    # 皮毛：灰褐底、黑褐斑，背與耳較深，四肢下段毛稀露出灰紅的皮
    s = mix(A(.158, .118, .090), A(.080, .057, .043), ss(.36, .64, a)); s = mix(s, A(.215, .180, .148), ss(.5, .72, fbm(p * .16 + 50)) * .5); dark = ss(.455, .525, fbm(p * A(.13, .10, .085) + 12) * .72 + .15 * ss(50, 62, y) * (z < 34) + (fbm(p * .55 + 77, 3) - .5) * .16 + .06 * (n2 - .5) + (fr2 - .5) * .22 + .16 * ss(.2, .5, et) + .12 * (z < -40) + .10 * ss(4, 0, ln(q - A(0, 4, 0)) - 4)); s = mix(s, A(.024, .018, .015), dark * .90)
    s = s * (.40 + 1.20 * fr)[:, None]; tip = ss(.56, .74, fr2); s = mix(s, A(.29, .245, .19), tip * .30 * (1 - dark * .7)); s = s * A(.66, .66, .69)
    thin = ss(.44, .62, fbm(p * .20 + 23)) * .75 + .55 * ss(26, 12, y); bare = mix(A(.165, .098, .078), A(.098, .054, .046), ss(.4, .62, b)); bare = mix(bare, A(.075, .040, .046), ss(.86, .96, ridge(p * .42 + n2[:, None])) * .7); s = mix(s, bare, np.clip(thin * ss(.62, .36, fr) * 1.0, 0, .75) * (1 - .8 * dark)); s = s * (.80 + .4 * c)[:, None]
    k = ss(1.5, .15, edge + (c - .5) * .9); s = mix(s, A(.100, .022, .017), k * .85); s = mix(s, A(.088, .034, .024), ss(4.2, 1., edge + (b - .5) * 3) * .50 * (.4 + fr)) # 傷口邊緣與血染的毛
    dr = ss(.55, .70, vn(np.stack([x * .9 + b, y * .10, z * .9], -1)) * .75 + c * .28) * ss(9, 1., w) * (y < 50); s = mix(s, A(.055, .012, .009), dr * .6)
    r = .84 - .22 * thin * (1 - fr) - .30 * k
    # 濕紅的肌束：纖維明暗、白色筋膜、肌腱、瘀黑
    m = mix(A(.200, .026, .022), A(.052, .007, .009), ss(.36, .80, fib)); m = mix(m, A(.270, .085, .066), ss(.44, .24, f2) * .60); m = mix(m, A(.062, .010, .014), ss(.52, .74, fbm(p * .22 + 61)) * .62); fas = np.clip(ss(.60, .80, fbm(p * .55 + 33)) * .8 + ten * .75, 0, 1) * ss(.72, .40, f2); m = mix(m, A(.36, .22, .17), fas * .70); m = mix(m, A(.050, .008, .010), (1 - mk) * .55); m = mix(m, A(.36, .27, .15), ss(.66, .80, fbm(p * .9 + 71)) * ss(-1.6, -.1, w) * .5); rr = .30 + .22 * b + .12 * fas
    bo = mix(A(.36, .29, .19), A(.17, .085, .055), ss(.38, .62, b)); bo = mix(bo, A(.10, .018, .014), np.clip(ss(.42, .66, c) * .7 + ss(.45, .6, n2) * .6, 0, .9)); bo = bo * .8; gm = mix(A(.150, .040, .038), A(.050, .017, .018), ss(.38, .62, b + (c - .5) * .5)); to = mix(A(.185, .062, .062), A(.085, .028, .032), ss(.4, .65, b))
    e = np.stack([ax, q[:, 1], q[:, 2]], -1); e = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1) - (EY - A(.12, 0, .42)); e = e / (ln(e)[:, None] + 1e-6); t = np.arccos(np.clip(e @ un(A(.52, .06, .85)), -1, 1)); ey = mix(A(.30, .27, .21), A(.22, .06, .04), np.clip(ss(.70, .90, ridge(e * 3 + 2)) * .5 + ss(.85, 1.3, t) * .8, 0, 1)); ey = mix(ey, A(.17, .17, .145), ss(.66, .52, t) * .8); ey = mix(ey, A(.24, .25, .21), ss(.56, .25, t) * (.55 + .45 * b)); ey = mix(ey, A(.24, .26, .24), ss(.26, .10, t) * .4)
    td = np.full(len(p), 9.); tl = np.zeros(len(p)); i = np.flatnonzero(mat == TOOTH)
    if len(i):
        for g, h, u, *_ in TEETH: v = u - g; l = ((p[i] - g) @ v) / (v @ v); dd = ln(p[i] - g - np.clip(l, 0, 1)[:, None] * v); j = dd < td[i]; td[i[j]] = dd[j]; tl[i[j]] = l[j]
    te = mix(A(.34, .25, .11), A(.46, .37, .20), ss(.4, .9, tl)); te = mix(te, A(.15, .075, .035), np.clip(ss(.45, .12, tl) + ss(.56, .75, b) * .6, 0, 1) * .85); cl = mix(A(.085, .062, .044), A(.026, .020, .016), ss(.35, .65, c)); no = A(.022, .018, .017) * (.7 + .7 * c)[:, None]; pd = mix(A(.040, .030, .026), A(.075, .052, .042), c)
    o = s
    for i, col, ro in ((RAW, m, rr), (BONE, bo, .50), (GUM, gm, .28), (TONGUE, to, .26), (TOOTH, te, .30), (EYE, ey, .16), (VOID, gm * .10, .8), (NOSE, no, .38), (CLAW, cl, .45), (SPITM, A(.34, .30, .25) + 0 * s, .08), (PAD, pd, .85)): k = mat == i; o = np.where(k[:, None], col, o); r = np.where(k, ro + .08 * (c - .5), r)
    return o * (.82 + .36 * c)[:, None] * (np.where(mat == SPITM, 1, .20 + .80 * ao))[:, None], np.clip(r + (.96 - r) * ss(.40, .10, ao) * (mat != SPITM), .08, 1)
def extra(p): p = p.astype(np.float32); v = body(p, False); f = flow(p, v[7]); return (*v[3:], fur(p, f, 5.5, .40), fur(p, f, 2.4, .8, 5.))
def tint(p): return extra(p)

# ── 網格 ──
def tubes():
    """牙、爪、口水：直接沿曲線長出細網格"""
    P, F = [], []
    def add(Q, R, n, kz=1., flat=None):
        base = sum(len(v) for v in P); T = np.gradient(Q, axis=0); T /= ln(T)[:, None]; u = un(np.cross(T[0], A(0, 0, 1) if abs(T[0][2]) < .8 else A(1, 0, 0))); V = []
        for q, t, r in zip(Q, T, R): u = un(u - t * (u @ t)); v = np.cross(t, u); an = np.arange(n) / n * 2 * np.pi; o = (np.cos(an)[:, None] * u + np.sin(an)[:, None] * v) * r; o[:, 2] *= kz; V.append(q + o)
        V.append((Q[-1] + T[-1] * R[-1])[None]); k = len(Q); P.append(np.concatenate(V)); e = base + k * n
        for j in range(k - 1):
            for i in range(n): a, b, c, d = base + j * n + i, base + j * n + (i + 1) % n, base + (j + 1) * n + i, base + (j + 1) * n + (i + 1) % n; F.extend(((a, b, c), (b, d, c)))
        for i in range(n): F.append((base + (k - 1) * n + i, base + (k - 1) * n + (i + 1) % n, e))
    for a, b, c, r, rz, big in TEETH: n = 6 if big else 4; add(bez(a, 2 * b - (a + c) / 2, c, n), (np.linspace(1, .12, n + 1) ** .8 * r), 8 if big else 6, rz / r)
    for s in (1, -1):
        for a, b, c, r in CLAWS: add(bez(side(a, s), 2 * side(b, s) - (side(a, s) + side(c, s)) / 2, side(c, s), 4), np.linspace(1, .12, 5) ** .8 * r, 6)
    for q in SPIT: add(*drool(*q), 4)
    for q in STR: add(*web(*q), 4)
    P, F = np.concatenate(P), np.array(F); return P, F
def dense(P):
    """頭與腳掌多分一些面與貼圖"""
    q = P - HO; c = HO + A(0, -1, 5); r = ln(P - c); Q = P + (P - c) * (.85 * 14 * np.tanh(r / 14) / (r + 1e-6) * ss(26, 14, r))[:, None]
    for f in ((9, 4, 15), (8.8, 4, -31)): c = np.stack([np.sign(P[:, 0]) * f[0], 0 * r + f[1], 0 * r + f[2]], 1); g = ln(P - c); Q = Q + (P - c) * (.45 * ss(11, 5, g))[:, None]
    return Q
def use(fine):
    global FINE
    if K.POOL is not None: K.POOL.close(); K.POOL = None
    FINE = fine; K.field, K.paint = field, paint; K.POOL = mp.get_context('fork').Pool(2); K.look.__defaults__ = (((.4, .25), (1.3, .35), (3.6, .40)),)

# ── 綁定 ──
def weights(P):
    names = X.H['bones'] + TAILS; ID = {b: i for i, b in enumerate(names)}; W = np.zeros((len(P), len(ID))); x, y, z = P.T; m = np.stack([np.abs(x), y, z], -1).astype(np.float32); q = ((P - HO) @ HR / HS).astype(np.float32); tor = trunk(m)
    def put(b, w):
        if b.endswith('L') and b[:-1] + 'R' in ID: W[:, ID[b]] += w * (x >= 0); W[:, ID[b[:-1] + 'R']] += w * (x < 0)
        else: W[:, ID[b]] += w
    ch = lambda pts: X.chain(m, [tuple(J[b]) for b in pts])[:2]; LA, LF = ln(J['foreL'] - J['armL']), ln(J['handL'] - J['foreL']); da, ta = ch(('armL', 'foreL', 'handL', 'f31L')); dl, tl = ch(('thighL', 'shinL', 'footL', 'toeL')); LT, LS = ln(J['shinL'] - J['thighL']), ln(J['footL'] - J['shinL'])
    front = z > -4; ub = un(J['foreL'] - J['armL']); pa = (m - J['armL']) @ ub; aw = ss(2.6, -1.4, da - np.interp(ta, [0, LA, LA + LF], [5.6, 4.6, 3.]) - tor * .6) * ss(-3, 6.5, pa); aw = np.where((y < 33.5) & (m[:, 0] > 4.6), 1, aw) * ss(1.5, 5, m[:, 0]) * front
    fw = ss(LA - 3., LA + 3., ta); hw = ss(LA + LF - 2.2, LA + LF + 1.6, ta); pw = ss(7.0, 3.8, y - .15 * (z - 13)); put('armL', aw * (1 - fw)); put('foreL', aw * fw * (1 - hw)); put('handL', aw * hw * (1 - pw)); put('f31L', aw * hw * pw)
    ut = un(J['shinL'] - J['thighL']); pt = (m - J['thighL']) @ ut; lw = ss(3.4, -2., dl - np.interp(tl, [0, LT, LT + LS], [7.4, 5.2, 3.]) - tor * .6) * ss(-5, 7, pt + .25 * (m[:, 0] - 7)); lw = np.where((y < 34) & (m[:, 0] > 3), 1, lw) * ss(1.2, 5, m[:, 0]) * (z < -4)
    kw = ss(LT - 3.6, LT + 3.4, tl); an = ss(LT + LS - 2.4, LT + LS + 1.6, tl); tw = ss(6.8, 3.6, y - .15 * (z + 32)); put('thighL', lw * (1 - kw)); put('shinL', lw * kw * (1 - an)); put('footL', lw * kw * an * (1 - tw)); put('toeL', lw * kw * an * tw)
    r = np.clip(1 - aw - lw, 0, 1); td, tt = tail(P.astype(np.float32)); tk = ss(-35, -39, z) * ss(3.5, 1., td); L = np.cumsum([0] + [ln(b - a) for a, b in zip(TAIL, TAIL[1:])]); T = tt * L[-1]
    g = [np.ones(len(P))] + [ss(L[i] - 2.4, L[i] + 2.4, T) for i in range(1, 5)] + [np.zeros(len(P))]
    for i, b in enumerate(TAILS): put(b, r * tk * g[i] * (1 - g[i + 1]))
    r = r * (1 - tk); sc = .75 * ss(9.5, 3.5, K.cap(m, J['clavL'], J['armL'], 0)) * ss(3, 6.5, m[:, 0]) * ss(2., -1.5, np.abs(z - 13) - 10); hs = ss(-9.5, -2., q[:, 2] - .12 * (q[:, 1] + 2)) * np.maximum(ss(-15, -7.5, q[:, 1]), ss(-2, 2, q[:, 2])); nk = ss(-7, 9, (P - J['neck']) @ un(J['head'] - J['neck'])) * (z > 14); sc = sc * (1 - nk * .7); put('clavL', r * sc); r = r * (1 - sc)
    lj = np.zeros(len(P)); i = np.flatnonzero(hs > 0); _, up, lo, tg, j = head(q[i], 0); lj[i] = np.maximum(ss(.9, -.9, lo - up - 0.) * ss(-3.5, 1.5, j[:, 2]), (tg < .25) * ss(0, 3, j[:, 2])) * ss(3.5, .4, np.minimum(lo, tg)) * ss(-4, 1, j[:, 2] + .3 * j[:, 1]); put('jaw', r * hs * lj); put('head', r * hs * (1 - lj)); r = r * (1 - hs); put('neck', r * nk); r = r * (1 - nk); g = [ss(-5.5, 5.5, z - v) for v in (-17.5, -6, 5)]; put('hips', r * (1 - g[0])); put('spine1', r * g[0] * (1 - g[1])); put('spine2', r * g[1] * (1 - g[2])); put('chest', r * g[2])
    return W / W.sum(1, keepdims=True)
def smooth(P, W, F, it=7):
    from scipy.sparse import coo_matrix
    i = np.r_[F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]]; j = np.r_[F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]]; Q = coo_matrix((np.exp(-(ln(P[i] - P[j]) / 2.2) ** 2) + 1e-4, (i, j)), (len(P),) * 2).tocsr() # 長邊兩端相距太遠，不互相平均
    near = np.asarray(Q.sum(1)); Q = Q.multiply(1 / np.maximum(near, 1e-9)).tocsr(); q = (P - HO) @ HR / HS; k = (.55 * (1 - ss(1, 5, q[:, 2]) * (P[:, 1] > 58)))[:, None] * np.minimum(1, near / .4)
    for _ in range(it): W = W * (1 - k) + (Q @ W) * k
    return W / W.sum(1, keepdims=True)
def bind(P, F, solid):
    """solid 以後的頂點為牙、爪、口水：整件跟著根部，不變形"""
    _, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; first = np.zeros(n, int); first[inv] = np.arange(len(P)); W = smooth(P[first], weights(P[first]), inv[F])[inv]; names = X.H['bones'] + TAILS; k = solid; q = (P[k] - HO) @ HR / HS; hd = P[k][:, 1] > 50; lowp = P[k][:, 1] <= 6.5; j = q[:, 1] < -1.2 - (q[:, 2] + 1) * np.tan(OPEN * .52) ; V = np.zeros((len(k), len(names))); R = P[k][:, 0] < 0
    for b, s in (('head', hd & ~j), ('jaw', hd & j), ('handL', ~hd & (P[k][:, 1] > 6.5) & ~R), ('handR', ~hd & (P[k][:, 1] > 6.5) & R), ('f31L', lowp & (P[k][:, 2] > 0) & ~R), ('f31R', lowp & (P[k][:, 2] > 0) & R), ('toeL', lowp & (P[k][:, 2] < 0) & ~R), ('toeR', lowp & (P[k][:, 2] < 0) & R)): V[s, names.index(b)] = 1
    W[k] = V; return W
def main(size, rebind=False):
    f = f'{CACHE}/hound.npz'
    if not rebind:
        use(False); P, F = X.mesh((-19, -1, -72), (19, 86, 64), .32, 22500, dense, True); use(True); a, b = tubes(); solid0 = len(P); P = np.concatenate([P, a]); F = np.concatenate([F, b + solid0]); v, F, U = K.unwrap(dense(P), F, size); P = P[v]; solid = np.flatnonzero(v >= solid0); N = K.normal(P.astype(np.float32), .12, False); nf = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); back = (nf * N[F].sum(1)).sum(1) < 0; 
        N[solid] = X.vnormal(P, F)[solid] * np.where((N[solid] * X.vnormal(P, F)[solid]).sum(1).mean() < 0, -1, 1); print('頂點', len(P), '面', len(F), '反向', back.sum(), flush=True); np.savez(f, P=P, N=N, U=U, F=F, solid=solid)
        for im, s, q in zip(K.textures(P, F, U, N, size, .045), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/hound_{s}.webp', quality=q, method=6)
    q = np.load(f); P, N, U, F = (q[k] for k in 'PNUF'); W = bind(P, F, q['solid']); out = b''
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    b, w = X.quant(W); x = P / 100; lo, hi = x.min(0), x.max(0); part = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    names = X.H['bones'] + TAILS; par = {b: names[p] if p >= 0 else None for b, p in zip(X.H['bones'], X.H['parents'])}
    def at(b, tip=False):
        s = -1 if b.endswith('R') else 1; l = b[:-1] + 'L' if s < 0 else b
        if tip: v = TAILTIP if l == 'tail5' else J[KIDS[l]] if l in KIDS else J['f31L'] + A(0, -3, 6) if l == 'f31L' else J['toeL'] + A(0, -3, 6) if l == 'toeL' else world((0, 1, 16)) if l == 'head' else None
        else: v = J.get(l)
        return at(par[b], tip) if v is None else [round(float(c) / 100, 5) for c in np.asarray(v) * A(s, 1, 1)]
    json.dump(dict(height=.82, rest=[at(b) for b in names], tip=[at(b, True) for b in names], parts=dict(skin=part)), open(f'{ROOT}/src/assets/ext/hound.json', 'w')); open(f'{ROOT}/src/assets/ext/hound.bin', 'wb').write(out); print('完成', len(P), len(F), '高', P[:, 1].max(), '前後', P[:, 2].min(), P[:, 2].max(), 'jaw', at('jaw'), 'eye', at('eyeL'), 'mouth', [round(float(v) / 100, 4) for v in world((0, -3, 13))])
VIEWS = dict(body=[((0, 42, -2), 47, a, 0) for a in (90, 0, 180)], side=[((0, 42, -2), 47, a, 4) for a in (90, -90, 40)], head=[((0, 71, 48), 16, a, 0) for a in (90, 35, 0, -50)], rear=[((0, 42, -2), 47, a, 8) for a in (140, -140, -40)])
if __name__ == '__main__':
    if sys.argv[1:2] == ['--preview']: use(True); v = (sys.argv[3:] or ['body'])[0]; X.render(sys.argv[2], VIEWS[v], *((620, 400) if v != 'head' else (430, 400)), h=.09 if v != 'head' else .05)
    else: main(int(sys.argv[1]) if sys.argv[1:2] and sys.argv[1].isdigit() else 2048, '--bind' in sys.argv)
