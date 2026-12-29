"""Writes every screenshot in screenshots/. Shot syntax is explained in tools/view.py.  stills.py [ONLY_THIS_FOLDER]"""
import os, sys
from playwright.sync_api import sync_playwright
from view import shot, ARGS
SETS = {
 '1-street': {'1-doorway-and-street': 'street:.45,1.62,-5.2,46', '2-same-face-from-the-other-side': 'street:-.1,1.62,-9.6,133', '3-guitarist': 'street:-1.7,1.55,-53.2,40', '4-cafe-table': 'street:1.2,1.6,-62.6,-24', '5-blue-door-shut': 'tour29'},
 '2-blue-room': {'1-door-from-the-street': 'bluedoor:-.5,1.62,4.2,-6', '2-crossing-the-threshold': 'bluedoor:0,1.62,.14,-3', '3-guitarist': 'tour40', '4-rose-memory': 'tour46.5'},
 '3-rose-circus': {'1-the-warm-door-from-the-blue-room': 'tour55.5', '2-crossing': 'rosedoor:-.02,1.62,.62,0', '3-acrobat-on-the-ball': 'tour66', '4-the-cubist-fold': 'tour71.5', '5-harlequin': 'tour77.5'},
 '4-line-room': {'1-the-line-door-from-the-circus': 'tour87', '2-crossing': 'linedoor:0,1.62,.62,0', '3-one-line-from-the-front': 'line:3.03,1.6,-3.89,-146', '4-the-same-line-from-the-side': 'line:2.2,1.6,.27,-56', '5-unspooling': 'tour106.6', '6-lines-become-the-street': 'tour112', '7-back-on-the-street': 'tour120', '8-colour-returns': 'tour123.8'},
}
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 1920, 'height': 1080}); pg.goto('http://127.0.0.1:5199/?capture'); pg.wait_for_function('window.ready===true', timeout=90000)
    pg.add_style_tag(content='#ui,#title{display:none!important}')
    for folder, shots in SETS.items():
        if len(sys.argv) > 1 and sys.argv[1] != folder: continue
        os.makedirs(f'screenshots/{folder}', exist_ok=True)
        for name, s in shots.items(): shot(pg, s); pg.screenshot(path=f'screenshots/{folder}/{name}.jpg', quality=90, type='jpeg')
    b.close()
