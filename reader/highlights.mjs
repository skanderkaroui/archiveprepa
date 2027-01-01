export function enableHighlights(reader, id, announce, lengths) {
  const key = `reader:highlights:${id}`;
  const palette = document.createElement('div');
  palette.id = 'palette';
  palette.hidden = true;
  palette.setAttribute('role', 'group');
  palette.setAttribute('aria-label', 'Surligner');
  palette.innerHTML = `
    <button data-color="lemon" style="--swatch:#ffeb98" aria-label="Jaune"></button>
    <button data-color="mint" style="--swatch:#b5edd2" aria-label="Vert"></button>
    <button data-color="sky" style="--swatch:#bdddff" aria-label="Bleu"></button>
    <button aria-label="Supprimer le surlignage" title="Supprimer le surlignage"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg></button>`;
  reader.after(palette);
  const colors = [...palette.querySelectorAll('[data-color]')];
  const remove = palette.lastElementChild;
  let marks = [], selected;

  // Keep the original document-wide UTF-16 offsets even when pages arrive out of order.
  const offsets = [0];
  for (const length of lengths) offsets.push(offsets.at(-1) + length);
  const painted = new Map();
  function paint() {
    painted.clear();
    for (const button of colors) CSS.highlights.set(button.dataset.color, new Highlight());
    for (const [i,section] of Array.from(reader.children).entries()) {
      if (section.hasAttribute('aria-busy')) continue;
      const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode(), offset = offsets[i];
      function boundary(pos) {
        while (offset + node.length < pos) {
          offset += node.length;
          node = walker.nextNode();
        }
        return [node, pos - offset];
      }
      for (const mark of marks) {
        const start = Math.max(mark.start, offsets[i]), end = Math.min(mark.end, offsets[i+1]);
        if (start >= end) continue;
        const range = new Range();
        range.setStart(...boundary(start));
        range.setEnd(...boundary(end));
        if (range.toString() !== mark.text.slice(start-mark.start,end-mark.start)) continue;
        CSS.highlights.get(mark.color).add(range);
        painted.set(range, mark);
      }
    }
  }

  function restore() {
    palette.hidden = true;
    try {
      marks = JSON.parse(localStorage.getItem(key) || '[]').filter((m,i,all) =>
        Number.isInteger(m.start) && Number.isInteger(m.end) && m.start >= (i ? all[i-1].end : 0) &&
        m.end > m.start && m.end <= offsets.at(-1) && typeof m.text === 'string' && m.text.length === m.end-m.start &&
        colors.some(b => b.dataset.color === m.color));
    } catch { marks = []; }
    paint();
  }
  restore();
  window.addEventListener('storage', e => { if (e.key === key || e.key === null) restore(); });

  function show(mark, rect) {
    selected = mark;
    remove.hidden = !mark.color;
    for (const button of colors) button.setAttribute('aria-pressed', button.dataset.color === mark.color);
    palette.hidden = false;
    if (matchMedia('(pointer:coarse)').matches) return;
    const {offsetWidth:w, offsetHeight:h} = palette;
    palette.style.left = Math.max(4, Math.min(innerWidth-w-4, rect.left+(rect.width-w)/2))+'px';
    palette.style.top = Math.max(4, Math.min(reader.clientHeight-h-4, rect.top>h+10 ? rect.top-h-8 : rect.bottom+8))+'px';
  }
  document.addEventListener('selectionchange', () => {
    const selection = getSelection();
    if (reader.hidden || selection.isCollapsed || !reader.contains(selection.anchorNode) || !reader.contains(selection.focusNode)) {
      if (!selected?.color) palette.hidden = true;
      return;
    }
    const range = selection.getRangeAt(0), text = range.toString();
    if (!text.trim()) return;
    // A selection spanning an unloaded page cannot be serialized without losing text.
    if ([...reader.querySelectorAll('section[aria-busy]')].some(s => range.intersectsNode(s))) {
      palette.hidden = true;
      return;
    }
    const prefix = new Range();
    prefix.selectNodeContents(reader);
    prefix.setEnd(range.startContainer, range.startOffset);
    let start = prefix.toString().length;
    for (const [i,section] of Array.from(reader.children).entries()) {
      if (section.hasAttribute('aria-busy') && prefix.intersectsNode(section)) start += lengths[i]-section.textContent.length;
    }
    const end = start + text.length;
    show(marks.find(m => m.start <= start && m.end >= end) || {start,end,text}, range.getBoundingClientRect());
  });
  reader.addEventListener('click', e => {
    if (!getSelection().isCollapsed || e.target.closest('button')) return;
    for (const [range,mark] of painted) {
      if ([...range.getClientRects()].some(r => r.left <= e.clientX && r.right >= e.clientX &&
          r.top <= e.clientY && r.bottom >= e.clientY)) return show(mark, range.getBoundingClientRect());
    }
  });
  palette.onpointerdown = e => e.preventDefault();
  palette.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    const {start,end} = selected;
    const next = [];
    for (const m of marks) {
      if (m.end <= start || m.start >= end) next.push(m);
      else {
        if (m.start < start) next.push({...m,end:start,text:m.text.slice(0,start-m.start)});
        if (m.end > end) next.push({...m,start:end,text:m.text.slice(end-m.start)});
      }
    }
    if (button !== remove) next.push({...selected,color:button.dataset.color});
    marks = next.sort((a,b) => a.start-b.start);
    palette.hidden = true;
    getSelection().removeAllRanges();
    paint();
    try { localStorage.setItem(key, JSON.stringify(marks)); }
    catch { announce('Surlignage non enregistré'); }
  };
  document.addEventListener('pointerdown', e => { if (!palette.contains(e.target)) palette.hidden = true; });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !palette.hidden) {
      palette.hidden = true;
      getSelection().removeAllRanges();
    }
  });
  reader.addEventListener('scroll', () => palette.hidden = true);
  window.addEventListener('resize', () => palette.hidden = true);
  return paint;
}
