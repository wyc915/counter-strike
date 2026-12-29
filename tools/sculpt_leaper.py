"""雕塑跳躍者的殭屍頭，換掉原稿長角的頭 → 改寫 src/assets/ext/leaper.bin/.json，輸出 tools/tex/leaper_h{a,n,r}.webp

用法：python3 tools/sculpt_leaper.py <原稿解開後的網格>（只看造型：--preview <圖檔>）；之後依序執行 node tools/pack_ext.mjs leaper、node tools/bake_maps.mjs leaper
<原稿解開後的網格> 為 tools/import_monsters.py 產生的 leaper.bin 與 leaper.json 所在目錄；雕塑函式與 tools/sculpt_crawler.py、sculpt_axeman.py 共用。
單位為公分，頭部座標原點為綁定座標 (0, 1.80, .20) m，放大 1.15 倍。
"""
import json, os, sys
import numpy as np
from scipy.spatial import cKDTree
import sculpt_axeman as X
import sculpt_crawler as K
from sculpt_crawler import A, ROOT, ball, cap, ell, fbm, ln, ridge, rot, smax, smin, ss, vn
SK, BONE, TOOTH, GUM, RAW, EYE, VOID = range(7); SCALE, O = 1.15, np.array([0, 1.80, .20]); rng = np.random.default_rng(23)
UPY, LOY = -1.15, -4.35
def row(n, lost, w, h, fang):
    a = np.linspace(-1.95, 1.95, n); return [(x, w * rng.uniform(.8, 1.12), h * rng.uniform(.75, 1.15) * (1.55 if i in fang else 1), rng.uniform(-.20, .20), rng.uniform(-.12, .16)) for i, x in enumerate(a) if i not in lost]
UP, LOW = row(19, {4, 11}, .37, 1.15, {6, 12, 13}), row(18, {7, 14}, .34, 1.10, {5, 12})
arch = lambda a, up: A((3.35 if up else 3.05) * np.sin(a), UPY if up else LOY, 3.1 + (4.05 if up else 3.7) * np.cos(a))
def mouth_parts(p):
    d = np.full(p.shape[:-1], 9., np.float32); g = d.copy()
    for S, up in ((UP, True), (LOW, False)):
        s = -1 if up else 1
        for a, w, h, tilt, out in S:
            q = (p - arch(a, up) - A(np.sin(a), 0, np.cos(a)) * out) @ rot(0, a, tilt); y = q[..., 1] * s; t = np.clip(y / h, 0, 1); r = w * (1 - .88 * t ** 1.5); e = np.maximum((np.sqrt((q[..., 0] / r) ** 2 + ((q[..., 2] + .12 * t * t) / (r * .72)) ** 2) - 1) * r * .72, np.maximum(y - h, -y - .5)); d = np.minimum(d, e)
        v = np.linspace(-2.05, 2.05, 15)
        for a, b in zip(v, v[1:]): g = smin(g, cap(p, arch(a, up) - A(0, s * .45, 0), arch(b, up) - A(0, s * .45, 0), .62), .25)
    return d, g
def field(p, fine=False):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); n1, n2 = fbm(p * .5 + 13), fbm(p * 1.6 + 29)
    # 狹長的頭顱、突出的眉骨與顴骨、前伸的下顎
    d = ell(p, (0, 6.9, -3.2), (6.1, 6.7, 8.8)); d = smin(d, ell(p, (0, 6.3, 1.6), (5.3, 4.9, 4.9)), 2.); d = smin(d, ell(p, (0, 1.2, 2.6), (4.5, 4.6, 4.8)), 1.8); d = smin(d, ell(p, (0, -.2, 4.2), (3.5, 1.7, 3.9)), 1.)
    d = smin(d, cap(m, (.7, 4.95, 7.0), (4.8, 6.2, 4.5), 1.05, .9), .7); d = smin(d, cap(m, (2.6, 2.1, 6.3), (5.5, 2.4, 2.4), .85, .8), .8); d = smin(d, cap(m, (5.5, 2.4, 2.4), (5.9, 3., -2.), .8, .7), .8); d = smin(d, cap(p, (0, 5.2, 6.7), (0, 3.2, 7.6), .62, .7), .7)
    d = smin(d, cap(m, (5.0, .8, -1.6), (4.6, -4.6, .4), 1.05, 1.0), 1.4); d = smin(d, cap(m, (4.6, -4.6, .4), (1.5, -6.7, 6.0), .95, 1.2), 1.2); d = smin(d, ell(p, (0, -6.7, 6.2), (2.1, 1.35, 1.6)), .9); d = smin(d, ell(p, (0, -5.7, 2.4), (3.7, 1.3, 4.4)), .9)
    nk = cap(p, (0, -14, -10.5), (0, -1.5, -5.4), 7.7, 5.6) + .22 * np.sin(np.arctan2(x, z + 7) * 9 + n1 * 5); nk = smin(nk, cap(m, (5.2, 1.2, -3.8), (2.6, -10.5, -4.0), .95, .8), .8); nk = smin(nk, cap(p, (0, -5.6, .4), (0, -12, -3.4), 1.5, 1.3) - .12 * np.cos(y * 5), .7); d = smin(d, nk, 1.4)
    d = smax(d, -ell(m, (7.0, 6.0, 1.8), (1.9, 2.4, 3.0)), 1.4); d = smax(d, -ell(m, (3.0, 3.9, 7.0), (2.0, 1.35, 3.0), rot(0, 0, .24)), .5)
    E = rot(0, -.4, -.12); ear = smax(ell(m, (6.4, 2.9, -2.6), (.6, 1.9, 1.4), E), -ell(m, (7., 3.1, -2.2), (.6, 1.2, .8), E), .25); ear = smax(ear, y - np.where(x > 0, 3.0, 4.2) - (n2 - .5) * 2, .2); d = smin(d, ear, .4)
    d += (n1 - .5) * .7 + (n2 - .5) * .2; skin = d.copy(); mat = np.zeros(d.shape, np.int8); edge = np.full(d.shape, 9., np.float32)
    # 頭皮裂傷露骨、右臉剝落
    for c, r, i, dp in (((2.6, 11.2, 2.4), (1.5, 2.6, 4.2), BONE, .22), ((-4.9, 1.2, 3.8), (1.8, 2.6, 2.9), RAW, .28), ((3.2, -8.5, -3.5), (2.4, 2.6, 3.), RAW, .30), ((-3.2, 9.4, -7.5), (3., 2.4, 3.4), RAW, .22)): w = ln((p - A(*c)) / A(*r)) - 1 + (n2 - .5) * .9 + (n1 - .5) * .7; d = d + dp * ss(.03, -.06, w) - .10 * np.exp(-((w - .10) / .07) ** 2); mat = np.where(w < 0, i, mat); edge = np.minimum(edge, np.abs(w))
    # 爛掉的鼻子
    k = ell(m, (.62, 2.5, 7.9), (.42, 1.15, 1.7), rot(.25, 0, -.28)) + (n2 - .5) * .3; d = smax(d, -k, .15); mat = np.where(k < .08, VOID, mat); edge = np.minimum(edge, np.abs(k))
    # 嘴：嘴唇爛光，兩側撕裂到耳前
    mid = -2.75 + .055 * x * x * (np.abs(x) < 6.5) + (n1 - .5) * .7; half = 1.75 - .036 * x * x + (n2 - .5) * .9; o = np.maximum(np.abs(y - mid) - np.maximum(half, .30), np.maximum(np.abs(x) - 5.9, -z - .3)); inner = smax(ell(p, (0, -2.7, 2.6), (4.35, 2.5, 5.3)), np.abs(y + 2.7) - 2.1, .3); hollow = np.minimum(np.maximum(o, -(skin + 1.5)), inner)
    lip = np.abs(o); d = d - .20 * np.exp(-((o - .28) / .22) ** 2) * (np.abs(skin) < 1.2); d = smax(d, -hollow, .18); mat = np.where((hollow < .12) & (skin < -.45), np.where(skin < -1.9, VOID, RAW), np.where((o < .24) & (z > -.3) & (np.abs(x) < 6.2), RAW, mat)); edge = np.minimum(edge, np.where(z > -.5, np.abs(o - .24), 9.))
    t, g = mouth_parts(p); tg = ell(p, (.3, -4.2, 3.0), (1.9, .75, 3.6), rot(-.10, 0, .05)); g = np.minimum(g, tg)
    for a, b, r in (((4.75, -1.0, 2.3), (4.7, -4.0, 2.0), .20), ((4.35, -.9, 3.4), (4.45, -4.2, 3.0), .13), ((-4.75, -1.0, 1.9), (-4.65, -4.1, 1.8), .24), ((-4.3, -.9, 3.5), (-4.5, -4.0, 2.7), .12)): s_ = cap(p, a, b, r) - .22 * ss(.8, 1.7, np.abs(y + 2.5)); mat = np.where(s_ < d, RAW, mat); d = smin(d, s_, .2)
    mat = np.where(g < d, GUM, mat); d = smin(d, g, .12); mat = np.where(t < d, TOOTH, mat); d = np.minimum(d, t)
    e = np.minimum(ball(p, (3.0, 3.85, 3.55), 1.12), ball(p, (-3.0, 3.85, 3.35), 1.12)); lid = ell(m, (3.0, 3.85, 4.9), (1.45, .74, 2.3), rot(0, 0, .26)) + (n2 - .5) * .3; d = smax(d, -lid, .15); mat = np.where(lid < .10, RAW, mat); mat = np.where(e < d, EYE, mat); d = np.minimum(d, e)
    if not fine: return d, mat, edge
    sk = (mat == SK) * ss(0, .3, edge); br = ss(6, 7, y) * ss(11, 8.5, y) * ss(0, 4, z); q = n1[..., None] * 1.8
    d += sk * (br * .10 * np.sin(y * 4.6 + n1 * 8 + np.abs(x) * .5) + .13 * ss(.84, .95, ridge(p * .75 + q)) + .14 * (ridge(np.stack([x * 1.5, y * .55, z * 1.5], -1) + q) - .62) * ss(4, 0, y) + (ridge(p * 3.4) - .6) * .07 + (fbm(p * 11, 2) - .5) * .05); r = ln((m - A(3.05, 4.05, 6)) * A(1, 1.3, .6)); d += sk * .09 * np.sin(r * 7 + n2 * 5) * ss(1.7, 2.1, r) * ss(4., 2.5, r)
    u = np.abs(y - mid); d += (mat == RAW) * (.24 * (ridge(np.stack([x * 1.3 + z, y * .45, z * 2.6], -1) * 1.5) - .6) + (n2 - .5) * .12) + (mat == BONE) * (.10 * ss(.88, .96, ridge(p * 1.1)) + (vn(p * 8) - .5) * .04) + (mat == TOOTH) * ((ridge(p * A(5, .7, 5)) - .6) * .05) + (mat == GUM) * (ridge(p * 3) - .6) * .10
    fo = np.abs(m[..., 0] - (2.2 + (2.2 - y) * .55)); d += sk * .20 * np.exp(-(fo / .22) ** 2) * ss(2.6, 1.8, y) * ss(-1.6, -.4, y) * ss(3, 5, z); return d, mat, edge
mix = lambda a, b, t: a + (b - a) * t[..., None]
def paint(p, n, mat, edge, ao):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; m = np.stack([np.abs(x), y, z], -1); a, b, c = fbm(p * .45 + 1), fbm(p * 1.5 + 5), fbm(p * 7 + 2, 3)
    s = mix(A(.215, .195, .150), A(.115, .108, .085), ss(.38, .60, a)); s = mix(s, A(.150, .060, .048), ss(.54, .70, fbm(p * .6 + 31)) * .75); s = mix(s, A(.070, .060, .042), ss(.5, .7, b) * .6); s = mix(s, A(.070, .055, .078), ss(.86, .95, ridge(p * .9 + a[..., None] * 1.6)) * .7)
    s = mix(s, A(.030, .012, .011), ss(3.4, 1.7, ln((m - A(3.05, 4.05, 6)) * A(1, 1.2, .8))) * .9); s = mix(s, A(.062, .046, .032), ss(8, 11, y + (b - .5) * 4) * .55); s = mix(s, A(.095, .022, .016), ss(1.6, .2, edge) * ss(.35, .6, b) * .8)
    bn = mix(mix(A(.24, .19, .11), A(.095, .058, .03), ss(.35, .6, b)), A(.035, .018, .012), ss(.80, .95, ridge(p * 1.3)) * .8); rw = mix(A(.125, .020, .015), A(.036, .008, .007), ss(.35, .65, b)); rw = mix(rw, A(.20, .09, .055), ss(.80, .94, ridge(np.stack([x * 2 + z, y * .7, z * 4], -1))) * .35)
    t = np.where(y > -2.75, UPY - y, y - LOY); th = mix(A(.36, .29, .155), A(.13, .078, .038), np.clip(ss(.55, 0, t) + ss(.52, .72, b) * .7, 0, 1)); th = mix(th, A(.10, .014, .010), ss(.55, .7, fbm(p * 2.2 + 3)) * .7); gm = mix(A(.105, .026, .025), A(.036, .011, .011), ss(.4, .6, b))
    q = m - A(3.0, 3.85, 3.45); q = q / (ln(q)[..., None] + 1e-6); r0 = ln(q[..., :2]); ey = mix(A(.120, .090, .050), A(.075, .014, .010), np.maximum(ss(.70, .92, ridge(q * 3 + 2)), ss(.55, .95, r0) * .8)); ey = mix(ey, A(.155, .150, .100), ss(.44, .30, r0)); ey = mix(ey, A(.010, .008, .007), ss(.15, .10, r0))
    o, r = s, .68 + .16 * c
    for i, col, ro in ((BONE, bn, .62), (RAW, rw, .42), (TOOTH, th, .36), (GUM, gm, .34), (EYE, ey, .22), (VOID, rw * .10, .8)): k = (mat == i)[..., None]; o = np.where(k, col, o); r = np.where(k[..., 0], ro + .1 * c, r)
    dr = ss(.48, .60, vn(np.stack([x * 1.7 + b * 1.4, y * .2, z * 1.7], -1)) * .7 + c * .35) * ss(-3.8, -5.0, y) * ss(-13, -7, y) * ss(-2, 3, z); o = mix(o, A(.058, .009, .007), dr * .9 * (mat == SK)); return o * (.72 + .56 * c)[..., None] * (.20 + .80 * ao)[..., None], r - .2 * dr
K.field, K.paint = field, paint
def dense(P): return P * (1 + .7 * ss(0, 4, P[:, 2]) * ss(8, 5, P[:, 1]) * ss(-9, -6, P[:, 1]))[:, None]
def main(src):
    I = json.load(open(src + '/leaper.json')); raw = open(src + '/leaper.bin', 'rb').read(); q = I['parts']['skin']; get = lambda k, t: np.frombuffer(raw, t, q[k][1], q[k][0]); P0 = get('pos', np.uint16).reshape(-1, 3); V = P0 / 65535 * (np.array(q['hi']) - q['lo']) + q['lo']; F0 = get('index', np.uint16).reshape(-1, 3).astype(int); B0, W0 = get('bone', np.uint8).reshape(-1, 4), get('weight', np.uint8).reshape(-1, 4)
    ids = [X.ID[b] for b in ('head', 'jaw', 'eyeL', 'eyeR')]; on = (W0 * np.isin(B0, ids)).sum(1) / 255.; c = V[F0].mean(1); gone = (on[F0].max(1) > .5) | (c[:, 1] > 1.765) & (np.abs(c[:, 0]) < .16) | (c[:, 1] > 1.72) & (c[:, 2] > .16) & (np.abs(c[:, 0]) < .13); rim = np.intersect1d(F0[gone], F0[~gone]); F0 = F0[~gone]; k, F0 = np.unique(F0, return_inverse=True); F0 = F0.reshape(-1, 3); print('身體', len(k), len(F0), '移除', gone.sum(), flush=True)
    P, F = X.mesh((-9, -14.5, -19), (9, 15, 10), .26, 9000, dense); v, F, uv = K.unwrap(dense(P), F, 1024); P = P[v]; N = K.normal(P.astype(np.float32), .10, False)
    # 身體的切口收進新脖子的表面底下，看不到邊緣
    L = ((V - O) * 100 / SCALE).astype(np.float32); t = ss(5.5, 1., cKDTree(L[rim]).query(L)[0])
    for _ in range(4): i = np.flatnonzero(t > 0); L[i] -= K.normal(L[i], .4, False) * (np.clip(K.dist(L[i]) + .55, 0, 4) * t[i] * .8)[:, None]
    V = np.where(t[:, None] > 0, L * SCALE / 100 + O, V)
    for im, s, u in zip(K.textures(P, F, uv, N, 1024), 'anr', (92, 92, 88)): im.save(f'{ROOT}/tools/tex/leaper_h{s}.webp', quality=u, method=6)
    h = np.round(ss(-11, -4, P[:, 1] + ss(-6, 0, P[:, 2]) * 5) * 255).astype(int); ch = np.round(ss(-8.5, -13, P[:, 1]) * 150).astype(int) * (h < 100); W = np.stack([h, 255 - h - ch, ch, 0 * h], 1).astype(np.uint8); B = np.tile(np.array([X.ID['head'], X.ID['neck'], X.ID['chest'], 0], np.uint8), (len(P), 1)); parts, out = {}, b''
    def put(a):
        nonlocal out
        out += b'\0' * (-len(out) % 4); at = len(out); out += a.tobytes(); return [at, a.size]
    for name, x, n, t, b, w, f in (('skin', V[k], get('nrm', np.int8).reshape(-1, 4)[k], get('uv', np.uint16).reshape(-1, 2)[k], B0[k], W0[k], F0), ('head', P * SCALE / 100 + O, np.c_[np.round(N * 127), np.zeros(len(P))].astype(np.int8), np.round(uv * 65535).astype(np.uint16), B, W, F)):
        lo, hi = x.min(0), x.max(0); parts[name] = dict(lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], pos=put(np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)), nrm=put(n), uv=put(t), bone=put(b), weight=put(w), index=put(f.astype(np.uint16)))
    for u in ('raw', 'pack'): I.pop(u, None)
    I['parts'] = parts; open(ROOT + '/src/assets/ext/leaper.bin', 'wb').write(out); json.dump(I, open(ROOT + '/src/assets/ext/leaper.json', 'w'))
if __name__ == '__main__': X.render(sys.argv[2], [((0, 2, 0), 14, 0, 0), ((0, 2, 0), 14, 40, 5), ((0, 2, 0), 14, -90, 0)], h=.035) if sys.argv[1] == '--preview' else main(sys.argv[1])
