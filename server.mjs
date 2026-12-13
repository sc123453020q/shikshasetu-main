import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, existsSync, mkdirSync, readdirSync, statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve, dirname, extname, sep} from 'node:path';
import {api} from './core/api.mjs';

const base=dirname(fileURLToPath(import.meta.url));
const dbPath=resolve(process.env.SETU_DB || resolve(base,'var/setu.sqlite'));
mkdirSync(dirname(dbPath),{recursive:true});
const sqlite=new DatabaseSync(dbPath);
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;');
for (const file of readdirSync(resolve(base,'drizzle')).filter(name => name.endsWith('.sql')).sort()) {
  sqlite.exec(readFileSync(resolve(base,'drizzle',file),'utf8'));
}
const db={prepare(sql){const stmt=sqlite.prepare(sql);return {bind(...args){
  return {first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})};
}}}};
const publicRoot=resolve(base,process.env.SETU_STATIC==='dist'?'dist/client':'public');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
const configuredOrigin=process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : null;
const host=process.env.HOST || '127.0.0.1';
const port=Number(process.env.PORT || 4173);
export const server=http.createServer(async(req,res)=>{
  const origin=configuredOrigin || ('http://'+(req.headers.host || host));
  try{
    const url=new URL(req.url,origin);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    if(url.pathname.startsWith('/api/')){
      const chunks=[]; let bytes=0;
      for await(const part of req){bytes+=part.length;if(bytes>180000){res.writeHead(413);res.end();return;}chunks.push(part);}
      const request=new Request(url,{method:req.method,headers:req.headers,body:req.method==='POST'?Buffer.concat(chunks):undefined});
      const reply=await api(request,db);
      res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));return;
    }
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    const pathname=decodeURIComponent(url.pathname);
    let path=resolve(publicRoot,'.'+(pathname==='/'?'/index.html':pathname));
    if(pathname==='/domain/workflow.mjs') path=resolve(base,'core/workflow.mjs');
    else if(!path.startsWith(publicRoot+sep)){res.writeHead(404);res.end();return;}
    if(!existsSync(path)||!statSync(path).isFile()){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[extname(path)] || 'application/octet-stream','Cache-Control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:readFileSync(path));
  }catch(err){console.error('Request failed:',err.message);if(!res.headersSent)res.writeHead(500);res.end();}
});
server.listen(port,host,()=>console.log('Shiksha Setu listening on http://'+host+':'+server.address().port));

