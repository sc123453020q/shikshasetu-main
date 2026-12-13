import {api} from './core/api.mjs';

const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let response;
    if (url.pathname.startsWith('/api/')) {
      if (env.DB) response = await api(request, env.DB);
      else response = Response.json({error:'Database binding DB is unavailable.'}, {status:503,headers:{'cache-control':'no-store'}});
    } else if (!['GET','HEAD'].includes(request.method)) {
      response = new Response(null,{status:405,headers:{allow:'GET, HEAD'}});
    } else {
      if (url.pathname === '/') url.pathname = '/index.html';
      response = await env.ASSETS.fetch(new Request(url,request));
    }
    // Asset and fetch responses can carry immutable headers in a Worker.
    const out = new Response(response.body,response);
    out.headers.set('X-Content-Type-Options','nosniff');
    out.headers.set('Referrer-Policy','same-origin');
    out.headers.set('Content-Security-Policy',policy);
    return out;
  }
};
