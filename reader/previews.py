"""Generate local first pages before build.sh: uv run --with pymupdf --with pillow reader/previews.py"""
import json
from pathlib import Path

import pymupdf
from PIL import Image

root = Path(__file__).resolve().parents[1]
cache = root / '.amp/in'
output = cache / 'migration/previews'
output.mkdir(parents=True, exist_ok=True)
for line in (cache / 'layout/docs.jsonl').read_text().splitlines():
    entry = json.loads(line)
    target = output / (entry['id'] + '.webp')
    source = root.parent / 'archiveprepa/.amp/in' / entry['source']
    if target.exists() and target.stat().st_mtime > source.stat().st_mtime:
        continue
    with pymupdf.open(source) as doc:
        page = doc[0]
        scale = 960 / max(page.rect.width, page.rect.height)
        pixmap = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale))
        image = Image.frombytes('RGB', (pixmap.width, pixmap.height), pixmap.samples)
        image.save(target, quality=72)
