"""選單介面貼圖：用場景的實拍鐵件、混凝土貼圖（CC0）合成鐵捲門、鐵牌、舊紙、膠帶與噴漆標題。
用法：python3 -I tools/ui_textures.py <NotoSansTC[wght].ttf> <SairaStencilOne-Regular.ttf>（皆為 SIL OFL）"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
SRC, OUT = 'src/assets/scene/', 'src/assets/ui/'; font = sys.argv[1]; rng = np.random.default_rng(11)
def tex(n, w, h, scale=1.0):
    im = Image.open(f'{SRC}{n}.d.webp').convert('RGB'); s = int(im.width * scale); a = np.asarray(im.resize((s, s), Image.LANCZOS), np.float32) / 255
    return np.tile(a, (h // s + 1, w // s + 1, 1))[:h, :w]
def noise(w, h, cell, oct=4):
    o = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for _ in range(oct):
        g = rng.random((max(2, int(h / cell) + 2), max(2, int(w / cell) + 2)), np.float32); o += amp * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC)); tot += amp; amp *= .55; cell = max(1.5, cell / 2)
    return o / tot
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def save(n, rgb, a=None, q=80):
    r = (np.clip(rgb, 0, 1) * 255).astype(np.uint8); im = Image.fromarray(r)
    if a is not None: im.putalpha(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)))
    im.save(OUT + n + '.webp', quality=q, alpha_quality=85, method=6)
def torn(w, h, depth, cell=26):  # 離邊距離減去雜訊，形成撕裂邊
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); d = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)); return d - depth * (noise(w, h, cell, 5) * 1.7 - .25)
rust = lambda w, h, s=.5: tex('metal', w, h, s) * np.array([.56, .43, .38], np.float32)
# ── 鐵捲門（主選單右側底板） ──
w, h = 1000, 1600; a = tex('shutter', w, h, .8); lum = a.mean(2, keepdims=True); a = a * .35 + lum * np.array([.62, .60, .52]) * .65; stain = np.tile(noise(w, 1, 60, 5), (h, 1)) * .6 + noise(w, h, 240, 5) * .4
a *= (1 - .62 * sm(.46, .72, stain))[..., None]; k = sm(.55, .68, noise(w, h, 130, 6) + .10 * sm(.7, 1, np.linspace(0, 1, h))[:, None]); a = a * (1 - k[..., None]) + rust(w, h) * lum * 1.7 * k[..., None]; save('shutter', a * .72, q=68)
# ── 鐵牌：漆面剝落露出鏽鐵，四角螺絲 ──
def plate(name, col, seed, chip=.60, w=900):  # 窄牌用較短的圖，避免鏽斑被壓扁蓋住文字
    global rng; rng = np.random.default_rng(seed); h = 200; m = noise(w, h, 46, 6); y, x = np.mgrid[0:h, 0:w].astype(np.float32); e = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)); wear = m - .07 + .10 * np.exp(-e / 34) + .28 * np.exp(-e / 9); k = sm(chip, chip + .02, wear); lip = sm(chip - .035, chip, wear) * (1 - k)
    g = tex('concrete', w, h, .5).mean(2); paint = np.array(col, np.float32) * (.72 + .5 * g[..., None]) * (.86 + .28 * noise(w, h, 180, 3)[..., None]); r = rust(w, h, .4) * .95
    for _ in range(w // 35):  # 刮痕
        x0, y0, L, sl = rng.random() * w, rng.random() * h, 30 + rng.random() * 150, rng.normal() * .25; t = np.arange(int(L)); xi = np.clip(x0 + t, 0, w - 1).astype(int); yi = np.clip(y0 + t * sl, 0, h - 1).astype(int); paint[yi, xi] = paint[yi, xi] * .6 + np.array([.5, .46, .40]) * .4
    drip = np.tile(noise(w, 1, 16, 3), (h, 1)); paint *= (1 - .30 * sm(.55, .8, drip) * sm(0, h, y))[..., None]; a = paint * (1 + .25 * lip[..., None]) * (1 - k[..., None]) + r * k[..., None]
    a *= (.80 + .20 * sm(0, 7, e))[..., None]; a += (.10 * np.exp(-((y - 4) / 2.5) ** 2))[..., None]; a *= (1 - .35 * np.exp(-((h - 5 - y) / 4) ** 2))[..., None]
    for cx in (22, w - 22):
        for cy in (22, h - 22):
            d = np.hypot(x - cx, y - cy); a *= (1 - .55 * np.exp(-(d / 13) ** 2))[..., None]; b = sm(9, 7.5, d)[..., None]; a = a * (1 - b) + np.array([.34, .27, .21]) * (.75 + .5 * sm(9, -9, y - cy + (x - cx) * .4))[..., None] * b; s = (np.abs((x - cx) * .5 + (y - cy)) < 1.5) & (d < 6.5); a[s] *= .35
    save(name, a, sm(0, 2, torn(w, h, 4, 14)), 82)
plate('plate_red', (.52, .115, .075), 5, .63); plate('plate_grey', (.40, .41, .35), 8, .64); plate('plate_dark', (.155, .15, .13), 12, .70, 340); plate('plate_pale', (.66, .625, .52), 21, .70, 340)
# ── 舊紙 ──
rng = np.random.default_rng(3); w, h = 900, 1000; y, x = np.mgrid[0:h, 0:w].astype(np.float32); d = torn(w, h, 13, 30); a = np.ones((h, w, 3), np.float32) * np.array([.80, .74, .60]); a *= (.90 + .20 * noise(w, h, 300, 6))[..., None]; a *= (.97 + .06 * rng.random((h, w)))[..., None]
a = a * (1 - .5 * (sm(.60, .86, noise(w, h, 170, 6)) * .55)[..., None] * np.array([.5, .72, 1.0])); a *= 1 - (.42 * np.exp(-np.maximum(d, 0) / 26))[..., None] * np.array([.65, .85, 1.0])
for p, ax in ((.34, y / h), (.67, y / h), (.5, x / w)):  # 摺痕
    q = (ax - p) * 1000 + (noise(w, h, 80, 3) - .5) * 5; a *= (1 - .20 * np.exp(-(q / 1.6) ** 2) + .10 * np.exp(-((q - 4) / 3) ** 2) - .05 * np.exp(-np.abs(q) / 22))[..., None]
c = np.hypot(x - w * .84, y - h * .90); ring = np.exp(-((c - 82 + 4 * noise(w, h, 40, 3)) / 3.4) ** 2) * sm(.36, .62, noise(w, h, 60, 3)); a *= 1 - (.38 * ring)[..., None] * np.array([.6, .8, 1.])
rim = np.exp(-np.maximum(d - 1, 0) / 2.2); a = a * (1 - .5 * rim[..., None]) + np.array([.90, .87, .78]) * .5 * rim[..., None]; save('paper', a, sm(0, 1.6, d), 74)
# ── 膠帶 ──
w, h = 420, 90; y, x = np.mgrid[0:h, 0:w].astype(np.float32); a = np.ones((h, w, 3)) * np.array([.72, .63, .42]) * (.84 + .3 * noise(w, h, 30, 4))[..., None]; a *= (1 - .12 * (np.sin(x * .9 + noise(w, h, 50, 2) * 9) > .72))[..., None]; e = np.minimum(x, w - 1 - x) - 9 * noise(w, h, 7, 2); save('tape', a, sm(0, 1.5, e) * sm(0, 1.5, np.minimum(y, h - 1 - y)) * .93)
# ── 文字磨損遮罩 ──
w, h = 900, 300; n = noise(w, h, 26, 6) + .06 * (rng.random((h, w)) - .5); save('wear', np.ones((h, w, 3)), .34 + .66 * sm(.70, .64, n), 60)
# ── 噴漆標題 ──
def spray(name, m, g, r_):  # m 為原字形，g 為挖掉模板支撐條後的字形
    global rng; rng = r_; h, w = g.shape; g0 = np.asarray(m, np.float32) / 255
    blur = lambda q, r: np.asarray(Image.fromarray((np.clip(q, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); body = blur(g, 1.3); wear = noise(w, h, 60, 6) + .05 * (rng.random((h, w)) - .5); body *= .30 + .70 * sm(.70, .63, wear)
    halo = blur(g, 24) * .30 * (rng.random((h, w)) < .30) + blur(g, 9) * .16; drip = np.zeros((h, w), np.float32); bot = lambda c: np.nonzero(g0[:, c] > .5)[0]
    for _ in range(17):
        c = int(rng.integers(100, w - 100)); r = bot(c)
        if not len(r): continue
        L = int(30 + rng.random() ** 2 * 130); wd = 2.2 + rng.random() * 2.2; t = np.arange(L); y0 = r[-1] - 6
        for q in t:
            if y0 + q < h: s = wd * (1 - .45 * q / L) + (1.8 if q > L - 9 else 0); drip[y0 + q] = np.maximum(drip[y0 + q], sm(s + .8, s - .8, np.abs(x[0] - c - np.sin(q * .03) * 1.5)) * .85)
    al = np.clip(np.maximum(body, drip) + halo, 0, 1); col = np.ones((h, w, 3)) * np.array([.87, .84, .74]) * (.80 + .3 * noise(w, h, 120, 4))[..., None]; r = sm(.58, .74, noise(w, h, 90, 5))[..., None]; col = col * (1 - .38 * r) + np.array([.55, .30, .16]) * .38 * r; save(name, col, al, 78)
rng = np.random.default_rng(29); txt = '廢城撤離'; f = ImageFont.truetype(font, 450); f.set_variation_by_axes([900]); w, h = 1960, 640; m = Image.new('L', (w, h)); d = ImageDraw.Draw(m); px = 80; mid = []
for ch in txt: b = d.textbbox((px, -20), ch, font=f); d.text((px, -20), ch, 255, font=f); mid.append((b[0] + b[2]) / 2); px += 446
g0 = np.asarray(m, np.float32) / 255; g = g0.copy()
for i, cx in enumerate(mid):  # 模板支撐條
    for o in ((30,), (-52,), (-60,), (40,))[i]: g[:, int(cx + o) - 5:int(cx + o) + 5] = 0
spray('title', m, g, rng)
# 英文標題：字型本身就是模板字，不必再挖支撐條
m = Image.new('L', (w, h)); d = ImageDraw.Draw(m)
for txt, y in (('RUINED CITY', 20), ('EVAC', 300)):
    f = ImageFont.truetype(sys.argv[2], 300); b = d.textbbox((0, 0), txt, font=f); d.text((80 - b[0], y - b[1] + 10), txt, 255, font=f)
spray('title_en', m, np.asarray(m, np.float32) / 255, np.random.default_rng(41))
