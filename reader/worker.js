import files from './files.json';

const chunkSize = 256*1024; // PDF.js rangeChunkSize in view.html

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/') return Response.redirect(new URL('/2mp#ana',url),302);
    const path = url.pathname.slice(1);
    if (!Object.hasOwn(files,path) || !['GET','HEAD'].includes(request.method)) return new Response(null,{status:404});
    const {key,size,version} = files[path];
    const policy = version && url.searchParams.get('v')===version
      ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
    const range = request.method==='GET' && request.headers.get('Range');
    const part = url.searchParams.get('part');
    let start, end;
    if (part!==null) {
      start = Number(part);
      if (request.method!=='GET' || range || size<=4*1024*1024 || url.searchParams.get('v')!==version ||
          String(start)!==part || !Number.isSafeInteger(start) || start<0 || start>=size || start%chunkSize) {
        return new Response(null,{status:400});
      }
      end = Math.min(size,start+chunkSize)-1;
    } else if (range) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
      if (!match || (!match[1] && !Number(match[2])) || Number(match[1])>=size ||
          (match[2] && Number(match[1])>Number(match[2]))) {
        return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
      }
      start = match[1] ? Number(match[1]) : Math.max(0,size-Number(match[2]));
      end = match[1] && match[2] ? Math.min(size-1,Number(match[2])) : size-1;
    }
    // Share aliases, but never let a client choose the cached version or create
    // an unbounded number of overlapping entries with arbitrary byte ranges.
    const cacheUrl = new URL('/objects/'+key,url);
    cacheUrl.searchParams.set('v',version);
    let cacheKey, chunk;
    if (request.method==='GET' && size<=4*1024*1024) {
      cacheKey = new Request(cacheUrl,range ? {headers:{Range:range}} : {});
    } else if (part!==null || (range && Math.floor(start/chunkSize)===Math.floor(end/chunkSize))) {
      const offset = start-start%chunkSize;
      chunk = {offset,length:Math.min(chunkSize,size-offset)};
      cacheUrl.searchParams.set('offset',offset);
      cacheKey = new Request(cacheUrl);
    }
    const cached = cacheKey && await caches.default.match(cacheKey).catch(()=>null);
    let response;
    if (cached) {
      response = new Response(cached.body,cached);
      response.headers.set('X-Reader-Source','edge');
    } else {
      const object = request.method === 'HEAD' ? await env.PDFS.head(key) : await env.PDFS.get(key,{range:chunk || request.headers});
      if (!object) return new Response(null,{status:404});
      const headers = new Headers({'Content-Type':'application/pdf','Cache-Control':'public, max-age=3600','Accept-Ranges':'bytes','Content-Length':chunk?.length ?? object.size,'ETag':object.httpEtag,'X-Robots-Tag':'noindex','X-Reader-Source':'r2'});
      if (!chunk && object.range && range) {
        const {offset,length} = object.range;
        headers.set('Content-Range',`bytes ${offset}-${offset+length-1}/${object.size}`);
        headers.set('Content-Length',length);
        headers.set('Cache-Control',policy);
        return new Response(object.body,{status:206,headers});
      }
      // Cache API rejects 206. Store each chunk as its own complete 200.
      // Never clone the large initial GET that PDF.js will cancel.
      response = new Response(object.body,{headers});
      if (cacheKey) ctx.waitUntil(caches.default.put(cacheKey,response.clone()).catch(()=>{}));
    }
    response.headers.set('Cache-Control',policy);
    if (part!==null) {
      response.headers.set('Content-Type','application/octet-stream');
      response.headers.delete('Accept-Ranges');
      response.headers.delete('ETag');
      return response;
    }
    if (chunk) {
      const headers = response.headers;
      headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
      headers.set('Content-Length',end-start+1);
      let body = response.body;
      if (start!==chunk.offset || end-start+1!==chunk.length) {
        body = (await response.arrayBuffer()).slice(start-chunk.offset,end-chunk.offset+1);
      }
      return new Response(body,{status:206,headers});
    }
    return response;
  }
};
