import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../',import.meta.url));
const bundled = process.env.SETU_TEST_WORKER_BUNDLE === '1';
const {default:worker} = await import(bundled ? '../dist/server/index.js' : '../worker.mjs');
const base = 'https://classroom.example';

test('Worker serves assets and persists scoped classroom data through its DB binding',async t=>{
  const sqlite = new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  const migrations = join(root,bundled?'dist/drizzle':'drizzle');
  for (const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort()) sqlite.exec(await readFile(join(migrations,file),'utf8'));
  const env = {
    DB:{prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {bind(...args) {
        return {
          // A hosted D1 BLOB is read as an array of bytes.
          async first() {
            const row = statement.get(...args);
            if (row?.state instanceof Uint8Array) row.state = Array.from(row.state);
            return row ?? null;
          },
          async run(){return {success:true,meta:statement.run(...args)};}
        };
      }};
    }},
    ASSETS:{async fetch(request) {
      assert.equal(new URL(request.url).pathname,'/index.html');
      return new Response(await readFile(join(root,'public/index.html')),{headers:{'content-type':'text/html; charset=utf-8'}});
    }}
  };
  const call = (path,init) => worker.fetch(new Request(base+path,init),env);
  const html = await call('/');
  assert.equal(html.status,200);
  assert.match(html.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.match(await html.text(),/Shiksha Setu/i);
  assert.equal((await call('/api/view')).status,401);
  const login = await call('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'teacher',password:'SetuDemo3!'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie,/; Secure/);
  const headers = {cookie:cookie.split(';')[0],'content-type':'application/json'};
  const response = await call('/api/events',{method:'POST',headers,body:JSON.stringify({
    id:'worker-assessment',type:'assess',payload:{learnerId:'l001',competency:'NUM-SUB',probes:['no','no','yes']}
  })});
  assert.equal(response.status,200);
  assert.equal((await response.json()).result.flagged,true);
  const view = await call('/api/view',{headers});
  assert.equal(view.status,200);
  assert.equal(view.headers.get('cache-control'),'no-store');
  const state = await view.json();
  assert.equal(state.learners.length,30);
  assert.ok(state.assessments.some(a=>a.id==='worker-assessment'));
  if (bundled) {
    const files = await readdir(join(root,'dist/client'),{recursive:true,withFileTypes:true});
    for (const file of files.filter(f=>f.isFile())) {
      const fsPath = join(file.parentPath,file.name);
      const urlPath = fsPath.slice(join(root,'dist/client').length).replaceAll('\\','/');
      const resource = await call(urlPath);
      assert.equal(resource.status,200,urlPath);
      assert.deepEqual(Buffer.from(await resource.arrayBuffer()),await readFile(fsPath),urlPath);
      assert.equal((await (await call(urlPath,{method:'HEAD'})).arrayBuffer()).byteLength,0);
    }
    assert.equal((await call('/unavailable')).status,404);
    assert.equal((await call('/app.js',{method:'POST'})).status,405);
  }
});
