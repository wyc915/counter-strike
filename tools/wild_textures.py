"""城外地面與枯木樹皮貼圖：Poly Haven 表面掃描（CC0）。樹木貼圖見 tree_textures.py。
用法：python3 -I tools/wild_textures.py <poly haven src 資料夾>"""
import glob, sys
from PIL import Image, ImageEnhance
src = sys.argv[1]; out = 'src/assets/scene/'
def ph(name, kind): return Image.open(glob.glob(f'{src}/{name}/1k/*_{kind}*_1k.jpg')[0]).convert('RGB')
for k, f, sat, br in (('forest', 'forest_leaves_02', .55, .8), ('grass', 'leafy_grass', .75, .8), ('bark', 'bark_brown_02', .7, 1)):
    d = ImageEnhance.Brightness(ImageEnhance.Color(ph(f, 'diff')).enhance(sat)).enhance(br); n = ph(f, 'nor_gl'); px = 512 if k == 'bark' else 1024
    d.resize((px, px), Image.LANCZOS).save(f'{out}{k}.d.webp', quality=74, method=6); k != 'forest' and n.resize((px, px), Image.LANCZOS).save(f'{out}{k}.n.webp', quality=70, method=6)
