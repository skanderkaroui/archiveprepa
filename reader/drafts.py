"""Prepare private, unreviewed transcription drafts from layout.py output.

Put tessdata_fast/fra.traineddata in .amp/in/tessdata, then run:
uv run --no-project --with pymupdf --with tesserocr --with pillow python reader/drafts.py
Never use these files as reader assets. Review against the source, especially
fractions, script positions, reading order, figures and handwriting.
"""
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import json, os, re

import pymupdf
from PIL import Image
from tesserocr import PyTessBaseAPI, PSM, RIL, iterate_level

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / '.amp/in'
SOURCE = ROOT.parent / 'archiveprepa/.amp/in'
OUT = WORK / 'drafts'
SYMBOLS = dict(zip('αβγδεθλμπστφωΓΔΣΩ∞∈∉≤≥≠∀∃→⇒⇔∂∇∫∑√×±ℝℂℕℤ',
                   'alpha beta gamma delta epsilon theta lambda mu pi sigma tau phi omega Gamma Delta Sigma Omega infty in notin le ge ne forall exists to Rightarrow Leftrightarrow partial nabla int sum surd times pm mathbb{R} mathbb{C} mathbb{N} mathbb{Z}'.split(), strict=True))
MATH = re.compile('[' + ''.join(SYMBOLS) + ']+')


def draft(text):
    # Treat the source as untrusted text. Only emit commands from our vocabulary.
    text = ' '.join(text.split()).replace('\\', '＼')
    return MATH.sub(lambda m: r'\(' + ' '.join('\\'+SYMBOLS[c] for c in m[0]) + r'\)', text)


def scan(page, ocr):
    pix = page.get_pixmap(matrix=pymupdf.Matrix(1350 / max(page.rect), 1350 / max(page.rect)),
                          colorspace=pymupdf.csGRAY)
    ocr.SetImage(Image.frombytes('L', (pix.width, pix.height), pix.samples))
    ocr.Recognize()
    it = ocr.GetIterator()
    if not it or it.Empty(RIL.TEXTLINE):
        return
    for line in iterate_level(it, RIL.TEXTLINE):
        box = line.BoundingBox(RIL.TEXTLINE)
        if box:
            yield {'bbox': [round(v * dim / px, 2) for v, dim, px in zip(box, (page.rect.width, page.rect.height)*2, (pix.width,pix.height)*2)],
                   'confidence': round(line.Confidence(RIL.TEXTLINE)), 'text': line.GetUTF8Text(RIL.TEXTLINE) or ''}


def convert(doc):
    folder = OUT / doc['sha256']
    folder.mkdir(exist_ok=True)
    stats = Counter()
    with pymupdf.open(SOURCE / doc['source']) as pdf, (WORK/'layout/docs'/f"{doc['id']}.jsonl").open() as rows:
        assert len(pdf) == doc['pages']
        for number, row in enumerate(rows, 1):
            page = json.loads(row)
            assert page['page']==number and page['sha256']==doc['sha256']
            target = folder / f'{number}.json'
            lines = [l for l in page.get('lines', []) if l['layer']=='visible' and l['text'].strip()]
            # Some scans have a searchable watermark and no searchable body.
            method = 'ocr' if page['review']=='transcribe' or (not lines and page['kind']!='blank') else 'native'
            result = json.loads(target.read_text()) if target.exists() else None
            if (not result or result['method']!=method or result['flags']!=page['flags']
                    or (method=='ocr' and not result['lines'] and 'sparse' not in result)):
                sparse = False
                if method == 'ocr':
                    with PyTessBaseAPI(path=str(WORK/'tessdata'), lang='fra') as ocr:
                        lines = list(scan(pdf[number-1], ocr))
                        if not lines:
                            sparse = True
                            ocr.SetPageSegMode(PSM.SPARSE_TEXT)
                            lines = [l for l in scan(pdf[number-1], ocr) if l['confidence'] >= 85 and re.search(r'[^\W\d_]{3}', l['text'])]
                result = {'page_id': page['page_id'], 'method': method, 'flags': page['flags'], 'sparse': sparse,
                          'lines': [{'bbox': l['bbox'], 'tex': draft(l['text']), 'confidence': l.get('confidence')} for l in lines]}
                tmp = target.with_suffix('.tmp')
                tmp.write_text(json.dumps(result, ensure_ascii=False))
                tmp.replace(target)
            stats[result['method'] if result['lines'] else 'no_text'] += 1
    assert stats.total()==doc['pages']
    return stats


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True, mode=0o700)
    docs = {d['sha256']: d for d in map(json.loads, (WORK/'layout/docs.jsonl').read_text().splitlines())}
    os.environ['OMP_THREAD_LIMIT'] = '1'
    total = Counter()
    with ProcessPoolExecutor(max_workers=min(8, os.cpu_count() or 1)) as pool:
        for i, stats in enumerate(pool.map(convert, sorted(docs.values(), key=lambda d: -d['pages'])), 1):
            total.update(stats)
            if i % 100 == 0 or i == len(docs):
                print(i, len(docs), total, flush=True)
