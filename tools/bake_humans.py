#!/usr/bin/env python3
"""由 MakeHuman 的 CC0 人體資料（base.obj、targets、骨架權重）烘出遊戲用的角色網格。

用法：python3 tools/bake_humans.py <makehuman/makehuman/data>
輸出：src/assets/humans.bin、src/assets/humans.json
只讀取 CC0 資產，不使用 MakeHuman 的 AGPL 程式碼與動畫。
"""
import json, os, re, sys
import numpy as np

D = sys.argv[1]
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
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, int(a.size)]
mesh = {}
for p, (name, sub) in PARTS.items():
    src, uv, tri = build(grid(name), sub); n = len(src)
    w = np.stack([weights[list(s)].mean(axis=0) for s in src]); top = np.argsort(-w, axis=1)[:, :4]; tw = np.take_along_axis(w, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
    tw = np.round(tw * 255).astype(int); tw[:, 0] += 255 - tw.sum(1)
    # 同位置的頂點共用法線（UV 接縫處不會出現裂痕）
    weld, wid = {}, []
    for s in src: wid.append(weld.setdefault(s, len(weld)))
    mesh[p] = (src, tri)
    meta['parts'][p] = {'n': n, 'index': put(tri.astype(np.uint16)), 'uv': put(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16)), 'bone': put(top.astype(np.uint8)), 'weight': put(tw.astype(np.uint8)), 'weld': put(np.array(wid).astype(np.uint16))}
    print(p, n, len(tri))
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
    rest, tip = np.array([J(h) for h in heads]), np.array([J(t) for t in tails]); lo, hi = P.min(0) - .01, P.max(0) + .01
    info = {'lo': lo.tolist(), 'hi': hi.tolist(), 'height': float(P[body, 1].max()), 'eyeC': np.round(P[np.unique([v for f in groups['helper-l-eye'] for v, _ in f])].mean(0), 5).tolist(), 'rest': np.round(rest, 5).tolist(), 'tip': np.round(tip, 5).tolist(), 'pos': {}}
    for p, (src, tri) in mesh.items():
        q = np.stack([P[list(s)].mean(axis=0) for s in src]); q = smooth(q, rest[order.index('foot.L')][1] + .03) if p == 'cloth' else q; info['pos'][p] = put(np.round((q - lo) / (hi - lo) * 65535).astype(np.uint16))
    meta['kinds'][k] = info; print(k, round(info['height'], 3))
os.makedirs(OUT, exist_ok=True); open(f'{OUT}/humans.bin', 'wb').write(blob); json.dump(meta, open(f'{OUT}/humans.json', 'w'), separators=(',', ':')); print(len(blob))
