import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const serverPath = fileURLToPath(new URL('../server.mjs',import.meta.url));
async function start(database) {
  const child = spawn(process.execPath, [serverPath], {
    env:{...process.env, HOST:'127.0.0.1', PORT:'0', SETU_DB:database},
    windowsHide:true, stdio:['ignore','pipe','pipe']
  });
  const stderr = [];
  child.stderr.on('data',bytes => stderr.push(bytes.toString()));
  const lines = createInterface({input:child.stdout});
  for await (const line of lines) {
    const match = line.match(/listening on (http:\/\/127\.0\.0\.1:\d+)/);
    if (match) {
      return {
        url:match[1],
        async stop() {
          if (child.exitCode !== null || child.signalCode !== null) return;
          const exited = once(child,'exit');
          child.kill();
          await exited;
        }
      };
    }
  }
  throw new Error('Server did not start: '+stderr.join(''));
}

function client(server) {
  return {
    cookie:'',
    async call(path,{body,status=200,headers={}}={}) {
      const response = await fetch(server().url+path,{
        method:body === undefined ? 'GET' : 'POST',
        headers:{'content-type':'application/json',cookie:this.cookie,...headers},
        body:body === undefined ? undefined : JSON.stringify(body)
      });
      const json = await response.json();
      assert.equal(response.status,status,path+' '+JSON.stringify(json.error || ''));
      const cookie = response.headers.get('set-cookie');
      if (cookie) this.cookie = cookie.split(';')[0];
      return json;
    },
    login(username) {
      return this.call('/api/login',{body:{username,password:'SetuDemo3!'}});
    },
    view() { return this.call('/api/view'); },
    event(body,status=200,headers) { return this.call('/api/events',{body,status,headers}); }
  };
}

test('persistent HTTP API on an isolated SQLite file', {timeout:60000}, async t => {
  const folder = await mkdtemp(join(tmpdir(),'setu-http-test-'));
  const database = join(folder,'test.sqlite');
  let server;
  t.after(async () => {
    if (server) await server.stop();
    for (const suffix of ['', '-wal', '-shm']) await rm(database+suffix,{force:true});
    await rmdir(folder);
  });
  server = await start(database);
  const first = client(() => server), second = client(() => server);
  const submit = {id:'http-assessment',type:'assess',payload:{learnerId:'l001',competency:'READ-WORD',probes:['no','yes','no']}};
  let workspaceId;

  await t.test('served application and authenticated classroom scope', async () => {
    const shell = await fetch(server.url+'/');
    assert.equal(shell.status,200);
    assert.match(await shell.text(),/Shiksha Setu/i);
    await first.call('/api/view',{status:401});
    await first.call('/api/login',{body:{username:'teacher',password:'incorrect'},status:401});
    const login = await first.login('teacher');
    workspaceId = login.user.workspaceId;
    const own = await first.view();
    assert.equal(own.learners.length,30);
    assert.equal(own.identities.length,30);
    assert.ok(own.learners.every(l=>l.schoolId==='s01' && l.teacherId==='teacher-s01'));
    await first.event({...submit,id:'outside-class',payload:{...submit.payload,learnerId:'l032'}},403);
    assert.equal((await first.view()).revision,0);
  });

  await t.test('offline delivery replay, scope headers and room isolation', async () => {
    await first.event(submit,409,{'x-setu-actor':'teacher-s02'});
    const result = await first.event(submit,200,{'x-setu-actor':'teacher-s01','x-setu-workspace':workspaceId});
    assert.equal(result.result.flagged,true);
    const replay = await first.event(submit);
    assert.equal(replay.duplicate,true);
    assert.deepEqual(replay.result,result.result);
    await first.event({...submit,payload:{...submit.payload,probes:['yes','yes','yes']}},409);
    assert.equal((await first.view()).assessments.filter(a=>a.id===submit.id).length,1);
    const other = await second.login('teacher');
    assert.notEqual(other.user.workspaceId,workspaceId);
    assert.equal((await second.view()).assessments.some(a=>a.id===submit.id),false);
    await second.event(submit,409,{'x-setu-workspace':workspaceId});
    assert.equal((await second.view()).revision,0);
  });

  await t.test('stale offline updates are rejected and leave current records intact', async () => {
    const expected = {table:'assessments',id:submit.id,record:{confirmed:null}};
    const confirmation = {id:'current-confirm',type:'confirm',payload:{assessmentId:submit.id,confirmed:true},expected};
    await first.event(confirmation);
    await first.event({...confirmation,id:'stale-confirm',payload:{assessmentId:submit.id,confirmed:false,reason:'Prior observation'}},409);
    const current = await first.view();
    assert.equal(current.assessments.find(a=>a.id===submit.id).confirmed,true);
    assert.equal(current.revision,2);
  });

  await t.test('role switch preserves room while protecting identities and action scope', async () => {
    const oldCookie = first.cookie;
    await first.login('mentor-c02');
    const mentor = await first.view();
    assert.equal(mentor.user.workspaceId,workspaceId);
    assert.equal(mentor.schools.length,5);
    assert.ok(mentor.schools.every(s=>s.clusterId==='c02'));
    for (const data of ['learners','identities','assessments','attendance','cycles','groups']) assert.deepEqual(mentor[data],[]);
    await first.event({...submit,id:'mentor-assessment'},403);
    const expired = client(()=>server);
    expired.cookie = oldCookie;
    await expired.call('/api/view',{status:401});
    await first.login('headteacher-s01');
    assert.equal((await first.view()).assessments.find(a=>a.id===submit.id).confirmed,true);
    await first.login('block');
    const block = await first.view();
    assert.equal(block.schools.length,10);
    assert.equal(block.analytics.learnerCount,300);
    assert.deepEqual(block.identities,[]);
    await first.login('admin');
    assert.deepEqual((await first.view()).learners,[]);
    await first.login('teacher');
  });

  await t.test('two recorded learning cycles lead to an assigned mentor visit and verified school action', async () => {
    const judge = client(()=>server);
    await judge.login('teacher');
    const visit = (id,type,payload) => judge.event({id,type,payload});
    const initial = await judge.view();
    const learnerId = 'l001', competency = 'READ-WORD', probes = ['no','no','yes'];
    let assessmentId = (await visit('journey-baseline','assess',{learnerId,competency,probes})).result.id;
    await visit('journey-group','group',{name:'Reading circle',competency,learnerIds:[learnerId]});
    for (const cycle of [1,2]) {
      await visit('confirm-'+cycle,'confirm',{assessmentId,confirmed:true});
      const scheduledDate = (await judge.view()).assessments.find(a=>a.id===assessmentId).date;
      const schedule = await visit('plan-'+cycle,'schedule',{learnerId,assessmentId,activityId:'a01',groupId:'journey-group',scheduledDate});
      const cycleId = schedule.result.id;
      await visit('complete-'+cycle,'complete',{cycleId,evidence:'Guided activity delivered.'});
      const result = await visit('reassessment-'+cycle,'reassess',{cycleId,probes});
      assert.equal(result.result.eligible,cycle===2);
      assessmentId = result.result.id;
    }
    await judge.login('headteacher');
    const requestId = 'review-journey';
    await visit(requestId,'request',{schoolId:'s01',learnerId,competency,category:'mentoring',title:'Reading materials review',evidence:'Two completed support cycles with persistent difficulty.'});
    assert.equal((await judge.view()).analytics.openRequests,initial.analytics.openRequests+1);
    await judge.login('mentor');
    const assigned = (await judge.view()).requests.find(r=>r.id===requestId);
    assert.equal(assigned.learnerId,undefined);
    await visit('assign-visit','advance',{requestId,status:'assigned',owner:'mentor-c01'});
    await visit('start-visit','advance',{requestId,status:'in_progress'});
    await visit('record-visit','advance',{requestId,status:'completed',evidence:'Classroom demonstration delivered.'});
    await judge.login('headteacher');
    await visit('verify-visit','advance',{requestId,status:'verified',evidence:'Visit confirmed in the school register.'});
    const final = await judge.view();
    const record = final.requests.find(r=>r.id===requestId);
    assert.deepEqual(record.history.map(h=>h.status),['requested','assigned','in_progress','completed','verified']);
    assert.equal(final.analytics.openRequests,initial.analytics.openRequests);
    assert.ok(final.assessments.find(a=>a.id===assessmentId).flagged,'Administrative completion leaves learning status intact.');
  });

  await t.test('sessions and committed records survive restart; reset affects only the current judge', async () => {
    await server.stop();
    server = await start(database);
    const restored = await first.view();
    assert.equal(restored.user.workspaceId,workspaceId);
    assert.equal(restored.assessments.find(a => a.id===submit.id).confirmed,true);
    assert.equal((await first.event(submit)).duplicate,true);
    const other = await second.event({...submit,id:'other-workspace-assessment'});
    const reset = await first.call('/api/reset',{body:{}});
    assert.notEqual(reset.user.workspaceId,workspaceId);
    const clean = await first.view();
    assert.equal(clean.revision,0);
    assert.ok(clean.assessments.every(a=>a.id!==submit.id));
    assert.ok((await second.view()).assessments.some(a=>a.id===other.result.id));
    await first.call('/api/logout',{body:{}});
    await first.call('/api/view',{status:401});
  });
});
