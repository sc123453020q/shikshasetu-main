/*
 * Run: node scripts/browser-smoke.mjs [--screenshots DIRECTORY]
 * Node 22.14+, desktop Edge/Chrome/Chromium. Override detection with EDGE_PATH or CHROME_PATH.
 * Exercises a production build using disposable SQLite storage, browser profiles and OS-assigned ports.
 */
import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {cp, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {delimiter, dirname, join, resolve} from 'node:path';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 2 && args[0] === '--screenshots' && args[1].trim()),
  'Usage: node scripts/browser-smoke.mjs [--screenshots DIRECTORY]');
const images = args[1] && resolve(args[1]);

function findBrowser() {
  const override = process.env.EDGE_PATH || process.env.CHROME_PATH;
  if (override) {
    assert.ok(existsSync(override), 'The selected EDGE_PATH or CHROME_PATH does not exist');
    return override;
  }
  const winRoots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const names = ['microsoft-edge','microsoft-edge-stable','google-chrome','google-chrome-stable','chromium','chromium-browser'];
  const candidates = [
    ...winRoots.flatMap(dir => ['Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'].map(p => join(dir,p))),
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ...(process.env.PATH || '').split(delimiter).filter(Boolean).flatMap(dir => names.map(name => join(dir,name)))
  ];
  const match = candidates.find(existsSync);
  assert.ok(match, 'Set EDGE_PATH or CHROME_PATH to an installed Chromium browser');
  return match;
}

async function until(label, probe, ms=18000) {
  const end = Date.now()+ms;
  while (Date.now() < end) {
    const result = await probe();
    if (result) return result;
    await sleep(90);
  }
  throw Error('Timed out waiting for ' + label);
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child,'exit').catch(()=>{});
  child.kill();
  await Promise.race([exited,sleep(1300, undefined, {ref:false})]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    await Promise.race([exited,sleep(1300, undefined, {ref:false})]);
  }
}

function connectPage(url) {
  const socket = new WebSocket(url);
  const ready = new Promise((ok, fail) => {
    socket.addEventListener('open',ok,{once:true});
    socket.addEventListener('error',()=>fail(Error('Browser debugging connection failed')),{once:true});
  });
  let serial = 0;
  const pending = new Map();
  const pageErrors = [];
  socket.addEventListener('message',e => {
    const packet = JSON.parse(e.data);
    if (packet.method === 'Runtime.exceptionThrown')
      pageErrors.push(packet.params.exceptionDetails.exception?.description || packet.params.exceptionDetails.text);
    const found = pending.get(packet.id);
    if (!found) return;
    pending.delete(packet.id);
    clearTimeout(found.alarm);
    if (packet.error) found.fail(Error(packet.error.message));
    else found.ok(packet.result);
  });
  async function command(method,params={}) {
    await ready;
    return new Promise((ok,fail)=>{
      const id = ++serial;
      const alarm = setTimeout(()=>{pending.delete(id);fail(Error('No browser response to '+method));},18000);
      pending.set(id,{ok,fail,alarm});
      socket.send(JSON.stringify({id,method,params}));
    });
  }
  async function evaluate(expression) {
    const reply = await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    return reply.result.value;
  }
  async function screenshot(name) {
    if (!images) return;
    await mkdir(images,{recursive:true});
    const shot = await command('Page.captureScreenshot',{format:'png',fromSurface:true});
    await writeFile(join(images,name+'.png'),Buffer.from(shot.data,'base64'));
  }
  const wait = (label,expression) => until(label,()=>evaluate(expression));
  return {command,evaluate,wait,screenshot,pageErrors,close:()=>socket.close()};
}

async function withPage(binary, profile, origin, mobile, run) {
  const flags = ['--headless','--disable-gpu','--no-first-run','--hide-scrollbars','--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'];
  const browser = spawn(binary,flags,{stdio:'ignore',windowsHide:true});
  let page;
  try {
    const tab = await until('Chromium debugging port',async()=>{
      if (browser.exitCode !== null) throw Error('Chromium exited before startup. Check browser installation and sandbox permissions.');
      let port;
      try { port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]; }
      catch { return; }
      try {
        const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
        return targets.find(t=>t.type==='page');
      } catch { return; }
    });
    page = connectPage(tab.webSocketDebuggerUrl);
    await Promise.all(['Runtime.enable','Network.enable','Page.enable'].map(method=>page.command(method)));
    await page.command('Emulation.setDeviceMetricsOverride',{width:mobile?390:1440,height:mobile?844:960,deviceScaleFactor:1,mobile});
    if(mobile) await page.command('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await page.command('Page.navigate',{url:origin+'/'});
    await page.wait('demo landing page',"!!document.querySelector('#open-dashboard')");
    await run(page);
    assert.deepEqual(page.pageErrors,[],'Uncaught browser error');
  } finally {
    if(page) {
      // Closing via the debugging protocol releases Chromium child processes and profile files.
      await Promise.race([page.command('Browser.close').catch(()=>{}),sleep(700,undefined,{ref:false})]);
      page.close();
    }
    await stop(browser);
  }
}

const actions = [
  'Submit three observations','Confirm gap and save group','Schedule group and log session',
  'Record first reassessment','Complete cycle and reassess','Continue as Headteacher',
  'Send support request','Continue as Cluster mentor','Assign, start and complete visit',
  'Continue as Headteacher','Verify the visit'
];

async function walkthrough(page) {
  const {command,evaluate,wait,screenshot} = page;
  async function tap(selector) {
    const button = JSON.stringify(selector);
    const point = await evaluate(`(()=>{const b=document.querySelector(${button});b.scrollIntoView({block:'center',behavior:'instant'});
      const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
    await command('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await command('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  const fits = async label => assert.equal(await evaluate('document.documentElement.scrollWidth-innerWidth'),0,'Mobile horizontal overflow at '+label);
  await fits('landing');
  await screenshot('mobile-landing');
  const start = await evaluate('performance.now()');
  await tap('#start-judge');
  for (const label of actions) {
    await wait(label,`(()=>{const e=document.querySelector('.judge-error');if(e)throw Error(e.innerText);
      const b=document.querySelector('.judge-case-foot button');return b && !b.disabled && b.innerText.trim()===${JSON.stringify(label)};})()`);
    await fits(label);
    await tap('.judge-case-foot button');
  }
  await wait('verified case',"document.querySelector('.judge-finished')?.innerText.includes('The visit is on record.')");
  const seconds=(await evaluate('performance.now()')-start)/1000;
  await fits('verified case');
  await evaluate("window.scrollTo({top:0,behavior:'instant'})");
  await screenshot('mobile-verified');
  await tap('.judge-finished button');
  await wait('verified tracker row',"[...document.querySelectorAll('tr')].some(r=>r.innerText.includes('Word-reading mentoring visit') && r.innerText.includes('Verified'))");
  await fits('support tracker');
  console.log('PASS 390×844 walkthrough, three explicit role switches, eight stages and verified tracker row ('+seconds.toFixed(2)+' seconds automated).');
}

async function offline(page) {
  const {command,evaluate,wait,screenshot}=page;
  await screenshot('desktop-landing');
  await evaluate("document.querySelector('#open-dashboard').click()");
  await wait('teacher dashboard and service worker',"!!document.querySelector('.op-kpis') && !!navigator.serviceWorker.controller");
  assert.equal(await evaluate('document.documentElement.scrollWidth-innerWidth'),0,'Desktop dashboard overflow');
  await screenshot('desktop-overview');
  const network = offline => command('Network.emulateNetworkConditions',{offline,latency:0,downloadThroughput:offline?0:-1,uploadThroughput:offline?0:-1});
  await network(true);
  await command('Page.reload',{ignoreCache:false});
  await wait('offline dashboard',"!!document.querySelector('.op-kpis') && !navigator.onLine");
  const queued = await evaluate(`(async()=>{const c=await import('/client.js'), v=await c.getView();
    const r=await c.mutate('assess',{learnerId:'l001',competency:v.activities[0].competency,probes:['no','no','yes']});
    return {id:r.id,queued:r.queued,pending:c.getSyncStatus().pending};})()`);
  assert.ok(queued.queued && queued.pending===1,'Offline entry should be present in IndexedDB outbox');
  await command('Page.reload',{ignoreCache:false});
  await wait('offline reload',"!!document.querySelector('.op-kpis') && !navigator.onLine");
  const id=JSON.stringify(queued.id);
  assert.ok(await evaluate(`(async()=>{const c=await import('/client.js');return (await c.getView()).assessments.some(a=>a.id===${id});})()`),
    'Offline entry lost upon reload');
  await network(false);
  await wait('network restoration','navigator.onLine');
  await evaluate("(async()=>{const c=await import('/client.js');await c.sync();return true;})()");
  const result = await evaluate(`(async()=>{const c=await import('/client.js'),v=await(await fetch('/api/view')).json();
    const rows=v.assessments.filter(a=>a.id===${id});return {pending:c.getSyncStatus().pending, count:rows.length, flagged:rows[0]?.flagged};})()`);
  assert.deepEqual(result,{pending:0,count:1,flagged:true});
  console.log('PASS desktop dashboard, offline recording, cold reload and exactly-once reconciliation.');
}

const binary = findBrowser();
const work = await mkdtemp(join(tmpdir(),'shiksha-setu-smoke-'));
let server;
try {
  for (const item of ['core','public','scripts','drizzle','server.mjs','package.json'])
    await cp(join(root,item),join(work,item),{recursive:true});
  execFileSync(process.execPath,['scripts/build.mjs'],{cwd:work,windowsHide:true,stdio:'inherit'});
  server = spawn(process.execPath,['server.mjs'],{cwd:work,windowsHide:true,stdio:['ignore','pipe','pipe'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',SETU_STATIC:'dist',SETU_DB:join(work,'smoke.sqlite')}});
  let output='';
  server.stdout.on('data',part=>{output+=part;});
  server.stderr.on('data',part=>{output+=part;});
  const origin = await until('local production server',()=>{
    if (server.exitCode!==null) throw Error(output);
    return output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  });
  await withPage(binary,join(work,'mobile-profile'),origin,true,walkthrough);
  await withPage(binary,join(work,'desktop-profile'),origin,false,offline);
} finally {
  await stop(server);
  await rm(work,{recursive:true,force:true,maxRetries:8,retryDelay:200});
}
