"""把 OpenGameArt 的 CC0 曲目做成無縫循環：找出最吻合的接點、交叉淡化、統一響度，輸出 src/assets/music/*.mp3 與 music.json。
用法：python3 -I tools/music.py <放原檔的目錄>
  menu  Tragic ambient main menu（CC0）      https://opengameart.org/content/tragic-ambient-main-menu
  calm  Post Apocalyptic Wastelands（CC0）   https://opengameart.org/content/horror-atmosphere
  boss  Boss Fight（CC0）                    https://opengameart.org/content/boss-fight-0
"""
import json, subprocess, sys, os, glob
import numpy as np
SR = 44100; SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/assets/music'); os.makedirs(OUT, exist_ok=True)
# 檔名片段、起點秒、循環長度（搜尋範圍；Boss 曲為 65 BPM、整曲 140 拍，直接指定）、交叉淡化秒數、目標響度（LUFS）、壓縮動態、位元率
SONGS = {'menu': ('ambientmain', 2.0, (86, 92), 5, -20, False, '112k'), 'calm': ('Wastelands', 1.0, (170, 200), 6, -23, True, '96k'), 'boss': ('bosstheme', .0265, 140 * 60 / 65, .02, -18, False, '112k')}
def load(f, comp):
    af = ['-af', 'acompressor=threshold=0.03:ratio=3:attack=200:release=1500:makeup=2'] if comp else []
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.abspath(f), *af, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).copy()
def lufs(x):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.astype(np.float32).tobytes(), capture_output=True).stderr.decode(); return float(e.split('Summary')[1].split('I:')[1].split()[0])
def loop(x, t0, rng, win=6.0):
    """回傳循環長度（取樣數）：起點後 win 秒和多久之後的內容最像"""
    m = x.mean(1); a = m[int(t0 * SR):int((t0 + win) * SR)]; lo, hi = int((t0 + rng[0]) * SR), min(len(m), int((t0 + rng[1] + win) * SR)); b = m[lo:hi]; n = 1 << int(np.ceil(np.log2(len(b) + len(a))))
    c = np.fft.irfft(np.fft.rfft(b, n) * np.conj(np.fft.rfft(a, n)), n)[:len(b) - len(a)]; s = np.concatenate([[0], np.cumsum(b.astype(np.float64) ** 2)]); e = np.sqrt((s[len(a):] - s[:-len(a)])[:len(c)] * (a ** 2).sum()) + 1e-9; r = c / e; k = int(r.argmax()); return lo + k - int(t0 * SR), float(r[k])
info = {}
for name, (key, t0, rng, fade, level, comp, rate) in SONGS.items():
    x = load(next(f for f in glob.glob(SRC + '/*') if key in f), comp); n, r = loop(x, t0, rng) if isinstance(rng, tuple) else (round(rng * SR), 1); s = int(t0 * SR); f = int(fade * SR); body = x[s:s + n].copy(); tail = x[s + n:s + n + f]; w = np.linspace(0, 1, len(tail))[:, None]
    body[:len(tail)] = body[:len(tail)] * np.sin(w * np.pi / 2) + tail * np.cos(w * np.pi / 2)  # 曲尾延續到循環開頭
    y = np.concatenate([body, body[:SR]]); y *= 10 ** ((level - lufs(body)) / 20); p = np.abs(y).max(); y = np.tanh(y / .9) * .9 if p > .9 else y
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', rate, f'{OUT}/{name}.mp3'], input=y.astype(np.float32).tobytes(), check=True); info[name] = round(n / SR, 5)
    print(name, '長度', info[name], '相似度', round(r, 3), '峰值', round(float(p), 2), os.path.getsize(f'{OUT}/{name}.mp3') // 1024, 'KB')
json.dump(info, open(f'{OUT}/music.json', 'w'))
