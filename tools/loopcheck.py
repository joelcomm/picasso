"""The whole loop under test: seams at every door, walking both ways round, collisions, the Tour's path, and its first and last frames."""
import io, sys
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
sys.path.insert(0, 'tools'); from view import ARGS
want = set(sys.argv[1:]) or {'seam', 'walk', 'tour', 'match', 'cpu', 'faces'}
def stat(a, b):
    d = ImageChops.difference(a, b).convert('L'); h = d.histogram(); n = sum(h); return sum(i * v for i, v in enumerate(h)) / n, sum(h[24:]) / n * 100
SEAM = '''([door,lx,lz,yaw,pitch])=>{const P=picasso,D=P.doors[door],f=D.frame,w=P.walker,[X,Z]=f.toWorld(lx,lz),r=lz>0?D.a:D.b;if(P.room!==r.name)P.enterQuiet(r);w.pos.set(X,1.62,Z);w.yaw=w.tYaw=yaw+f.yaw;w.pitch=w.tPitch=pitch;w.vel.set(0,0);w.bob=0;P.shatter.armed=false;P.frame(0)}'''
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
    pg.on('console', lambda m: errs.append(m.text[:300]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None); pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto('http://127.0.0.1:5199/?capture'); pg.wait_for_function('window.ready===true'); pg.add_style_tag(content='#ui,#title{display:none!important}')
    pg.evaluate('()=>{const P=picasso;P.setMode("walk")}'); snap = lambda: Image.open(io.BytesIO(pg.screenshot())).convert('RGB')
    LOCK = '''()=>{const P=picasso,w=P.walker,D=P.doors.exit,A=P.post.render,B=P.view.render;P.post.render=()=>{};P.view.render=()=>{};let n=0;P.exitDoor.open=false;for(let k=0;k<40;k++){P.enter(P.street);const [x,z]=D.frame.toWorld((k%8-3.5)*.3,2.6);w.pos.set(x,1.62,z);w.keys.add('KeyW');for(let i=0;i<150;i++){const [gx,gz]=D.frame.toWorld((k%5-2)*.2,-1);w.tYaw=Math.atan2(w.pos.x-gx,w.pos.z-gz);P.frame(1/60);if(P.room!=='street')n++}w.keys.clear()}P.post.render=A;P.view.render=B;P.exitDoor.open=true;return n}'''
    if 'walk' in want: print('white door before it has been used: 40 attempts to walk in,', pg.evaluate(LOCK), 'frames inside')
    pg.evaluate('()=>{picasso.exitDoor.open=true}')
    if 'seam' in want:
        for door in ['blue', 'rose', 'line', 'exit']:
            pg.evaluate(SEAM, [door, 0, .5, 0, 0]); pg.evaluate('()=>{const P=picasso,a=P.post.render,b=P.view.render;P.post.render=()=>{};P.view.render=()=>{};for(let i=0;i<200;i++){P.walker.vel.set(0,0);P.frame(1/30)}P.post.render=a;P.view.render=b}')
            for name, lx, yaw, pitch in [('in', 0, 0, 0), ('in, off centre', -.25, .6, .05), ('out', 0, 3.14159, 0), ('out, turned', .2, 2.5, .1)]:
                S = lambda z: (pg.evaluate(SEAM, [door, lx, z, yaw, pitch]), pg.evaluate(SEAM, [door, lx, z, yaw, pitch]), snap())[2]
                A, B, C = S(.001), S(-.001), S(.003); m, q = stat(A, B); cm, cq = stat(A, C); print(f'seam {door:5s} {name:15s} {m:.3f}/255 {q:.3f}%   control {cm:.3f} {cq:.3f}%', '' if q < cq * 1.6 + .3 else '  <-- CHECK')
                if q >= cq * 1.6 + .3: A.save(f'/tmp/bad_{door}_a.png'); B.save(f'/tmp/bad_{door}_b.png')
    MUTE = 'const P=picasso;P.view.render=()=>{};P.post.render=()=>{};'
    if 'tour' in want:
        print('tour', pg.evaluate('''()=>{const P=picasso,c=P.camera.clone(),o=[],cl=[],m={speed:0,deg:0,accel:0},D=Object.values(P.doors);let pq,pp,pv,room=P.street;const cross=[];
          for(let t=0;t<=P.TOUR.length;t+=1/30){P.tourCamera(t,c);const v=c.position.clone(),u=c.quaternion.clone();let vel=null;if(pp){vel=v.clone().sub(pp).multiplyScalar(30);const s=vel.length(),w=u.angleTo(pq)*30*57.3;if(w>27||s>3)o.push([+t.toFixed(1),+s.toFixed(2),+w.toFixed(0)]);m.speed=Math.max(m.speed,s);m.deg=Math.max(m.deg,w);if(pv)m.accel=Math.max(m.accel,vel.clone().sub(pv).length()*30);
              for(const d of D){const a=d.frame.toLocal(pp.x,pp.z),b=d.frame.toLocal(v.x,v.z);if((d.a===room&&a[1]>0&&b[1]<=0||d.b===room&&a[1]<=0&&b[1]>0)&&Math.abs(b[0])<.75){room=d.other(room);cross.push(t.toFixed(1)+' -> '+room.name+' (x '+b[0].toFixed(2)+')')}}}
            pp=v;pq=u;pv=vel;const q=room.collide(v.x,v.z,v.x,v.z);if(t>1&&t<149&&Math.hypot(q[0]-v.x,q[1]-v.z)>.06&&room!==P.street)cl.push(t.toFixed(1)+' '+room.name+' wall '+Math.hypot(q[0]-v.x,q[1]-v.z).toFixed(2));for(const [x,z,r] of room.obstacles){const d=Math.hypot(v.x-x,v.z-z);if(d<r+.3)cl.push(t.toFixed(1)+' '+room.name+' obstacle '+d.toFixed(2)+' (r '+r+')')}}
          return JSON.stringify({...m,cross,fast:o.filter((_,i)=>i%10==0),contact:cl.filter((_,i)=>i%6==0)})}'''))
    if 'match' in want:
        pg.evaluate('''()=>{const P=picasso;P.startTour();P.frame(1/30)}'''); first = snap()
        pg.evaluate('''()=>{const P=picasso,a=P.post.render,b=P.view.render;P.post.render=()=>{};P.view.render=()=>{};while(P.tourTime<P.TOUR.length-1.5/30)P.frame(1/30);P.post.render=a;P.view.render=b;P.frame(0)}'''); last = snap()
        pg.evaluate('()=>picasso.frame(1/30)'); again = snap(); pg.evaluate('()=>picasso.frame(1/30)'); nxt = snap()
        print('tour ends at', pg.evaluate('picasso.tourTime'), ' last vs first: %.3f/255, %.3f%% px' % stat(last, first), '| across the loop point: %.3f, %.3f%%' % stat(last, again), '| ordinary next frame: %.3f, %.3f%%' % stat(again, nxt)); first.save('/tmp/first.png'); last.save('/tmp/last.png'); pg.evaluate('()=>picasso.setMode("walk")')
    if 'walk' in want:
        for label, order in [('street>blue>circus>line>street', ['blue', 'rose', 'line', 'exit']), ('street>line>circus>blue>street', ['exit', 'line', 'rose', 'blue'])]:
            print(label, pg.evaluate('''(order)=>{const P=picasso,w=P.walker;const A=P.post.render,B=P.view.render;P.post.render=()=>{};P.view.render=()=>{};P.setMode('walk');P.exitDoor.open=true;P.enter(P.street);const [sx,sz]=P.doors.blue.frame.toWorld(1,7);w.pos.set(sx,1.62,sz);w.vel.set(0,0);w.keys.add('KeyW');let t=0,log=[],jump=0,px=sx,pz=sz,stuck=0;
              for(const k of order){const D=P.doors[k],from=P.room,side=D.a.name===from?1:-1,target=D.other(P.rooms[from]).name;let stage=0,t0=t;while(P.room!==target&&t-t0<60){const [lx,lz]=D.frame.toLocal(w.pos.x,w.pos.z);let g;if(stage===0){g=D.frame.toWorld(0,side*1.6);if(Math.hypot(lx,lz-side*1.6)<.35)stage=1}else g=D.frame.toWorld(0,-side*1.2);w.tYaw=Math.atan2(w.pos.x-g[0],w.pos.z-g[1]);P.frame(1/60);t+=1/60;const s=Math.hypot(w.pos.x-px,w.pos.z-pz);if(s>.1)log.push('STEP '+s.toFixed(2)+' in '+P.room+' '+D.frame.toLocal(px,pz).map(q=>q.toFixed(2))+' to '+D.frame.toLocal(w.pos.x,w.pos.z).map(q=>q.toFixed(2)));jump=Math.max(jump,s);if(s<.004&&++stuck%45===44){const q=Math.random()<.5?'KeyA':'KeyD';w.keys.add(q);for(let i=0;i<40;i++){P.frame(1/60);t+=1/60}w.keys.delete(q)}px=w.pos.x;pz=w.pos.z}
                log.push(target+(P.room===target?' @'+t.toFixed(0)+'s':' FAILED at '+D.frame.toLocal(w.pos.x,w.pos.z).map(q=>q.toFixed(1))));if(P.room!==target)break;for(let i=0;i<30;i++){P.frame(1/60);t+=1/60}px=w.pos.x;pz=w.pos.z}
              w.keys.clear();P.post.render=A;P.view.render=B;return log.join(', ')+'; largest step '+(jump*100).toFixed(1)+' cm'}''', order))
        print(pg.evaluate('''()=>{const P=picasso,w=P.walker;P.exitDoor.open=true;P.enter(P.street);w.pos.set(...(([x,z])=>[x,1.62,z])(P.doors.blue.frame.toWorld(0,6)));let bad={},n=0,vis={},cross=0,room=P.street;const D=Object.values(P.doors),ks=['KeyW','KeyA','KeyD','KeyS'];
          for(let i=0;i<150000;i++){if(i%35===0){w.keys.clear();w.keys.add(ks[Math.random()<.65?0:Math.floor(Math.random()*4)]);w.tYaw+=(Math.random()-.5)*1.8;if(Math.random()<.45){const near=D.filter(d=>d.touches(room)),d=near[Math.floor(Math.random()*near.length)];w.tYaw=Math.atan2(w.pos.x-d.frame.x,w.pos.z-d.frame.z)}}
            w.update(1/30,P.camera,room);let nx=room;for(const d of D){const r=d.crossed(room,w.pos);if(r!==room)nx=r}if(nx!==room){room=nx;cross++}vis[room.name]=(vis[room.name]||0)+1;
            for(const [x,z,r] of room.obstacles)if(Math.hypot(w.pos.x-x,w.pos.z-z)<r-.02){bad['obstacle '+room.name]=(bad['obstacle '+room.name]||0)+1}
            const q=room.collide(w.pos.x,w.pos.z,w.pos.x,w.pos.z);if(Math.hypot(q[0]-w.pos.x,q[1]-w.pos.z)>.05){bad['wall '+room.name]=(bad['wall '+room.name]||0)+1}}
          w.keys.clear();P.enter(P.street);return 'random walk 5000 s: '+cross+' door crossings, share of time '+JSON.stringify(Object.fromEntries(Object.entries(vis).map(([k,v])=>[k,Math.round(v/1500)+'%'])))+', violations '+JSON.stringify(bad)}'''))
    if 'cpu' in want:
        for r, d in [('street', 'blue'), ('blue', 'rose'), ('circus', 'line'), ('line', 'exit')]:
            print('cpu', r, pg.evaluate('''([r,d])=>{const P=picasso,D=P.doors[d],A=P.post.render,B=P.view.render;P.post.render=()=>{};P.view.render=()=>{};P.enter(P.rooms[r]);const s=D.a.name===r?1:-1,[x,z]=D.frame.toWorld(0,s*2);P.walker.pos.set(x,1.62,z);P.walker.tYaw=P.walker.yaw=D.frame.yaw+(s>0?0:Math.PI);for(let i=0;i<60;i++)P.frame(1/60);const t=performance.now();for(let i=0;i<200;i++)P.frame(1/60);const m=(performance.now()-t)/200;P.post.render=A;P.view.render=B;return m.toFixed(2)+' ms per frame at its door'}''', [r, d]))
    if 'faces' in want:
        print(pg.evaluate('''()=>{const P=picasso,out=[];for(const f of [P.blue,P.circus,P.street].flatMap(r=>r.figures)){const g=f.group.position,pen=f.pen;let prev=null,worst=0,recol=0;const c={x:0,z:0};
          for(let i=0;i<=760;i++){const a=(i-40)*Math.PI/360;c.x=g.x+Math.sin(a+f.facing)*1.4;c.z=g.z+Math.cos(a+f.facing)*1.4;f.neverBlink=true;const cur=new Map();pen.trace=(id,x,y,col,n)=>cur.set(id,[x,y,col&&col.join(),n]);f.update(c,5,1/60);if(prev&&i>40)for(const [id,s] of cur){const q=prev.get(id);if(!q)continue;if(q[2]!==s[2])recol++;if(q[3]===s[3])worst=Math.max(worst,Math.hypot(q[0]-s[0],q[1]-s[1]))}prev=cur}pen.trace=null;f.neverBlink=false;out.push(f.name+' '+worst.toFixed(3)+(recol?' RECOLOURED '+recol:''))}return 'largest step of any shape per half degree: '+out.join(', ')}'''))
    print('CONSOLE ERRORS:', errs or 'none'); b.close()
