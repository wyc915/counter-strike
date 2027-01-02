"""雕塑持斧工人 → src/assets/ext/axeman.bin/.json、tools/tex/axeman_{a,n,r,ha,hn,hr}.webp、src/assets/tex/axeman_hair.webp

用法：python3 tools/sculpt_axeman.py [貼圖邊長 [只重算的部位…]]（只看造型：--preview <圖檔> [body|head]）；之後依序執行 node tools/pack_ext.mjs axeman、node tools/bake_maps.mjs axeman
體型與骨架取自 src/assets/humans.bin 的男性人體，放大加寬後轉成距離場，再雕上連身工作服、皮帶、靴子與臉；共用 tools/sculpt_crawler.py 的雕塑函式。
單位為公分，腳底為 y=0。長髮為自行產生的髮片。
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, map_coordinates, spline_filter
from scipy.spatial import cKDTree
import sculpt_crawler as K
from sculpt_crawler import A, ROOT, ball, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn

R = ROOT + '/src/assets/'; H = json.load(open(R + 'humans.json')); BIN = open(R + 'humans.bin', 'rb').read(); BODY = H['kinds']['soldier']; ID = {b: i for i, b in enumerate(H['bones'])}; SC = 121.
def part(n):
    g = lambda t, o: np.frombuffer(BIN, t, o[1], o[0]); m = H['parts'][n]; P = g(np.uint16, BODY['pos'][n]).reshape(-1, 3) / 65535 * (np.array(BODY['hi']) - BODY['lo']) + BODY['lo']; return warp(P), g(np.uint16, m['index']).reshape(-1, 3).astype(int), g(np.uint8, m['bone']).reshape(-1, 4), g(np.uint8, m['weight']).reshape(-1, 4)
def warp(p):
    """放大加寬；頭只等比放大，顯得身材更魁梧"""
    p = np.asarray(p, float).copy(); y = p[..., 1]; h = ss(1.43, 1.53, y); p[..., 0] *= SC * (1.10 - .13 * h); p[..., 2] *= SC * (1.08 - .11 * h); p[..., 1] = np.where(y < 1.5, y, 1.5 + (y - 1.5) * .97) * SC; return p
J = {b: warp(BODY['rest'][i]) for b, i in ID.items()}; EYE = warp(BODY['eyeC'])

# ── 人體 → 距離場（左右對稱，只算一半） ──
class Grid:
    def __init__(s, name, lo, hi, step, h):
        f = f"{os.environ.get('CACHE', '/tmp')}/ax_{name}.npz"; s.lo, s.step = A(*lo), step; s.n = np.ceil((A(*hi) - s.lo) / step).astype(int) + 1
        if os.path.exists(f): s.c = np.load(f)['c']; return
        rng = np.random.default_rng(1); P, F = part({'shoe': 'shoes_shoes04'}.get(name, 'body'))[:2]; c = P[F].mean(1); F = F[(c > s.lo - 6).all(1) & (c < A(*hi) + 6).all(1)]; a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; n = np.cross(b - a, c - a); L = ln(n); n = n / (L[:, None] + 1e-12)
        i = np.repeat(np.arange(len(F)), rng.poisson(L / 2 * 3 / h ** 2)); r = rng.random((len(i), 2)); q = r.sum(1) > 1; r[q] = 1 - r[q]; X = a[i] + (b - a)[i] * r[:, :1] + (c - a)[i] * r[:, 1:]; n = n[i]; T = cKDTree(X)
        g = np.stack(np.meshgrid(*[s.lo[k] + np.arange(s.n[k]) * step for k in range(3)], indexing='ij'), -1).reshape(-1, 3); d, j = T.query(g, 44, workers=-1); w = np.exp(-(d ** 2 - d[:, :1] ** 2) / (2 * h * h)); v = (w * ((g[:, None] - X[j]) * n[j]).sum(-1)).sum(1) / w.sum(1); v = np.where(np.abs(v) < d[:, 0] * .6, np.sign(v) * d[:, 0] * .6, v)
        if name == 'head': v = v.reshape(s.n); l = label(v > .5)[0]; far = distance_transform_edt(l != l[-1, -1, -1]) * step; v = np.where(far > 0, np.minimum(v, .5 - far), v) # 封住原模型的口腔與鼻腔
        s.c = spline_filter(gaussian_filter(np.clip(v, -12, 12).reshape(s.n), .5 if h < .3 else 1.3), 3).astype(np.float32); np.savez(f, c=s.c)
    def __call__(s, m): return map_coordinates(s.c, ((m - s.lo) / s.step).reshape(-1, 3).T, order=3, prefilter=False, mode='nearest').reshape(m.shape[:-1]).astype(np.float32) + ln(np.maximum(np.maximum(s.lo - m, m - s.lo - (s.n - 1) * s.step), 0))
G = {}
def grids():
    G.update(body=Grid('body', (-3, -3, -24), (92, 190, 58), 1., .7), soft=Grid('soft', (-3, -3, -24), (92, 190, 58), 1., 2.6), hand=Grid('hand', (66, 104, 18), (92, 140, 58), .25, .22), shoe=Grid('shoe', (12, -4, -18), (46, 38, 40), .5, .5), head=Grid('head', (-2, 172, -16), (12, 214, 24), .25, .32))

CLOTH, SKIN, RAW, LEATHER, METAL, BOOT, EYEB, VOID, LINEN = range(9)
def chain(m, pts):
    """沿著四肢的位置：到軸線的距離、沿軸長度、各段方向"""
    best = np.full(m.shape[:-1], 1e9, np.float32); T = best * 0; X = np.zeros_like(m); at = 0
    for a, b in zip(pts, pts[1:]):
        a, b = A(*a), A(*b); L = np.linalg.norm(b - a); u = (b - a) / L; t = np.clip((m - a) @ u, 0, L); d = ln(m - a - t[..., None] * u); k = d < best; best = np.where(k, d, best); T = np.where(k, at + t, T); X = np.where(k[..., None], u, X); at += L
    return best, T, X
def fold(p, u, f, along=1., seed=0.):
    """衣褶：圓潤的隆起、銳利的折線，紋路繞著軸線 u 走"""
    a = (p * u).sum(-1, keepdims=True) * u; q = (a * along + (p - a) * .24) * f + seed; q = q + (vn(p * .10 + seed)[..., None] - .5) * 1.1; return np.abs(2 * vn(q) - 1) * .85 + np.abs(2 * vn(q * 1.9 + 4) - 1) * .15 - .42
ARM, LEG = [J['armL'], J['foreL'], J['handL']], [J['thighL'], J['shinL'], J['footL']]; LA, LL = [np.linalg.norm(c[1] - c[0]) for c in (ARM, LEG)]; END = LA + np.linalg.norm(ARM[2] - ARM[1])
BELT = 116.
OPT = {} # 變體的差異，由 tools/sculpt_lumber.py 設定
def body_field(p, fine=False):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); n1, n2 = fbm(p * .22 + 3), fbm(p * .8 + 9); Y = A(0, 1, 0)
    b = G['body'](m); inhand = (m[..., 0] > 67) & (y > 105) & (y < 139) & (z > 19); hd = G['hand'](m); hw = ss(67.5, 69.5, m[..., 0]) * ss(19, 21, z); b = np.where(inhand, b + (hd - b) * hw, b); b = b + (n2 - .5) * .5
    da, ta, ua = chain(m, ARM); dl, tl, ul = chain(m, LEG); isarm = ss(4, -4, da - dl * 0 - 13) * ss(0, 6, ta) * (m[..., 0] > 26); isleg = ss(118, 104, y) * (1 - isarm)
    soft = G['soft'](m); c = soft - 2.5 - .3 * isarm
    # 寬鬆的褲管與袖子
    c = smin(c, dl - np.interp(tl, [0, 20, LL, LL + 18, LL + 52], [11.2, 12.2, 11.0, 10.8, 10.4]).astype(np.float32), 3.) ; c = smin(c, da - np.interp(ta, [0, 12, LA, LA + 10, END], [8.5, 9.0, 7.8, 8.1, 7.2]).astype(np.float32), 2.5)
    # 腰部束緊，上方布料蓬起
    c = c + 2.4 * np.exp(-((y - BELT) / 3.4) ** 2) * (1 - isarm) - 1.8 * np.exp(-((y - BELT - 9) / 5.5) ** 2) * (1 - isarm)
    side = np.sign(x) * 7.7; knee, elb = np.exp(-((tl - LL) / 11) ** 2), np.exp(-((ta - LA) / 8) ** 2); ank = ss(LL + 26, LL + 48, tl); torso = (1 - isarm) * (1 - isleg)
    F = isleg * (fold(p, ul, .20, 1.1, side[..., None]) * (1.5 + 2.2 * knee + 2.2 * ank) + fold(p, ul, .40, 1.2, side[..., None] + 3) * (.3 + .8 * knee + 1. * ank)); F += isarm * (fold(p, ua, .26, 1.1, side[..., None] + 1) * (1.3 + 2.2 * elb) + fold(p, ua, .5, 1.2, side[..., None] + 5) * (.2 + .5 * elb))
    dg = A(.35, 1, .2) / np.linalg.norm(A(.35, 1, .2)); F += torso * (fold(m * A(1, 1, 1), dg, .13, .9, 2.) * 1.7 * ss(170, 150, y) + fold(p, Y, .30, 1.1, 6.) * 2.4 * np.exp(-((y - BELT - 7) / 6) ** 2) + fold(p, A(.8, .6, 0), .14, 1., 8.) * 1.5 * ss(140, 155, y)); armpit = np.exp(-(ln(m - A(26, 160, -2)) / 9) ** 2); F += armpit * fold(p, dg, .24, 1.2, 4.) * 2.4
    c = c - F; hand = ln(m - A(*J['f31L'])) - 16.5; c = smax(c, -hand, .3); r1 = np.sqrt(x * x + (z - .5) ** 2); c = smax(c, np.minimum(y - 173.5 - (n1 - .5) * 2, 11.8 - r1), .4); c = smax(c, np.where(m[..., 0] < 40, y - 179.3, -99.), .3); plain = c.copy(); mat = np.zeros(d_ := c.shape, np.int8); edge = np.full(d_, 9., np.float32); seam = np.full(d_, 9., np.float32)
    tilt = y - BELT - .06 * x; c = c + (np.maximum(c, soft - .55) - c) * ss(3.7, 2.7, np.abs(tilt)) * (1 - isarm) * (m[..., 0] < 34) # 皮帶底下的布料壓平，不蓋過皮帶
    # 縫線與裁片：前襟、肩線、褲側、口袋
    front = z > 3; up = y > BELT + 1
    pk = np.where(front & up, np.abs(x) - 2.3, 9.); c = c - .28 * ss(.12, -.12, pk); seam = np.minimum(seam, np.abs(pk + .45))
    def pocket(cx, cy, w, h, flap, mk=None):
        nonlocal c, seam
        q = np.maximum(np.abs(m[..., 0] - cx - (y - cy) * -.02) - w, np.abs(y - cy) - h); k = front if mk is None else mk; q = np.where(k, q, 9.); c = c - .38 * ss(.15, -.15, q); seam = np.minimum(seam, np.abs(q + .45))
        if flap: e = np.where(k, np.maximum(np.abs(m[..., 0] - cx + (y - cy) * .02) - w - .25, np.abs(y - cy - h + 1.6) - 2.1 - (1 - np.abs(m[..., 0] - cx) / w) * .8), 9.); c = c - .35 * ss(.12, -.12, e); seam = np.minimum(seam, np.abs(e + .4))
    pocket(12.2, 150, 6., 6.6, True); pocket(17.5, 92, 7., 9.5, False, z > -2)
    yoke = np.where(up & (m[..., 0] < 28), np.abs(y - 162 - np.where(z > 0, -.0, 2.)), 9.); c = c + .22 * np.exp(-(yoke / .3) ** 2); sh = np.where((m[..., 0] > 20) & (y > 145), np.abs(m[..., 0] - 28.5 + (y - 166) * .22), 9.); c = c + .3 * np.exp(-(sh / .35) ** 2); seam = np.minimum(seam, np.minimum(np.abs(yoke - .5), np.abs(sh - .6)))
    # 衣領：貼著脖子立起再向外翻
    rr = np.sqrt((x / 1.02) ** 2 + (z - .2 + (y - 178) * -.10) ** 2); gap = ss(3.4, 5., np.abs(x) + (z < 0) * 9); cy_ = 180.5 - 2.6 * ss(0, 9, z) + (n1 - .5) * 2; st = np.maximum(np.abs(rr - 8.9 - (y - 176) * .10) - .62, np.maximum(y - cy_, 171 - y)); wing = np.maximum(np.abs(rr - 9.7 - (cy_ - y) * .62) - .58, np.maximum(y - cy_ - .1, cy_ - 6.2 - 2.4 * ss(2, 8, z) * ss(10, 5, np.abs(x)) - y)); collar = smin(st, wing, .35) + 4 * (1 - gap)
    c = smin(c, collar, .4)
    if 'cut' in OPT: c = OPT['cut'](p, m, c, soft)
    # 袖口、褲口：破碎的邊緣，內側中空
    rag = (vn(p * A(.55, .12, .55) + 5) - .5) * 9 + (vn(p * A(2.2, .5, 2.2)) - .5) * 2.6
    cut = np.maximum(np.where(isarm > .3, ta - (END - np.where(x > 0, 5.5, 13.)) + rag, -99.), np.where(tl > LL, tl - (LL + np.linalg.norm(LEG[2] - LEG[1]) - 7.5) + rag * .55, -99.) * (y < 40) - 99. * (y >= 40)); uf = (A(*ARM[2]) - A(*ARM[1])) / np.linalg.norm(ARM[2] - ARM[1]); cut = np.maximum(cut, np.where(m[..., 0] > 52, (m - A(*ARM[2])) @ uf + 3, -99.)); c = smax(c, cut, .25); edge = np.minimum(edge, np.abs(cut))
    # 破洞：露出底下潰爛的皮肉
    hole = np.full(d_, 9., np.float32)
    for q, r in (((19.5, 63, 13), (6.5, 5.5, 9)), ((-20, 86, 10), (4.5, 9., 8)), ((-44, 156, 4), (5, 6, 8)), ((9, 134, 14), (5.5, 4., 9)), ((-13, 140, -16), (4.5, 10, 9)), ((-23, 40, 9), (3.5, 7, 8)), ((36, 158, -6), (4, 4, 8))): hole = np.minimum(hole, (ln((p - A(*q)) / A(*r)) - 1) * 4)
    hole = hole + rag * .55 + (n2 - .5) * 3; c = smax(c, -hole, .3); edge = np.minimum(edge, np.abs(hole)); flesh = b - .75 * ss(1, -1, hole)
    flesh = smax(flesh, np.where(m[..., 0] < 40, y - (182. if 'cut' in OPT else 173.), -99.), .3); d = np.minimum(c, flesh); mat = np.where(flesh < c, np.where(hole < -.2, np.where(fbm(p * .35 + 4) > .47, RAW, SKIN), SKIN), CLOTH); hdz = ss(END + 1, END + 4, ta) * isarm
    # 皮帶、扣環、工具袋與掛環
    w = 2.9; bd = smax(np.maximum(soft - 1.35, np.abs(tilt) - w), -(soft + .8), .2); bd = bd + .12 * np.exp(-((np.abs(tilt) - 2.3) / .16) ** 2) + (n2 - .5) * .15
    for s in (0., 1.): bd = smin(bd, ell(p, (18.5 - s * 38, 107.5 - s, 6.5 - s * 5), (2.6, 8.2, 5.4), rot(.0, .12, .06 - .12 * s)) , .6) if s == 0 else smin(bd, np.maximum(ln(np.stack([(x + 23.5) * .9, z - 1], -1)) - 3.4, np.abs(y - 108) - 5.2), .8)
    bd = bd + 30 * (m[..., 0] > 34); mat = np.where(bd < d, LEATHER, mat); d = np.minimum(d, bd)
    q = np.stack([np.abs(x - .4) - 4.0, np.abs(tilt) - 3.5], -1); fr = np.maximum(ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0), -(ln(np.maximum(q + 1.0, 0)) + np.minimum((q + 1.0).max(-1), 0))) - .12; bu = np.where(z > 0, np.maximum(fr, soft - 2.0), 9.); bu = np.minimum(bu, np.where(z > 0, np.maximum(np.maximum(np.abs(tilt) - .38, np.abs(x - 1.5) - 3.2), soft - 2.1), 9.)); mat = np.where(bu < d, METAL, mat); d = np.minimum(d, bu)
    for by in () if 'cut' in OPT else (128, 137.5, 147, 156.5, 166): k = np.where(front, np.maximum(ln(np.stack([x + .1, y - by], -1)) - .85, plain - .95), 9.); mat = np.where(k < d, METAL, mat); d = np.minimum(d, k)
    k = np.where(front & ('cut' not in OPT), np.maximum(ln(np.stack([m[..., 0] - 12.2, y - 152.2], -1)) - .7, plain - 1.05), 9.); mat = np.where(k < d, METAL, mat); d = np.minimum(d, k)
    # 工作靴：厚鞋底、鞋頭與鞋筒
    near = y < 36; bo = np.full(d_, 9., np.float32)
    if near.any():
        mm = m[near]; yy = mm[:, 1]; s0 = G['shoe'](mm) - .55; f = A(*J['footL']); shaft = cap(mm, (f[0], 7., f[2] - 1), (f[0] - .8, 27, f[2]), 6.4, 7.1); lx = mm[:, 0] - f[0]; lz = mm[:, 2] - f[2]; r0 = smin(s0, np.maximum(shaft, yy - 27), 1.8); r0 = r0 - .5 * np.abs(2 * vn(mm * A(.35, .9, .35)) - 1) * ss(5, 9, yy) * ss(16, 10, lz)
        tuck = np.abs(lz - 13.5 + .3 * np.abs(lx)); r0 = r0 + .25 * np.exp(-(tuck / .35) ** 2) * ss(2.5, 4, yy); sole = np.maximum(s0 - .55, yy - 3.1 - .35 * (lz < 1)); r0 = smin(r0, sole, .1); r0 = np.maximum(r0 + .35 * np.exp(-((yy - 3.3) / .22) ** 2), -yy); tread = np.where(yy < 1.2, .5 * ss(.2, .35, np.abs(((lz * .55) % 1) - .5)), 0); bo[near] = r0 + tread * 0 + (n2[near] - .5) * .3
    mat = np.where(bo < d, BOOT, mat); d = np.minimum(d, bo)
    d = np.maximum(d, y - 187)
    if 'wear' in OPT: d, mat, edge = OPT['wear'](p, m, d, mat, edge, soft, (dl, tl, isleg), (da, ta, isarm), n2)
    if not fine: return d, mat, edge
    cl = mat == CLOTH; d = d + cl * (.10 * np.exp(-(seam / .10) ** 2) * (.4 + .6 * (np.sin((x + y + z) * 9) > 0)) - .16 * ss(.9, 0, edge) * (vn(p * A(9, 2, 9)) - .35) - (vn(p * 3.2) - .5) * .05 - .08 * np.abs(2 * vn(p * .9 + 7) - 1))
    d = d + (mat == LEATHER) * ((ridge(p * .9) - .6) * .08 + (vn(p * 6) - .5) * .06) + (mat == BOOT) * ((ridge(p * .7 + 3) - .6) * .14 + (vn(p * 7) - .5) * .05) + (mat == METAL) * (n2 - .5) * .15
    sk = mat == SKIN; d = d + sk * ((ridge(p * 1.2) - .6) * .16 + (ridge(p * 4) - .6) * .06 + (vn(p * 11) - .5) * .03) + (mat == RAW) * ((ridge(p * A(2.4, .6, 2.4)) - .6) * .35 + (n2 - .5) * .3); return d, mat, edge
E1, C0 = A(*EYE), A
ex, ey, ez = [float(v) for v in EYE]
def head_field(p, fine=False):
    """面無表情的死白臉：五官與骨相來自人體，再加深眼窩、消瘦臉頰與裂痕"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); n1, n2 = fbm(p * .55 + 3), fbm(p * 1.7 + 9); d = smax(G['head'](m), np.where(y < 182, np.sqrt(x * x + (z - .2 + (y - 178) * -.10) ** 2) - 7.9 - .75 * np.maximum(y - 176, 0), -99.), .6); L = lambda X, Y, Z: (X, ey + Y, ez + Z)
    d = smin(d, cap(m, L(1.2, 1.75, -.1), L(4.6, 1.9, -2.2), .75, .75), .9); d = smin(d, cap(m, L(4.2, -2.3, -1.3), L(6.4, -1.4, -5), .85, .7), 1.1); d = smin(d, cap(m, L(1.6, -12.0, -1.6), L(5.8, -8.2, -6.2), 1.1, 1.1), 1.4) # 眉骨、顴骨、下顎
    d = smax(d, -ell(m, L(6.4, -6.0, -.4), (1.9, 3.2, 3.0)), 1.6); d = smax(d, -ell(m, L(7.6, 2.4, -3.2), (1.2, 2.6, 2.8)), 1.2) # 臉頰、太陽穴
    d = smax(d, -ell(m, L(.0, .0, 1.1) if False else (ex + .1, ey - .15, ez + 1.2), (2.15, 1.45, 2.5), rot(0, 0, .10)), .7); d += (n1 - .5) * .35 + (n2 - .5) * .12
    skin = d.copy(); mat = np.full(d.shape, SKIN, np.int8); edge = np.full(d.shape, 9., np.float32)
    # 眼：深陷窟窿裡一點濁光
    e = ball(m, (ex, ey - .1, ez - 1.9), 1.15); k = ell(m, (ex, ey - .15, ez - .4), (1.62, .86, 2.1), rot(0, 0, .08)) + (n2 - .5) * .25; d = smax(d, -k, .15); mat = np.where(k < .14, VOID, mat); mat = np.where(e < d, EYEB, mat); d = np.minimum(d, e)
    # 臉側的刀痕與撕裂的嘴角
    mo = EYE[1] - 8.05; wob = (n2 - .5) * .7
    for a, b, w in (((4.9, -2.2, -.6), (4.1, -6.6, -.6), .42), ((5.8, -1.9, -2.2), (5.0, -7.2, -1.6), .5), ((-5.2, -2.6, -1.), (-4.5, -5.4, -.6), .36), ((-4.0, 3.6, -.6), (-2.6, -1.6, .4), .27), ((-2.5, -8.0, .3), (-5.0, -7.0, -1.8), .34), ((2.0, 6.6, -1.4), (3.7, 4.0, -.9), .30)):
        g = cap(p, L(*a), L(*b), w, w * .6) + wob * .55; g = np.maximum(g, np.abs(skin) - 1.6); d = smax(d, -(g + .12), .14) - .10 * np.exp(-((g - .3) / .16) ** 2); mat = np.where(g < .10, RAW, mat); edge = np.minimum(edge, np.abs(g))
    lipl = np.where(z > 4, np.abs(y - mo - .10 * np.abs(x) ** 1.3 * .3) + ss(2.4, 3.2, np.abs(x)) * 2, 9.); d = d + .30 * np.exp(-(lipl / .20) ** 2); lp = ln((p - A(0, mo, ez + .8)) / A(2.6, 1.25, 1.5)); d = d + .42 * ss(1.15, .5, lp); mat = np.where(lipl < .13 + .1 * (n2 - .5), VOID, mat)
    if not fine: return d, mat, edge
    sk = (mat == SKIN) * ss(0, .25, edge); fo = ss(2.4, 3.4, y - ey) * ss(9, 6, y - ey) * ss(4, 8, z); d += sk * fo * .07 * np.sin((y - ey) * 5.4 + (n1 - .5) * 9 + np.cos(x * .7) * 1.4)
    f = np.abs(m[..., 0] - (1.6 + (ey - 4.8 - y) * .40 + (n2 - .5) * .6)); d += sk * .15 * np.exp(-(f / .15) ** 2) * ss(-4.4, -5.4, y - ey) * ss(-10.2, -9., y - ey) * ss(6, 9, z); r = ln((m - A(ex, ey, ez)) * A(1, 1.3, .6)); d += sk * .06 * np.sin(r * 8 + n2 * 5) * ss(1.7, 2., r) * ss(3.6, 2.4, r)
    crack = ss(.90, .97, ridge(p * .42 + n1[..., None] * 1.2, 2)); d += sk * (.12 * crack + .06 * (ridge(np.stack([x * 1.9, y * .6, z * 1.9], -1) + n1[..., None] * 2) - .62) * ss(3, 0, y - ey) + (ridge(p * 5) - .6) * .010 + (fbm(p * 13, 2) - .5) * .016)
    d += (mat == RAW) * ((ridge(p * A(4, 1, 4)) - .6) * .15); return d, mat, edge

# ── 顏色（線性） ──
mix = lambda x, y, t: x + (y - x) * t[..., None]
def paint_body(p, n, mat, edge, ao):
    x, y = p[..., 0], p[..., 1]; a, b, c = fbm(p * .10 + 1), fbm(p * .5 + 5), fbm(p * 3 + 2, 3); th = .5 + .5 * np.sin((x + y + p[..., 2]) * 26)
    s = mix(A(.024, .031, .042), A(.038, .047, .058), ss(.35, .65, a)); fd = ss(.55, .95, ao) * ss(.38, .62, b + (c - .5) * .5); s = mix(s, A(.085, .092, .096), fd * .5); s = mix(s, A(.012, .011, .010), ss(.50, .78, fbm(p * .075 + 30) + (c - .5) * .15) * .8); s = s * (.8 + .25 * th + .3 * (vn(p * 5) - .5))[..., None]; s = mix(s, A(.19, .19, .17), ss(.55, .05, edge) * (mat == CLOTH) * .65 * vn(p * 4)); r = .90 - .12 * (1 - c); o = s
    bx = (x > 8) & (x < 16.6) & (y > 156.) & (y < 159.6) & (p[..., 2] > 0) # 褪色的名牌
    sk = mix(A(.165, .155, .130), A(.085, .075, .066), ss(.4, .62, b)); sk = mix(sk, A(.075, .045, .055), ss(.52, .68, fbm(p * .3 + 8)) * .7); nail = 0
    rw = mix(A(.105, .020, .015), A(.030, .008, .007), ss(.35, .65, fbm(p * 1.1))); le = mix(A(.070, .038, .020), A(.022, .013, .009), ss(.35, .65, b)); le = mix(le, A(.15, .10, .062), ss(.86, .96, ridge(p * 1.1)) * .6 + ss(.75, 1, ao) * ss(.5, .7, c) * .4); bt = mix(A(.045, .028, .018), A(.014, .011, .009), ss(.35, .65, b)); bt = mix(bt, A(.12, .085, .055), ss(.55, .72, c) * ss(.7, 1, ao) * .5); bt = np.where((y < 3.2)[..., None], A(.012, .011, .010) * (1 + c[..., None]), bt); me = mix(A(.16, .145, .12), A(.095, .038, .015), ss(.40, .58, b * .5 + c * .5))
    for i, col, ro in ((SKIN, sk, .72), (RAW, rw, .5), (LEATHER, le, .62), (BOOT, bt, .68), (METAL, me, .5), (VOID, rw * .1, .9)): k = (mat == i)[..., None]; o = np.where(k, col, o); r = np.where(k[..., 0], ro + .12 * (c - .5), r)
    k = ss(1.6, 0, edge) * ss(.4, .6, b); o = mix(o, A(.040, .008, .006), k * .7); return o * (.75 + .5 * c)[..., None] * (.22 + .78 * ao)[..., None], r
def paint_head(p, n, mat, edge, ao):
    x, y, z = p[..., 0], p[..., 1] - ey, p[..., 2]; m = np.stack([np.abs(x), p[..., 1], z], -1); a, b, c = fbm(p * .5 + 1), fbm(p * 1.5 + 5), fbm(p * 7 + 2, 3)
    s = mix(A(.245, .235, .212), A(.150, .142, .127), ss(.40, .64, a)); s = mix(s, A(.16, .115, .115), ss(.52, .70, fbm(p * .7 + 31)) * .7); s = mix(s, A(.11, .095, .080), ss(.56, .74, b) * .55); s = mix(s, A(.07, .058, .055), ss(.90, .97, ridge(p * .42 + (fbm(p * .55 + 3))[..., None] * 1.2, 2)) * .7)
    r0 = ln((m - A(ex, ey - .1, ez)) * A(1, 1.25, .7)); s = mix(s, A(.028, .013, .013), ss(3.5, 1.7, r0 + (b - .5) * 1.2) * .96); s = mix(s, A(.060, .045, .038), ss(4.6, 7.2, np.abs(x) + (b - .5) * 2.4 + (z < 2) * 1) * .55 * ss(4, 0, y)) # 臉側發黑
    dm = ln((p - A(-.6, ey - 8.0, ez)) * A(.62, 1.05, .5)); s = mix(s, A(.085, .018, .014), ss(1.9, .7, dm + (b - .5) * 2.2) * .8); g = ss(.50, .62, vn(np.stack([x * 1.9 + b * 1.4, y * .2, z * 1.9], -1)) * .7 + c * .35) * ss(-8.0, -9.0, y) * ss(4, 7, z) * ss(3.4, 1.6, np.abs(x + .4)); s = mix(s, A(.055, .010, .008), g * .85)
    s = mix(s, A(.030, .024, .020), ss(3, -2, z) * ss(-7, -11, y) * .85) # 髮下的後頸
    hair = ss(6.4, 8.6, y + ss(3, -3, z) * 2.6 + np.clip(-z, 0, 9) * .55 + (b - .5) * 1.6+ ss(4.5, 7, np.abs(x))) ; s = mix(s, A(.028, .022, .017) * (.6 + .9 * ridge(np.stack([x * 4, y * .8, z * 1.2], -1)))[..., None], hair * .92)
    o, r = s, .68 + .14 * c; q = m - A(ex, ey - .1, ez - 1.9); q = q / (ln(q)[..., None] + 1e-6); t = ln(q[..., :2]); ec = mix(A(.020, .012, .010), A(.060, .062, .055), ss(.46, .34, t)); ec = mix(ec, A(.006, .006, .006), ss(.20, .13, t)); rw = mix(A(.10, .018, .014), A(.028, .007, .006), ss(.35, .62, b))
    for i, col, ro in ((RAW, rw, .45), (EYEB, ec, .42), (VOID, A(.010, .005, .005) + rw * .06, .75)): k = (mat == i)[..., None]; o = np.where(k, col, o); r = np.where(k[..., 0], ro + .1 * c, r)
    o = mix(o, A(.050, .012, .010), ss(.5, 0, edge) * (mat == SKIN) * .8); return o * (.76 + .48 * c)[..., None] * (.20 + .80 * ao)[..., None], r
# ── 長柄消防斧：握點在原點，斧柄沿 y、斧刃朝 +x ──
def axe_field(p, fine=False):
    x, y, z = p[..., 0], p[..., 1] - 74, p[..., 2]; n1, n2 = fbm(p * .5 + 3), fbm(p * 2 + 9); Y = p[..., 1]
    bend = 1.1 * np.sin((Y + 40) / 119 * np.pi) - .5 + 1.6 * ss(-28, -42, Y); sw = 1 + .28 * ss(-30, -40, Y); hd = np.maximum((np.sqrt(((x + bend) / (1.95 * sw)) ** 2 + (z / (1.35 * sw)) ** 2) - 1) * 1.35, np.abs(Y - 18.5) - 60) + (n1 - .5) * .25; mat = np.full(d_ := hd.shape, WOOD, np.int8)
    x, y, z = x / 1.22, y / 1.22, z / 1.1; xe = 16.5 - .045 * y * y - .5 * ss(.60, .72, vn(p * A(.1, 1.1, .1) + 2)) - .3 * ss(.55, .7, vn(p * A(.1, 3, .1))); hh = np.interp(x, [-3, 2.5, 8, 17], [3.9, 3.7, 4.6, 8.2]).astype(np.float32); th = np.interp(x, [-3, 2.8, 13.2, 16.5], [2.1, 2.0, .62, .05]).astype(np.float32); bl = np.maximum(np.maximum(np.abs(z) - th, (np.abs(y + .4 * (x > 3)) - hh) * .9), np.maximum(x - xe, -x - 3)); t = np.clip((-x - 2) / 12, 0, 1); pk = np.maximum(np.maximum(np.abs(y + 2.6 * t * t) - 2.6 * (1 - t) - .22, np.abs(z) - 1.6 * (1 - t) - .22), np.maximum(-x - 14, x + 2)) * .8
    h = smin(bl, pk, .5) + (n2 - .5) * .14; mat = np.where(h < hd, STEEL, mat); d = np.minimum(hd, h)
    x, z = p[..., 0], p[..., 2]
    for c, w in ((GRIP, 9.), (GRIP + 40, 6.)): k = np.abs(Y - c) - w + (n2 - .5) * 1.2; r = np.maximum(hd - .30 - .12 * np.abs(np.sin((Y - c) * 1.55 + np.arctan2(z, x) * .5)), k); mat = np.where(r < d, WRAP, mat); d = np.minimum(d, r)
    if fine: g = np.stack([x * 3, Y * .22, z * 3], -1); d = d + (mat == WOOD) * ((ridge(g) - .6) * .10 + .10 * ss(.88, .96, ridge(p * A(1.2, .12, 1.2)))) + (mat == STEEL) * ((n2 - .5) * .10 + (vn(p * 7) - .5) * .05 + .06 * ss(.88, .95, ridge(p * A(.9, .35, 1)))) + (mat == WRAP) * ((vn(p * 6) - .5) * .08)
    return d, mat, np.full(d_, 9., np.float32)
WOOD, STEEL, WRAP = 20, 21, 22; GRIP = -26. # 右手握在斧柄的位置
def in_hand():
    """斧頭放進右手綁定姿勢的旋轉與位置；src/actors/rig.ts 的 grip() 用同一套算法"""
    h = J['handR']; u = lambda v: v / np.linalg.norm(v); d = u((J['f31R'] + J['f41R']) / 2 - h); a = J['f21R'] - J['f51R']; a = u(a - d * (a @ d)); pal = np.cross(a, d); return np.stack([d, a, np.cross(d, a)], 1), h + d * np.linalg.norm(J['f31R'] - h) * .92 + pal * 3.1
def paint_axe(p, n, mat, edge, ao):
    x, Y = p[..., 0], p[..., 1]; b, c = fbm(p * .5 + 5), fbm(p * 3 + 2, 3); g = ridge(np.stack([x * 3, Y * .22, p[..., 2] * 3], -1)); wd = mix(A(.105, .062, .033), A(.030, .018, .011), ss(.45, .8, g)); wd = mix(wd, A(.018, .013, .010), ss(.42, .68, b) * .8)
    red = mix(A(.16, .016, .012), A(.075, .012, .010), ss(.4, .6, b)); ru = mix(A(.085, .034, .014), A(.030, .014, .009), ss(.35, .65, c)); st = mix(red, ru, ss(.44, .52, b * .55 + c * .5 + .14 * ss(.7, 1, ao) - .03)); st = mix(st, A(.20, .19, .17), ss(14.6, 16.6, x + (c - .5) * 2.2) * (1 - .55 * ss(.45, .65, b))); wr = mix(A(.075, .060, .042), A(.022, .017, .013), ss(.35, .65, b + (c - .5) * .4)); o = np.where((mat == WOOD)[..., None], wd, np.where((mat == STEEL)[..., None], st, wr)); r = np.where(mat == STEEL, np.where(x > 15.6, .42, .72), .85)
    bd = ss(.50, .60, vn(p * A(.35, .5, .35) + 3) * .6 + c * .4) * ss(4, 10, x) + ss(.60, .70, fbm(p * .3 + 12)) * .8; bd = np.clip(bd, 0, 1); o = mix(o, A(.040, .007, .005), bd * .88); return o * (.7 + .6 * c)[..., None] * (.25 + .75 * ao)[..., None], r - .12 * bd

# ── 長髮：髮片由頭皮順著頭形垂下，碰到臉、肩就推開 ──
def drape(p, fine=False):
    """頭髮垂落時碰到的形狀：身體加上撐開衣領的錐面，頭髮才會落在領子外"""
    d, m, e = body_field(p, fine); y = p[..., 1]; r = np.sqrt((p[..., 0] / 1.02) ** 2 + (p[..., 2] - .2 + (y - 178) * -.10) ** 2); return smin(d, np.maximum((r - 10.6 - (182. - y) * .62) * .85, np.maximum(y - 182.5, 173 - y)), 1.5), m, e
def hair(n=460, seg=15):
    rng = np.random.default_rng(11); use('head'); v = rng.normal(size=(9000, 3)); v /= ln(v)[:, None]; c = A(0, ey + 4.5, 1.5); p = (c + v * 16).astype(np.float32)
    for _ in range(40): p -= (v * K.dist(p)[:, None] * .8).astype(np.float32)
    x, y, z = p.T; k = y - ey + ss(3, -3, z) * 5. + np.clip(-z, 0, 9) * .5 + ss(4.5, 7, np.abs(x)) * 2.5 > 7.4; p = p[k]; pick = [0]; d = ln(p - p[0])
    for _ in range(n - 1): i = d.argmax(); pick.append(i); d = np.minimum(d, ln(p - p[i])) # 平均散布髮根
    p = p[pick]; side = np.sign(p[:, 0] + rng.normal(0, 2.0, n)); front = ss(2, 8, p[:, 2]); veil = rng.random(n) < .10; L = rng.uniform(36, 60, n) * (1 - .25 * front - .24 * ss(1, -5, p[:, 2])); off = rng.uniform(.25, 1.1, n); fr = ss(-4, 5, p[:, 2]); q = p.copy(); path = [q.copy()]; nor = []
    veil &= (np.abs(p[:, 0]) > 1.2) & (p[:, 2] > 3); fl = np.stack([side * np.where(veil, .22, .30 + .9 * fr), -.15 - .5 * veil, np.where(veil, .75, -.5 * front - .8 * (1 - fr))], -1)
    def grad(f, q): use(f); n = np.nan_to_num(K.normal(q, .3, False)); return np.nan_to_num(K.dist(q), nan=9.), np.where(ln(n)[:, None] > .1, n, A(0, 0, 1))
    for s in range(seg):
        dh, gh = grad('head', q); db, gb = grad('drape', q); near = np.where((dh < db)[:, None], gh, gb); nor.append(near); t = (s + .5) / seg; u = fl * (1 - t) ** 4 + A(0, -1, 0) * (.25 + 1.8 * t) - near * np.clip((np.minimum(dh, db) - off) * .35, 0, .7)[:, None] * (1 - t) + rng.normal(0, .10, (n, 3)) + np.sin(s * .9 + np.arange(n))[:, None] * .10 * A(1, 0, .6); u -= near * np.minimum((u * near).sum(1), 0)[:, None] * (np.minimum(dh, db) < 1.6)[:, None]; u /= ln(u)[:, None]; q = (q + u * (L / seg)[:, None]).astype(np.float32)
        for _ in range(3):
            for f in ('head', 'drape'): dd, g = grad(f, q); q = (q + g * np.clip(off - dd, 0, 3)[:, None]).astype(np.float32)
        path.append(q.copy())
    nor.append(nor[-1]); P = np.stack(path, 1)
    for k in range(4): # 去掉轉折，再推回表面外
        for _ in range(2): P[:, 1:-1] = P[:, 1:-1] * .5 + (P[:, :-2] + P[:, 2:]) * .25; P[:, -1] = P[:, -1] * .5 + (2 * P[:, -2] - P[:, -3]) * .5
        for f in ('head', 'drape') if k < 3 else (): q = P[:, 1:].reshape(-1, 3).astype(np.float32); dd, g = grad(f, q); P[:, 1:] += (g * np.clip(np.repeat(off, seg) * .8 - dd, 0, 3)[:, None]).reshape(n, seg, 3)
    N = np.stack(nor, 1); R = P - A(0, ey + 1, 0); R[..., 1] = np.maximum(R[..., 1], 0); R /= ln(R)[..., None] + 1e-6; k = ss(ey - 22, ey - 10, P[..., 1])[..., None]; N = N * (.25 + .5 * (1 - k)) + R * (.35 + .55 * k) # 受光以整體頭形為準，不隨耳朵與衣褶跳動
    for _ in range(4): N[:, 1:-1] = N[:, 1:-1] * .5 + (N[:, :-2] + N[:, 2:]) * .25
    N /= ln(N)[..., None] + 1e-6; T = np.gradient(P, axis=1); T /= ln(T)[..., None] + 1e-9; S = np.cross(T, N); S = np.where(ln(S)[..., None] > .05, S, np.cross(T, A(0, 0, 1.)) + A(1e-3, 0, 0)); S /= ln(S)[..., None] + 1e-9; w = (rng.uniform(1.5, 3.0, n) * np.where(veil, .45, 1))[:, None] * np.interp(np.linspace(0, 1, seg + 1), [0, .15, .7, 1], [.55, 1, 1, .6]); O = np.stack([P - S * w[..., None] / 2 * 1, P + S * w[..., None] / 2], 2); NN = np.stack([N - S * .45, N + S * .45], 2); NN /= ln(NN)[..., None]
    col = rng.integers(0, 8, n); fl_ = rng.random(n) < .5; U = np.zeros(O.shape[:3] + (2,)); U[..., 0] = (col[:, None, None] + np.where(fl_[:, None, None], [.97, .03], [.03, .97])) / 8; U[..., 1] = 1 - np.linspace(.004, .996, seg + 1)[None, :, None]
    i = np.arange(n * (seg + 1) * 2).reshape(n, seg + 1, 2); a, b, c, d = i[:, :-1, 0], i[:, :-1, 1], i[:, 1:, 0], i[:, 1:, 1]; F = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([b, d, c], -1).reshape(-1, 3)]); return O.reshape(-1, 3), NN.reshape(-1, 3), U.reshape(-1, 2), F
def strands(out, W=1024, HH=1024):
    """髮絲貼圖：8 直條，每條十多撮，髮尾漸稀"""
    rng = np.random.default_rng(5); v = (np.arange(HH) + .5) / HH; al, lum = np.zeros((HH, W), np.float32), np.full((HH, W), .45, np.float32); cw = W // 8; X = np.arange(cw) + .5
    for c in range(8):
        for j in range(26 if c < 5 else 14):
            x0, x1 = rng.uniform(.10, .90), rng.uniform(.06, .94); xc = (x0 + (x1 - x0) * v ** 1.4 + .035 * np.sin(v * rng.uniform(4, 11) + rng.uniform(0, 6))) * cw; end = rng.uniform(.62, 1.); w = rng.uniform(2.2, 5.5) * np.clip((end - v) / .35, 0, 1) ** .6 + .2 * (v < end); a = np.clip(w[:, None] - np.abs(X[None] - xc[:, None]) + .5, 0, 1) * (v < end)[:, None]; l = rng.uniform(.30, 1.) * (.7 + .5 * vn(np.stack([X[None] / 1.6 + 0 * v[:, None], v[:, None] * 9 + j + 0 * X[None], 0 * a + c], -1))) * (1 - .35 * np.abs(X[None] - xc[:, None]) / (w[:, None] + .5)); s = np.s_[:, c * cw:(c + 1) * cw]; lum[s] = lum[s] * (1 - a) + l * a; al[s] = np.maximum(al[s], a)
    col = np.clip(lum[..., None], 0, 1.2) * mix(A(.050, .035, .022), A(.026, .021, .017), ss(.4, .6, vn(np.stack(np.meshgrid(np.arange(HH) / 90, np.arange(W) / 40, indexing='ij') + (np.zeros((HH, W)),), -1)))); im = np.concatenate([np.clip(col, 0, 1) ** (1 / 2.2), al[..., None]], -1); Image.fromarray((im * 255 + .5).astype(np.uint8)).save(out, quality=86, method=6, exact=True)

# ── 網格 ──
def vnormal(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P, dtype=float); [np.add.at(N, F[:, k], n) for k in range(3)]; return N / (ln(N)[..., None] + 1e-12)
def snap(q, F, s, g):
    """貼回原曲面時只選同朝向的點，薄片才不會貼到背面而翻面"""
    d, j = cKDTree(q).query(s, 24); ok = (vnormal(q, F)[j] * vnormal(s, g.astype(int))[:, None]).sum(-1) > .3; return j[np.arange(len(s)), np.where(ok.any(1), ok.argmax(1), 0)]
def mesh(lo, hi, step, target, dens, facing=False):
    from skimage.measure import marching_cubes
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    import fast_simplification
    lo, hi = A(*lo), A(*hi); C = 4; n = np.ceil((hi - lo) / step / C).astype(int) * C + 1; ax = [lo[k] + np.arange(n[k]) * step for k in range(3)]; c = np.stack(np.meshgrid(*[a[::C] for a in ax], indexing='ij'), -1).astype(np.float32); dc = K.dist(c.reshape(-1, 3)).reshape(c.shape[:3]); up = lambda a: np.repeat(np.repeat(np.repeat(a, C, 0), C, 1), C, 2)[:n[0], :n[1], :n[2]]; V = up(dc); near = up(np.abs(dc) < step * C * 2.4); h = C // 2
    for k in range(3): near = near | np.roll(near, h, k) | np.roll(near, -h, k)
    i = np.argwhere(near); V[near] = K.dist(np.stack([ax[k][i[:, k]] for k in range(3)], -1).astype(np.float32)); P, F, _, _ = marching_cubes(V, 0); P = P * step + lo; F = F[:, ::-1]
    if ((np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * P[F].mean(1)).sum()) < 0: F = F[:, ::-1]
    _, l = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(P), len(P)))); F = F[l[F[:, 0]] == np.bincount(l).argmax()]
    q = dens(P).astype(np.float32); s, g = fast_simplification.simplify(q, F.astype(np.int32), target_count=target, agg=7); P = P[cKDTree(q).query(s)[1] if not facing else snap(q, F, s, g)]; u = np.unique(g, return_inverse=True); P, F = P[u[0]], u[1].reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; print('網格', len(P), len(F), flush=True); return P, F
def dense_head(P): c = A(0, ey - 4, 4); return c + (P - c) * (1 + .9 * ss(3, 7, P[:, 2]) * ss(ey + 7, ey + 4, P[:, 1]) * ss(ey - 15, ey - 11, P[:, 1]))[:, None]
def dense_body(P): c = np.stack([np.sign(P[:, 0]) * 68, 0 * P[:, 0] + 131, 0 * P[:, 0] + 28], 1); k = ss(64, 70, np.abs(P[:, 0]))[:, None]; return P + (P - c) * k * .9
def dense_axe(P): return P * A(1, .5, 1)
def weights(P):
    """取最近的人體頂點權重平均"""
    Q, _, b, w = part('body'); d, j = cKDTree(Q).query(P, 6); k = 1 / (d + .3) ** 2; M = np.zeros((len(P), len(H['bones']))); [np.add.at(M, (np.arange(len(P)), b[j[:, a], c]), k[:, a] * w[j[:, a], c]) for a in range(6) for c in range(4)]; return M
def quant(M):
    o = np.argsort(-M, 1)[:, :4]; w = np.take_along_axis(M, o, 1); w = w / w.sum(1, keepdims=True); q = np.floor(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return o.astype(np.uint8), q.astype(np.uint8)
def main(size, only=(), who='axeman', head=((-13, 172, -16), (13, 214, 22)), plain=False):
    """only：只重算這些部位（head axe skin hair），其餘取自 CACHE 目錄的上次結果"""
    out, parts = b'', {}
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    def add(name, P, N, U, F, W, unit=.01):
        b, w = quant(W); x = P * unit; lo, hi = x.min(0), x.max(0); parts[name] = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    for name, tag, sz, box, h, ao in (('head', 'h', size // 2, (*head, .26, 8000, dense_head), .035, ((.25, .35), (.7, .35), (1.6, .30))), ('axe', 'x', size // 4, ((-20, -44, -4), (22, 88, 4), .22, 2600, dense_axe), .04, ((.2, .4), (.6, .3), (1.5, .3))), ('skin', '', size, ((-90, -1, -26), (90, 188, 58), .55, 17000, dense_body), .07, ((.5, .35), (1.4, .35), (4., .30)))):
        if plain and name == 'axe': continue
        f = f"{os.environ.get('CACHE', '/tmp')}/{who}_{name}{sz}.npz"
        if only and name not in only and os.path.exists(f): q = np.load(f); add(name, *(q[k] for k in 'PNUFW')); continue
        use({'skin': 'body'}.get(name, name)); K.look.__defaults__ = (ao,); P, F = mesh(*box); v, F, U = K.unwrap(box[4](P), F, sz); P = P[v]; N = K.normal(P.astype(np.float32), .15, False); W = weights(P)
        P0, N0 = P, N
        if name == 'axe': W[:] = 0; W[:, ID['handR']] = 1; Q, at = in_hand(); P, N = (P - A(0, GRIP, 0)) @ Q.T + at, N @ Q.T
        add(name, P, N, U, F, W); np.savez(f, P=P, N=N, U=U, F=F, W=W)
        for im, s, q in zip(K.textures(P0, F, U, N0, sz, h), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/{who}_{tag}{s}.webp', quality=q, method=6)
    if not plain: P, N, U, F = hair(); W = weights(P); t = ss(166, 186, P[:, 1])[:, None]; W = W / W.sum(1, keepdims=True) * (1 - t); W[:, ID['head']] += t[:, 0]; add('hair', P, N, U, F, W); strands(R + 'tex/axeman_hair.webp'); print('髮片', len(F))
    json.dump(dict(height=2.10, rest=[[round(float(v) / 100, 5) for v in warp(a)] for a in BODY['rest']], tip=[[round(float(v) / 100, 5) for v in warp(a)] for a in BODY['tip']], parts=parts), open(R + f'ext/{who}.json', 'w')); open(R + f'ext/{who}.bin', 'wb').write(out)
MODE = {'drape': (drape, paint_body), 'axe': (axe_field, paint_axe), 'body': (body_field, paint_body), 'head': (head_field, paint_head)}
def use(k):
    if K.POOL is not None: K.POOL.close(); K.POOL = None
    K.field, K.paint = MODE[k]

def render(out, views, W=340, HH=520, h=.05):
    """不經網格直接成像。views：(目標, 半高, 左右角度, 俯仰)"""
    ims = []
    for c, half, yaw, pit in views:
        Q = rot(np.radians(pit), np.radians(yaw), 0); X, Y = np.meshgrid(((np.arange(W) + .5) / W * 2 - 1) * half * W / HH, (1 - (np.arange(HH) + .5) / HH * 2) * half); o = (np.stack([X, Y, 0 * X + 90], -1).reshape(-1, 3) @ Q.T + A(*c)).astype(np.float32); v = (A(0, 0, -1) @ Q.T).astype(np.float32); t = np.zeros(len(o), np.float32); live = np.arange(len(o)); hit = np.zeros(len(o), bool)
        for _ in range(60):
            q = o[live] + v * t[live, None]; d = K.dist(q); t[live] += np.clip(d * .7, -2, 9); hit[live[np.abs(d) < half * .0012]] = True; live = live[(np.abs(d) >= half * .0012) & (t[live] < 180)]
            if not len(live): break
        p = o[hit] + v * t[hit, None]; n, col, r = K.look(p, h); im = np.full((len(o), 3), .05, np.float32); L = 0
        for l, k in (((.5, .75, .7), A(1.9, 1.8, 1.6)), ((-.8, .2, .5), A(.6, .7, .9))): l = A(*l) / np.linalg.norm(l) @ Q.T; w = l - v; w = w / np.linalg.norm(w); L = L + k * np.clip(n @ l, 0, 1)[:, None] * (col * 1.7 + .10 * (1 - r)[:, None] * (np.clip(n @ w, 0, 1) ** 24)[:, None] * 3)
        im[hit] = L + col * .4; ims.append((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8).reshape(HH, W, 3))
    Image.fromarray(np.concatenate(ims, 1)).save(out)
if __name__ == '__main__':
    grids()
    if sys.argv[1:2] != ['--preview']: main(int(sys.argv[1]) if len(sys.argv) > 1 else 2048, sys.argv[2:]); sys.exit()
    if sys.argv[1:2] == ['--preview']:
        k = sys.argv[3]; use(k); render(sys.argv[2], [((0, 104, 6), 108, 0, 0), ((0, 104, 6), 108, 40, 0), ((0, 104, 6), 108, 180, 0)] if k == 'body' else [((0, ey - 1, 4), 15, 0, 0), ((0, ey - 1, 4), 15, 38, 0), ((0, ey - 1, 4), 15, 90, 0)], h=.05 if k == 'body' else .035)
