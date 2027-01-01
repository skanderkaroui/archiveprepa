import { readFileSync } from 'node:fs';
import katex from '../.amp/in/reader-test/node_modules/katex/dist/katex.mjs';

export function renderPage(path) {
  const source = readFileSync(path, 'utf8').trim();
  if (!source) throw new Error(`Empty transcription: ${path}`);
  const blocks = [];
  let statement;
  for (const block of source.split(/\n\s*\n/)) {
    const heading = block.match(/^\\(sub)?section\*\{([\s\S]*)\}$/);
    if (heading) {
      statement = /^(Définition|Théorème|Proposition) /.test(heading[2]);
      if (statement) blocks.push([]);
    }
    const tag = heading ? (heading[1] ? 'h3' : 'h2') : 'p';
    const parts = (heading ? heading[2] : block).split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/);
    const html = parts.map((part, i) => {
      if (i % 2) {
        const displayMode = part.startsWith('\\[');
        const math = katex.renderToString(part.slice(2, -2).trim(), {displayMode, throwOnError:true});
        return displayMode ? `<span class="equation">${math}<button aria-label="Copier la formule LaTeX" title="Copier la formule LaTeX">⧉</button></span>` : math;
      }
      if (part.includes('\\')) throw new Error(`${path}: unexpected LaTeX outside math: ${part}`);
      return part.replace(/ ([;:!?])/g, '\u00a0$1').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    }).join('');
    const element = `<${tag}>${html}</${tag}>`;
    if (statement) blocks.at(-1).push(element);
    else blocks.push(element);
  }
  return blocks.map(b => Array.isArray(b) ? `<div class="statement">${b.join('\n')}</div>` : b).join('\n');
}
