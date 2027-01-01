"""Offline, resumable text/image bounding boxes for every queued PDF.

Run:    uv run --with pymupdf==2.3 python reader/layout.py [--only ID ...] [--limit N]
Output: .amp/in/layout/ (git-ignored, never uploaded)
  docs/<drive id>.jsonl      line N is page N
  docs/<drive id>.meta.json  written last; marks the document as complete
  docs.jsonl, pages.jsonl, summary.json   indexes rebuilt on every run

Coordinates are PDF points times UserUnit in the page as displayed (cropped and
rotated), origin top left. Multiply by pixel_width / page width for a render.
Text is only what the PDF encodes: no OCR, and unmapped glyphs stay U+FFFD.
"""
import argparse, collections, concurrent.futures, hashlib, json, math, os, re, subprocess, sys, time
from pathlib import Path
import pymupdf

VERSION = 2
WORKERS = 3
TIMEOUT = 3600
SITE = Path(__file__).resolve().parents[1]
SOURCE = SITE.parent / 'archiveprepa/.amp/in'
OUT = SITE / '.amp/in/layout'
DOCS = OUT / 'docs'
BATCHES = ['analyse', 'subjects', *[f'expansion/{i}' for i in range(1, 9)], 'direct', 'folders']
# Excludes PyMuPDF's default CID_FOR_UNKNOWN_UNICODE, which invents characters.
TEXT_FLAGS = pymupdf.TEXT_PRESERVE_LIGATURES | pymupdf.TEXT_PRESERVE_WHITESPACE
CLIP = pymupdf.TEXT_CLIP  # Drops glyphs wholly outside the clip path, which are never painted.
# Glyphs in these fonts are symbols, so an ASCII letter or digit is a bad mapping.
SYMBOL_FONT = re.compile(r'(?i)^(CMEX|EUEX|LCIRCLE|LASY|MTExtra|Wingdings|Webdings|ZapfDingbats|.*Math-?Extension)')
# The text layer is incomplete, unreliable, or not what a reader sees.
REPAIR = {'unmapped_glyph', 'private_use_glyph', 'control_char', 'symbol_font_as_letters', 'type3_without_unicode',
          'hidden_text_layer', 'text_covered_by_image', 'text_over_image', 'image_order_unknown'}
# The text may be fine, but something else on the page carries content.
CHECK = {'no_visible_text', 'contains_images', 'many_vector_paths', 'sparse_text', 'annotations', 'mupdf_warning'}


def read(path):
    return json.loads(path.read_text())


def write(path, text):
    tmp = path.with_name(path.name + f'.{os.getpid()}.tmp')
    tmp.write_text(text)
    tmp.replace(path)


def dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def sha256(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def queue():
    jobs = []
    for batch in BATCHES:
        base = SOURCE / batch
        manifest = read(base / 'manifest.json')
        for row in read(base / 'queue.json'):
            entry = manifest[row['id']]
            jobs.append({'id': row['id'], 'batch': batch, 'n': row['n'], 'name': entry['name'],
                         'path': f"{batch}/objects/{entry['key']}", 'sha256': entry['sha256'],
                         'pages_json': f"{batch}/pages/{row['n']}/text.json"})
    assert len({j['id'] for j in jobs}) == len(jobs), 'duplicate document id'
    return jobs


def display_matrix(page):
    """Extraction space (cropped, unrotated, UserUnit applied) to display space.

    page.rotation_matrix ignores UserUnit, so derive it from the page rectangle.
    """
    w, h = page.rect.width, page.rect.height
    return pymupdf.Matrix(*{0: (1, 0, 0, 1, 0, 0), 90: (0, 1, -1, 0, w, 0),
                            180: (-1, 0, 0, -1, w, h), 270: (0, -1, 1, 0, 0, h)}[page.rotation])


def box(rect, matrix):
    r = pymupdf.Rect(rect) * matrix
    return [round(v, 2) for v in r]


def clip(b, w, h):
    c = [max(0, b[0]), max(0, b[1]), min(w, b[2]), min(h, b[3])]
    return c if c[2] > c[0] and c[3] > c[1] else None


def coverage(boxes, w, h, n=100):
    """Share of the page inside the union of the boxes, on an n by n grid."""
    rows = [0] * n
    for b in boxes:
        x0, x1 = (min(n, max(0, math.ceil(v / w * n - .5))) for v in (b[0], b[2]))
        y0, y1 = (min(n, max(0, math.ceil(v / h * n - .5))) for v in (b[1], b[3]))
        mask = (1 << x1) - (1 << x0) if x1 > x0 else 0
        for y in range(y0, y1):
            rows[y] |= mask
    return round(sum(r.bit_count() for r in rows) / n / n, 4)


def contains(b, x, y):
    return b[0] <= x <= b[2] and b[1] <= y <= b[3]


def count(blocks):
    return sum(len(re.sub(r'\s', '', s['text'])) for b in blocks for l in b.get('lines', ()) for s in l['spans'])


def extract_page(doc, page, unmapped_type3):
    w, h = round(page.rect.width, 2), round(page.rect.height, 2)
    matrix = display_matrix(page)
    flags = set()
    log = [(kind, box(r, matrix)) for kind, r in page.get_bboxlog()]

    # Image info lists images, stencil masks and shadings in paint order.
    painted = [(i, kind) for i, (kind, _) in enumerate(log) if kind in ('fill-image', 'fill-imgmask', 'fill-shade')]
    info = page.get_image_info()
    aligned = len(painted) == len(info)
    if not aligned:
        flags.add('image_order_unknown')
    images, order = [], []
    for k, im in enumerate(info):
        kind = painted[k][1][5:] if aligned else 'unknown'
        b = box(im['bbox'], matrix)
        images.append({'bbox': b, 'kind': {'imgmask': 'mask'}.get(kind, kind), 'px': [im['width'], im['height']],
                       'transform': [round(v, 4) for v in pymupdf.Matrix(im['transform']) * matrix]})
        if aligned and kind != 'shade':
            order.append((painted[k][0], b))
    visible_images = [c for im in images if im['kind'] != 'shade' and (c := clip(im['bbox'], w, h))]
    image_coverage = coverage(visible_images, w, h)

    text_log = [(i, b) for i, (kind, b) in enumerate(log) if kind in ('fill-text', 'stroke-text', 'clip-text')]
    offpage = sum(b[2] <= 0 or b[3] <= 0 or b[0] >= w or b[1] >= h for _, b in text_log)

    blocks = page.get_text('dict', flags=TEXT_FLAGS | CLIP)['blocks']
    clipped = count(page.get_text('dict', flags=TEXT_FLAGS)['blocks']) - count(blocks)
    lines, chars = [], collections.Counter()
    for block_no, block in enumerate(blocks):
        for line in block.get('lines', ()):
            text = ''.join(s['text'] for s in line['spans'])
            if not text.strip():
                continue
            b = box(line['bbox'], matrix)
            spans, states, issues = [], set(), set()
            for s in line['spans']:
                span = {'bbox': box(s['bbox'], matrix), 'text': s['text'], 'font': s['font'], 'size': round(s['size'], 2)}
                if s['color']:
                    span['color'] = f"#{s['color']:06x}"
                # Neither filled nor stroked (render mode 3), or fully transparent.
                hidden = not s['char_flags'] & 48 or s['alpha'] == 0
                if hidden:
                    span['hidden'] = True
                spans.append(span)
                solid = s['text'].strip()
                if not solid:
                    continue
                states.add('hidden' if hidden else 'visible')
                if '\ufffd' in solid:
                    issues.add('unmapped_glyph')
                if any('\ue000' <= c <= '\uf8ff' for c in solid):
                    issues.add('private_use_glyph')
                if any(c < ' ' or '\x7f' <= c <= '\x9f' for c in solid):
                    issues.add('control_char')
                if SYMBOL_FONT.match(s['font']) and re.search('[0-9A-Za-z]', solid):
                    issues.add('symbol_font_as_letters')
                if s['font'] in unmapped_type3:
                    issues.add('type3_without_unicode')
            # Visible text painted before an image that covers it is not seen by readers.
            layer = states.pop() if len(states) == 1 else 'mixed'
            if layer == 'visible' and order:
                x, y = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
                top = max((i for i, r in order if contains(r, x, y)), default=-1)
                if top >= 0:
                    last = max((i for i, r in text_log if contains(r, x, y)), default=None)
                    if last is not None and last < top:
                        layer = 'covered'
            d = pymupdf.Point(line['dir']) * pymupdf.Matrix(*list(matrix)[:4], 0, 0)
            record = {'i': len(lines), 'block': block_no, 'bbox': b, 'dir': [round(d.x, 4) + 0., round(d.y, 4) + 0.],
                      'layer': layer, 'text': text, 'spans': spans}
            if line['wmode']:
                record['wmode'] = 1
            if issues:
                record['flags'] = sorted(issues)
                flags |= issues
            if abs(d.y) > .02 or d.x < 0:
                flags.add('vertical_or_rotated_text')
            chars[layer] += len(re.sub(r'\s', '', text))
            lines.append(record)

    vectors = [c for kind, b in log if kind in ('fill-path', 'stroke-path') and (c := clip(b, w, h))
               and (c[2] - c[0]) * (c[3] - c[1]) < .95 * w * h]
    vector = {'paths': len(vectors)}
    if vectors:
        vector['bbox'] = [f(c[i] for c in vectors) for i, f in enumerate((min, min, max, max))]
    # These rectangles are derotated with PyMuPDF's own matrix, so undo exactly that.
    annotations = [{'type': a.type[1], 'bbox': box(a.rect, page.rotation_matrix)}
                   for a in page.annots()] + \
                  [{'type': 'Widget', 'bbox': box(a.rect, page.rotation_matrix)} for a in page.widgets()]

    seen = chars['visible'] + chars['mixed']
    if seen:
        kind = 'text_over_image' if image_coverage >= .5 else 'text'
    elif image_coverage >= .5:
        kind = 'scan'
    elif visible_images:
        kind = 'image'
    elif vectors:
        kind = 'vector'
    else:
        kind = 'blank'
    if kind != 'text':
        flags.add('no_visible_text' if not seen else 'text_over_image')
    if 0 < seen < 50:
        flags.add('sparse_text')
    if chars['hidden'] or chars['mixed']:
        flags.add('hidden_text_layer')
    if chars['covered']:
        flags.add('text_covered_by_image')
    if kind == 'text' and image_coverage >= .02:
        flags.add('contains_images')
    if len(vectors) >= 50:
        flags.add('many_vector_paths')
    if clipped:
        flags.add('clipped_text_dropped')
    if offpage:
        flags.add('offpage_text')
    if annotations:
        flags.add('annotations')
    if page.rotation:
        flags.add('rotated_page')
    return {'width': w, 'height': h, 'rotation': page.rotation,
            'mediabox': [round(v, 2) for v in page.mediabox], 'cropbox': [round(v, 2) for v in page.cropbox],
            'kind': kind, 'image_coverage': image_coverage, 'chars': dict(chars), 'clipped_chars': clipped, 'flags': flags,
            'images': images, 'vector': vector, 'annotations': annotations, 'lines': lines}


def extract(job):
    """Runs in its own process, so a MuPDF crash costs one document, not the run."""
    path = SOURCE / job['path']
    digest = sha256(path)
    started = time.time()
    doc = pymupdf.open(path)
    if doc.needs_pass:
        raise RuntimeError('password required')
    expected = len(read(SOURCE / job['pages_json']))
    doc_flags = set()
    if digest != job['sha256']:
        doc_flags.add('hash_differs_from_manifest')
    if doc.page_count != expected:
        doc_flags.add('page_count_differs_from_queue')
    if doc.is_repaired:
        doc_flags.add('repaired_pdf')
    if doc.get_ocgs():
        doc_flags.add('optional_content')

    pages, mapped = [], {}
    for index in range(doc.page_count):
        pymupdf.TOOLS.reset_mupdf_warnings()
        head = {'page_id': f"{job['id']}:{index + 1}", 'id': job['id'], 'page': index + 1,
                'batch': job['batch'], 'n': job['n'], 'sha256': digest}
        try:
            page = doc[index]
            type3 = set()
            for xref, _, kind, name, resource, *_ in page.get_fonts(full=True):
                if kind == 'Type3':
                    if xref not in mapped:
                        mapped[xref] = doc.xref_get_key(xref, 'ToUnicode')[0] != 'null'
                    if not mapped[xref]:
                        type3 |= {name, f'Type3 ({xref} 0 R)'}
            body = extract_page(doc, page, type3)
        except Exception as error:
            body = {'kind': 'error', 'flags': {'extraction_error'}, 'error': f'{type(error).__name__}: {error}'}
        if warnings := pymupdf.TOOLS.mupdf_warnings():
            body['warnings'] = warnings.splitlines()[:20]
            body['flags'].add('mupdf_warning')
        pages.append(head | body)

    sizes = collections.Counter((p['width'], p['height']) for p in pages if 'width' in p)
    common = sizes.most_common(1)[0][0] if sizes else None
    for p in pages:
        if 'width' in p and any(abs(a - b) > 1 for a, b in zip((p['width'], p['height']), common)):
            p['flags'].add('size_differs')
        stamp_only = {'text_over_image', 'sparse_text'} <= p['flags']
        p['review'] = ('transcribe' if stamp_only or p['kind'] in ('scan', 'image', 'vector', 'error') else
                       'repair' if p['flags'] & REPAIR else 'check' if p['flags'] & CHECK else 'none')
        p['flags'] = sorted(p['flags'])
    text = ''.join(dump(p) + '\n' for p in pages)
    target = DOCS / f"{job['id']}.jsonl"
    write(target, text)
    meta = {'id': job['id'], 'batch': job['batch'], 'n': job['n'], 'name': job['name'], 'source': job['path'],
            'sha256': digest, 'version': VERSION, 'pymupdf': pymupdf.__version__, 'pages': len(pages),
            'bytes': target.stat().st_size, 'flags': sorted(doc_flags), 'seconds': round(time.time() - started, 2),
            'index': [{k: v for k, v in p.items() if k not in ('images', 'lines', 'annotations', 'mediabox', 'cropbox')}
                      | {'lines': len(p.get('lines', ())), 'images': len(p.get('images', ()))} for p in pages]}
    write(DOCS / f"{job['id']}.meta.json", dump(meta))


def finished(job):
    """Current metadata, or None when the document must be (re)extracted."""
    try:
        meta = read(DOCS / f"{job['id']}.meta.json")
        same = (meta['version'] == VERSION and meta['pymupdf'] == pymupdf.__version__
                and meta['bytes'] == (DOCS / f"{job['id']}.jsonl").stat().st_size
                and meta['sha256'] == sha256(SOURCE / job['path']))
        return meta if same else None
    except (OSError, ValueError, KeyError):
        return None


def run(job):
    if finished(job):
        return job['id'], 'kept', ''
    try:
        p = subprocess.run([sys.executable, __file__, '--worker'], input=dump(job), text=True,
                           capture_output=True, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        return job['id'], 'failed', 'timeout'
    return job['id'], 'failed' if p.returncode else 'done', p.stderr[-2000:] if p.returncode else ''


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', nargs='+', help='document ids')
    parser.add_argument('--limit', type=int)
    parser.add_argument('--worker', action='store_true', help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.worker:
        return extract(json.load(sys.stdin))
    DOCS.mkdir(parents=True, exist_ok=True)
    everything = queue()
    jobs = [j for j in everything if not args.only or j['id'] in args.only][:args.limit]
    failures, outcome, started = {}, collections.Counter(), time.time()
    with concurrent.futures.ThreadPoolExecutor(WORKERS) as pool:
        for done, (key, state, error) in enumerate(pool.map(run, jobs), 1):
            outcome[state] += 1
            if state == 'failed':
                failures[key] = error
                print('FAILED', key, error, flush=True)
            if done % 50 == 0 or done == len(jobs):
                print(f'{done}/{len(jobs)} {dict(outcome)} {time.time() - started:.0f}s', flush=True)

    documents, pages, missing = [], [], []
    for job in everything:
        path = DOCS / f"{job['id']}.meta.json"
        if not path.exists() or job['id'] in failures:
            missing.append(job['id'])
            continue
        meta = read(path)
        pages += meta.pop('index')
        documents.append(meta)
    write(OUT / 'docs.jsonl', ''.join(dump(d) + '\n' for d in documents))
    write(OUT / 'pages.jsonl', ''.join(dump(p) + '\n' for p in pages))
    summary = {'version': VERSION, 'pymupdf': pymupdf.__version__, 'queued': len(everything),
               'documents': len(documents), 'pages': len(pages), 'missing': missing, 'failures': failures,
               'lines': sum(p['lines'] for p in pages), 'images': sum(p['images'] for p in pages),
               'review': collections.Counter(p['review'] for p in pages),
               'kinds': collections.Counter(p['kind'] for p in pages),
               'rotations': collections.Counter(str(p.get('rotation')) for p in pages),
               'page_flags': collections.Counter(f for p in pages for f in p['flags']),
               'document_flags': collections.Counter(f for d in documents for f in d['flags'])}
    write(OUT / 'summary.json', json.dumps(summary, ensure_ascii=False, indent=1))
    print(json.dumps({k: v for k, v in summary.items() if k != 'missing'} | {'missing': len(missing)}, ensure_ascii=False, indent=1))
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
