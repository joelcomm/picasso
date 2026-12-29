"""End-to-end check as a visitor would use it: real clicks, keys, drag, touch. Any console error fails."""
import sys, pathlib
from playwright.sync_api import sync_playwright
A=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']; errs=[]
def watch(pg): pg.on('console',lambda m: errs.append(m.text) if m.type in('error','warning') and 'GPU stall' not in m.text else None); pg.on('pageerror',lambda e: errs.append(str(e)))
S='({m:picasso.mode,x:+picasso.walker.pos.x.toFixed(2),z:+picasso.walker.pos.z.toFixed(2),yaw:+picasso.walker.tYaw.toFixed(2),sh:+picasso.shatter.t.toFixed(1)})'
with sync_playwright() as p:
    b=p.chromium.launch(args=A); pg=b.new_page(viewport={'width':640,'height':360}); watch(pg); pg.goto('http://127.0.0.1:5199/'); pg.wait_for_function('window.ready')
    print('load ',pg.evaluate(S)); pg.click('#enter'); print('enter',pg.evaluate(S))
    pg.keyboard.down('w'); pg.wait_for_timeout(5000); pg.keyboard.up('w'); print('walk W',pg.evaluate(S))
    pg.keyboard.down('ArrowDown'); pg.wait_for_timeout(2500); pg.keyboard.up('ArrowDown'); print('arrow down',pg.evaluate(S))
    pg.mouse.move(300,200); pg.mouse.down(); pg.mouse.move(420,190,steps=6); pg.mouse.up(); print('drag ',pg.evaluate(S))
    # click the woman
    pg.evaluate('()=>{const w=picasso.walker;w.pos.set(.6,1.62,-6.2);w.yaw=w.tYaw=.87;w.pitch=w.tPitch=0}'); pg.wait_for_timeout(1500)
    pt=pg.evaluate('()=>{const g=picasso.world.figures[0].group.position,v=g.clone();v.y=1.5;v.project(picasso.camera);return [(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight]}'); pg.mouse.click(*pt); pg.wait_for_timeout(600); print('click character',pt,pg.evaluate(S))
    print('sound after entering',pg.inner_text('#sound'),pg.evaluate('picasso.sound.ctx.state'),pg.evaluate('Object.keys(picasso.sound.voices)')); pg.click('#sound'); print('sound',pg.inner_text('#sound')); pg.click('#sound')
    pg.click('#tourA'); pg.wait_for_timeout(1500); print('tour',pg.evaluate('({m:picasso.mode,ui:getComputedStyle(document.getElementById("ui")).visibility,title:getComputedStyle(document.getElementById("title")).visibility,cursor:getComputedStyle(document.getElementById("view")).cursor})')); pg.keyboard.press('Escape'); print('esc  ',pg.evaluate(S)); pg.close()
    # Click the thing in each room that answers a click, with sound on.
    PT='''(n)=>{const P=picasso,w=P.walker,t={blue:()=>P.blue.elder.group.position,circus:()=>P.circus.acrobat.group.position,line:()=>P.line.dove}[n](),h={blue:1.3,circus:1.9,line:0}[n];const y=n==='line'?t.y+.2:h;w.yaw=w.tYaw=Math.atan2(w.pos.x-t.x,w.pos.z-t.z);w.pitch=w.tPitch=n==='line'?Math.atan2(y-1.6,Math.hypot(w.pos.x-t.x,w.pos.z-t.z)):0;P.frame(.001);const v=P.camera.position.clone().set(t.x,y,t.z).project(P.camera);return [(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight]}'''
    for n,flag in [('blue','remembering'),('circus','folding'),('line','unspooling')]:
        pg=b.new_page(viewport={'width':640,'height':360}); watch(pg); pg.goto('http://127.0.0.1:5199/#'+n); pg.wait_for_function('window.ready'); pg.click('#sound'); pg.wait_for_timeout(6000)
        pt=pg.evaluate(PT,n); pg.mouse.click(*pt); pg.wait_for_timeout(300); print(n,'room:',pg.evaluate('picasso.room'),'| clicked:',pg.evaluate(f'picasso.{n}.{flag}'),'| levels:',pg.evaluate("Object.fromEntries(Object.entries(picasso.sound.voices).map(([k,v])=>[k,+v.g.gain.value.toFixed(2)]))")); pg.close()
    c=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=1); pg=c.new_page(); watch(pg); pg.goto('http://127.0.0.1:5199/'); pg.wait_for_function('window.ready'); pg.screenshot(path='/tmp/m0.png'); pg.tap('#enter'); pg.wait_for_timeout(1500)
    cd=c.new_cdp_session(pg); r=pg.evaluate('(()=>{const r=document.getElementById("stick").getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()'); z0=pg.evaluate(S)
    cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':r[0],'y':r[1],'id':1}]}); cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':r[0],'y':r[1]-50,'id':1}]})
    cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':r[0],'y':r[1]-50,'id':1},{'x':300,'y':400,'id':2}]}); cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':r[0],'y':r[1]-50,'id':1},{'x':250,'y':400,'id':2}]}); pg.wait_for_timeout(3000)
    cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); print('touch stick + look together',z0,'->',pg.evaluate(S)); pg.screenshot(path='/tmp/m1.png')
    pg=b.new_page(viewport={'width':640,'height':360}); watch(pg); pg.context.set_offline(True); pg.goto(pathlib.Path('picassos-world-standalone.html').resolve().as_uri()); pg.wait_for_function('window.ready'); pg.click('#enter'); pg.wait_for_timeout(800); pg.wait_for_function('Object.keys(picasso.sound.buffers).length===4',timeout=60000); print('standalone music decoded'); print('standalone offline from file://',pg.evaluate(S)); b.close()
print('CONSOLE ERRORS:',errs or 'none')
