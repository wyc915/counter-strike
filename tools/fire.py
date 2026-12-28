"""火焰與煙團貼圖，全由程式模擬，沒有外部素材。輸出 src/assets/scene/flame.webp、puff.webp。
flame：2D 流體模擬（浮力、渦度、冷卻）的 64 格循環動畫，8×8 排列，亮度為溫度。
puff ：4 個煙團 2×2 排列，R／G／B 為光從右／上／左照來時的亮度，A 為濃度。
用法：python3 -I tools/fire.py [預覽目錄]"""
import os, sys
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/assets/scene'); rng = np.random.default_rng(11)

def flame(W=128, H=192, frames=64, blend=20, sub=3):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); u = np.zeros((H, W), np.float32); v = u.copy(); T = u.copy(); F = u.copy()   # y 向上
    kx = np.fft.rfftfreq(W) * 2 * np.pi; ky = np.fft.fftfreq(H * 2) * 2 * np.pi; k2 = kx[None] ** 2 + ky[:, None] ** 2; k2[0, 0] = 1
    src0 = np.clip(1.15 - ((x - W / 2) / 38) ** 2, 0, 1) * np.exp(-((y - 6) / 7) ** 2); tn = rng.random((400, 20)).astype(np.float32); tn = gaussian_filter(tn, (2.2, 1), mode='wrap'); tn = (tn - tn.min()) / np.ptp(tn); out = []
    dt = 1.0
    for f in range(40 + frames + blend):
        for s in range(sub):
            t = f * sub + s; n = np.interp(x[0], np.linspace(0, W, 20), tn[t % 400]); S = src0 * (n[None] ** 1.6 * 2.0 + .06); T = np.maximum(T, S * 1.35); F = np.maximum(F, S)
            by, bx = y - v * dt, x - u * dt; adv = lambda q, m='constant': map_coordinates(q, [by, bx], order=1, mode=m)
            u, v, T, F = adv(u), adv(v), adv(T), adv(F)
            T = np.maximum(T - .0062 - .016 * T ** 3 * (1 - np.clip(F, 0, 1)) - .002 * T, 0); F *= .972
            v += T * .20 * dt; u += (gaussian_filter(rng.standard_normal((H, W)), 5) * 1.1 * (T > .02)).astype(np.float32) - (x - W / 2) / W * T * .07   # 上升的熱氣往中間吸
            w = np.gradient(v, axis=1) - np.gradient(u, axis=0); a = gaussian_filter(np.abs(w), 1); gy, gx = np.gradient(a); l = np.hypot(gx, gy) + 1e-4; u += .26 * gy / l * w; v -= .26 * gx / l * w
            d = np.gradient(u, axis=1) + np.gradient(v, axis=0); p = np.fft.irfft2(np.fft.rfft2(np.concatenate([d, d[::-1]])) / -k2, s=(H * 2, W))[:H]; gy, gx = np.gradient(p); u -= gx; v -= gy; u *= .992; v *= .992; v[0] = 0
        if f >= 40: out.append(T.copy())
    A = np.stack(out); w = (.5 - .5 * np.cos(np.pi * (np.arange(blend) + .5) / blend))[:, None, None]; A[:blend] = A[:blend] * w + A[frames:frames + blend] * (1 - w); A = A[:frames]
    edge = np.clip(np.minimum(x, W - 1 - x) / 14, 0, 1) * np.clip((H - 1 - y) / 26, 0, 1); A = np.clip(A * edge / np.percentile(A[A > .05], 98), 0, 1); return A[:, ::-1]

def noise3(n, f):
    g = np.zeros((n, n, n), np.float32); a = 1.
    while f < n / 2: k = int(f); g += a * np.abs(zoom(rng.random((k + 3,) * 3).astype(np.float32) * 2 - 1, n / k, order=2)[:n, :n, :n]); a *= .52; f *= 2
    return (g - g.min()) / np.ptp(g)

def puff(n=128):
    z, y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j, -1:1:n * 1j].astype(np.float32); d = np.zeros((n,) * 3, np.float32)
    for _ in range(11): c = rng.normal(0, .27, 3); r = rng.uniform(.20, .42); d = np.maximum(d, 1 - np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / r)
    D = np.clip((d + (.40 - noise3(n, 3)) * 1.7) * 1.5, 0, 1) * np.clip((1 - np.sqrt(x * x + y * y + z * z)) * 2.2, 0, 1); D = gaussian_filter(D, .8) * 6.5 / n
    view = np.cumsum(D, 0) - D / 2; vis = np.exp(-view * 1.5) * D; a = 1 - np.exp(-D.sum(0) * 1.5); L = []
    for ax, rev in ((2, True), (1, True), (2, False)):   # 右、上、左；y 向上
        o = np.flip(np.cumsum(np.flip(D, ax), ax), ax) if rev else np.cumsum(D, ax); lit = np.exp(-o * 1.9) * .85 + np.exp(-o * .35) * .15; L.append((vis * lit).sum(0) / (vis.sum(0) + 1e-5))
    L = [np.clip(gaussian_filter(q, .5), 0, 1) for q in L]; return np.stack([*L, a], -1)[::-1]

A = flame(); H, W = A.shape[1:]; Image.fromarray((A.reshape(8, 8, H, W).transpose(0, 2, 1, 3).reshape(8 * H, 8 * W) ** .75 * 255).astype(np.uint8)).save(f'{OUT}/flame.webp', quality=72, method=6)
P = [puff() for _ in range(4)]; P = np.concatenate([np.concatenate(P[:2], 1), np.concatenate(P[2:], 1)], 0); Image.fromarray((P * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/puff.webp', quality=80, method=6, exact=True)
print(A.shape, [os.path.getsize(f'{OUT}/{n}.webp') // 1024 for n in ('flame', 'puff')], 'KB')
if len(sys.argv) > 1:
    r = np.concatenate([A[i] for i in range(0, 64, 6)], 1) ** .75; c = np.stack([np.clip(r * 2.2, 0, 1), np.clip(r * 2 - .5, 0, 1) ** 1.2, np.clip(r * 3 - 2.1, 0, 1)], -1); Image.fromarray((c * 255).astype(np.uint8)).save(sys.argv[1] + '/flame.png'); a = P[..., 3:]; Image.fromarray((np.concatenate([P[..., 1:2].repeat(3, 2) * a, P[..., 0:1].repeat(3, 2) * a, a.repeat(3, 2)], 1) * 255).astype(np.uint8)).save(sys.argv[1] + '/puff.png')
