export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/') return Response.redirect(new URL('/2mp#ana',url),302);
    const key = url.pathname.slice(1);
    if (!['1ocd52A9ivcBoufap-X_l_gvrn8VsnJhg.pdf','1e70KjMzUnalDmMgyrKTRoUstNP29tecG.pdf'].includes(key) || !['GET','HEAD'].includes(request.method)) return new Response(null,{status:404});
    const cached = await caches.default.match(request);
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
    if (request.method==='GET') ctx.waitUntil(caches.default.put(request,response.clone()));
    return response;
  }
};
