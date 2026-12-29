"""雕塑爬行者的殭屍頭，換掉原稿的臉 → 改寫 src/assets/ext/crawler.bin/.json，輸出 tools/tex/crawler_h{a,n,r}.webp

用法：python3 tools/sculpt_crawler.py <原稿解開後的網格>（只看造型：--preview <圖檔>）；之後依序執行 node tools/pack_ext.mjs crawler、node tools/bake_maps.mjs crawler
需要 numpy、scipy、Pillow、scikit-image、xatlas、fast_simplification。<原稿解開後的網格> 為 tools/import_monsters.py 產生的 crawler.bin 與 crawler.json 所在目錄。

做法：頭顱、顴骨、下顎、眼窩、牙齒等以有向距離場描述並平滑相接；網格由距離場取出後減面，
貼圖上每一點再回到距離場計算法線、凹處遮蔽與材質，所以皺紋、裂口、牙縫不受面數限制。單位為公分，原點在頸後上方 y=1.50 m。
"""
import json, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); A = lambda *v: np.array(v, np.float32); O = np.array([0, 1.50, 0]); rng = np.random.default_rng(7)

# ── 距離場 ──
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def ln(v): return np.sqrt((v * v).sum(-1))
def ball(p, c, r): return ln(p - A(*c)) - r
def ell(p, c, r, rot=None):
    q = p - A(*c)
    if rot is not None: q = q @ rot
    r = A(*r); k0 = ln(q / r); return k0 * (k0 - 1) / (ln(q / (r * r)) + 1e-6)
def cap(p, a, b, r0, r1=None):
    a, b = A(*a), A(*b); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return ln(p - a - t[..., None] * d) - (r0 + ((r0 if r1 is None else r1) - r0) * t)
def rot(ax, ay, az):
    c, s = np.cos, np.sin; X = np.array([[1, 0, 0], [0, c(ax), -s(ax)], [0, s(ax), c(ax)]]); Y = np.array([[c(ay), 0, s(ay)], [0, 1, 0], [-s(ay), 0, c(ay)]]); Z = np.array([[c(az), -s(az), 0], [s(az), c(az), 0], [0, 0, 1]]); return (Z @ Y @ X).astype(np.float32)
def hash3(i): i = i.astype(np.uint32); h = i[..., 0] * np.uint32(374761393) + i[..., 1] * np.uint32(668265263) + i[..., 2] * np.uint32(2147483647); h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177); return ((h ^ (h >> np.uint32(16))) & np.uint32(0xffffff)).astype(np.float32) / 0xffffff
def vn(p):
    i = np.floor(p); f = (p - i).astype(np.float32); f = f * f * (3 - 2 * f); i = i.astype(np.int64) + 5000; r = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1): r = r + hash3(i + [x, y, z]) * np.abs(1 - x - f[..., 0]) * np.abs(1 - y - f[..., 1]) * np.abs(1 - z - f[..., 2])
    return r
def fbm(p, o=4): return sum(vn(p * 2.03 ** k + 7.1 * k) * .5 ** (k + 1) for k in range(o)) / (1 - .5 ** o)
def ridge(p, o=3): return sum((1 - np.abs(2 * vn(p * 2.1 ** k + 3.7 * k) - 1)) * .5 ** (k + 1) for k in range(o)) / (1 - .5 ** o)

# 牙齒：左右不對稱，有缺牙與斷牙。[角度, 寬, 高, 傾斜, 外突]
def teeth(n, lost, broken, w, h):
    a = np.linspace(-1.72, 1.72, n); return [(x, w * (1 - .12 * abs(x)) * rng.uniform(.88, 1.08), h * rng.uniform(.85, 1.15) * (.5 if i in broken else 1), rng.uniform(-.16, .16), rng.uniform(-.10, .10)) for i, x in enumerate(a) if i not in lost]
UP, LOW = teeth(16, {4, 11}, {6, 10}, .40, 1.12), teeth(15, {3, 9}, {5, 12}, .36, 1.05)
def arch(a, up): return A(2.55 * np.sin(a), -.95 if up else -4.05, 3.85 + 3.15 * np.cos(a)) if up else A(2.35 * np.sin(a), -4.05, 3.55 + 3.05 * np.cos(a))
def tooth_field(p):
    d = np.full(p.shape[:-1], 9., np.float32); g = d.copy()
    for S, up in ((UP, True), (LOW, False)):
        for a, w, h, tilt, out in S:
            c = arch(a, up) + A(np.sin(a), 0, np.cos(a)) * out; s = -1 if up else 1; q = (p - c) @ rot(0, a, tilt); y = q[..., 1] * s; b = np.abs(np.stack([q[..., 0], y - h * .42, q[..., 2]], -1)) - A(w - .13, h * .62 - .12, .26 - .12) - np.stack([-.10 * ss(0, h, y) * 0, 0 * y, -.16 * ss(0, h, y)], -1)
            t = ln(np.maximum(b, 0)) + np.minimum(b.max(-1), 0) - .12; d = np.minimum(d, t)
        v = np.linspace(-1.85, 1.85, 17)
        for x, y in zip(v, v[1:]): m, n = arch(x, up), arch(y, up); o = .42 if up else -.42; g = smin(g, cap(p, m + A(0, o, 0), n + A(0, o, 0), .50), .25)
    return d, g

SK, BONE, TOOTH, GUM, RAW, EYE, VOID = range(7)
def field(p, fine=False):
    """回傳距離與材質；fine 時加上貼圖才看得到的細節"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); n1 = fbm(p * .55 + 3); n2 = fbm(p * 1.7 + 9)
    # 頭顱與臉的骨架
    d = ell(p, (0, 7.55, -2.9), (6.6, 7.35, 8.2)); d = smin(d, ell(p, (0, 7.4, 1.4), (5.55, 5.3, 4.75)), 2.); d = smin(d, ell(p, (0, 1.8, 2.8), (4.4, 5.4, 4.5)), 1.8); d = smin(d, ell(p, (0, -.1, 4.3), (3.0, 2.3, 3.4)), 1.); d = smin(d, ell(p, (0, -4.6, 3.9), (3.0, 1.7, 3.55)), .8)
    d = smin(d, cap(m, (4.6, 1.6, -1.4), (4.15, -3.7, .6), .85, .85), 2.0); d = smin(d, cap(m, (4.15, -3.7, .6), (1.4, -6.1, 5.4), .85, 1.05), 1.3); d = smin(d, ell(p, (0, -6.2, 5.6), (1.9, 1.35, 1.5)), .9); d = smin(d, ell(p, (0, -4.6, 1.8), (3.4, 1.9, 4.2)), 1.)
    d = smin(d, cap(m, (.9, 5.55, 7.0), (4.5, 6.75, 4.6), .85, .85), .8); d = smin(d, cap(m, (2.7, 2.5, 6.1), (5.3, 2.9, 3.0), .78), .8); d = smin(d, cap(m, (5.3, 2.9, 3.0), (6.1, 3.6, -1.2), .72, .6), .8)
    d = smin(d, cap(p, (0, 5.4, 6.5), (.1, 2.9, 7.9), .62, .60), .7); d = smin(d, ell(p, (.05, 1.75, 7.3), (1.15, 1.0, 1.0)), .7)
    # 頸：下緣沉進原本的脖子裡
    nr = .84 + .20 * ss(-3.0, -6.0, y) - .06 * ss(-6.2, -8.0, y); neck = (np.sqrt((x / (4.55 * nr)) ** 2 + ((z + 2.9 + .06 * (y + 6)) / (4.85 * nr)) ** 2) - 1) * 4.5; neck = smax(neck, y - 2.5, 1.5)
    neck = smin(neck, cap(m, (4.6, 0, -3.4), (2.0, -7.6, .5), .75, .62), .6); neck = smin(neck, cap(p, (0, -4.5, -.3), (0, -8., .9), 1.25, 1.1) - .10 * np.cos(y * 5.5), .5); d = smin(d, neck, 1.3); d = smax(d, (np.sqrt((x / 4.0) ** 2 + ((z + 3.3) / 3.9) ** 2) - 1) * 4 - 6 * ss(-7.3, -5.9, y) - 60 * ss(-6.1, -5.5, y) - 60 * ss(2.4, 3.4, z), .5)
    # 凹陷：太陽穴、臉頰、眼窩
    d = smax(d, -ell(m, (7.2, 6.7, 2.6), (1.7, 2.5, 2.9)), 1.4); d = smax(d, -ell(m, (5.3, -.9, 3.9), (2.15, 2.8, 2.9)), 1.0); d = smax(d, -ell(m, (3.0, 4.45, 7.0), (1.95, 1.45, 2.3), rot(0, 0, .12)), .55)
    # 耳：左耳完整，右耳只剩殘根
    E = rot(0, -.35, -.10); ear = ell(m, (6.75, 3.3, -1.9), (.62, 2.3, 1.45), E); ear = smax(ear, -ell(m, (7.35, 3.5, -1.5), (.62, 1.5, .85), E), .25); ear = np.where(x < 0, smax(ear, y - 2.9 - 1.6 * (n2 - .5), .2), ear); d = smin(d, ear, .35)
    d += (n1 - .5) * .55 + (n2 - .5) * .16
    skin = d.copy(); mat = np.zeros(d.shape, np.int8); edge = np.full(d.shape, 9., np.float32)
    # 頭皮與額頭被扯掉一塊，露出顱骨；左臉頰皮膚剝落，露出肌肉纖維
    bone = ln((p - A(-2.7, 9.6, 5.2)) / A(2.5, 2.7, 3.2)) - 1 + (n2 - .5) * .55 + (n1 - .5) * .9; raw = ln((p - A(4.4, 1.0, 4.4)) / A(1.9, 2.9, 2.6)) - 1 + (n2 - .5) * .9; raw2 = ln((p - A(-3.0, -8.2, .8)) / A(2.6, 1.3, 2.6)) - 1 + (n2 - .5) * .9
    for w, id_, depth in ((bone, BONE, .24), (raw, RAW, .26), (raw2, RAW, .30)): d = d + depth * ss(.03, -.06, w) - .09 * np.exp(-((w - .10) / .07) ** 2); mat = np.where(w < 0, id_, mat); edge = np.minimum(edge, np.abs(w))
    # 塌掉的鼻子：兩個淚滴形孔洞
    nose = ell(m, (.52, 1.55, 8.1), (.52, 1.0, 1.7), rot(0, 0, .30)) + (n2 - .5) * .25; d = smax(d, -nose, .16); mat = np.where(nose < .10, RAW, mat); edge = np.minimum(edge, np.abs(nose))
    # 口腔；右頰裂到臼齒，嘴唇乾縮翻起
    wob = (vn(np.stack([x * 1.6, y * .6, z * 1.2], -1)) - .5) * .75 + (n2 - .5) * .5; mouth = ell(p, (.1, -2.5, 4.4), (2.8, 1.85, 5.2)) + wob * .55; mouth = smin(mouth, ell(p, (-3.7, -2.1, 3.6), (2.3, 1.15, 2.6), rot(0, 0, -.18)) + wob * .5, .35)
    lip = np.sqrt((skin + .05) ** 2 + (mouth - .10) ** 2) - .27; inside = mouth < .06; d = smax(d, -mouth, .14); d = smin(d, lip, .14); mat = np.where(inside | (mouth < .34) & (skin > -.5), RAW, mat); mat = np.where((mouth < -.12) & (skin < -.9), VOID, mat); edge = np.minimum(edge, np.abs(mouth))
    tongue = ell(p, (.3, -4.0, 3.0), (1.35, .55, 2.7)); mat = np.where(tongue < d, GUM, mat); d = np.minimum(d, tongue)
    t, g = tooth_field(p); g = np.where(skin < .35, g, 9.); mat = np.where(g < d + .02, GUM, mat); d = smin(d, g, .12); mat = np.where(t < d + .015, TOOTH, mat); d = np.minimum(d, t)
    # 裂口間牽著的筋
    for a, b, r in (((-3.5, -.7, 5.3), (-3.3, -4.0, 4.7), .13), ((-4.3, -.8, 3.9), (-4.1, -3.7, 3.6), .17), ((-2.6, -.9, 6.5), (-2.9, -3.9, 5.7), .08), ((2.5, -1.0, 6.4), (2.35, -4.0, 5.9), .10), ((-4.8, -1.0, 2.7), (-4.4, -3.6, 2.6), .14)):
        s = cap(p, a, b, r) + .10 - .20 * np.abs((y + 2.4) / 1.8) ** 2 * .6; mat = np.where(s < d, RAW, mat); d = smin(d, s, .22)
    # 眼：左眼混濁半閉，右眼只剩窟窿與垂下的組織
    eye = ball(p, (3.0, 4.35, 5.0), 1.22); lid = smax(ball(p, (3.0, 4.35, 4.97), 1.44), -ell(p, (2.95, 4.12, 6.5), (1.32, .54, 1.6), rot(0, 0, .20)), .10); d = smin(d, lid, .28); mat = np.where(eye < d + .01, EYE, mat); d = np.minimum(d, eye)
    hole = ell(p, (-3.0, 4.45, 5.6), (1.30, 1.0, 2.0)) + (n2 - .5) * .5; d = smax(d, -hole, .18); mat = np.where(hole < .12, RAW, mat); mat = np.where((hole < 0) & (z < 4.6), VOID, mat); edge = np.minimum(edge, np.abs(hole)); s = cap(p, (-2.7, 3.9, 5.2), (-2.55, 2.3, 7.1), .20, .13); mat = np.where(s < d, RAW, mat); d = smin(d, s, .15)
    if not fine: return d, mat, edge
    sk = (mat == SK) * ss(0, .25, edge)
    # 皺紋：額頭橫紋、眉間直紋、眼下與法令紋；再加乾裂的皮膚與毛孔
    fore = ss(6.6, 7.6, y) * ss(12.5, 9.5, y) * ss(1, 4, z); d += sk * fore * .075 * (np.sin(y * 5.2 + (n1 - .5) * 9 + np.cos(x * .7) * 1.4) * .5 - .2) * ss(.35, .6, fbm(p * 1.1 + 2))
    d -= sk * .10 * np.exp(-((m[..., 0] - .55) / .16) ** 2) * ss(4.8, 5.6, y) * ss(7.6, 6.4, y) * -1 * ss(3, 5, z); a = ln((m - A(3.0, 4.45, 6.2)) * A(1, 1.25, .6)); d += sk * .06 * np.sin(a * 9 + n2 * 5) * ss(1.6, 1.9, a) * ss(3.4, 2.3, a) * ss(5.0, 3.4, y)
    f = np.abs(m[..., 0] - (1.35 + (1.9 - y) * .42 + (n2 - .5) * .5)); d += sk * .16 * np.exp(-(f / .15) ** 2) * ss(2.4, 1.6, y) * ss(-1.4, -.4, y) * ss(4, 6, z)
    flow = np.stack([x * 2.2, y * .55, z * 2.2], -1); d += sk * .13 * (ridge(flow + n1[..., None] * 2) - .62) * ss(6, 3, y); d += sk * .05 * ss(.84, .95, ridge(p * 1.5 + n1[..., None] * 1.5)); d += sk * ((ridge(p * 5.5) - .6) * .022 + (fbm(p * 13, 2) - .5) * .024)
    d += (mat == BONE) * ((fbm(p * 5) - .5) * .05 + .10 * ss(.90, .97, ridge(p * .75 + n2[..., None])))
    fib = np.stack([x * 5 + y * 1.4, (y - x) * .7, z * 4.5], -1); d += (mat == RAW) * ((ridge(fib) - .6) * .17 + (n2 - .5) * .10); d += (mat == GUM) * (fbm(p * 6, 3) - .5) * .08; d += (mat == TOOTH) * ((fbm(np.stack([x * 7, y * 1.5, z * 7], -1), 3) - .5) * .05 + .05 * ss(.82, .92, ridge(p * 2.4)))
    return d, mat, edge
JOB = {'d': lambda q: field(q)[:1], 'all': lambda q: field(q, True), 'fd': lambda q: field(q, True)[:1]}
def work(a): return JOB[a[0]](a[1])
POOL = None
def run(k, p, n=60000):
    global POOL
    if POOL is None: import multiprocessing as mp; POOL = mp.get_context('fork').Pool()
    r = POOL.map(work, [(k, p[i:i + n]) for i in range(0, len(p), n)], 1); return [np.concatenate(q) for q in zip(*r)]
def dist(p): return run('d', p)[0]
def normal(p, h, fine): e = np.eye(3, dtype=np.float32) * h; k = 'fd' if fine else 'd'; g = np.stack([run(k, p + e[i])[0] - run(k, p - e[i])[0] for i in range(3)], -1); return (g / (ln(g)[..., None] + 1e-9)).astype(np.float32)

# ── 網格 ──
def mesh(step=.17, target=9000):
    from skimage.measure import marching_cubes
    import fast_simplification
    lo, hi = A(-8.6, -8.6, -12.4), A(8.6, 15.8, 9.6); C = 4; n = np.ceil((hi - lo) / step / C).astype(int) * C + 1; ax = [lo[k] + np.arange(n[k]) * step for k in range(3)]; V = np.full(n, 5., np.float32)
    c = np.stack(np.meshgrid(*[a[::C] for a in ax], indexing='ij'), -1).astype(np.float32); dc = dist(c.reshape(-1, 3)).reshape(c.shape[:3]); near = np.abs(dc) < step * C * 2.2
    V[:] = np.repeat(np.repeat(np.repeat(dc, C, 0), C, 1), C, 2)[:n[0], :n[1], :n[2]]; near = np.repeat(np.repeat(np.repeat(near, C, 0), C, 1), C, 2)[:n[0], :n[1], :n[2]]; near = near | np.roll(near, C // 2, 0) | np.roll(near, -C // 2, 1) | np.roll(near, -C // 2, 2) | np.roll(near, -C // 2, 0)
    i = np.argwhere(near); V[near] = dist(np.stack([ax[k][i[:, k]] for k in range(3)], -1).astype(np.float32))
    P, F, _, _ = marching_cubes(V, 0); P = P * step + lo; F = F[:, ::-1] if np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])[:, 1][P[F].mean(1)[:, 1].argsort()[-50:]].mean() < 0 else F
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, l = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(P), len(P)))); F = F[l[F[:, 0]] == np.bincount(l).argmax()]
    # 臉部保留較多面：先分成前後兩半各自減面會有接縫，因此改為放大臉部座標再減面
    k = 1 + 1.1 * ss(1.5, 4.5, P[:, 2]) * ss(8.5, 6, P[:, 1]); q, g = fast_simplification.simplify((P * k[:, None]).astype(np.float32), F.astype(np.int32), target_count=target, agg=7); from scipy.spatial import cKDTree
    P = P[cKDTree(P * k[:, None]).query(q)[1]]; u = np.unique(g, return_inverse=True); P, F = P[u[0]], u[1].reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; print('網格', len(P), len(F)); return P, F

# ── 展開與貼圖 ──
def unwrap(P, F, size):
    import xatlas
    a = xatlas.Atlas(); a.add_mesh(P.astype(np.float32), F.astype(np.uint32)); c = xatlas.ChartOptions(); c.max_cost = 6; o = xatlas.PackOptions(); o.resolution = size; o.padding = 6; o.bilinear = True; a.generate(c, o); v, f, uv = a[0]; print('展開', a.chart_count, '塊，使用率 %.2f' % a.utilization); return v, f.astype(int), uv
def raster(uv, F, size):
    """每個貼圖像素屬於哪個三角形與重心座標；外緣多畫 3 像素"""
    tri = np.full((size, size), -1); bar = np.zeros((size, size, 3), np.float32); q = uv * size
    for grow in (3., 0.):
        for i, f in enumerate(F):
            a, b, c = q[f]; lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c) - grow).astype(int), 0); hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c) + grow).astype(int) + 1, size); D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(D) < 1e-9 or (hi <= lo).any(): continue
            X, Y = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / D; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / D; w = 1 - u - v; L = np.sqrt(abs(D)); e = grow / L * 1.2; ok = (u >= -e) & (v >= -e) & (w >= -e)
            s = tri[lo[1]:hi[1], lo[0]:hi[0]]; k = ok & ((s < 0) if grow else True); s[k] = i; bar[lo[1]:hi[1], lo[0]:hi[0]][k] = np.stack([u, v, w], -1)[k]
    return tri, bar
C = lambda *v: A(*v)
def paint(p, n, mat, edge, d_ao):
    """底色（線性）與粗糙度"""
    a, b, c = fbm(p * .5 + 1), fbm(p * 1.6 + 5), fbm(p * 7 + 2, 3); mix = lambda x, y, t: x + (y - x) * t[..., None]; y = p[..., 1]
    s = mix(C(.24, .205, .135), C(.115, .105, .070), ss(.38, .60, a)); s = mix(s, C(.17, .085, .060), ss(.55, .72, fbm(p * .7 + 31)) * .8); s = mix(s, C(.085, .070, .045), ss(.5, .7, b) * .55); s = mix(s, C(.095, .080, .088), ss(.54, .72, fbm(p * .8 + 20)) * .6); v = ss(.86, .95, ridge(p * 1.1 + a[..., None] * 1.5)); s = mix(s, C(.075, .06, .085), v * .6)
    de = np.minimum(ln((p - A(3., 4.4, 6.2)) * A(1, 1.2, .8)), ln((p - A(-3., 4.4, 6.2)) * A(1, 1.2, .8))); s = mix(s, C(.075, .035, .032), ss(3.0, 1.5, de) * .85); s = mix(s, C(.050, .040, .027) * (.6 + .9 * ridge(np.stack([p[..., 0] * 4, y * .8, p[..., 2] * 1.2], -1)))[..., None], ss(9.5, 11.5, y - p[..., 2] * .35 + (b - .5) * 3) * .88)
    o = s; r = .72 + .16 * c
    bn = mix(mix(C(.22, .175, .10), C(.095, .058, .03), ss(.35, .6, b)), C(.035, .018, .012), ss(.80, .95, ridge(p * 1.3 + a[..., None])) * .8); rw = mix(C(.125, .022, .016), C(.040, .008, .007), ss(.35, .65, b)); rw = mix(rw, C(.21, .10, .06), ss(.78, .92, ridge(np.stack([p[..., 0] * 5 + y * 1.4, (y - p[..., 0]) * .7, p[..., 2] * 4.5], -1))) * .35)
    root = np.minimum(np.abs(y + 1.0), np.abs(y + 4.05)); th = mix(C(.36, .29, .15), C(.12, .072, .035), np.clip(ss(.62, .05, root) + ss(.55, .75, b) * .6, 0, 1)); gm = mix(C(.095, .030, .028), C(.032, .012, .012), ss(.4, .6, b))
    q = p - A(3.0, 4.35, 5.0); q = q / (ln(q)[..., None] + 1e-6); t = ln(q[..., :2] - A(-.10, -.16)); ey = mix(C(.36, .30, .19), C(.20, .04, .025), np.maximum(ss(.70, .92, ridge(q * 3 + 2)), ss(.55, .95, t) * .7)); ey = mix(ey, C(.13, .14, .115), ss(.54, .44, t)); ey = mix(ey, C(.27, .29, .25), ss(.42, .25, t) * (.6 + .4 * c)); ey = mix(ey, C(.12, .13, .115), ss(.20, .06, t) * .8)
    for id_, col, ro in ((BONE, bn, .62), (RAW, rw, .46), (TOOTH, th, .42), (GUM, gm, .40), (EYE, ey, .25), (VOID, rw * .12, .8)): k = (mat == id_)[..., None]; o = np.where(k, col, o); r = np.where(k[..., 0], ro + .1 * c, r)
    k = ss(.55, .0, edge) * (mat == SK); o = mix(o, C(.075, .014, .010), k * .85); r = r - .15 * k
    # 裂口往下流的乾血
    g = ss(.50, .62, vn(np.stack([p[..., 0] * 2.3 + b * 1.6, y * .22, p[..., 2] * 2.3 + a * 2], -1)) * .7 + c * .35) * (mat == SK); drip = ss(0, 1.6, vn(np.stack([p[..., 0] * 1.5 + 9, 0 * y, p[..., 2] * 1.5], -1)) * 7.5 - 1.4 + (y + 3.6)) * (.45 + .55 * ss(.3, .6, b)); f = np.maximum(ss(-1.2, -3.0, y) * ss(2.5, 5, p[..., 2]) * drip, np.maximum(ss(3.6, 2.6, y) * ss(-2, 1.8, y) * ss(1.6, .6, np.abs(p[..., 0] + 2.8)) * ss(4, 5.5, p[..., 2]), ss(9.5, 8, y) * ss(4.9, 6.2, y) * ss(2.3, .8, np.abs(p[..., 0] + 3.2)))); o = mix(o, C(.060, .010, .007), g * f * .9)
    o = o * (.72 + .56 * c)[..., None] * (.20 + .80 * d_ao)[..., None]; return o, r
def look(d, h, ao=((.25, .35), (.7, .35), (1.6, .30))):
    """貼圖上一點的法線、遮蔽與顏色"""
    m, e = run('all', d)[1:]; g = normal(d, .12, False); o = sum(w * np.clip(dist(d + g * x) / x, 0, 1) for x, w in ao); n = normal(d, h, True); return n, *paint(d, n, m, e, o)
def preview(out, views=((0, 0), (38, 0), (-38, 0), (90, 5)), S=440):
    """不經網格直接成像，用來檢查雕塑"""
    ims = []
    for yaw, pit in views:
        Q = rot(np.radians(pit), np.radians(yaw), 0); X, Y = np.meshgrid((np.arange(S) + .5) / S * 24 - 12, 15 - (np.arange(int(S * 1.05)) + .5) / S * 24); o = (np.stack([X, Y, 0 * X + 16], -1).reshape(-1, 3) @ Q.T).astype(np.float32); v = (A(0, 0, -1) @ Q.T).astype(np.float32); t = np.zeros(len(o), np.float32); live = np.arange(len(o)); hit = np.zeros(len(o), bool)
        for _ in range(42):
            d = dist(o[live] + v * t[live, None]); t[live] += d * .75; hit[live[np.abs(d) < .02]] = True; live = live[(np.abs(d) >= .02) & (t[live] < 32)]
            if not len(live): break
        p = o[hit] + v * t[hit, None]; n, c, r = look(p, .035); im = np.full((len(o), 3), .03, np.float32); L = 0
        for l, k in (((.5, .75, .7), A(1.7, 1.6, 1.4)), ((-.8, .2, .5), A(.5, .6, .8))): l = A(*l) / np.linalg.norm(l) @ Q.T; H = l - v; H = H / np.linalg.norm(H); L = L + k * np.clip(n @ l, 0, 1)[:, None] * (c * 1.6 + .10 * (1 - r)[:, None] * (np.clip(n @ H, 0, 1) ** 24)[:, None] * 3)
        im[hit] = L + c * .35; ims.append((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8).reshape(*X.shape, 3))
    Image.fromarray(np.concatenate(ims, 1)).save(out)
def textures(P, F, uv, N, size, h=.035):
    tri, bar = raster(uv, F, size); yx = np.argwhere(tri >= 0); T = tri[tri >= 0]; B = bar[tri >= 0][..., None]; f = F[T]; p = (P[f] * B).sum(1).astype(np.float32); n0 = (N[f] * B).sum(1); n0 /= ln(n0)[..., None]
    for _ in range(2): d = dist(p); p = (p - n0 * np.clip(d, -.25, .25)[..., None] * .8).astype(np.float32) # 貼回真正的曲面
    n, col, ro = look(p, h)
    # 切線空間：與 three 由 UV 導數求得的切線一致
    e1, e2 = P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]; u1, u2 = uv[F[:, 1]] - uv[F[:, 0]], uv[F[:, 2]] - uv[F[:, 0]]; D = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1]; D = np.where(np.abs(D) < 1e-12, 1e-12, D)[:, None]; tx, ty = (e1 * u2[:, 1:] - e2 * u1[:, 1:]) / D, (e2 * u1[:, :1] - e1 * u2[:, :1]) / D
    un = lambda v: v / (ln(v)[..., None] + 1e-9); tx, ty = un(tx)[T], un(ty)[T]; tx = un(tx - n0 * (tx * n0).sum(-1, keepdims=True)); ty = un(ty - n0 * (ty * n0).sum(-1, keepdims=True)); nt = np.stack([(n * tx).sum(-1), (n * ty).sum(-1), np.maximum((n * n0).sum(-1), .15)], -1); nt = un(nt)
    ims = []
    for v, base in ((np.clip(col, 0, 1) ** (1 / 2.2), .12), (nt * .5 + .5, (.5, .5, 1)), (ro[:, None], .8)):
        im = np.ones((size, size, v.shape[1]), np.float32) * np.float32(base); im[yx[:, 0], yx[:, 1]] = v; ims.append(Image.fromarray((np.clip(im, 0, 1)[::-1] * 255 + .5).astype(np.uint8).squeeze()))
    return ims

# ── 寫入 ──
def main(src):
    I = json.load(open(os.path.join(src, 'crawler.json'))); raw = open(os.path.join(src, 'crawler.bin'), 'rb').read(); p = I['parts']['skin']; get = lambda k, t: np.frombuffer(raw, t, p[k][1], p[k][0])
    P0 = get('pos', np.uint16).reshape(-1, 3); X = P0 / 65535 * (np.array(p['hi']) - p['lo']) + p['lo']; F0 = get('index', np.uint16).reshape(-1, 3).astype(int); U0 = get('uv', np.uint16).reshape(-1, 2); W0 = get('weight', np.uint8).reshape(-1, 4); B0 = get('bone', np.uint8).reshape(-1, 4); N0 = get('nrm', np.int8).reshape(-1, 4)
    # 去掉原本的臉、後腦、耳朵、眼睛與牙齒，留下頭髮、脖子與身體
    c, u = X[F0].mean(1), (U0 / 65535)[F0].mean(1); hi = c[:, 1] > 1.40; box = lambda a, b, e, f: (u[:, 0] > a) & (u[:, 0] < b) & (u[:, 1] > e) & (u[:, 1] < f); gone = hi & (box(0, .31, 0, .29) | box(.28, .40, .015, .25) | box(.90, 1, .76, .87) | box(0, .08, .28, .46) | box(.60, .69, .68, .74) | box(.92, 1, .32, .62) & (np.abs(c[:, 0]) < .06) & (c[:, 1] < 1.55))
    F0 = F0[~gone]; k, F0 = np.unique(F0, return_inverse=True); F0 = F0.reshape(-1, 3); print('身體', len(k), len(F0), '移除', gone.sum())
    size = 1024; P, F = mesh(); P, F, uv = (lambda v, f, t: (P[v], f, t))(*unwrap(P, F, size)); N = normal(P.astype(np.float32), .10, False); ims = textures(P, F, uv, N, size)
    for im, s, q in zip(ims, 'anr', (92, 92, 88)): im.save(f'{ROOT}/tools/tex/crawler_h{s}.webp', quality=q, method=6)
    y = P[:, 1]; h = ss(-8.2, -3.0, y + ss(0, 5, P[:, 2]) * 4) * 255; h = np.round(h).astype(int); ch = np.round(ss(-6.5, -8.6, y) * 40).astype(int) * (h < 200); bw = np.stack([h, 255 - h - ch, ch, 0 * h], 1).astype(np.uint8); bb = np.tile(np.array([53, 52, 11, 0], np.uint8), (len(P), 1)); Q = P / 100 + O
    parts, out = {}, b''
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    for name, x, nn, t, b, w, f in (('skin', X[k], N0[k], U0[k], B0[k], W0[k], F0), ('head', Q, np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8), np.round(uv * 65535).astype(np.uint16), bb, bw, F)):
        lo, hi_ = x.min(0), x.max(0); parts[name] = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi_], pos=put(np.round((x - lo) / (hi_ - lo) * 65535).astype(np.uint16)), nrm=put(nn), uv=put(t), bone=put(b), weight=put(w), index=put(f.astype(np.uint16)))
    for q in ('raw', 'pack'): I.pop(q, None)
    I['parts'] = parts; open(ROOT + '/src/assets/ext/crawler.bin', 'wb').write(out); json.dump(I, open(ROOT + '/src/assets/ext/crawler.json', 'w'))
if __name__ == '__main__': preview(sys.argv[2]) if sys.argv[1] == '--preview' else main(sys.argv[1])
