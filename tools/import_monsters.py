"""把下載的 GLB 怪物轉成遊戲用的網格與貼圖原稿 → src/assets/ext/<名稱>.bin/.json、tools/tex/<名稱>_{a,n,r}.webp
用法：python3 -I tools/import_monsters.py <GLB 目錄> [怪物…]
需要 numpy、scipy、Pillow；walker2 另需 xatlas 與 fast_simplification，減面需 npm 套件 meshoptimizer（可用環境變數 PYLIB、NODE_LIB 指定安裝位置）。
有骨架的模型沿用原權重；沒有骨架的依 JOINTS 手動定出的關節自動計算權重。之後執行 node tools/bake_maps.mjs <怪物>。"""
import io, json, os, re, struct, subprocess, sys
sys.path[:0] = [p for p in [os.environ.get('PYLIB')] if p]
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, diags, identity
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); META = json.load(open(ROOT + '/src/assets/humans.json')); WEAR, HUM = json.load(open(ROOT + '/tools/garments.json')), open(ROOT + '/tools/garments.bin', 'rb').read()
BONES, PARENTS = META['bones'], META['parents']; ID = {b: i for i, b in enumerate(BONES)}; A3 = np.array
Image.MAX_IMAGE_PIXELS = None

# ── 讀 GLB ──
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
class Glb:
    def __init__(s, p):
        b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.j = json.loads(b[20:20 + n]); s.b = b[28 + n:]; s.par = [-1] * len(s.j['nodes']); s.w = {}
        for i, q in enumerate(s.j['nodes']):
            for c in q.get('children', []): s.par[c] = i
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); w = t.itemsize * c; st = v.get('byteStride') or w
        r = np.lib.stride_tricks.as_strided(np.frombuffer(s.b, np.uint8, offset=o, count=st * (a['count'] - 1) + w), (a['count'], w), (st, 1)).copy().view(t).reshape(a['count'], c); return r / np.float32(np.iinfo(t).max) if a.get('normalized') else r
    def world(s, i):
        if i < 0: return np.eye(4)
        if i not in s.w:
            q = s.j['nodes'][i]
            if 'matrix' in q: m = A3(q['matrix'], float).reshape(4, 4).T
            else:
                x, y, z, w = q.get('rotation', [0, 0, 0, 1]); m = np.eye(4); m[:3, :3] = A3([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * A3(q.get('scale', [1, 1, 1])); m[:3, 3] = q.get('translation', [0, 0, 0])
            s.w[i] = s.world(s.par[i]) @ m
        return s.w[i]
    def img(s, t, mode='RGB'):
        v = s.j['bufferViews'][s.j['images'][s.j['textures'][t['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(s.b[o:o + v['byteLength']])).convert(mode)
    def material(s, i):
        """統一成底色、法線、粗糙度；凹處遮蔽直接壓進底色"""
        m = s.j['materials'][i]; p = m.get('pbrMetallicRoughness', {}); q = m.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness', {}); c = p.get('baseColorTexture') or q.get('diffuseTexture'); a = s.img(c, 'RGBA') if c else Image.new('RGBA', (8, 8), tuple(int(255 * x ** (1 / 2.2)) for x in p.get('baseColorFactor', [1, 1, 1, 1])[:3]) + (255,))
        n = s.img(m['normalTexture']) if 'normalTexture' in m else Image.new('RGB', (8, 8), (128, 128, 255)); r = s.img(p['metallicRoughnessTexture']).split()[1] if 'metallicRoughnessTexture' in p else Image.eval(s.img(q['specularGlossinessTexture'], 'RGBA').split()[3], lambda x: 255 - x) if 'specularGlossinessTexture' in q else Image.new('L', (8, 8), 160)
        if 'occlusionTexture' in m: ao = np.asarray(s.img(m['occlusionTexture']).split()[0].resize(a.size), float)[..., None] / 255; x = np.asarray(a).astype(float); x[..., :3] *= .35 + .65 * ao; a = Image.fromarray(x.astype(np.uint8))
        return a, n, r
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-20)
def weld(P): return np.unique(np.round(P / np.ptp(P, axis=0).max() * 2e5).astype(np.int64), axis=0, return_index=True, return_inverse=True)[1:]
def vnormals(P, F, w=None):
    if w is None: w = weld(P)[1].ravel()
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); acc = np.zeros((w.max() + 1, 3)); [np.add.at(acc, w[F[:, k]], n) for k in range(3)]; return unit(acc)[w]
def compact(F, *a): u, i = np.unique(F, return_inverse=True); return i.reshape(-1, 3), [x[u] for x in a]
def laplace(P, F):
    """餘切拉普拉斯（負權重截去）與頂點面積"""
    n = len(P); I, J, W = [], [], []
    for k in range(3): a, b, c = P[F[:, k]], P[F[:, (k + 1) % 3]], P[F[:, (k + 2) % 3]]; u, v = b - a, c - a; w = np.clip((u * v).sum(1) / (np.linalg.norm(np.cross(u, v), axis=1) + 1e-12), .02, 20) / 2; I += [F[:, (k + 1) % 3], F[:, (k + 2) % 3]]; J += [F[:, (k + 2) % 3], F[:, (k + 1) % 3]]; W += [w, w]
    M = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr(); area = np.zeros(n); t = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 6; [np.add.at(area, F[:, k], t) for k in range(3)]; return diags(np.asarray(M.sum(1)).ravel()) - M, np.maximum(area, 1e-9)

# ── 骨架 ──
def mixamo(n):
    n = re.sub(r'_\d+$', '', n); q = {'Left': 'L', 'Right': 'R'}; m = {'Hips': 'hips', 'Spine': 'spine1', 'Spine1': 'spine2', 'Spine2': 'chest', 'Neck': 'neck', 'Head': 'head'}
    for s, e in q.items():
        m.update({s + 'UpLeg': 'thigh' + e, s + 'Leg': 'shin' + e, s + 'Foot': 'foot' + e, s + 'ToeBase': 'toe' + e, s + 'Shoulder': 'clav' + e, s + 'Arm': 'arm' + e, s + 'ForeArm': 'fore' + e, s + 'Hand': 'hand' + e}); m.update({f'{s}Hand{f}{k}': f'f{i + 1}{k}{e}' for i, f in enumerate(['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for k in (1, 2, 3)})
    return m.get(n)
def rigify(n):
    n = re.sub(r'_\d+$', '', n); e = {'l': 'L', 'r': 'R'}.get(n[-1], ''); return {'root.x': 'hips', 'spine_01.x': 'spine1', 'spine_03.x': 'spine2', 'spine_04.x': 'chest', 'c_subneck_1.x': 'neck', 'head.x': 'head'}.get(n) or (lambda q: q and q + e)({'shoulder': 'clav', 'arm_stretch': 'arm', 'forearm_stretch': 'fore', 'hand': 'hand', 'thigh_stretch': 'thigh', 'leg_stretch': 'shin', 'foot': 'foot', 'toes_01': 'toe', 'arm_twist': '=arm', 'forearm_twist': '=twist', 'leg_twist': '=shin', 'thigh_twist': '=thigh'}.get(n[:-2]))
def basehuman(n):
    n = re.sub(r'^Base Human|_\d+$', '', n); c = {'Pelvis': 'hips', 'Spine1': 'spine1', 'Spine3': 'spine2', 'Ribcage': 'chest', 'Neck1': 'neck', 'Head': 'head'}
    if n in c: return c[n]
    m = re.match(r'^([LR])(Thigh|Calf|Foot|Collarbone|Upperarm1|Forearm1|Forearm3|Palm|Digit(\d)([123]))$', n)
    if m: return ({'Thigh': 'thigh', 'Calf': 'shin', 'Foot': 'foot', 'Collarbone': 'clav', 'Upperarm1': 'arm', 'Forearm1': 'fore', 'Forearm3': '=twist', 'Palm': 'hand'}.get(m[2]) or f'f{m[3]}{m[4]}') + m[1]
    return {'FootBone002': 'toeL', 'FootBone001': 'toeR'}.get(n)
def biped(n):
    n = re.sub(r'^Bip001 |_\d+$', '', n); c = {'Pelvis': 'hips', 'Spine': 'spine1', 'Spine1': 'spine2', 'Spine2': 'chest', 'Neck': 'neck', 'Head': 'head'}
    if n in c: return c[n]
    m = re.match(r'^([LR]) (Clavicle|UpperArm|Forearm|Hand|Thigh|Calf|Foot|Toe0|Finger([012])([12]?))$', n) # 只有三指：拇指、食指、無名指
    return m and ({'Clavicle': 'clav', 'UpperArm': 'arm', 'Forearm': 'fore', 'Hand': 'hand', 'Thigh': 'thigh', 'Calf': 'shin', 'Foot': 'foot', 'Toe0': 'toe'}.get(m[2]) or f"f{ {'0': 1, '1': 2, '2': 4}[m[3]] }{int(m[4] or 0) + 1}") + m[1]
def rigdef(n):
    n = re.sub(r'_\d+$', '', n); c = {'DEF-spine': 'hips', 'DEF-spine.001': 'spine1', 'DEF-spine.002': 'spine2', 'DEF-spine.003': 'chest', 'DEF-spine.004': 'neck', 'DEF-spine.005': '=neck', 'DEF-spine.006': 'head', 'ORG-face': '=head', 'ORG-spine.004': '=neck', 'ORG-spine.005': '=neck', 'ORG-spine.006': '=head', 'ORG-spine.003': '=chest', 'ORG-spine': '=hips'}
    if n in c: return c[n]
    if n == 'DEF-jaw': return 'jaw'
    if re.match(r'DEF-(jaw|chin|lip\.B|tongue)', n): return '=jaw'
    m = re.match(r'^(?:DEF|ORG)-(shoulder|upper_arm|forearm|hand|thigh|shin|foot|toe|breast|palm\.0\d|pelvis)\.([LR])(\.001)?$', n)
    if m: b = {'shoulder': 'clav', 'upper_arm': 'arm', 'forearm': 'fore', 'breast': '=chest', 'pelvis': '=hips'}.get(m[1], '=hand' if m[1][:4] == 'palm' else m[1]); b = '=' + b if n[:3] == 'ORG' and b[0] != '=' else b; b = {'fore': '=twist'}.get(b, '=' + b) if m[3] else b; return b + m[2] if b[1:] not in ('chest', 'hips') else b
    m = re.match(r'^DEF-(thumb|f_index|f_middle|f_ring|f_pinky)\.0([123])\.([LR])$', n)
    return m and f"f{['thumb', 'f_index', 'f_middle', 'f_ring', 'f_pinky'].index(m[1]) + 1}{m[2]}{m[3]}"
def mirror(j):
    o = {}
    for k, v in j.items():
        if k.endswith('L') and not k[:-1] == '': o[k] = v; o[k[:-1] + 'R'] = [-v[0], v[1], v[2]]
        else: o[k] = v
    return o
# 沒有骨架的模型：由正側面格線圖量得的關節（公尺；原點為外框中心、腳底）
JOINTS = {
    'walker2': mirror(dict(hips=[0, .93, -.06], spine1=[0, 1.04, -.07], spine2=[0, 1.17, -.08], chest=[0, 1.29, -.09], neck=[0, 1.47, -.07], head=[0, 1.56, -.04], clavL=[.04, 1.42, -.08], armL=[.19, 1.385, -.09], foreL=[.41, 1.355, -.05], handL=[.575, 1.34, .05], knuL=[.65, 1.33, .11], finL=[.715, 1.275, .17], thighL=[.10, .88, -.07], shinL=[.135, .49, -.055], footL=[.15, .10, -.10], toeL=[.16, .03, .02], eyeL=[.037, 1.622, .055])),
    # 原稿為邁步姿勢，量測後由 POSE 扳回直立
    'brute': dict(hips=[0, 1.15, .0], spine1=[0, 1.32, .07], spine2=[0, 1.50, .15], chest=[0, 1.66, .24], neck=[-.03, 1.84, .42], head=[-.06, 1.89, .55], eyeL=[-.02, 1.90, .70],
        clavL=[.10, 1.84, .30], armL=[.37, 1.79, .28], foreL=[.60, 1.47, .37], handL=[.58, 1.12, .60], knuL=[.56, 1.01, .64], finL=[.54, .84, .66], clavR=[-.12, 1.82, .30], armR=[-.38, 1.77, .27], foreR=[-.59, 1.44, .25], handR=[-.61, .97, .38], knuR=[-.59, .80, .42], finR=[-.52, .38, .45],
        thighL=[.15, 1.13, .02], shinL=[.20, .77, .49], footL=[.22, .15, .37], toeL=[.22, .04, .58], thighR=[-.15, 1.13, -.03], shinR=[-.22, .56, -.05], footR=[-.17, .24, -.62], toeR=[-.20, .05, -.50]),
    'tyrant': mirror(dict(hips=[0, 1.20, .04], spine1=[0, 1.33, .03], spine2=[0, 1.50, .01], chest=[0, 1.70, .0], neck=[0, 1.98, .12], head=[0, 2.05, .22], clavL=[.10, 1.96, -.02], armL=[.42, 1.84, .02], foreL=[.76, 1.52, .12], handL=[.94, 1.31, .18], knuL=[1.03, 1.16, .24], finL=[1.13, .94, .34], thighL=[.16, 1.12, .06], shinL=[.16, .68, .11], footL=[.16, .15, .03], toeL=[.20, .05, .26], eyeL=[.06, 2.10, .42])),
}
def complete(j, H):
    """補齊手指、扭轉骨、下顎與骨頭末端"""
    j = {k: A3(v, float) for k, v in j.items()}
    for s, q in (('L', 1), ('R', -1)):
        j.setdefault('twist' + s, (j['fore' + s] + j['hand' + s]) / 2); k, f = j.pop('knu' + s, None), j.pop('fin' + s, None)
        if 'f21' + s not in j:
            up = A3([0, 0, 1.]); d = unit(k - j['hand' + s]); side = unit(up - d * (up @ d)); L = np.linalg.norm(f - k)
            for n in range(1, 6): b = (k + side * (.018 * (3.5 - n)) * H / 1.75) if n > 1 else j['hand' + s] + side * .03; [j.__setitem__(f'f{n}{i}{s}', b + unit(f - k) * L * (i - 1) / 3) for i in (1, 2, 3)]
        for i in (1, 2, 3): j.setdefault(f'f3{i}{s}', (j[f'f2{i}{s}'] + j[f'f4{i}{s}']) / 2); j.setdefault(f'f5{i}{s}', j[f'f4{i}{s}'] + (j[f'f4{i}{s}'] - j[f'f2{i}{s}']) * .5)
        if 'toe' + s not in j: j['toe' + s] = j['foot' + s] * [1, .25, 1] + [0, 0, .11 * H / 1.75]
    h = j['head']; j.setdefault('jaw', h + [0, .02, .02]); j.setdefault('eyeL', h + [.032, .07, .09]); j.setdefault('eyeR', j['eyeL'] * [-1, 1, 1]); R = A3([j[b] for b in BONES]); T = []
    for i, b in enumerate(BONES): c = PARENTS.index(i) if i in PARENTS else -1; T.append(R[c] if c >= 0 and not re.match('head|hand', b) else A3([0, H, h[2]]) if b == 'head' else R[ID['f31' + b[-1]]] if b[:4] == 'hand' else R[PARENTS[i]] + (R[i] - R[PARENTS[i]]) * 1.8)
    return R, A3(T)
# 扳直：各骨頭在中立姿勢的朝向，沒列出的跟隨父骨頭；None 表示維持原本的世界朝向
POSE = {'brute': dict(hips=None, armL=[.62, -.95, .0], foreL=[.28, -1, .22], handL='=foreL', armR=[-.62, -.95, .0], foreR=[-.22, -1, .20], handR='=foreR', thighL=[.13, -1, .09], shinL=[.05, -1, -.07], footL=None, thighR=[-.13, -1, .09], shinR=[-.05, -1, -.07], footR=[-.02, -.11, .21], toeR=None, toeL=None)}
def align(a, b): a, b = unit(A3(a, float)), unit(A3(b, float)); v = np.cross(a, b); X = A3([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + X + X @ X / (1 + a @ b)
def straighten(P, ids, W, R, T, pose):
    nxt = {'arm': 'fore', 'fore': 'hand', 'thigh': 'shin', 'shin': 'foot', 'foot': 'toe'}; Q, R1, T1 = {}, R.copy(), T.copy()
    for i, b in enumerate(BONES):
        p = PARENTS[i]; v = pose.get(b, 0); q = Q[p] if p >= 0 else np.eye(3)
        Q[i] = q if v == 0 else np.eye(3) if v is None else Q[ID[v[1:]]] if isinstance(v, str) else align(R[ID[nxt[b[:-1]] + b[-1]]] - R[i], v); R1[i] = R1[p] + q @ (R[i] - R[p]) if p >= 0 else R[i]; T1[i] = R1[i] + Q[i] @ (T[i] - R[i])
    w = W / W.sum(1, keepdims=True); N = np.zeros_like(P)
    for k, i in enumerate(ids): N += w[:, k:k + 1] * ((P - R[i]) @ Q[i].T + R1[i])
    return N, R1, T1
# 頭部範圍（完成後的座標）：中心、半徑、漸變到幾倍半徑
SKULL = {'brute': ([-.052, 1.94, .53], [.15, .20, .16], 1.3), 'tyrant': ([0, 2.06, .33], [.17, .21, .17], 1.5)}
# 硬殼護具：沿骨軸包覆的弧形板，半徑取體表外緣後抹平，有厚度與導角。(名稱, 骨頭, 起點, 終點, 角度範圍°（0 為正面、正值朝角色左側）, 軸向範圍, 厚度, 間隙, 圓角)
PLATES = {'brute': [
    ('胸板', 'chest', 'spine1', 'chest', (-56, 34), (.62, 1.30), .018, .006, .30), ('背板', 'chest', 'spine1', 'chest', (128, 232), (.55, 1.30), .018, .004, .30),
    ('腹甲', 'spine1', 'spine1', 'chest', (-46, 46), (-.10, .58), .014, .008, .3), ('腹側右', 'spine1', 'spine1', 'chest', (-104, -54), (-.02, .42), .012, .008, .3), ('腹側左', 'spine1', 'spine1', 'chest', (54, 104), (-.02, .42), .012, .008, .3),
    ('腰帶', 'hips', 'hips', 'spine1', (0, 360), (.60, .92), .012, .006, 0), ('胸帶', 'chest', 'spine1', 'chest', (0, 360), (.80, .92), .007, .004, 0),
    ('右肩甲上', 'armR', 'armR', 'foreR', (-215, 35), (-.28, .20), .020, .022, .45), ('右肩甲中', 'armR', 'armR', 'foreR', (-205, 25), (.08, .44), .018, .014, .3), ('右肩甲下', 'armR', 'armR', 'foreR', (-195, 15), (.34, .68), .016, .008, .3),
    ('右臂甲', 'foreR', 'foreR', 'handR', (-190, 20), (.10, .86), .018, .010, .25), ('右臂帶上', 'foreR', 'foreR', 'handR', (0, 360), (.20, .29), .007, .004, 0), ('右臂帶下', 'foreR', 'foreR', 'handR', (0, 360), (.64, .73), .007, .004, 0),
    ('左臂甲', 'foreL', 'foreL', 'handL', (-20, 190), (.14, .88), .018, .010, .25), ('左臂帶', 'foreL', 'foreL', 'handL', (0, 360), (.44, .55), .007, .004, 0),
    ('左腿甲', 'thighL', 'thighL', 'shinL', (-40, 88), (.32, .84), .020, .012, .25), ('左腿帶', 'thighL', 'thighL', 'shinL', (0, 360), (.52, .62), .007, .004, 0), ('右腿甲', 'thighR', 'thighR', 'shinR', (-88, 40), (.32, .84), .020, .012, .25), ('右腿帶', 'thighR', 'thighR', 'shinR', (0, 360), (.52, .62), .007, .004, 0),
    ('左脛甲', 'shinL', 'shinL', 'footL', (-68, 68), (.02, .86), .020, .012, .25), ('左脛帶', 'shinL', 'shinL', 'footL', (0, 360), (.40, .49), .007, .004, 0), ('右脛甲', 'shinR', 'shinR', 'footR', (-68, 68), (.02, .86), .020, .012, .25), ('右脛帶', 'shinR', 'shinR', 'footR', (0, 360), (.40, .49), .007, .004, 0)]}
def plates(who, P, b, w, R, H):
    from scipy.ndimage import gaussian_filter, maximum_filter, distance_transform_edt
    out = []; main = b[np.arange(len(P)), w.argmax(1)]; CX, CY = 6, 4
    grp = lambda n: ['spine1', 'spine2', 'chest', 'hips', 'neck', 'clavL', 'clavR'] if n in ('hips', 'spine1', 'spine2', 'chest') else [n] + (['clav' + n[-1]] if n[:3] == 'arm' else ['twist' + n[-1]] if n[:4] == 'fore' else [])
    for k, (name, bone, a, c, ang, rng, th, gap, rd) in enumerate(PLATES[who]):
        A, B = R[ID[a]], R[ID[c]]; d = B - A; L = np.linalg.norm(d); d = d / L; f = unit(A3([0, 0, 1.]) - d * d[2]); up = d if d[1] > 0 else -d; s = np.cross(up, f); full = ang[1] - ang[0] >= 360; NX, NT = (28, 3) if full else (22, 12); cut = 78 if bone in ('chest', 'spine2', 'spine1', 'hips') else 85
        X = P[np.isin(main, [ID[g] for g in grp(bone)])] - A; t = X @ d / L; x, z = X @ s, X @ f; th_ = np.degrees(np.arctan2(x, z)) % 360; rad = np.hypot(x, z); nA = 72; nB = 40; t0, t1 = rng[0] - .12, rng[1] + .12
        g = np.full((nB, nA), np.nan); it, ia = ((t - t0) / (t1 - t0) * nB).astype(int), (th_ / 360 * nA).astype(int) % nA; ok = (it >= 0) & (it < nB); key = it[ok] * nA + ia[ok]; o = np.argsort(key); u, i0 = np.unique(key[o], return_index=True)
        for q, v in zip(u, np.split(rad[ok][o], i0[1:])): g[q // nA, q % nA] = np.percentile(v, cut)
        g = np.concatenate([g] * 3, 1); m = np.isnan(g); i = distance_transform_edt(m, return_distances=False, return_indices=True); g = g[i[0], i[1]]; big = 1 if full else 2; lim = np.percentile(g, 75) * 1.12; g = np.minimum(g, lim); g = gaussian_filter(maximum_filter(g, (3 * big, 2 * big + 1)), (3.2 * big / 1.3, 2.6 * big)) + (.0 if full else .004)
        def rr(aa, tt): y = np.clip((tt - t0) / (t1 - t0) * nB - .5, 0, nB - 1.001); xx = (aa / 360 * nA) % nA + nA - .5; j, q = y.astype(int), xx.astype(int); fy, fx = y - j, xx - q; return (g[j, q] * (1 - fx) + g[j, q + 1] * fx) * (1 - fy) + (g[j + 1, q] * (1 - fx) + g[j + 1, q + 1] * fx) * fy
        sp = lambda n, e: np.r_[-1, np.linspace(-1 + e, 1 - e, n - 1), 1]; U, V = np.meshgrid(np.linspace(-1, 1, NX + 1) if full else sp(NX, .035), np.linspace(-1, 1, NT + 1) if full else sp(NT, .05)); UU = U * (1 if full else np.sqrt(np.clip(1 - rd * np.abs(V) ** 5, 0, 1))); VV = V * (1 if full else np.sqrt(np.clip(1 - rd * np.abs(U) ** 5, 0, 1)))
        aa = (ang[0] + ang[1]) / 2 + UU * (ang[1] - ang[0]) / 2; tt = (rng[0] + rng[1]) / 2 + VV * (rng[1] - rng[0]) / 2; base = rr(aa, tt) + gap; edge = np.minimum((1 - np.abs(U)) / .035 if not full else 9, (1 - np.abs(V)) / .05 if not full else (1 - np.abs(V)) * NT / 2); lift = th * (.55 + .45 * np.clip(edge, 0, 1)) if not full else th * np.clip(edge / 1., 0, 1)
        # 撞擊凹陷
        dent = 0 if full else sum(.012 * np.exp(-((U - np.sin(k * 7.1 + q * 2.3) * .7) ** 2 * 14 + (V - np.cos(k * 3.7 + q * 4.1) * .7) ** 2 * 9)) for q in range(3))
        def pt(r): ar = np.radians(aa); return A + (tt * L)[..., None] * d + (np.sin(ar) * r)[..., None] * s + (np.cos(ar) * r)[..., None] * f
        So, Si = pt(base + lift - dent), pt(base - .004 - dent); n0 = (NX + 1) * (NT + 1); G = np.arange(n0).reshape(NT + 1, NX + 1); q = np.stack([G[:-1, :-1], G[:-1, 1:], G[1:, 1:], G[:-1, :-1], G[1:, 1:], G[1:, :-1]], -1).reshape(-1, 3)
        nn = np.cross(So.reshape(-1, 3)[q[0, 1]] - So.reshape(-1, 3)[q[0, 0]], So.reshape(-1, 3)[q[0, 2]] - So.reshape(-1, 3)[q[0, 0]]); ctr = A + d * L * tt[0, 0]; q = q if nn @ (So[0, 0] - ctr) > 0 else q[:, ::-1]
        cx, cy = k % CX, k // CX; loc = lambda e: np.stack([(cx + .06 + e + (U + 1) / 2 * (.88 - 2 * e)) / CX, (cy + .06 + e + (V + 1) / 2 * (.88 - 2 * e)) / CY], -1).reshape(-1, 2); ring = np.concatenate([G[0], G[1:, -1], G[-1, -2::-1], G[-2:0:-1, 0]]); r2 = np.roll(ring, -1); side = np.concatenate([np.c_[ring, r2, r2 + n0], np.c_[ring, r2 + n0, ring + n0]])
        PP = np.concatenate([So.reshape(-1, 3), Si.reshape(-1, 3)]); FF = [q]; mid = PP[side[0]].mean(0); sn = np.cross(PP[side[0, 1]] - PP[side[0, 0]], PP[side[0, 2]] - PP[side[0, 0]]); FF.append(side if sn @ (mid - PP[:n0].mean(0)) > 0 else side[:, ::-1]); FF = np.concatenate(FF); FF = FF[(np.linalg.norm(np.cross(PP[FF[:, 1]] - PP[FF[:, 0]], PP[FF[:, 2]] - PP[FF[:, 0]]), axis=1) > 1e-9)]
        out.append((PP, vnormals(PP, FF), np.concatenate([loc(0), loc(-.03)]), FF, np.tile(A3([ID[bone], 0, 0, 0], np.uint8), (len(PP), 1)), np.tile(A3([255, 0, 0, 0], np.uint8), (len(PP), 1))))
    n = 0; r = [[] for _ in range(6)]
    for o in out: [r[i].append(o[i] + (n if i == 3 else 0)) for i in range(6)]; n += len(o[0])
    return [np.concatenate(x) for x in r]
def autoweight(P, F, R, T, H, girth):
    """每個頂點先歸給最近的骨頭（以粗細換算距離），再沿表面擴散成平滑權重"""
    first, w = weld(P); w = w.ravel(); Q = P[first]; G = w[F]; G = G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])]; seg = []
    r = dict(hips=.13, spine1=.13, spine2=.14, chest=.15, neck=.07, head=.10, clav=.07, arm=.055, fore=.045, hand=.045, thigh=.085, shin=.06, foot=.05, toe=.04)
    for b in BONES:
        k = re.sub('[LR]$', '', b)
        if k not in r: continue
        a, c = R[ID[b]], T[ID[b]]
        if k == 'hips': c = R[ID['spine1']]
        if k == 'hand': c = R[ID['f33' + b[-1]]] + (R[ID['f33' + b[-1]]] - R[ID['f31' + b[-1]]]) * .5
        if k == 'toe': c = a + [0, 0, .08]
        d = c - a; t = np.clip(((Q - a) @ d) / (d @ d), 0, 1); seg.append((ID[b], np.linalg.norm(Q - a - t[:, None] * d, axis=1) / (r[k] * girth.get(k, 1) * H / 1.75)))
    ids = A3([s[0] for s in seg]); D = A3([s[1] for s in seg]); D[:, :] += 0; near = D.argmin(0); p = np.zeros((len(Q), len(ids))); p[np.arange(len(Q)), near] = 1
    L, area = laplace(Q, G); h = (.030 * H / 1.75) ** -2; W = splu((L + diags(area * h)).tocsc()).solve(p * (area * h)[:, None]); return ids, np.clip(W, 0, None)[w]
def pack(ids, W):
    """取前四大並量化成 0–255、總和 255"""
    o = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, o, 1); w[w < .015 * w[:, :1]] = 0; w = w / w.sum(1, keepdims=True); q = np.floor(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); b = ids[o]; b[q == 0] = 0; return b.astype(np.uint8), q.astype(np.uint8)

# ── 服裝改穿：把原本人體的衣物依骨頭搬到新骨架，再推出體表 ──
def garment(kind, slot, R, T, H, body, k_rad=1.0, gap=.006, keep=None):
    K = WEAR['kinds'][kind]; u16 = lambda r: np.frombuffer(HUM, np.uint16, r[1], r[0]); u8 = lambda r: np.frombuffer(HUM, np.uint8, r[1], r[0]); out = []
    for name in K['wear'][slot]:
        m = WEAR['parts'][name]; P = u16(K['pos'][name]).reshape(-1, 3) / 65535 * (A3(K['hi']) - K['lo']) + K['lo']; uv = u16(m['uv']).reshape(-1, 2) / 65535.; F = u16(m['index']).reshape(-1, 3).astype(int); b = u8(m['bone']).reshape(-1, 4); w = u8(m['weight']).reshape(-1, 4) / 255.
        if keep is not None: q = keep(P, K); F = F[q[F].all(1)]; F, (P, uv, b, w) = compact(F, P, uv, b, w)
        r0, t0 = A3(K['rest']), A3(K['tip']); N = np.zeros_like(P)
        for i, bn in enumerate(BONES):
            s = ((b == i) * w).sum(1)
            if not s.any(): continue
            c = {'hips': 'spine1', 'spine1': 'spine2', 'spine2': 'chest', 'chest': 'neck'}.get(bn) or {'thigh': 'shin', 'shin': 'foot', 'foot': 'toe'}.get(bn[:-1], '') + bn[-1]; c = c if c in ID else None; a0, a1, e0, e1 = r0[i], R[i], (r0[ID[c]] if c else t0[i]), (R[ID[c]] if c else T[i]); d0, d1 = e0 - a0, e1 - a1; l0, l1 = np.linalg.norm(d0), np.linalg.norm(d1); d0, d1 = d0 / l0, d1 / l1; v = np.cross(d0, d1); cs = d0 @ d1; X = A3([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); Q = np.eye(3) + X + X @ X / (1 + cs) if not bn.startswith(('foot', 'toe')) else np.eye(3); rad = k_rad if not bn.startswith(('foot', 'toe')) else H / K['height']
            x = P - a0; al = (x @ d0)[:, None] * d0; N += s[:, None] * ((al * (l1 / l0 if not bn.startswith(('foot', 'toe')) else rad) + (x - al) * rad) @ Q.T + a1)
        BP, BN = body; wd = weld(N)[1].ravel(); first = np.unique(wd, return_index=True)[1]; q = N[first].copy(); Lp = laplace(q, wd[F])[0]; S = splu((identity(len(first)) + diags(1 / np.maximum(Lp.diagonal(), 1e-6)) @ Lp * 4).tocsc()); crotch = R[ID['thighL']][1] - .09 * H / 1.75
        knee, foot = R[ID['shinL']][1], slot == 'shoes'; trees = [(m := np.flatnonzero(BP[:, 0] * k > (-.004 if k else -1)), cKDTree(BP[m])) for k in (0, 1, -1)]
        for it in range(10): # 雙向貼合：太近往外推、太鬆往內收，褲管較寬鬆；左右腿各自對應
            side = np.where(q[:, 1] < crotch, np.sign(q[:, 0]), 0).astype(int); i = np.zeros(len(q), int)
            for k in (0, 1, -1): z = side == k; i[z] = trees[k][0][trees[k][1].query(q[z])[1]] if z.any() else 0
            n = BN[i]; h = ((q - BP[i]) * n).sum(1); ease = gap + .010 + .024 * np.clip((knee + .1 - q[:, 1]) / .3, 0, 1); t = h.clip(gap, .05 if foot else ease); d = (t - h)[:, None] * n; q += S.solve(d) if it < 7 else np.where((h < gap)[:, None], d, 0)
        N = q[wd]; out.append((N, vnormals(N, F, wd), uv, F, b.astype(np.uint8), (w * 255).round().astype(np.uint8)))
    n = 0; r = [[] for _ in range(6)]
    for g in out:
        for k in range(6): r[k].append(g[k] + (n if k == 3 else 0))
        n += len(g[0])
    return [np.concatenate(x) for x in r]

# ── 重新展開並從高模轉印（walker2） ──
def rebake(P, F, U, mat, tris, size=2048):
    import fast_simplification as fs, xatlas
    first, w = weld(P); w = w.ravel(); hp = P[first]; hf = w[F]; lp, lf = fs.simplify(hp.astype(np.float32), hf.astype(np.int32), target_count=tris, agg=3); lp = lp.astype(float); lf = lf.astype(int); lp, lf = fs.simplify(lp.astype(np.float32), lf.astype(np.int32), target_count=tris, agg=8) if len(lf) > tris * 1.1 else (lp, lf); lp = lp.astype(float); lf = lf.astype(int); print('  減面', len(F), '→', len(lf))
    ln = vnormals(lp, lf); at = xatlas.Atlas(); at.add_mesh(lp.astype(np.float32), lf.astype(np.uint32), ln.astype(np.float32)); c = xatlas.ChartOptions(); c.max_iterations = 4; c.normal_deviation_weight = 1.; c.max_cost = 6; o = xatlas.PackOptions(); o.resolution = size; o.padding = 5; o.bilinear = True; at.generate(c, o); vm, f, uv = at[0]; f = f.astype(int); print('  展開', at.chart_count, '塊，頂點', len(vm), '使用率', round(float(at.utilization), 2)); p, n = lp[vm], ln[vm]
    # 逐面掃描貼圖像素
    tx, ty, tb, tf = [], [], [], []; S = size; uvp = uv * S
    for k, t in enumerate(f):
        a = uvp[t]; lo = np.floor(a.min(0) - 1).astype(int).clip(0, S - 1); hi = np.ceil(a.max(0) + 1).astype(int).clip(0, S - 1); gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); q = np.stack([gx.ravel() + .5, gy.ravel() + .5], 1); m = A3([a[1] - a[0], a[2] - a[0]]).T; dt = np.linalg.det(m)
        if abs(dt) < 1e-9: continue
        bc = (q - a[0]) @ np.linalg.inv(m).T; b = np.c_[1 - bc.sum(1), bc]; ok = b.min(1) > -.02 - 1.2 / np.sqrt(abs(dt)); tx.append(gx.ravel()[ok]); ty.append(gy.ravel()[ok]); tb.append(b[ok].clip(0, 1)); tf.append(np.full(ok.sum(), k))
    tx, ty, tb, tf = map(np.concatenate, (tx, ty, tb, tf)); tb /= tb.sum(1, keepdims=True); print('  像素', len(tx))
    X = (p[f[tf]] * tb[:, :, None]).sum(1); NN = unit((n[f[tf]] * tb[:, :, None]).sum(1)); hn = vnormals(hp, hf, np.arange(len(hp))); K = .02 * np.ptp(hp[:, 1]); tree = cKDTree(np.c_[hp, hn * K]); near = np.concatenate([tree.query(np.c_[X[i:i + 400000], NN[i:i + 400000] * K], workers=-1)[1] for i in range(0, len(X), 400000)])
    # 最近頂點周圍的三角形中取最近點
    order = np.argsort(hf.ravel(), kind='stable'); inc = order // 3; start = np.searchsorted(hf.ravel()[order], np.arange(len(hp) + 1)); best = np.full(len(X), 1e9); bt = np.zeros(len(X), int); bb = np.zeros((len(X), 3))
    for k in range(7):
        i = start[near] + k; ok = i < start[near + 1]; t = inc[np.minimum(i, len(inc) - 1)]; a, b, c = (hp[hf[t, q]] for q in range(3)); u, v, d = b - a, c - a, X - a; uu, vv, uv_, du, dv = (u * u).sum(1), (v * v).sum(1), (u * v).sum(1), (d * u).sum(1), (d * v).sum(1); D = uu * vv - uv_ * uv_ + 1e-30; s = (vv * du - uv_ * dv) / D; r = (uu * dv - uv_ * du) / D; bc = np.c_[1 - s - r, s, r].clip(0, None); bc /= bc.sum(1, keepdims=True); dist = np.linalg.norm(a * bc[:, :1] + b * bc[:, 1:2] + c * bc[:, 2:] - X, axis=1); g = ok & (dist < best); best[g] = dist[g]; bt[g] = t[g]; bb[g] = bc[g]
    hu = (U[F[bt]] * bb[:, :, None]).sum(1); pick = lambda im: np.asarray(im)[(hu[:, 1] * im.size[1]).astype(int).clip(0, im.size[1] - 1), (hu[:, 0] * im.size[0]).astype(int).clip(0, im.size[0] - 1)]
    def frame(pp, uu, N): e1, e2 = pp[:, 1] - pp[:, 0], pp[:, 2] - pp[:, 0]; d1, d2 = uu[:, 1] - uu[:, 0], uu[:, 2] - uu[:, 0]; det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; det = np.where(abs(det) < 1e-14, 1e-14, det)[:, None]; T = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det; B = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det; T = unit(T - N * (T * N).sum(1, keepdims=True)); C = np.cross(N, T); return T, C * np.sign((C * B).sum(1, keepdims=True))
    HN = unit((hn[hf[bt]] * bb[:, :, None]).sum(1)); T, B = frame(hp[hf[bt]], U[F[bt]] * [1, -1], HN); m = pick(mat[1]).astype(float) / 127.5 - 1; wn = unit(T * m[:, :1] + B * m[:, 1:2] + HN * m[:, 2:]); T, B = frame(p[f[tf]], uv[f[tf]] * [1, -1], NN); tn = unit(np.stack([(wn * T).sum(1), (wn * B).sum(1), np.clip((wn * NN).sum(1), .15, 1)], 1))
    out = []
    for v, ch, bg in ((pick(mat[0].convert('RGB')), 3, 0), ((tn * 127.5 + 127.5).round().clip(0, 255), 3, 0), (pick(mat[2]), 1, 0)): im = np.zeros((S, S, ch), np.uint8); im[ty, tx] = v.reshape(-1, ch).astype(np.uint8); out.append(im)
    have = np.zeros((S, S), bool); have[ty, tx] = True; from_ = __import__('scipy.ndimage', fromlist=['x']).distance_transform_edt(~have, return_distances=False, return_indices=True); out = [Image.fromarray(np.squeeze(x[from_[0], from_[1]])) for x in out]; return p, n, uv, f, out

# ── 各怪物 ──
WHO = {
    'walker': dict(src='zombie_rigged__animated.glb', H=1.75, map=rigify, tris=15000, atlas={'Body.001': (0, 0, .6, 1), 'head_1.001': (.6, 0, .4, .5), 'hands.001': (.6, .5, .4, .34), 'Sphere.001': (.6, .84, .16, .16), 'Sphere_1.001': (.8, .84, .16, .16)}, wear=[('cloth', 'tyrant', 'cloth', .74, .009)]),
    'walker2': dict(src='terrifying_undead_zombie__realistic_zombie.glb', H=1.76, tris=15000, rebake=True, girth=dict(chest=1.1, spine2=1.15)),
    'runner': dict(src='manthing.glb', H=1.9, map=basehuman, tris=16000),
    'crawler': dict(src='animated_injured_zombie_crawling_loop.glb', H=1.66, map=mixamo, tris=0, alpha=True),
    'brute': dict(src='bloodthirsty_zombie_monster.glb', H=2.2, tall=2.2, tris=17000, rebake=True, girth=dict(arm=1.5, fore=1.4, hand=1.3, thigh=1.5, shin=1.3, foot=1.4, toe=1.3, chest=1.5, spine2=1.35, spine1=1.2, hips=1.3, clav=1.5)),
    'bloater': dict(src='mutant.glb', H=1.92, map=biped, tris=0, swell=[([0, 1.24, .05], [.46, .44, .46], .13), ([-.16, 1.62, -.12], [.30, .30, .30], .06), ([.14, 1.52, .16], [.10, .10, .12], .035), ([-.19, 1.30, .22], [.09, .09, .12], .035), ([.05, 1.06, .24], [.10, .09, .12], .03), ([.22, 1.24, -.16], [.12, .13, .14], .04), ([-.10, 1.36, -.24], [.11, .11, .14], .04), ([.55, 1.30, -.06], [.17, .22, .17], .035), ([-.17, .84, .06], [.14, .16, .16], .03)]),
    'leaper': dict(src='creature_rigged.glb', H=2.0, map=rigdef, tris=15000),
    'tyrant': dict(src='zombie_bind_hunter.glb', H=2.4, tris=0, girth=dict(hips=1.4, spine1=1.5, spine2=1.6, chest=1.9, neck=1.2, head=1.3, clav=1.6, arm=1.9, fore=1.8, hand=1.8, thigh=1.2, shin=1.4, foot=1.6, toe=1.6)),
}
def build(who, folder):
    C = WHO[who]; g = Glb(f'{folder}/{C["src"]}'); V = [[] for _ in range(7)]; H = C['H']; base = 0; joints = {}; mats = {}; print(who)
    for i, q in enumerate(g.j['nodes']):
        if 'mesh' not in q: continue
        sk = g.j['skins'][q['skin']] if 'skin' in q else None
        for p in g.j['meshes'][q['mesh']]['primitives']:
            a = p['attributes']; P = g.acc(a['POSITION']).astype(float); N = g.acc(a['NORMAL']).astype(float); U = g.acc(a['TEXCOORD_0']).astype(float); F = g.acc(p['indices']).reshape(-1, 3).astype(int); mt = g.j['materials'][p['material']]; mn = mt['name']; tr = mt.get('pbrMetallicRoughness', {}).get('baseColorTexture', {}).get('extensions', {}).get('KHR_texture_transform', {}); U = U * tr.get('scale', [1, 1]) + tr.get('offset', [0, 0])
            if sk: # 綁定姿勢：以根骨架的世界朝向還原直立方向
                ib = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); J = [np.linalg.inv(m) for m in ib]; hips = next(k for k, x in enumerate(sk['joints']) if C['map'](g.j['nodes'][x]['name']) == 'hips'); bw, bi = g.acc(a['WEIGHTS_0']).astype(float), g.acc(a['JOINTS_0']).astype(int); M = np.eye(4); names = []
                for x in sk['joints']:
                    y = x; r = None
                    while y >= 0 and r is None: r = C['map'](g.j['nodes'][y].get('name', '')); y = g.par[y]
                    names.append((r or 'hips').lstrip('='))
                for k, x in enumerate(sk['joints']): m = C['map'](g.j['nodes'][x]['name']); (m and m[0] != '=') and joints.setdefault(m, J[k][:3, 3])
                W = np.zeros((len(P), len(BONES))); [np.add.at(W, (np.arange(len(P)), A3([ID[n] for n in names])[bi[:, k]]), bw[:, k]) for k in range(4)]
            else: M = g.world(i); W = np.zeros((len(P), len(BONES)))
            P = P @ M[:3, :3].T + M[:3, 3]; N = unit(N @ np.linalg.inv(M[:3, :3])); mats[mn] = p['material']
            if C.get('atlas'): x, y, w, h = C['atlas'][mn]; U = (U.clip(0, 1) if mn != 'Material.001' else U * 0 + .5) * [w, h] + [x, y]
            for l, x in zip(V, (P, N, U, F + base, W, np.full(len(P), len(mats)))): l.append(x)
            base += len(P)
    P, N, U, F, W = [np.concatenate(x) for x in V[:5]]
    # 直立、面向 +z、腳底貼地
    if joints:
        up = unit(joints['head'] - joints['hips']); ax = int(np.abs(up).argmax()); right = unit(joints['thighL'] - joints['thighR']); r = int(np.abs(right).argmax()); Y = np.eye(3)[ax] * np.sign(up[ax]); X = np.eye(3)[r] * np.sign(right[r]); O = A3([X, Y, np.cross(X, Y)]); P, N = P @ O.T, N @ O.T; joints = {k: O @ v for k, v in joints.items()}
    lo, hi = P.min(0), P.max(0); k = H / (hi[1] - lo[1]); c = A3([0 if joints else (lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); P = (P - c) * k; joints = {a: (v - c) * k for a, v in joints.items()} or {a: A3(v) for a, v in JOINTS[who].items()}
    dz = joints['hips'][2] + .02; P[:, 2] -= dz; joints = {a: v - [0, 0, dz] for a, v in joints.items()}
    if 'f21L' not in joints and 'knuL' not in joints:
        for s, q in (('L', 1), ('R', -1)): h = joints['hand' + s]; d = unit(h - joints['fore' + s]); t = ((P - h) @ d) * (np.linalg.norm(P - h, axis=1) < .3) * (P[:, 0] * q > 0); L = t.max(); joints['knu' + s] = h + d * L * .5; joints['fin' + s] = h + d * L
    R, T = complete(joints, H)
    M = {n: g.material(i) for n, i in mats.items()}
    if C.get('rebake'): P, N, U, F, tex = rebake(P, F, U, next(iter(M.values())), C['tris']); W = None
    else:
        if C.get('atlas') and len(C['atlas']) > 2:
            S = 2048; tex = [Image.new('RGB', (S, S)), Image.new('RGB', (S, S), (128, 128, 255)), Image.new('L', (S, S), 160)]
            for n, (x, y, w, h) in C['atlas'].items():
                for t, im in zip(tex, M[n]): t.paste(im.convert(t.mode).resize((round(w * S), round(h * S)), Image.LANCZOS), (round(x * S), round(y * S)))
        else: a, n, r = next(iter(M.values())); tex = [x.resize((2048, 2048), Image.LANCZOS) for x in (a if C.get('alpha') else a.convert('RGB'), n, r)]
        if C['tris']:
            q = subprocess.run(['node', ROOT + '/tools/simplify.mjs'], input=struct.pack('<3I', len(P), F.size, C['tris'] * 3) + P.astype(np.float32).tobytes() + np.c_[N, U * 4].astype(np.float32).tobytes() + F.astype(np.uint32).tobytes(), capture_output=True, check=True); print(' ', q.stderr.decode().strip()); F = np.frombuffer(q.stdout, np.uint32).reshape(-1, 3).astype(int); F, (P, N, U, W) = compact(F, P, N, U, W)
    for c, rad, amt in C.get('swell', []): # 腫脹：由中心往外推
        d = P - A3(c); k = np.clip(1 - np.linalg.norm(d / A3(rad), axis=1), 0, 1); k = k * k * (3 - 2 * k); P = P + unit(d * [1, .5, 1]) * (k * amt)[:, None]; N = vnormals(P, F)
    if W is None or not W.any(): ids, W = autoweight(P, F, R, T, H, C.get('girth', {}))
    else: ids = np.arange(len(BONES))
    if who in POSE: # 扳直後重新貼地並縮到指定身高
        ln = lambda X: np.stack([np.linalg.norm(X[F[:, i]] - X[F[:, i - 1]], axis=1) for i in range(3)], 1); L0 = ln(P); P, R, T = straighten(P, ids, W, R, T, POSE[who]); L1 = ln(P); bad = ((L1 > .05) & (L1 > L0 * 2.2)).any(1); print('  刪除拉長的面', bad.sum()); F = F[~bad];
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components # 清除與身體脫離的碎片
        q = np.unique((P / .0008).round().astype(int), axis=0, return_inverse=True)[1].ravel(); lab = connected_components(coo_matrix((np.ones(len(F) * 2), (q[F[:, [0, 1]]].ravel(), q[F[:, [1, 2]]].ravel())), shape=(q.max() + 1,) * 2))[1][q]; cnt = np.bincount(lab[F[:, 0]], minlength=lab.max() + 1); print('  塊', np.sort(cnt)[::-1][:14].tolist()); F = F[cnt[lab[F[:, 0]]] > cnt.max() * .02]
        lo, hi = P.min(0), P.max(0); k = C['tall'] / (hi[1] - lo[1]); c = A3([0, lo[1], R[0][2] + .02]); P, R, T = (P - c) * k, (R - c) * k, (T - c) * k; N = vnormals(P, F); H = C['tall']; print('  關節', {x: R[ID[x]].round(3).tolist() for x in ('head', 'eyeL', 'neck', 'chest', 'spine1', 'hips', 'thighL', 'shinL', 'footL', 'footR', 'handL', 'handR')})
    if who in SKULL: # 自動權重會把臉分給肩膀與胸口，扭身時臉會被拉歪；頭部範圍改為只跟著頭骨
        c, rad, soft = SKULL[who]; q = np.linalg.norm((P - A3(c)) / A3(rad), axis=1); k = np.clip((soft - q) / (soft - 1), 0, 1); k = (k * k * (3 - 2 * k))[:, None]; j = list(ids).index(ID['head']); W = W / W.sum(1, keepdims=True) * (1 - k); W[:, j] += k[:, 0]
    b, w = pack(ids, W); parts = {'skin': (P, N, U * [1, -1] + [0, 1], F, b, w)}
    for slot, kind, s, rad, gap in C.get('wear', []): parts[slot] = garment(kind, s, R, T, H, (P, vnormals(P, F)), rad, gap)
    if who in PLATES: parts['plates'] = plates(who, P, b, w, R, H)
    if C.get('alpha'): # 透明處填入鄰近顏色，避免邊緣出現黑點
        from scipy.ndimage import distance_transform_edt; x = np.asarray(tex[0]).copy(); i = distance_transform_edt(x[..., 3] < 200, return_distances=False, return_indices=True); x[..., :3] = x[i[0], i[1], :3]; tex[0] = Image.fromarray(x)
    chunks, at, out = [], 0, dict(height=H, rest=R.tolist(), tip=T.tolist(), parts={})
    def put(a):
        nonlocal at; pad = -at % 4; chunks.append(b'\0' * pad); at += pad; r = [at, a.size]; chunks.append(a.tobytes()); at += a.nbytes; return r
    for n, (P, N, U, F, b, w) in parts.items():
        lo, hi = P.min(0), P.max(0); out['parts'][n] = dict(lo=lo.tolist(), hi=hi.tolist(), pos=put(((P - lo) / (hi - lo) * 65535).round().astype(np.uint16)), nrm=put(np.c_[(N * 127).round(), np.zeros(len(N))].astype(np.int8)), uv=put((U.clip(0, 1) * 65535).round().astype(np.uint16)), bone=put(b), weight=put(w), index=put(F.astype(np.uint16))); print('  ', n, len(P), '頂點', len(F), '面'); assert len(P) < 65536
    open(f'{ROOT}/src/assets/ext/{who}.bin', 'wb').write(b''.join(chunks)); json.dump(json.loads(json.dumps(out), parse_float=lambda x: round(float(x), 5)), open(f'{ROOT}/src/assets/ext/{who}.json', 'w'), separators=(',', ':')); print('  ', at, 'bytes')
    for s, im, q in zip('anr', tex, (88, 90, 80)): im.save(f'{ROOT}/tools/tex/{who}_{s}.webp', quality=q, method=4, exact=True)
if __name__ == '__main__':
    for w in sys.argv[2:] or WHO: build(w, sys.argv[1])
