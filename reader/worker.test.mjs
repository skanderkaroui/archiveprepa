import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const block = 256*1024;
const size = 16*block+37;
const bytes = Uint8Array.from({length:size},(_,i)=>i%251);
const large = {key:'book.pdf',size,version:'2'};
const files = {'book.pdf':large,'alias.pdf':large,'old.pdf':{...large,version:'1'},
  'small.pdf':{key:'small.pdf',size:10,version:'3'}};
// Inject the generated allowlist without requiring a build or a local R2 bucket.
const source = readFileSync(new URL('./worker.js',import.meta.url),'utf8')
  .replace("import files from './files.json';",`const files=${JSON.stringify(files)};`);
const {default:worker} = await import('data:text/javascript,'+encodeURIComponent(source));

function setup() {
  const entries = new Map(), reads = [], pending = [];
  globalThis.caches = {default:{
    async match(key) { return entries.get(key.url)?.clone(); },
    async put(key,response) { entries.set(key.url,response); }
  }};
  const PDFS = {
    head(key) { return {size:files[key].size,httpEtag:'"etag"'}; },
    get(key,{range}) {
      reads.push(range);
      const object = this.head(key);
      if (range instanceof Headers) {
        const match = /^bytes=(\d+)-(\d+)$/.exec(range.get('range'));
        range = match && {offset:+match[1],length:match[2]-match[1]+1};
      }
      const {offset,length} = range || {offset:0,length:object.size};
      return {...object,range,body:bytes.subarray(offset,offset+length)};
    }
  };
  async function fetch(path,range,method='GET') {
    const request = new Request('https://reader.test/'+path,{method,headers:range ? {Range:'bytes='+range} : {}});
    const result = await worker.fetch(request,{PDFS},{waitUntil:p=>pending.push(p)});
    await Promise.all(pending);
    return result;
  }
  return {fetch,entries,reads};
}

async function partial(response,start,end,source) {
  assert.equal(response.status,206);
  assert.equal(response.headers.get('Content-Range'),`bytes ${start}-${end}/${size}`);
  assert.equal(response.headers.get('Content-Length'),String(end-start+1));
  assert.equal(response.headers.get('X-Reader-Source'),source);
  assert.equal(response.headers.get('ETag'),'"etag"');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes.subarray(start,end+1));
}

test('aligned chunks serve overlapping alias ranges without sharing browser policy or versions',async()=>{
  const {fetch,entries,reads} = setup();
  const first = await fetch('book.pdf?v=2',`0-${block-1}`);
  assert.equal(first.headers.get('Cache-Control'),'public, max-age=31536000, immutable');
  await partial(first,0,block-1,'r2');
  const alias = await fetch('alias.pdf?v=1','7-12');
  assert.equal(alias.headers.get('Cache-Control'),'public, max-age=3600');
  await partial(alias,7,12,'edge');
  await partial(await fetch('old.pdf?v=1','7-12'),7,12,'r2');
  assert.equal(reads.length,2);
  assert.equal(entries.size,2);
  for (const entry of entries.values()) {
    assert.equal(entry.status,200);
    assert.equal(entry.headers.has('Content-Range'),false);
    assert.equal((await entry.arrayBuffer()).byteLength,block);
  }
});

test('versioned parts are complete browser-cacheable responses sharing the range cache',async()=>{
  const {fetch,reads} = setup();
  for (const query of ['v=2&part=1','v=1&part=0','v=2&part=-262144',`v=2&part=${17*block}`]) {
    assert.equal((await fetch('book.pdf?'+query)).status,400);
  }
  const last = await fetch(`book.pdf?v=2&part=${size-37}`);
  assert.equal(last.status,200);
  assert.match(last.headers.get('Cache-Control'),/immutable/);
  assert.deepEqual(new Uint8Array(await last.arrayBuffer()),bytes.slice(-37));
  await partial(await fetch('book.pdf','-8'),size-8,size-1,'edge');
  assert.equal(reads.length,1);
});

test('suffix, open-ended and clipped ranges reuse only the final short chunk',async()=>{
  const {fetch,reads} = setup();
  await partial(await fetch('book.pdf','-8'),size-8,size-1,'r2');
  await partial(await fetch('book.pdf',`${size-37}-`),size-37,size-1,'edge');
  await partial(await fetch('book.pdf',`${size-3}-${size+99}`),size-3,size-1,'edge');
  assert.deepEqual(reads,[{offset:size-37,length:37}]);
});

test('HEAD, invalid ranges, initial GET and multi-block requests do not populate cache',async()=>{
  const {fetch,entries,reads} = setup();
  const head = await fetch('book.pdf?v=2','1-2','HEAD');
  assert.equal(head.status,200);
  assert.equal(head.body,null);
  assert.equal(head.headers.get('Content-Length'),String(size));
  assert.match(head.headers.get('Cache-Control'),/immutable/);
  for (const range of ['-0','5-4',`${size}-`,'0-1,5-6']) {
    const invalid = await fetch('book.pdf',range);
    assert.equal(invalid.status,416);
    assert.equal(invalid.headers.get('Content-Range'),`bytes */${size}`);
  }
  assert.equal(reads.length,0);
  const full = await fetch('book.pdf');
  assert.equal(full.status,200);
  await full.body.cancel();
  await partial(await fetch('book.pdf',`1-${block}`),1,block,'r2');
  assert.equal(entries.size,0);
});

test('small PDFs still cache whole and cache errors fall back to R2',async()=>{
  const {fetch} = setup();
  await fetch('small.pdf');
  const hit = await fetch('small.pdf?v=3');
  assert.equal(hit.headers.get('X-Reader-Source'),'edge');
  assert.match(hit.headers.get('Cache-Control'),/immutable/);
  assert.deepEqual(new Uint8Array(await hit.arrayBuffer()),bytes.subarray(0,10));
  caches.default.match = caches.default.put = async()=>{throw Error('offline');};
  await partial(await fetch('book.pdf','1-3'),1,3,'r2');
});
