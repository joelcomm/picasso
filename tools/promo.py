"""The 40-second promo: nine shots filmed inside the world, silent. promo.py OUT.mp4 W H FPS [FIRST_SHOT END_SHOT]   (or: promo.py --sheet OUT.png W H)
Shots that name a tour second are filmed along the Tour's own path, at the speed given."""
import sys, base64, subprocess, time
from playwright.sync_api import sync_playwright
from view import ARGS
BEAT = 0.53406 # of the street music, whose last chord lands on beat 68, under the title
SHOTS = [ # beats, kind, from (tour second), speed, sideways reframing for tall pictures at the start, middle and end
 (8, 'face', 0, 1, (0, 0, 0)), (8, 'shatter', 0, 1, (0, 0, 0)), (6, 'tour', 32.4, 1.25, (0, 0, .05)), (8, 'tour', 42.6, 1.05, (.05, -.1, .12)), (6, 'tour', 57.4, 1.1, (.02, 0, 0)),
 (10, 'tour', 67.2, 1.05, (.1, -.12, .4)), (4, 'tour', 89.6, 1.25, (.22, .36, .4)), (10, 'tour', 105.0, 1.18, (-.12, 0, .15)), (12.2, 'tour', 120.4, 1.15, (0, 0, .1))]
JS = '''([kind,from,speed,fps,secs,shift])=>{const P=picasso,w=P.walker,A=P.post.render,B=P.view.render,quiet=f=>{P.post.render=()=>{};P.view.render=()=>{};f();P.post.render=A;P.view.render=B},tall=innerHeight>innerWidth,e=u=>u*u*(3-2*u);let n=0;
 const put=(x,y,z,yaw,pitch)=>{w.pos.set(x,y,z);w.yaw=w.tYaw=yaw;w.pitch=w.tPitch=pitch;w.vel.set(0,0);w.bob=0};
 const C=P.camera,pan=u=>{if(!tall){C.clearViewOffset();return}const k=u<.5?0:1,v=e(u*2-k),x=shift[k]+(shift[k+1]-shift[k])*v;C.setViewOffset(innerWidth,innerHeight,x*innerWidth,0,innerWidth,innerHeight)};
 if(kind==='tour'){quiet(()=>{P.startTour();while(P.tourTime<from)P.frame(1/30)});window.next=()=>{pan(Math.min(1,n++/(secs*fps)));P.frame(speed/fps)};return} C.clearViewOffset();
 P.setMode('walk');P.enter(P.street);P.shatter.armed=false;P.shatter.t=99;
 if(kind==='face'){const f=P.world.figures[0],g=f.group.position;f.gaze=null;const at=u=>{const a=f.facing-0.95+1.75*e(u),R=(tall?1.5:1.75)-0.12*u;put(g.x+Math.sin(a)*R,1.62,g.z+Math.cos(a)*R,a+(tall?0:0.2),tall?0.0:0.03)};quiet(()=>{for(let i=0;i<60;i++){at(0);P.frame(1/30)}});window.next=()=>{at(Math.min(1,++n/(secs*fps)));P.frame(1/fps)}}
 else{const at=u=>put(0.3+0.5*u,1.7,-55.6-1.5*u,-0.1-0.08*u,0.05);quiet(()=>{for(let i=0;i<60;i++){at(0);P.frame(1/30)}});let hit=false;window.next=()=>{at(++n/(secs*fps));if(!hit&&n/fps>.45){hit=true;P.shatter.fire(1.5,1,-63)}P.frame(1/fps)}}}'''
sheet = sys.argv[1] == '--sheet'; a = sys.argv[2:] if sheet else sys.argv[1:]; out, W, H = a[0], int(a[1]), int(a[2]); F = 30 if len(a) < 4 else int(a[3]); ONLY = range(*map(int, a[4:6])) if len(a) > 5 else range(99)
if not sheet: ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(F), '-i', '-', '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': W, 'height': H}); pg.on('pageerror', lambda e: print('PAGEERROR', e)); pg.goto('http://127.0.0.1:5199/?capture'); pg.wait_for_function('window.ready===true', timeout=90000)
    pg.evaluate("()=>{window.grab=()=>document.getElementById('view').toDataURL('image/jpeg',.96).slice(23)}"); t0 = time.time(); k = 0; frames = []
    beats = 0
    for i, (count, kind, start, speed, shift) in enumerate(SHOTS):
        n = round((beats + count) * BEAT * F) - round(beats * BEAT * F); beats += count
        if i not in ONLY: continue
        pg.evaluate(JS, [kind, start, speed, F, n / F, shift])
        for j in range(n):
            want = not sheet or j in (2, n // 2, n - 2)
            if want: d = base64.b64decode(pg.evaluate('()=>{next();return grab()}'))
            else: pg.evaluate('()=>{const P=picasso,A=P.post.render,B=P.view.render;P.post.render=()=>{};P.view.render=()=>{};next();P.post.render=A;P.view.render=B}'); continue
            if sheet: open(f'/tmp/ps_{k:02d}.jpg', 'wb').write(d); k += 1
            else: ff.stdin.write(d)
        print('shot', i + 1, round(time.time() - t0), 's', flush=True)
    b.close()
if sheet: subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/ps_%02d.jpg', '-frames:v', '1', '-vf', f"scale={200 if H > W else 400}:-1,tile=9x3" if H > W else "scale=400:-1,tile=3x9", out])
else: ff.stdin.close(); ff.wait()
