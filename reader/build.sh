#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=.amp/in/reader-test
npm install --prefix "$out" --ignore-scripts --no-audit --no-fund --save-exact pdfjs-dist@6.5.438 katex@0.19.6 @fontsource-variable/source-serif-4@6.0.3 parse5@8.1.1
serif=$out/node_modules/@fontsource-variable/source-serif-4
pdf=$out/node_modules/pdfjs-dist
katex=$out/node_modules/katex
dest=$out/public
rm -rf "$dest"
mkdir -p "$dest/pdfjs" "$dest/assets/topics" "$dest/latex/fonts" "$dest/previews"
cp "$serif/files/source-serif-4-latin-wght-normal.woff2" "$dest/latex/fonts/"
cp "$serif/LICENSE" "$dest/latex/fonts/source-serif-4-LICENSE.txt"
cp reader/highlights.mjs reader/transcript.mjs "$dest/latex/"
cp "$katex"/dist/fonts/*.woff2 "$dest/latex/fonts/"
cp "$katex"/dist/katex.min.css "$katex/LICENSE" reader/latex.css reader/latex/integrales/gamma.png "$dest/latex/"
cp "$pdf"/build/*min.mjs "$pdf"/web/pdf_viewer.css "$pdf"/web/pdf_viewer.mjs "$pdf"/LICENSE "$dest/pdfjs/"
cp -R "$pdf/web/images" "$dest/pdfjs/"
cp -R assets/css assets/js assets/fonts "$dest/assets/"
cp assets/topics/*.json "$dest/assets/topics/"
cp reader/_headers favicon.svg apple-touch-icon.png integration.html integration.tex "$dest/"
cp reader/worker.js "$out/"
node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
import { renderPage } from './reader/render.mjs';
import { parseFragment } from './.amp/in/reader-test/node_modules/parse5/dist/index.js';
// Match browser textContent, including hidden credits, MathML and decoded entities.
function textLength(node) {
  if (node.nodeName==='#text') return node.value.length;
  return node.childNodes.reduce((sum,child)=>sum+textLength(child),0);
}
// Only opt into the larger allowlist after verifying the bucket inventory.
const manifest = process.env.READER_MANIFEST ? JSON.parse(readFileSync(process.env.READER_MANIFEST)) : {
  '1ocd52A9ivcBoufap-X_l_gvrn8VsnJhg': {size:2862087,sha256:'decba48884942a2ec4c26e245f119abb1a0b896c1d3caf6679f38d038aff07e5'},
  '1e70KjMzUnalDmMgyrKTRoUstNP29tecG': {size:151489,sha256:'2bcb0bc3101d0871fb89b3b12bd6481d1516f0a40957619ec51d9eb30ae04e67'},
};
const books = {
  '1ocd52A9ivcBoufap-X_l_gvrn8VsnJhg': ['topologie', 8],
  '1e70KjMzUnalDmMgyrKTRoUstNP29tecG': ['integrales', 11],
};
for (const [id, [name, count]] of Object.entries(books)) {
  const pages = Array.from({length: count}, (_, i) => renderPage(`reader/latex/${name}/${i+1}.tex`));
  if (name==='integrales') {
    pages[count-1]+='<img src="/latex/gamma.png" width="236" height="359" alt="La fonction Gamma décroît de plus l’infini à son minimum entre 1 et 2, puis croît vers plus l’infini.">';
    pages[0]=pages[0].replace(/<p>(.*?) … (page \d+)<\/p>/g,'<p><span>$1</span><span class="leader"> … </span><span>$2</span></p>');
    const credit='© Jean-Louis Rouget, 2015. Tous droits réservés.';
    // Preserve the original text offsets for highlights saved before footers repeated.
    pages[0]+=`<small hidden>${credit} · maths-france.fr</small>`;
    pages.forEach((html,i)=>{
      pages[i]=`<div class="${i===0?'chapter-plan':'chapter-body'}">${html}</div><div class="page-credit" data-credit="${credit}" data-site="http://www.maths-france.fr"><span data-page="${i+1}"></span></div>`;
    });
  }
  const notice='Transcription pilote · Les erreurs du document original peuvent subsister.';
  const credit=pages.some(html=>html.includes('class="page-credit"'));
  pages[0]+=`<small${credit?' hidden':''}>${notice}</small>`;
  const base=`.amp/in/reader-test/public/latex/${id}`;
  const lengths=pages.map((html,i)=>{
    writeFileSync(`${base}.${i+1}.json`, JSON.stringify(html));
    return textLength(parseFragment(html));
  });
  writeFileSync(`${base}.json`, JSON.stringify({lengths,title:credit?notice:''}));
}
const shell = JSON.stringify(readFileSync('reader/view.html', 'utf8')).replaceAll('<', '\\u003c');
import { existsSync, copyFileSync } from 'node:fs';
const keys = {};
for (const slug of ['1mp','1pc','2mp','2pc','bg']) {
  const {folders, ...links} = JSON.parse(readFileSync(`assets/topics/${slug}.json`));
  const files = {}, large = {}, previews = {};
  for (const link of [...Object.keys(links), ...Object.keys(folders || {})]) {
    const id = link.match(/[\w-]{20,}/)?.[0];
    if (!Object.hasOwn(manifest,id) || Object.hasOwn(files,id)) continue;
    const {key=id+'.pdf',size,sha256} = manifest[id];
    if (!/^[\w-]+\.pdf$/.test(key) || !Number.isSafeInteger(size) || size<1) throw new Error(`Invalid object for ${id}`);
    if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error(`Missing checksum for ${id}`);
    const version = sha256.slice(0,24);
    files[id] = version;
    keys[id+'.pdf'] = {key,size,version};
    const preview = `.amp/in/migration/previews/${id}.webp`;
    if (existsSync(preview)) {
      previews[id] = `/previews/${version}.webp`;
      copyFileSync(preview, `.amp/in/reader-test/public${previews[id]}`);
    }
    if (size > 4*1024*1024) large[id] = size;
  }
  const config = `<script>if (!location.search.includes('drive')) {
    window.readerFiles = ${JSON.stringify(files)};
    window.readerPreviews = ${JSON.stringify(previews)};
    window.largeFiles = ${JSON.stringify(large)};
    window.transcripts = ${JSON.stringify(Object.keys(books))};
    window.readerShell = ${shell};
  }</script>`;
  writeFileSync(`.amp/in/reader-test/public/${slug}.html`,readFileSync(`${slug}.html`, 'utf8').replace('</body>', () => config + '</body>'));
}
if (Object.keys(keys).length !== Object.keys(manifest).length) throw new Error('Unindexed PDF in reader manifest');
writeFileSync('.amp/in/reader-test/files.json', JSON.stringify(keys));
JS
