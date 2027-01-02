"""樹下地面：松針、落葉、苔蘚、河床礫石四層，直排成一張，載入後拆成貼圖陣列。
底圖 forest_leaves_04、forest_leaves_03、forest_ground_04（Poly Haven，CC0）與 Ground003（ambientCG，CC0），上面散鋪 PineNeedles001、LeafSet030、LeafSet012（ambientCG，CC0）的真葉；越界的葉片繞到對邊，四邊無縫
用法：python3 -I tools/floor_textures.py <素材資料夾>"""
import random, sys
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
from collections import deque
src, N = sys.argv[1], 1024; rnd = random.Random(5)
def pieces(n, least):
    """把圖集裡一片片分開的葉子切出來"""
    im = Image.open(f'{src}/{n}.c.jpg').convert('RGB'); al = Image.open(f'{src}/{n}.a.jpg').convert('L'); im.putalpha(al); q = 8; m = np.asarray(al.resize((im.width // q, im.height // q), Image.BOX)) > 24; seen = np.zeros_like(m); out = []
    for y, x in zip(*np.nonzero(m)):
        if seen[y, x]: continue
        d = deque([(y, x)]); seen[y, x] = True; P = []
        while d:
            a, b = d.popleft(); P.append((a, b))
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    u, v = a + i, b + j
                    if 0 <= u < m.shape[0] and 0 <= v < m.shape[1] and m[u, v] and not seen[u, v]: seen[u, v] = True; d.append((u, v))
        ys, xs = [p[0] for p in P], [p[1] for p in P]
        if len(P) >= least: out.append(im.crop((min(xs) * q, min(ys) * q, max(xs) * q + q, max(ys) * q + q)))
    return out
def strew(base, leaves, n, size, br, shade=.55):
    for _ in range(n):
        im = rnd.choice(leaves); s = rnd.uniform(*size) / max(im.size); im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS).rotate(rnd.uniform(0, 360), Image.BICUBIC, expand=True); a = im.getchannel('A'); rgb = ImageEnhance.Brightness(im.convert('RGB')).enhance(rnd.uniform(*br)); sh = a.filter(ImageFilter.GaussianBlur(3)).point(lambda v: int(v * shade)); x, y = rnd.randrange(N), rnd.randrange(N)
        for i in (0, -N):
            for j in (0, -N): base.paste((12, 9, 6), (x + i + 3, y + j + 4), sh); base.paste(rgb, (x + i, y + j), a)
    return base
def tone(im, sat, br, tint=(1, 1, 1)): a = np.asarray(ImageEnhance.Color(im).enhance(sat)).astype(float) * br * np.array(tint); return Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGB')
def tile(n): return Image.open(f'{src}/{n}.jpg').convert('RGB').resize((N, N), Image.LANCZOS)
pine, oak = pieces('PineNeedles001', 6), pieces('LeafSet030', 20) + pieces('LeafSet012', 20); print(len(pine), '叢松針', len(oak), '片葉')
A = strew(tone(tile('forest_leaves_04'), .8, .62), pine, 260, (60, 130), (.45, .9), .35)
B = strew(tone(tile('forest_leaves_03'), .5, .6), oak, 330, (70, 125), (.35, .8))
C = tone(tile('Ground003'), .75, .72, (.86, 1.02, .72))
D = tone(tile('forest_ground_04'), .8, .85)
S = Image.new('RGB', (512, 2048))
for i, im in enumerate((A, tone(B, .75, .95), C, D)): S.paste(im.resize((512, 512), Image.LANCZOS), (0, i * 512))
S.save('src/assets/scene/floor.webp', quality=76, method=6)
# 河面漂的落葉：四片排成一列
W = Image.new('RGBA', (512, 128))
for i, k in enumerate((1, 6, 11, len(oak) - 2)):
    im = oak[k % len(oak)]; s = 120 / max(im.size); im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS); rgb = tone(im.convert('RGB'), .7, .8); W.paste(rgb, (i * 128 + 64 - im.width // 2, 64 - im.height // 2), im.getchannel('A'))
W.save('src/assets/scene/drift.webp', quality=80, method=6)
