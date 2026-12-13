// Optional Sites build. Bun's native bundler resolves the same ESM source as Node.
import {execFileSync} from 'node:child_process';
import {cp, mkdir, mkdtemp, readFile, readdir, rename, rm, rmdir, writeFile} from 'node:fs/promises';
import {dirname, extname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dist = join(root,'dist');
const client = join(dist,'client');
const bun = process.env.SETU_BUN || 'bun';
try {
  execFileSync(bun,['--version'],{stdio:'pipe',windowsHide:true});
} catch {
  throw new Error('The optional standalone Worker build needs the Bun bundler on PATH or SETU_BUN set to its executable.');
}
execFileSync(process.execPath,[join(root,'scripts/build.mjs')],{stdio:'inherit',cwd:root});
const manifestPath = join(root,'.openai','hosting.json');
const manifest = JSON.parse(await readFile(manifestPath,'utf8'));
if (!manifest.project_id || manifest.static || manifest.d1 !== 'DB') throw new Error('Sites hosting requires a project_id and a DB binding in .openai/hosting.json.');
const types = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png',
  '.webmanifest':'application/manifest+json','.woff2':'font/woff2'
};
const assets = {};
async function collect(folder) {
  for (const entry of await readdir(folder,{withFileTypes:true})) {
    const path = join(folder,entry.name);
    if (entry.isDirectory()) await collect(path);
    else if (entry.isFile()) {
      const ext = extname(path);
      if (!types[ext]) throw new Error('Add an explicit public MIME type for '+entry.name);
      const binary = ext === '.png' || ext === '.woff2';
      const bytes = await readFile(path);
      assets['/'+relative(client,path).split(sep).join('/')] = {
        type:types[ext],binary,body:bytes.toString(binary?'base64':'utf8')
      };
    }
  }
}
await collect(client);
await mkdir(join(dist,'server'),{recursive:true});
await mkdir(join(dist,'.openai'),{recursive:true});
const stage = await mkdtemp(join(dist,'.worker-build-'));
const entry = join(stage,'entry.mjs'), bundle = join(stage,'index.js');
try {
  // Only client assets enter the bundle. The compiled application receives the
  // hosted DB binding and a local asset binding with the same fetch interface.
  const source = `
import application from '../../worker.mjs';
const assets = ${JSON.stringify(assets)};
const embedded = {
  async fetch(request) {
    const asset = assets[new URL(request.url).pathname];
    if (!asset) return new Response('Resource unavailable.', {status:404});
    const body = request.method === 'HEAD' ? null :
      asset.binary ? Uint8Array.from(atob(asset.body), value => value.charCodeAt(0)) : asset.body;
    return new Response(body,{headers:{'content-type':asset.type,'cache-control':'no-cache'}});
  }
};
export default {
  fetch(request,env) {return application.fetch(request,{DB:env.DB,ASSETS:embedded});}
};`;
  await writeFile(entry,source);
  execFileSync(bun,['build',entry,'--target=browser','--format=esm','--outfile',bundle],{stdio:'inherit',cwd:root,windowsHide:true});
  execFileSync(process.execPath,['--check',bundle],{stdio:'inherit'});
  await rename(bundle,join(dist,'server','index.js'));
  await cp(manifestPath,join(dist,'.openai','hosting.json'));
  await cp(join(root,'drizzle'),join(dist,'drizzle'),{recursive:true});
  console.log('Packaged '+Object.keys(assets).length+' public assets, the Worker, hosting manifest and D1 migrations.');
} finally {
  await rm(entry,{force:true});
  await rm(bundle,{force:true});
  await rmdir(stage);
}
