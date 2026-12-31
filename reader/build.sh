#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=.amp/in/reader-test
npm install --prefix "$out" --ignore-scripts --no-audit --no-fund --save-exact pdfjs-dist@6.5.438
pdf=$out/node_modules/pdfjs-dist
dest=$out/public
mkdir -p "$dest/pdfjs" "$dest/assets/topics"
cp "$pdf"/build/*min.mjs "$pdf"/web/pdf_viewer.css "$pdf"/web/pdf_viewer.mjs "$pdf"/LICENSE "$dest/pdfjs/"
cp -R "$pdf/web/images" "$dest/pdfjs/"
cp -R assets/css assets/js assets/fonts "$dest/assets/"
cp assets/topics/2mp.json "$dest/assets/topics/"
cp reader/view.html reader/_headers favicon.svg apple-touch-icon.png "$dest/"
cp reader/worker.js "$out/"
sed '/<head>/a\
<script>if (!location.search.includes("drive")) window.readerFiles = ["1ocd52A9ivcBoufap-X_l_gvrn8VsnJhg","1e70KjMzUnalDmMgyrKTRoUstNP29tecG"];</script>' 2mp.html > "$dest/2mp.html"
