"""城外地面與樹木貼圖：Poly Haven 表面掃描（CC0）＋ ez-tree 的枝葉（MIT，Copyright (c) 2024 Daniel Greenheck）。
用法：python3 -I tools/wild_textures.py <poly haven src 資料夾> <ez-tree package 資料夾>"""
import glob, sys
from PIL import Image, ImageEnhance
src, ez = sys.argv[1:3]; out = 'src/assets/scene/'
def ph(name, kind): return Image.open(glob.glob(f'{src}/{name}/1k/*_{kind}*_1k.jpg')[0]).convert('RGB')
for k, f, sat, br in (('forest', 'forest_leaves_02', .55, .8), ('grass', 'leafy_grass', .75, .8), ('bark', 'bark_brown_02', .7, 1)):
    d = ImageEnhance.Brightness(ImageEnhance.Color(ph(f, 'diff')).enhance(sat)).enhance(br); n = ph(f, 'nor_gl'); px = 512 if k == 'bark' else 1024
    d.resize((px, px), Image.LANCZOS).save(f'{out}{k}.d.webp', quality=74, method=6); k != 'forest' and n.resize((px, px), Image.LANCZOS).save(f'{out}{k}.n.webp', quality=70, method=6)
# 枝葉圖集：左松右橡；透明處填葉子的平均色，縮小後才不會有黑邊
A = Image.new('RGBA', (2048, 1024))
for i, k in enumerate(('pine', 'oak')):
    im = Image.open(f'{ez}/src/lib/assets/leaves/{k}_color.png').convert('RGBA'); a = im.getchannel('A')
    f = Image.new('RGBA', im.size, ((58, 74, 34, 255), (92, 112, 58, 255))[i]); f.alpha_composite(im)
    rgb = ImageEnhance.Color(f.convert('RGB')).enhance(.6); rgb.putalpha(a); A.paste(rgb, (i * 1024, 0))
A.resize((1024, 512), Image.LANCZOS).save(f'{out}leaves.webp', quality=80, alpha_quality=90, method=6, exact=True)
