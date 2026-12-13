import {DatabaseSync} from 'node:sqlite';
import {mkdirSync, readFileSync, readdirSync} from 'node:fs';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {api} from '../core/api.mjs';

export const config = {runtime:'nodejs22.x'};

const base = dirname(fileURLToPath(import.meta.url));
const project = resolve(base,'..');
const dbPath = process.env.SETU_DB || '/tmp/setu-vercel.sqlite';
mkdirSync(dirname(dbPath), {recursive:true});
const sqlite = new DatabaseSync(dbPath);
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;');
for (const file of readdirSync(resolve(project,'drizzle')).filter(name=>name.endsWith('.sql')).sort()) {
  sqlite.exec(readFileSync(resolve(project,'drizzle',file),'utf8'));
}
const db = {
  prepare(sql) {
    const statement = sqlite.prepare(sql);
    return {
      bind(...args) {
        return {
          first:()=>statement.get(...args),
          run:()=>({meta:statement.run(...args)})
        };
      }
    };
  }
};

async function readBody(request) {
  if (!['POST','PUT','PATCH'].includes(request.method)) return undefined;
  const chunks=[];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export default async function handler(request, response) {
  try {
    const protocol = request.headers['x-forwarded-proto'] || 'https';
    const host = request.headers['x-forwarded-host'] || request.headers.host || 'localhost';
    const origin = process.env.PUBLIC_ORIGIN || `${protocol}://${host}`;
    const body = await readBody(request);
    const webRequest = new Request(new URL(request.url,origin),{
      method:request.method,
      headers:new Headers(Object.entries(request.headers).flatMap(([key,value]) =>
        Array.isArray(value) ? value.map(item=>[key,String(item)]) : [[key,String(value ?? '')]])),
      body:body?.length ? body : undefined
    });
    const reply = await api(webRequest,db);
    reply.headers.forEach((value,key)=>response.setHeader(key,value));
    response.status(reply.status);
    response.send(Buffer.from(await reply.arrayBuffer()));
  } catch (error) {
    console.error('Shiksha Setu Vercel API:',error);
    response.status(error.status || 500).json({
      error:error.status ? error.message : 'The deployed service could not complete the request.'
    });
  }
}
