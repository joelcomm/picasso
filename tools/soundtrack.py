"""Renders the Tour's sound through the game's own mixer, in step with the picture, as a 150 s WAV whose end runs into its start.
Usage: soundtrack.py OUT.wav"""
import sys, base64, numpy as np, wave
from playwright.sync_api import sync_playwright
from view import ARGS
SR, PRE, POST = 48000, 6, 3
JS = '''async([SR,PRE,POST])=>{const P=picasso,s=P.sound;P.post.render=()=>{};P.view.render=()=>{};const total=PRE+150+POST,off=new OfflineAudioContext(2,total*SR,SR);
 s.start(off);s.on=true;s.master.gain.value=.8;await s.loading;P.startTour();const L=91.4354;s.pos={street:L-PRE};const log=[];let i=0;const F=30;
 const step=()=>{const t=i/F;if(t<PRE)P.frame(0);else{if(P.tourTime>100&&P.tourTime<140&&!s.voices.street)s.pos.street=((P.tourTime-150)%L+L)%L;P.frame(1/F)}
   if(i%6===0)log.push([+(t-PRE).toFixed(2),P.room,...['street','blue','circus','line'].map(k=>s.voices[k]?+s.voices[k].g.gain.value.toFixed(3):0)]);i++;if(i/F<total-.05)off.suspend(i/F).then(step);if(i>1)off.resume()};
 step();const b=await off.startRendering();window.pcm=[0,1].map(c=>b.getChannelData(c));return log}'''
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS + ['--autoplay-policy=no-user-gesture-required']); pg = b.new_page(viewport={'width': 320, 'height': 180}); pg.on('pageerror', lambda e: print('PAGEERROR', e))
    pg.set_default_timeout(900000); pg.goto('http://127.0.0.1:5199/?capture'); pg.wait_for_function('window.ready===true')
    log = pg.evaluate(JS, [SR, PRE, POST])
    ch = [np.frombuffer(b''.join(base64.b64decode(pg.evaluate('''([c,a,n])=>{const u=new Uint8Array(window.pcm[c].slice(a,a+n).buffer);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)}''', [c, a, SR * 10])) for a in range(0, SR * (PRE + 150 + POST), SR * 10)), dtype=np.float32) for c in (0, 1)]
    b.close()
x = np.stack(ch, 1); n = 150 * SR; body = x[PRE * SR:PRE * SR + n].copy(); after = x[PRE * SR + n:]; m = int(2.5 * SR); u = np.linspace(0, 1, m)[:, None]
w = SR; best = max(range(-400, 401), key=lambda k: float((after[1000 + k + 400:1000 + k + 400 + w, 0] * body[1400:1400 + w, 0]).sum())); print('end meets start within %.1f ms, similarity %.3f' % (best / SR * 1000, np.corrcoef(after[1400 + best:1400 + best + w, 0], body[1400:1400 + w, 0])[0, 1]))
body[:m] = body[:m] * u + after[:m] * (1 - u)      # what follows the last frame melts into the first
pk = abs(body).max(); print('peak', round(float(pk), 3)); np.save('/tmp/track.npy', body)
with wave.open(sys.argv[1], 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(body, -1, 1) * 32767).astype('<i2').tobytes())
import json; json.dump(log, open('/tmp/mixlog.json', 'w'))
