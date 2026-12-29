// Folds everything into one HTML file that opens with a double-click, no server and no network.
import { build } from 'esbuild'; import fs from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2021', alias: { three: './vendor/three.module.js' } });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
let html = fs.readFileSync('index.html', 'utf8').replace(/<script type="importmap">.*?<\/script>\n?/s, '');
const music = Object.fromEntries(['street', 'blue', 'circus', 'line'].map(n => [n, fs.readFileSync(`music/${n}.mp3`).toString('base64')]));
html = html.replace('<script type="module" src="./src/main.js"></script>', () => `<script>window.PICASSO_MUSIC=${JSON.stringify(music)}</script><script>${js}</script>`);
fs.writeFileSync('picassos-world-standalone.html', html);
console.log('picassos-world-standalone.html', (html.length / 1024).toFixed(0) + ' KB');
