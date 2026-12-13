import {makeSeed,staffRoster} from './seed.mjs';
import {makeView} from './view.mjs';
import {applyEvent} from './workflow.mjs';

const lifetime = 18 * 3600;
const now = () => Math.floor(Date.now() / 1000);
const today = () => new Date().toISOString();
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: {'content-type':'application/json; charset=utf-8','cache-control':'no-store', ...headers}
});
const fail = (message, status) => Object.assign(new Error(message), {status});

export function account(username, workspaceId) {
  const alias = String(username || '').trim().toLowerCase();
  const school = /^(teacher|headteacher)(?:-?s?(0[1-9]|10))?$/.exec(alias);
  const mentor = /^mentor(?:-?c?(01|02))?$/.exec(alias);
  let role, id, schoolId = null, clusterId = null;
  if (school) {
    role = school[1]; schoolId = 's' + (school[2] || '01');
    clusterId = Number(schoolId.slice(1)) <= 5 ? 'c01' : 'c02'; id = role + '-' + schoolId;
  } else if (mentor) {
    role = 'mentor'; clusterId = 'c' + (mentor[1] || '01'); id = 'mentor-' + clusterId;
  } else if (['admin','block'].includes(alias)) { id = role = alias; }
  else return null;
  const name = staffRoster().find(person => person.id === id)?.name || role;
  return {role,id,schoolId,clusterId,workspaceId,name};
}

async function digest(s) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}
async function encode(data) {
  const stream = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function decode(bytes) {
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}
function log(state,actor,action) {
  (state.accessLog ??= []).push({actor:actor.id,action,date:today()});
  if (state.accessLog.length > 1000) state.accessLog.shift();
}
async function room(db,id) {
  const row = await db.prepare('SELECT state,revision FROM rooms WHERE id=? AND expires>?').bind(id,now()).first();
  if (!row) throw fail('This demonstration has expired. Sign in to open a fresh workspace.',401);
  return {state:await decode(row.state), revision:row.revision};
}
async function newRoom(db) {
  const id = crypto.randomUUID();
  const state = makeSeed();
  await db.prepare('INSERT INTO rooms VALUES(?,0,?,?)').bind(id,await encode(state),now()+lifetime).run();
  return id;
}
function checkExpected(state, expected, event) {
  if (!expected) return;
  const config = {confirm:['assessments','assessmentId',['confirmed']],schedule:['assessments','assessmentId',['confirmed']],complete:['cycles','cycleId',['status','completedDate','reassessmentId']],miss:['cycles','cycleId',['status','completedDate','reassessmentId']],reassess:['cycles','cycleId',['status','completedDate','reassessmentId']]};
  const fields = config[event.type];
  if (!fields) return;
  const [table,key,keys] = fields;
  if (expected.table !== table || expected.id !== event.payload[key]) throw fail('Invalid change reference.',422);
  const row = state[table].find(x => x.id === expected.id);
  if (!row || !expected.record || keys.some(k => (row[k] ?? null) !== (expected.record[k] ?? null)))
    throw fail('Another user changed this record. Review the latest version before syncing.',409);
}

function postAction(path) {
  return ['/api/events','/api/view','/api/login','/api/reset','/api/logout'].includes(path) ? path.slice(5) : 'other';
}
async function auditAccess(db, actor, action, status) {
  if (!actor) return;
  await db.prepare('INSERT INTO access_log VALUES(?,?,?,?,?)').bind(actor.workspaceId,actor.id,action,status,now()).run();
}
export async function api(request,db) {
  const url = new URL(request.url);
  const path = url.pathname;
  let actor=null;
  try {
    const post = request.method === 'POST';
    if (!post && request.method !== 'GET') return json({error:'Method unavailable'},405);
    if (post && request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json({error:'Origin mismatch'},403);
    const token = /(?:^|;\s*)setu_session=([a-f0-9-]{36})/.exec(request.headers.get('cookie') || '')?.[1];
    const hash = token ? await digest(token) : '';
    const session = hash && await db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires>?').bind(hash,now()).first();
    actor = session && account(session.actor,session.room_id);
    const cookie = (value,age) => 'setu_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(url.protocol==='https:'?'; Secure':'');
    let body={};
    if(post){
      const raw=await request.text();
      if(raw.length>160000) throw fail('Upload exceeds 160 KB. Split it into smaller batches.',413);
      try { body=JSON.parse(raw||'{}'); } catch { throw fail('Invalid JSON.',400); }
      if(!body || typeof body !== 'object' || Array.isArray(body)) throw fail('Expected a JSON object.',400);
    }
    if(post && (path==='/api/login' || path==='/api/reset')){
      const reset=path.endsWith('/reset');
      if(reset && !actor) throw fail('Sign in first.',401);
      const alias=reset?'teacher':body.username;
      if(!reset && (!account(alias,'') || body.password!=='SetuDemo3!')) throw fail('Check your demo username and password.',401);
      await db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now()).run();
      await db.prepare('DELETE FROM rooms WHERE expires<=?').bind(now()).run();
      await db.prepare('DELETE FROM access_log WHERE recorded_at<=?').bind(now()-lifetime).run();
      const current=!reset && session && await db.prepare('SELECT id FROM rooms WHERE id=? AND expires>?').bind(session.room_id,now()).first();
      const roomId=current ? current.id : await newRoom(db);
      const key=crypto.randomUUID(), user=account(alias,roomId);
      await db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').bind(await digest(key),roomId,user.id,now()+lifetime).run();
      if(session) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(hash).run();
      if(reset) await db.prepare('DELETE FROM rooms WHERE id=?').bind(session.room_id).run();
      await auditAccess(db,user,reset?"reset":"login",200);
      return json({user},200,{'set-cookie':cookie(key,lifetime)});
    }
    if(post && path==='/api/logout'){
      await auditAccess(db,actor,'logout',200);
      if(hash) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(hash).run();
      return json({ok:true},200,{'set-cookie':cookie('',0)});
    }
    if(!actor) throw fail('Sign in to your demonstration workspace.',401);
    if(!post && path==='/api/view'){
      const {state,revision}=await room(db,actor.workspaceId);
      await auditAccess(db,actor,'read_view',200);
      return json({...makeView(state,actor),user:actor,revision});
    }
    if(post && path==='/api/events'){
      for(const [header,value] of [['x-setu-actor',actor.id],['x-setu-workspace',actor.workspaceId]]) {
        if(request.headers.has(header) && request.headers.get(header)!==value) throw fail('Session changed. Review this pending entry.',409);
      }
      if(typeof body.id!=='string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(body.id) || !body.payload || typeof body.payload!=='object' || Array.isArray(body.payload)) throw fail('Invalid event.',422);
      const {state,revision}=await room(db,actor.workspaceId);
      const receipts = state.eventReceipts ??= [];
      const old=receipts.find(x=>x.id===body.id);
      const signature=await digest(JSON.stringify([body.type,body.payload]));
      if(old){
        if(old.actor!==actor.id || old.signature!==signature) throw fail('Event ID already used.',409);
        return json({result:old.result,duplicate:true});
      }
      if(receipts.length>=2500) throw fail('Demo workspace event limit reached. Start a fresh demo.',409);
      checkExpected(state,body.expected,body);
      let result;
      try { result=applyEvent(state,actor,body); }
      catch(error){ throw fail(error.message,error.status || (/permission|forbidden|not authorized|not permitted|not allowed|access denied|outside.*scope/i.test(error.message)?403:422)); }
      receipts.push({id:body.id,actor:actor.id,signature,result});
      log(state,actor,body.type);
      const written=await db.prepare('UPDATE rooms SET state=?,revision=revision+1,expires=? WHERE id=? AND revision=?').bind(await encode(state),now()+lifetime,actor.workspaceId,revision).run();
      if(!written.meta.changes) throw fail('Workspace changed while saving. Review and retry.',409);
      return json({result,revision:revision+1});
    }
    return json({error:'Unknown endpoint.'},404);
  } catch(error){
    if(actor && error.status) await auditAccess(db,actor,postAction(path),error.status).catch(()=>{});
    if(!error.status) console.error('Shiksha Setu API:',error.message);
    return json({error:error.status?error.message:'The service could not complete the request.'},Number.isInteger(error.status)?error.status:500);
  }
}

