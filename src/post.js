import * as THREE from 'three';
import { uniforms } from './paint/material.js';

/** Final varnish: canvas weave, wobbling edges, a hair of colour mis-registration, vignette and grain. */
export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.UnsignedByteType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tScene: { value: this.target.texture }, uBrush: uniforms.uBrush, uSize: { value: new THREE.Vector2() }, uBreak: { value: 0 }, uFade: { value: 0 }, uMood: { value: 0 }, uVignette: { value: 0.5 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tScene, uBrush; uniform vec2 uSize; uniform float uBreak, uFade, uMood, uVignette; varying vec2 vUv;
        vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        void main(){
          float asp = uSize.x / uSize.y; vec2 p = vec2(vUv.x * asp, vUv.y); vec2 uv = vUv; float crack = 0.0, tone = 0.0;
          if (uBreak > 0.001) {                       // the picture plane itself cracks into shards
            vec2 g = p * 4.2, i = floor(g), f = fract(g); float a = 9.0, b = 9.0; vec2 id = vec2(0.0);
            for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), q = o + h2(i + o) - f; float d = dot(q, q); if (d < a) { b = a; a = d; id = i + o; } else if (d < b) b = d; }
            vec2 r = h2(id + 7.0) - 0.5; float ang = r.x * 0.2 * uBreak; vec2 c = (id + h2(id)) / 4.2, q = p - c;
            q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * q * (1.0 - 0.12 * uBreak * r.y);
            p = c + q + r * 0.05 * uBreak; uv = vec2(p.x / asp, p.y);
            crack = (1.0 - smoothstep(0.0, 0.035, sqrt(b) - sqrt(a))) * min(1.0, uBreak * 2.0); tone = r.y * 0.3 * uBreak;
          }
          vec4 n = texture2D(uBrush, p * 0.9);
          uv += (n.gr - 0.5) * vec2(0.0022, 0.0030);  // brush-loaded edges
          vec2 reg = vec2(0.0009, -0.0006);           // plates printed very slightly out of register
          vec3 col = vec3(texture2D(tScene, uv + reg).r, texture2D(tScene, uv).g, texture2D(tScene, uv - reg).b);
          col *= 1.0 + tone; col = mix(col, vec3(0.13, 0.10, 0.08), crack * 0.12);
          float l = dot(col, vec3(0.3, 0.59, 0.11));
          vec3 warm = vec3(1.0, 0.985, 0.955), rose = vec3(1.07, 0.955, 0.965), olive = vec3(0.93, 0.995, 0.955);
          col *= uMood < 1.0 ? mix(warm, rose, uMood) : mix(rose, olive, uMood - 1.0);
          col = mix(vec3(l), col, 0.86); col = mix(col, col * col * (3.0 - 2.0 * col), 0.2);
          vec2 weave = p * uSize.y / 420.0;           // threads stay about 1.6 px wide at any size
          float w = texture2D(uBrush, weave).b, grain = texture2D(uBrush, p * 2.3 + 0.31).a;
          col *= 1.0 + (w - 0.5) * 0.15 + (grain - 0.5) * 0.06;
          float v = length((vUv - 0.5) * vec2(1.05, 1.15)); col *= 1.0 - smoothstep(0.42, 0.88, v) * uVignette;
          col = mix(col, vec3(0.80, 0.72, 0.56) * (0.94 + (w - 0.5) * 0.3), uFade);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
  }
  setSize(w, h) { this.target.setSize(w, h); this.material.uniforms.uSize.value.set(w, h); }
  render(scene, camera) {
    this.renderer.setRenderTarget(this.target); this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera);
  }
}
