import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const output=resolve(root,'dist/client');
mkdirSync(output,{recursive:true});
for(const folder of ['public','core','scripts']){
  for(const file of readdirSync(resolve(root,folder)).filter(x=>/\.m?js$/.test(x))){
    execFileSync(process.execPath,['--check',resolve(root,folder,file)],{stdio:'inherit'});
  }
}
cpSync(resolve(root,'public'),output,{recursive:true});
mkdirSync(resolve(output,'domain'),{recursive:true});
cpSync(resolve(root,'core/workflow.mjs'),resolve(output,'domain/workflow.mjs'));
const sw=readFileSync(resolve(output,'sw.js'),'utf8');
const shell=sw.match(/const SHELL\s*=\s*\[([\s\S]*?)\]/)[1];
const files=[...shell.matchAll(/'([^']+)'/g)].map(x=>x[1]).filter(x=>x!=='/');
const hash=createHash('sha256');
for(const file of files){
  const path=resolve(output,'.'+file);
  if(!existsSync(path))throw Error('Missing PWA shell asset '+file);
  hash.update(readFileSync(path));
}
const revision=hash.digest('hex').slice(0,12);
writeFileSync(resolve(output,'sw.js'),sw.replace(/setu-shell-v1/, 'setu-shell-'+revision));
console.log('Built '+files.length+' offline assets in dist/client ('+revision+').');
