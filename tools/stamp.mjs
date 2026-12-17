// 發布前執行：node tools/stamp.mjs
// 依每個檔案內容算出短雜湊，寫進 index.html 的 importmap 與 style.css／main.js 網址，
// 讓瀏覽器在檔案改過後一定抓新版（GitHub Pages 預設快取 10 分鐘）。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url);
const hash = (p) => createHash('sha1').update(readFileSync(new URL(p, root))).digest('hex').slice(0, 8);
const files = readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js')).sort();

const imports = {
  three: 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
  'three/addons/': 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/',
};
for (const f of files) imports[`./src/${f}`] = `./src/${f}?v=${hash('src/' + f)}`;

let html = readFileSync(new URL('index.html', root), 'utf8');
const map = JSON.stringify({ imports }, null, 2).replace(/\n/g, '\n    ');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">\n    ${map}\n  </script>`);
html = html.replace(/<script type="module" src="src\/main\.js[^"]*"><\/script>/, `<script type="module" src="src/main.js?v=${hash('src/main.js')}"></script>`);
html = html.replace(/<link rel="stylesheet" href="style\.css[^"]*" \/>/, `<link rel="stylesheet" href="style.css?v=${hash('style.css')}" />`);
writeFileSync(new URL('index.html', root), html);
console.log(`stamped ${files.length} modules`);
