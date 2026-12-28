"""bake_humans.py 之後執行：遊戲只留隊友與手臂用得到的人體；怪物要改穿的褲子與靴子另存到 tools/garments.{bin,json}，供 import_monsters.py 使用"""
import json, os
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'; M = json.load(open(ROOT + 'src/assets/humans.json')); H = open(ROOT + 'src/assets/humans.bin', 'rb').read(); TYPES = dict(index=2, uv=2, bone=1, weight=1, weld=2, pos=2, hide=1)
def write(path, kinds):
    """kinds：{體型: 要保留的部件，None 為全部}"""
    out, blob, used = {'bones': M['bones'], 'parents': M['parents'], 'parts': {}, 'kinds': {}}, bytearray(), set()
    def put(r, k): blob.extend(b'\0' * (-len(blob) % 4)); o = len(blob); blob.extend(H[r[0]:r[0] + r[1] * TYPES[k]]); return [o, r[1]]
    for k, only in kinds.items(): K = dict(M['kinds'][k]); K['pos'] = {n: put(r, 'pos') for n, r in K['pos'].items() if not only or n in only}; K['hide'] = put(K['hide'], 'hide'); used |= set(K['pos']); K['wear'] = {s: [n for n in l if n in K['pos']] for s, l in K['wear'].items()}; out['kinds'][k] = K
    for n in M['parts']:
        if n in used: out['parts'][n] = {k: put(v, k) if isinstance(v, list) else v for k, v in M['parts'][n].items()}
    open(ROOT + path + '.bin', 'wb').write(blob); json.dump(out, open(ROOT + path + '.json', 'w'), separators=(',', ':')); print(path, len(blob))
if 'tyrant' in M['kinds']: write('tools/garments', {'tyrant': M['kinds']['tyrant']['wear']['cloth'], 'brute': M['kinds']['brute']['wear']['shoes']})
SQUAD = ['eu_f', 'af_m', 'af_f', 'as_m', 'as_f', 'sa_m', 'la_f']
write('src/assets/humans', {'soldier': None, **{k: [n for n in M['kinds'][k]['pos'] if n not in ('lash', 'tongue')] for k in SQUAD}})
