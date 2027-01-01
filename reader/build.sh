#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=.amp/in/reader-test
npm install --prefix "$out" --ignore-scripts --no-audit --no-fund --save-exact pdfjs-dist@6.5.438 katex@0.19.6 @fontsource-variable/source-serif-4@6.0.3
serif=$out/node_modules/@fontsource-variable/source-serif-4
pdf=$out/node_modules/pdfjs-dist
katex=$out/node_modules/katex
dest=$out/public
mkdir -p "$dest/pdfjs" "$dest/assets/topics" "$dest/latex/fonts"
cp "$serif/files/source-serif-4-latin-wght-normal.woff2" "$dest/latex/fonts/"
cp "$serif/LICENSE" "$dest/latex/fonts/source-serif-4-LICENSE.txt"
cp reader/highlights.mjs "$dest/latex/"
cp "$katex"/dist/fonts/*.woff2 "$dest/latex/fonts/"
cp "$katex"/dist/katex.min.css "$katex/LICENSE" reader/latex.css reader/latex/integrales/gamma.png "$dest/latex/"
cp "$pdf"/build/*min.mjs "$pdf"/web/pdf_viewer.css "$pdf"/web/pdf_viewer.mjs "$pdf"/LICENSE "$dest/pdfjs/"
cp -R "$pdf/web/images" "$dest/pdfjs/"
cp -R assets/css assets/js assets/fonts "$dest/assets/"
cp assets/topics/2mp.json "$dest/assets/topics/"
cp reader/_headers favicon.svg apple-touch-icon.png integration.html integration.tex "$dest/"
rm -f "$dest/view.html"
cp reader/worker.js "$out/"
node --input-type=module > "$dest/2mp.html" <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
import { renderPage } from './reader/render.mjs';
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
  writeFileSync(`.amp/in/reader-test/public/latex/${id}.json`, JSON.stringify(pages));
}
const shell = JSON.stringify(readFileSync('reader/view.html', 'utf8')).replaceAll('<', '\\u003c');
const config = `<script>if (!location.search.includes('drive')) {
  window.readerFiles = ${JSON.stringify(Object.keys(books))};
  window.readerShell = ${shell};
}</script>`;
process.stdout.write(readFileSync('2mp.html', 'utf8').replace('</body>', () => config + '</body>'));
JS
