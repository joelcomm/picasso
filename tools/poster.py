"""Portraits for the promotional image: one figure per room, and the two finished layouts.  poster.py shoot | poster.py make FONT_DIR"""
import sys, base64, os
from playwright.sync_api import sync_playwright
from view import ARGS
sys_dir = '/tmp/poster'; os.makedirs(sys_dir, exist_ok=True)
JS = '''([room,who,ang,dist,eye,aim,side,event])=>{const P=picasso,w=P.walker,A=P.post.render,B=P.view.render;P.setMode(event?'still':'walk');const R=P.rooms[room];P.enter(R);P.shatter.armed=false;
 const t={face:()=>[P.world.figures[0].group.position,P.world.figures[0].facing],guitarist:()=>[P.blue.elder.group.position,P.blue.elder.facing],acrobat:()=>[P.circus.acrobat.group.position,P.circus.acrobat.facing],line:()=>{const s=P.line.shapes.find(s=>s.name===who.split(':')[1]);return [s,s.yaw]}}[who.split(':')[0]]();
 const a=t[1]+ang,x=t[0].x+Math.sin(a)*dist,z=t[0].z+Math.cos(a)*dist,yaw=a+side,pitch=Math.atan2(aim-eye,dist);const put=()=>{w.pos.set(x,eye,z);w.yaw=w.tYaw=yaw;w.pitch=w.tPitch=pitch;w.vel.set(0,0);w.bob=0};
 P.world.figures[0].gaze=null;P.post.render=()=>{};P.view.render=()=>{};for(let i=0;i<120;i++){put();P.frame(1/30)}P.post.render=A;P.view.render=B;put();P.frame(1/60)}'''
SHOTS = {'face': ('street', 'face', -.42, 1.35, 1.62, 1.42, 0, 0), 'blue': ('blue', 'guitarist', -.25, 1.9, 1.5, 1.2, 0, 1), 'rose': ('circus', 'acrobat', -.3, 3.3, 1.9, 1.75, 0, 0), 'rosetall': ('circus', 'acrobat', -.3, 3.3, 1.9, 3.1, 0, 0), 'line': ('line', 'line:harlequin', .12, 2.75, 1.6, 1.25, 0, 0)}
if sys.argv[1] == 'shoot':
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 1080, 'height': 1920}); pg.goto('http://127.0.0.1:5199/?capture'); pg.wait_for_function('window.ready===true', timeout=120000); pg.add_style_tag(content='#ui,#title,#stick{display:none!important}')
        for n, s in SHOTS.items():
            if len(sys.argv) > 2 and n not in sys.argv[2:]: continue
            pg.evaluate(JS, list(s)); pg.screenshot(path=f'{sys_dir}/{n}.png')
        b.close()
else:
    font = sys.argv[2]; f = lambda w: 'data:font/woff2;base64,' + base64.b64encode(open(f'{font}/jost-latin-{w}-normal.woff2', 'rb').read()).decode(); img = {n: 'data:image/png;base64,' + base64.b64encode(open(f'{sys_dir}/{n}.png', 'rb').read()).decode() for n in SHOTS}
    WORDS = ["Picasso's", 'World']; paint = ['#f1e4c4', '#d58e84', '#c8943f', '#9ba688', '#ebbcab', '#bfb9a8', '#e2b96b']
    def tiles(words, br):
        n, out = 0, ''
        for w in words:
            out += f'<span class="w">'
            for ch in w: a, b = n * 37 % 9, n * 23 % 11; out += f'<i style="background:{paint[n * 5 % 7]};transform:rotate({n * 47 % 9 - 4}deg) translateY({n * 31 % 7 - 3}%);clip-path:polygon({a}% {b}%,{100 - b}% 0,100% {100 - a}%,{b}% 100%)">{ch}</i>'; n += 1
            out += '</span>' + br
        return out
    # panel: name, corners, picture width, picture left, picture top
    LAY = {'wide': (1920, 1080, 148, 46, 58, 690, '', [('face', [(0, 0), (520, 0), (468, 1080), (0, 1080)], 740, -60, -20), ('blue', [(530, 0), (948, 0), (992, 1080), (478, 1080)], 700, 392, -120), ('rose', [(958, 0), (1452, 0), (1404, 1080), (1002, 1080)], 700, 860, 0), ('line', [(1462, 0), (1920, 0), (1920, 1080), (1414, 1080)], 700, 1312, -160)]),
           'tall': (1080, 1920, 164, 50, 74, 668, '<br>', [('face', [(0, 0), (562, 0), (528, 988), (0, 940)], 700, -70, 0), ('blue', [(572, 0), (1080, 0), (1080, 940), (538, 989)], 690, 460, -75), ('rosetall', [(0, 950), (528, 998), (556, 1920), (0, 1920)], 580, -10, 925), ('line', [(538, 999), (1080, 950), (1080, 1920), (566, 1920)], 760, 424, 925)])}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, (W, H, big, small, url, top, br, panels) in LAY.items():
            ph = ''.join(f'<div style="position:absolute;inset:0;clip-path:polygon({",".join(f"{x}px {y}px" for x, y in c)})"><div style="position:absolute;left:{l}px;top:{t}px;width:{w}px;height:{round(w * 16 / 9)}px;background:url({img[n]}) 0 0/100% 100%;"></div></div>' for n, c, w, l, t in panels)
            under = ''.join(f'<div style="position:absolute;inset:0;clip-path:polygon({",".join(f"{x}px {y}px" for x, y in c)});background:{col}"></div>' for (n, c, *_), col in zip(panels, ['#c9a878', '#20445f', '#d2a58f', '#ece6d8']))
            html = f"<style>@font-face{{font-family:J;font-weight:700;src:url({f(700)})}}@font-face{{font-family:J;font-weight:600;src:url({f(600)})}}*{{margin:0;box-sizing:border-box}}body{{width:{W}px;height:{H}px;background:#1b1511;font-family:J;color:#1b1511;overflow:hidden;position:relative}}main{{position:absolute;left:0;right:0;top:{top}px;text-align:center;filter:drop-shadow(0 6px 22px rgba(27,21,17,.55))}}h1{{font-size:{big}px;line-height:1.02;font-weight:700;white-space:nowrap}}.w{{display:inline-block;margin:0 .1em}}i{{font-style:normal;display:inline-block;padding:.05em .1em .13em}}p,b{{display:inline-block;transform:rotate(-.6deg);padding:8px 32px 11px}}p{{font-weight:600;font-size:{small}px;background:#f1e4c4;margin-top:22px}}b{{font-weight:700;font-size:{url}px;background:#d58e84;transform:rotate(.7deg);margin:14px 0 0 18px;{f'position:absolute;margin:0;left:50%;white-space:nowrap;top:{1738 - top}px;transform:translateX(-50%) rotate(.7deg)' if br else ''}}}</style>{under}{ph}<main><h1>{tiles(["Picasso's", 'World'], br)}</h1><p>One artist. Four ways of seeing.</p>{br}<b>comm.us/picasso</b></main>"
            pg = b.new_page(viewport={'width': W, 'height': H}); pg.set_content(html); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(500); pg.screenshot(path=f'picassos-world-image-{"wide" if name == "wide" else "vertical"}.png')
        b.close()
