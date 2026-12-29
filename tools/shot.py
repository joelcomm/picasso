"""Usage: shot.py URL OUT.png [W H] ['js to run before the shot']"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1:3]; W, H = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (1600, 900)
js = sys.argv[5] if len(sys.argv) > 5 else None
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': W, 'height': H})
    pg.on('console', lambda m: print('console', m.type, m.text[:600]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None)
    pg.on('pageerror', lambda e: print('PAGEERROR', e))
    pg.goto(url); pg.wait_for_function('window.ready===true', timeout=60000)
    if js: print(pg.evaluate(js))
    pg.screenshot(path=out); b.close()
