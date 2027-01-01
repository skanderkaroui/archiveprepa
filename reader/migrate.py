#!/usr/bin/env python3
"""Verify the local PDF inventory and, only with --upload, copy it to R2.

Without options: no network access, writes .amp/in/migration/manifest.json.
With --pack: use PyMuPDF to stage range-friendly copies in .amp/in/migration/packed.
With --upload --bucket NAME: needs the AWS CLI and R2_ENDPOINT, AWS_ACCESS_KEY_ID,
AWS_SECRET_ACCESS_KEY in the environment. Existing objects are never overwritten.
Rerun the same command to resume: the bucket listing says what is already there.
"""
import argparse, base64, collections, hashlib, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import NamedTemporaryFile

SITE = Path(__file__).resolve().parents[1]
# Same batches as coverage.py in the source directory.
BATCHES = ['analyse', 'subjects', *[f'expansion/{i}' for i in range(1, 9)], 'direct', 'folders']
# Already in the pilot bucket and hard-coded in worker.js.
PILOTS = ['1ocd52A9ivcBoufap-X_l_gvrn8VsnJhg', '1e70KjMzUnalDmMgyrKTRoUstNP29tecG']


def verify(path):
    """Return (size, sha256, md5) of the bytes on disk."""
    sha, md5, size = hashlib.sha256(), hashlib.md5(usedforsecurity=False), 0
    with path.open('rb') as f:
        if b'%PDF-' not in f.read(1024):
            raise ValueError('no PDF header')
        f.seek(0)
        while chunk := f.read(1 << 20):
            sha.update(chunk)
            md5.update(chunk)
            size += len(chunk)
    return size, sha.hexdigest(), md5.hexdigest()


def page_chunks(doc, size):
    """Estimate 256 KiB ranges containing page dictionaries, header and trailer."""
    import pymupdf
    pdf = pymupdf.mupdf.pdf_document_from_fz_document(doc.this)
    chunk = 262144  # reader/view.html
    chunks = {0, (size - 1) // chunk}
    for i in range(doc.page_count):
        entry = pymupdf.mupdf.ll_pdf_get_xref_entry(pdf.m_internal, doc.page_xref(i))
        if entry.type == 'o':  # offset is the containing object stream's reference
            entry = pymupdf.mupdf.ll_pdf_get_xref_entry(pdf.m_internal, entry.ofs)
        if entry.type != 'n' or not 0 <= entry.ofs < size:
            raise ValueError('invalid page offset')
        chunks.add(entry.ofs // chunk)
    return len(chunks)


def pack_pdf(path, size, directory):
    import pymupdf
    with pymupdf.open(path) as doc:
        if (doc.needs_pass or doc.xref_get_key(-1, 'Encrypt')[0] != 'null'
                or doc.is_repaired or doc.get_sigflags() > 0 or doc.is_fast_webaccess):
            return None
        before = page_chunks(doc, size)
        if before <= 2 or doc.is_repaired:
            return None
        for ref in range(1, doc.xref_length()):
            if (doc.xref_get_key(ref, 'Type')[1] in ('/Sig', '/DocTimeStamp')
                    or doc.xref_get_key(ref, 'FT')[1] == '/Sig'
                    or doc.xref_get_key(ref, 'ByteRange')[0] != 'null'):
                return None
        with NamedTemporaryFile(dir=directory, suffix='.pdf', delete=False) as tmp:
            candidate = Path(tmp.name)
        try:
            doc.save(candidate, use_objstms=1, no_new_id=True, raise_on_repair=True)
            candidate.chmod(0o600)  # MuPDF replaces the temporary file.
            length = candidate.stat().st_size
            if length > size:
                return None
            # Saving can mutate the writer's xref table. Compare to a fresh source.
            with pymupdf.open(path) as src, pymupdf.open(candidate) as dst:
                if dst.page_count != src.page_count:
                    raise ValueError('page count changed')
                if page_chunks(dst, length) >= before:
                    return None
                for i in range(src.page_count):
                    a, b = src[i], dst[i]
                    if (a.xref != b.xref or a.rect != b.rect or a.rotation != b.rotation
                            or a.get_contents() != b.get_contents() or a.get_links() != b.get_links()):
                        raise ValueError(f'page {i + 1} changed')
                for ref in range(1, src.xref_length()):
                    if src.xref_is_stream(ref) and (not dst.xref_is_stream(ref)
                            or src.xref_stream_raw(ref) != dst.xref_stream_raw(ref)):
                        raise ValueError(f'stream {ref} changed')
                if src.is_repaired or dst.is_repaired or doc.is_repaired:
                    raise ValueError('repair detected')
            length, sha, md5 = verify(candidate)
            target = directory / (sha + '.pdf')
            candidate.replace(target)
            return target, length, sha, md5
        finally:
            candidate.unlink(missing_ok=True)


def inventory(source, pack=False):
    """Return ({id: {key, size, sha256}}, {key: (path, size, sha256, md5)})."""
    entries, errors = {}, []
    for batch in BATCHES:
        base = source / batch
        queued = [q['id'] for q in json.loads((base / 'queue.json').read_text())]
        listed = json.loads((base / 'manifest.json').read_text())
        if len(queued) != len(set(queued)) or set(queued) != set(listed):
            errors.append(f'{batch}: queue and manifest list different ids')
        for id, m in listed.items():
            if id in entries:
                errors.append(f'{batch}: {id} is also in another batch')
            elif not re.fullmatch(r'[\w-]{15,}', id, re.A) or Path(m['key']).name != m['key']:
                errors.append(f'{batch}: unsafe id or file name for {id}')
            else:
                entries[id] = (base / 'objects' / m['key'], m)

    def check(item):
        id, (path, m) = item
        try:
            actual = verify(path)
        except (OSError, ValueError) as e:
            return id, None, f'{id}: {e}'
        if actual[:2] != (m['size'], m['sha256']):
            return id, None, f'{id}: size or SHA-256 differs from the source manifest'
        return id, actual, None

    with ThreadPoolExecutor() as pool:
        checked = list(pool.map(check, entries.items()))
    errors += [error for _, _, error in checked if error]
    errors += [f'{id}: pilot PDF missing from the inventory' for id in PILOTS if id not in entries]
    if errors:
        sys.exit('\n'.join(errors) + f'\n{len(errors)} problem(s); manifest not written')

    found = {id: actual for id, actual, _ in checked}
    pilot_keys = {found[id][1]: id + '.pdf' for id in PILOTS}
    if len(pilot_keys) != len(PILOTS):
        sys.exit('The pilot PDFs have identical bytes; choose one key')
    manifest, objects, packed = {}, {}, {}
    if pack:
        directory = SITE / '.amp/in/migration/packed'
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    for id, (size, sha, md5) in sorted(found.items()):
        path = entries[id][0]
        if pack and size > 4 * 1024 * 1024 and sha not in pilot_keys:
            if sha not in packed:
                try:
                    packed[sha] = pack_pdf(path, size, directory)
                except (ImportError, AttributeError) as e:
                    sys.exit(f'--pack requires compatible PyMuPDF: {e}')
                except Exception as e:
                    print(f'{id}: keeping original: {e}', file=sys.stderr)
                    packed[sha] = None
            if packed[sha]:
                path, size, sha, md5 = packed[sha]
        key = pilot_keys.get(sha, sha + '.pdf')
        manifest[id] = {'key': key, 'size': size, 'sha256': sha}
        objects.setdefault(key, (path, size, sha, md5))
    if pack:
        print(f'Packed {sum(bool(v) for v in packed.values())} of {len(packed)} large non-pilot objects')
    return manifest, objects


def save(path, manifest):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(manifest, indent=1) + '\n')
    temporary.replace(path)


def upload(objects, bucket, jobs):
    endpoint = os.environ.get('R2_ENDPOINT', '').rstrip('/')
    if not re.fullmatch(r'https://[0-9a-f]{32}(\.[a-z]+)?\.r2\.cloudflarestorage\.com|http://127\.0\.0\.1:\d+', endpoint):
        sys.exit('R2_ENDPOINT must be https://<account id>.r2.cloudflarestorage.com')
    if not (os.environ.get('AWS_ACCESS_KEY_ID') and os.environ.get('AWS_SECRET_ACCESS_KEY')):
        sys.exit('Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY to a bucket-scoped R2 token')
    # Ignore AWS profiles so that credentials for another service are never sent to R2.
    env = {k: v for k, v in os.environ.items() if k not in ('AWS_PROFILE', 'AWS_DEFAULT_PROFILE')}
    env |= {'AWS_CONFIG_FILE': os.devnull, 'AWS_SHARED_CREDENTIALS_FILE': os.devnull,
            'AWS_REGION': 'auto', 'AWS_DEFAULT_REGION': 'auto', 'AWS_PAGER': '', 'AWS_MAX_ATTEMPTS': '5',
            'AWS_RETRY_MODE': 'standard', 'AWS_REQUEST_CHECKSUM_CALCULATION': 'when_required',
            'AWS_RESPONSE_CHECKSUM_VALIDATION': 'when_required'}

    def s3(operation, *args):
        r = subprocess.run(['aws', 's3api', operation, '--endpoint-url', endpoint, '--bucket', bucket, '--output', 'json',
                            '--cli-connect-timeout', '15', '--cli-read-timeout', '300', *args],
                           env=env, capture_output=True, text=True)
        if r.returncode:
            # The full message can contain the account id, so keep only the error code.
            code = re.search(r'An error occurred \(([\w ]+)\)', r.stderr)
            raise RuntimeError(f'{operation}: {code[1] if code else f"aws exit status {r.returncode}"}')
        return json.loads(r.stdout or 'null')

    def listing():
        rows = s3('list-objects-v2', '--query', 'Contents[].[Key,Size,ETag]') or []
        return {key: (size, etag.strip('"')) for key, size, etag in rows}

    def matches(key, remote):
        # The ETag of a single-request PUT is the MD5 of its bytes.
        _, size, _, md5 = objects[key]
        return remote == (size, md5)

    def put(key):
        path, size, sha, md5 = objects[key]
        try:
            # R2 rejects the body if it does not match Content-MD5, and the write if the key exists.
            s3('put-object', '--key', key, '--body', str(path), '--if-none-match', '*',
               '--content-md5', base64.b64encode(bytes.fromhex(md5)).decode(),
               '--content-type', 'application/pdf', '--metadata', 'sha256=' + sha)
            print('uploaded', key, size, flush=True)
        except RuntimeError as e:
            # The final listing decides: a lost response can hide a successful write.
            print('unconfirmed', key, e, flush=True)

    try:
        before = listing()
        conflicts = [k for k in objects if k in before and not matches(k, before[k])]
        if conflicts:
            sys.exit('Different object already at: ' + ', '.join(conflicts) + '\nNothing uploaded')
        todo = [k for k in objects if k not in before]
        print(f'{len(objects) - len(todo)} already present, {len(todo)} to upload, '
              f'{sum(objects[k][1] for k in todo)} bytes', flush=True)
        with ThreadPoolExecutor(jobs) as pool:
            list(pool.map(put, todo))
        after = listing()
    except RuntimeError as e:
        sys.exit(str(e))
    bad = [k for k in objects if not matches(k, after.get(k))]
    if bad:
        sys.exit(f'{len(bad)} object(s) missing or different; rerun to resume:\n' + '\n'.join(bad))
    print(f'All {len(objects)} objects present with matching size and MD5')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--source', type=Path, default=SITE.parent / 'archiveprepa/.amp/in')
    parser.add_argument('--out', type=Path, default=SITE / '.amp/in/migration/manifest.json')
    parser.add_argument('--pack', action='store_true', help='pack large PDFs when fewer page ranges are needed')
    parser.add_argument('--upload', action='store_true', help='write missing objects to R2')
    parser.add_argument('--bucket', help='required with --upload')
    parser.add_argument('--jobs', type=int, default=4, help='parallel uploads')
    args = parser.parse_args()
    if args.upload != bool(args.bucket):
        parser.error('--upload and --bucket go together')
    manifest, objects = inventory(args.source, args.pack)
    save(args.out, manifest)
    shared = sum(n - 1 for n in collections.Counter(m['key'] for m in manifest.values()).values())
    print(f'{len(manifest)} ids, {sum(m["size"] for m in manifest.values())} bytes verified')
    print(f'{len(objects)} objects, {sum(o[1] for o in objects.values())} bytes after removing {shared} duplicate(s)')
    if args.upload:
        upload(objects, args.bucket, args.jobs)
    else:
        print('Dry run: no network access')


if __name__ == '__main__':
    main()
