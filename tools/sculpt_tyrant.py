"""雕塑暴君的頭：精瘦的人形頭骨，右臉長滿骨甲，左臉眼窩封死、肌肉外露；原始模型備份在 tools/orig/ → 改寫 src/assets/ext/tyrant.bin/.json，輸出 tools/tex/tyrant_h{a,n,r}.webp

用法：python3 tools/sculpt_tyrant.py <原稿解開後的網格>（只看造型：--preview <圖檔>）；之後依序執行 node tools/pack_ext.mjs tyrant、node tools/bake_maps.mjs tyrant
<原稿解開後的網格> 為 tools/import_monsters.py 產生的 tyrant.bin 與 tyrant.json 所在目錄；雕塑函式與 tools/sculpt_crawler.py、sculpt_axeman.py 共用。
座標原點為綁定座標 O（m），放大 SCALE 倍後以公分計。
"""
import json, sys
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
import sculpt_axeman as X
import sculpt_crawler as K
from sculpt_crawler import A, ROOT, ball, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn
SK, BONE, TOOTH, GUM, RAW, EYE, VOID = range(7); SCALE, O = 2.15, np.array([0, 2.08, .235]); rng = np.random.default_rng(11)
UPY, LOY, MID = -2.35, -5.75, -4.15; EYE_AT = A(-2.95, 2.75, 5.35)
arch = lambda a, up: A((4.0 if up else 3.9) * np.sin(a), UPY if up else LOY, 3.2 + (4.1 if up else 3.9) * np.cos(a))
# 稀疏、長短不一的尖牙：(角度, 粗細, 長度, 傾斜)
UP = [(-1.25, .42, 1.2, .1), (-.90, .66, 1.85, .10), (-.46, .40, .95, -.05), (-.12, .56, 1.45, .10), (.20, .44, 1.0, -.04), (.50, .72, 1.85, -.12), (1.0, .42, .9, .05), (1.32, .40, .9, -.05)]
LOW = [(-1.1, .40, 1.0, -.1), (-.64, .64, 1.6, -.12), (-.36, .40, .9, .06), (-.05, .38, .75, 0), (.22, .40, .85, .05), (.80, .66, 1.6, .14), (1.16, .40, .8, .05)]
def curve(p, pts, rs, n=6):
    """粗細漸變的彎管"""
    a, b, c = (np.array(q, float) for q in pts); t = np.linspace(0, 1, n + 1); q = ((1 - t) ** 2)[:, None] * a + (2 * t * (1 - t))[:, None] * b + (t ** 2)[:, None] * c; r = np.interp(t, np.linspace(0, 1, len(rs)), rs); d = np.full(p.shape[:-1], 9., np.float32)
    for i in range(n): d = np.minimum(d, cap(p, tuple(q[i]), tuple(q[i + 1]), r[i], r[i + 1]))
    return d
def base(p):
    """精瘦的人形頭骨，不含細節；骨甲貼著它的表面"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1)
    d = ell(p, (0, 7.0, -2.4), (6.1, 6.6, 7.9)); d = smin(d, ell(p, (0, 6.8, 1.6), (5.4, 5.2, 5.4)), 2.); d = smin(d, ell(p, (0, .8, 2.2), (5.2, 5.0, 4.8)), 1.8); d = smin(d, ell(p, (0, -2.0, 3.9), (4.3, 2.4, 3.6)), 1.)
    d = smin(d, cap(m, (.7, 4.6, 7.2), (4.9, 5.4, 4.7), 1.05, .72), 1.); d = smin(d, cap(m, (2.8, 1.0, 6.1), (6.3, 1.7, 2.2), .85, .85), .9); d = smin(d, cap(m, (6.3, 1.7, 2.2), (5.9, 1.9, -2.6), .85, .7), .9); d = smin(d, cap(p, (0, 4.6, 6.9), (0, 2.0, 7.7), .60, .62), .8)
    d = smin(d, cap(m, (5.4, .2, -2.0), (5.6, -4.6, .4), 1.2, 1.25), 1.8); d = smin(d, ell(m, (5.0, -.6, -2.6), (1.7, 4.2, 2.8)), 1.6); d = smin(d, cap(m, (5.8, -4.9, .6), (2.4, -7.7, 6.2), 1.25, 1.35), 1.2); d = smin(d, ell(p, (0, -7.7, 6.0), (2.5, 1.45, 1.1)), .9); d = smin(d, ell(p, (0, -6.6, 2.2), (4.7, 1.4, 4.4)), .9)
    d = smin(d, cap(p, (0, -13, -11), (0, -1., -5), 8.3, 5.4), 1.4); d = smin(d, cap(p, (0, 3.0, -8), (0, 2.0, -16), 5.2, 7.2), 2.); d = smin(d, cap(m, (3.2, 1.5, -8), (7.0, -1.5, -15), 4.2, 5.6), 2.)
    d = smax(d, -ell(m, (7.0, 6.2, 2.2), (1.7, 2.4, 3.0)), 1.3); d = smax(d, -ell(m, (6.9, -2.2, 4.2), (1.9, 2.3, 3.0)), .9); return d
def poly_exact(u, v, P):
    """平面多邊形的有號距離"""
    P = np.array(P, float); d = np.full(u.shape, 1e9, np.float32); sg = np.ones(u.shape, np.float32)
    for (ax, ay), (bx, by) in zip(P, np.roll(P, 1, 0)): ex, ey = bx - ax, by - ay; wx, wy = u - ax, v - ay; t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1); d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2); c = np.stack([v >= ay, v < by, ex * wy > ey * wx]); sg = np.where(c.all(0) | ~c.any(0), -sg, sg)
    return sg * np.sqrt(d)
GRID = {}
def poly(u, v, P, st=.1, ext=20):
    """先算成格點再內插，形狀固定時快很多"""
    k = tuple(P)
    if k not in GRID: g = np.arange(-ext, ext + st, st, dtype=np.float32); GRID[k] = poly_exact(*np.meshgrid(g, g, indexing='ij'), P)
    return map_coordinates(GRID[k], [(u + ext) / st, (v + ext) / st], order=1, mode='nearest')
# 右臉的骨甲。正面看 (x, y)：從眉骨一路長到頭頂的大板；側面看 (z, y)：往後掃的顱側骨片、兩層顴骨、下顎骨刃
BROW = [(.1, 4.0), (.5, 5.6), (-.5, 8.0), (-1.6, 10.2), (-2.2, 12.6), (-3.9, 14.6), (-4.0, 12.2), (-5.4, 10.6), (-4.7, 8.6), (-6.4, 7.0), (-6.6, 4.9), (-4.6, 4.7), (-2.6, 4.2), (-1.0, 3.2)]
SIDE = [([(5.4, 10.2), (2.4, 13.6), (-2., 14.6), (-6., 13.2), (-11.5, 11.6), (-6.5, 11.3), (-3., 11.7), (0, 10.6), (3., 9.4)], 1.15), ([(5.0, 8.6), (1.8, 9.9), (-2.6, 10.4), (-6., 9.4), (-12., 8.4), (-7., 7.4), (-3.2, 8.0), (-.4, 6.8), (2.8, 7.2), (5.2, 6.0)], 1.25), ([(5.2, 5.6), (1.6, 6.0), (-1.4, 6.5), (-5., 5.8), (-9.5, 5.6), (-5.4, 3.9), (-2.4, 4.5), (.8, 3.6), (3.2, 4.4)], 1.0),
        ([(7.6, 1.5), (5.6, 1.2), (3.6, 2.2), (1.2, 2.4), (-.6, 3.7), (-3.6, 3.6), (-2.0, 1.6), (-3.0, .4), (.6, .2), (3.2, -.7), (5.4, -.4), (7.4, -1.0)], 1.15), ([(6.8, -1.3), (4.6, -1.0), (2.2, -1.5), (-.8, -.6), (-4.4, .2), (-2.8, -1.6), (-3.2, -3.0), (0, -2.7), (2.6, -3.5), (5.0, -2.9)], .95)]
JAW = [(-2.6, -2.0), (-3.0, -4.4), (-.6, -6.0), (2.6, -8.0), (6., -9.6), (9.6, -10.4), (10.6, -8.4), (9.8, -5.6), (8.4, -3.7), (7.3, -5.0), (5.2, -5.4), (2.6, -4.6), (.4, -4.0), (-1.2, -3.2)]
SPIKES = [(((-3.0, 11.6, 3.6), (-4.0, 13.8, 2.2), (-4.4, 15.0, -2.2)), (1.0, .72, .06)), (((-6.0, 8.8, .8), (-7.8, 10.4, .6), (-8.4, 12.6, -1.8)), (.9, .66, .06)), (((-6.0, 1.4, 1.0), (-8.6, 1.5, 1.4), (-9.6, 5.0, -.4)), (1.2, .95, .08)), (((-5.8, -.8, -.6), (-7.6, -.8, -1.2), (-8.4, 1.6, -4.0)), (.8, .6, .06))]
def many(p, L, pad=2.5):
    """多條彎管取最近；離範圍太遠的只給大概距離"""
    Q = np.array([q for a, _ in L for q in a], float); r = max(max(r) for _, r in L); far = ln(np.maximum(np.maximum(Q.min(0) - r - p, p - Q.max(0) - r), 0)); d = (far + .9 * pad).astype(np.float32); k = far < pad
    if k.any(): d[k] = np.minimum(d[k] * 0 + 9, np.minimum.reduce([curve(p[k], a, c) for a, c in L]))
    return d
def slab(w, b0, th, k=.16):
    """骨板：邊緣翹起、中間微凹的厚板，貼著臉長"""
    w = np.maximum(w, -b0 - 1.1) # 只長在表面，不填滿口腔
    return smax(w, b0 - th * (.42 + .72 * ss(0, .55, -w) - .34 * ss(.6, 1.9, -w)), k) * .7
def blade(p, b0=None):
    b0 = base(p) if b0 is None else b0; x, y, z = p[..., 0], p[..., 1], p[..., 2]; er = (vn(p * .75 + 21) - .5) * .9
    w = np.maximum(poly(z, y, JAW) + er, x + 1.0 - .12 * (y + 6)); d = slab(w, b0, 1.5); tip = curve(p * A(1.5, 1, 1) + A(.9, 0, 0), ((-2.4, -8.0, 7.8), (-1.6, -10., 8.8), (-1.2, -12.2, 8.6)), (1.7, 1.1, .08)); up = curve(p * A(1.5, 1, 1.1) + A(1.6, 0, 0), ((-3.4, -6.4, 7.9), (-3.8, -5.0, 9.6), (-4.2, -3.1, 10.0)), (1.5, .85, .07)); return smin(smin(d, tip, .5), up, .5)
def bones(p, b0):
    k = (p[..., 0] < 3.5) & (b0 < 5); d, j = b0 + 1., b0 + 1.
    if k.any(): d[k], j[k] = bones_(p[k], b0[k])
    return d, j
def bones_(p, b0):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; er = (vn(p * .75 + 11) - .5) * 1.1 + (vn(p * 1.9 + 4) - .5) * .22; d = slab(np.maximum(poly(x, y, BROW) + er * .8, -z), b0, 1.55 + .45 * ss(6.4, 4.6, y))
    for P, t in SIDE: d = smin(d, slab(np.maximum(poly(z, y, P) + er, x + 2.0), b0, t), .12)
    under = np.maximum(np.maximum(poly(z, y, [(4, 11), (-5, 12), (-7, 6), (-3, -2), (4, -3), (6, 0), (4.4, 1.8), (3.6, 4.4), (5, 6)]) + er, x + 3.6), (vn(p * .8 + 31) - .47) * 3) # 骨板之間相連的薄骨，留有露出肉的孔洞
    return smin(smin(d, smax(under, b0 - .30, .2), .3), many(p * A(1, 1, 1), SPIKES) + er * .2, .45), blade(p, b0)
# 肌肉束：左頰、封死的眼窩、脖子
def lerp3(a, b, t): return np.array(a, float) * (1 - t) + np.array(b, float) * t
J = lambda k=.25: rng.uniform(-k, k, 3)
# 深層咬肌近乎垂直，淺層由顴骨斜向嘴角與下巴，兩層交錯、粗細不一
CHEEK = [((tuple(lerp3((6.2, 1.2, 1.6), (6.1, .7, -1.6), t) + J()), tuple(lerp3((6.6, -2.4, 2.6), (6.5, -2.2, -1.), t) + J()), tuple(lerp3((5.0, -6.2, 3.6), (6.0, -5.2, .2), t) + J())), (.25, rng.uniform(.40, .75), .22)) for t in np.linspace(0, 1, 7)] \
  + [((tuple(lerp3((3.8, .9, 6.0), (6.9, 1.6, .6), t) + J(.2)), tuple(lerp3((4.2, -1.6, 6.1), (6.9, -2.6, 3.2), t) + J(.35)), tuple(lerp3((3.9, -3.2, 6.6), (3.0, -7.6, 6.6), t ** .8) + J(.2))), (.20, rng.uniform(.26, .60), .16)) for t in np.linspace(0, 1, 12)]
def chord():
    """橫越眼窩、不通過中心的細筋"""
    a = rng.uniform(0, 6.283); b = a + rng.uniform(1.3, 2.4); e = lambda t, z: (A(3.1, 2.75, z) + A(np.cos(t) * 2.3, np.sin(t) * 1.6, -.7 * abs(np.cos(t)))).tolist(); c = (a + b) / 2; k = rng.uniform(.2, .9); return e(a, 5.6), (A(3.1, 2.7, rng.uniform(4.9, 5.4)) + A(np.cos(c) * 1.9 * k, np.sin(c) * 1.2 * k, 0)).tolist(), e(b, 5.6)
SOCK = [chord() for _ in range(9)]
NECK = [(((s * 5.6, .2, -2.6), (s * 6.0, -6.5, -3.4), (s * 2.4, -16., -2.5)), (.9, 1.5, 1.4)) for s in (-1, 1)] + [(((s * 5.8, .6, -4.8), (s * 7.6, -6., -7.0), (s * 7.5, -14., -14.)), (1.1, 1.9, 2.2)) for s in (-1, 1)] + [(((s * 1.8, -6.6, 1.0), (s * 2.2, -10., -2.2), (s * 1.5, -17., -1.0)), (.8, 1.1, 1.1)) for s in (-1, 1)] + [(((s * 5.4, -1., -3.6), (s * 6.6, -8., -5.2), (s * 4.5, -16., -8.0)), (.7, 1.0, 1.1)) for s in (-1, 1)]
def teeth(p, S, up):
    s = -1 if up else 1; d = np.full(p.shape[:-1], 9., np.float32)
    for a, w, h, tilt in S: q = (p - arch(a, up)) @ rot(0, a, tilt); v = q[..., 1] * s; u = np.clip(v / h, 0, 1); r = w * (1 - .86 * u ** 1.4); d = np.minimum(d, np.maximum((np.sqrt((q[..., 0] / r) ** 2 + ((q[..., 2] + .25 * u * u) / (r * .9)) ** 2) - 1) * r * .75, np.maximum(v - h, -v - .8)))
    return d
def field(p, fine=False):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); n1, n2 = fbm(p * .45 + 13), fbm(p * 1.3 + 29); b0 = base(p); d = b0.copy()
    d = smax(d, -ell(m, (3.05, 2.75, 7.2), (1.95, 1.25, 2.8), rot(0, 0, .16)), .5); d = smax(d, -ell(p, (3.15, 2.75, 7.0), (2.45, 1.75, 2.9), rot(0, 0, -.12)), .6); d += (n1 - .5) * .55 + (n2 - .5) * .10; mat = np.zeros(d.shape, np.int8); edge = np.full(d.shape, 9., np.float32)
    neck = many(p, NECK) + .16 * (ridge(p * A(1.5, .10, 1.5) + n1[..., None]) - .6); nk = ss(1.5, -1.5, y); dn = smin(d, neck, .45); mat = np.where((dn > np.minimum(d, neck) - .14) * (np.abs(d - neck) < 1.0) * (y < -99), RAW, mat); d = d + (dn - d) * nk; skin = d.copy()
    # 額頭的舊裂痕
    c = np.abs(x - 1.0 - .22 * (y - 5) - (n2 - .5) * 1.6) ; c = c + 9 * (ss(4.6, 5.6, y) * ss(12.5, 11, y) * ss(0, 2, z) < .5); d = d + .32 * np.exp(-(c / .22) ** 2) - .10 * np.exp(-((c - .55) / .25) ** 2)
    k = ell(m, (.58, 1.2, 8.0), (.42, .85, 1.8), rot(.25, 0, -.30)) + (n2 - .5) * .3; d = smax(d, -k, .16); mat = np.where(k < .08, VOID, mat); edge = np.minimum(edge, np.abs(k))
    # 左頰皮肉掀開，露出一束束肌肉
    w = ln((p - A(5.6, -2.4, 3.2)) / A(2.7, 4.1, 4.4)) - 1 + (n1 - .5) * .7; w2 = ln((p - A(3.4, -7.0, 6.6)) / A(1.6, 1.0, 1.8)) - 1 + (n1 - .5) * .7
    for w, dp in ((w, .40), ): d = d + dp * ss(.05, -.16, w) * (np.abs(d) < 2) - .10 * np.exp(-((w - .12) / .10) ** 2); mat = np.where(w < 0, RAW, mat); edge = np.minimum(edge, np.abs(w))
    f = many(p, CHEEK); f = np.minimum(f, many(p, [(q, (.20, .15, .18)) for q in SOCK])); so = ell(p, (3.15, 2.75, 4.3), (2.5, 1.9, 1.0)) + .55 * (ridge(p * A(.75, 1.15, .7) + n2[..., None] * 1.6 + 3) - .6); mat = np.where(np.minimum(so, f) < d + .05, RAW, mat); d = smin(smin(d, so, .15), f, .30)
    # 嘴：薄唇乾縮，牙齒從爛肉裡長出來
    mid = MID + .035 * x * x + .06 * x + (n1 - .5) * .5; half = 1.95 - .110 * x * x + (n1 - .5) * .6; o = np.maximum(np.abs(y - mid) - np.maximum(half, .12), np.maximum(np.abs(x) - 4.7, 2.0 - z)); inner = smax(ell(np.stack([x * (1 + .32 * (x > 0)), y, z], -1), (0, MID, 2.4), (4.5, 2.4, 5.8)), o - .05, .2)
    d = d - .09 * np.exp(-((o - .26) / .2) ** 2) * (np.abs(d) < 1.2); d = smax(d, -inner, .18); mat = np.where((inner < .12) & (skin < -.4), np.where(skin < -1.7, VOID, RAW), np.where((o < .22) & (z > 2) & (np.abs(x) < 5.), RAW, mat)); edge = np.minimum(edge, np.maximum(np.abs(o), 2 * (z < 1.5)))
    t = np.full(d.shape, 9., np.float32); g = t.copy()
    for S, up in ((UP, True), (LOW, False)):
        s = -1 if up else 1
        t = np.minimum(t, teeth(p, S, up))
        v = np.linspace(-1.5, 1.5, 11)
        for a, c in zip(v, v[1:]): g = smin(g, cap(p, arch(a, up) - A(0, s * .58, .22), arch(c, up) - A(0, s * .58, .22), .74), .3)
    g = np.minimum(g + (n2 - .5) * .45 + .10 * np.sin(x * 5.5 + n1 * 6), ell(p, (.2, -6.1, 2.6), (1.7, .6, 3.2))); mat = np.where(g < d, GUM, mat); d = smin(d, g, .15); mat = np.where(t < d, TOOTH, mat); d = np.minimum(d, t)
    e = ball(p, tuple(EYE_AT), 1.12); lid = smax(ball(p, tuple(EYE_AT - A(0, 0, .02)), 1.34), -ell(p, tuple(EYE_AT + A(.05, -.12, 1.5)), (1.10, .40, 1.6), rot(0, 0, -.16)), .1); mat = np.where(lid < d - .1, RAW, mat); d = smin(d, lid, .25); mat = np.where(e < d, EYE, mat); d = np.minimum(d, e)
    # 骨甲從皮膚裡長出來，交界處皮肉腫起
    for k in bones(p, b0): d = d - .30 * np.exp(-((k - .30) / .32) ** 2) * (np.abs(d) < .8) * np.isin(mat, (SK, RAW)); mat = np.where((k < .28) & (mat == SK), RAW, mat); edge = np.minimum(edge, np.abs(k - .28)); mat = np.where(k < d, BONE, mat); d = smin(d, k, .10)
    if not fine: return d, mat, edge
    sk = (mat == SK) * ss(0, .3, edge); q = n1[..., None] * 1.8
    vein = ss(.90, .985, ridge(p * .42 + n2[..., None] * .9)) * ss(2, 5, y); fold = np.sin(x * 5.2 + n1 * 7 + (y + 1) * x * .22) * ss(-2.6, -1.8, y) * ss(1.4, -.6, y) * ss(4.5, 6, z)
    r0 = p - A(3.0, 2.8, 6.0); rad = ln(r0); pull = np.sin(np.arctan2(r0[..., 1], r0[..., 0]) * 13 + n1 * 5) * ss(4.4, 2.4, rad) # 皮膚被拉向封死的眼窩
    d -= sk * (.10 * vein + .07 * fold + .07 * pull); d += sk * (.075 * (ridge(np.stack([x * .9, y * .42, z * .9], -1) * 2.2 + q) - .6) + (ridge(p * 3.4) - .6) * .035 + (vn(p * 9) - .5) * .035)
    fo = np.abs(m[..., 0] - (1.7 + (1.6 - y) * .55)); d += sk * .22 * np.exp(-(fo / .24) ** 2) * ss(2.0, 1.2, y) * ss(-2.4, -1.2, y) * ss(3, 5, z); d += sk * .07 * np.sin(y * 4.2 + n1 * 9) * ss(5.4, 6.2, y) * ss(9, 7, y) * ss(3, 5, z) * ss(-.5, .8, x)
    d += sk * .13 * np.sin(x * 4.4 + n1 * 8 + y * .5) * ss(-6.4, -7.0, y) * ss(-10, -9, y) * ss(3, 5, z)
    d += (mat == RAW) * (.10 * (ridge(np.stack([x * 1.8 + z * .5, y * .22, z * 1.8], -1) * 1.9 + n2[..., None] * .4) - .6)); d += (mat == TOOTH) * (ridge(p * A(4, .5, 4)) - .6) * .05
    g = np.stack([x * .9, y + z * .28, z * .22], -1) # 骨紋：沿著骨板往後
    d += (mat == BONE) * (.20 * (ridge(g * .75 + n1[..., None]) - .6) + .09 * (ridge(g * 2.6 + 7) - .6) + .20 * ss(.80, .93, vn(p * 1.5 + 5)) + .06 * ss(.92, .98, ridge(p * .9 + n2[..., None])) + (vn(p * 6) - .5) * .03); return d, mat, edge
mix = lambda a, b, t: a + (b - a) * t[..., None]
def paint(p, n, mat, edge, ao):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; a, b, c = fbm(p * .4 + 1), fbm(p * 1.2 + 5), fbm(p * 6 + 2, 3)
    n2 = fbm(p * 1.3 + 29); s = mix(A(.240, .212, .198), A(.150, .128, .122), ss(.36, .64, a)); s = mix(s, A(.150, .074, .074), ss(.48, .70, fbm(p * .5 + 31)) * .6); s = mix(s, A(.095, .078, .070), ss(.52, .76, b) * .4); s = mix(s, A(.105, .050, .066), ss(.88, .98, ridge(p * .42 + n2[..., None] * .9)) * ss(2, 5, y) * .75); s = mix(s, A(.13, .07, .075), ss(.90, .98, ridge(p * 1.1 + a[..., None])) * .4)
    s = mix(s, A(.060, .022, .024), ss(3.3, 1.6, ln((p - A(-3., 2.8, 6.2)) * A(1, 1.2, .8))) * .85); s = mix(s, A(.100, .024, .024), ss(1.2, .1, edge) * ss(.25, .5, b) * .85); s = mix(s, A(.085, .024, .022), np.exp(-((x - 1.0 - .22 * (y - 5)) / .7) ** 2) * ss(4.6, 5.6, y) * ss(12.5, 11, y) * ss(0, 2, z) * .7)
    fi = ridge(p * A(1.5, .10, 1.5) + fbm(p * .45 + 13)[..., None]); s = mix(s, mix(A(.125, .036, .038), A(.045, .013, .016), ss(.5, .9, fi)), ss(-3.5, -6.5, y) * np.clip(ss(.80, .50, ao) + ss(.55, .8, fi) * .45, 0, 1) * .85); g = np.stack([x * .9, y + z * .28, z * .22], -1); hol = ss(.80, .93, vn(p * 1.5 + 5)); bn = mix(A(.225, .186, .150), A(.132, .108, .088), ss(.36, .62, a)); bn = mix(bn, A(.070, .055, .042), ss(.72, .92, ridge(g * .75 + fbm(p * .45 + 13)[..., None])) * .6); bn = mix(bn, A(.045, .034, .027), np.maximum(hol, ss(.92, .98, ridge(p * .9 + n2[..., None]))) * .8); bn = mix(bn, A(.150, .078, .040), ss(.56, .72, fbm(p * 1.6 + 61)) * .35); bn = mix(bn, A(.31, .275, .22), ss(.2, .9, n[..., 1] + n[..., 2] * .5) * ss(.55, .9, ao) * .35)
    fi = ridge(np.stack([x * 1.8 + z * .5, y * .22, z * 1.8], -1) * 1.9 + n2[..., None] * .4); rw = mix(A(.120, .026, .028), A(.050, .012, .015), ss(.35, .65, b)); rw = mix(rw, A(.028, .007, .009), ss(.75, .95, fi) * .7); rw = mix(rw, A(.20, .105, .095), ss(.45, .25, fi) * ss(.45, .65, a) * .45)
    r0 = np.where(y > MID, UPY - y, y - LOY); th = mix(A(.40, .34, .23), A(.150, .092, .050), np.clip(ss(.7, 0, r0) + ss(.52, .72, b) * .5, 0, 1)); gm = mix(A(.070, .018, .019), A(.036, .010, .012), ss(.4, .6, b))
    q = p - EYE_AT; q = q / (ln(q)[..., None] + 1e-6); t = ln(q[..., :2] - A(.10, -.04)); ey = mix(A(.13, .10, .078), A(.085, .018, .014), np.maximum(ss(.70, .92, ridge(q * 3 + 2)) * .7, ss(.55, .95, t) * .8)); ey = mix(ey, A(.24, .10, .022) * (.6 + .8 * c)[..., None], ss(.46, .40, t)); ey = mix(ey, A(.006, .005, .005), ss(.17, .13, t))
    o, r = s, .62 + .16 * c
    for i, col, ro in ((BONE, bn, .74), (RAW, rw, .36 + .22 * a), (TOOTH, th, .30), (GUM, gm, .34), (EYE, ey, .18), (VOID, rw * .10, .8)): k = (mat == i)[..., None]; o = np.where(k, col, o); r = np.where(k[..., 0], ro + .1 * c, r)
    return o * ((.84 + .32 * c) * (1 - .45 * ss(-8, -12, z)))[..., None] * (.14 + .86 * ao)[..., None], r
K.field, K.paint = field, paint
VIEWS = [((0, 1.5, 0), 16, 0, 0), ((0, 1.5, 0), 16, -28, 0), ((0, 1.5, 0), 16, 40, 0), ((0, 1.5, 0), 16, -90, 0)]
def dense(P): return P * (1 + .6 * ss(0, 4, P[:, 2]) * ss(8, 5, P[:, 1]) * ss(-11, -8, P[:, 1]))[:, None]
def jaw(P):
    """隨下顎活動的比例：以嘴縫分界，嘴角的皮肉拉伸，獠牙整支跟著下顎"""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; w = .06 + 2.4 * ss(4.3, 5.8, x) + 2. * ss(2., .5, z); k = ss(w, -w, y - MID - .06 * P[:, 0]) * ss(-1.5, 2.5, z - np.maximum(0, -9.5 - y) * .4); Q = P.astype(np.float32); a, b = teeth(Q, UP, True), teeth(Q, LOW, False); k = np.where((a < .32) & (a < b), 0, np.where((b < .32) & (y < -3.6), 1, k)); return np.maximum(k, (blade(P.astype(np.float32)) < .30) * ss(-1.5, 2.5, z))
def main(src):
    I = json.load(open(src + '/tyrant.json')); raw = open(src + '/tyrant.bin', 'rb').read(); q = I['parts']['skin']; get = lambda k, t: np.frombuffer(raw, t, q[k][1], q[k][0]); V = get('pos', np.uint16).reshape(-1, 3) / 65535 * (np.array(q['hi']) - q['lo']) + q['lo']; F0 = get('index', np.uint16).reshape(-1, 3).astype(int); B0, W0 = get('bone', np.uint8).reshape(-1, 4), get('weight', np.uint8).reshape(-1, 4)
    ids = [X.ID[b] for b in ('head', 'jaw', 'eyeL', 'eyeR')]; on = (W0 * np.isin(B0, ids)).sum(1) / 255.; c = V[F0].mean(1); gone = (on[F0].max(1) > .5) | (np.abs(c[:, 0]) < .175) & (c[:, 1] > 1.83) & (c[:, 2] > .12); rim = np.intersect1d(F0[gone], F0[~gone]); F0 = F0[~gone]; k, F0 = np.unique(F0, return_inverse=True); F0 = F0.reshape(-1, 3); print('身體', len(k), len(F0), '移除', gone.sum(), flush=True)
    P, F = X.mesh((-13, -19, -26), (13, 18, 13), .28, 15000, dense); v, F, uv = K.unwrap(dense(P), F, 2048); P = P[v]; N = K.normal(P.astype(np.float32), .12, False)
    # 身體的切口收進新頭的表面底下，看不到邊緣
    L = ((V - O) * 100 / SCALE).astype(np.float32); t = ss(4., .8, cKDTree(L[rim]).query(L)[0])
    for _ in range(4): i = np.flatnonzero(t > 0); L[i] -= K.normal(L[i], .4, False) * (np.clip(K.dist(L[i]) + .5, 0, 4) * t[i] * .8)[:, None]
    V = np.where(t[:, None] > 0, L * SCALE / 100 + O, V)
    for im, s, u in zip(K.textures(P, F, uv, N, 2048, .035), 'anr', (92, 92, 88)): im.save(f'{ROOT}/tools/tex/tyrant_h{s}.webp', quality=u, method=6)
    h = ss(-11, -3.5, P[:, 2] + ss(-4, 3, P[:, 1]) * 2); h = h * ss(-15, -7.5, P[:, 1]); j = jaw(P) * h; W = np.round(np.stack([h - j, j, 1 - h], 1) * 255).astype(int); W[:, 2] = 255 - W[:, 0] - W[:, 1]; W = np.c_[W, 0 * W[:, 0]].astype(np.uint8); B = np.tile(np.array([X.ID['head'], X.ID['jaw'], X.ID['chest'], 0], np.uint8), (len(P), 1)); parts, out = {}, b''
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    for name, x, n, t, b, w, f in (('skin', V[k], get('nrm', np.int8).reshape(-1, 4)[k], get('uv', np.uint16).reshape(-1, 2)[k], B0[k], W0[k], F0), ('head', P * SCALE / 100 + O, np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8), np.round(uv * 65535).astype(np.uint16), B, W, F)):
        lo, hi = x.min(0), x.max(0); parts[name] = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(n), uv=put(t), bone=put(b), weight=put(w), index=put(f.astype(np.uint16)))
    for u in ('raw', 'pack'): I.pop(u, None)
    I['parts'] = parts; open(ROOT + '/src/assets/ext/tyrant.bin', 'wb').write(out); json.dump(I, open(ROOT + '/src/assets/ext/tyrant.json', 'w'))
if __name__ == '__main__': X.render(sys.argv[2], VIEWS, h=.05) if sys.argv[1] == '--preview' else main(sys.argv[1])
