async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP '+response.status);
  return response.json();
}

export async function prepareTranscript(reader, source, count, id, announce) {
  const base = '/latex/'+source;
  const {lengths,title} = await read(base+'.json');
  if (!Array.isArray(lengths) || lengths.length !== count ||
      !lengths.every(n => Number.isSafeInteger(n) && n > 0)) throw new Error('Invalid transcript');

  const sections = lengths.map((_,i) => {
    const section = document.createElement('section');
    section.setAttribute('aria-label', `Page ${i+1}`);
    section.setAttribute('aria-busy','true');
    return section;
  });
  let paint;
  async function load(section) {
    const i = sections.indexOf(section);
    section.replaceChildren();
    section.setAttribute('aria-busy','true');
    try {
      const html = await read(`${base}.${i+1}.json`);
      const template = document.createElement('template');
      template.innerHTML = html;
      if (typeof html !== 'string' || template.content.textContent.length !== lengths[i]) throw new Error('Invalid page');
      // A previous page can finish after a jump to a later page.
      const next = section.nextElementSibling;
      const distance = next && !reader.hidden ? reader.scrollTop - next.offsetTop : -Infinity;
      if (distance >= -1) reader.style.overflowAnchor = 'none';
      section.append(template.content);
      section.removeAttribute('aria-busy');
      if (distance >= -1) {
        reader.scrollTop = next.offsetTop + distance;
        requestAnimationFrame(() => reader.style.overflowAnchor = '');
      }
    } catch {
      section.setAttribute('aria-busy','false');
      const retry = document.createElement('button');
      retry.textContent = `Page ${i+1} indisponible. Réessayer`;
      retry.onclick = () => load(section);
      section.replaceChildren(retry);
      return;
    }
    paint?.();
  }

  const observer = new IntersectionObserver(entries => {
    for (const {target,intersectionRatio} of entries) {
      if (reader.hidden || !intersectionRatio) continue;
      observer.unobserve(target);
      load(target);
    }
  }, {root:reader, threshold:0.001});
  reader.append(...sections);
  sections.forEach(section => observer.observe(section));
  if (CSS.highlights) import('./highlights.mjs').then(({enableHighlights}) => {
    paint = enableHighlights(reader,id,announce,lengths);
  }).catch(() => announce('Surlignage indisponible'));
  return title;
}
