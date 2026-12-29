import { PLAZA } from './world.js';

/**
 * Four pieces of music, one per room, plus synthesised murmur, wings, glass, canvas and pen.
 * Each file in music/ holds a seamless loop with half a second of itself added at both ends, so that the
 * padding mp3 decoders insert never reaches the ear. TRACKS gives the exact loop lengths in seconds.
 */
const TRACKS = { street: 91.4354, blue: 88.98379, circus: 80.54524, line: 87.23692 }, LEAD = 0.3;
const OPEN = 18000, MUFFLED = 650; // filter cutoffs: in the room, and heard through its doorway
export class Sound {
  constructor() { this.on = false; this.buffers = {}; this.files = {}; this.fetching = this.fetch(); this.voices = {}; this.odd = 0; this.warm = false; document.addEventListener('visibilitychange', () => { if (this.ctx && this.on) document.hidden ? this.ctx.suspend() : this.ctx.resume(); }); }

  toggle() { this.on = !this.on; if (this.on) this.start(); this.ctx?.resume(); for (const [g, v] of [[this.master, 0.8], [this.music, 1]]) g?.gain.setTargetAtTime(this.on ? v : 0, this.ctx.currentTime, 0.3); return this.on; }

  /** given: an OfflineAudioContext, when the Tour's soundtrack is being rendered. */
  start(given) {
    if (this.ctx && !given) return;
    const c = this.ctx = given || new (window.AudioContext || window.webkitAudioContext)(); this.offline = !!given; this.voices = {};
    this.master = c.createGain(); this.master.gain.value = 0;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
    // A small stone street: short synthetic reverb.
    const len = c.sampleRate * 1.6, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const rev = c.createConvolver(); rev.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.28; rev.connect(wet).connect(this.master);
    // Music keeps clear of the compressor, so footsteps of loudness in one room never duck another.
    this.music = c.createGain(); this.music.gain.value = given ? 1 : 0; this.music.connect(c.destination);
    this.cafe = c.createGain(); this.cafe.gain.value = 0.03; this.cafe.connect(this.master);
    this.fx = c.createGain(); this.fx.gain.value = 0.6; this.fx.connect(this.master); this.fx.connect(rev);
    this.loading ||= this.load();
    this.murmur();
  }

  /** The rose wash: a slow warm chord rising out of the guitar. */
  swell() {
    if (!this.on) return; const c = this.ctx, t = c.currentTime;
    [57, 60, 64, 67, 72].forEach((m, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = 440 * 2 ** ((m - 69) / 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 2 + i * 0.35); g.gain.linearRampToValueAtTime(0, t + 9.5); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 10); });
  }

  creak() { if (this.on) for (let i = 0; i < 9; i++) this.burst(180 + Math.random() * 260, 6, 0.22, 0.5, i * 0.28 + Math.random() * 0.1); }
  whisper() { if (this.on) for (let i = 0; i < 40; i++) this.burst(2600 + i * 60 + Math.random() * 900, 3, 0.16, 0.10, i * 0.14 + Math.random() * 0.05); }

  noise(sec) { const b = this.ctx.createBuffer(1, this.ctx.sampleRate * sec, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  murmur() { // several "voices": noise through wandering vowel filters, opened and closed like syllables
    const c = this.ctx, n = this.noise(4);
    for (let v = 0; v < 6; v++) {
      const s = c.createBufferSource(); s.buffer = n; s.loop = true; s.playbackRate.value = 0.7 + v * 0.08;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 260 + v * 95; f.Q.value = 5; const g = c.createGain(); g.gain.value = 0.5;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 2.1 + v * 0.47; lg.gain.value = 0.5; lfo.connect(lg).connect(g.gain); lfo.start();
      const wob = c.createOscillator(), wg = c.createGain(); wob.frequency.value = 0.6 + v * 0.23; wg.gain.value = 90; wob.connect(wg).connect(f.frequency); wob.start();
      s.connect(f).connect(g).connect(this.cafe); s.start(0, v * 0.6);
    }
  }
  burst(freq, q, dur, vol, when = 0, type = 'bandpass') { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + when; s.buffer = this.fxNoise ||= this.noise(1); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); s.connect(f).connect(g).connect(this.fx); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05); }
  flutter() { if (this.on) for (let i = 0; i < 14; i++) this.burst(700 + Math.random() * 700, 1.2, 0.07, 0.35 * (1 - i / 16), i * 0.055 + Math.random() * 0.02); }
  shatter() {
    if (!this.on) return; const c = this.ctx;
    this.burst(3800, 0.6, 0.5, 0.5, 0, 'highpass');
    for (let i = 0; i < 26; i++) { const back = i > 15, t = c.currentTime + (back ? 1.5 + (i - 16) * 0.1 : Math.random() * 0.8), o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = back ? 330 * 2 ** ([0, 1, 3, 5, 7, 8, 10, 12, 15, 19][i - 16] / 12) : 1400 + Math.random() * 3200; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(back ? 0.1 : 0.07, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + (back ? 0.9 : 0.35)); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 1); }
  }

  // ---- music ------------------------------------------------------------------------------
  /** The files come down while the title is up, the street first, so music starts the moment someone enters. */
  async fetch() {
    for (const name of Object.keys(TRACKS)) try {
      const inline = window.PICASSO_MUSIC?.[name], r = inline || await fetch(new URL(`music/${name}.mp3`, document.baseURI)); if (r.ok === false) throw new Error(r.status);
      this.files[name] = inline ? Uint8Array.from(atob(inline), c => c.charCodeAt(0)).buffer : await r.arrayBuffer(); this.arrived?.();
    } catch (e) { console.warn('music not available:', name, e.message); }
  }
  /** Decoded one after another too, so nothing has to be decoded at a doorway. */
  async load() {
    // Phones get smaller buffers. An offline context decodes to whatever rate it was made with.
    const small = matchMedia('(pointer: coarse)').matches, decoder = small ? new OfflineAudioContext(2, 1, 32000) : this.ctx;
    for (const name of Object.keys(TRACKS)) try {
      while (!this.files[name]) { if (await Promise.race([this.fetching.then(() => 'done'), new Promise(r => { this.arrived = r; })]) === 'done') break; }
      if (this.files[name]) { this.buffers[name] = await decoder.decodeAudioData(this.files[name]); delete this.files[name]; }
    } catch (e) { console.warn('music would not decode:', name, e.message); }
  }
  /** Start a room's loop from where it was last heard. */
  play(name, at = 0) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.buffers[name]; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + TRACKS[name];
    f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = MUFFLED; g.gain.value = 0; s.connect(f).connect(g).connect(this.music); s.start(0, LEAD + at); return { s, f, g, at, quiet: 0 };
  }

  /**
   * w: how much of each room you can hear, adding up to 1. The next room starts faint and muffled while you are still a few
   * steps from its door, the two are level on the threshold, and the one you left closes up behind you.
   */
  update(cam, w) {
    if (!this.ctx || !this.on || !this.offline && this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, dt = Math.min(0.5, now - (this.then ?? now)); this.then = now; this.pos ||= {};
    for (const name of Object.keys(TRACKS)) {
      const k = Math.max(0, w[name]); let v = this.voices[name];
      if (k > 0.002 && !v && this.buffers[name]) v = this.voices[name] = this.play(name, this.pos[name] || 0);
      if (!v) continue;
      const rate = name === 'circus' ? 1 - this.odd * (0.055 + 0.035 * Math.sin(now * 3.1)) : 1, warm = this.warm ? 1 : 0; // the waltz sags while the tent is folded
      v.at = (v.at + dt * rate) % TRACKS[name]; this.pos[name] = v.at; v.s.playbackRate.setTargetAtTime(rate, now, 0.12);
      v.g.gain.setTargetAtTime(Math.sqrt(k) * (name === 'blue' ? 0.92 + warm * 0.2 : 1), now, 0.35);
      const clear = Math.min(1, Math.max(0, (k - 0.16) / 0.4)), top = name === 'blue' && !warm ? 5200 : OPEN; v.f.frequency.setTargetAtTime(MUFFLED * (top / MUFFLED) ** (clear * clear * (3 - 2 * clear)), now, name === 'blue' && clear === 1 ? 1.2 : 0.35);
      v.quiet = k > 0.002 ? 0 : v.quiet + dt; if (v.quiet > 4) { v.s.stop(); v.g.disconnect(); delete this.voices[name]; }
    }
    const far = Math.hypot(cam.x - PLAZA.x - 1, cam.z - PLAZA.z + 7); this.cafe.gain.setTargetAtTime((0.008 + 0.11 / (1 + (far / 7) ** 2)) * w.street ** 2, now, 0.3);
  }
}
