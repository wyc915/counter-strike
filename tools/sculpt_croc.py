"""雕塑殭屍鱷 → src/assets/ext/croc.bin/.json、tools/tex/croc_{a,n,r}.webp

用法：python3 tools/sculpt_croc.py [貼圖邊長]（只看造型：--preview <圖檔> [body|side|head|skin…]；只重算綁定：--bind）；之後依序執行 node tools/pack_ext.mjs croc、node tools/bake_maps.mjs croc
軀幹由沿著脊椎的剖面組成，鱗片以「沿身長、繞身圍」的座標排列；上下顎分開雕塑，雕塑時嘴是張開的（OPEN 弧度），由下顎骨闔上。
牙齒與爪子另外做成尖錐網格，貼圖仍回到同一個距離場計算。共用 tools/sculpt_crawler.py、sculpt_axeman.py 的函式。單位為公分，腳底為 y=0，+z 為吻端，+x 為角色左側。
"""
import json, multiprocessing as mp, os, sys
import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
import sculpt_crawler as K, sculpt_axeman as X
from sculpt_crawler import A, ROOT, ball, cap, ell, fbm, hash3, ln, ridge, rot, smax, smin, ss, vn

rng = np.random.default_rng(23); mix = lambda x, y, t: x + (y - x) * np.asarray(t)[..., None]; un = lambda v: np.asarray(v, float) / np.linalg.norm(v); E = lambda x: np.exp(-x * x)
OPEN = .34; HINGE = A(0, 57, 87)
BONES = X.H['bones'] + ['tail1', 'tail2', 'tail3', 'tail4', 'tail5']; ID = {b: i for i, b in enumerate(BONES)}
# ── 骨架（左半） ──
J = dict(hips=(0, 58, -58), spine1=(0, 62, -30), spine2=(0, 63, -3), chest=(0, 62, 24), neck=(0, 61, 56), head=(0, 63, 86), jaw=(0, 57, 87), eyeL=(10.9, 77.2, 112),
         tail1=(0, 50, -84), tail2=(0, 38, -107), tail3=(0, 27, -128), tail4=(0, 19, -148), tail5=(0, 13, -168),
         clavL=(12, 62, 34), armL=(22, 49, 38), foreL=(35.5, 28.5, 29), handL=(35, 9.5, 37), thighL=(20, 50, -60), shinL=(35, 31, -47), footL=(34, 11.5, -64), toeL=(35, 4.5, -49))
J = {k: A(*v).astype(float) for k, v in J.items()}; J['twistL'] = (J['foreL'] + J['handL']) / 2; TIP = dict(tail5=A(0, 9, -190), head=A(0, 66, 155), jaw=A(0, 40, 146), eyeL=J['eyeL'] + A(3, 0, 1), toeL=A(36, 2, -33))
# ── 腳趾：每趾三節（趾根、趾節、趾尖）與爪 ──
def toes(at, spec): return [[at + A(*q) for q in t] for t in spec]
FRONT = toes(A(35, 0, 40), [((-6.0, 5.2, 1.5), (-10.0, 4.6, 6.0), (-13.2, 2.6, 9.8)), ((-3.6, 5.6, 5.5), (-5.6, 5.4, 12.0), (-7.0, 2.7, 17.2)), ((.2, 5.8, 6.5), (.6, 5.7, 14.0), (1.0, 2.7, 20.0)), ((4.0, 5.5, 5.0), (7.0, 5.2, 11.5), (9.6, 2.6, 16.4)), ((6.4, 5.0, 1.0), (11.2, 4.4, 5.2), (15.0, 2.4, 8.6))])
HIND = toes(A(35, 0, -52), [((-5.8, 5.2, 2.0), (-9.6, 4.6, 7.6), (-12.0, 2.5, 12.0)), ((-3.2, 5.7, 5.0), (-4.8, 5.4, 12.2), (-5.8, 2.7, 18.0)), ((.6, 5.8, 6.0), (1.6, 5.6, 14.4), (2.4, 2.7, 20.6)), ((4.4, 5.4, 4.5), (8.0, 5.0, 11.4), (10.6, 2.6, 16.6)), ((6.8, 4.8, .5), (11.6, 4.2, 5.4), (15.0, 2.3, 9.0))])
TR = [(3.3, 3.0, 2.2), (3.7, 3.4, 2.5), (3.8, 3.5, 2.6), (3.6, 3.3, 2.4), (3.1, 2.8, 2.0)]
for i, t in enumerate(FRONT):
    for k in range(3): J[f'f{i + 1}{k + 1}L'] = t[k].astype(float); TIP[f'f{i + 1}{k + 1}L'] = (t[k + 1] if k < 2 else t[2] + un(t[2] - t[1]) * 6).astype(float)

# ── 沿 z 的剖面：上緣、下緣、半寬 ──
Z = np.arange(-200, 170, .5)
def prof(z, *cols): o = np.argsort(z); return [PchipInterpolator(np.array(z, float)[o], np.array(c, float)[o], extrapolate=False)(np.clip(Z, min(z), max(z))).astype(np.float32) for c in cols]
def at(L, z): return np.interp(z, Z, L).astype(np.float32)
TOP, BOT, WID = prof([100, 84, 68, 50, 32, 12, -8, -30, -50, -66, -84, -106, -128, -148, -168, -182, -190], [76, 78, 81, 85, 88, 90, 90.5, 88, 83, 76.5, 67, 54, 41.5, 31, 22, 16, 11], [48, 43, 37, 31, 25, 19.5, 18, 20, 23.5, 27, 27.5, 21.5, 14, 9.5, 7.5, 7, 8], [12, 16.5, 20.5, 24, 27, 30, 31.5, 30.5, 27, 23, 18.5, 14, 10.6, 8, 5.6, 3.4, 1.2])
UT, UB, UW = prof([80, 88, 96, 104, 110, 116, 123, 131, 139, 146, 151, 156], [79, 80, 80.5, 79.6, 77.8, 75.4, 72.8, 71.0, 70.2, 71, 71.3, 69], [56, 57, 58, 57.2, 56.6, 58.6, 60.2, 59.0, 60.8, 59.2, 60.8, 62.5], [16, 17.5, 17.4, 15.8, 14.4, 12.6, 10.8, 9.7, 9.2, 10.2, 9.6, 8.5]) # 上顎
LT, LB, LW = prof([80, 88, 96, 104, 112, 122, 132, 141, 147, 152], [56, 56, 56.5, 56, 55.6, 57.4, 56.4, 58, 56.8, 57.5], [40, 40, 41, 42.6, 44.2, 46, 47.4, 48.4, 49.4, 50.5], [16, 17, 16.4, 14.6, 12.6, 9.9, 8.2, 7.7, 8.4, 7.4]) # 下顎（闔上時的座標）
def slab(x, y, top, bot, w, e=2.6, mid=.5):
    """超橢圓剖面的距離"""
    cy = bot + (top - bot) * mid; h = np.where(y > cy, top - cy, cy - bot); a, b = np.abs(x) / w + 1e-4, np.abs(y - cy) / h + 1e-4; k = (a ** e + b ** e) ** (1 / e); g = k ** (1 - e) * np.sqrt((a ** (e - 1) / w) ** 2 + (b ** (e - 1) / h) ** 2); return ((k - 1) / (g + 1e-6)).astype(np.float32), np.arctan2(np.abs(x) / w, (y - cy) / h).astype(np.float32)
RJ = rot(OPEN, 0, 0).astype(np.float32) # 下顎座標 → 雕塑姿勢
shut = lambda p: (p - HINGE) @ RJ + HINGE
opened = lambda p: (p - HINGE) @ RJ.T + HINGE

# ── 尖錐：牙齒與爪 ──
class Horn:
    """由 a 朝 u 長出、往 c 方向彎的尖錐；shell 為網格，cut 為折斷後剩下的比例"""
    def __init__(s, a, u, L, r, c, bend=.18, flat=1., cut=1., kind='tooth', owner='head'):
        u = un(u); c = np.asarray(c, float); c = c - u * (c @ u); s.Q = np.array([np.asarray(a, float) + u * L * t + c * L * bend * t * t for t in np.linspace(-.25, 1, 6) * cut]); t = np.linspace(-.25, 1, 6) * cut; s.r = r * np.clip(1 - np.clip(t, 0, 1), 0, 1) ** .72 * (1 - .05 * (t < 0)) + .06 * r; s.kind, s.owner = kind, owner; s.lo, s.hi = s.Q.min(0) - r - .5, s.Q.max(0) + r + .5; s.L, s.R0 = L, r
    def dist(s, p):
        d = np.full(len(p), 9., np.float32); T = np.zeros(len(p), np.float32)
        for i, (a, b) in enumerate(zip(s.Q, s.Q[1:])): v = b - a; h = np.clip(((p - a) @ v) / (v @ v), 0, 1); e = ln(p - a - h[:, None] * v) - s.r[i] - (s.r[i + 1] - s.r[i]) * h; T = np.where(e < d, (i + h) / 5, T); d = np.minimum(d, e)
        return d, T
    def mesh(s, n=6, rings=(0, 2, 3, 4)):
        V, F = [], []
        for j, i in enumerate(rings):
            u = un(s.Q[min(i + 1, 5)] - s.Q[max(i - 1, 0)]); e = un(np.cross(u, (0, .3, 1) if abs(u[2]) < .8 else (1, 0, 0))); f = np.cross(u, e); V += [s.Q[i] + s.r[i] * 1.04 * (np.cos(a) * e + np.sin(a) * f) for a in (np.arange(n) + .5 * (j % 2)) / n * 6.28319]
        V.append(s.Q[5] + un(s.Q[5] - s.Q[4]) * s.r[5]); m = len(rings)
        for j in range(m - 1):
            for k in range(n): a, b = j * n + k, j * n + (k + 1) % n; F += [(a, b, a + n), (b, b + n, a + n)] if j % 2 == 0 else [(a, b + n, a + n), (a, b, b + n)]
        F += [((m - 1) * n + k, (m - 1) * n + (k + 1) % n, m * n) for k in range(n)]; return np.array(V), np.array(F)
HORNS = []
def dentition():
    up = [3.6, 4.6, 5.4, 8.2, 6.6, 4.2, 3.4, 3.8, 5.2, 7.0, 5.0, 3.8, 3.4, 4.0, 3.2, 2.7, 2.2]; lo = [6.2, 4.4, 4.0, 8.4, 4.8, 3.6, 3.4, 4.2, 4.0, 5.6, 4.6, 3.6, 3.2, 2.6, 2.2]
    for s in (1, -1):
        for S, up_ in ((up, True), (lo, False)):
            lost = rng.choice(len(S), 2, False); brk = rng.choice(len(S), 2, False)
            for i, L in enumerate(S):
                t = i / (len(S) - 1); z = (152.6 - 47 * t ** .92) if up_ else (149.6 - 44 * t ** .92); z += rng.uniform(-.7, .7)
                if i in lost and L < 6: continue
                w = float(at(UW if up_ else LW, z)); x = (w - 1.7 if i > 0 else 3.0) * s; x = s * min(abs(x), 7.4) if i == 1 else x; L = L * rng.uniform(.74, 1.20); k = rng.uniform(.38, .75) if i in brk and L < 7 else 1.; r = (.42 + .155 * L) * rng.uniform(.9, 1.08)
                q = A(x, float(at(UB, z)) + .3 if up_ else float(at(LT, z)) - .3, z).astype(float); u = A(s * rng.uniform(-.02, .26), -1 if up_ else 1, rng.uniform(-.16, .22) + (.22 if i < 3 else 0)).astype(float); c = A(-s * .5, 0, -1.)
                if not up_: q = opened(q.astype(np.float32)).astype(float); u = u @ RJ.T; c = c @ RJ.T
                for _ in range(16):
                    g = base(q.astype(np.float32)[None])
                    if g[3 if up_ else 4][0] < -.45: break
                    q = q - un(u) * .3 - A(s, 0, 0) * .06
                HORNS.append(Horn(q, u, L, r, c, rng.uniform(.10, .24), cut=k, owner='head' if up_ else 'jaw'))
def claws():
    for s in (1, -1):
        for T, foot in ((FRONT, 'hand'), (HIND, 'foot')):
            for i, t in enumerate(T):
                a, u = t[2], un(t[2] - t[1]); L = [5.4, 6.4, 6.8, 6.0, 4.6][i] * rng.uniform(.88, 1.1); u = un(u * A(1, .25, 1) + A(rng.uniform(-.1, .1), .20, 0)); m = A(s, 1, 1); HORNS.append(Horn((a + A(0, .55, 0)) * m, u * m, L, TR[i][2] * .74, A(0, -1, 0), .34, kind='claw', owner=(f'f{i + 1}3' if foot == 'hand' else 'toe') + ('L' if s > 0 else 'R')))

# ── 鱗片格 ──
EYEQ = np.stack([un((-.62, 0, .78)), (0, 1, 0), un((.78, 0, .62))], 1).astype(np.float32) @ rot(-.10, 0, 0) # 眼球座標：z 為視線方向（左眼）
def tiles(u, v, su, sv, jit, seed, wob=0.):
    """近似方形、大小不一的格子。回傳到邊界的距離（cm）、每格亂數兩個、格內座標（-.5–.5，u 往前）、離格心的距離（cm）"""
    q = np.stack([u / su, v / sv], -1); i = np.floor(q); a = np.full(len(q), 9., np.float32); b = a.copy(); H = np.zeros((len(q), 2), np.float32); D = np.zeros((len(q), 2), np.float32)
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            c = i + A(x, y); g = np.stack([c[:, 0], c[:, 1], 0 * c[:, 0] + seed], -1).astype(np.int64) + 900; h = np.stack([hash3(g), hash3(g + [71, 13, 5]), hash3(g + [3, 57, 91]), hash3(g + [31, 7, 19])], -1); e = q - c - .5 - (h[:, :2] - .5) * jit; m = (np.abs(e[:, 0]) ** 3.2 + np.abs(e[:, 1]) ** 3.2) ** (1 / 3.2) - (h[:, 2] - .5) * wob; k = m < a; b = np.where(k, a, np.minimum(b, m)); a = np.where(k, m, a); H[k] = h[k, 2:]; D[k] = e[k]
    return ((b - a) * .5 * min(su, sv)).astype(np.float32), H, D, ln(D * A(su, sv))
def cells(p, f, seed=0):
    q = p * f; i = np.floor(q); a = np.full(len(q), 9., np.float32); b = a.copy(); H = a * 0
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1): c = i + A(x, y, z); h = c.astype(np.int64) + 700 + seed; o = np.stack([hash3(h), hash3(h + [71, 13, 5]), hash3(h + [3, 57, 91])], -1); d = ln(c + .1 + o * .8 - q); k = d < a; b = np.where(k, a, np.minimum(b, d)); H = np.where(k, o[:, 0], H); a = np.minimum(a, d)
    return (b - a) / f * .5, H, a / f
def rope(a, b, w, seed):
    """扭在一起的肌束：回傳隆起高度與溝縫"""
    b = b + (vn(np.stack([a * .07, b * .05, 0 * a + seed], -1)) - .5) * w * 2.0 + (vn(np.stack([a * .16, b * .10, 0 * a + seed + 9], -1)) - .5) * w * .9; f = b / w; i = np.floor(f); t = f - i - .5; h = hash3(np.stack([i, 0 * i + seed, 0 * i], -1).astype(np.int64) + 400); r = np.sqrt(np.clip(1 - (2 * t) ** 2, 0, 1)); tw = np.abs(np.sin(3.14159 * (a / (w * (2.2 + 1.6 * h)) + t * 1.5 + h * 7))); return w * (.34 + .30 * h) * r + .13 * w * tw * r, 1 - r, h

# ── 傷口：(中心, 半徑, 肌束走向〔沿身長, 繞身圍〕) ──
MUS = [((23, 68, 52), (15, 17, 13), (1, -.8)), ((28, 74, 27), (13, 9, 14), (1, -.5)), ((31, 46, 10), (12, 19, 6.5), (.35, -1)), ((29, 62, -36), (12, 11, 13), (1, .5)), ((11, 40, -114), (9, 6, 21), (1, .10)), ((-26, 73, 42), (15, 13, 18), (1, .7)), ((-31, 44, -8), (12, 14, 14), (1, -.7)), ((-19, 61, -80), (12, 10, 16), (1, .35)), ((-7, 26, -143), (8, 5.5, 16), (1, .08))]
DEAD = [((17, 73, 74), (11, 9, 10)), ((32, 45, -10), (13, 21, 10)), ((8, 36, -143), (9, 7, 12)), ((12, 81, -62), (15, 10, 10)), ((-27, 72, 6), (14, 14, 12)), ((-17, 68, 76), (9, 8, 8)), ((-11, 47, -108), (9, 9, 11)), ((-26, 58, -48), (12, 9, 9))]
BOILS = []; DRIPS = []
def seed_boils():
    """膿瘤成串長在頰後、頸側，少數散在胸腹與臀；半埋在皮膚裡"""
    r = np.random.default_rng(41); C = [((18, 55, 78), 6.5, 26, 5.6), ((19, 62, 66), 5, 8, 3.6), ((-18, 57, 77), 7, 22, 5.0), ((-22, 48, 58), 5, 8, 3.4), ((22, 30, 20), 5, 5, 2.6), ((-26, 34, -36), 5, 6, 2.8), ((21, 68, -74), 4, 4, 2.4), ((13, 44, 98), 3.5, 5, 1.9), ((-13, 45, 100), 3, 4, 1.8)]
    for c, spread, n, big in C:
        for i in range(n):
            R = big * (1. if i == 0 else r.uniform(.60, .85) if i < 3 else r.uniform(.18, .66)); q = (A(*c) + r.normal(0, spread, 3) * (i > 0) * A(.5, 1, 1)).astype(np.float32)[None]
            for _ in range(6): d = base(q)[0]; g = np.stack([base(q + e)[0] - base(q - e)[0] for e in np.eye(3, dtype=np.float32) * .5], -1); g /= ln(g)[:, None] + 1e-9; q = (q - g * d[:, None] * .8).astype(np.float32)
            if any(ln(q[0] - b[0]) < (R + b[1]) * .66 for b in BOILS): continue
            BOILS.append((q[0] - g[0] * R * r.uniform(.22, .48), R, g[0], R > 1.5 and r.random() < .26, r.random()))
            if BOILS[-1][3] or R > 2.4 and r.random() < .35: # 流下的膿水沿皮膚往下爬
                pts = [q + g * R * .62]; s = pts[0]
                for _ in range(int(r.integers(4, 9))):
                    s = (s + A(r.uniform(-.25, .25), -1.5, r.uniform(-.25, .25))).astype(np.float32)
                    for _ in range(3): e = np.minimum(base(s)[0], blobs(s)[0]); g2 = np.stack([np.minimum(base(s + q_)[0], blobs(s + q_)[0]) - np.minimum(base(s - q_)[0], blobs(s - q_)[0]) for q_ in np.eye(3, dtype=np.float32) * .5], -1); g2 /= ln(g2)[:, None] + 1e-9; s = (s - g2 * e[:, None] * .8).astype(np.float32)
                    pts.append(s)
                DRIPS.append((np.concatenate(pts), .38 + .07 * R))
def blobs(p):
    d = np.full(len(p), 9., np.float32); T = d * 0; hole = np.full(len(p), 9., np.float32); H = d * 0
    for c, R, g, burst, h in BOILS:
        i = np.flatnonzero((np.abs(p - c) < R + 5).all(1))
        if not len(i): continue
        q = p[i] - c; e = ln(q * (1 + .55 * (A((h * 7) % 1, (h * 13) % 1, (h * 29) % 1) - .5))) - R * (.86 + .52 * (vn(p[i] * (1.5 / R) + h * 31) - .5) + .22 * (vn(p[i] * (3.4 / R) + h * 17) - .5)); k = e < d[i]; T[i[k]] = np.clip(q[k] @ g / R, 0, 1); H[i[k]] = h; d[i] = smin(d[i], e.astype(np.float32), .22 * R + .3)
        if burst: hole[i] = np.minimum(hole[i], ln(q - g * R * .95) - R * .50)
    return d, T, hole, H

FACE = [((9.6, 76.0, 110), (4.6, 5.4, 9.5), .10), ((10.8, 75.4, 98), (5.6, 5.4, 10), 0), ((10.2, 70.5, 107), (4.6, 6, 14), 0)]
def front_leg(m):
    a, b, c = J['armL'], J['foreL'], J['handL']; d = cap(m, a + A(0, 1, 0), b, 13.5, 10.8); d = smin(d, cap(m, a + A(1, -1, -7), b + A(-.5, 4, -4), 9., 8.), 4); d = smin(d, cap(m, b, c, 10.9, 8.2), 4); d = smin(d, cap(m, b + A(1.5, 1, 4), b * .45 + c * .55 + A(1, 0, 2), 8.2, 6.6), 3); return smin(d, foot(m, FRONT, A(35, 5.6, 41), c), 2.6)
def hind_leg(m):
    a, b, c = J['thighL'], J['shinL'], J['footL']; d = cap(m, a, b, 16, 11.6); d = smin(d, cap(m, a + A(4, -4, -8), b * .4 + c * .6 + A(0, 5, -2), 10, 7.5), 5); d = smin(d, cap(m, b, c, 11.4, 7.6), 4); d = smin(d, cap(m, b * .8 + c * .2 + A(1, 0, -4), c + A(0, 4, -1), 8., 6.4), 3); return smin(d, foot(m, HIND, A(35, 5.2, -52), c), 2.6)
def foot(m, T, pad, ankle):
    d = smin(cap(m, tuple(ankle + A(0, -2, 0)), tuple(pad + A(0, .6, 2)), 7.0, 6.2), ell(m, tuple(pad), (9.2, 5.6, 8.6)), 2.5)
    for t, r in zip(T, TR): d = smin(d, smin(cap(m, t[0], t[1], r[0], r[1]), cap(m, t[1], t[2], r[1] * .96, r[2]), .7), 1.0)
    return smax(d, -m[:, 1] + .15, .8)
def base(p):
    """不含鱗片與傷口的身形。回傳距離、軀幹距離、四肢距離、上顎、下顎、繞身圍的角度"""
    x, y, z = p.T; m = np.stack([np.abs(x), y, z], -1); t, b, w = (at(q, z) for q in (TOP, BOT, WID)); w = w * (1 + .03 * np.sin(z * .13 + np.sign(x))); body, th = slab(x, y, t, b, w, 2.25, .46); body = smax(body, z - 96, 7.); body = smax(body, -190.5 - z, 2.)
    body = smin(body, ell(m, (17.5, 60, 42), (11.5, 23, 20)), 7.); body = smin(body, ell(m, (16, 55, -60), (12, 22, 19)), 7.); body = smin(body, ell(m, (0, 34, 46), (17, 12, 20)), 8.)
    body = body - 1.3 * E((z - 70 - .25 * (y - 60)) / 3.) * ss(74, 58, y) + .7 * E((z - 64 - .25 * (y - 60)) / 2.6) * ss(74, 58, y) # 頸部皮褶
    # 上顎：眉骨、鼻孔、吻部稜線、咀嚼肌
    up = slab(x, y, at(UT, z), at(UB, z), at(UW, z), 3.0, .42)[0]; up = smax(up, ell(np.stack([x, y, np.maximum(z, 136)], -1), (0, 65, 136), (15, 15, 19.6)), 2.); up = smax(up, 82 - z, 6.)
    for c, r, a in FACE: up = smin(up, ell(m, c, r, rot(a, .12, 0)), 2.6)
    up = smin(up, cap(m, (9.0, 81.0, 104.5), (8.6, 79.4, 116.5), 1.9, 1.5), 1.8); up = smin(up, cap(m, (7.6, 74.6, 116), (4.6, 69.2, 137), 1.7, 1.), 4.); up = smin(up, cap(m, (12.4, 67, 113), (14.6, 65, 94), 2.6, 3.8), 5.); up = smin(up, ell(m, (3.2, 70.6, 149.0), (3.2, 2.8, 4.4)), 2.4)
    for a, r in (((5.6, 64.4, 146), (3.9, 4.6, 5.6)), ((6.6, 64, 128), (3.8, 4.6, 7.))): up = smin(up, ell(m, a, r), 2.2)
    up = smax(up, -ell(m, (0, float(56.), 122), (7.4, 5.2, 34)), 1.6); up = smax(up, -ell(m, (6.6, 73.4, 125), (1.6, 1.0, 7), rot(.18, .1, 0)), 1.5) # 上顎內側、吻側凹溝
    # 下顎
    q = shut(p); mq = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1); zz = q[:, 2]; lo = slab(q[:, 0], q[:, 1], at(LT, zz), at(LB, zz), at(LW, zz), 2.7, .55)[0]; lo = smax(lo, ell(np.stack([q[:, 0], q[:, 1], np.maximum(zz, 130)], -1), (0, 53, 130), (13, 15, 21)), 2.); lo = smax(lo, 80 - zz, 6.); lo = smin(lo, ell(mq, (13.2, 50, 93), (5.6, 10.5, 13)), 3.); lo = smin(lo, ell(mq, (5.4, 53.5, 145.5), (3.4, 4., 4.6)), 2.)
    lo = smax(lo, -ell(q, (0, 58.5, 122), (6.8, 5.0, 29)), 1.4); lo = smin(lo, ell(q, (0, 54.0, 114), (4.6, 2.3, 22)), 1.0)
    head = smin(up, lo, 1.1); web = np.maximum(np.maximum(y - at(UB, z) - 2, at(LT, zz) - 2 - q[:, 1]) * .8, np.maximum(m[:, 0] - at(UW, z) + 1.6, 80 - z)); web = smax(web, z - 90 - 13 * np.clip(m[:, 0] / 14.5, 0, 1.1) ** 2.2, 1.6); head = smin(head, web, 1.6); body = smin(body, head, 4.2)
    leg = np.where(z > -12, front_leg(m), hind_leg(m)); return smin(body, leg, 3.6), body, leg, up, lo, th
SCALE, RAW, PALE, BOIL, TOOTH, CLAW, MOUTH, PUS, EYE = range(9)
def field(p, fine=False):
    S = p.shape[:-1]; d, m, e = sculpt(p.reshape(-1, 3).astype(np.float32), fine); return d.reshape(S), m.reshape(S), e.reshape(S + e.shape[1:])
NF = 12 # 特徵：0 鱗縫 1 鱗片亂數 2 背 3 腹 4 傷口邊緣 5 肌束溝縫 6 肌束亂數 7 膿瘤頂 8 孔洞 9 脊鱗 10 四肢 11 牙爪根部到尖端
def sculpt(p, fine):
    d, body, leg, up, lo, th = base(p); n = len(p); mat = np.zeros(n, np.int8); F = np.zeros((n, NF), np.float32); F[:, 4] = 9; I = np.flatnonzero(np.abs(d) < 7)
    if len(I): d[I], mat[I], F[I] = dress(p[I], d[I], body[I], leg[I], up[I], lo[I], th[I], fine)
    if WITH_HORNS:
        for h in HORNS:
            i = np.flatnonzero(((p > h.lo) & (p < h.hi)).all(1))
            if not len(i): continue
            e, t = h.dist(p[i]); e = e + (ridge(p[i] * A(1.6, .5, 1.6)) - .6) * .07 if fine else e; k = e < d[i]; j = i[k]; mat[j] = TOOTH if h.kind == 'tooth' else CLAW; F[j, 11] = t[k]; F[j, 1] = (h.R0 * 7.3) % 1; d[i] = np.minimum(d[i], e)
    return d, mat, F
def fin(p, db, off, z0, gap, H, seed):
    """一列往後倒的立鱗；off 為離中線的距離，H 為高度"""
    z = p[:, 2] + db * .75; f = (z0 - z) / gap; f = f + (vn(np.stack([f * .9, 0 * f + seed, 0 * f], -1)) - .5) * .5; i = np.floor(f); t = f - i; g = np.stack([i, 0 * i + seed, 0 * i], -1).astype(np.int64) + 300; h = hash3(g); h2 = hash3(g + [5, 9, 2]); H = H * (.45 + .85 * h) * (h2 > .06); top = H * np.clip(t * 1.12, 0, 1) ** .8 * ss(1.0, .86, t) ; w = np.abs(off + (h2 - .5) * 1.6); th = (.5 + 1.35 * np.clip(1 - db / (H + .3), 0, 1)) * (.55 + .45 * ss(0, .3, t)); return (np.maximum(w - th, db - top + .10 * (h2 - .5)) * .62).astype(np.float32)
def dress(p, d, body, leg, up, lo, th, fine):
    x, y, z = p.T; m = np.stack([np.abs(x), y, z], -1); n1, n2 = fbm(p * .09 + 3, 3), fbm(p * .34 + 9, 3); sx = np.where(x < 0, -1, 1).astype(np.float32); R = (at(WID, z) + (at(TOP, z) - at(BOT, z)) / 2) / 2; v = th * R; b0 = d.copy(); F = np.zeros((len(p), NF), np.float32); F[:, 4] = 9; mat = np.zeros(len(p), np.int8)
    lim = ss(2.5, -2.5, leg - body); hd = np.maximum(ss(4., 0, np.minimum(up, lo)) * ss(84, 96, z), ss(93, 100, z)); wob = (n1 - .5) * 9 + (n2 - .5) * 5
    back = ss(3, -2, v - R * (1.02 - .20 * ss(-90, -140, z)) + wob * .5) * (1 - lim) * (1 - hd); bel = ss(-2.5, 2.5, v - R * 2.02 + wob * .4) * (1 - lim) * (1 - hd)
    # 鱗片
    h = np.zeros(len(p), np.float32); b = np.full(len(p), 9., np.float32); hs = np.zeros((len(p), 2), np.float32); warp = (np.stack([vn(p * .11 + 40), vn(p * .11 + 70)], -1) - .5) * 5; vs = v * sx
    def lay(k, h_, b_, H_):
        nonlocal h, b, hs
        i = np.flatnonzero(k > .01); h[i] += (h_ * k[i]); b[i] = b[i] + (b_ - b[i]) * k[i]; j = k[i] > .5; hs[i[j]] = H_[j]
    i = np.flatnonzero(back > .01)
    if len(i):
        sz = 1.; bb, H, D, _ = tiles(z[i] + warp[i, 0] * .8 + 2.2 * E(v[i] / 7), vs[i] + warp[i, 1] * .5, 6.6, 5.6, .42, 1, .30); bb = bb - .14 + (vn(p[i] * .9) - .5) * .35; ramp = np.clip(.5 - D[:, 0], 0, 1); keel = E(D[:, 1] / .17) * ramp ** 1.3; e = ss(-.05, .55, bb); lay(back, e * (.55 + .95 * H[:, 0] + .75 * ramp) + e * keel * (.7 + 1.5 * H[:, 1]) - .35 * (1 - e), bb, H)
    fl = (1 - back) * (1 - bel) * (1 - lim) * (1 - hd); i = np.flatnonzero(fl > .01)
    if len(i): bb, H, D, _ = tiles(z[i] * .94 + v[i] * .28 + warp[i, 0], vs[i] - z[i] * sx[i] * .22 + warp[i, 1], 4.9, 4.5, .72, 2, .34); bb = bb - .10 + (vn(p[i] * 1.1) - .5) * .25; e = ss(-.05, .6, bb); lay(fl, e * (.35 + .65 * H[:, 0] + .30 * np.clip(.5 - D[:, 0], 0, 1)) - .25 * (1 - e), bb, H)
    i = np.flatnonzero(bel > .01)
    if len(i): bb, H, D, _ = tiles(z[i] + warp[i, 0] * .5 + (v[i] - R[i] * 3.14) * .05, vs[i] + warp[i, 1] * .4, 5.0, 5.2, .22, 3, .12); bb = bb - .06; e = ss(-.02, .42, bb); lay(bel, e * (.30 + .22 * H[:, 0] + .34 * np.clip(.5 - D[:, 0], 0, 1)) - .28 * (1 - e), bb, H)
    i = np.flatnonzero(lim > .01)
    if len(i):
        q = m[i]; fr = z[i] > -12; best = np.full(len(i), 1e9, np.float32); T = best * 0; Ang = best * 0; Rr = best * 0 + 9
        for c, sel in ((('armL', 'foreL', 'handL'), fr), (('thighL', 'shinL', 'footL'), ~fr)):
            a_, b_, c_ = (J[k] for k in c); at_ = 0.
            for s, e in ((a_, b_), (b_, c_)): u = un(e - s); L = np.linalg.norm(e - s); t = np.clip((q - s) @ u, -9 if s is a_ else 0, L + (9 if e is c_ else 0)); o = q - s - t[:, None] * u; r = ln(o); f = un(np.cross(u, (1, 0, 0))); g = np.cross(u, f); k = sel & (r < best); best = np.where(k, r, best); T = np.where(k, at_ + t, T); Ang = np.where(k, np.arctan2(o @ g, o @ f), Ang); at_ += L
        ft = ss(13, 7.5, y[i] - .0); bb, H, D, _ = tiles(T + warp[i, 0] * .7, Ang * 10.5 + warp[i, 1] * .6 + sx[i] * 40, 4.5, 4.7, .74, 4, .46); bb = bb - .10 + (vn(p[i] * 1.1) - .5) * .25; e = ss(-.05, .85, bb); hh = e * (.26 + .52 * H[:, 0] + .46 * np.clip(.5 + D[:, 0], 0, 1)) - .30 * (1 - e)
        c3, h3, _ = cells(p[i] * A(1, .9, 1), .60, 5); e3 = ss(.0, .42, c3 - .07); kn = sum(E((T - np.linalg.norm(J[b_] - J[a_])) / 5.5) * sel for a_, b_, sel in (('armL', 'foreL', fr), ('thighL', 'shinL', ~fr))) * (1 - ft); c5, h5, _ = cells(p[i] * A(1, 1.12, 1) + warp[i, :1] * .3, .225, 21); kk = kn > .45; c5 = c5 - .08 + (vn(p[i] * 1.1) - .5) * .2; hh = hh + (ss(-.05, .8, c5) * (.36 + .6 * h5) - .25 - hh) * ss(.35, .55, kn); bb = np.where(kk, c5, bb); H = np.where(kk[:, None], np.stack([h5, h5], -1), H); bb = np.where(ft > .5, c3, bb); H = np.where((ft > .5)[:, None], np.stack([h3, h3], -1), H); lay(lim, hh * (1 - ft) + ft * (e3 * (.13 + .20 * h3) - .08), bb, H)
        for t_, rr, fr_ in ((np.linalg.norm(J['foreL'] - J['armL']) + np.linalg.norm(J['handL'] - J['foreL']) - 3, 4.5, fr), (np.linalg.norm(J['shinL'] - J['thighL']) + np.linalg.norm(J['footL'] - J['shinL']) - 4, 4.5, ~fr)): h[i] += .34 * np.sin((T - t_) * 2.1 + n2[i] * 5) * E((T - t_) / rr) * fr_ * lim[i] # 腕、踝的橫褶
        for Ts in (FRONT, HIND): # 趾背一節節的橫鱗
            for t, r in zip(Ts, TR):
                for a_, b_ in ((t[0], t[1]), (t[1], t[2])): u = un(b_ - a_); tt = (q - a_) @ u; L = np.linalg.norm(b_ - a_); o = ln(q - a_ - np.clip(tt, 0, L)[:, None] * u); k = (o < r[0] + 1.4) * ss(-1, .5, tt) * ss(L + 1, L - .5, tt) * (y[i] > 3); h[i] += .30 * k * (np.abs(np.sin(tt * 1.35 + 1)) ** .6 - .6)
    i = np.flatnonzero(hd > .01)
    if len(i): c3, h3, _ = cells(p[i] * A(1, 1, .8), .36, 11); c4, h4, _ = cells(p[i] * A(1, 1, .7), .56, 12); k = ss(120, 108, z[i] + (n1[i] - .5) * 14); c3 = c4 + (c3 - c4) * k - .05 + (vn(p[i] * 1.4) - .5) * .09; h3 = np.where(k > .5, h3, h4); e = ss(-.03, .32, c3); top = ss(62, 72, y[i]); rear = ss(116, 98, z[i]) * top; hh = e * (.08 + .20 * h3) * (.7 + 1.3 * rear + .5 * top) - .13 * (1 - e) - (ridge(np.stack([x[i] * .42, y[i] * .42, z[i] * .16], -1) + n1[i, None] * 2) - .6) * 1.0; lay(hd, hh.astype(np.float32), c3, np.stack([h3, 1 - h3], -1))
    seam = 1 - .85 * E((leg - body) / 3.) * ss(6, 2, np.abs(leg)); h = h * seam
    crest = np.full(len(p), 9., np.float32); i = np.flatnonzero((hd < .5) & (v < 19) & (lim < .5) & (z > -190) & (z < 84))
    if len(i):
        zi, db, q = z[i], body[i], p[i]; c1 = np.interp(zi, [-122, -92, -60, 70], [0, 4.6, 6.6, 5.6]); H = np.interp(zi, [-189, -168, -130, -100, -60, 0, 50, 80], [.8, 3.2, 5.2, 4.6, 3.4, 3.2, 3.0, 2.0]); e = np.where(c1 > .6, np.minimum(fin(q, db, np.where(x[i] > 0, v[i] - c1, 99.), 84, 7.4, H, 1), fin(q, db, np.where(x[i] <= 0, v[i] - c1, 99.), 81, 7.1, H, 2)), fin(q, db, v[i], 84, 7.0, H, 1)); e = np.minimum(e, fin(q, db, v[i] - np.interp(zi, [-90, 70], [11., 13.5]), 83, 6.9, 2.1 * ss(-92, -70, zi) * ss(76, 60, zi) + 0 * db, 3 + (x[i] > 0))); crest[i] = e
    # 傷口：外露的肌束、蒼白的死皮
    q = p + (np.stack([n1, fbm(p * .09 + 31, 3), n1 * 0 + n2], -1) - .5) * A(6, 14, 14); mw = np.full(len(p), 9., np.float32); fl_ = np.zeros((len(p), 2), np.float32); fl_[:, 0] = 1
    for c, r, f in MUS: e = (ln((q - A(*c)) / A(*r)) - 1) * min(r[1], r[2]); k = e < mw; mw = np.where(k, e, mw); fl_[k] = un(f)
    mw = mw + (n2 - .5) * 6 + (vn(p * .8 + 5) - .5) * 1.8 + 30 * hd + 20 * lim; dw = np.full(len(p), 9., np.float32)
    for c, r in DEAD: dw = np.minimum(dw, (ln((q - A(*c)) / A(*r)) - 1) * min(r[1], r[2]))
    dw = np.minimum(dw + (n2 - .5) * 7, mw - 5.5 * ss(.42, .60, fbm(p * .13 + 55, 3))) + (vn(p * .8 + 15) - .5) * 1.8 + 30 * hd + 20 * lim
    dk = ss(.35, -.35, dw); mk = ss(.4, -.5, mw); open_ = np.maximum(dk, mk); h = h * (1 - open_); edge = np.minimum(np.abs(dw), np.abs(mw)); crest = crest + 3.5 * mk + .8 * dk
    e = np.where(mk > .5, mw, dw); lip = E((np.minimum(dw, mw) - .7) / .75) * (1 - open_) * .75 + E((mw - .7) / .6) * dk * (1 - mk) * .65; d = d - h - lip
    d = d + dk * (1 - mk) * (.55 + .35 * (n2 - .5) + (ridge(p * .33 + 4) - .6) * .7); mat = np.where(dk > .5, PALE, mat)
    i = np.flatnonzero((dk > .2) & (mk < .6))
    if len(i): bb, H, D, r = tiles(z[i] + warp[i, 0], vs[i] + warp[i, 1], 3.6, 3.4, .75, 7, 0.); rr = (.45 + 1.05 * H[:, 0] ** 2) * (H[:, 1] < .42) * ss(.38, .6, n1[i] + .12); r = r * (1 + .35 * (vn(p[i] * 1.3) - .5)); k = ss(rr + .12, rr * .55, r) * (rr > .3) * dk[i]; d[i] += 1.7 * k - .28 * E((r - rr - .3) / .3) * (rr > .3) * dk[i]; F[i, 8] = np.maximum(k, .6 * E((r - rr - .1) / .4) * (rr > .3))
    i = np.flatnonzero(mk > .01)
    if len(i):
        s2 = np.stack([z[i], v[i]], -1); a = (s2 * fl_[i]).sum(1); c = s2[:, 0] * -fl_[i, 1] + s2[:, 1] * fl_[i, 0]; r1, g1, h1 = rope(a, c, 4.0, 3); r2, g2, h2 = rope(a * .93 + c * .37, c * .93 - a * .37, 2.7, 17); k = ss(.54, .60, vn(p[i] * .12 + 80)); r2 = r2 + .7; r_ = np.where(k * r2 > r1 * (1 - k * .3), r2 * k, r1); g_, h_ = np.where(k * r2 > r1 * (1 - k * .3), g2, g1), np.where(k * r2 > r1 * (1 - k * .3), h2, h1); dp = ss(0, -3.5, mw[i]); d[i] += mk[i] * (1.5 + 1.0 * dp - r_ * (.6 + .4 * dp)); F[i, 5] = g_; F[i, 6] = h_; mat[i] = np.where(mk[i] > .5, RAW, mat[i])
        if fine: fa, fc = a * .93 + c * .37, c * .93 - a * .37; aa, cc = np.where(k > .5, fa, a), np.where(k > .5, fc, c); d[i] += mk[i] * ((ridge(np.stack([aa * .28, cc * 1.9 + aa * .55, n2[i]], -1)) - .6) * .34 + (ridge(np.stack([aa * .5, cc * 4.6 + aa * .9, n2[i]], -1), 2) - .6) * .12)
    k = crest < d + .15; d = smin(d, crest, .5); mat = np.where(k & (crest < 6) & (mk < .5), SCALE, mat); F[:, 9] = ss(1.0, -.2, crest - d) * (crest < 8); b = np.where(k, np.maximum(b, .6), b)
    # 膿瘤
    bf, T, hole, Hb = blobs(p); i = np.flatnonzero(bf < 4.5)
    if len(i): halo = ss(3.6, 0, bf[i]); k = bf[i] < d[i] + .25; hc = hole[i] + (n2[i] - .5) * .9; mat[i[k]] = BOIL; d[i] = smin(d[i], bf[i], 1.5) - .35 * halo * (1 - ss(-.6, .6, d[i] - bf[i])); d[i] = smax(d[i], -hc, .25) - .28 * E((hc - .35) / .3) * k; mat[i[k & (hc < .05)]] = PUS; F[i, 7] = np.maximum(T[i] * k, 0); F[i, 6] = np.where(k, Hb[i], F[i, 6]); F[i, 4] = np.where(k, 9, F[i, 4]); F[i, 8] = np.where(k, ss(.8, 0, hc), F[i, 8])
    for Q, r in DRIPS:
        i = np.flatnonzero(((p > Q.min(0) - 2) & (p < Q.max(0) + 2)).all(1))
        if len(i): e = np.minimum.reduce([ln(p[i] - s - np.clip(((p[i] - s) @ (t - s)) / ((t - s) @ (t - s) + 1e-6), 0, 1)[:, None] * (t - s)) for s, t in zip(Q, Q[1:])]) - r * (.75 + .5 * vn(p[i] * .8)); k = e < d[i] + .10; mat[i[k]] = PUS; d[i] = smin(d[i], e, .35)
    F[:, 4] = np.where(mat == BOIL, 9, np.minimum(edge, 9)); F[:, 0] = ss(.34, .02, b) * (mat == SCALE); F[:, 1] = hs[:, 0]; F[:, 2] = back; F[:, 3] = bel; F[:, 10] = lim
    # 口腔、鼻孔、眼窩、耳縫
    if (z > 78).any():
        q = shut(p); mq0 = m[:, 0]; gate = (z > 82) & (hd > .5) & (np.abs(d) < 3); jag = (n2 - .5) * 1.2; wedge = ((y < at(UB, z) + .5 + jag) | (m[:, 0] < at(UW, z) - 3.4) & (z < 149) & (y < at(UB, z) + 6)) & ((q[:, 1] > at(LT, q[:, 2]) - .5 + jag) | (mq0 < at(LW, q[:, 2]) - 3.2) & (q[:, 2] < 146) & (q[:, 1] > at(LT, q[:, 2]) - 6)); mo = gate & wedge; mat = np.where(mo, MOUTH, mat); F[:, 4] = np.where(mo, np.minimum(np.abs(y - at(UB, z) - 1.0), np.abs(q[:, 1] - at(LT, q[:, 2]) + 1.0)), F[:, 4]); d = d + mo * (h * .8 + (ridge(p * A(.25, .8, .8) + 3) - .6) * .35 * ss(150, 100, z) + (np.abs(np.sin(z * 1.1 + n2 * 4)) - .6) * .30 * (up < lo) * (m[:, 0] < 6)) + mo * (n2 - .5) * .6
        g = np.where(up < lo, np.abs(y - at(UB, z) - .2), np.abs(q[:, 1] - at(LT, q[:, 2]) + .2)); d = d - .45 * E(g / 1.1) * (z > 100) * (m[:, 0] > 2) * (.5 + 1.0 * vn(p * .55)) # 牙齦隆起
        nose = ell(m, (3.4, 73.2, 150.6), (1.0, 1.9, 1.7), rot(-.5, .3, .3)); d = smax(d, -nose, .3); mat = np.where(nose < .12, MOUTH, mat); F[:, 8] = np.where(nose < .2, 1, F[:, 8])
        ec = A(*J['eyeL']); so = ell(m, ec + A(2.0, -.25, .5), (3.0, 1.45, 2.7), rot(0, 0, -.10)); eb = ball(m, ec, 2.45); d = smax(d, -so, .35); mat = np.where(so < .22, MOUTH, mat); F[:, 8] = np.where(so < .1, .6, F[:, 8]); mat = np.where(eb < d, EYE, mat); d = np.minimum(d, eb); q2 = m - ec; r = ln(q2 * A(.8, 1.35, .8)); d = d - hd * (.34 * np.sin(r * 2.7 + n2 * 4) * ss(2.4, 3.0, r) * ss(6.6, 4.0, r)) - .55 * E((so - .45) / .40) * hd
        ear = cap(m, (13.4, 79.4, 104), (15.2, 77.6, 97), .55, .4); d = smax(d, -ear, .5)
    if not fine: return d, mat, F
    sc = mat == SCALE; e = 1 - F[:, 0]; d = d + sc * ((ridge(p * .85 + n1[:, None] * 3) - .6) * .22 + .26 * ss(.86, .97, ridge(p * .36 + hs[:, :1] * 9 + 2)) + (ridge(p * 2.6) - .6) * .10 + (vn(p * 5.) - .5) * .07)
    d = d + (mat == PALE) * ((ridge(p * 1.0 + n1[:, None] * 2) - .6) * .22 + (ridge(p * 3.2) - .6) * .07 + (vn(p * 5) - .5) * .05) + (mat == BOIL) * ((fbm(p * .9) - .5) * .30 - .10 * ss(.88, .97, ridge(p * .55 + 3))) + (mat == PUS) * (vn(p * 2.4) - .5) * .16 + (mat == MOUTH) * ((ridge(p * 1.4) - .6) * .16 + (vn(p * 4) - .5) * .06)
    return d, mat, F
WITH_HORNS = True

# ── 顏色（線性） ──
def paint(p, n, mat, F, ao):
    x, y, z = p.T; a, b, c = fbm(p * .07 + 1), fbm(p * .30 + 5), fbm(p * 1.9 + 2, 3); gr, hs, back, bel, edge, fg, fh, T, hole, cr, lim, tip = F.T; hd = ss(86, 98, z); under = ss(10, -22, y - 46 - .10 * z + (a - .5) * 34) * (1 - hd); q = shut(p); jawu = hd * ss(56, 46, q[:, 1]) * (z > 86)
    dark, mid, tan = A(.040, .038, .038), A(.086, .069, .055), A(.180, .134, .090)
    s = mix(dark * (.75 + .6 * hs[:, None]), mid * (.8 + .4 * hs[:, None]), np.clip((1 - back) * ss(.30, .62, a * .55 + b * .45 + .16 * under + .10 * lim + .08 * hd), 0, 1)); s = mix(s, tan * (.72 + .5 * hs[:, None]), np.clip(np.maximum(np.maximum(bel, under * .72 * (1 - .3 * lim)), jawu * .55) * (.55 + .7 * b), 0, 1)); s = mix(s, A(.125, .086, .062), ss(.52, .72, fbm(p * .5 + 31)) * .5 * (1 - .5 * back))
    s = mix(s, A(.165, .150, .135), ss(.62, .95, ao) * ss(.42, .62, c) * (1 - gr) * .42); s = mix(s, A(.21, .185, .155), cr * ss(.4, .7, c) * .4); s = mix(s, A(.026, .020, .017), gr * .85); s = mix(s, A(.105, .048, .036), ss(.57, .70, fbm(p * .17 + 77)) * .50); s = mix(s, A(.150, .040, .034), ss(3.8, .1, edge) * ss(.30, .55, b) * .85)
    mu = mix(A(.150, .030, .029), A(.062, .013, .016), ss(.25, .80, fh)); mu = mix(mu, A(.030, .008, .010), ss(.45, .95, fg) * .9); mu = mix(mu, A(.24, .125, .10), ss(.50, .25, fg) * ss(.48, .70, c) * .45); mu = mix(mu, A(.045, .010, .012), ss(1.6, 0, edge) * .7)
    pa = mix(A(.300, .212, .150), A(.165, .108, .076), ss(.36, .64, b)); pa = mix(pa, A(.270, .100, .080), ss(.52, .72, fbm(p * .22 + 12)) * .65); pa = mix(pa, A(.17, .085, .10), ss(.90, .98, ridge(p * .20 + b[:, None])) * .5); pa = mix(pa, A(.150, .035, .030), np.maximum(ss(1.8, 0, edge) * .75, ss(.05, .5, hole) * .8)); pa = mix(pa, A(.022, .007, .007), ss(.55, .95, hole))
    bo = mix(A(.120, .024, .036), A(.215, .052, .052), fh); bo = mix(bo, A(.045, .010, .020), ss(.42, .02, T) * .92); bo = mix(bo, A(.40, .21, .12), ss(.74, 1., T + (b - .5) * .5) * ss(.35, .8, fh) * .75); bo = mix(bo, A(.075, .014, .024), (ss(.88, .97, ridge(p * .55 + 3)) * .7 + ss(.9, .98, ridge(p * 1.2 + 8)) * .4) * (1 - .5 * T)); bo = mix(bo, mix(A(.074, .049, .039), A(.137, .091, .073), b), ss(.62, .10, T + (b - .5) * .8) * .8); bo = mix(bo, A(.13, .02, .02), ss(0, .8, hole) * .7)
    pu = mix(A(.40, .28, .13), A(.24, .085, .055), ss(.38, .62, c)); pu = mix(pu, A(.10, .02, .018), ss(.45, .65, b) * .7)
    mo = mix(A(.250, .125, .110), A(.150, .062, .060), ss(.35, .65, b)); mo = mix(mo, A(.20, .16, .145), ss(.50, .70, fbm(p * .24 + 6)) * .45); mo = mix(mo, A(.085, .018, .020), ss(118, 92, z) * .8); mo = mix(mo, A(.025, .008, .008), np.maximum(ss(.2, .9, hole), ss(100, 88, z) * .85)); mo = mix(mo, A(.145, .035, .032), ss(1.4, .2, edge) * .6)
    to = mix(A(.150, .085, .042), A(.440, .350, .215), ss(.12, .50, tip + (c - .5) * .3)); to = mix(to, A(.095, .050, .026), ss(.55, .72, fbm(p * A(1.6, .35, 1.6) + 3)) * .6); to = mix(to, A(.11, .02, .016), ss(.36, .18, tip) * .55); cl = mix(A(.060, .044, .034), A(.270, .200, .130), ss(.28, .9, tip + (c - .5) * .35)); cl = mix(cl, A(.05, .035, .026), ss(.5, .7, ridge(p * A(1.2, .5, .5))) * .45)
    e = np.stack([np.abs(x), y, z], -1) - A(*J['eyeL']); e = (e / (ln(e)[:, None] + 1e-6)) @ EYEQ; t = ln(e[:, :2]); ey = mix(A(.42, .17, .025), A(.16, .045, .010), ss(.30, .62, t) + (ridge(np.stack([np.arctan2(e[:, 1], e[:, 0]) * 5, t * 2, t * 0], -1)) - .6) * .8); ey = mix(ey, A(.05, .02, .012), ss(.62, .72, t)); ey = mix(ey, A(.004, .003, .003), ss(.02, -.02, np.abs(e[:, 0]) - .11 * np.sqrt(np.clip(1 - (e[:, 1] / .58) ** 2, 0, 1))))
    o, r = s, .74 + .16 * c - .10 * ss(.7, 1, ao) * (1 - gr)
    for i, col, ro in ((RAW, mu, .36), (PALE, pa, .58), (BOIL, bo, .40), (PUS, pu, .22), (MOUTH, mo, .34), (TOOTH, to, .38), (CLAW, cl, .48), (EYE, ey, .16)): k = mat == i; o = np.where(k[:, None], col, o); r = np.where(k, ro + .12 * c, r)
    # 傷口往下流的血、嘴邊的汙血
    dr = ss(.55, .70, vn(np.stack([x * .55 + b * 2, y * .05, z * .55 + a * 3], -1)) * .7 + c * .32) * ss(14, 2, edge) * ss(.40, .55, fbm(p * .06 + 90)); o = mix(o, A(.070, .012, .010), dr * .75 * np.isin(mat, (SCALE, PALE))); r = r - .18 * dr
    g = hd * ss(.44, .62, b) * ss(9, 2, np.abs(np.where(q[:, 1] < 57, q[:, 1] - at(LT, q[:, 2]), y - at(UB, z)))) * (mat == SCALE); o = mix(o, A(.085, .018, .014), g * .55)
    return o * (.80 + .40 * c)[:, None] * (.20 + .80 * ao)[:, None], r + (.95 - r) * ss(.40, .10, ao)

# ── 綁定 ──
def weights(P, adj=None):
    P = P.astype(np.float32); W = np.zeros((len(P), len(ID))); x, y, z = P.T; m = np.stack([np.abs(x), y, z], -1); R = x < 0; _, body, leg, up, lo, _ = base(P)
    def put(b, w):
        if b.endswith('L'): W[:, ID[b]] += w * ~R; W[:, ID[b[:-1] + 'R']] += w * R
        else: W[:, ID[b]] += w
    lw = ss(3, -3, leg - body); fr = z > -12; rest = np.ones(len(P))
    for sel, ch, kn in ((fr, ('armL', 'foreL', 'handL'), 5.5), (~fr, ('thighL', 'shinL', 'footL'), 6.)):
        a, b, c = (J[k] for k in ch); u1, u2 = un(b - a), un(c - b); t1, t2, t3 = (m - a) @ u1, (m - b) @ u2, (m - c) @ u2; k = sel * lw * ss(-9, 8, t1); e = ss(-kn, kn, t1 - np.linalg.norm(b - a)) * ss(-kn - 3, kn, t2 + 2); h = np.maximum(ss(-4, 3, t3) * fr, ss(15, 9, y) if ch[0] == 'thighL' else ss(9, 4, y)); e = np.maximum(e, ss(20, 13, y)); put(ch[0], k * (1 - e)); put(ch[1], k * e * (1 - h)); rest = rest - k
        if ch[0] == 'armL':
            toe = np.full((len(P), 5), 99.); T = np.zeros((len(P), 5))
            for i, t in enumerate(FRONT):
                for j, (s, q) in enumerate(((t[0], t[1]), (t[1], t[2]), (t[2], t[2] + un(t[2] - t[1]) * 6))): v = q - s; g = (m - s) @ v / (v @ v); o = ln(m - s - np.clip(g, 0, 1)[:, None] * v) - TR[i][0]; n = o < toe[:, i]; T[n, i] = j + np.clip(g[n], 0, 1); toe[n, i] = o[n]
            w = np.exp(-(toe - toe.min(1, keepdims=True)) / .8); w /= w.sum(1, keepdims=True); on = ss(2.0, .2, toe.min(1)); put('handL', k * e * h * (1 - on))
            for i in range(5): t = T[:, i]; q = [ss(.0, .5, t), ss(.75, 1.25, t), ss(1.75, 2.25, t)]; f = k * e * h * on * w[:, i]; put('handL', f * (1 - q[0])); put(f'f{i + 1}1L', f * q[0] * (1 - q[1])); put(f'f{i + 1}2L', f * q[1] * (1 - q[2])); put(f'f{i + 1}3L', f * q[2])
        else: q = ss(-52, -45, z); put('footL', k * e * h * (1 - q)); put('toeL', k * e * h * q)
    c = rest * .55 * ss(8, 20, m[:, 0]) * ss(18, 34, z) * ss(60, 46, z) * ss(26, 44, y); put('clavL', c); rest = rest - c
    ax = ['tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck', 'head']; g = np.ones(len(P))
    for i in range(len(ax) - 1, 0, -1): b = ax[i - 1] if ax[i].startswith('t') or ax[i] == 'hips' else ax[i]; j = J[b][2]; w = {'head': 9}.get(ax[i], 11 if ax[i][0] in 'schn' else 9); s = ss(j - w, j + w, z); put(ax[i], rest * g * s); g = g * (1 - s)
    put('tail5', rest * g); q = shut(P)[:, 2]; j = ss(1.6, -1.6, lo - up) * ss(80, 98, q) * ss(76, 92, z) * np.where(y > 60, ss(66, 60, y), 1); hw = W[:, ID['head']] + W[:, ID['neck']] * .55; W[:, ID['jaw']] = hw * j; W[:, ID['head']] *= 1 - j; W[:, ID['neck']] *= 1 - .55 * j; return W / W.sum(1, keepdims=True)
def relax(W, F, n=5):
    from scipy.sparse import coo_matrix
    N = len(W); i = np.r_[F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]]; j = np.r_[F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]]; M = coo_matrix((np.ones(len(i)), (i, j)), (N, N)).tocsr(); M.data[:] = 1; D = np.maximum(np.asarray(M.sum(1)).ravel(), 1)
    for _ in range(n): W = .5 * W + .5 * (M @ W) / D[:, None]
    return W

# ── 輸出 ──
def dense(P):
    """頭與腳多分一些面與貼圖"""
    z = P[:, 2]; k = ss(84, 100, z) * .75 + .32 * ss(52, 62, z) * ss(100, 84, z); o = P.copy(); o[:, 2] = z + .75 * np.where(z > 84, (z - 84) * np.clip((z - 84) / 32, 0, 1), 0); c = A(0, 62, 0); o[:, :2] = c[:2] + (P[:, :2] - c[:2]) * (1 + k)[:, None]; f = ss(14, 8, P[:, 1]) * (np.abs(P[:, 0]) > 14) * (z > -90) * (z < 80); s = np.sign(P[:, 0]); q = A(35, 0, 0)[None] * np.stack([s, 0 * s, 0 * s], 1); o[:, 0] += f * (P[:, 0] - q[:, 0]) * .35; o[:, 1] = np.where((z < 80), P[:, 1] - ss(14, 0, P[:, 1]) * 4 * (np.abs(P[:, 0]) > 14) * (z > -90), o[:, 1]); return o
def pool(): K.POOL = mp.get_context('fork').Pool(int(os.environ.get('JOBS', 2)))
def init():
    seed_boils(); dentition(); claws(); K.field, K.paint = field, paint; K.look.__defaults__ = (((.7, .30), (2.2, .35), (6., .35)),); np.seterr(all='ignore')
def main(size, bind):
    global WITH_HORNS
    f = os.environ.get('CACHE', '/tmp') + '/croc_mesh.npz'
    if not bind:
        WITH_HORNS = False; pool(); P, F = X.mesh((-56, -1.5, -194), (56, 99, 160), .62, int(os.environ.get('FACES', 21500)), dense, True); own = [None] * len(P); K.POOL.close(); WITH_HORNS = True; pool(); n0 = len(P)
        for h in HORNS: V, G = h.mesh(6 if h.kind == 'tooth' else 7, (0, 2, 3, 4) if h.L > 3.4 else (0, 2, 4)); F = np.concatenate([F, G + len(P)]); P = np.concatenate([P, V]); own += [h.owner] * len(V)
        W = relax(weights(P[:n0]), F[(F < n0).all(1)]); W = np.concatenate([W, np.zeros((len(P) - n0, len(ID)))])
        for i in range(n0, len(P)): W[i, ID[own[i]]] = 1
        Nm = K.normal(P.astype(np.float32), .45, False)
        for i in range(n0, len(P)): pass
        fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); g = np.zeros_like(P, dtype=float); [np.add.at(g, F[:, k], fn) for k in range(3)]; g /= ln(g)[:, None] + 1e-9; Nm[n0:] = g[n0:]; bad = (Nm * g).sum(1) < .2; Nm[bad] = g[bad]
        v, F, U = K.unwrap(dense(P), F, size); P, Nm, W = P[v], Nm[v], W[v]; print('頂點', len(P), '面', len(F), flush=True); np.savez(f, P=P, N=Nm, U=U, F=F, W=W, own=np.array([o or '' for o in own])[v])
        for im, s, q in zip(K.textures(P, F, U, Nm, size, .07), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/croc_{s}.webp', quality=q, method=6)
    q = np.load(f); P, Nm, U, F, W, own = (q[k] for k in ('P', 'N', 'U', 'F', 'W', 'own')); out = b''
    if bind: # 展開後的頂點在接縫處重複，先併回再平滑
        u, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True); inv = inv.ravel(); G = inv[F]; k = np.ones(len(u), bool); k[inv[own != '']] = False; w = weights(u.astype(np.float32)); w = relax(w, G[k[G].all(1)]); W = w[inv]
        for i in np.flatnonzero(own != ''): W[i] = 0; W[i, ID[own[i]]] = 1
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    b, w = X.quant(W); x = P / 100; lo, hi = x.min(0), x.max(0); part = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(Nm * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    kid = dict(hips='spine1', spine1='spine2', spine2='chest', chest='neck', neck='head', clavL='armL', armL='foreL', foreL='twistL', twistL='handL', handL='f31L', thighL='shinL', shinL='footL', footL='toeL', tail1='tail2', tail2='tail3', tail3='tail4', tail4='tail5'); rest, tip = [], []
    for n in BONES: l = n[:-1] + 'L' if n.endswith('R') else n; s = A(-1, 1, 1) if n.endswith('R') else A(1, 1, 1); rest.append([round(float(v) / 100, 5) for v in J[l] * s]); tip.append([round(float(v) / 100, 5) for v in (TIP[l] if l in TIP else J[kid[l]]) * s])
    json.dump(dict(height=.95, rest=rest, tip=tip, parts=dict(skin=part)), open(f'{ROOT}/src/assets/ext/croc.json', 'w')); open(f'{ROOT}/src/assets/ext/croc.bin', 'wb').write(out); print('完成', len(P), len(F), len(out))

# ── 預覽：直接對距離場成像。(目標, 半高, 左右角度, 俯角, 寬高) ──
VIEWS = dict(body=[((0, 50, -18), 62, 90, 4, (900, 330)), ((0, 46, 20), 60, 28, 8, (560, 480)), ((0, 50, -40), 74, 215, 14, (640, 480))], head=[((4, 58, 118), 34, 60, 4, (640, 480)), ((0, 58, 110), 32, 12, 8, (520, 480))], side=[((20, 50, 40), 42, 90, 4, (760, 460)), ((20, 40, -60), 42, 90, 4, (900, 460))], other=[((0, 50, -18), 62, -90, 4, (900, 330)), ((0, 90, -20), 60, 90, 80, (900, 330))], neck=[((14, 58, 78), 20, 75, 4, (640, 560))], foot=[((35, 12, 42), 20, 50, 18, (520, 460)), ((30, 45, -20), 20, 90, 4, (520, 460))])
def render(out, views, k=1.):
    ims = []
    for c, half, yaw, pit, (w, h_) in views:
        w, h_ = int(w * k), int(h_ * k); Q = rot(np.radians(pit), np.radians(yaw), 0); X_, Y = np.meshgrid(((np.arange(w) + .5) / w * 2 - 1) * half * w / h_, (1 - (np.arange(h_) + .5) / h_ * 2) * half); o = (np.stack([X_, Y, 0 * X_ + 230], -1).reshape(-1, 3) @ Q.T + A(*c)).astype(np.float32); v = (A(0, 0, -1) @ Q.T).astype(np.float32); lo, hi = A(-58, -1, -195), A(58, 100, 160)
        with np.errstate(all='ignore'): i1, i2 = (lo - o) / (v + 1e-9), (hi - o) / (v + 1e-9)
        t0 = np.minimum(i1, i2).max(1); t1 = np.maximum(i1, i2).min(1); t = t0.astype(np.float32); live = np.flatnonzero(t1 > t0); hit = np.zeros(len(o), bool)
        for _ in range(90):
            d = K.dist(o[live] + v * t[live, None]); t[live] += np.clip(d * .6, 0, 12); ok = d < half * .003; hit[live[ok]] = True; live = live[~ok & (t[live] < t1[live])]
            if not len(live): break
        p = o[hit] + v * t[hit, None]; n, col, r = K.look(p, max(.05, half * .0018)); im = np.full((len(o), 3), .025, np.float32); L = 0
        for l, s in (((.4, .8, .7), A(2.0, 1.9, 1.7)), ((-.8, .3, .4), A(.6, .7, .9))): l = A(*l) / np.linalg.norm(l) @ Q.T; g = l - v; g = g / np.linalg.norm(g); L = L + s * np.clip(n @ l, 0, 1)[:, None] * (col * 1.7 + .12 * (1 - r)[:, None] * (np.clip(n @ g, 0, 1) ** 24)[:, None] * 3)
        im[hit] = L + col * .45; ims.append(Image.fromarray((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8).reshape(h_, w, 3)))
    W_ = sum(i.size[0] for i in ims); S = Image.new('RGB', (W_, max(i.size[1] for i in ims))); at_ = 0
    for i in ims: S.paste(i, (at_, 0)); at_ += i.size[0]
    S.save(out)
if __name__ == '__main__':
    init(); np.seterr(all='ignore')
    if sys.argv[1:2] == ['--preview']: pool(); render(sys.argv[2], [q for v in (sys.argv[3:] or ['body']) for q in VIEWS[v]], float(os.environ.get('SCALE', 1)))
    else: main(int(sys.argv[1]) if sys.argv[1:2] and sys.argv[1].isdigit() else 2048, '--bind' in sys.argv)
