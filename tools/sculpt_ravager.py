"""雕塑裂爪（第二隻 Boss）→ src/assets/ext/ravager.bin/.json、tools/tex/ravager_{a,n,r}.webp

用法：python3 tools/sculpt_ravager.py [貼圖邊長]（只看造型：--preview <圖檔> [body|face|hand|back…]；只重算綁定：--bind）；之後依序執行 node tools/pack_ext.mjs ravager、node tools/bake_maps.mjs ravager
身體由一束束肌肉組成，骨甲是沿著皮膚長出、後緣翹起的裂片；左手、腳掌與頭骨的底形取自 src/assets/humans.bin 的人體。
單位為公分，腳底為 y=0，+x 為角色左側。右臂（-x）是長滿骨甲的巨爪，左右手分開建，其餘左右共用再加上不對稱的骨甲與裂縫。
"""
import json, os, sys
import multiprocessing as mp
import numpy as np
from scipy.spatial import cKDTree
import sculpt_crawler as K, sculpt_axeman as X
from sculpt_crawler import A, ROOT, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn

mix = X.mix; un = lambda v: np.asarray(v, float) / np.linalg.norm(v); rng = np.random.default_rng(5); CACHE = os.environ.get('CACHE', '/tmp')
SKIN, RAW, BONE, CLAW, NAIL, EYE, VOID = range(7)
def frame(a, b): a = un(a); b = np.asarray(b, float); b = un(b - a * (a @ b)); return np.stack([a, b, np.cross(a, b)], 1)
# ── 骨架（身體左右對稱，手臂不對稱） ──
J = dict(hips=(0, 141, 0), spine1=(0, 152, 0), spine2=(0, 168, -1), chest=(0, 188, -3), neck=(0, 214, -4), head=(0, 225.5, 2.5), jaw=(0, 228, 6), clavL=(6, 208, 0), armL=(31.5, 202, -5), foreL=(42, 165.5, -8), handL=(55, 135, 4), thighL=(13, 138, 1), shinL=(19.5, 91, -.5), footL=(26, 15.5, -8),
         clavR=(-6, 208, 0), armR=(-33.5, 202, -5), foreR=(-52, 168, -9), handR=(-67, 132, 7)); J = {k: A(*v).astype(float) for k, v in J.items()}
MIR = A(-1, 1, 1).astype(float)
for b in ('thigh', 'shin', 'foot'): J[b + 'R'] = J[b + 'L'] * MIR
H = {b: X.BODY['rest'][i] for b, i in X.ID.items()}; HT = {b: X.BODY['tip'][i] for b, i in X.ID.items()}; TIP = {}
FT = 168.; FR = rot(0, .16, 0).astype(float); foot = lambda v: (np.asarray(v, float) - H['footL']) @ FR.T * FT + J['footL']
for s in 'LR': J['toe' + s] = foot(H['toeL']) * (MIR if s == 'R' else 1); TIP['toe' + s] = foot(HT['toeL']) * (MIR if s == 'R' else 1); J['twist' + s] = (J['fore' + s] + J['hand' + s]) / 2
# 右手：掌心朝內後方，食指在前；三節分別為掌骨外的兩節與長爪
CU, CS = un((-.10, -.96, .22)), un((.55, .06, .83)); CS = un(CS - CU * (CS @ CU)); CN = np.cross(CS, CU) * 1.; CN = CN if CN[0] > 0 else -CN # CN 為掌心方向
at = lambda u, s, n: J['handR'] + CU * u + CS * s + CN * n; cdir = lambda u, s, n: un(CU * u + CS * s + CN * n)
FU = un(J['handL'] - J['foreL'] + A(-2, -14, 0)); FS = un((-.30, .05, 1)); FS = un(FS - FU * (FS @ FU)); FN = np.cross(FU, FS); FN = FN if FN[0] < 0 else -FN; fat = lambda u, s, n: J['handL'] + FU * u + FS * s + FN * n # 左拳：前臂方向、食指側、掌心側
FIST = {f: ([fat(5, s * .55, -1.2), fat(14.6 + e, s, -1.6), fat(17.4 + e * .6, s * .97, 6.2), fat(9.6, s * .93, 9.2), fat(8.2, s * .9, 4.6)], [2.6 * k, 3.5 * k, 3.05 * k, 2.8 * k, 2.4 * k]) for f, s, e, k in ((2, 8.4, .2, 1.0), (3, 2.9, .9, 1.04), (4, -2.6, .2, 1.0), (5, -7.8, -1.1, .92))}
FIST[1] = ([fat(1, 5.5, 2.4), fat(6.5, 9.4, 6.0), fat(12.8, 8.0, 10.6), fat(14.4, 2.2, 12.6), fat(14.2, -.6, 12.4)], [3.4, 3.3, 3.0, 2.7, 2.0])
for f, (P_, _) in FIST.items(): J[f'f{f}1L'], J[f'f{f}2L'], J[f'f{f}3L'] = P_[1], P_[2], P_[3]; TIP[f'f{f}3L'] = P_[4]
FING = {} # 指 → 三節起點、爪尖、粗細
for f, s, l1, l2, l3, sp, r in ((2, 7.6, 11, 9, 26, .20, 3.0), (3, 2.6, 12.5, 10, 28, .05, 3.2), (4, -2.6, 11.5, 9.5, 26, -.10, 3.0), (5, -7.4, 9.5, 7.5, 19, -.26, 2.6)):
    a = at(17 - abs(s) * .25, s, 1.0); b = a + cdir(1, sp, -.10) * l1; c = b + cdir(1, sp * .8, .34) * l2; FING[f] = (a, b, c, c + cdir(1, sp * .3, .62) * l3, r)
a = at(6, 7.0, 2.5); b = a + cdir(.62, .62, .48) * 10.5; c = b + cdir(.92, .30, .42) * 8.5; FING[1] = (a, b, c, c + cdir(1, -.18, .22) * 20, 3.1)
for f, (a, b, c, t, r) in FING.items(): J[f'f{f}1R'], J[f'f{f}2R'], J[f'f{f}3R'] = a, b, c; TIP[f'f{f}3R'] = t
_B = np.frombuffer(X.BIN, np.uint16, X.BODY['pos']['body'][1], X.BODY['pos']['body'][0]).reshape(-1, 3) / 65535 * (np.array(X.BODY['hi']) - X.BODY['lo']) + X.BODY['lo']; _, _F, _I, _W = X.part('body')
EY = 235.6; HK = .985; HO = A(0, EY, 13.6) # 頭：axeman 人體頭骨的座標 → 本作
HX = .925; tohead = lambda p: ((p - HO) / HK * A(1 / HX, 1, 1) + A(0, X.EYE[1], X.EYE[2])).astype(np.float32)

# ── 手腳：人體網格 → 距離場 ──
class Grid(X.Grid):
    def __init__(s, name, P, F, lo, hi, step, h):
        from scipy.ndimage import gaussian_filter, spline_filter
        f = f'{CACHE}/rv_{name}.npz'; s.lo, s.step = A(*lo), step; s.n = np.ceil((A(*hi) - s.lo) / step).astype(int) + 1
        if os.path.exists(f): s.c = np.load(f)['c']; return
        r0 = np.random.default_rng(1); c = P[F].mean(1); F = F[(c > s.lo - 4).all(1) & (c < A(*hi) + 4).all(1)]; a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; n = np.cross(b - a, c - a); L = ln(n); n = n / (L[:, None] + 1e-12)
        i = np.repeat(np.arange(len(F)), r0.poisson(L / 2 * 3 / h ** 2)); r = r0.random((len(i), 2)); q = r.sum(1) > 1; r[q] = 1 - r[q]; S = a[i] + (b - a)[i] * r[:, :1] + (c - a)[i] * r[:, 1:]; n = n[i]; tree = cKDTree(S)
        g = np.stack(np.meshgrid(*[s.lo[k] + np.arange(s.n[k]) * step for k in range(3)], indexing='ij'), -1).reshape(-1, 3); d, j = tree.query(g, 32, workers=2); w = np.exp(-(d ** 2 - d[:, :1] ** 2) / (2 * h * h)); v = (w * ((g[:, None] - S[j]) * n[j]).sum(-1)).sum(1) / w.sum(1); v = np.where(np.abs(v) < d[:, 0] * .6, np.sign(v) * d[:, 0] * .6, v)
        s.c = spline_filter(gaussian_filter(np.clip(v, -9, 9).reshape(s.n), .6), 3).astype(np.float32); np.savez(f, c=s.c)
G = {}
def grids():
    P = foot(_B); q = P[(_B[:, 1] < .14) & (_B[:, 0] > 0)]; G['foot'] = Grid('foot', P, _F, q.min(0) - 3, q.max(0) + 3, .5, .5)
    G['head'] = X.Grid('head', (-2, 172, -16), (12, 214, 24), .25, .32); setup()

# ── 肌肉束：(控制點…, 粗細, 壓扁方向與倍率) ──
def limb(a, b, side):
    """沿肢體的座標：距離、角度（0 前、90 外側、180 後、-90 內側）、半徑"""
    u = un(b - a); f = un(A(0, 0, 1) - u * u[2]); s = np.cross(f, u); s = s * np.sign(s[0]) * side; return lambda t, ang, r: a + u * t + r * (np.cos(np.radians(ang)) * f + np.sin(np.radians(ang)) * s)
th, sh = limb(J['thighL'], J['shinL'], 1), limb(J['shinL'], J['footL'], 1); UA = {s: limb(J['arm' + s], J['fore' + s], q) for s, q in (('L', 1), ('R', -1))}; FA = {s: limb(J['fore' + s], J['hand' + s], q) for s, q in (('L', 1), ('R', -1))}
def bez(a, b, c, n=6): b = 2 * A(*b) - (A(*a) + A(*c)) / 2.; t = np.linspace(0, 1, n + 1)[:, None]; return ((1 - t) ** 2 * A(*a) + 2 * t * (1 - t) * b + t ** 2 * A(*c)).astype(np.float32)
MUS = []; GROUP = [0]
def mus(a, b, c, rs, side=2, red=0., n=6, group=None):
    """side：2 為左右都有，1 只在左，-1 只在右（座標一律直接用）"""
    if group is None: GROUP[0] += 1; group = GROUP[0]
    for m in ((1, -1) if side == 2 else (1,)):
        Q = bez(a, b, c, n) * A(m, 1, 1); r = np.interp(np.linspace(0, 1, n + 1), (0, .5, 1), rs).astype(np.float32); MUS.append((Q, r, group * m, Q.min(0) - r.max(), Q.max(0) + r.max()))
def fan(a0, a1, b0, b1, c0, c1, n, rs, side=2, red=0.):
    GROUP[0] += 1; g = GROUP[0]
    for t in np.linspace(0, 1, n): j = lambda q, r: A(*q) * (1 - t) + A(*r) * t + rng.uniform(-.5, .5, 3); mus(j(a0, a1), j(b0, b1), j(c0, c1), [r * rng.uniform(.92, 1.08) for r in rs], side, red, group=g)
# 頸
mus((5.6, 229, -1.5), (5.2, 219, 1.5), (1.6, 210, 8.5), (1.0, 2.1, 1.5)); mus((0, 224, 7.5), (0, 217, 7), (0, 210, 7), (3.4, 3.0, 2.4), 1); mus((3.8, 226, -6), (6.0, 217, -6), (13, 210, -4), (1.8, 2.9, 2.6)); mus((2.8, 228, -5), (3.4, 218, -8.5), (4.5, 206, -14), (2.2, 3.2, 3.2))
fan((4.2, 223, -5.5), (2, 196, -19), (15, 213.5, -8), (12, 198, -17), (31, 208.5, -6), (26, 202, -14), 5, (3.2, 4.6, 3.0)) # 斜方肌
mus((3, 184, -16.5), (1.8, 194, -19), (2.5, 206, -17), (2.2, 3.4, 3)) # 斜方肌下段
# 胸
fan((2.8, 208.5, 11.5), (2.6, 195.5, 18.5), (15, 207, 14.5), (14.5, 193.8, 20), (30, 204, 3), (30, 195, 3), 5, (2.6, 4.3, 3.2)); mus((4.5, 210.5, 9.5), (17, 211, 6.5), (30, 208, -1), (1.7, 1.9, 1.8)) # 胸大肌、鎖骨
# 前鋸肌、腹直肌、腹斜肌
for i, (y, z) in enumerate(((189, 9), (183.5, 10.5), (178, 11.5), (172.5, 12))): mus((25. - i * 2.2, y + 5.5, z - 11), (22.6 - i * 2.0, y + .5, z - 4), (17. - i * 1.2, y - 5.5 + i * .4, z + 2.6), (1.5, 2.6 - i * .15, 1.0))
for y, h, x, r in ((186.5, 3.6, 5.1, 4.3), (178.6, 3.4, 5.0, 4.3), (170.8, 3.3, 4.8, 4.2)): mus((x + .2, y + h * .62, 17.0), (x, y, 17.6), (x - .1, y - h * .62, 17.0), (r * .86, r, r * .86), n=3)
mus((4.6, 166.5, 16.5), (4.4, 156, 16.6), (2.8, 143, 13), (3.4, 4.2, 2.8))
fan((24, 181, 2), (20, 172, -9), (16.6, 167, 8), (16.6, 160, -4), (9, 148, 11), (18.6, 143, 1), 5, (2.2, 3.4, 1.8)); mus((20.5, 152, 1), (14, 145.5, 11), (5, 137.5, 13), (2.4, 2.3, 1.6)) # 髂嵴到恥骨的斜線
# 背
fan((3, 180, -16.5), (2.8, 156, -11), (19.5, 185, -16), (15.5, 168, -11), (31, 197, -9), (28.5, 189, -5), 6, (2.6, 5.0, 4.0)); mus((4.2, 196, -18), (4.0, 172, -13.5), (4.4, 146, -10.5), (3.2, 3.6, 2.6)) # 背闊肌、豎脊肌
fan((9, 201, -18), (9, 188, -18), (18, 200, -17.5), (18, 191, -17.5), (31, 201, -10), (30, 197, -10), 3, (3.4, 4.2, 2.8)) # 肩胛
# 臀與髖
fan((5, 151, -10), (5, 137.5, -9.5), (11.5, 146, -10.5), (11, 134, -10), (21, 140, -4), (18, 124, -6), 4, (3.4, 5.8, 4.)); mus((14.5, 153, -3), (18.5, 143, -.5), (22, 127, 1), (2.6, 4.6, 3.))
# 大腿
mus(th(-3, 18, 8), th(18, 10, 9.8), th(41, 3, 6.0), (3.2, 7.2, 2.4)); mus(th(0, 78, 7.), th(21, 64, 10.8), th(43, 42, 6.6), (4, 7.6, 2.5)); mus(th(16, -38, 7.5), th(32, -44, 8.6), th(45, -38, 5.8), (2.6, 6.2, 2.6)); mus(th(-7, 52, 11), th(14, -22, 12.2), th(50, -88, 7.6), (2.2, 2.5, 1.5))
mus(th(0, -85, 7.), th(15, -88, 7.8), th(40, -98, 6), (6, 5.6, 2.4)); mus(th(3, 142, 8), th(21, 136, 9.6), th(53, 118, 7.2), (5, 6.6, 1.9)); mus(th(3, -142, 7.4), th(21, -142, 9.2), th(53, -122, 7.), (5, 6.3, 1.9)); mus(th(3, 178, 7), th(22, 178, 8.4), th(40, 178, 6), (4.6, 5, 2.4)); mus(th(-9, 85, 8.), th(14, 94, 13.4), th(44, 92, 8.4), (2.4, 3., 1.4))
# 膝與小腿
mus(th(40, 0, 6.2), th(46.5, 0, 7.6), sh(4, 0, 6.4), (2.4, 4.0, 2.4)); mus(sh(2, 0, 7), sh(7, 2, 6.8), sh(13, 4, 5.8), (1.6, 2.0, 1.5)); mus(th(44, 48, 7), th(49, 45, 7), sh(6, 38, 6.4), (2., 2.8, 1.9)); mus(th(44, -48, 7), th(49, -48, 7), sh(6, -42, 6.4), (2.2, 3., 2.))
mus(sh(-5, -148, 5.5), sh(14, -150, 11.6), sh(39, -168, 6.4), (2.8, 7.4, 1.8)); mus(sh(-5, 146, 5.5), sh(12, 144, 11.2), sh(34, 166, 6.4), (2.8, 7.2, 1.8)); mus(sh(4, 26, 5.4), sh(19, 24, 6.2), sh(56, -14, 4.6), (2.8, 4.3, 1.5)); mus(sh(1, 82, 6), sh(16, 84, 7.4), sh(54, 118, 4.6), (2.6, 4.7, 1.5)); mus(sh(8, -84, 6), sh(27, -88, 6.4), sh(56, -124, 4.6), (2.6, 4.2, 1.6)); mus(sh(12, 112, 7), sh(28, 116, 7), sh(50, 150, 5), (2.4, 3.8, 1.8)); mus(sh(30, 178, 7), sh(46, 179, 6.2), sh(69, 180, 6.4), (3, 2.0, 2.4))
# 手臂：左臂正常粗壯；右臂更粗，大半被骨甲蓋住
for s, q, k in (('L', 1, 1.1), ('R', -1, 1.18)):
    ua, fa, S = UA[s], FA[s], A(q, 1, 1); g = lambda *r: [v * k for v in r]
    fan(S * A(18, 209, 5), S * A(20, 206, -16), S * A(33.5, 208.5, 6.5), S * A(33.5, 208.5, -13), ua(17, 45, 7.8 * k), ua(17, 130, 7.2 * k), 5, g(2.8, 5.5, 2.4), q); mus(S * A(29, 211, -4), S * A(39.5, 205, -5), ua(19, 88, 8.4 * k), g(3, 5.8, 2.2), q)
    mus(ua(4, 12, 4 * k), ua(20, 8, 5.6 * k), ua(36, 2, 4 * k), g(2.6, 5.0, 2.), q); mus(ua(4, -35, 4 * k), ua(20, -30, 5.4 * k), ua(36, -12, 3.6 * k), g(2.6, 4.5, 1.9), q); mus(ua(3, 168, 5 * k), ua(17, 168, 6.2 * k), ua(36, 178, 4.4 * k), g(3, 5.1, 2.1), q); mus(ua(6, 118, 5 * k), ua(18, 116, 6.4 * k), ua(35, 140, 4.4 * k), g(2.6, 4.5, 2.), q); mus(ua(4, -135, 5 * k), ua(18, -138, 5.8 * k), ua(35, -160, 4.2 * k), g(2.6, 4.4, 2.), q); mus(ua(15, 64, 5 * k), ua(26, 58, 5.8 * k), ua(40, 46, 5 * k), g(2., 3.8, 2.4), q)
    mus(ua(33, 180, 5), ua(38, 180, 5.6), fa(4, 178, 5.6), g(2, 2.7, 2.), q)
    for a, r, t0, e in ((10, 4.6, -4, 36), (55, 5.0, -10, 34), (98, 4.6, -5, 36), (140, 4.2, -1, 37), (185, 4.0, 0, 37), (232, 4.3, -1, 36), (300, 4.7, -4, 35)): mus(fa(t0, a, 4.6 * k), fa(11 + rng.uniform(-1.5, 2), a + 6, 5.4 * k), fa(e, a + 24, 3.8 * k), g(2.6, r, 1.5), q)
def muscles(p, d, k=2.1, inner=4.6):
    """疊上所有肌束：同一塊肌肉的束先融成一片，肌肉與肌肉之間才留溝。回傳距離、纖維座標（以肌束軸心為原點，沿走向拉長）、肌肉表面的比例與溝的距離"""
    U = p * A(1, .1, 1); near = np.full_like(d, 9.); sec = near.copy(); lim = (np.maximum(d, 0) + 3) ** 2; MUS.sort(key=lambda q: q[2]); cur = None; acc = None; base = d.copy()
    def close():
        nonlocal near, sec
        if cur is None: return
        d[:] = smin(d, acc, k); j = acc < near; sec[:] = np.where(j, near, np.minimum(sec, acc)); near[:] = np.where(j, acc, near)
    best = np.full_like(d, 9.)
    for k0, (Q, r, grp, lo, hi) in enumerate(MUS):
        if grp != cur: close(); cur = grp; acc = np.full_like(d, 60.)
        o = np.maximum(np.maximum(lo - p, p - hi), 0); i = np.flatnonzero((o * o).sum(-1) < lim)
        if not len(i): continue
        q = p[i]; e = np.full(len(i), 9e3, np.float32); l = 0.; Gs = []; C = []
        for a, b, s, t in zip(Q, Q[1:], r, r[1:]): v = b - a; h = np.clip(((q - a) @ v) / (v @ v), 0, 1); c = q - a - h[..., None] * v; g = ln(c) - s - (t - s) * h; e = np.minimum(e, g); L = float(ln(v)); Gs.append(g); C.append(c + grp * 17.3 + ((l + h * L) * .06)[:, None]); l += L
        o = [np.exp(np.clip((e - g) / 1.0, -30, 0)) for g in Gs]; u = (sum(a[:, None] * c for a, c in zip(o, C)) / sum(o)[:, None]).astype(np.float32); j = e < best[i]; best[i[j]] = e[j]; U[i[j]] = u[j]; acc[i] = smin(acc[i], e, inner)
    close(); return d, U, ss(2.4, .2, near), sec - near
def trunk(m):
    """肌肉底下的體積（左右對稱）"""
    d = ell(m, (0, 190, -.5), (26.5, 24, 18.5)); d = smin(d, ell(m, (0, 165, 3), (15.6, 24, 14.8)), 5.); d = smin(d, ell(m, (0, 146, 1), (19.5, 14, 13)), 5.); d = smin(d, cap(m, (0, 206, -6), (27, 204, -5), 9.5, 7.5), 5.); d = smin(d, cap(m, (0, 208, -4), (0, 226, 1.0), 8.0, 6.2), 4.); d = smin(d, ell(m, (0, 136.5, 2), (10, 8, 11)), 4.); d = smin(d, cap(m, (0, 152, -8), (0, 138, -9), 5.5, 6), 4.)
    d = smin(d, cap(m, th(-2, 0, 0), th(44, 0, 0), 13., 7.2), 3.); d = smin(d, cap(m, sh(-3, 0, 0), sh(20, 180, 2), 7.6, 7.6), 2.5); return smin(d, cap(m, sh(20, 180, 2), sh(73, 0, 0), 7.4, 4.3), 2.5)
def arms(p):
    d = np.full(len(p), 60., np.float32)
    for s, k in (('L', 1.), ('R', 1.16)):
        a, b, c = J['arm' + s], J['fore' + s], J['hand' + s]; w = b + (c - b) * .32; e = smin(smin(cap(p, a, b, 8. * k, 6.4 * k), cap(p, b, w, 6.8 * k, 7.6 * k), 2.), cap(p, w, c, 7.6 * k, 5.4 * k), 2.); d = np.minimum(d, e)
    return d
# 右手的皮肉部分（骨甲與長爪另外疊上）
def fist(p):
    d = cap(p, fat(-3, 0, 0), fat(6, 0, .5), 5.6, 6.0); d = smin(d, ell(p, fat(9, .3, 1.6), (10.0, 7.2, 5.2), np.stack([FS, FU, FN], 1).astype(np.float32)), 2.5)
    for f in (5, 4, 3, 2, 1):
        P, w = FIST[f]; e = np.full(len(p), 60., np.float32)
        for a, b, s, t in zip(P, P[1:], w, w[1:]): e = smin(e, cap(p, a, b, s * .92, t * .92), .5)
        for a, s in zip(P[1:4], w[1:4]): e = smin(e, ln(p - A(*a)) - s * 1.04, .9)
        d = smin(d, e, .7 if f > 1 else .5)
    return d
def claw_hand(p):
    d = cap(p, at(-3, 0, 0), at(8, 0, 0), 5.6, 6.2); d = smin(d, ell(p, at(10, .2, 0), (10.2, 9.4, 4.7), HF), 2.5); d = smin(d, cap(p, at(3, 3, 2), at(8, 7.2, 3), 4.2, 3.6), 2.)
    for f, (a, b, c, t, r) in FING.items():
        e = smin(cap(p, a, b, r * 1.02, r * .86), cap(p, b, c, r * .92, r * .82), .5); e = smin(e, ln(p - A(*b)) - r * 1.02, .8); e = smin(e, ln(p - A(*a)) - r * 1.12, 1.); d = smin(d, e, 1.1 if f > 1 else 1.6)
    return d
HF = np.stack([CS, CU, CN], 1).astype(np.float32)
NAILS = []
for f, (a, b, c, t, r) in FING.items(): # 長爪：由指節長出，往掌心彎，截面略扁
    u = un(t - c); NAILS.append((bez(c - u * 2.5, (c + t) / 2 - CN * (3.6 if f > 1 else 3.0) + u * 0, t, 9), np.interp(np.linspace(0, 1, 10), (0, .12, .5, 1), (r * .80, r * .88, r * .60, .12)).astype(np.float32)))

def flesh(p):
    """皮膚表面，不含骨甲與裂縫。回傳距離、纖維座標、肌肉比例、肌束間距"""
    x, y, z = p.T; m = np.stack([np.abs(x), y, z], -1); d = smin(trunk(m), arms(p), 3.); d, U, mk, gap = muscles(p, d)
    mx = x + (vn(p * .13 + 5) - .5) * 2.6; d = d + .55 * np.exp(-(mx / 1.3) ** 2) * ss(163, 176, y) * ss(208, 200, y) * (z > 8) + .8 * np.exp(-(mx / 1.8) ** 2) * ss(148, 156, y) * ss(208, 200, y) * (z < -4) # 胸腹中線、背脊溝
    d = d + 1.8 * np.exp(-(ln((p - A(0, 158.5, 21)) / A(1.2, 1.6, 4))) ** 2) # 肚臍
    i = np.flatnonzero(y > 212)
    if len(i): # 頭：人體頭骨再削瘦
        q = tohead(p[i]); v = q[:, 1] - X.EYE[1]; q[:, 0] *= 1 + .16 * ss(-4.5, -12, v); q[:, 2] -= (.5 * ss(-4.5, -8, v) + .5 * ss(-8.6, -11.5, v)) * ss(-9, 1, q[:, 2] - X.EYE[2]); h = X.G['head'] if 'head' in X.G else G['head']; e = h(np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1)); e = smax(face(q, e) * HK, 216.5 - y[i] + .22 * (z[i] - 2), 2.); d[i] = smin(d[i], e, 2.2)
    i = np.flatnonzero(x > 40)
    if len(i): # 左手
        d[i] = smin(d[i], fist(p[i]), 1.8)
    i = np.flatnonzero(x < -44)
    if len(i): d[i] = smin(d[i], claw_hand(p[i]), 2.2)
    i = np.flatnonzero(y < 46)
    if len(i): # 腳：小腿末端、跟腱、內外踝與足背融成一體
        q = m[i]; c = J['footL']; g = np.where(y[i] < 26, G['foot'](q), 9.) - .2 + 14 * ss(12, 24, y[i]); e = smin(d[i] + 14 * ss(12, 5, y[i]), g, 5.); t = cap(q, c + A(.2, 32, -3.6), c + A(.4, -3, -6.8), 1.5, 2.8); t = smin(t, cap(q, c + A(0, 14, -.5), c + A(0, 1, 3.5), 3.6, 3.7), 3.)
        t = np.minimum(t, np.minimum(ln(q - c - A(4.2, 1.2, -.8)) - 2.1, ln(q - c - A(-4.2, 2.4, .6)) - 2.1)); d[i] = d[i] + (smin(e, t, 2.6) - d[i]) * ss(46, 36, y[i])
    return np.maximum(d, -y), U, mk, gap
def face(q, d):
    """嚴峻的臉：眉骨壓低、眼窩深、顴骨突出、臉頰凹、嘴緊閉"""
    ex, ey, ez = X.EYE; m = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1); L = lambda a, b, c: (a, ey + b, ez + c)
    d = smin(d, cap(m, L(.9, .40, .95), L(5.0, 2.40, -1.25), 1.25, 1.3), .8); d = smin(d, cap(m, L(4.3, -2.6, -1.5), L(6.7, -1.2, -5), .95, .75), 1.); d = smin(d, cap(m, L(1.9, -12.9, -.5), L(5.7, -8.6, -6.0), 1.15, 1.2), 1.1); d = smin(d, cap(m, L(5.7, -8.6, -6.0), L(6.6, -4.6, -7.2), 1.2, 1.), 1.2)
    d = smin(d, ell(m, L(0, -12.6, .2), (2.8, 1.8, 1.7)), .8); d = smin(d, cap(m, L(1.5, -13.0, .9), L(2.6, -12.9, -.6), 1.0, 1.0), .6) # 方而緊實的下巴，中央淺溝
    d = smax(d, -ell(m, L(6.5, -6.0, -.6), (2.1, 3.3, 3.3)), 2.0); d = smax(d, -ell(m, L(7.8, 3.0, -3.4), (1.2, 2.6, 2.8)), 1.2); d = smax(d, -ell(m, (ex + .1, ey - .25, ez + 1.1), (2.1, 1.15, 2.1), rot(0, 0, .16)), .55)
    return d

# ── 骨甲：數片葉形裂刃併成一塊，沿皮膚往後長、末端翹起 ──
PLATES, HORNS, CUTS = [], [], []
def newton(c, n=14):
    """把一批點投影到皮膚表面，並回傳法線"""
    c = np.atleast_2d(np.asarray(c, float)).copy(); e = np.eye(3) * .4; m = len(c)
    for _ in range(n): q = np.concatenate([c] + [c + v for v in e] + [c - v for v in e]).astype(np.float32); d = flesh(q)[0].reshape(7, m); g = (d[1:4] - d[4:7]).T; g = g / (ln(g)[:, None] + 1e-9); c -= g * d[0][:, None] * .8
    e = e * 10; q = np.concatenate([c + g * 2 + v for v in e] + [c + g * 2 - v for v in e]).astype(np.float32); d = flesh(q)[0].reshape(6, m); g = (d[:3] - d[3:]).T; return c, g / (ln(g)[:, None] + 1e-9) # 法線取較大範圍，才不會被肌肉間的溝帶偏
class Plate:
    """leaves：每片裂刃 [(沿 u, 橫向)… , 寬度…]，單位公分；lift 為末端離皮膚的高度，tilt 讓一側翹得更高"""
    def __init__(s, i, c, n, u, leaves, th=1.7, lift=3., tilt=0., sink=.6, k=1., deep=7.):
        s.k, s.deep = k, deep; s.c, s.n = c, n; s.u = un(np.asarray(u, float) - s.n * (np.asarray(u, float) @ s.n)); s.w = np.cross(s.n, s.u); s.th, s.lift, s.tilt, s.sink, s.seed = th, lift, tilt, sink, i; s.lv = []
        for pts, ws in leaves:
            n = 5; P = np.array(pts, float); t = np.linspace(0, 1, len(P)); T = np.linspace(0, 1, n + 1); P = np.stack([np.interp(T, t, P[:, k]) for k in (0, 1)], 1); P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4; s.lv.append((P, np.interp(T, np.linspace(0, 1, len(ws)), ws)))
        Q = np.concatenate([P for P, _ in s.lv]); s.L = max(Q[:, 0].max(), 1); s.B = np.abs(Q[:, 1]).max() + 4; s.R = np.sqrt((Q ** 2).sum(1)).max() + max(max(w) for _, w in s.lv) + 3 + lift * .6
    def __call__(s, p, b0):
        q = p - s.c; a, b, h = q @ s.u, q @ s.w, q @ s.n; j = vn(p * .16 + s.seed * 7) - .5; j2 = vn(p * .55 + s.seed) - .5; a_, b_ = a + (j * 2.6 + j2 * .5) * s.k, b + ((vn(p * .16 + s.seed * 5 + 40) - .5) * 2.6 + j2 * .5) * s.k; d2 = np.full(len(p), 60., np.float32); rib = d2.copy(); up = np.zeros(len(p), np.float32)
        for P, W in s.lv:
            e = np.full(len(p), 60., np.float32); r = e.copy(); t0 = up * 0
            for i in range(len(P) - 1): v = P[i + 1] - P[i]; k = np.clip(((a_ - P[i, 0]) * v[0] + (b_ - P[i, 1]) * v[1]) / (v @ v), 0, 1); g = np.hypot(a_ - P[i, 0] - k * v[0], b_ - P[i, 1] - k * v[1]); f = g - (W[i] + (W[i + 1] - W[i]) * k); c = f < e; e = np.where(c, f, e); r = np.where(c, g / (W[i] + (W[i + 1] - W[i]) * k + .3), r); t0 = np.where(c, (i + k) / (len(P) - 1), t0)
            c = e < d2; rib = np.where(c, r, rib); up = np.where(c, t0, up); d2 = smin(d2, e, .9 * s.k)
        ed = np.clip(-d2, 0, 9); H = s.lift * up ** 1.7 + s.tilt * b / s.B * (.3 + up) - s.sink * ss(.35, 0, up) + .55 * j * s.k; T = s.th * (.30 + .70 * ss(0, 2.6 * s.k, ed)) * (1.15 - .45 * up); ro = 1.5 * s.k * np.clip(1 - rib, 0, 1) * (.5 + .5 * up) # 中央隆起的稜
        hh = b0 - H; return smax(smax(smax(hh - T - ro, -hh - .35 * T, .3), d2 * .85, .35), np.maximum(-h - s.deep, h - s.lift - s.th - 6), .5).astype(np.float32), ed / s.k ** .5, up
def plate(c, u, leaves, **k): PLATES.append((c, u, leaves, k))
def horn(a, b, c, r0, flat=None, mid=.62, n=9):
    """骨刺：根部粗、末端尖的彎角"""
    Q = bez(a, b, c, n); HORNS.append((Q, np.interp(np.linspace(0, 1, n + 1), (0, .5, 1), (r0, r0 * mid, .10)).astype(np.float32), Q.min(0) - r0 - 2, Q.max(0) + r0 + 2))
def cut(pts, w=1.2, deep=1.6, right=None):
    """沿肌肉走向裂開、露出紅肉的縫"""
    CUTS.append((np.array(pts, float), w, deep))
def finish():
    """骨甲與裂縫的位置一次投影到皮膚上"""
    from scipy.interpolate import PchipInterpolator
    c, n = newton([q[0] for q in PLATES]); PLATES[:] = [Plate(i, c[i], un(q[3].pop('n', n[i])), q[1], q[2], **q[3]) for i, q in enumerate(PLATES)]; L = [len(q[0]) for q in CUTS]; P = np.split(newton(np.concatenate([q[0] for q in CUTS]))[0], np.cumsum(L)[:-1]); P = [PchipInterpolator(np.linspace(0, 1, len(q)), q)(np.linspace(0, 1, 4 * (len(q) - 1) + 1)) for q in P]; P = np.split(newton(np.concatenate(P), 6)[0], np.cumsum([len(q) for q in P])[:-1])
    for i, (q, (_, w, deep)) in enumerate(zip(P, CUTS)): q = q.astype(np.float32); T = np.linspace(0, 1, len(q)); W = (w * np.clip(np.sin(np.pi * np.clip(T, .02, .98)), 0, 1) ** .6 * (.75 + .5 * rng.random(len(T)))).astype(np.float32); CUTS[i] = (q, W, deep, q.min(0) - w - 5, q.max(0) + w + 5)
def armor():
    R, L_, fR, fL = UA['R'], UA['L'], FA['R'], FA['L']; down = lambda f, t=0: f(t + 1, 0, 0) - f(t, 0, 0)
    # 右胸：由肩頭往胸骨方向橫掃的裂片，一層蓋一層
    plate((-24, 190, 14), (.80, -.62, .1), [([(-5, 0), (6, 1), (17, -3)], (4.5, 5, .3)), ([(-2, 4), (6, 7), (13, 8)], (3.5, 3, .3)), ([(-3, -5), (4, -7), (11, -10)], (3.5, 3, .3))], th=1.6, lift=2.2, n=(-.35, .05, .94))
    plate((-26, 198, 13), (.95, -.38, .1), [([(-6, 0), (8, 0), (22, -4)], (5, 5, .3)), ([(0, 4), (9, 6), (17, 5)], (3.4, 3, .3)), ([(-3, -4), (6, -6), (15, -9)], (3.6, 3, .3))], th=1.7, lift=2.4, n=(-.35, .2, .92))
    plate((-27, 206, 9), (1., -.10, .1), [([(-6, 0), (8, 1), (23, 2)], (5, 4.6, .3)), ([(0, -4), (9, -5), (18, -8)], (3.4, 3, .3))], th=1.7, lift=2.6)
    # 右肩：大塊骨甲包住三角肌
    plate(R(28, 98, 10), down(R), [([(-9, 0), (6, 1), (22, 3)], (7.5, 7, .3)), ([(-3, -5), (7, -9), (17, -12)], (5, 4.2, .3))], th=2.2, lift=5.)
    plate((-37, 200, -14), (-.45, -.88, -.1), [([(-9, 0), (6, 1), (27, 4)], (8, 7.6, .3)), ([(-2, 6), (8, 11), (19, 16)], (5.2, 4.4, .3))], th=2.4, lift=5.5)
    plate((-35, 202, 8), (-.40, -.90, .10), [([(-9, 0), (7, 0), (28, -2)], (8.4, 8, .3)), ([(-1, -7), (8, -12), (18, -16)], (5.4, 4.4, .3))], th=2.5, lift=5., n=(-.42, .22, .88))
    plate((-41, 209, -3), (-.62, -.78, 0), [([(-10, 0), (6, 0), (24, 1)], (9, 8.4, .3)), ([(-2, 8), (8, 13), (18, 16)], (5.6, 4.6, .3)), ([(-2, -8), (7, -13), (17, -18)], (5.6, 4.6, .3))], th=2.7, lift=6.5)
    plate((-24, 211, -7), (-.97, -.05, 0), [([(-9, 0), (5, 1), (19, 2)], (7, 6.6, .3)), ([(-2, -5), (6, -9), (14, -12)], (4.6, 3.6, .3))], th=2.2, lift=4.)
    horn((-33, 209, 2), (-33.5, 221, 3), (-24.5, 233, 1), 5.4, mid=.60); horn((-22, 212, 3), (-23, 218.5, 5), (-18.5, 224, 5), 3.2); horn((-42, 207, -10), (-50, 213, -12), (-52, 221, -15), 3.6); horn((-45, 203, 4), (-52, 204, 5), (-57, 209, 4), 3.0); horn((-46, 196, 8), (-52, 192, 10), (-58, 192, 10), 2.4)
    # 右前臂：外側一節節往手的方向疊，末端翹成尖刺
    for t, a, k, l in ((25, 40, 1.1, 4.), (25, 165, 1.1, 4.5), (13, 105, 1.45, 7.5), (8, 185, 1.25, 5.), (2, 45, 1.25, 5.), (-5, 120, 1.55, 8.5)):
        n = rng.uniform(-1.5, 1.5, 6); plate(fR(t, a, 11), down(fR) + .08 * n[0] * (fR(t, a + 90, 1) - fR(t, a, 0)), [([(-7 * k, 0), (6 * k, n[1]), (20 * k + n[2], 2 * n[3])], (6 * k, 5.6 * k, .3)), ([(-2 * k, 5 * k), (6 * k, 8.4 * k), ((14 + n[4]) * k, 11 * k)], (4 * k, 3.2 * k, .3)), ([(-2 * k, -5 * k), (5 * k, -8.4 * k), ((13 + n[5]) * k, -11 * k)], (4 * k, 3.2 * k, .3))], th=2.1, lift=l)
    horn(fR(-3, 125, 7), fR(-6, 125, 15), fR(3, 122, 23), 3.4); horn(fR(12, 95, 9), fR(13, 95, 16), fR(24, 92, 20), 2.8); horn(fR(24, 105, 7), fR(26, 105, 14), fR(36, 100, 17), 2.6); horn(fR(9, 40, 8), fR(12, 40, 13), fR(21, 36, 15), 2.0); horn(fR(32, 70, 6), fR(35, 70, 11), fR(43, 66, 13), 2.0); horn(fR(12, 170, 8), fR(15, 172, 13), fR(24, 172, 15), 2.1)
    # 右手背與指節
    for u, s, k in ((2, 4, .8), (3, -4, .85), (9, 0, .9)): plate(at(u, s, -6), CU, [([(-5 * k, 0), (5 * k, 0), (14 * k, .5)], (4.6 * k, 4.4 * k, .3)), ([(-1, 4 * k), (4 * k, 6 * k), (10 * k, 8 * k)], (3 * k, 2.6 * k, .3)), ([(-1, -4 * k), (4 * k, -6 * k), (9 * k, -8.5 * k)], (3 * k, 2.6 * k, .3))], th=1.4, lift=2.6)
    for f, (a, b, c, t, r) in FING.items():
        for q0, q1, z in ((a, b, 1.), (b, c, .85)): m = q0 * .72 + q1 * .28; o = -CN if f > 1 else un(-CN * .5 + CS * .6 - CU * .2); u = un(q1 - q0); L = np.linalg.norm(q1 - q0); plate(m + o * r, u, [([(-.42 * L, 0), (.25 * L, 0), (.86 * L, 0)], (r * .85 * z, r * .80 * z, .25))], th=1.1, lift=2.2 * z)
    # 左肩
    plate((15, 214, -8), (1, -.25, -.05), [([(-7, 0), (5, 0), (15, 2)], (4.6, 4.6, .3)), ([(0, -4), (7, -6), (14, -9)], (3.4, 2.8, .3))], th=1.4, lift=1.6)
    plate((37, 199, -13), (.40, -.90, -.05), [([(-8, 0), (5, 0), (19, 1)], (5.6, 5.2, .3)), ([(-2, -5), (5, -8), (13, -11)], (4, 3.2, .3)), ([(-2, 5), (5, 7), (11, 9)], (3.6, 3, .3))], th=1.7, lift=3.6)
    plate((40, 205, 1), (.52, -.85, .02), [([(-9, 0), (5, 0), (21, 1)], (6.2, 5.6, .3)), ([(-3, 5), (6, 8), (14, 11)], (4.2, 3.4, .3)), ([(-3, -5), (6, -8), (16, -10)], (4.2, 3.4, .3))], th=1.8, lift=4.2)
    plate((27, 208.5, 8), (.93, -.30, -.2), [([(-7, 0), (5, 0), (17, 2)], (4.2, 4, .3)), ([(0, 3), (6, 5), (12, 8)], (3, 2.6, .3))], th=1.5, lift=2.8, n=(.2, .5, .84))
    # 左前臂與手背
    plate(fL(6, 78, 9), down(fL), [([(-6, 0), (6, 1), (20, -1)], (4.2, 4, .3)), ([(0, 3), (6, 6), (12, 9)], (3, 2.4, .3))], th=1.5, lift=3.2); plate(fL(21, 66, 8), down(fL), [([(-6, 0), (4, 0), (15, 1)], (4.6, 4.6, .3)), ([(-2, -4), (4, -7), (10, -10)], (3.2, 2.8, .3)), ([(-2, 4), (4, 7), (9, 10)], (3.2, 2.8, .3))], th=1.6, lift=3.6)
    plate(fat(6, .5, -6), FU, [([(-8, 0), (2, 0), (12, 1)], (4.6, 4.4, .3)), ([(-3, -4), (3, -6), (8, -8)], (3, 2.6, .3)), ([(-3, 4), (3, 6), (9, 7)], (3, 2.6, .3))], th=1.4, lift=1.6, deep=2.2); horn(fL(26, 80, 6), fL(29, 80, 10), fL(35, 78, 12), 1.7)
    # 背：斜方到肩胛的甲片邊緣
    plate((-12, 211, -14), (-.62, -.76, 0), [([(-6, 0), (8, 0), (24, 2)], (4.6, 4.8, .3)), ([(2, -4), (9, -6), (17, -9)], (3.2, 2.8, .3)), ([(2, 4), (9, 7), (18, 9)], (3.4, 3, .3))], th=1.5, lift=2.6); plate((-24, 206, -17), (-.35, -.92, 0), [([(-6, 0), (8, 1), (24, 4)], (5, 5, .3)), ([(0, 4), (8, 8), (17, 13)], (3.6, 3, .3))], th=1.6, lift=3.)
    plate((9, 214, -13), (.70, -.70, 0), [([(-6, 0), (8, 0), (22, -2)], (4.4, 4.4, .3)), ([(2, 4), (8, 6), (15, 9)], (3, 2.6, .3))], th=1.4, lift=2.4); plate((25, 206, -17), (.42, -.90, 0), [([(-6, 0), (7, -1), (21, -4)], (4.8, 4.6, .3)), ([(0, -4), (7, -8), (14, -12)], (3.4, 2.8, .3))], th=1.5, lift=2.8)
    # 頭的左半邊：眉骨到頭頂、顳側往後腦、顴骨到嘴角與下顎
    hp = lambda c, u, L, w, tip=0., barb=1., lf=.9, th=.8: plate(c, u, [([(-.22 * L, 0), (.35 * L, 0), (.78 * L, tip * .6), (L, tip)], (w * .75, w, w * .62, .2)), ([(0, barb * w * .5), (.4 * L, barb * w * .85), (.76 * L, barb * w * 1.35)], (w * .8, w * .7, .2))], th=th, lift=lf, k=.42, sink=.3)
    hp((4.2, 239.4, 13.2), (.18, .86, -.48), 12, 2.7, 1.0, 1, 2.0, .9); hp((6.2, 243.6, 6.5), (.02, .20, -1), 13.5, 2.7, .6, 1, 1.0); hp((7.8, 239.2, 6.5), (.04, .20, -1), 12.5, 2.3, .8, 1, .9)
    hp((7.4, 237.6, 9.5), (-.06, -.94, .20), 7.5, 1.9, .5, -1, .6); hp((7.9, 229.8, 6.4), (-.46, -.44, .76), 10.5, 1.7, .4, 1, .9, .85)
    # 腿
    plate(th(1, 86, 16), th(9, 82, 1) - th(8, 88, 1), [([(-9, 0), (9, 0), (31, 2)], (5.2, 6, .3)), ([(2, 4), (12, 8), (24, 10)], (3.6, 3, .3))], th=1.5, lift=2.6) if 0 else None
    m = lambda v: A(-1, 1, 1) * v; dn, dk = down(th), down(sh)
    plate(m(th(14, 62, 16)), m(dn), [([(-6, 0), (7, 0), (22, -2)], (4.6, 4.6, .3)), ([(0, 4), (7, 7), (14, 9)], (3.2, 2.8, .3))], th=1.4, lift=2.4); plate(m(th(2, 86, 16)), m(dn), [([(-10, 0), (8, 0), (30, 1)], (5, 6.4, .3)), ([(4, -4), (13, -8), (24, -10)], (3.6, 3, .3))], th=1.6, lift=3.)
    plate(th(20, 98, 15), dn, [([(-9, 0), (6, 0), (21, 1)], (3.6, 4., .3))], th=1.3, lift=2.2)
    plate(sh(3, 72, 10), dk, [([(-7, 0), (12, 0), (36, -2)], (4.6, 5, .3)), ([(0, 4), (9, 7), (18, 10)], (3.4, 2.8, .3)), ([(0, -4), (8, -7), (15, -9)], (3.4, 2.8, .3)), ([(-3, 1), (-9, 3), (-15, 5)], (4, 2.6, .3))], th=1.6, lift=3.); plate(m(sh(5, 78, 10)), m(dk), [([(-6, 0), (8, 0), (25, 1)], (4.4, 4.6, .3)), ([(0, 4), (7, 7), (13, 9)], (3.2, 2.6, .3)), ([(-2, 0), (-7, -2), (-12, -3)], (3.6, 2.2, .3))], th=1.5, lift=2.8)
    # 裂縫
    cut([(-21.5, 186, 8), (-18, 175, 13), (-14, 164, 15), (-12, 157, 15)], 1.3); cut([(-20, 168, 6), (-16.5, 158, 11), (-11.5, 148, 13)], 1.2); cut([(-24, 178, 4), (-20.5, 168, 6)], 1.0); cut([(-10, 193, 18), (-6, 184, 17)], .8)
    cut([(8, 214, 3), (17, 210, 6), (25, 206, 9)], 1.0); cut([(-7, 214, 4), (-14, 211, 7)], 1.0); cut([L_(4, 50, 12), L_(14, 40, 11), L_(24, 36, 10)], 1.3); cut([R(10, 10, 12), R(20, 20, 11), R(32, 10, 10)], 2.0, 2.0); cut([R(8, -60, 12), R(20, -50, 11), R(34, -40, 10)], 1.6); cut([R(18, 160, 11), R(34, 150, 10)], 1.6); cut([fR(6, -20, 11), fR(18, 0, 10), fR(32, 10, 8)], 1.6)
    cut([fL(1, 40, 9), fL(10, 52, 9), fL(20, 44, 8), fL(29, 40, 7)], 1.2); cut([fL(12, 110, 9), fL(27, 100, 8)], .9); cut([th(8, 98, 15), th(24, 90, 14)], .7)
    cut([sh(14, 48, 9), sh(30, 46, 8), sh(46, 44, 7), sh(58, 40, 6)], 1.2); cut([m(sh(4, 50, 9)), m(sh(18, 46, 9)), m(sh(28, 44, 8))], 1.2); cut([m(th(-4, 118, 16)), m(th(8, 112, 16)), m(th(20, 108, 15))], 1.2)
    cut([(-4, 192, -20), (-2.6, 178, -17), (-2.4, 164, -14)], .9); cut([(-20, 196, -19), (-19, 182, -16), (-15, 168, -12), (-12, 158, -11)], 1.2); cut([(-9, 186, -19), (-6, 172, -15)], .8); cut([(24, 190, -14), (17, 178, -15), (9, 164, -13)], 1.1); cut([(5, 200, -20), (4, 186, -18)], .7); cut([(16, 208, -15), (26, 200, -17)], .9)

def tube(p, Q, r):
    """彎管距離與沿長度的位置"""
    e = np.full(len(p), 60., np.float32); t = np.zeros(len(p), np.float32); n = len(Q) - 1
    for i in range(n): v = Q[i + 1] - Q[i]; h = np.clip(((p - Q[i]) @ v) / (v @ v), 0, 1); g = ln(p - Q[i] - h[:, None] * v) - r[i] - (r[i + 1] - r[i]) * h; c = g < e; e = np.where(c, g, e); t = np.where(c, (i + h) / n, t)
    return e, t
def body(p, fine):
    n1, n2 = fbm(p * .06 + 3, 3), fbm(p * .26 + 9, 3); x, y, z = p.T; far = ss(214, 220, y); w = p + ((np.stack([n1, fbm(p * .06 + 31, 3), fbm(p * .06 + 57, 3)], -1) - .5) * 3.2 * ((1 - far) * ss(6, 24, y) * (1 - .8 * ss(48, 54, x)) * (1 - ss(118, 108, y) * ss(-44, -50, x)))[:, None]).astype(np.float32)
    d, U, mk, gap = flesh(w); mat = np.zeros(len(p), np.int8); edge = np.full(len(p), 9., np.float32); wear = np.zeros(len(p), np.float32); near = np.abs(d) < 14; skin = d.copy()
    # 裂縫
    for Q, W, deep, lo, hi in CUTS:
        i = np.flatnonzero(((p > lo) & (p < hi)).all(-1) & (np.abs(d) < 5))
        if not len(i): continue
        e = np.full(len(i), 60., np.float32)
        for a, b, s, t in zip(Q, Q[1:], W, W[1:]): v = b - a; h = np.clip(((p[i] - a) @ v) / (v @ v), 0, 1); e = np.minimum(e, ln(p[i] - a - h[:, None] * v) - s - (t - s) * h)
        e = e + (n2[i] - .5) * 1.5 + (vn(p[i] * .9 + 4) - .5) * .7; s = np.sqrt(np.maximum(e + W.max(), 0) ** 2) ; d[i] = d[i] + deep * ss(.25, -.75, e) - .42 * np.exp(-((e - .55) / .55) ** 2); mat[i] = np.where(e < .05, RAW, mat[i]); edge[i] = np.minimum(edge[i], np.abs(e))
    # 骨甲：先各自成片，再與皮肉相接；片與片之間保留硬邊
    bn = np.full(len(p), 60., np.float32); b0 = skin
    for q in PLATES:
        i = np.flatnonzero((ln(p - q.c) < q.R) & near)
        if len(i): e, ed, up = q(p[i], b0[i]); c = e < bn[i]; wear[i] = np.where(c, np.maximum(ss(.8, .05, ed) * (.12 + .50 * up), ss(.72, 1.05, up)), wear[i]); bn[i] = smin(bn[i], e, .22)
    for Q, r, lo, hi in HORNS:
        i = np.flatnonzero(((p > lo) & (p < hi)).all(-1))
        if len(i): e, t = tube(p[i] + (n2[i, None] - .5) * .8, Q, r); e = e - .10 * np.abs(np.sin(t * 40 + n1[i] * 9)) * (1 - t); c = e < bn[i] + .3; wear[i] = np.where(c, np.maximum(wear[i] * (e > bn[i]), ss(.18, .75, t)), wear[i]); bn[i] = smin(bn[i], e, 1.0)
    d = d - .55 * (1 - .7 * far) * np.exp(-((bn - .7) / .8) ** 2) * (np.abs(d) < 2.5); mat = np.where((bn < (.75 + (n2 - .5) * 1.6) * (1 - .75 * far) + 2.6 * ss(-30, -38, x) * ss(.42, .60, fbm(p * .12 + 71, 3))) & (mat == SKIN), RAW, mat); edge = np.minimum(edge, np.abs(bn - .75)); mat = np.where(bn < d, BONE, mat); d = smin(d, bn, .30)
    # 長爪
    i = np.flatnonzero((x < -30) & (y < 118) & (y > 50))
    if len(i):
        e = np.full(len(i), 60., np.float32); t = e * 0
        for Q, r in NAILS: g, s = tube(p[i], Q, r); c = g < e; e = np.where(c, g, e); t = np.where(c, s, t)
        e = e + .10 * (ridge(p[i] * A(.8, .12, .8), 2) - .6) ; c = e < d[i]; mat[i] = np.where(c, CLAW, mat[i]); wear[i] = np.where(c, t, wear[i]); d[i] = smin(d[i], e, .35)
    # 左手指甲、眼睛
    i = np.flatnonzero((x > 44) & (y < 136) & (y > 90))
    if len(i):
        a, b = FIST[1][0][3:]; u = un(b - a); nn = un(FN - u * (FN @ u)); k = i[ln(p[i] - A(*b)) < 7]
        if len(k): R = np.stack([np.cross(nn, u), u, nn], 1).astype(np.float32); e = np.maximum(ell(p[k], tuple(b - u * .2 + nn * 1.5), (1.5, 2.4, 1.0), R), np.abs(d[k] + .2) - .45); mat[k] = np.where(e < d[k], NAIL, mat[k]); d[k] = smin(d[k], e, .12)
    i = np.flatnonzero((y > 228) & (y < 243) & (z > 5) & (np.abs(x) < 9))
    if len(i): # 眼：深眼窩裡的小眼珠與壓低的眼瞼
        q = tohead(p[i]); ex, ey, ez = X.EYE; m = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1); e = ln(m - A(ex, ey - .15, ez - 1.55)) - 1.28; lid = smax(ln(m - A(ex, ey - .15, ez - 1.55)) - 1.50, -ell(m, (ex + .05, ey - .28, ez + .2), (1.34, .27, 2.2), rot(0, 0, .30)), .10); d[i] = smin(d[i], np.where(mat[i] == BONE, 9., lid * HK), .25); e = e * HK; c = e < d[i]; mat[i] = np.where(c, EYE, mat[i]); d[i] = np.minimum(d[i], e)
        ml = X.EYE[1] - 8.05; g = np.abs(q[:, 1] - ml + .035 * np.abs(q[:, 0]) ** 1.6) + ss(2.7, 3.5, np.abs(q[:, 0])) * 2 + ss(5, 3, q[:, 2]) * 3
    i = np.flatnonzero((y > 224) & (y < 231) & (z > 10) & (np.abs(x) < 5))
    if len(i): q = tohead(p[i]); ml = X.EYE[1] - 8.05; g = np.abs(q[:, 1] - ml + .085 * np.abs(q[:, 0]) ** 1.6) + ss(3.0, 3.9, np.abs(q[:, 0])) * 2; d[i] = d[i] + .34 * np.exp(-(g / .22) ** 2) * (mat[i] == SKIN); mat[i] = np.where((g < .10) & (mat[i] == SKIN), VOID, mat[i])
    if not fine: return d, mat, edge, U, mk, gap, wear, skin
    # 貼圖才看得到的細節
    sk = (mat == SKIN) * ss(0, .3, edge + .15); hd = far; q = U; hf = ss(48, 52, x) * ss(140, 132, y) + ss(20, 12, y); body_ = (1 - hd) * (1 - .8 * hf); fib = ridge(q * .55 + n2[:, None] * .7); f2 = ridge(q * 1.5 + 4)
    d = d - sk * body_ * (.25 + .75 * mk) * ((fib - .6) * .36 + (f2 - .6) * .13) + sk * body_ * mk * .35 * np.exp(-(gap / .55) ** 2)
    cr = ss(.88, .975, ridge(p * .13 + n1[:, None] * 1.6, 2)) + .7 * ss(.90, .98, ridge(p * .30 + 7 + n2[:, None], 2)); d = d + sk * (1 - .55 * hd) * cr * .13; v = ss(.90, .985, ridge(p * .085 + n2[:, None] * .6)); d = d - sk * v * .30 * (1 - hd)
    d = d + sk * ((ridge(p * .75 + n1[:, None] * 3) - .6) * .13 * (1 - .6 * hd) + (ridge(p * 2.2) - .6) * .055 + (vn(p * 5) - .5) * .045 - .06 * ss(.72, .9, vn(p * 1.9 + 3)))
    i = np.flatnonzero((y > 222) & sk.astype(bool))
    if len(i): # 臉上的皺紋：額頭、眉間、法令紋、眼下
        q = tohead(p[i]); ex, ey, ez = X.EYE; X_, Y_ = q[:, 0], q[:, 1] - ey; aX = np.abs(X_); fr = ss(4, 7, q[:, 2]); fo = ss(2.6, 3.6, Y_) * ss(9, 6, Y_) * fr; e = .05 * fo * np.sin(Y_ * 4.6 + (n2[i] - .5) * 6 + np.cos(X_ * .6) * 1.6); e += .22 * np.exp(-((aX - .62 - .05 * Y_) / .20) ** 2) * ss(.6, 1.6, Y_) * ss(4.2, 3., Y_) * fr
        g = np.abs(aX - (1.75 + (-4.6 - Y_) * .42)); e += .24 * np.exp(-(g / .26) ** 2) * ss(-4.0, -5.2, Y_) * ss(-11., -9.2, Y_) * fr; r = ln((np.stack([aX, q[:, 1], q[:, 2]], -1) - A(ex, ey, ez)) * A(1, 1.25, .6)); e += .07 * np.sin(r * 7 + n2[i] * 5) * ss(1.8, 2.1, r) * ss(3.8, 2.6, r) * (Y_ < .5); e += .10 * (ridge(np.stack([X_ * 1.5, Y_ * .35, q[:, 2] * 1.5], -1)) - .6) * ss(-1, -4, Y_) * ss(2.4, 4, aX); d[i] += e * HK
    d = d + (mat == RAW) * ((ridge(q * 1.3) - .6) * .55 if len(q) == len(p) else (ridge(U * 1.3) - .6) * .55) * .8 + (mat == RAW) * (n2 - .5) * .5
    g = p * A(.8, .5, .8); d = d + (mat == BONE) * ((ridge(g * .45 + n1[:, None] * 2) - .6) * .36 + (ridge(g * 1.4 + 7) - .6) * .18 + .34 * ss(.80, .93, vn(p * .8 + 5)) + .22 * ss(.90, .975, ridge(p * .30 + n2[:, None], 2)) + (vn(p * 3.4) - .5) * .11)
    d = d + (mat == CLAW) * ((ridge(p * A(1.6, .16, 1.6)) - .6) * .13 + .10 * ss(.90, .97, ridge(p * .5, 2)) + (vn(p * 5) - .5) * .03) + (mat == NAIL) * (vn(p * 3) - .5) * .08; return d, mat, edge, U, mk, gap, wear, skin
def field(p, fine=False): S = p.shape[:-1]; r = body(p.reshape(-1, 3).astype(np.float32), fine); return tuple(q.reshape(S) for q in r[:3])
def extra(p): return body(p.astype(np.float32), False)[3:7]
def paint(p, n, mat, edge, ao):
    parts = [extra(p[i:i + 60000]) for i in range(0, len(p), 60000)] if K.POOL is None else K.POOL.map(extra, [p[i:i + 60000] for i in range(0, len(p), 60000)], 1); U, mk, gap, wear = (np.concatenate(q) for q in zip(*parts)); x, y, z = p.T
    a, b, c, n1, n2 = fbm(p * .07 + 1), fbm(p * .33 + 5), fbm(p * 2.4 + 2, 3), fbm(p * .06 + 3, 3), fbm(p * .26 + 9, 3); fib = ridge(U * .55 + n2[:, None] * .7); hd = ss(214, 220, y)
    s = mix(A(.198, .174, .150), A(.108, .092, .079), ss(.32, .66, a)); s = mix(s, A(.150, .145, .138), ss(.48, .70, fbm(p * .11 + 31)) * .75); s = mix(s, A(.150, .100, .076), ss(.52, .74, fbm(p * .17 + 61)) * .55); s = mix(s, A(.285, .250, .210), ss(.55, .30, fib) * .30 * mk + ss(.62, .80, b) * .30); s = mix(s, A(.070, .055, .046), ss(.72, .95, fib) * .38 * mk * (1 - .6 * hd))
    s = mix(s, A(.060, .046, .038), ss(.50, .72, fbm(p * .55 + 12)) * ss(.45, .6, b) * .55) # 斑駁
    cr = ss(.88, .975, ridge(p * .13 + n1[:, None] * 1.6, 2)) + .7 * ss(.90, .98, ridge(p * .30 + 7 + n2[:, None], 2)); s = mix(s, A(.048, .036, .030), np.clip(cr, 0, 1) * .48); s = mix(s, A(.085, .060, .055), ss(.90, .985, ridge(p * .085 + n2[:, None] * .6)) * .45); s = mix(s, A(.045, .034, .028), np.exp(-(gap / .7) ** 2) * mk * .55 * (1 - hd))
    s = mix(s, A(.098, .032, .028), ss(1.3 - .8 * hd, .05, edge) * ss(.30, .55, b + .1) * .70)
    if (y > 222).any(): q = tohead(p); ex, ey, ez = X.EYE; r = ln((np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1) - A(ex, ey - .1, ez)) * A(1, 1.2, .7)); s = mix(s, A(.040, .026, .024), ss(4.5, 2.3, r + (b - .5)) * .96 * (y > 226)); s = mix(s, A(.075, .050, .044), ss(1.6, .4, ln((q - A(0, ey - 8.1, ez + 1)) * A(.42, 1.1, .5)) + (b - .5)) * .6)
    g = p * A(.8, .5, .8); e = ss(.35, .75, wear + (b - .5) * .7 + (c - .5) * .35); bo = mix(A(.088, .089, .092), A(.040, .039, .041), ss(.34, .64, a * .6 + b * .4)); bo = mix(bo, A(.150, .145, .138), ss(.52, .74, fbm(p * .5 + 61)) * .40); bo = mix(bo, A(.022, .018, .016), ss(.70, .92, ridge(g * .45 + n1[:, None] * 2)) * .70); bo = mix(bo, A(.085, .056, .038), ss(.55, .74, fbm(p * .21 + 77)) * .45); bo = mix(bo, mix(A(.36, .315, .245), A(.20, .160, .115), ss(.40, .66, c * .5 + b * .5)), e * (.35 + .65 * ss(.25, .8, ao))); bo = mix(bo, A(.24, .22, .19), ss(.35, .20, ridge(g * 1.4 + 7)) * ss(.5, .9, ao) * .35)
    cl = mix(A(.110, .080, .056), A(.44, .385, .290), ss(.02, .42, wear + (b - .5) * .30)); cl = mix(cl, A(.115, .078, .046), ss(.60, .86, ridge(p * A(1.6, .16, 1.6))) * .60 * ss(1.1, .3, wear)); cl = mix(cl, A(.055, .036, .024), ss(.55, .72, fbm(p * .45 + 40)) * .55); cl = mix(cl, A(.030, .022, .017), ss(.90, .97, ridge(p * .5, 2)) * .6); cl = mix(cl, A(.110, .020, .014), ss(.75, 1., wear) * ss(.45, .62, fbm(p * .7 + 9)) * .55)
    rw = mix(A(.135, .026, .024), A(.048, .010, .011), ss(.35, .65, b)); rw = mix(rw, A(.27, .115, .095), ss(.42, .22, ridge(U * 1.3)) * .45); rw = mix(rw, A(.030, .007, .008), ss(.72, .92, ridge(U * 1.3)) * .6)
    q = tohead(p); m = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1) - A(X.EYE[0], X.EYE[1] - .15, X.EYE[2] - 1.55); m = m / (ln(m)[:, None] + 1e-6); t = ln(m[:, :2] - A(-.04, -.06)); ec = mix(A(.066, .052, .042), A(.070, .016, .012), np.maximum(ss(.74, .93, ridge(m * 4 + 2)) * .7, ss(.55, .95, t) * .7)); ec = mix(ec, A(.19, .120, .045) * (.5 + .8 * c)[:, None], ss(.50, .44, t)); ec = mix(ec, A(.006, .005, .005), ss(.20, .16, t))
    o, r = s, .64 + .16 * c
    for i, col, ro in ((BONE, bo, .66 - .08 * e), (CLAW, cl, .44), (RAW, rw, .36 + .2 * a), (NAIL, mix(A(.105, .080, .055), A(.036, .027, .021), ss(.4, .65, b)), .42), (EYE, ec, .16), (VOID, A(.018, .008, .008) + 0 * s, .8)): k = mat == i; o = np.where(k[:, None], col, o); r = np.where(k, ro + .1 * c, r)
    return o * (.82 + .36 * c)[:, None] * (.15 + .85 * ao)[:, None], r + (.97 - r) * ss(.42, .10, ao)
def setup():
    if not PLATES: armor(); finish()
def dist(q):
    """離身體很遠的點只取粗略下限"""
    p = q.reshape(-1, 3).astype(np.float32); m = np.abs(p) * A(1, 0, 0) + p * A(0, 1, 1); d = np.minimum(np.minimum(trunk(m), arms(p)), np.minimum(ln(p - A(*at(26, 0, 6))) - 24, np.minimum(ell(p, (0, 234, 4), (10, 15, 13)), np.minimum(cap(m, (24, 4, -14), (31, 4, 26), 8), ln(p - A(*J['f31L'])) - 14)))); o = d - 24; i = np.flatnonzero(d < 32); o[i] = body(p[i], False)[0]; return (o.reshape(q.shape[:-1]).astype(np.float32),)
K.field, K.paint = field, paint; K.JOB['d'] = dist
def pool():
    if K.POOL is None: K.POOL = mp.get_context('fork').Pool(2)
AO = ((1.0, .25), (3.0, .35), (8., .35)); K.look.__defaults__ = (AO,)
VIEWS = dict(body=[((0, 125, 0), 130, a, 0) for a in (0, 35, 180, -90)], top=[((0, 185, 0), 72, a, 0) for a in (0, -90, 180, 35)], face=[((0, 234, 6), 18, a, 0) for a in (0, 40, -40, 90)], hand=[((-58, 105, 8), 48, a, 0) for a in (0, 90, -40, 180)], legs=[((0, 70, 0), 78, a, 0) for a in (0, 90, 180, -90)], arm=[((-45, 165, 0), 60, a, 0) for a in (0, -50, -90, 180)])
def preview(out, k, W=330, HH=430):
    pool(); X.render(out, VIEWS[k], W if k != 'face' else 360, HH if k != 'face' else 380, .12 if k != 'face' else .05)

# ── 網格：頭部用較細的格子 ──
def axis(lo, hi, a, b, fine, step): return np.concatenate([np.arange(lo, a, step), np.arange(a, b, fine), np.arange(b, hi, step)])
def mesh(target):
    from skimage.measure import marching_cubes
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    import fast_simplification
    pool(); ax = [axis(-94, 72, -12, 12, .5, .8), axis(-1.2, 253, 217, 251, .45, .8), axis(-34, 44, 4, 19, .55, .8)]; C = 4; ax = [a[:(len(a) - 1) // C * C + 1] for a in ax]; n = [len(a) for a in ax]; up = lambda a: np.repeat(np.repeat(np.repeat(a, C, 0), C, 1), C, 2)[:n[0], :n[1], :n[2]]
    c = np.stack(np.meshgrid(*[a[::C] for a in ax], indexing='ij'), -1).astype(np.float32); dc = K.dist(c.reshape(-1, 3)).reshape(c.shape[:3]); V = up(dc); near = up(np.abs(dc) < 7.4); h = C // 2
    for k in range(3): near = near | np.roll(near, h, k) | np.roll(near, -h, k)
    i = np.argwhere(near); print('格點', len(i), flush=True); V[near] = K.dist(np.stack([ax[k][i[:, k]] for k in range(3)], -1).astype(np.float32)); P, F, _, _ = marching_cubes(V, 0); P = np.stack([np.interp(P[:, k], np.arange(n[k]), ax[k]) for k in range(3)], 1).astype(np.float32); F = F[:, ::-1]
    if (np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * P[F].mean(1)).sum() < 0: F = F[:, ::-1]
    _, l = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(P), len(P)))); F = F[l[F[:, 0]] == np.bincount(l).argmax()]
    q = dense(P).astype(np.float32); t, g = fast_simplification.simplify(q, F.astype(np.int32), target_count=target, agg=6); P = P[X.snap(q, F, t, g)]; u = np.unique(g, return_inverse=True); P, F = P[u[0]], u[1].reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; print('網格', len(P), len(F), flush=True); return P, F
def dense(P):
    """頭與手分到較多的面與貼圖"""
    Q = P.astype(float).copy(); y = P[:, 1]
    for c, k, w in (((0, 222, 2), 1.25, ss(214, 224, y)), ((-60, 124, 6), .30, ss(-40, -46, P[:, 0]) * ss(130, 118, y)), ((54, 134, 4), .30, ss(41, 46, P[:, 0]) * ss(138, 126, y))): Q += (P - A(*c)) * (k * w)[:, None]
    return Q

# ── 綁定 ──
def weights(P):
    ID = X.ID; n = len(P); W = np.zeros((n, len(ID))); x, y, z = P.T; m = np.stack([np.abs(x), y, z], -1); names = sorted(ID, key=ID.get); rest = np.ones(n)
    def human(Q, ok_, main, w, pts):
        """取最近的人體頂點權重平均，只留 ok_ 裡的骨頭"""
        i = np.flatnonzero(w > 0)
        if not len(i): return np.zeros((0, len(ID))), i
        sel = np.flatnonzero(ok_[1]); d, j = cKDTree(Q[sel]).query(pts[i], 6); k = 1 / (d + .25) ** 2; j = sel[j]; V = np.zeros((len(i), len(ID)))
        for e in range(6):
            for c in range(4): np.add.at(V, (np.arange(len(i)), _I[j[:, e], c]), k[:, e] * _W[j[:, e], c])
        V *= np.array([ok_[0](b) for b in names]); V[V.sum(1) < 1e-6, ID[main]] = 1; return V / V.sum(1, keepdims=True), i
    for s, q in (('L', 1), ('R', -1)):
        a, b, c = J['arm' + s], J['fore' + s], J['hand' + s]; u1, u2 = un(b - a), un(c - b); l1, l2 = np.linalg.norm(b - a), np.linalg.norm(c - b); ta, tf, td = (P - a) @ u1, (P - b) @ u2, (P - c) @ u2; da = np.minimum(ln(P - a - np.clip(ta, 0, l1)[:, None] * u1), ln(P - b - np.clip(tf, 0, l2)[:, None] * u2)); k = 1.25 if s == 'R' else 1.
        aw = ss(-10, 11, ta) * ss(19 * k, 11.5 * k, da) * (q * x > 0); aw = np.maximum(aw, ((q * x > np.where(y < 128, 44 if s == 'R' else 41, 38)) & (y < 166) & (y > 45)) * 1.); fw = ss(-6, 6, tf); hw = ss(-4, 4.5, td) * (tf > 0); tw = ss(6, l2 * .85, tf) * .85
        W[:, ID['arm' + s]] += aw * (1 - fw); W[:, ID['fore' + s]] += aw * fw * (1 - tw) * (1 - hw); W[:, ID['twist' + s]] += aw * fw * tw * (1 - hw); h = aw * fw * hw; rest = rest - aw
        if s == 'L': W[:, ID['handL']] += h
        else:
            i = np.flatnonzero(h > 0)
            if len(i):
                p = P[i]; D = [np.minimum(ell(p.astype(np.float32), tuple(at(9, 0, 0)), (10, 9.5, 5), HF), ln(p - at(2, 0, 0)) - 7)]; B = ['handR']
                for f, (a, b, c, t, r) in FING.items():
                    for k, (v, w, e) in enumerate(((a + (b - a) * .12, b, r), (b, c, r * .9), (c, t, r * .6))): e0 = w - v; g = np.clip(((p - v) @ e0) / (e0 @ e0), 0, 1); D.append(ln(p - v - g[:, None] * e0) - e * (1 - .7 * g * (k == 2))); B.append(f'f{f}{k + 1}R')
                D = np.stack(D, 1); V = np.exp(-np.clip((D - D.min(1, keepdims=True)) / .8, 0, 40)); V /= V.sum(1, keepdims=True); np.add.at(W, (i[:, None], np.array([ID[b] for b in B])[None]), V * h[i, None])
    rest = np.clip(rest, 0, 1); f = ss(-6, 8, z); lw = ss(8, -8, y - 131 - (.2 + .42 * f) * m[:, 0]) * rest; kw = ss(7, -7, y - 91 - z * .15); an = ss(20, 10, y - (z + 7) * .1); s = ss(-2.5, 2.5, x)
    for t, q in (('L', s), ('R', 1 - s)): W[:, ID['thigh' + t]] += lw * (1 - kw) * q; W[:, ID['shin' + t]] += lw * kw * (1 - an) * q
    w = lw * kw * an; V, i = human(foot(_B), (lambda b: b in ('footL', 'toeL'), (_B[:, 1] < .16) & (_B[:, 0] > 0)), 'footL', w, m)
    if len(i): R = x[i] < 0; [np.add.at(W[:, ID[b + 'R']], i, np.where(R, V[:, ID[b + 'L']], 0) * w[i]) or np.add.at(W[:, ID[b + 'L']], i, np.where(R, 0, V[:, ID[b + 'L']]) * w[i]) for b in ('foot', 'toe')]
    rest = rest - lw; hd = ss(-4, 4, y - 225 + .35 * (z - 2)) * rest; W[:, ID['head']] += hd; rest = rest - hd; nk = ss(204, 216, y) * ss(17, 9, m[:, 0]) * rest; W[:, ID['neck']] += nk; rest = rest - nk; c = .6 * ss(8, 26, m[:, 0]) * ss(180, 200, y) * rest; W[:, ID['clavL']] += c * s; W[:, ID['clavR']] += c * (1 - s); rest = rest - c
    g = [ss(-7, 7, y - q) for q in (147, 160, 178)]; W[:, ID['hips']] += rest * (1 - g[0]); W[:, ID['spine1']] += rest * g[0] * (1 - g[1]); W[:, ID['spine2']] += rest * g[1] * (1 - g[2]); W[:, ID['chest']] += rest * g[2]; return W / W.sum(1, keepdims=True)
def bind(P):
    """骨板整片跟著根部的皮肉、骨刺整根跟著基部，不被關節拉彎"""
    W = weights(P); mt = K.run('all', P.astype(np.float32))[1]; bone = mt == BONE; c = weights(np.array([q.c for q in PLATES])); best = np.full(len(P), 9.); who = np.full(len(P), -1)
    for i, q in enumerate(PLATES): r = ln(P - q.c) / q.R; k = (r < .85) & (r < best); best[k] = r[k]; who[k] = i
    k = bone & (who >= 0); W[k] = W[k] * .30 + c[who[k]] * .70; root = weights(np.array([(q[0][0] + q[0][1]) / 2 for q in HORNS], float))
    # 肩膀一帶平滑過渡，舉臂時不會扯開
    i = np.flatnonzero((ln((np.abs(P) * A(1, 0, 0) + P * A(0, 1, 1) - A(31, 200, -5)) / A(21, 26, 24)) < 1)); t, j = cKDTree(P).query(P[i], 20); g = np.exp(-(t / 3.) ** 2); g /= g.sum(1, keepdims=True)
    for _ in range(12): W[i] = np.einsum('ij,ijk->ik', g, W[j])
    for (Q, r, lo, hi), w in zip(HORNS, root): e, t = tube(P.astype(np.float32), Q, r); q = bone & (e < .8); f = ss(.05, .3, t[q])[:, None]; W[q] = W[q] * (1 - f) + w * f
    return W / W.sum(1, keepdims=True)
NOTE = dict(height=2.50)
def write(P, N, U, F, W):
    out, part = b'', {}
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    x = P / 100; b, w = X.quant(W); lo, hi = x.min(0), x.max(0); assert len(P) < 65536; part = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    e = A(X.EYE[0] * HK * HX, EY - .15, 12.1); q = dict(J, eyeL=e, eyeR=e * MIR); kid = dict(hips='spine1', spine1='spine2', spine2='chest', chest='neck', neck='head', **{k + s: v + s for s in 'LR' for k, v in dict(clav='arm', arm='fore', fore='twist', twist='hand', hand='f31', thigh='shin', shin='foot', foot='toe', f11='f12', f12='f13', f21='f22', f22='f23', f31='f32', f32='f33', f41='f42', f42='f43', f51='f52', f52='f53').items()})
    v = lambda a: [round(float(t) / 100, 5) for t in a]; end = lambda n: TIP[n] if n in TIP else A(0, 248, 2) if n == 'head' else A(0, 224, 13) if n == 'jaw' else q[n] + A(0, 0, 3) if n[:3] == 'eye' else q[kid[n]]; B = sorted(X.ID, key=X.ID.get)
    json.dump(dict(**NOTE, rest=[v(q[n]) for n in B] + [v(q['hips'])] * 5, tip=[v(end(n)) for n in B] + [v(q['hips'])] * 5, parts=dict(skin=part)), open(ROOT + '/src/assets/ext/ravager.json', 'w')); open(ROOT + '/src/assets/ext/ravager.bin', 'wb').write(out); print('寫入', len(P), len(F), len(out), flush=True)
def main(size, faces):
    f = f'{CACHE}/rv_mesh.npz'; P, F = mesh(faces); v, F, U = K.unwrap(dense(P), F, size); P = P[v]; N = K.normal(P.astype(np.float32), .3, False); W = bind(P); np.savez(f, P=P, N=N, U=U, F=F, W=W); write(P, N, U, F, W)
    for im, s, q in zip(K.textures(P, F, U, N, size, .09), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/ravager_{s}.webp', quality=q, method=6)
if __name__ == '__main__':
    grids(); a = sys.argv[1:]
    if a[:1] == ['--preview']: [preview(a[1] + f'_{k}.png', k) for k in (a[2:] or ['body'])]
    elif a[:1] == ['--bind']: pool(); q = dict(np.load(CACHE + '/rv_mesh.npz')); q['W'] = bind(q['P']); np.savez(CACHE + '/rv_mesh.npz', **q); write(*(q[k] for k in 'PNUFW'))
    else: main(int(a[0]) if a else 2048, int(a[1]) if len(a) > 1 else 28000)
