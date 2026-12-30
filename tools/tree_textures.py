"""樹木貼圖：八格枝葉圖集與三種樹皮。
枝葉：ez-tree 的松、橡、白蠟、白楊（MIT，Copyright (c) 2024 Daniel Greenheck）；冷杉小枝 LeafSet019、常春藤葉 LeafSet017（ambientCG，CC0）拼成整枝與整叢
樹皮：pine_bark（Poly Haven，CC0）、Bark001（ambientCG，CC0）、ez-tree 的樺樹皮（MIT）
用法：python3 -I tools/tree_textures.py <素材資料夾> <ez-tree package 資料夾>"""
import random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance
src, ez = sys.argv[1:3]; out = 'src/assets/scene/'; N = 1024; rnd = random.Random(7)
def cut(n, box):
    im = Image.open(f'{src}/{n}.c.jpg').convert('RGB'); im.putalpha(Image.open(f'{src}/{n}.a.jpg').convert('L')); im = im.crop(box); return im.crop(im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox())
def stick(canvas, im, x, y, deg, size):
    """im 的基部在下緣中央；以基部為軸轉 deg 度貼到 (x, y)"""
    s = size / im.height; im = im.resize((max(1, int(im.width * s)), max(1, int(size))), Image.LANCZOS); r = max(im.size) * 2; t = Image.new('RGBA', (r, r)); t.alpha_composite(im, (r // 2 - im.width // 2, r // 2 - im.height)); t = t.rotate(deg, Image.BICUBIC); layer = Image.new('RGBA', canvas.size); layer.paste(t, (int(x - r / 2), int(y - r / 2))); canvas.alpha_composite(layer)
def fir():
    A = [cut('LeafSet019', b).rotate(-90, expand=True) for b in ((250, 40, 760, 290), (60, 310, 940, 640), (20, 640, 980, 1010))]; c = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(c); d.line([(N / 2, N - 4), (N / 2, N * .3)], fill=(74, 60, 44, 255), width=12)
    for k in range(5):
        for e in (1, -1): stick(c, A[rnd.randrange(3)], N / 2, N * (.94 - k * .125 + rnd.uniform(-.02, .02)), e * rnd.uniform(48, 60), N * (.50 - k * .055))
    stick(c, A[2], N / 2, N * .56, 3, N * .54); return c
def ivy():
    L = [cut('LeafSet017', b) for b in ((60, 0, 420, 335), (640, 40, 940, 330), (60, 370, 430, 700), (650, 390, 960, 660), (40, 700, 470, 1015), (610, 690, 960, 1010))]; c = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(c)
    for k in range(7):
        x, y = N * (.2 + .1 * k), N - 6
        while y > N * rnd.uniform(.05, .3): X, Y = x + rnd.uniform(-60, 60), y - rnd.uniform(60, 110); d.line([(x, y), (X, Y)], fill=(70, 58, 42, 255), width=7); x, y = min(N * .93, max(N * .07, X)), Y
    P = [(rnd.uniform(.09, .91), rnd.uniform(.12, .97)) for _ in range(150)]
    for x, y in sorted(P, key=lambda p: rnd.random()):
        if abs(x - .5) * 1.1 + max(0, .30 - y) * 1.3 > rnd.uniform(.38, .62): continue
        im = ImageEnhance.Brightness(L[rnd.randrange(6)]).enhance(rnd.uniform(.45, .95)); stick(c, im, x * N, y * N, rnd.uniform(-50, 50), N * rnd.uniform(.085, .15))
    return c
def leaf(k): return Image.open(f'{ez}/src/lib/assets/leaves/{k}_color.png').convert('RGBA').resize((N, N))
def hue(im, r, g, b): a = np.asarray(im).astype(float); L = a[..., :3].mean(-1, keepdims=True) / 128; a[..., :3] = a[..., :3] * .35 + np.array([r, g, b]) * L * .65; return Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGBA')
def dead(im): a = np.asarray(hue(im, 104, 74, 44)).copy(); q = np.asarray(Image.fromarray(np.random.default_rng(3).integers(0, 255, (90, 90), 'uint8')).resize((N, N), Image.BICUBIC)); a[..., 3] = np.where(q > 158, 0, a[..., 3]); return Image.fromarray(a, 'RGBA')
def fill(im, sat):
    """透明處補上鄰近葉色，縮小後邊緣才不會發黑"""
    im = im.resize((512, 512), Image.LANCZOS); a = np.asarray(im).astype(float) / 255; acc, P = a[..., :3] * a[..., 3:], [np.dstack([a[..., :3] * a[..., 3:], a[..., 3:]])]
    while P[-1].shape[0] > 1: q = P[-1]; P.append((q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4)
    o = np.zeros((512, 512, 3)); done = np.zeros((512, 512), bool)
    for i, q in enumerate(P): w = np.repeat(np.repeat(q, 2 ** i, 0), 2 ** i, 1); m = ~done & (w[..., 3] > (.02 if i else .6)); o[m] = w[m][:, :3] / w[m][:, 3:]; done |= m
    rgb = ImageEnhance.Color(Image.fromarray(np.clip(o * 255, 0, 255).astype('uint8'), 'RGB')).enhance(sat); rgb.putalpha(im.getchannel('A')); return rgb
A = Image.new('RGBA', (2048, 1024)); birch = leaf('aspen')
for i, (im, sat) in enumerate(((leaf('pine'), .6), (leaf('oak'), .6), (leaf('ash'), .55), (hue(birch, 70, 108, 44), .8), (fir(), .5), (ivy(), .55), (birch, .55), (dead(leaf('pine')), .7))): A.paste(fill(im, sat), (i % 4 * 512, i // 4 * 512))
A.save(f'{out}leaves.webp', quality=80, alpha_quality=88, method=6, exact=True)
for k, d, n, sat, br in (('pine', f'{src}/pine_bark_diff.jpg', f'{src}/pine_bark_nor_gl.jpg', .6, 1.1), ('oak', f'{src}/Bark001.Color.jpg', f'{src}/Bark001.NormalGL.jpg', .7, .72), ('birch', f'{ez}/src/lib/assets/bark/birch_color_1k.jpg', f'{ez}/src/lib/assets/bark/birch_normal_1k.jpg', .6, .92)):
    c = Image.open(d).convert('RGB'); ImageEnhance.Brightness(ImageEnhance.Color(c).enhance(sat)).enhance(br).resize((512, 512), Image.LANCZOS).save(f'{out}bark_{k}.d.webp', quality=74, method=6); Image.open(n).convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{out}bark_{k}.n.webp', quality=68, method=6)
