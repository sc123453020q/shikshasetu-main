import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSeed } from '../core/seed.mjs';
import { applyEvent, addSchoolDays, localDate, evaluateProbes, eligibleForEscalation } from '../core/workflow.mjs';

function fixture() {
  const db = makeSeed();
  const user = id => db.users.find(u => u.id === id);
  let serial = 0;
  const send = (role,type,payload) => applyEvent(db,user(role),{id:'test-'+(++serial),type,payload});
  const teacher = (type,payload) => send('teacher-s01',type,payload);
  return {db,user,send,teacher};
}
const diagnosis = {learnerId:'l001', competency:'READ-WORD', probes:['no','no','yes']};
const today = localDate();

test('only two observed misses flag a competency, incomplete data has no score', () => {
  assert.equal(evaluateProbes(['yes','no','absent']).flagged,false);
  assert.equal(evaluateProbes(['yes','no','absent']).level,null);
  assert.equal(evaluateProbes(['absent','unassessed','absent']).flagged,false);
  assert.equal(evaluateProbes(['no','no','absent']).flagged,true);
  assert.equal(evaluateProbes(['no','no','yes']).level,1);
  assert.throws(() => evaluateProbes(['true','no','yes']));
  assert.equal(addSchoolDays('2026-12-11',7),'2026-12-22');
});

test('persistent gap after two delivered cycles results in an independently verified request', () => {
  const {db,send,teacher} = fixture();
  const support = {schoolId:'s01',learnerId:'l001',category:'mentoring',competency:'READ-WORD',title:'Guided reading visit',evidence:'Two completed cycles recorded.'};
  let assessment = teacher('assess',diagnosis);
  for (let i = 0; i < 2; i++) {
    assert.throws(() => send('headteacher-s01','request',support));
    teacher('confirm',{assessmentId:assessment.id,confirmed:true});
    const cycle = teacher('schedule',{assessmentId:assessment.id,learnerId:'l001',activityId:'a01',scheduledDate:today});
    assert.throws(() => teacher('reassess',{cycleId:cycle.id,probes:diagnosis.probes}));
    teacher('complete',{cycleId:cycle.id,evidence:'Teacher observed a complete session.'});
    const attempt = teacher('reassess',{cycleId:cycle.id,probes:['absent','absent','absent']});
    assert.equal(attempt.incomplete,true);
    assert.equal(db.cycles.find(c => c.id === cycle.id).status,'completed');
    assessment = teacher('reassess',{cycleId:cycle.id,probes:diagnosis.probes});
    assert.equal(assessment.eligible,i === 1);
  }
  const {id:requestId} = send('headteacher-s01','request',support);
  assert.throws(() => send('headteacher-s01','request',support), {status:409});
  const step = (actor,status,extra) => send(actor,'advance',{requestId,status,...extra});
  assert.throws(() => step('mentor-c02','assigned',{owner:'mentor-c02'}),{status:403});
  step('block','assigned',{owner:'mentor-c01'});
  assert.throws(() => step('block','in_progress'),{status:403});
  step('mentor-c01','in_progress');
  assert.throws(() => step('mentor-c01','completed'));
  step('mentor-c01','completed',{evidence:'Mentor modelled guided practice.'});
  assert.throws(() => step('mentor-c01','verified',{evidence:'Signed log.'}),{status:403});
  assert.throws(() => step('headteacher-s02','verified',{evidence:'Signed log.'}),{status:403});
  step('headteacher-s01','verified',{evidence:'Headteacher checked the visit register.'});
  const record = db.requests.find(r=>r.id === requestId);
  assert.equal(record.completedDate,today);
  assert.equal(record.verifiedDate,today);
  assert.equal(record.history.length,5);
  assert.equal(eligibleForEscalation(db,'l001','READ-WORD'),true, 'verification alone does not resolve the learner gap');
});

test('scope, missing evidence, overrides and atomic imports', () => {
  const {db,send,teacher} = fixture();
  for (const role of ['mentor-c01','admin','block','teacher-s02']) assert.throws(() => send(role,'assess',diagnosis),{status:403});
  const a = teacher('assess',diagnosis);
  assert.throws(() => teacher('confirm',{assessmentId:a.id,confirmed:false}));
  teacher('confirm',{assessmentId:a.id,confirmed:false,reason:'Diagnostic interrupted. Repeat individually.'});
  const before = db.assessments.length;
  assert.throws(() => teacher('import',{rows:[diagnosis,{...diagnosis,date:'2026-02-30'}]}));
  assert.equal(db.assessments.length,before);
  const count = db.learners.length;
  assert.throws(() => teacher('rosterImport',{rows:[{name:'Sample Learner',schoolId:'s01'},{name:'Sample Learner',schoolId:'s02'}]}));
  assert.equal(db.learners.length,count);
  assert.throws(() => teacher('school',{name:'Example',clusterId:'c01'}),{status:403});
  const l = teacher('learner',{name:'Example Learner',schoolId:'s01'});
  assert.equal(db.learners.find(x=>x.id===l.id).name,undefined);
  assert.equal(db.identities.find(x=>x.learnerId===l.id).name,'Example Learner');
});

test('missed cycles require a barrier review and do not contribute to escalation', () => {
  const {db,teacher} = fixture();
  const a = teacher('assess',diagnosis);
  teacher('confirm',{assessmentId:a.id,confirmed:true});
  for (let i=0;i<2;i++) {
    const c = teacher('schedule',{assessmentId:a.id,learnerId:'l001',activityId:'a01',scheduledDate:today});
    teacher('miss',{cycleId:c.id,reason:'Reported transport disruption.'});
    assert.equal(db.cycles.find(x=>x.id===c.id).barrierReview,true);
  }
  assert.equal(eligibleForEscalation(db,'l001','READ-WORD'),false);
  teacher('attendance',{learnerId:'l001',status:'absent',barrier:'Transport',date:today});
  teacher('attendance',{learnerId:'l001',status:'present',date:today});
  assert.deepEqual(db.attendance.filter(x=>x.learnerId==='l001' && x.date===today).map(a=>a.status),['present']);
});

test('editable group and atomic competency-matched group scheduling', () => {
  const {db,teacher} = fixture();
  const group = teacher('group',{name:'Reading circle',competency:'READ-WORD',learnerIds:['l001','l030']});
  const schedule = () => teacher('groupSchedule',{groupId:group.id,activityId:'a01',scheduledDate:today});
  for (const learnerId of ['l001','l030']) {
    const a = teacher('assess',{...diagnosis,learnerId});
    teacher('confirm',{assessmentId:a.id,confirmed:true});
    if (learnerId==='l001') {
      const n = db.cycles.length;
      assert.throws(schedule);
      assert.equal(db.cycles.length,n);
    }
  }
  assert.equal(schedule().count,2);
  assert.throws(schedule);
});

test('completion cannot be backdated before the scheduled intervention', () => {
  const {db,teacher} = fixture();
  const assessment = teacher('assess',diagnosis);
  teacher('confirm',{assessmentId:assessment.id,confirmed:true});
  const cycle = teacher('schedule',{assessmentId:assessment.id,learnerId:'l001',
    activityId:'a01',scheduledDate:addSchoolDays(today,1)});
  assert.throws(() => teacher('complete',{cycleId:cycle.id,evidence:'Recorded early.',date:today}), e => e.status === 422);
  assert.equal(db.cycles.find(row => row.id === cycle.id).status,'scheduled');
});
