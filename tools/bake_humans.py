#!/usr/bin/env python3
"""由 MakeHuman 的 CC0 人體資料（base.obj、targets、骨架權重）烘出遊戲用的角色網格。

用法：python3 tools/bake_humans.py <makehuman/makehuman/data> <ara3d-data/assets>
輸出：src/assets/humans.bin、src/assets/humans.json、src/assets/tex/*.webp（頭髮、眉毛）、tools/tex/*.webp（烘焙貼圖用；之後再執行 node tools/bake_maps.mjs）
第二個參數是 npm 套件 ara3d-data（CC0-1.0）的 assets 目錄，內含 MakeHuman 官方的皮膚、衣物、鞋、髮片與牙齒。
只讀取 CC0 資產，不使用 MakeHuman 的 AGPL 程式碼，也不使用該套件內的動作捕捉資料。
"""
import gzip, json, os, re, struct, sys
import numpy as np
from PIL import Image

D, X = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets')

# ── 讀取 ──
V, VT, groups, g = [], [], {}, None
for l in open(f'{D}/3dobjs/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('vt '): VT.append([float(x) for x in l.split()[1:3]])
    elif l.startswith('g '): g = l.split()[1]
    elif l.startswith('f '): groups.setdefault(g, []).append([tuple(int(i) - 1 for i in q.split('/')) for q in l.split()[1:]])
V, VT = np.array(V), np.array(VT)
def target(p):
    a = np.zeros_like(V)
    for l in open(f'{D}/targets/{p}.target'):
        if l[0] != '#' and l.strip(): q = l.split(); a[int(q[0])] = [float(x) for x in q[1:4]]
    return a
rig = json.load(open(f'{D}/rigs/default.mhskel')); W = json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']

# ── 骨架精簡：臉部併入頭與下顎，腳趾併成一節 ──
KEEP = {'root': 'hips', 'spine05': 'spine1', 'spine03': 'spine2', 'spine01': 'chest', 'neck01': 'neck', 'head': 'head', 'jaw': 'jaw'}
for s in 'LR':
    KEEP |= {f'clavicle.{s}': f'clav{s}', f'upperarm01.{s}': f'arm{s}', f'lowerarm01.{s}': f'fore{s}', f'lowerarm02.{s}': f'twist{s}', f'wrist.{s}': f'hand{s}',
             f'upperleg01.{s}': f'thigh{s}', f'lowerleg01.{s}': f'shin{s}', f'foot.{s}': f'foot{s}', f'toe1-1.{s}': f'toe{s}', f'eye.{s}': f'eye{s}'}
    for f in range(1, 6):
        for j in range(1, 4): KEEP[f'finger{f}-{j}.{s}'] = f'f{f}{j}{s}'
B = rig['bones']
def owner(b):
    m = re.match(r'toe\d-\d\.(.)', b)
    if m: return f'toe{m[1]}'
    while b not in KEEP: b = B[b]['parent']
    return KEEP[b]
order = []
def visit(k):
    if k in KEEP: order.append(k)
    for c in sorted(B):
        if B[c]['parent'] == k: visit(c)
visit('root')
names = [KEEP[k] for k in order]; bid = {n: i for i, n in enumerate(names)}
parents = [-1 if k == 'root' else bid[owner(B[k]['parent'])] for k in order]
weights = np.zeros((len(V), len(names)))
for b, ws in W.items():
    i = bid[owner(b)]
    for v, w in ws: weights[int(v), i] += w

# ── 角色 ──
M = lambda sex, age, mus, wei: f'macrodetails/universal-{sex}-{age}-{mus}muscle-{wei}weight'
def both(p, k): return [(f'{p % s}', k) for s in 'lr']
FACE = [('expression/units/caucasian/mouth-open', .55), ('expression/units/caucasian/mouth-retraction', .3)]
SPEC = {
  'soldier': [(M('male', 'young', 'average', 'average'), .5), (M('male', 'young', 'max', 'average'), .5), ('macrodetails/caucasian-male-young', 1), ('macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions', .6)],
  'walker': [(M('male', 'old', 'average', 'average'), .4), (M('male', 'young', 'average', 'min'), .6), ('macrodetails/caucasian-male-old', .45), ('macrodetails/caucasian-male-young', .55), *both('cheek/%s-cheek-volume-decr', 1), *both('eyes/%s-eye-bag-incr', .8), *both('eyes/%s-eye-push1-in', .5), *FACE],
  'walkerf': [(M('female', 'young', 'min', 'min'), .5), (M('female', 'young', 'average', 'average'), .5), ('macrodetails/caucasian-female-young', .7), ('macrodetails/caucasian-female-old', .3), *both('cheek/%s-cheek-volume-decr', .9), *both('eyes/%s-eye-bag-incr', .7), ('expression/units/caucasian/mouth-open', .4)],
  'runner': [(M('male', 'young', 'max', 'min'), .7), (M('male', 'young', 'average', 'min'), .3), ('macrodetails/african-male-young', .4), ('macrodetails/caucasian-male-young', .6), *both('cheek/%s-cheek-volume-decr', 1.2), ('expression/units/caucasian/mouth-open', .8), ('expression/units/caucasian/mouth-retraction', .7), ('forehead/forehead-temple-decr', .8)],
  'crawler': [(M('male', 'old', 'min', 'min'), 1), ('macrodetails/caucasian-male-old', 1), *both('cheek/%s-cheek-volume-decr', 1.5), *both('cheek/%s-cheek-inner-decr', 1), *both('armslegs/%s-lowerarm-scale-vert-incr', 1), *both('armslegs/%s-hand-fingers-length-incr', 1), ('expression/units/caucasian/mouth-open', 1), ('nose/nose-compression-compress', 1)],
  'spitter': [(M('male', 'young', 'min', 'max'), 1), ('macrodetails/caucasian-male-old', .6), ('macrodetails/caucasian-male-young', .4), ('stomach/stomach-pregnant-incr', 1), ('neck/neck-double-incr', 1), ('neck/neck-scale-depth-incr', .7), ('expression/units/caucasian/mouth-open', 1.1), *both('eyes/%s-eye-bag-incr', 1)],
  'brute': [(M('male', 'young', 'max', 'max'), .5), (M('male', 'young', 'max', 'average'), .5), ('macrodetails/caucasian-male-young', 1), ('torso/torso-vshape-incr', .6), ('torso/torso-scale-horiz-incr', .6), *both('armslegs/%s-upperarm-shoulder-muscle-incr', 1), ('neck/neck-scale-horiz-incr', .7), ('expression/units/caucasian/mouth-open', .4), ('macrodetails/height/male-young-maxmuscle-averageweight-maxheight', .5)],
  'tyrant': [(M('male', 'young', 'max', 'average'), 1.15), ('macrodetails/caucasian-male-old', .5), ('macrodetails/caucasian-male-young', .5), ('torso/torso-vshape-incr', 1), ('torso/torso-muscle-dorsi-incr', 1), ('torso/torso-muscle-pectoral-incr', 1), *both('armslegs/%s-upperarm-shoulder-muscle-incr', 1), *both('armslegs/%s-lowerarm-scale-vert-incr', 1), *both('armslegs/%s-hand-scale-incr', 1), *both('cheek/%s-cheek-volume-decr', 1.4), ('expression/units/caucasian/mouth-open', .9), ('expression/units/caucasian/mouth-retraction', .9), ('nose/nose-compression-compress', 1), ('macrodetails/height/male-young-maxmuscle-averageweight-maxheight', 1), ('head/head-scale-horiz-decr', .5)],
}

# 隊員：四種族裔各一男一女。手臂骨架一律與 soldier 相同，握槍與換彈的姿勢才能共用
def person(sex, eth, mus, *more): return [(M(sex, 'young', 'average', 'average'), 1 - mus), (M(sex, 'young', 'max', 'average'), mus), *[(f'macrodetails/{e}-{sex}-young', w) for e, w in eth.items()], (f'macrodetails/proportions/{sex}-young-averagemuscle-averageweight-idealproportions', .6), *more]
SQUAD = {
  'eu_f': person('female', {'caucasian': 1}, .4, ('nose/nose-point-up', .3), ('chin/chin-width-decr', .3)),
  'af_m': person('male', {'african': 1}, .75, ('chin/chin-width-incr', .35), ('neck/neck-scale-horiz-incr', .3)),
  'af_f': person('female', {'african': 1}, .4, *both('cheek/%s-cheek-bones-incr', .4)),
  'as_m': person('male', {'asian': 1}, .4, ('head/head-oval', .3)),
  'as_f': person('female', {'asian': 1}, .3, ('head/head-oval', .3), ('chin/chin-width-decr', .2)),
  'sa_m': person('male', {'caucasian': .6, 'african': .25, 'asian': .15}, .5, ('nose/nose-hump-incr', .5), ('nose/nose-scale-depth-incr', .35), ('eyebrows/eyebrows-trans-down', .3)),
  'la_f': person('female', {'caucasian': .5, 'asian': .3, 'african': .2}, .4, ('mouth/mouth-lowerlip-volume-incr', .4), *both('cheek/%s-cheek-bones-incr', .3)),
}
SPEC |= SQUAD
HAIR = {'eu_f': 'ponytail01', 'af_f': 'afro01', 'as_m': 'short04', 'as_f': 'toigo_blunt_bob_with_bangs', 'la_f': 'braid01'}; BROW = {'eu_f': 2, 'af_m': 1, 'af_f': 2, 'as_m': 1, 'as_f': 3, 'sa_m': 4, 'la_f': 2}

# ── 穿戴：(素材檔, 取用範圍)；top 為上半身的連通塊、bot 為下半身 ──
WEAR = {
  'soldier': {'cloth': [('outfit_male_casualsuit03', 'all')], 'shoes': 'shoes_shoes04', 'brow': 'eyebrows_eyebrow001'},
  'walker': {'cloth': [('outfit_male_casualsuit03', 'all')], 'shoes': 'shoes_shoes01', 'hair': 'hair_short02', 'brow': 'eyebrows_eyebrow001'},
  'walkerf': {'cloth': [('outfit_female_casualsuit01', 'all')], 'shoes': 'shoes_shoes02', 'hair': 'hair_bob02', 'brow': 'eyebrows_eyebrow002'},
  'runner': {'cloth': [('outfit_male_casualsuit06', 'bot')], 'hair': 'hair_short04', 'brow': 'eyebrows_eyebrow004'},
  'crawler': {'cloth': [('outfit_male_casualsuit05', 'all')], 'hair': 'hair_short04', 'brow': 'eyebrows_eyebrow003'},
  'spitter': {'cloth': [('outfit_male_worksuit01', 'all')], 'shoes': 'shoes_shoes02', 'brow': 'eyebrows_eyebrow003'},
  'brute': {'cloth': [('outfit_male_casualsuit03', 'all')], 'shoes': 'shoes_shoes04', 'brow': 'eyebrows_eyebrow001'},
  'tyrant': {'cloth': [('outfit_male_casualsuit02', 'bot')]},
}
WEAR |= {k: {**WEAR['soldier'], 'brow': f'eyebrows_eyebrow00{BROW[k]}', **({'hair': f'hair_{HAIR[k]}'} if k in HAIR else {})} for k in SQUAD}
def pack(name):
    b = gzip.open(f'{X}/proxies/{name}.pack').read(); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = (8 + n + 3) // 4 * 4
    T = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint8Array': 'u1', 'Uint16Array': '<u2'}
    return h['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], o + a['offset']) for a in h['arrays']}
class Proxy:
    def __init__(self, name, which='all'):
        m, a = pack(name); self.ref = a['refs'].reshape(-1, 3).astype(int); self.w = a['weights'].reshape(-1, 3); self.off = a['offsets'].reshape(-1, 3); self.scale = m['scale']; self.hide = a['deleteVerts'].astype(int)
        sz = a['faceSizes'].astype(int); fv = a['faceVerts'].astype(int); ft = a['faceUVs'].astype(int); uv = a['uvs'].reshape(-1, 2); o = 0; F = []
        for n in sz: F.append((fv[o:o + n], ft[o:o + n])); o += n
        if which != 'all':
            par = list(range(len(self.ref)))
            def fd(x):
                while par[x] != x: par[x] = par[par[x]]; x = par[x]
                return x
            for v, _ in F:
                for k in v[1:]: par[fd(int(k))] = fd(int(v[0]))
            P = self.fit(V); r = np.array([fd(i) for i in range(len(P))]); y = {q: P[r == q, 1].mean() for q in set(r)}; F = [f for f in F if (y[r[f[0][0]]] > 1.5) == (which == 'top')]
            lim = P[np.unique(np.concatenate([f[0] for f in F])), 1]; self.hide = np.array([h for h in self.hide if (V[h, 1] < lim.max() - .3 if which == 'bot' else V[h, 1] > lim.min() + .3)], int)
        key, self.src, UV, tri = {}, [], [], []
        for v, t in F:
            c = []
            for a_, b_ in zip(v, t):
                k = (int(a_), int(b_))
                if k not in key: key[k] = len(self.src); self.src.append(int(a_)); UV.append(uv[b_])
                c.append(key[k])
            for i in range(1, len(c) - 1): tri.append([c[0], c[i], c[i + 1]])
        self.uv, self.tri = np.array(UV), np.array(tri)
    def fit(self, P): return (P[self.ref] * self.w[..., None]).sum(1) + self.off * np.array([abs(P[p][i] - P[q][i]) / d for i, (p, q, d) in enumerate(self.scale)])
    def weights(self): return (weights[self.ref] * np.maximum(self.w, 0)[..., None]).sum(1)[self.src]

# ── 網格：身體、衣物層（貼身衣細分一次）、牙齒、舌頭、眼球 ──
def grid(name):
    f = [q for k in groups for q in groups[k] if re.fullmatch(name, k)] if isinstance(name, str) else name
    return f
def build(faces, sub):
    """回傳：權重矩陣（稀疏：每個輸出頂點由哪些基底頂點平均）、uv、三角形"""
    key, src, uv, quads = {}, [], [], []
    def add(vs, t):
        k = (vs, t)
        if k not in key: key[k] = len(src); src.append(vs); uv.append(t)
        return key[k]
    for f in faces:
        c = [((v,), tuple(VT[t])) for v, t in f]
        if not sub: quads.append([add(*q) for q in c]); continue
        mid = lambda a, b: (tuple(sorted(a[0] + b[0])), tuple((np.array(a[1]) + np.array(b[1])) / 2))
        n = len(c); m = [mid(c[i], c[(i + 1) % n]) for i in range(n)]; ce = (tuple(sorted(v for q in c for v in q[0])), tuple(np.mean([q[1] for q in c], axis=0)))
        for i in range(n): quads.append([add(*c[i]), add(*m[i]), add(*ce), add(*m[i - 1])])
    tri = []
    for q in quads: tri += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] if len(q) == 4 else [[q[0], q[1], q[2]]]
    return src, np.array(uv), np.array(tri)
PARTS = {'body': ('body', False), 'cloth': ('helper-tights', True), 'teeth': (r'helper-(upper|lower)-teeth', False), 'tongue': ('helper-tongue', False), 'eyes': (r'helper-[lr]-eye', False), 'lash': (r'helper-[lr]-eyelashes-[12]', False)}
meta, blob = {'bones': names, 'parents': parents, 'parts': {}, 'kinds': {}}, bytearray()
def skin4(w):
    top = np.argsort(-w, axis=1)[:, :4]; tw = np.take_along_axis(w, top, 1); tw = np.round(tw / np.maximum(tw.sum(1, keepdims=True), 1e-9) * 255).astype(int); tw[:, 0] += 255 - tw.sum(1); return top, tw
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, int(a.size)]
mesh = {}
for p, (name, sub) in PARTS.items():
    src, uv, tri = build(grid(name), sub); n = len(src)
    w = np.stack([weights[list(s)].mean(axis=0) for s in src]); top, tw = skin4(w)
    # 同位置的頂點共用法線（UV 接縫處不會出現裂痕）
    weld, wid = {}, []
    for s in src: wid.append(weld.setdefault(s, len(weld)))
    mesh[p] = (src, tri)
    meta['parts'][p] = {'n': n, 'index': put(tri.astype(np.uint16)), 'uv': put(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16)), 'bone': put(top.astype(np.uint8)), 'weight': put(tw.astype(np.uint8)), 'weld': put(np.array(wid).astype(np.uint16))}
    print(p, n, len(tri))
prox = {}
def proxy(name, which='all'):
    k = name if which == 'all' else f'{name}.{which}'
    if k not in prox:
        q = prox[k] = Proxy(name, which); top, tw = skin4(q.weights()); wid = {}
        meta['parts'][k] = {'n': len(q.src), 'index': put(q.tri.astype(np.uint16)), 'uv': put(np.round(np.clip(q.uv, 0, 1) * 65535).astype(np.uint16)), 'bone': put(top.astype(np.uint8)), 'weight': put(tw.astype(np.uint8)), 'weld': put(np.array([wid.setdefault(v, len(wid)) for v in q.src]).astype(np.uint16))}; print(k, len(q.src), len(q.tri))
    return k, prox[k]
# 衣物平滑：布料不會貼出肌肉線條；腳（鞋）保持原形
def smoother():
    src, tri = mesh['cloth']; weld = {}; wid = np.array([weld.setdefault(s, len(weld)) for s in src]); n = len(weld); e = np.unique(np.sort(np.concatenate([wid[tri[:, [0, 1]]], wid[tri[:, [1, 2]]], wid[tri[:, [2, 0]]]]), axis=1), axis=0); deg = np.bincount(e.ravel(), minlength=n)[:, None]
    first = np.zeros(n, int); first[wid] = np.arange(len(wid)); bd = np.zeros(n, bool)
    def f(q, foot, it=14):
        a = q[first]; k = np.clip((a[:, 1:2] - foot) / .08, 0, 1) * .6
        for _ in range(it):
            m = np.zeros_like(a); np.add.at(m, e[:, 0], a[e[:, 1]]); np.add.at(m, e[:, 1], a[e[:, 0]]); a = a + (m / deg - a) * k
        return a[wid]
    return f
smooth = smoother()
heads = [B[k]['head'] for k in order]; tails = [B[k]['tail'] for k in order]
for k, spec in SPEC.items():
    P = V.copy()
    for t, a in spec: P += target(t) * a
    P /= 10; J = lambda n: P[rig['joints'][n]].mean(axis=0)
    body = np.unique([v for f in groups['body'] for v, _ in f]); lo = P[body, 1].min(); P[:, 1] -= lo
    rest, tip = np.array([J(h) for h in heads]), np.array([J(t) for t in tails])
    if k == 'soldier': base = (P.copy(), rest, tip)
    if k in SQUAD: # 換上 soldier 的手臂（女性略細），並統一身高
        s = (1.70 if '_f' in k else {'af_m': 1.79, 'as_m': 1.72}.get(k, 1.75)) / P[body, 1].max(); P *= s; rest *= s; tip *= s; P0, r0, t0 = base
        for side in 'LR':
            c = [i for i, n in enumerate(names) if n[-1] == side and re.match(r'arm|fore|twist|hand|f\d', n)]; a = bid[f'arm{side}']; move = rest[a] - r0[a]; w = weights[:, c].sum(1)[:, None]; Q = P0 + move
            if '_f' in k:
                h = bid[f'hand{side}']; d = r0[h] - r0[a]; L = np.linalg.norm(d); d = d / L; t = (Q - rest[a]) @ d; ax = rest[a] + t[:, None] * d; Q = Q + (ax - Q) * (.13 * np.clip((L * .92 - t) / .12, 0, 1))[:, None]
            P = P * (1 - w) + Q * w; rest[c] = r0[c] + move; tip[c] = t0[c] + move
    worn = {}; hide = set()
    for slot, it in {**WEAR[k], 'teeth': 'teeth_teeth_base'}.items():
        if (k == 'soldier' or k in SQUAD) and slot == 'teeth': continue
        worn[slot] = []
        for name, which in (it if isinstance(it, list) else [(it, 'all')]): n, q = proxy(name, which); worn[slot].append(n); hide |= set() if k in SQUAD and slot == 'hair' else set(q.hide.tolist())
    fits = {n: prox[n].fit(P)[prox[n].src] for l in worn.values() for n in l}; lo, hi = np.minimum(P.min(0), np.min([f.min(0) for f in fits.values()], 0)) - .01, np.maximum(P.max(0), np.max([f.max(0) for f in fits.values()], 0)) + .01
    info = {'lo': lo.tolist(), 'hi': hi.tolist(), 'height': float(P[body, 1].max()), 'eyeC': np.round(P[np.unique([v for f in groups['helper-l-eye'] for v, _ in f])].mean(0), 5).tolist(), 'rest': np.round(rest, 5).tolist(), 'tip': np.round(tip, 5).tolist(), 'pos': {}}
    for p, (src, tri) in mesh.items():
        q = np.stack([P[list(s)].mean(axis=0) for s in src]); q = smooth(q, rest[order.index('foot.L')][1] + .03) if p == 'cloth' else q; info['pos'][p] = put(np.round((q - lo) / (hi - lo) * 65535).astype(np.uint16))
    for n, q in fits.items(): info['pos'][n] = put(np.round((q - lo) / (hi - lo) * 65535).astype(np.uint16))
    info['wear'] = worn; info['hide'] = put(np.array([v[0] in hide for v in mesh['body'][0]]).astype(np.uint8))
    meta['kinds'][k] = info; print(k, round(info['height'], 3))
os.makedirs(OUT, exist_ok=True); open(f'{OUT}/humans.bin', 'wb').write(blob); json.dump(meta, open(f'{OUT}/humans.json', 'w'), separators=(',', ':')); print(len(blob))

# ── 貼圖 ──
TEX = {'skin_runner': ('skin_young_caucasian_male_bare', 1536), 'stripe': ('outfit_male_casualsuit03', 1536), 'stripe_n': ('outfit_male_casualsuit03_normal', 1024), 'jean': ('outfit_male_casualsuit02', 1024), 'jean_n': ('outfit_male_casualsuit02_normal', 1024), 'shoe4': ('outfit_shoes04', 768), 'teeth': ('teeth_teeth_base', 512), **{f'brow{i}': (f'eyebrows_eyebrow00{i}', 256) for i in (1, 2, 3, 4)}}
TEX |= {f'hair_{h}': (f'hair_{h}_dye', 1024) for h in HAIR.values()}
os.makedirs(f'{OUT}/tex', exist_ok=True); total = 0
for k, (f, n) in TEX.items():
    src = next(q for q in (f'{X}/textures/{f}.png', f'{X}/textures/{f}.jpg') if os.path.exists(q)); im = Image.open(src); im = im.convert('RGBA' if 'transparency' in im.info or im.mode == 'RGBA' else 'RGB').resize((n, n), Image.LANCZOS); p = f'{OUT}/tex/{k}.webp' if k.startswith(('hair', 'bob', 'brow')) else f'{HERE}/tex/{k}.webp'; im.save(p, quality=82 if k.endswith('_n') else 78, method=6); total += os.path.getsize(p)
# 隊員的皮膚只留頭、頸與手，其餘塗成素色
for k, f in {'eu_f': 'young_caucasian_female', 'af_m': 'young_african_male', 'af_f': 'young_african_female', 'as_m': 'young_asian_male', 'as_f': 'young_asian_female', 'sa_m': 'middleage_caucasian_male', 'la_f': 'young_caucasian_female2'}.items():
    im = Image.open(f'{X}/textures/skin_{f}_bare.jpg').convert('RGB').resize((2048, 2048), Image.LANCZOS); flat = Image.new('RGB', im.size, im.resize((64, 64), Image.BOX).getpixel((22, 14)))
    for q in [(1290, 360, 2048, 1750), (250, 0, 1300, 330), (760, 1640, 1560, 2048)]: flat.paste(im.crop(q), q[:2])
    flat.save(f'{HERE}/tex/skin_{k}.webp', quality=84, method=6)
print('textures', total)
