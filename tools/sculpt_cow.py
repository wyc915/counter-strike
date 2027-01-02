"""雕塑殭屍牛 → src/assets/ext/cow.bin/.json、tools/tex/cow_{a,n,r}.webp

用法：python3 tools/sculpt_cow.py [貼圖邊長]（只看造型：--preview <圖檔> [body|head|legs|left|rear]；只重算綁定：--bind）；之後依序執行 node tools/pack_ext.mjs cow、node tools/bake_maps.mjs cow
軀幹、頸、頭各是一串橫斷面放樣而成，再疊上骨突、肌束、傷口與毛皮。單位為公分，腳底為 y=0，+z 為正面，+x 為角色左側。
前腿：clav 為肩胛連同上臂、arm 為前臂（肘→腕）、fore 為掌骨（腕→球節）、hand 為繫部；後腿：thigh 股骨、shin 脛骨、foot 蹠骨（飛節→球節）、toe 為繫部。
共用 tools/sculpt_crawler.py、sculpt_axeman.py 的函式。
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
import sculpt_crawler as K, sculpt_axeman as X
from sculpt_crawler import A, ROOT, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn
from sculpt_axeman import mix

CACHE = os.environ.get('CACHE', '/tmp'); un = lambda v: np.asarray(v, float) / np.linalg.norm(v)
# ── 骨架（左半） ──
J = dict(hips=(0, 102, -58), spine1=(0, 98, -32), spine2=(0, 94, -2), chest=(0, 95, 30), neck=(0, 106, 68), head=(0, 148, 106), jaw=(0, 141.7, 101.4),
         clavL=(12, 121, 60), armL=(17, 71, 54), foreL=(17, 41.5, 62.5), twistL=(17.2, 27, 62.5), handL=(17.5, 13.5, 62.5),
         thighL=(15, 101, -61), shinL=(20, 72.5, -46), footL=(18, 46.5, -76), toeL=(18.6, 14, -70.5),
         tail1=(0, 126, -80), tail2=(0, 114, -91.5), tail3=(0, 95, -94), tail4=(0, 76, -93.5), tail5=(0, 57, -92.5))
J = {k: np.array(v, float) for k, v in J.items()}; TIP = dict(handL=(18, 2, 70), toeL=(19, 2, -63), tail5=(0, 25, -92), head=(0, 116, 141), jaw=(0, 112, 131))
names = list(X.ID) + [f'tail{i}' for i in range(1, 6)]; ID = {b: i for i, b in enumerate(names)}

# ── 橫斷面放樣 ──
class Loft:
    """rows：[沿軸位置, 上緣, 下緣, 半寬, 最寬處高度（0 為下緣、1 為上緣）]；上半較尖、下半較圓"""
    def __init__(s, rows, up=1.8, dn=2.3, n=400):
        r = np.array(rows, float); s.t = np.linspace(r[0, 0], r[-1, 0], n); s.f = [np.asarray(PchipInterpolator(r[:, 0], r[:, i])(s.t), np.float32) for i in range(1, 5)]; s.up, s.dn = up, dn
    def __call__(s, x, y, z):
        top, bot, hw, k = (np.interp(z, s.t, f).astype(np.float32) for f in s.f); c = bot + (top - bot) * k; v = y - c; h = np.where(v > 0, top - c, c - bot); n = np.where(v > 0, s.up, s.dn); a, b = np.abs(x) / hw + 1e-4, np.abs(v) / h + 1e-4
        r = (a ** n + b ** n) ** (1 / n); g = r ** (1 - n) * np.sqrt((a ** (n - 1) / hw) ** 2 + (b ** (n - 1) / h) ** 2); d = (r - 1) / np.maximum(g, .6 / np.maximum(hw, h)); e = np.maximum(s.t[0] - z, z - s.t[-1]); return np.where(e > 0, np.sqrt(np.maximum(d, 0) ** 2 + e * e), d).astype(np.float32)
TRUNK = Loft([[-82, 126, 97, 10, .55], [-74, 131, 88, 18.5, .55], [-62, 133.5, 80, 23.5, .58], [-46, 134.5, 73, 25.5, .60], [-32, 134, 65, 25.5, .45], [-14, 133.5, 57.5, 30.5, .40], [8, 134, 55, 32, .42], [28, 136.5, 56.5, 28.5, .44], [44, 140.5, 58.5, 23, .45], [58, 142, 58.5, 19.5, .42], [70, 138.5, 60, 17, .40], [80, 128, 64, 14, .40], [88, 114, 72, 9, .45]])
NA, NB, N0 = A(0, .655, .755), A(0, .755, -.655), A(0, 110, 66)
NECK = Loft([[-8, 27, -36, 15, .45], [6, 25, -32, 14, .45], [18, 21, -28, 12, .5], [31, 17, -25.5, 10.8, .5], [43, 13, -24, 10.2, .5], [54, 10.5, -19, 9., .5]], 2., 2.)
# 頭：s 沿額頭往口鼻，v 為額面法線方向
TH = np.radians(51); HU, HN, H0 = A(0, -np.sin(TH), np.cos(TH)), A(0, np.cos(TH), np.sin(TH)), A(0, 158.2, 107.5)
UPPER = Loft([[-3, -2, -12, 5.5, .5], [3, 1.6, -14, 8.6, .62], [10, 2.8, -13.5, 9.9, .66], [17, 3.0, -12, 10.2, .66], [23, 2.6, -10.5, 8.8, .62], [30, 2.3, -9.8, 7.5, .55], [38, 1.9, -9.0, 6.7, .50], [44, 1.6, -8.5, 7.1, .46], [49, 1.0, -8.2, 7.2, .46], [52.2, -.6, -7.6, 5.7, .46], [54, -2.4, -6.6, 3.6, .5]], 2.5, 2.4)
LOWER = Loft([[4, -9, -17, 5, .5], [9, -8.5, -20.5, 6.4, .5], [15, -8.6, -22, 6.6, .5], [22, -8.0, -21, 6.2, .5], [30, -8.2, -18.2, 5.5, .5], [38, -8.6, -16.2, 5.1, .5], [44, -8.6, -15.0, 5.2, .5], [48, -8.5, -14.2, 4.8, .5], [50.6, -9.2, -11.6, 2.6, .5]], 2.4, 2.2)
HS = A(1.30, 1.21, 1.0); OPEN = .055; PV = (-12.5, 9.)
def local(p): q = p - H0; return (np.stack([q[..., 0], q @ HN, q @ HU], -1) / HS).astype(np.float32)
def world(x, v, s): return H0 + HN * v * HS[1] + HU * s * HS[2] + A(1, 0, 0) * x * HS[0]
def unjaw(q, a=OPEN): c, s = np.cos(a), np.sin(a); v, t = q[..., 1] - PV[0], q[..., 2] - PV[1]; return np.stack([q[..., 0], v * c + t * s + PV[0], -v * s + t * c + PV[1]], -1)
EY = A(9.3, -2.8, 18.2) # 左眼（頭部座標）
def ear_axes(): a = un(A(.94, .10, .02) + 0.); a = un(A(.93, -.10, .16)); n = un(A(.12, .62, .74) - a * (a @ A(.12, .62, .74))); return np.stack([a, np.cross(n, a), n], 1).astype(np.float32)
ER = ear_axes(); EB = A(8.6, -3.6, 4.6)

FUR, RAW, BONE, EYE, HOOF, VOID, TOOTH, GUM, FAT = range(9)
# ── 傷口：中心、半徑、肌纖維走向、深度 ──
W_ = [((19, 104, 75), (17, 30, 23), (.05, -.72, -.69), 1.5), ((13, 133, 86), (13, 13, 15), (0, -.45, -.89), 1.1), ((23, 81, 58), (10, 17, 13), (.1, -.95, -.25), 1.2), # 頸到肩
      ((31, 77, 26), (11, 8.5, 21), (.1, -.55, .83), 4.6), # 腹側撕裂
      ((27, 99, -62), (12, 15, 13), (.05, -.86, -.5), 1.5), ((24, 74, -66), (13, 18, 11), (.05, -.93, -.36), 1.4), # 後大腿
      ((20, 57, 60), (8, 12, 9), (.02, -1, .12), .9), ((-15, 128, 80), (10, 9, 12), (0, -.5, -.86), 1.0), ((-26, 88, -66), (9, 12, 9), (0, -.9, -.4), 1.2), ((-24, 96, 47), (8, 11, 8), (0, -.75, -.66), 1.1)]
def wounds(p, n1, n2):
    """回傳：到傷口邊緣的距離（內為負）、纖維座標、深度、是否為腹側的深洞"""
    w = np.full(len(p), 30., np.float32); U = p * .3; dep = np.full(len(p), 1.2, np.float32); deep = np.full(len(p), 30., np.float32); e = (n1 - .5) * 17 + (fbm(p * .11 + 90, 2) - .5) * 15 + (n2 - .5) * 7 + (vn(p * .85) - .5) * 2.2; pw = p + (np.stack([fbm(p * .035 + 17, 2), fbm(p * .035 + 47, 2), fbm(p * .035 + 67, 2)], -1) - .5) * 34
    for i, (c, r, f, k) in enumerate(W_):
        q = p - A(*c)
        if i == 3: q = q @ rot(.62, 0, 0)
        g = (ln(q / A(*r)) - 1) * min(r[1], r[2]) + e * (.62 if i == 3 else 1.); f = un(f); j = g < w; dep = np.where(j, k, dep); w = np.where(j, g, w); a = pw @ A(*f); U = np.where(j[:, None], (pw - a[:, None] * A(*f)) + a[:, None] * A(*f) * .10 + i * 9., U)
        if i == 3: deep = g
    return w, U.astype(np.float32), dep, deep
def face_rot(q, n2):
    """左眼周圍的潰爛"""
    return (ln((q - A(9.5, -4.8, 20.5)) / A(6, 6.6, 9.4)) - 1) * 6.5 + (n2 - .5) * 9
# ── 膿瘤：沿著傷口邊緣成群 ──
PUS = []
def seed_pus():
    g = np.random.default_rng(5); out = []
    for c, sd, n, lo, hi in (((17, 131, 62), (4, 6, 9), 46, .9, 5.2), ((24, 100, 45), (3, 13, 5), 50, .8, 5.0), ((22, 118, 50), (3, 9, 7), 30, 1., 5.4), ((14, 141, 84), (4, 4, 8), 18, .7, 2.2), ((24, 82, 70), (4, 7, 6), 16, .7, 2.1), ((26, 104, -48), (3, 9, 5), 22, .8, 2.7), ((20, 53, 62), (3, 6, 4), 10, .5, 1.3), ((-16, 128, 68), (4, 5, 9), 12, .8, 2.2), ((-25, 101, 42), (3, 7, 5), 9, .7, 2.)):
        p = (A(*c) + g.normal(0, 1, (n, 3)) * A(*sd)).astype(np.float32); E = np.eye(3, dtype=np.float32) * .6; gr = lambda q: (lambda v: v / (ln(v)[:, None] + 1e-6))(np.stack([body(q + e)[0] - body(q - e)[0] for e in E], -1))
        for _ in range(12): p = (p - gr(p) * np.clip(body(p)[0], -4, 4)[:, None] * .8).astype(np.float32)
        d = body(p)[0]; N = gr(p)
        for q, v, k, e in zip(p, N, g.uniform(0, 1, n) ** 2.2 * (hi - lo) + lo, d):
            if abs(e) < .3 and all(ln(q - a) > .50 * (k + b) for a, _, b, _ in out): out.append((q.astype(np.float32), v.astype(np.float32), float(k), g.uniform(.34, .60)))
    PUS.extend(out); print('膿瘤', len(PUS), flush=True)
def leg_front(m):
    """前腿：肘以下的骨肉（左半）"""
    d = cap(m, (17.4, 73, 55.5), (17.2, 58, 59.5), 8.6, 7.2); d = smin(d, cap(m, (17.2, 58, 59.5), (17, 46, 62.5), 7.2, 5.1), 2.)
    d = smin(d, cap(m, (18.6, 68, 59), (17.6, 50, 64), 5.2, 3.0), 1.6); d = smin(d, cap(m, (16.5, 70, 51), (16.9, 48, 57.8), 4.6, 2.2), 1.6) # 伸肌、屈肌
    d = smin(d, ell(m, (17, 42, 63), (5.6, 6.0, 5.5)), 1.6); d = smin(d, ell(m, (17, 45, 57.6), (3., 3.2, 2.6)), 1.6) # 腕：前面平寬、後方副腕骨
    d = smin(d, cap(m, (17, 38, 62.8), (17.4, 17, 62.8), 4.0, 3.7), 1.8); d = smin(d, cap(m, (17.1, 37, 59.4), (17.4, 17, 59.2), 2.0, 2.2), 1.2) # 掌骨與後方肌腱
    return smin(d, pastern(m, 17.5, 62.5, 1.04), 1.6) - .45
def leg_hind(m):
    d = cap(m, (19.6, 73, -48), (18.8, 57, -67), 9.4, 6.4); d = smin(d, cap(m, (18.8, 58, -66), (18, 47, -75), 6.4, 4.9), 2.); d = smin(d, cap(m, (18.8, 70, -66), (18, 53, -80.2), 5.2, 2.2), 2.6) # 脛部與跟腱
    d = smin(d, cap(m, (18, 54.5, -81.4), (18, 45, -78.8), 2.7, 3.2), 1.6); d = smin(d, ell(m, (18, 46.5, -75.6), (4.7, 6.2, 5.6)), 1.6); d = smin(d, cap(m, (18, 43, -75.6), (18.5, 17, -71), 4.4, 4.0), 1.8); d = smin(d, cap(m, (18.1, 42, -79.4), (18.5, 17, -74.6), 2.2, 2.3), 1.2)
    return smin(d, pastern(m, 18.6, -70.5, 1.08), 1.6) - .45
def pastern(m, x, z, k):
    d = ell(m, (x, 14, z), (5.0 * k, 4.6, 5.0 * k))
    for s in (-1, 1): d = smin(d, cap(m, (x + s * 1.7, 12.5, z + .8), (x + s * 2.5, 6.4, z + 4.6), 3.1 * k, 3.3 * k), .7); d = smin(d, ell(m, (x + s * 2.3, 10.2, z - 4.6), (1.45, 1.9, 1.5)), .5) # 繫部、懸蹄
    return d
def hoof(m, x, z, k):
    """左右兩瓣蹄甲：前緣斜、底面平、蹄尖略向內"""
    d = np.full(len(m), 30., np.float32)
    for s in (-1, 1):
        q = (m - A(x + s * 2.75 * k, 0, z + 5.0)) @ rot(0, s * .10 - .05, 0); y = q[:, 1]; t = np.clip(y / 7.5, 0, 1); zf = 6.4 - 4.3 * t; zb = -5.0 + 1.1 * t; c, h = (zf + zb) / 2, (zf - zb) / 2; hw = (2.95 - .45 * t) * k
        e = np.sqrt((np.abs(q[:, 0]) / hw) ** 2.4 + (np.abs(q[:, 2] - c) / (h * k)) ** 2.4 + 1e-6) ; e = (e ** (2 / 2.4) - 1) * hw * .8; d = np.minimum(d, smax(e, y - 7.0 - .35 * (q[:, 2] - 1) * -.35, .5))
    return smax(d, -m[:, 1], .3)
def head(q, n1, n2):
    """頭骨、皮肉、耳；q 為頭部座標"""
    x, v, s = q.T; m = np.stack([np.abs(x), v, s], -1); d = UPPER(x, v, s); jq = unjaw(q); jm = np.stack([np.abs(jq[:, 0]), jq[:, 1], jq[:, 2]], -1); lo = LOWER(jq[:, 0], jq[:, 1], jq[:, 2])
    d = smin(d, ell(q, (0, -.2, 1.5), (6.2, 4.2, 5.2)), 2.); d = smin(d, cap(m, (3.6, 1.2, 14.5), (8.9, -.2, 16.0), 2.1, 2.0), 1.6) # 枕突、眉弓
    d = smin(d, ell(m, (8.9, -4.8, 19.3), (2.6, 4.6, 5.2)), 1.6); d = smin(d, cap(m, (8.4, -7.2, 19), (5.9, -7.0, 31), 1.7, 1.2), 1.8) # 眼眶、顴弓與面嵴
    d = smin(d, cap(q, (0, 1.2, 20), (0, .2, 43), 2.2, 2.6), 2.4) # 鼻梁
    d = smin(d, ell(m, (3.7, -2.9, 48.3), (3.4, 3.7, 4.2)), 1.4); d = smin(d, ell(q, (0, -6.0, 49.5), (5.2, 2.4, 3.8)), 1.4) # 鼻鏡與上唇
    ma = ell(m, (6.6, -13.2, 14.5), (2.7, 7.4, 7.6)); lo = smin(lo, ma, 2.2); lo = smin(lo, ell(jq, (0, -11.6, 46.3), (4.2, 2.2, 4.0)), 1.2)
    k = 2.4 * ss(40, 33, s) + .15; d = smin(d, lo, k) # 臉頰之後上下顎相連
    d = d + 1.1 * np.exp(-(ln((m - A(8.8, -5.5, 28)) / A(3, 4.5, 6.5))) ** 2) + .7 * np.exp(-(ln((m - A(7.2, 1.6, 9)) / A(2.6, 2, 4))) ** 2) # 頰、顳窩
    # 耳朵：根部收窄的杯狀葉片
    for sd in (1, -1):
        i = np.flatnonzero((x * sd > 5) & (s < 20) & (s > -14))
        if not len(i): continue
        e = q[i] * A(sd, 1, 1) - EB
        if sd < 0: e = e @ rot(0, .16, .20)
        else: e = e @ rot(0, -.10, -.26)
        a, b, c = (e @ ER).T; wd = np.interp(a, [-3, 1, 5, 10, 14.5, 18, 20.5], [2.4, 2.7, 4.3, 5.2, 4.3, 2.3, .5]).astype(np.float32); c = c + .045 * b * b - .012 * np.maximum(a - 6, 0) ** 2 * .6; r = np.sqrt((b / wd) ** 2 + (c / np.interp(a, [-2, 2, 8, 20], [2.6, 2.3, 1.6, 1.3])) ** 2); g = (r - 1) * np.minimum(wd, 1.45) ; g = np.where(a > 20, ln(np.stack([a - 20, b, c], -1)) - .4, g); g = np.maximum(g, -a - 3)
        cup = np.sqrt(((b + .2) / (wd * .72)) ** 2 + ((c - 1.5) / 1.35) ** 2) - 1; g = smax(g, -cup * 1.2 - 9 * ss(2.2, .4, a) - 2.2 * ss(13, 17.5, a), .4); 
        if sd > 0: g = smax(g, -(ln(np.stack([a - 15.5, b + 4.6, c * .3], -1)) - 2.3 - (n2[i] - .5) * 2), .3) # 左耳缺一角
        d[i] = smin(d[i], g, 1.3)
    return d, lo, jq, m, jm
DZ = np.linspace(60, 118, 80); DL = PchipInterpolator([60, 72, 82, 90, 96, 102, 109, 118], [56, 57.5, 62, 71, 83, 98, 114, 128])(DZ)
def body(p, fine=False):
    p = p.astype(np.float32); N = len(p); n1, n2 = fbm(p * .055 + 3, 3), fbm(p * .24 + 9, 3); x, y, z = p.T; m = np.stack([np.abs(x), y, z], -1); mat = np.zeros(N, np.int8)
    tr = TRUNK(x, y, z); d = tr.copy(); q = p - N0; nk = NECK(x, q @ NB, q @ NA); d = smin(d, nk, 7.)
    # 脊線、髖結節、坐骨、尾根；腰側凹陷
    sp = np.interp(z, [-80, -50, -10, 30, 46, 60, 74], [127, 133.5, 132.8, 136, 140.5, 141.5, 137]); d = smin(d, np.sqrt(x * x * 1.1 + (y - sp + 1.2) ** 2) - 2.2 + .35 * np.cos(z * 1.02) + 6 * ss(-82, -92, z) + 9 * ss(70, 84, z), 5.)
    d = smin(d, cap(m, (21.4, 122.5, -40), (18, 124.5, -50), 3.2, 3.8), 10.); d = smin(d, cap(m, (24, 127, -44), (3, 132, -56), 2.4, 2.8), 4.); d = smin(d, cap(m, (11.5, 119.5, -82.5), (13.5, 118, -73), 3.4, 4.2), 4.); d = smin(d, cap(p, (0, 131, -66), (0, 127.5, -83), 4.6, 3.5), 3.)
    d = d + 2.6 * np.exp(-(ln((m - A(26, 117, -27)) / A(9, 9, 9.5))) ** 2) + 1.5 * np.exp(-(ln((m - A(20, 126, -64)) / A(6, 6, 8))) ** 2) + 1.6 * np.exp(-(ln((m - A(22, 121, 38)) / A(8, 12, 6))) ** 2)
    # 肩胛、肩端、三頭肌、胸垂與胸前
    d = smin(d, ell(m, (15.6, 109, 59), (6.2, 24, 11.5), rot(.28, 0, 0)), 5.); d = smin(d, cap(m, (15.8, 118, 58), (18.8, 92, 71), 2.3, 3.4), 3.2); d = smin(d, ell(m, (18.4, 87, 69.5), (6.2, 9.5, 8.5)), 4.); d = smin(d, ell(m, (18.4, 84, 54), (6.4, 15, 10.5), rot(-.30, 0, 0)), 4.)
    d = smin(d, cap(p, (0, 74, 83), (0, 66, 68), 8.5, 9.), 8.); wv = 1.6 * np.sin(y * .20 + z * .10); t = np.clip((z - 70) / 38, 0, 1); dl = np.interp(z, DZ, DL); dw = np.maximum(np.abs(x - wv * .55) - 1.5 - .06 * np.maximum(y - dl, 0), dl - y - 2 * (n2 - .5) * 2.4); dw = np.maximum(dw, np.maximum(y - dl - 34, 60 - z)); d = smin(d, (dw + 1.3 * np.maximum(z - 97, 0)) * .85, 7.) # 垂皮
    i = np.flatnonzero(m[:, 0] * 0 + y < 96); a = m[i]; f = leg_front(a); d[i] = smin(d[i], f, 3.4)
    # 後軀：臀、股二頭、膕繩肌往下收進脛部
    h = ell(m, (17.4, 106, -61), (9.6, 21, 17), rot(-.18, 0, 0)); h = smin(h, ell(m, (18.6, 88, -57), (8.8, 17, 15), rot(-.12, 0, .04)), 4.); h = smin(h, ell(m, (17.2, 86, -69.5), (7.6, 19, 9.), rot(.10, 0, 0)), 3.6); h = smin(h, ell(m, (20.3, 74, -46), (7.4, 8.4, 7.4)), 4.); h = smin(h, leg_hind(m), 4.)
    fl = cap(m, (22, 78, -37), (25.5, 97, -30), 2.4, 3.); h = smin(h, fl, 5.); inn = smax(h, 4.5 - m[:, 0], 3.); d = smin(d, inn, 3.2)
    # 乳房：四個乳區、乳頭
    ub = ell(m, (7.6, 66, -35), (12.4, 20.5, 14.6)); ub = smin(ub, ell(m, (8.0, 65.5, -53), (12.6, 22.5, 15.6)), 2.4); ub = smin(ub, cap(m, (5, 74, -25), (7, 68, -11), 6.8, 3.6), 7.); ub = smin(ub, cap(m, (8.4, 50, -30.5), (9.8, 38.0, -29.0), 2.5, 1.55), 2.2); ub = smin(ub, cap(m, (8.2, 47, -56), (9.4, 35.8, -57.8), 2.4, 1.5), 2.2); ud = ss(4.5, -1.5, ub - d) * ss(-12, -20, z) ; d = smin(d, ub, 2.); 
    # 尾
    T = [J[f'tail{k}'] for k in range(1, 6)] + [np.array(TIP['tail5'], float)]; R = [4.1, 3.1, 2.6, 2.3, 2.1, 1.]; i = np.flatnonzero((z < -70) & (m[:, 0] < 16)); tl = np.full(N, 30., np.float32); ta = np.zeros(N, np.float32)
    if len(i):
        e = np.full(len(i), 30., np.float32); u = e * 0; o = p[i] - np.stack([.9 * np.sin(y[i] * .09), 0 * y[i], 0 * y[i]], -1).astype(np.float32)
        for k in range(5): g = cap(o, T[k], T[k + 1], R[k], R[k + 1]); u = np.where(g < e, k + np.clip(((o - T[k]) @ (T[k + 1] - T[k])) / ((T[k + 1] - T[k]) @ (T[k + 1] - T[k])), 0, 1), u); e = np.minimum(e, g)
        yy = y[i]; an = np.arctan2(o[:, 0], o[:, 2] + 92.3); br = np.interp(yy, [20, 25, 34, 46, 58, 66], [.3, 2.2, 3.7, 3.5, 2.2, 1.2]).astype(np.float32); lk = vn(np.stack([np.cos(an) * 1.6, yy * .07, np.sin(an) * 1.6], -1) + 7); tu = np.where((yy < 66) & (yy > 14), ln(np.stack([o[:, 0], o[:, 2] + 92.3], -1)) - br * (.55 + .9 * lk) , 30.); tu = np.maximum(tu, 17.5 + 13 * vn(np.stack([np.cos(an) * 2.2, 0 * yy, np.sin(an) * 2.2], -1) + 3) - yy); e = smin(e, tu, .8); tl[i] = e; ta[i] = u; d[i] = smin(d[i], e, 2.0 * ss(108, 122, yy) + .25)
    # 頭
    lq = local(p); hd = (lq[:, 2] > -14) & (lq[:, 1] > -34) & (lq[:, 1] < 14) & (z > 88); i = np.flatnonzero(hd); mz = np.zeros(N, np.float32); fr = np.full(N, 30., np.float32); inside = np.full(N, 30., np.float32)
    if len(i):
        q = lq[i]; h, lo, jq, hm, jm = head(q, n1[i], n2[i]); d[i] = smin(d[i] + 14 * ss(10, 20, q[:, 2]) * ss(-33, -23, q[:, 1]), h, 4.2 * ss(24, 8, q[:, 2]) + .1)
    # 起伏與肋骨隱約可見
    d = d + (n1 - .5) * 1.5 * ss(20, 50, y) + (n2 - .5) * .45; rq = z + .30 * (y - 100) + 1.2 * (n1 - .5) * 4; ribm = ss(-24, -10, z) * ss(46, 30, z) * ss(66, 80, y) * ss(124, 110, y); ph = np.abs(((rq / 8.4) % 1) - .5) * 2; d = d + ribm * .75 * (ss(.75, .2, ph) - .5) * (np.abs(tr) < 9)
    # 粗大的頸肩肌束在皮下也看得到
    skin = d.copy(); w, U, dep, deep = wounds(p, n1, n2); near = np.abs(d) < 9; w = np.where(near & (tl > 2.5) & (y > 34), w, 30.)
    if len(i): fr[i] = face_rot(lq[i], n2[i]) + 14 * ss(9.2, 11., np.abs(lq[i][:, 0])) * ss(15.5, 12, lq[i][:, 2])
    raw = ss(.7, -.7, w); rope = ridge(np.stack([U[:, 0], U[:, 1], U[:, 2]], -1) * .27 + n2[:, None] * .5, 2); r2 = ridge(U * .72 + n1[:, None] * 2 + 4, 2); isd = ss(1., -2.5, deep)
    d = d + raw * (np.minimum(dep, 1.6) * ss(0, -3.2, w) * .9 - (rope - .62) * 1.5 * ss(0, -3, w) - (r2 - .6) * .8) - .75 * np.exp(-((w - .9) / 1.1) ** 2) * (.4 + 1.1 * vn(p * .5 + 40)); mat = np.where(w < 0, RAW, mat)
    # 腹側撕裂：挖穿腹壁，露出肋骨
    i = np.flatnonzero((deep < 4) & (tr < 6) & (tr > -16) & (x > 0))
    if len(i):
        hole = np.maximum(deep[i] + 1.8, -tr[i] - 7.5) + (n2[i] - .5) * 1.5; d[i] = smax(d[i], -hole, 1.2); rb = np.sqrt(((((rq[i] / 8.4) % 1) - .5) * 8.4) ** 2 * .9 + (tr[i] + 2.4 + 1.2 * (n2[i] - .5)) ** 2) - 1.55 - .3 * (n2[i] - .5); rb = np.maximum(rb, deep[i] - 3); mat[i] = np.where((hole < .4) & (tr[i] < -3.6), VOID, mat[i]); mat[i] = np.where(rb < d[i] + .05, BONE, mat[i]); d[i] = smin(d[i], rb, .5)
        for a, b, r in (((29.5, 84, 38), (30.5, 73, 33), .5), ((31, 80, 24), (31, 69.5, 20), .42), ((30.8, 77, 15), (31, 69, 14.5), .5)): c = cap(p[i], a, b, r) + (n2[i] - .5) * .6; mat[i] = np.where(c < d[i], RAW, mat[i]); d[i] = smin(d[i], c, .9)
    # 膿瘤
    pus = np.zeros(N, np.float32)
    for c, v, r, k in PUS:
        o = p - c; j = np.flatnonzero((np.abs(o) < r * 2.2).all(-1))
        if not len(j): continue
        o = o[j]; hh = o @ v; l2 = ln(o - hh[:, None] * v) / r; l2 = l2 * (1 + 1.1 * (n2[j] - .5)); b = np.clip(1 - l2 * l2 * .72, 0, 1); bump = r * k * b ** 1.35; d[j] = d[j] - bump * ss(r * 1.6, 0, np.abs(hh)); pus[j] = np.maximum(pus[j], b * ss(r * 1.6, r * .5, np.abs(hh)))
    # 臉
    i = np.flatnonzero(hd & (np.abs(d) < 14) & (lq[:, 2] > 8))
    if len(i):
        q = lq[i]; f = lambda *a: A(*a); hm = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1); jq = unjaw(q); e = d[i]; mt = mat[i]; k = n2[i] - .5; s = q[:, 2]; r = fr[i]
        ra = ss(.8, -.8, r) * ss(44, 38, s); fb = ridge(q * A(.5, .5, .22) + 4 + k[:, None] * .6, 2); e = e + ra * (.55 - (fb - .6) * 1.3) - .35 * np.exp(-((r - .7) / .7) ** 2); mt = np.where((r < 0) & (s < 44), RAW, mt)
        # 眼
        for sd in (1, -1):
            c = EY * A(sd, 1, 1); u = un(A(sd * .86, .16, .30)); o = q - c; a = o @ A(*u); g = o - a[:, None] * A(*u); al = un(A(0, .30, 1) - u * (u @ A(0, .30, 1))); up = np.cross(al, u) * sd; ga, gu = g @ A(*al), g @ A(*np.abs(up) * np.sign(up)); gu = gu * np.sign(up[1]); op = 1.18 if sd > 0 else .72
            eb = ln(o + A(*u) * 1.15) - 2.2; li = np.sqrt((ga / 2.35) ** 2 + ((gu + .12) / (op * (1 + .1 * ga * -.2))) ** 2) - 1; lid = ln(o + A(*u) * 1.0) - 2.95; e = smin(e, lid, .7); hole = np.maximum(li * op, -a - 3.5); e = smax(e, -hole, .22); e = e - .32 * np.exp(-((li * op - .45) / .28) ** 2) * (a > -1.5) - .22 * np.exp(-((li * op - 1.35) / .25) ** 2) * (a > -2); mt = np.where((li * op < .12) & (a > -3) & (ln(o) < 4), RAW, mt); mt = np.where((eb < e) & (ln(o) < 4), EYE, mt); e = np.where(ln(o) < 4.5, np.minimum(e, eb), e)
        # 鼻孔：外側往上捲的逗號形
        z0 = ss(41.5, 45.5, s - .22 * np.abs(q[:, 1] + 3) - .9 * ss(2.5, 0, np.abs(q[:, 0])) + k * 7) * (q[:, 1] > -9.5) * ss(6.8, 5.4, np.abs(q[:, 0]) + ss(47, 43, s) * 1.2); mz[i] = z0; o = hm - f(4.2, -2.4, 50.4); g = o @ rot(0, -.55, -.35); no = np.sqrt((g[:, 0] / 1.75) ** 2 + (g[:, 1] / 1.95) ** 2 + (g[:, 2] / 5.4) ** 2) - 1; g2 = hm - f(5.7, -3.4, 48.6); no = np.minimum(no, np.sqrt((g2[:, 0] / 1.3) ** 2 + (g2[:, 1] / .7) ** 2 + (g2[:, 2] / 2.0) ** 2) - 1); e = e - .5 * np.exp(-((no - .42) / .3) ** 2); e = smax(e, -no * 1.4, .35); mt = np.where(no < -.04, VOID, mt); e = e + .5 * np.exp(-(q[:, 0] / .32) ** 2) * ss(49.5, 52, s) * (q[:, 1] < -1.5)
        # 口：上下唇之間的縫，往後到嘴角
        jv, js, jx = jq[:, 1], jq[:, 2], np.abs(jq[:, 0]); top = -8.0 + .02 * (s - 40); midv = (q[:, 1] + (jv + 8.9 + 8.2)) ; up_ = q[:, 1] + 8.0; dn = -(jv + 8.75); gap = np.maximum(up_ + .0, dn); gap = np.maximum(gap, 37.5 + k * 2 - s); sk0 = skin[i]; cav = np.maximum(gap, 0 * s - 9 + 0 * jx); e = smax(e, -np.maximum(cav, np.where(sk0 < -4.6, 1., -9.)), .30); mt = np.where((gap < .35) & (sk0 < -.5) & (s > 33), np.where(sk0 < -2.6, VOID, GUM), mt); lip = np.abs(gap - .3); e = e - .22 * np.exp(-(lip / .35) ** 2) * (np.abs(sk0) < 1.2) * (s > 32)
        # 下排門牙（牛沒有上門牙）、齒墊
        g = np.random.default_rng(4)
        for a, wd, ht, tl_ in [(a, g.uniform(.62, .78), g.uniform(1.0, 1.75), g.uniform(-.2, .2)) for a in np.linspace(-1.15, 1.15, 8)][0:8]:
            if abs(a - .49) < .05: continue
            c = f(3.3 * np.sin(a), -8.7, 44.6 + 3.4 * np.cos(a)); o = (jq - c) @ rot(0, a, tl_); o = o @ np.array([[np.cos(a), 0, 0], [0, 1, 0], [0, 0, 1]], np.float32) if False else o; t = smax(ell(o, (0, ht * .25, 0), (wd * .92, ht, .34)), o[:, 1] - ht * .72, .15); mt = np.where(t < e, TOOTH, mt); e = np.minimum(e, t)
        tg = ell(jq, (.8, -8.2, 40), (2.5, .9, 7.)); mt = np.where((tg < e) & (gap < .5), GUM, mt); e = np.where(gap < .5, np.minimum(e, tg), e); d[i] = e; mat[i] = mt
    # 蹄
    i = np.flatnonzero(y < 12)
    if len(i): h = np.minimum(hoof(m[i], 17.5, 62.5, 1.13), hoof(m[i], 18.6, -70.5, 1.16)); e = np.where(y[i] < 5.5, np.maximum(d[i], h + .35), d[i]); mat[i] = np.where(h < e, HOOF, mat[i]); d[i] = smin(e, h, .25)
    d = np.maximum(d, -y)
    if fine:
        sm = np.clip(ud + mz, 0, 1); fur = (mat == FUR) * (1 - sm) * (1 - np.clip(pus * 1.6, 0, .85)); hq = hair(p + (np.stack([n2, n1, n2], -1) - .5) * 3.); mt_ = ss(.42, .70, fbm(p * .16 + 50, 3)); h1, h2 = ridge(hq * .85 + n2[:, None] * .7, 2), ridge(hq * 2.3 + 5, 2)
        hk = 1 - .6 * ((z > 92) & (y > 100)); h3 = ridge(hq * 4.6 + 1, 2); d = d - fur * hk * ((h1 - .6) * (.26 + .50 * mt_) + (h2 - .6) * (.20 + .10 * mt_) + (h3 - .6) * .10); d = d + (1 - sm) * (mat == FUR) * (ridge(p * .11 + n1[:, None] * 2) - .6) * .35 * ss(60, 90, np.abs(z) * 0 + y)
        d = d - ud * (.55 * vein(p, n1) + (vn(p * 3.5) - .5) * .05 + (ridge(p * 1.4) - .6) * .05); d = d - mz * (.10 * ss(.08, .30, K_cells(p * 2.0)) + (ridge(p * 1.1) - .6) * .12)
        d = d + (mat == RAW) * ((ridge(U * 1.5 + n2[:, None]) - .6) * -.35 + (n2 - .5) * .3 + (vn(p * 5) - .5) * .06) + (mat == HOOF) * ((np.sin(y * 2.6 + n2 * 5) * .06) + (ridge(p * A(2, .3, 2)) - .6) * .15 + (n2 - .5) * .4) + (mat == BONE) * (n2 - .5) * .25 + (mat == VOID) * (ridge(p * .6) - .6) * .6
        d = d - pus * (mat != RAW) * (ridge(p * .9 + 3) - .6) * .15 + ss(.5, .9, pus) * (vn(p * 3) - .5) * .12
    return d, mat, np.where(fr < 9, np.minimum(np.abs(w), np.abs(fr)), np.abs(w)).astype(np.float32), raw, U, ud, mz, pus, deep
def hair(p, k=.22):
    """順著毛流拉長的座標：軀幹往後下方，四肢往下"""
    y, z = p[:, 1], p[:, 2]; k = ss(66, 50, y)[:, None]; f = A(0, -.55, -.83) * (1 - k) + A(0, -1, -.05) * k; h = (z > 96) & (y > 104); f = np.where(h[:, None], A(0, .55, -.83) * -1, f); f = f / ln(f)[:, None]; a = (p * f).sum(-1, keepdims=True); a = a + (vn(p * .3 + 8)[:, None] - .5) * 9; return (p - a * f) + a * f * k
def vein(p, n1): return ss(.88, .975, ridge(p * .085 + n1[:, None] * 1.2, 2)) + .55 * ss(.90, .98, ridge(p * .19 + 5 + n1[:, None], 2))
def K_cells(q):
    i = np.floor(q); a = np.full(len(q), 9., np.float32); b = a.copy()
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1): c = i + A(x, y, z); h = c.astype(np.int64) + 900; o = np.stack([K.hash3(h), K.hash3(h + [71, 13, 5]), K.hash3(h + [3, 57, 91])], -1); e = ln(c + o - q); b = np.where(e < a, a, np.minimum(b, e)); a = np.minimum(a, e)
    return b - a
def field(p, fine=False): S = p.shape[:-1]; r = body(p.reshape(-1, 3), fine); return tuple(q.reshape(S) for q in r[:3])
def extra(p): return body(p, False)[3:]

# ── 花斑：正值為黑 ──
SPOT = [((26, 112, 15), (16, 24, 20)), ((30, 92, -8), (12, 22, 16)), ((22, 122, -28), (16, 14, 13)), ((22, 112, -82), (12, 17, 12)), ((8, 134, -52), (14, 8, 12)), ((-26, 108, 22), (16, 28, 17)), ((-30, 92, -14), (12, 19, 17)), ((-24, 112, -58), (14, 20, 19)), ((-8, 133, 40), (15, 10, 16)), ((-16, 88, 72), (12, 18, 13)), ((0, 78, 88), (10, 13, 10)), ((-14, 118, 92), (10, 16, 13)), ((14, 128, 98), (9, 13, 10)), ((22, 60, -62), (8, 9, 9)), ((-20, 62, 58), (8, 8, 8))]
def black(p, n):
    e = np.full(len(p), -9., np.float32); a, b = fbm(p * .055 + 71, 3), fbm(p * .16 + 33, 3); h = ridge(hair(p) * 1.5 + 2, 2); q = p + (np.stack([a, b, fbm(p * .07 + 11, 3)], -1) - .5) * A(8, 26, 26)
    for c, r in SPOT: e = np.maximum(e, (1 - ln((q - A(*c)) / A(*r))) * min(r[1], r[2]))
    q = local(p); hd = ss(-2, 3, q[:, 2]) * (p[:, 2] > 92); ax = np.abs(q[:, 0]) + (b - .5) * 5; f = np.minimum(ax - 3.4 - 2.2 * ss(14, 34, q[:, 2]) * ss(38, 24, q[:, 2]), np.minimum(29 + 6 * (a - .5) - q[:, 2], 7 + q[:, 1] * 1.0 + 9)); f = np.where((ax > 9.5) & (q[:, 2] < 14), 5., f); e = np.where(hd > .5, f, e)
    return e + (h - .6) * 4.2 + (b - .5) * 3 # 邊緣毛尖交錯
def paint(p, n, mat, edge, ao):
    parts = [extra(p[i:i + 60000]) for i in range(0, len(p), 60000)] if K.POOL is None else K.POOL.map(extra, [p[i:i + 60000] for i in range(0, len(p), 60000)], 1); raw, U, ud, mz, pus, deep = (np.concatenate(q) for q in zip(*parts)); x, y, z = p.T
    a, b, c = fbm(p * .07 + 1), fbm(p * .35 + 5), fbm(p * 2.2 + 2, 3); n1, n2 = fbm(p * .055 + 3, 3), fbm(p * .24 + 9, 3); hq = hair(p + (np.stack([n2, n1, n2], -1) - .5) * 3.); h1, h2 = ridge(hq * .85 + n2[:, None] * .7, 2), ridge(hq * 2.3 + 5, 2)
    wh = mix(A(.38, .325, .245), A(.235, .183, .122), ss(.36, .66, a)); wh = mix(wh, A(.150, .105, .064), ss(.46, .74, b) * .65); wh = wh * (.62 + .62 * ss(.35, .85, h2) + .18 * (h1 - .6))[:, None]
    bk = mix(A(.021, .018, .018), A(.010, .009, .009), ss(.4, .6, b)); bk = mix(bk, A(.052, .038, .028), ss(.6, .95, h2) * .42 + ss(.56, .78, a) * .22)
    s = mix(wh, bk, ss(-.7, .7, black(p, n))); r = .84 + .08 * c
    # 泥垢：腿、腹下、臀後，結成塊
    lowm = np.clip(ss(56, 14, y) * .9 + ss(76, 58, y) * .45 + ss(-66, -88, z) * ss(120, 80, y) * .35, 0, 1); mud = ss(.42, .62, fbm(p * .16 + 50, 3) * .65 + b * .35 + lowm * .22 - .10) * (.30 + .7 * lowm); s = mix(s, mix(A(.060, .042, .025), A(.125, .092, .058), ss(.35, .7, c)), mud * .85); s = mix(s, A(.040, .028, .019), ss(.62, .3, h1) * .45)
    # 裸皮：乳房、鼻鏡
    pk = mix(A(.330, .165, .135), A(.200, .078, .072), ss(.35, .66, b)); pk = mix(pk, A(.36, .22, .165), ss(.55, .75, a) * .5); vv = vein(p, n1); pk = mix(pk, A(.090, .050, .085), np.clip(vv, 0, 1) * .62); pk = mix(pk, A(.080, .050, .032), ss(.52, .70, fbm(p * .2 + 77)) * .5); s = mix(s, pk, ss(.35, .75, ud + (b - .5) * .5)); r = r - .30 * ud
    ns = mix(A(.150, .078, .066), A(.062, .034, .030), ss(.38, .62, b)); ns = mix(ns, A(.040, .022, .020), ss(.12, .02, K_cells(p * 2.0)) * .6); s = mix(s, ns, ss(.3, .7, mz)); r = r - .48 * mz
    # 傷口周圍：脫毛、發炎的皮膚
    ed = edge; bald = ss(5.5, .8, ed + (b - .5) * 7) * (mat == FUR); sc = mix(A(.215, .115, .088), A(.120, .040, .036), ss(.35, .62, b)); s = mix(s, sc, bald * .85); s = mix(s, A(.085, .016, .014), ss(1.5, .1, ed) * (mat == FUR) * .85); r = r - .18 * bald
    pc = mix(A(.190, .070, .058), A(.088, .024, .030), ss(.36, .60, b)); pc = mix(pc, A(.330, .215, .110), ss(.72, .97, pus) * ss(.46, .64, c + .1) * ss(.40, .55, a)); pc = mix(pc, A(.085, .018, .026), ss(.86, .97, ridge(p * .5 + 9, 2)) * .55); k = ss(.10, .42, pus); s = mix(s, pc, k * .92); r = r - .36 * k
    # 肌肉
    f1, f2 = ridge(U * .27 + n2[:, None] * .5, 2), ridge(U * 1.5 + n2[:, None]); mu = mix(A(.118, .020, .020), A(.034, .008, .010), ss(.68, .42, f1)); mu = mix(mu, A(.165, .056, .044), ss(.62, .92, f2) * .55); mu = mix(mu, A(.270, .185, .125), ss(.56, .72, fbm(p * .3 + 21, 3)) * ss(.55, .8, f2) * .62); mu = mix(mu, A(.022, .007, .008), ss(.50, .68, fbm(p * .13 + 61)) * .7); mu = mix(mu, A(.105, .050, .022), ss(.55, .70, fbm(p * .2 + 41)) * .45); mu = mix(mu, A(.300, .165, .115), ss(1.6, .2, ed) * ss(.45, .6, c) * .6)
    bo = mix(A(.34, .26, .165), A(.150, .055, .036), ss(.40, .66, b)); vo = mix(A(.030, .006, .007), A(.070, .012, .012), ss(.5, .8, c)); ho = mix(A(.090, .066, .044), A(.030, .022, .016), ss(.35, .65, fbm(p * A(.6, .15, .6) + 3))); ho = mix(ho, A(.125, .094, .062), ss(.5, .72, c) * .5); th = mix(A(.36, .28, .14), A(.13, .075, .032), ss(.4, .65, b)); gm = mix(A(.120, .038, .036), A(.045, .016, .018), ss(.4, .62, b))
    q = local(p); o = q - EY * np.stack([np.sign(q[:, 0]), 1 + 0 * x, 1 + 0 * x], -1).astype(np.float32); o[:, 0] *= np.sign(q[:, 0]); u = A(*un(A(.86, .16, .30))); o = o + u * 1.15; o = o / (ln(o)[:, None] + 1e-6); t = np.arccos(np.clip(o @ u, -1, 1)); ga = o @ A(*un(A(0, .3, 1) - u * (u @ A(0, .3, 1)))); gb = np.sqrt(np.maximum(np.sin(t) ** 2 - ga ** 2, 0))
    ey = mix(A(.38, .30, .17), A(.24, .035, .024), np.clip(ss(.80, .95, ridge(o * 2.6 + 2)) * .8 + ss(.75, 1.15, t) * .6, 0, 1)); ey = mix(ey, mix(A(.42, .27, .055), A(.25, .125, .022), vn(o * A(9, 9, 9))), ss(.66, .60, t)); ey = mix(ey, A(.11, .06, .018), np.exp(-((t - .62) / .05) ** 2) * .8); ey = mix(ey, A(.34, .29, .17), ss(.60, .1, t) * .35); ey = mix(ey, A(.028, .022, .016), ss(1.05, .85, np.sqrt((ga / .30) ** 2 + (gb / .17) ** 2)) * .82)
    for i, col, ro in ((RAW, mu, .40), (BONE, bo, .55), (VOID, vo, .42), (HOOF, ho, .70), (TOOTH, th, .42), (GUM, gm, .34), (EYE, ey, .12)): k = mat == i; s = np.where(k[:, None], col, s); r = np.where(k, ro + .12 * (c - .5), r)
    # 大腿與乳房之間的縫：腿一動就會拉開，塗成沾血的暗色而不是發亮的皮
    nx = n[:, 0] * np.sign(x); cv = np.maximum(np.maximum(ss(.70, .42, ao), ss(-.15, -.55, nx) * (ud < .4)), ss(.35, .75, nx) * ss(13, 16, np.abs(x)) * ss(50, 60, y) * (ud > .4)) * ss(86, 78, y) * ss(38, 46, y) * ss(-18, -26, z) * ss(-78, -70, z) * ss(6, 9, np.abs(x)); s = mix(s, mix(A(.085, .026, .021), A(.040, .013, .012), ss(.4, .6, b)), cv * .9); r = r + (.88 - r) * cv
    # 血從頸、眼、腹側往下淌
    run = ss(.52, .68, vn(np.stack([x * .55 + b * 2, y * .045, z * .55 + a * 2], -1)) * .75 + c * .28); dr = np.maximum(ss(75, 60, y) * ss(36, 50, y) * ss(9, 16, np.abs(z - 27)) * 0, ss(78, 68, y) * ss(48, 62, y) * ss(24, 14, np.abs(z - 27)) * (x > 6)); dr = np.maximum(dr, ss(84, 60, y) * ss(16, 40, y) * ss(16, 9, np.abs(z - 60)) * (x > 4)); dr = np.maximum(dr, ss(70, 50, y) * ss(10, 30, y) * ss(17, 10, np.abs(z + 72)) * (x > 4) * .9); mo = ss(26, 36, q[:, 2]) * ss(-5, -8, q[:, 1]) * (z > 100); dr = np.maximum(dr, mo * .9); s = mix(s, A(.075, .012, .010), run * dr * .85 * (mat == FUR)); r = r - .22 * run * dr
    return s * (.80 + .40 * c)[:, None] * (.20 + .80 * ao)[:, None], np.clip(r + (.96 - r) * ss(.42, .10, ao), .08, 1)

# ── 綁定 ──
def weights(P):
    W = np.zeros((len(P), len(ID))); x, y, z = P.T; m = np.stack([np.abs(x), y, z], -1); s = ss(-2.5, 2.5, x)
    def put(b, w):
        if b.endswith('L'): W[:, ID[b]] += w * s; W[:, ID[b[:-1] + 'R']] += w * (1 - s)
        else: W[:, ID[b]] += w
    M = m.astype(np.float32); lf = np.concatenate([leg_front(M[i:i + 60000]) for i in range(0, len(P), 60000)]); lh = np.concatenate([leg_hind(M[i:i + 60000]) for i in range(0, len(P), 60000)]); rest = np.ones(len(P)); lf = np.where((y < 22) & (z > 0), -1., lf); lh = np.where((y < 22) & (z < 0), -1., lh)
    # 尾
    T = [J[f'tail{k}'] for k in range(1, 6)] + [np.array(TIP['tail5'], float)]; e = np.full(len(P), 99.); u = e * 0
    for k in range(5): g = cap(P, T[k], T[k + 1], 0.); v = T[k + 1] - T[k]; j = g < e; u = np.where(j, k + np.clip(((P - T[k]) @ v) / (v @ v), 0, 1), u); e = np.minimum(e, g)
    tw = ss(7, 4.2, e) * ss(-82, -88, z) * (m[:, 0] < 9); tw = np.where((y < 66) & (z < -84) & (m[:, 0] < 9.5), 1., tw)
    for k in range(5): put(f'tail{k + 1}', tw * np.clip(1 - np.abs(u - k - .5) if 0 < k < 4 else np.where((u < .5) if k == 0 else (u > 4.5), 1, 1 - np.abs(u - k - .5)), 0, 1))
    rest = rest - tw
    # 前腿：肘以下歸前臂，肩胛與上臂跟著 clav 滑動
    fw = ss(3.2, .6, lf) * ss(77, 66, y + .25 * (z - 56)) * (z > 20) * rest; k1 = ss(46, 37.5, y); k2 = ss(17, 10.5, y); put('armL', fw * (1 - k1)); put('foreL', fw * k1 * (1 - k2)); put('handL', fw * k2); rest = rest - fw
    cw = .85 * ss(6, 13.5, m[:, 0]) * ss(34, 46, z + (y - 90) * -.12) * ss(88, 74, z) * ss(130, 108, y) * rest * ss(60, 68, y); put('clavL', cw); rest = rest - cw
    # 後腿：臀部上緣到股骨漸進
    hy = 100 + .55 * (z + 61); hw = ss(16, -13, y - hy) * ss(5.5, 11.5, m[:, 0] + ss(80, 66, y) * 3) * ss(-20, -42, z); hw = np.maximum(hw, ss(3, .5, lh) * ss(76, 66, y) * (z < -20)) * rest; ud = np.concatenate([body(P[i:i + 60000])[5] for i in range(0, len(P), 60000)]); hw = hw * (1 - ss(.3, .8, ud))
    kn = ss(14, -11, (y - 73) - .75 * (z + 46)); hk = ss(7, -7, (y - 46.5) - .25 * (z + 76)); an = ss(17.5, 10.5, y); put('thighL', hw * (1 - kn)); put('shinL', hw * kn * (1 - hk)); put('footL', hw * kn * hk * (1 - an)); put('toeL', hw * kn * hk * an); rest = rest - hw
    # 頭、頸、下顎
    q = local(P.astype(np.float32)); h = ss(-7, 3, q[:, 2] + .30 * (q[:, 1] + 6)) * (z > 84) * ss(-37, -27, q[:, 1]); jq = unjaw(q); low = ss(-8.1 - .0, -9.2, q[:, 1] + .0 * q[:, 2]) ; fr = ss(36.5, 39.5, q[:, 2]); lowf = (-(q[:, 1] + 8.0) > (jq[:, 1] + 8.75)).astype(float); jw = h * (fr * lowf + (1 - fr) * ss(-9, -16, q[:, 1]) * ss(8, 20, q[:, 2]) * .9); put('jaw', rest * jw); put('head', rest * (h - jw)); rest = rest * (1 - h)
    t = (P - N0) @ NA.astype(float); nw = ss(2, 32, t) * ss(62, 82, z) * ss(76, 104, y) * ss(-39, -17, (P - N0) @ NB.astype(float)); put('neck', rest * nw); rest = rest * (1 - nw)
    g = [ss(c - 11, c + 11, z) for c in (-34, -4, 27)]; put('hips', rest * (1 - g[0])); put('spine1', rest * g[0] * (1 - g[1])); put('spine2', rest * g[1] * (1 - g[2])); put('chest', rest * g[2]); return W / W.sum(1, keepdims=True), jw
def smooth(P, W, F, hold):
    from scipy.sparse import coo_matrix
    i = np.r_[F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]]; j = np.r_[F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]]; M = coo_matrix((np.ones(len(i)), (i, j)), (len(P),) * 2).tocsr(); M.data[:] = 1; M = M.multiply(1 / np.asarray(M.sum(1))).tocsr(); k = (.6 * hold)[:, None]
    for _ in range(10): W = W * (1 - k) + (M @ W) * k
    return W / W.sum(1, keepdims=True)
def dense(P):
    """頭部多分一些面與貼圖，四肢末端次之"""
    c = np.array([0, 134, 124.]); r = ln(P - c); Q = P + (P - c) * (1.15 * 26 * np.tanh(r / 26) / (r + 1e-6))[:, None]; f = ss(60, 20, P[:, 1])[:, None]; ec = world(*EY); eo = P * A(1, 1, 1) - np.where(P[:, :1] < 0, ec * A(-1, 1, 1), ec); er = ln(eo); Q = Q + eo * (1.6 * 4.5 * np.exp(-(er / 9) ** 2) / (er + 2.))[:, None]; b = np.stack([np.sign(P[:, 0]) * 17.5, 0 * r, np.where(P[:, 2] > 0, 62.5, -71)], 1); return Q + (P - b) * A(1, 0, 1) * f * .30 * (np.abs(P[:, 0]) > 7)[:, None]
def rest_json():
    kids = dict(hips='spine1', spine1='spine2', spine2='chest', chest='neck', neck='head', clavL='armL', armL='foreL', foreL='handL', twistL='handL', thighL='shinL', shinL='footL', footL='toeL', **{f'tail{i}': f'tail{i + 1}' for i in range(1, 5)}); R, T = [], []
    EYW = world(*EY).astype(float)
    for b in names:
        l = b[:-1] + 'L' if b.endswith('R') else b; s = A(-1, 1, 1) if b.endswith('R') else A(1, 1, 1); p = J.get(l); e = TIP.get(l)
        if l.startswith('eye'): p = e = EYW
        elif p is None: p, e = np.array([17.6, 7, 66.]), np.array(TIP['handL'], float) # 用不到的指骨：放在蹄上
        elif e is None: e = J[kids[l]]
        R.append([round(float(v) / 100, 5) for v in p * s]); T.append([round(float(v) / 100, 5) for v in np.asarray(e, float) * s])
    return R, T
def main(size, rebind=False):
    f = f'{CACHE}/cow.npz'
    if not rebind:
        P, F = X.mesh((-36, -1.5, -102), (36, 166, 152), .8 if size > 1024 else 1., 24000, dense, True); v, F, U = K.unwrap(dense(P), F, size); P = P[v]; N = K.normal(P.astype(np.float32), .35, False); back = (np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * N[F].sum(1)).sum(1) < 0; print('頂點', len(P), '反面', back.sum(), flush=True); np.savez(f, P=P, N=N, U=U, F=F)
        for im, s, q in zip(K.textures(P, F, U, N, size, .10), 'anr', (92, 90, 86)): im.save(f'{ROOT}/tools/tex/cow_{s}.webp', quality=q, method=6)
    q = np.load(f); P, N, U, F = (q[k] for k in 'PNUF'); W, jw = weights(P); _, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True); inv = inv.ravel(); first = np.zeros(inv.max() + 1, int); first[inv] = np.arange(len(P)); hq = local(P.astype(np.float32)); hold = (1 - ss(24, 32, hq[:, 2]) * (P[:, 2] > 100)) * ss(8, 16, P[:, 1]); W = smooth(P[first], W[first], inv[F], hold[first])[inv]; out = b''
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    b, w = X.quant(W); x = P / 100; lo, hi = x.min(0), x.max(0); print('範圍', lo.round(3), hi.round(3)); part = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8)), uv=put(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16)))
    R, T = rest_json(); json.dump(dict(height=1.62, rest=R, tip=T, parts=dict(skin=part)), open(f'{ROOT}/src/assets/ext/cow.json', 'w')); open(f'{ROOT}/src/assets/ext/cow.bin', 'wb').write(out); print('完成 cow', len(P), len(F), '眼', R[ID['eyeL']])
AO = ((1.2, .25), (3.5, .35), (9., .40))
VIEWS = dict(body=[((0, 82, 28), 88, 90, 0), ((0, 82, 28), 88, 0, 0), ((0, 82, 28), 88, -90, 0), ((0, 82, 28), 88, 180, 0)], left=[((0, 82, 28), 88, 45, 5), ((0, 100, 62), 42, 90, 0)], head=[((0, 132, 124), 27, a, b) for a, b in ((0, 0), (48, 0), (90, 0), (-60, 0))], legs=[((17, 34, 60), 40, 60, 0), ((17, 40, -66), 46, 90, 0), ((0, 60, -60), 62, 150, 0)], rear=[((0, 85, -60), 62, 125, 0), ((0, 78, 25), 30, 90, 0)])
def render(out, views, H=520, h=.09):
    ims = []
    for c, half, yaw, pit in views:
        W = int(H * (1.42 if abs(yaw) == 90 and half > 80 else .86)); Q = rot(-np.radians(pit), np.radians(yaw), 0); X_, Y_ = np.meshgrid(((np.arange(W) + .5) / W * 2 - 1) * half * W / H, (1 - (np.arange(H) + .5) / H * 2) * half); o = (np.stack([X_, Y_, 0 * X_ + 170], -1).reshape(-1, 3) @ Q.T + A(*c)).astype(np.float32); v = (A(0, 0, -1) @ Q.T).astype(np.float32); t = np.zeros(len(o), np.float32); live = np.arange(len(o)); hit = np.zeros(len(o), bool)
        for _ in range(64):
            d = K.dist(o[live] + v * t[live, None]); t[live] += np.clip(d * .7, -2, 14); ok = np.abs(d) < half * .0016; hit[live[ok]] = True; live = live[~ok & (t[live] < 340)]
            if not len(live): break
        p = o[hit] + v * t[hit, None]; n, col, r = K.look(p, h); im = np.full((len(o), 3), .045, np.float32); L = 0
        for l, k in (((.5, .75, .7), A(1.9, 1.8, 1.6)), ((-.8, .2, .5), A(.6, .7, .9))): l = A(*l) / np.linalg.norm(l) @ Q.T; w = l - v; w = w / np.linalg.norm(w); L = L + k * np.clip(n @ l, 0, 1)[:, None] * (col * 1.7 + .10 * (1 - r)[:, None] * (np.clip(n @ w, 0, 1) ** 24)[:, None] * 3)
        im[hit] = L + col * .45; ims.append((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8).reshape(H, W, 3))
    Image.fromarray(np.concatenate(ims, 1)).save(out)
if __name__ == '__main__':
    import multiprocessing as mp
    K.field, K.paint = field, paint; K.look.__defaults__ = (AO,); seed_pus(); K.POOL = mp.get_context('fork').Pool(2)
    if sys.argv[1:2] == ['--preview']: k = (sys.argv[3:] or ['body'])[0]; render(sys.argv[2], VIEWS[k], h={'head': .06}.get(k, .10))
    else: main(int(sys.argv[1]) if sys.argv[1:] and sys.argv[1].isdigit() else 2048, '--bind' in sys.argv)
