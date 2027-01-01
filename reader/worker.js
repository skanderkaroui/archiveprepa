import files from './files.json';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/') return Response.redirect(new URL('/2mp#ana',url),302);
    const path = url.pathname.slice(1);
    if (!Object.hasOwn(files,path) || !['GET','HEAD'].includes(request.method)) return new Response(null,{status:404});
    const {key,size} = files[path];
    const range = request.method==='GET' && request.headers.get('Range');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
      if (!match || (!match[1] && !Number(match[2])) || Number(match[1])>=size ||
          (match[2] && Number(match[1])>Number(match[2]))) {
        return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
      }
    }
    // Different Drive IDs can share an object. Never mix ranges across versions.
    const cacheKey = request.method==='GET' && size<=4*1024*1024 &&
      new Request(new URL('/objects/'+key,url),{headers:request.headers});
    const cached = cacheKey && await caches.default.match(cacheKey);
    if (cached) {
      const response = new Response(cached.body,cached);
      response.headers.set('X-Reader-Source','edge');
      return response;
    }
    const object = request.method === 'HEAD' ? await env.PDFS.head(key) : await env.PDFS.get(key,{range:request.headers});
    if (!object) return new Response(null,{status:404});
    const headers = new Headers({'Content-Type':'application/pdf','Cache-Control':'public, max-age=3600','Accept-Ranges':'bytes','Content-Length':object.size,'ETag':object.httpEtag,'X-Robots-Tag':'noindex','X-Reader-Source':'r2'});
    if (object.range && request.headers.has('range')) {
      const {offset,length} = object.range;
      headers.set('Content-Range',`bytes ${offset}-${offset+length-1}/${object.size}`);
      headers.set('Content-Length',length);
      return new Response(object.body,{status:206,headers});
    }
    const response = new Response(object.body,{headers});
    // PDF.js cancels its initial GET on range-capable hosts. Cloning it would
    // keep downloading the entire object even after the reader moves on.
    if (cacheKey) ctx.waitUntil(caches.default.put(cacheKey,response.clone()));
    return response;
  }
};
