"""雕塑工人的兩種變體 → src/assets/ext/axeman{2,3}.bin/.json、tools/tex/axeman{2,3}_{a,n,r,ha,hn,hr}.webp

用法：python3 tools/sculpt_lumber.py <2|3> [貼圖邊長 [只重算的部位 head skin]]（只看造型：--preview <2|3> <圖檔> [body|head]）；之後依序執行 node tools/pack_ext.mjs axeman2、node tools/bake_maps.mjs axeman2
2 電鋸：格紋襯衫、防割護腿、皮手套；安全帽與電鋸由 src/actors/tools.ts 產生。
3 鋸木刀：麻布頭套、赤膊、吊帶工作褲；鋸木刀由 src/actors/tools.ts 產生。
骨架、皮帶、靴子與臉共用 tools/sculpt_axeman.py。單位為公分，腳底為 y=0，+x 為角色左側。
"""
import sys
import numpy as np
import sculpt_crawler as K, sculpt_axeman as X
from sculpt_crawler import A, cap, ell, fbm, ln, ridge, smax, smin, ss, vn
from sculpt_axeman import BELT, CLOTH, END, J, LA, LEATHER, LL, METAL, RAW, SKIN, VOID, chain, ey, ex, ez, fold, mix
CHAPS, SACK, ROPE = 30, 31, 32
ALEG = [J['thighL'], J['shinL'], J['footL']]

# ── 2 電鋸：防割護腿、皮手套 ──
def logger(p, m, d, mat, edge, soft, leg, arm, n2):
    x, y, z = m[..., 0], m[..., 1], m[..., 2]; dl, tl, isleg = leg; da, ta, isarm = arm
    ax = np.interp(y, [J['footL'][1], J['shinL'][1], J['thighL'][1]], [J['footL'][0], J['shinL'][0], J['thighL'][0]]); az = np.interp(y, [J['footL'][1], J['shinL'][1], J['thighL'][1]], [J['footL'][2], J['shinL'][2], J['thighL'][2]])
    r = np.interp(tl, [0, 20, LL, LL + 18, LL + 52], [14.6, 14.9, 13.4, 12.9, 12.6]); wob = (fbm(p * .16 + 7) - .5); body = smin(dl - r, np.where(y > 70, soft - 4.3, 99.), 3.) - wob * 2.6 - .5 * fold(p, A(0, 1, 0), .16, 1.1, 3.) * (1 + np.exp(-((tl - LL) / 9) ** 2) * 1.6)
    side = -(z - az) - 2.5 + (x < 4) * 0; low = 19 - y + (vn(p * A(.5, .1, .5)) - .5) * 4; top = y - 110.5; inner = 1.0 - x + np.where(y > 92, -20, 0) # 護腿只包住前半圈
    rim = np.maximum.reduce([side, low, top, inner]); ch = np.maximum(np.maximum(body, -(body + 1.5)), rim) + 40 * ss(.3, .6, isarm) + np.where(x > 42, 99., 0.)
    rib = np.abs(((y + wob * 2) / 13) % 1 - .5) * 13; ch = ch + .35 * np.exp(-((6.5 - rib) / .4) ** 2) - .25 * np.exp(-((rim + 1.4) / .5) ** 2)
    for by in (92., 71., 48., 29.): ch = smin(ch, np.maximum(np.maximum(body + .1, -(body + 1.2)), np.maximum(np.abs(y - by + (z - az) * .10) - 1.5, z - az)) + 40 * ss(.3, .6, isarm) + np.where((y > 90) | (x > 42), 99, 0), .2) # 腿後的束帶
    gash = ln((p - A(17, 74, 16)) / A(1.1, 8, 9)) - 1; ch = smax(ch, -(gash * 2 + (n2 - .5) * 1.5), .3)
    mat = np.where(ch < d, CHAPS, mat); edge = np.where(ch < d, np.minimum(np.abs(rim), np.abs(gash * 2)), edge); d = np.minimum(d, ch)
    # 皮手套與寬袖口
    hw = ss(END - 3, END - 1, ta) * isarm; gl = np.where(((ta > END - 4) & (isarm > .3)) | ((x > 67) & (y > 104) & (y < 141)), d - .24, 99.); lx = np.clip((ta - (END - 11)) / 11, 0, 1); cuff = np.maximum(np.maximum(da - 7.6 + 1.9 * lx - (fbm(p * .35, 2) - .5) * 1.4, -(da - 6.8 + 1.9 * lx)), np.abs(ta - END + 5.5) - 5.5) + 40 * ss(.6, .3, isarm); cuff = cuff - .15 * np.exp(-((ta - END + 9.7) / .35) ** 2); g = np.minimum(gl, cuff); mat = np.where(g < d, LEATHER, mat); edge = np.where(g < d, 9., edge); return np.minimum(d, g), mat, edge
def paint_logger(p, n, mat, edge, ao):
    o, r = X.paint_body(p, n, mat, edge, ao); m = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1); y = m[..., 1]; b, c = fbm(p * .5 + 5), fbm(p * 3 + 2, 3); sh = (.75 + .5 * c)[..., None] * (.22 + .78 * ao)[..., None]
    # 紅黑格紋：軀幹沿 x、y，袖子沿手臂
    da, ta, _ = chain(m, X.ARM); dl, _, _ = chain(m, X.LEG); sleeve = (da < 13) & (ta > 5) & (m[..., 0] > 26); u, v = np.where(sleeve, ta, y + .15 * p[..., 0]), np.where(sleeve, p[..., 1] * .8 + p[..., 2] * .8, p[..., 0] + p[..., 2] * .35 * np.sign(p[..., 0])); w = (fbm(p * .3 + 2) - .5) * 1.2; f = lambda t: ss(.40, .46, np.abs(((t + w) / 7.4) % 1 - .5) * 2) * .5
    k = f(u) + f(v); th = .5 + .5 * np.sin((p[..., 0] + y + p[..., 2]) * 26); pl = mix(A(.135, .020, .014), A(.010, .009, .009), k); line = ss(.05, .02, np.abs(np.abs(((u + w) / 7.4) % 1 - .5) * 2 - .43)) + ss(.05, .02, np.abs(np.abs(((v + w) / 7.4) % 1 - .5) * 2 - .43)); pl = mix(pl, A(.11, .085, .05), np.clip(line, 0, 1) * .35); fd = ss(.45, .95, ao) * ss(.35, .65, b); pl = mix(pl, pl * .6 + A(.045, .036, .030), fd * .55); pl = mix(pl, A(.016, .012, .009), ss(.48, .74, fbm(p * .075 + 30)) * .75) * (.75 + .35 * th)[..., None]; pl = mix(pl, A(.17, .13, .10), ss(.5, .05, edge) * .5 * vn(p * 4))
    up = (mat == CLOTH) & (y > BELT - 1); o = np.where(up[..., None], pl * sh, o)
    pn = mix(A(.052, .044, .032), A(.022, .019, .015), ss(.35, .65, b)) * (.8 + .25 * th)[..., None]; o = np.where(((mat == CLOTH) & ~up)[..., None], pn * sh, o)
    # 護腿：褪色的橘色尼龍、磨黑的邊、機油與木屑
    q = mix(A(.25, .066, .018), A(.105, .036, .016), ss(.38, .62, b + (c - .5) * .3)); q = mix(q, A(.022, .018, .015), ss(.44, .64, fbm(p * .11 + 14) * .75 + c * .25) * .85); q = mix(q, A(.018, .017, .016), ss(1.7, 1.2, edge) * .9); q = mix(q, A(.050, .008, .006), ss(.52, .60, vn(p * A(.4, .10, .4) + 3) * .65 + c * .35) * ss(50, 95, y) * .85); q = mix(q, A(.20, .15, .09), ss(.78, .86, vn(p * 5)) * .35); lm = mat == CHAPS; o = np.where(lm[..., None], q * sh, o); r = np.where(lm, .72 + .15 * c, r)
    gv = (mat == LEATHER) & (m[..., 0] > 50); q = mix(A(.20, .125, .058), A(.055, .032, .018), ss(.36, .62, b + (c - .5) * .4)); q = mix(q, A(.045, .009, .006), ss(.50, .62, fbm(p * .35 + 21)) * .8); o = np.where(gv[..., None], q * sh, o); r = np.where(gv, .80, r); return o, r

# ── 3 鋸木刀：赤膊吊帶褲、麻布頭套 ──
def bib(p, m, c, soft):
    x, y, z = m[..., 0], p[..., 1], p[..., 2]; rg = (vn(p * A(.6, .3, .6)) - .5) * 1.2; panel = np.where(z > 2, np.maximum(x - 11.2 - np.maximum(150 - y, 0) ** 1.5 * .055, y - 153.5), 99.); keep = np.minimum(y - 126 + .10 * p[..., 0], panel) + rg * .5 + np.where(x > 36, 99., 0.)
    xs = np.where(z > -3, 9.6 + (y - 150) * .10, np.clip((y - 127) * .27, 0, 11.6)); st = np.maximum(np.maximum(np.abs(x - xs) - 2.3, 124 - y), np.maximum(soft - 1.6, -(soft + .6))); q = np.where(z > 2, np.maximum(np.maximum(x - 6.8, np.abs(y - 143) - 6.2), 0) * 9 - .32 * ((x < 6.8) & (np.abs(y - 143) < 6.2)), 0.); c = np.maximum(c + np.minimum(q, 0), keep); return smin(c, st + .10 * np.exp(-((np.abs(x - xs) - 1.8) / .18) ** 2), .3)
def brawler(p, m, d, mat, edge, soft, leg, arm, n2):
    x, y, z = m[..., 0], p[..., 1], p[..., 2]; bu = np.where(z > 4, np.maximum(np.maximum(np.abs(x - 9.8) - 2.6, np.abs(y - 150.5) - 2.2), np.maximum(soft - 3.9, -np.maximum(np.abs(x - 9.8) - 1.8, np.abs(y - 150.5) - 1.4))), 99.); mat = np.where(bu < d, METAL, mat); d = np.minimum(d, bu)
    # 縫合的長傷口
    for a, b in (((-22, 163, 8), (-17, 146, 14)), ((14, 160, -14), (3, 141, -15)), ((40, 153, 4), (47, 142, 8))):
        g = cap(p, a, b, 9.); u = (A(*b) - A(*a)); L = np.linalg.norm(u); t = (p - A(*a)) @ (u / L); q = p - A(*a) - t[..., None] * (u / L); s = np.abs(q @ (np.cross(u / L, A(0, 0, 1)) / np.linalg.norm(np.cross(u / L, A(0, 0, 1))))) + (n2 - .5) * .8; on = (mat == SKIN) & (g < 0) & (t > 0) & (t < L); d = d + on * (.55 * np.exp(-(s / .28) ** 2) - .28 * np.exp(-((s - .8) / .4) ** 2)); st = on & (np.abs(((t / 2.1) % 1) - .5) < .09) & (s < 1.5); d = d - st * .16; mat = np.where(on & (s < .42), RAW, np.where(st, VOID, mat))
    return d, mat, edge
def paint_brawler(p, n, mat, edge, ao):
    o, r = X.paint_body(p, n, mat, edge, ao); b, c = fbm(p * .5 + 5), fbm(p * 3 + 2, 3); y = p[..., 1]; sh = (.75 + .5 * c)[..., None] * (.22 + .78 * ao)[..., None]; th = .5 + .5 * np.sin((p[..., 0] + y + p[..., 2]) * 26)
    q = mix(A(.105, .078, .046), A(.050, .038, .025), ss(.36, .64, b)); q = mix(q, A(.17, .14, .095), ss(.6, .95, ao) * ss(.45, .62, c * .5 + b * .5) * .4); q = mix(q, A(.018, .014, .011), ss(.50, .74, fbm(p * .075 + 30)) * .8) * (.8 + .25 * th)[..., None]; bl = ss(.50, .60, fbm(p * A(.12, .07, .12) + 40) * .75 + c * .25) * ss(70, 120, y) * ss(-2, 6, p[..., 2]); q = mix(q, A(.050, .008, .006), bl * .85); cl = mat == CLOTH; o = np.where(cl[..., None], q * sh, o)
    # 發灰發紫的皮膚：靜脈、瘀斑、乾血
    s = mix(A(.165, .134, .106), A(.090, .068, .060), ss(.38, .64, fbm(p * .16 + 9))); s = mix(s, A(.085, .050, .070), ss(.50, .68, fbm(p * .13 + 22)) * .75); s = mix(s, A(.070, .060, .085), ss(.90, .97, ridge(p * .20 + b[..., None])) * .55); s = mix(s, A(.055, .010, .008), ss(.54, .63, fbm(p * A(.20, .07, .20) + 61) * .8 + c * .2) * .85); s = mix(s, A(.045, .035, .025), ss(.55, .75, fbm(p * .4 + 80)) * .5); sk = mat == SKIN; o = np.where(sk[..., None], s * sh, o); r = np.where(sk, .62 + .15 * c, r); return o, r
def hood_field(p, fine=False):
    """麻布袋套在頭上，繩子在脖子束緊，下緣散開；只有左眼有破洞"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; n1, n2 = fbm(p * .30 + 3), fbm(p * 1.1 + 9); h, hm, he = X.head_field(p, False); NY = 180.5; Z0 = .8 + (y - 178) * .10
    e = smin(h - 1.0, smin(ell(p, (0, ey + 3.5, 4.2), (10.5, 12.0, 11.6)), ell(p, (0, ey - 7, 6.6), (7.6, 9.0, 9.4)), 5.), 3.); a = np.arctan2(x, z - Z0); r = ln(np.stack([x, z - Z0], -1))
    neck = np.maximum(r - (9.4 + .10 * np.maximum(y - NY, 0) ** 1.35 + .95 * np.maximum(NY - y, 0) ** .86), (y - 188) * .8); w = ss(NY + 13, NY + 1, y); d = smin(e, neck, 5.) # 袋子、束口、下擺
    pl = np.abs(((a * 11 / np.pi + vn(np.stack([a * 2, y * .15, 0 * a], -1)) * 1.6) % 1) - .5) * 2; d = d - (pl - .5) * 1.5 * w - (1 - w) * (fold(p, A(.25, 1, .1) / 1.036, .20, .9, 5.) * 1.5 + fold(p, A(.7, .7, 0), .34, 1., 8.) * .5) - (n1 - .5) * .7 + 1.9 * np.exp(-((y - NY - .3) / 2.6) ** 2); base = d
    for s in (-1, 1): d = smin(d, cap(p, (s * 5.2, ey + 11.5, 1.5), (s * 10.6, ey + 13.2 - s * 1.2, .5), 2.2, .7), 3.5) # 袋角
    hem = 169.5 + (vn(np.stack([a * 4, 0 * a, 0 * a], -1)) - .5) * 6 + (vn(p * 1.4) - .5) * 1.4; d = smax(d, hem - y, .25); inn = d + .85; d = smax(d, -np.where(y < NY - 1, inn, 9.), .2); edge = np.abs(hem - y)
    seam = np.where(z < 40, np.abs(x - 1.2 - .8 * np.sin(y * .2) + (z < 0) * 50), 9.); d = d - .22 * np.exp(-(seam / .5) ** 2) * (y > NY + 2); mat = np.full(d.shape, SACK, np.int8)
    # 左眼的破洞與縫死的嘴
    hole = ln((p - A(ex + .5, ey - .2, ez + 5)) * A(1 / 2.3, 1 / 1.7, 1 / 8.)) - 1 + (n2 - .5) * .8 + (vn(p * 1.8) - .5) * .5; k = (z > 5); hh = np.where(k, hole * 1.8, 9.); d = smax(d, -hh, .25); edge = np.minimum(edge, np.abs(hh))
    mo = ey - 8.4 + .05 * x * x * .3; q = np.where(z > 5, np.maximum(np.abs(y - mo + (n2 - .5) * .7) - .18, np.abs(x + .3) - 4.6), 9.); d = d + .7 * ss(.55, 0, q); mat = np.where(q < .12, VOID, mat); sx = np.abs(((x * .95) % 1) - .5) / .95; sq = np.where(z > 5, np.maximum(np.maximum(sx - .13, np.abs(y - mo + .25 * np.sin(np.floor(x * .95) * 7)) - 1.35), np.abs(x + .3) - 4.8), 9.); d = d - .28 * ss(.12, 0, sq); mat = np.where(sq < .06, ROPE, mat)
    # 右眼位置的補丁
    pq = np.where(z > 4, np.maximum(np.abs((x + 4.6) + (y - ey) * .14) - 3.0, np.abs(y - ey - .4 - (x + 4.6) * .1) - 2.7), 9.) + (n2 - .5) * .5; d = d - .30 * ss(.15, -.15, pq); edge = np.minimum(edge, np.abs(pq) + .25)
    fh = np.maximum(h, 187 - y); mat = np.where(fh < d, hm, mat); edge = np.where(fh < d, he, edge); d = np.minimum(d, fh)
    # 纏了兩圈的繩子，垂下兩段
    for i, yy in enumerate((NY - .6, NY + 1.1)): yy = yy + .5 * np.sin(a + i * 2); rp = ln(np.stack([base - .45 - .25 * i, y - yy], -1)) - 1.0 - .16 * np.sin(a * 26 + (y - yy) * 2.2); mat = np.where(rp < d, ROPE, mat); d = np.minimum(d, rp)
    for a0, b0, c0 in (((4.0, 180, 12.6), (5.0, 173, 16.4), (5.6, 164.5, 18.8)), ((2.6, 180, 12.8), (1.0, 174.5, 16.0), (.3, 169, 17.8))): rp = np.minimum(cap(p, a0, b0, .72), cap(p, b0, c0, .72, .85)) - .12 * np.sin(y * 3.6 + x * 3); mat = np.where(rp < d, ROPE, mat); d = np.minimum(d, rp)
    kn = ell(p, (3.2, 180.4, 12.8), (1.9, 1.6, 1.5)); mat = np.where(kn < d, ROPE, mat); d = np.minimum(d, kn)
    if not fine: return d, mat, edge
    s = mat == SACK; ang = a * 10; wv = np.sin(ang * 5.6) * np.sin(y * 5.6); d = d + s * (.05 * wv + .05 * (vn(p * A(1.2, 7, 1.2)) - .5) + .05 * (vn(p * A(7, 1.2, 7)) - .5) - .10 * ss(.7, 0, edge) * vn(p * 7)); return d + (mat == ROPE) * (vn(p * 6) - .5) * .12, mat, edge
def paint_hood(p, n, mat, edge, ao):
    o, r = X.paint_head(p, n, mat, edge, ao); x, y, z = p[..., 0], p[..., 1] - ey, p[..., 2]; b, c = fbm(p * .5 + 5), fbm(p * 3 + 2, 3); a = np.arctan2(x, z - .8) * 10; wv = .5 + .5 * np.sin(a * 5.6) * np.sin(y * 5.6)
    s = mix(A(.150, .112, .070), A(.070, .052, .033), ss(.36, .64, b)); s = mix(s, A(.040, .030, .020), ss(.50, .72, fbm(p * .16 + 3)) * .8); s = mix(s, A(.27, .21, .13), ss(.72, .82, vn(p * A(.5, 6, .5))) * .35 + ss(.72, .82, vn(p * A(6, .5, 6))) * .35); s = s * (.62 + .5 * wv)[..., None]
    dm = ln((p - A(-.3, ey - 8.8, ez)) * A(.36, .50, .25)); e1 = ln((p - A(ex + .5, ey - 1.6, ez)) * A(.62, .40, .3)); bl = np.maximum(ss(2.1, .6, dm + (b - .5) * 2.4), ss(1.9, .6, e1 + (b - .5) * 2.)); dr = ss(.50, .62, vn(np.stack([x * 1.1 + b, y * .10, 0 * x], -1)) * .7 + c * .3) * ss(-6, -10, y) * ss(3, 7, z); s = mix(s, A(.060, .010, .007) * (.6 + .7 * c)[..., None], np.maximum(bl, dr * .8) * .92); s = mix(s, A(.26, .20, .12), ss(.35, .05, edge) * .5)
    rp = mix(A(.20, .15, .085), A(.070, .050, .030), ss(.35, .65, b)); sh = (.76 + .48 * c)[..., None] * (.20 + .80 * ao)[..., None]
    for i, q in ((SACK, s), (ROPE, rp)): k = mat == i; o = np.where(k[..., None], q * sh, o); r = np.where(k, .93, r)
    return o, r

KIND = {'2': (dict(wear=logger), dict(body=(X.body_field, paint_logger)), ((-13, 172, -16), (13, 214, 22))), '3': (dict(cut=bib, wear=brawler), dict(body=(X.body_field, paint_brawler), head=(hood_field, paint_hood)), ((-24, 160, -22), (24, 216, 26)))}
if __name__ == '__main__':
    pre = sys.argv[1] == '--preview'; v = sys.argv[2 if pre else 1]; opt, mode, box = KIND[v]; X.OPT.update(opt); X.MODE.update(mode); X.grids()
    if not pre: X.main(int(sys.argv[2]) if len(sys.argv) > 2 else 2048, sys.argv[3:], f'axeman{v}', box, True); sys.exit()
    k = sys.argv[4]; X.use(k); X.render(sys.argv[3], [((0, 104, 6), 108, 0, 0), ((0, 104, 6), 108, 40, 0), ((0, 104, 6), 108, 180, 0)] if k == 'body' else [((0, ey - 1, 4), 24, 0, 0), ((0, ey - 1, 4), 24, 38, 0), ((0, ey - 1, 4), 24, 150, 0)], h=.05 if k == 'body' else .035)
