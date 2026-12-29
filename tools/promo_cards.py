"""Transparent title and label cards for the promo, in Jost (SIL OFL), and the finished edit.  promo_cards.py FONT_DIR SONG.wav IN.mp4 OUT.mp4 W H"""
import sys, base64, subprocess, numpy as np, librosa, soundfile as sf
from playwright.sync_api import sync_playwright
font, song, src, out, W, H = *sys.argv[1:5], int(sys.argv[5]), int(sys.argv[6]); tall = H > W; B = 0.53406
LABELS = [('You can walk into this', .35, 7.4), ('Cubism', 8.4, 15.4), ('The Blue Period', 16.4, 29.2), ('The Rose Period', 31, 45.4), ('The single line', 46.4, 59.2)] # beats in, out
f = lambda w: 'data:font/woff2;base64,' + base64.b64encode(open(f'{font}/jost-latin-{w}-normal.woff2', 'rb').read()).decode()
css = f"@font-face{{font-family:J;font-weight:700;src:url({f(700)})}}@font-face{{font-family:J;font-weight:600;src:url({f(600)})}}*{{margin:0;box-sizing:border-box}}body{{width:{W}px;height:{H}px;font-family:J;color:#1b1511;overflow:hidden}}"
paint = ['#f1e4c4', '#d58e84', '#c8943f', '#9ba688', '#ebbcab', '#bfb9a8', '#e2b96b']; n = 0; rows = ''
for word in ["Picasso's", 'World']:
    rows += '<div>'
    for ch in word: a, b = n * 37 % 9, n * 23 % 11; rows += f'<i style="background:{paint[n * 5 % 7]};transform:rotate({n * 47 % 9 - 4}deg) translateY({n * 31 % 7 - 3}%);clip-path:polygon({a}% {b}%,{100 - b}% 0,100% {100 - a}%,{b}% 100%)">{ch}</i>'; n += 1
    rows += '</div>'
big, small, lab = (158, 50, 62) if tall else (200, 52, 50)
title = f'<style>{css}main{{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(27,21,17,.38);{"padding-bottom:180px" if tall else ""}}}h1{{font-size:{big}px;line-height:1;font-weight:700;text-align:center}}h1 div{{margin:.05em 0}}i{{font-style:normal;display:inline-block;padding:.05em .1em .13em}}p{{font-weight:600;font-size:{small}px;background:#f1e4c4;padding:10px 30px;transform:rotate(-.6deg);margin-top:46px}}b{{color:#1b1511;background:#d58e84;font-weight:700;font-size:{round(small * 1.3)}px;padding:8px 36px 12px;margin-top:30px;transform:rotate(.7deg)}}</style><main><h1>{rows}</h1><p>One artist. Four ways of seeing.</p><b>comm.us/picasso</b></main>'
label = lambda t: f'<style>{css}div{{position:absolute;{"left:0;right:0;top:250px;text-align:center" if tall else "left:90px;bottom:84px"}}}span{{display:inline-block;font-weight:600;font-size:{lab}px;background:#f1e4c4;padding:8px 32px 10px;transform:rotate(-.8deg)}}</style><div><span>{t}</span></div>'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': W, 'height': H})
    for i, h in enumerate([label(t) for t, *_ in LABELS] + [title]): pg.set_content(h); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(200); pg.screenshot(path=f'/tmp/card{i}.png', omit_background=True)
    b.close()
# One song, straight through, starting 68 beats before its last chord; a little room is added so that chord can ring.
x, sr = sf.read(song); dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout); a = int((124.99 - 68 * B - .02) * sr); y = np.zeros((int(dur * sr), 2)); seg = x[a:a + len(y)]; y[:len(seg)] = seg
r = np.random.default_rng(3); L = int(2.2 * sr); ir = r.standard_normal((L, 2)) * np.exp(-np.arange(L) / sr * 3.1)[:, None]; ir = np.apply_along_axis(lambda c: np.convolve(c, np.ones(9) / 9, 'same'), 0, ir)
from scipy.signal import fftconvolve
wet = np.stack([fftconvolve(y[:, c], ir[:, c])[:len(y)] for c in (0, 1)], 1); wet *= .16 * np.sqrt((y ** 2).mean() / (wet ** 2).mean()); g = np.linspace(0, 1, len(y))[:, None]; late = np.clip((np.arange(len(y)) / sr - 67 * B) / .5, 0, 1)[:, None]
tail = fftconvolve(y[:, 0] * (np.arange(len(y)) / sr > 67.7 * B), ir[:, 0])[:len(y)], fftconvolve(y[:, 1] * (np.arange(len(y)) / sr > 67.7 * B), ir[:, 1])[:len(y)]; tail = np.stack(tail, 1); tail *= .17 / (abs(tail).max() + 1e-9) * abs(y).max() * 2.2
y = y + wet * .35 + tail; k = int(.03 * sr); y[:k] *= np.linspace(0, 1, k)[:, None]; k = int(.7 * sr); y[-k:] *= np.linspace(1, 0, k)[:, None]; sf.write('/tmp/promo.wav', y * .7 / abs(y).max(), sr)
T = [(s * B, e * B) for _, s, e in LABELS] + [(63.6 * B, dur + 1)]; fc = ''; last = '[0:v]'
for i, (s, e) in enumerate(T): fi = .28 if i < len(LABELS) else .6; fc += f'[{i + 1}:v]format=rgba,fade=in:st={s:.3f}:d={fi}:alpha=1,fade=out:st={e - .25:.3f}:d=0.25:alpha=1[c{i}];{last}[c{i}]overlay=0:0:enable=\'between(t,{s:.3f},{e:.3f})\'[v{i}];'; last = f'[v{i}]'
fc += f'{last}format=yuv420p[v];[{len(T) + 1}:a]loudnorm=I=-15:TP=-1.5:LRA=9[a]'
cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-i', src]
for i in range(len(T)): cmd += ['-loop', '1', '-framerate', '30', '-t', f'{dur:.3f}', '-i', f'/tmp/card{i}.png']
subprocess.run(cmd + ['-i', '/tmp/promo.wav', '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', f'{dur:.3f}', '-c:v', 'libx264', '-b:v', '14M', '-maxrate', '20M', '-bufsize', '28M', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', out], check=True); print(out, round(dur, 2), 's')
