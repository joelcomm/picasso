"""Renders the looping Tour frame by frame (perfectly even timing) and pipes it to ffmpeg.
Usage: record.py OUT.mp4 [W H FPS [FIRST COUNT]]
The Tour is 150 s, so at 30 fps frames 0..4499; two processes can each take half and be joined afterwards."""
import sys, base64, subprocess, time
from playwright.sync_api import sync_playwright
a = sys.argv; out = a[1]; W, H, F = (int(a[2]), int(a[3]), int(a[4])) if len(a) > 4 else (1920, 1080, 30)
FIRST, COUNT = (int(a[5]), int(a[6])) if len(a) > 6 else (0, 150 * F)
ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(F), '-i', '-', '-c:v', 'libx264', '-crf', '15', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': W, 'height': H}); pg.on('pageerror', lambda e: print('PAGEERROR', e))
    pg.goto('http://127.0.0.1:5199/?capture'); pg.wait_for_function('window.ready===true', timeout=90000)
    pg.evaluate('''([F,N])=>{const P=picasso;P.startTour();const r=P.post.render,q=P.view.render;P.post.render=()=>{};P.view.render=()=>{};for(let i=0;i<N;i++)P.frame(1/F);P.post.render=r;P.view.render=q;
      window.shot=first=>{P.frame(first?1e-9:1/F);return document.getElementById('view').toDataURL('image/jpeg',.96).slice(23)}}''', [F, FIRST])
    t0 = time.time()
    for i in range(COUNT):
        ff.stdin.write(base64.b64decode(pg.evaluate('f=>shot(f)', i == 0)))
        if i in (20, 200) or i % 300 == 299: print(i, round((time.time() - t0) / (i + 1), 3), 's/frame', flush=True)
    b.close()
ff.stdin.close(); ff.wait(); print('done', flush=True)
