"""場景材質：Poly Haven 表面掃描（CC0）轉 WebP；ambientCG 貼花（CC0）加上自繪報紙、傳單、油漬，組成 4×4 圖集。
用法：python3 -I tools/scene_textures.py <poly haven 1k jpg 資料夾> <ambientcg jpg 資料夾>"""
import math, os, random, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps
src, amb = sys.argv[1:3]; out = 'src/assets/scene/'
SURF = dict(brick=('red_bricks_04', 1024), plaster=('damaged_plaster', 1024), concrete=('dirty_concrete', 1024), panel=('worn_mossy_plasterwall', 1024), asphalt=('asphalt_02', 1024), paving=('concrete_pavement_02', 1024),
            soil=('stony_dirt_path', 512), metal=('rusty_metal_02', 1024), corrug=('rusty_painted_metal', 1024), shutter=('rusty_metal_shutter', 1024), wood=('old_planks_02', 1024), rubble=('concrete_debris', 512))
def calm(im, keep=.45):  # 壓淡大片暗斑，避免牆面像迷彩；細紋保留
    med = sorted(im.resize((64, 64), Image.BOX).convert('L').getdata())[2048]
    m = im.convert('L').filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(max(0, min(1, (med * .92 - v) / (med * .4))) * 255 * (1 - keep)))
    return Image.composite(Image.eval(ImageChops.add(im, Image.new('RGB', im.size, (int(med * .42),) * 3)), lambda v: v), im, m)
for k, (f, px) in SURF.items():
    for s, q, n in (('diff', 74, px), ('nor_gl', 72, px), ('arm', 62, px // 2)):
        im = Image.open(f'{src}/{f}_{s}.jpg').convert('RGB').resize((n, n), Image.LANCZOS)
        if s == 'diff' and k in ('corrug', 'panel', 'concrete'):  # 去色讓頂點色上漆，保留鏽斑
            g = ImageOps.autocontrast(im.convert('L'), cutoff=1).convert('RGB'); im = Image.blend(im, g, .78 if k == 'corrug' else .5)
        if s == 'diff' and k in ('plaster', 'panel'): im = calm(im)
        im.save(f"{out}{k}.{ {'diff': 'd', 'nor_gl': 'n', 'arm': 'r'}[s] }.webp", quality=q, method=6)
# ── 圖集 ──
R = random.Random(4); C = 512; A = Image.new('RGBA', (C * 4, C * 4))
def rgba(n):
    c = Image.open(f'{amb}/{n}_Color.jpg').convert('RGB'); o = Image.open(f'{amb}/{n}_Opacity.jpg').convert('L'); c.putalpha(o); return c
def cells(im, nx, ny): w, h = im.width // nx, im.height // ny; return [im.crop((i * w, j * h, i * w + w, j * h + h)) for j in range(ny) for i in range(nx)]
def trim(im): b = im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox(); return im.crop(b) if b else im
def lay(dst, im, x, y, size, ang, dark=1.0, sh=5):
    im = trim(im); k = size / max(im.size); im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS).rotate(ang, expand=True, resample=Image.BICUBIC)
    if dark != 1: a = im.getchannel('A'); im = Image.eval(im.convert('RGB'), lambda v: int(v * dark)); im.putalpha(a)
    s = Image.new('RGBA', dst.size); m = im.getchannel('A').point(lambda v: int(v * .6)); s.paste((8, 7, 5, 255), (int(x - im.width / 2 + sh * .7), int(y - im.height / 2 + sh)), m); dst.alpha_composite(s.filter(ImageFilter.GaussianBlur(sh * .6)))
    t = Image.new('RGBA', dst.size); t.paste(im, (int(x - im.width / 2), int(y - im.height / 2)), im); dst.alpha_composite(t)
leaves = cells(rgba('LeafSet008'), 2, 3); card = cells(rgba('CardboardSet001'), 4, 4)
font = lambda n, b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if b else ''), n)
def paper(w, h, kind):
    im = Image.new('RGB', (w, h), {'news': (188, 182, 164), 'fly': (196, 178, 120), 'red': (168, 62, 48), 'blank': (196, 192, 182)}[kind]); d = ImageDraw.Draw(im)
    if kind == 'news':
        d.text((14, 8), R.choice(['CITY HERALD', 'THE DAILY POST', 'EVENING NEWS']), (30, 28, 26), font(w // 11, True)); d.line((12, h * .13, w - 12, h * .13), (40, 38, 34), 2); d.text((14, h * .145), R.choice(['QUARANTINE EXTENDED', 'CITY SEALED OFF', 'STAY INDOORS']), (28, 26, 24), font(w // 13, True)); d.rectangle((14, h * .24, w * .55, h * .55), (92, 88, 80))
        for c in range(3):
            x = 14 + c * (w - 28) / 3
            for j in range(60):
                y = h * (.58 if c < 2 else .24) + j * 7
                if y < h - 12: d.line((x, y, x + (w - 28) / 3 - 10 - R.random() * 12 * (j % 7 == 6), y), (96, 92, 84), 2)
    elif kind != 'blank':
        d.text((w * .1, h * .08), R.choice(['MISSING', 'NOTICE', 'EVACUATE']), (150, 30, 24) if kind == 'fly' else (220, 214, 200), font(w // 7, True)); d.rectangle((w * .2, h * .28, w * .8, h * .62), (120, 104, 78) if kind == 'fly' else (120, 40, 32))
        for j in range(5): d.line((w * .12, h * (.70 + j * .05), w * (.88 - .2 * R.random()), h * (.70 + j * .05)), (70, 60, 50), 3)
    n = Image.effect_noise((w // 6, h // 6), 60).resize((w, h), Image.BICUBIC); im = ImageChops.multiply(im, Image.merge('RGB', [n.point(lambda v: min(255, 150 + v // 2))] * 3))
    for _ in range(5):  # 摺痕
        x, a = R.random() * w, R.random() * 3; d = ImageDraw.Draw(im); d.line((x, 0, x + math.cos(a) * h, h), (120, 114, 102), 1)
    im = im.convert('RGBA'); a = Image.new('L', (w, h), 255); d = ImageDraw.Draw(a)
    for _ in range(9): x, y = R.choice([(R.random() * w, R.choice([0, h])), (R.choice([0, w]), R.random() * h)]); r = R.random() * w * .06; d.ellipse((x - r, y - r, x + r, y + r), 0)
    im.putalpha(a); return im
def cell(i, im): A.paste(im, (i % 4 * C, i // 4 * C))
def gauss(s): return C / 2 + max(-C * .42, min(C * .42, R.gauss(0, s)))
def pile(nl, np, s=105, big=1.0):
    im = Image.new('RGBA', (C, C))
    for _ in range(nl): lay(im, R.choice(leaves), gauss(s), gauss(s), R.randint(22, 40) * big, R.random() * 360, .35 + R.random() * .45, 3)
    for _ in range(np): lay(im, R.choice([paper(120, 160, R.choice(['news', 'fly', 'red', 'blank'])), R.choice(card)]), gauss(s * .9), gauss(s * .9), R.randint(38, 84), R.random() * 360, .55 + R.random() * .35, 4)
    return im
cell(0, pile(150, 0)); cell(1, pile(46, 2, 125)); cell(2, pile(60, 13, 110)); im = Image.new('RGBA', (C, C))
for k in range(4): lay(im, paper(300, 400, 'news'), 256 + R.randint(-90, 90), 256 + R.randint(-90, 90), 300, R.random() * 360, .8, 6)
cell(3, im); im = Image.new('RGBA', (C, C))
for k in range(4): lay(im, paper(220, 300, ['fly', 'news', 'red', 'blank'][k]), 130 + k % 2 * 250, 130 + k // 2 * 250, 200, R.randint(-20, 20), .85, 4)
cell(4, im)  # 2×2 單張紙
m = rgba('ManholeCover009').resize((C, C), Image.LANCZOS); a = m.getchannel('A'); m = Image.eval(m.convert('RGB'), lambda v: int(v * .6)); m.putalpha(a); cell(5, m)
def blot(col, seed, hole=False):
    q = random.Random(seed); im = Image.new('L', (C, C)); d = ImageDraw.Draw(im)
    for _ in range(60): r = q.random() * 70 + 6; x, y = C / 2 + q.gauss(0, 62), C / 2 + q.gauss(0, 62); d.ellipse((x - r, y - r, x + r, y + r), 90 + int(q.random() * 120))
    for _ in range(26): r = q.random() * 9 + 2; x, y = C / 2 + q.gauss(0, 125), C / 2 + q.gauss(0, 125); d.ellipse((x - r, y - r, x + r, y + r), 190)
    im = im.filter(ImageFilter.GaussianBlur(9)); o = Image.new('RGBA', (C, C), col + (0,)); o.putalpha(im); return o
cell(6, blot((9, 8, 8), 1)); d = trim(cells(rgba('AsphaltDamageSet001'), 1, 4)[2]); k = Image.new('RGBA', (C, C)); lay(k, d, 256, 256, 500, 0, .8, 1); cell(7, k)
g = cells(rgba('GraffitiSet001'), 4, 4)
for i, (a, b) in enumerate([(7, 9), (4, 12), (10, 6), (3, 15)]):
    k = Image.new('RGBA', (C, C))
    for j, q in enumerate((a, b)): t = trim(g[q]); s = min(480 / t.width, 235 / t.height); t = t.resize((int(t.width * s), int(t.height * s)), Image.LANCZOS); k.alpha_composite(t, ((C - t.width) // 2, j * 256 + (256 - t.height) // 2))
    cell(8 + i, k)
for i, n in ((12, 'Leaking001'), (13, 'Leaking003')): cell(i, rgba(n).resize((C, C), Image.LANCZOS))
cell(14, pile(14, 5, 130)); cell(15, blot((38, 30, 22), 8))
# 去除透明邊的黑框
rgb = A.convert('RGB'); al = A.getchannel('A'); f = rgb.copy()
for r in (2, 4, 8, 16):
    bl = Image.merge('RGBA', (*rgb.split(), al)).filter(ImageFilter.BoxBlur(r)); ba = bl.getchannel('A'); pre = ImageChops.multiply(rgb, Image.merge('RGB', [al] * 3)).filter(ImageFilter.BoxBlur(r)); inv = ba.point(lambda v: 255 if v else 0)
    px, pa, pf, po = pre.load(), ba.load(), f.load(), al.load() if r == 2 else None
    if r == 2:
        done = al.point(lambda v: 255 if v > 8 else 0)
    import itertools
    div = Image.merge('RGB', [ImageChops.invert(ImageChops.invert(c)) for c in pre.split()])
    import array
    k = [array.array('B', c.tobytes()) for c in pre.split()]; w = ba.tobytes(); res = [bytes(min(255, v * 255 // w[i]) if w[i] else 0 for i, v in enumerate(c)) for c in k]
    fill = Image.merge('RGB', [Image.frombytes('L', A.size, c) for c in res]); m = ImageChops.multiply(ImageChops.invert(done), inv); f.paste(fill, (0, 0), m); done = ImageChops.lighter(done, m)
f.putalpha(al); f.save(out + 'decals.webp', quality=72, alpha_quality=78, method=6)
print(sum(os.path.getsize(out + x) for x in os.listdir(out)) / 1048576, 'MB')
