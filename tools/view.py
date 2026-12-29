"""Usage: view.py out_prefix W H SHOT...
SHOT = title | tourSECONDS | room:x,y,z,yawdeg,pitch[,seconds after the room's event]
room = street (world), blue (door-local), circus (tent-local), line (void-local), exitdoor / linedoor / rosedoor / bluedoor (door-local, viewed from a side with '-' suffix for the far room)"""
import sys
from playwright.sync_api import sync_playwright
JS='''([r,v,ev])=>{const P=picasso,w=P.walker,D=P.doors;P.setMode("walk");
 const F={street:{r:P.street,f:{toWorld:(x,z)=>[x,z],yaw:0}},blue:{r:P.blue,f:D.blue.frame},circus:{r:P.circus,f:P.TENT},line:{r:P.line,f:P.VOID},bluedoor:{r:P.street,f:D.blue.frame},rosedoor:{r:P.blue,f:D.rose.frame},linedoor:{r:P.circus,f:D.line.frame},exitdoor:{r:P.street,f:D.exit.frame},'exitdoor-':{r:P.line,f:D.exit.frame},'linedoor-':{r:P.line,f:D.line.frame}}[r];
 const [x,z]=F.f.toWorld(v[0],v[2]);P.enter(F.r);w.pos.set(x,v[1],z);w.yaw=w.tYaw=v[3]*Math.PI/180+F.f.yaw;w.pitch=w.tPitch=v[4]||0;w.vel.set(0,0);P.shatter.armed=false;P.world.figures[0].gaze=null;
 const a=P.post.render,b=P.view.render;P.post.render=()=>{};P.view.render=()=>{};for(let i=0;i<70;i++)P.frame(.033);
 if(ev){({blue:P.blue.remember,circus:P.circus.fold,line:P.line.unspool})[F.r.name]?.();for(let i=0;i<ev*30;i++)P.frame(1/30)}P.post.render=a;P.view.render=b;P.frame(.016)}'''
ARGS=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
def tour(pg, t):
    pg.evaluate('t=>{const P=picasso;P.startTour();const a=P.post.render,b=P.view.render;P.post.render=()=>{};P.view.render=()=>{};while(P.tourTime<t-1/30)P.frame(1/30);P.post.render=a;P.view.render=b;P.frame(1/60)}', t)
def shot(pg, a):
    if a.startswith('tour'): return tour(pg, float(a[4:]))
    r, v = a.split(':'); v = [float(q) for q in v.split(',')]; pg.evaluate(JS, [r, v[:5], v[5] if len(v) > 5 else 0])
if __name__ == '__main__':
    out, W, H = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': W, 'height': H})
        pg.on('console', lambda m: print('console', m.type, m.text[:1800]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None)
        pg.on('pageerror', lambda e: print('PAGEERROR', (e.stack or str(e))[:900]))
        pg.goto('http://127.0.0.1:5199/?capture'); pg.wait_for_function('window.ready===true', timeout=60000)
        for i, a in enumerate(sys.argv[4:]):
            if a != 'title': pg.add_style_tag(content='#title,#ui{display:none!important}'); shot(pg, a)
            pg.screenshot(path=f'{out}{i}.png')
        b.close()
