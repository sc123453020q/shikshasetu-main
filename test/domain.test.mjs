import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSeed } from '../core/seed.mjs';
import { applyEvent, eligibleForEscalation } from '../core/workflow.mjs';
import { advanceJudgeCase } from '../public/judge.js';

function demo() {
  const db = makeSeed();
  const run = {stage: 0, members: ['l001'], activity: 'a01', records: {}};
  const roles = ['teacher-s01','teacher-s01','teacher-s01','teacher-s01','teacher-s01','headteacher-s01','mentor-c01','headteacher-s01'];
  let nextId = 0;
  let errorFor = null;
  const history = [];
  const mutate = (type, payload) => {
    if (errorFor === type) {
      errorFor = null;
      throw new Error('Connection interrupted');
    }
    const user = db.users.find(person => person.id === roles[run.stage]);
    const result = applyEvent(db, user, {id: 'tour-' + ++nextId, type, payload});
    history.push({type, role: user.role, result});
    return result;
  };
  const step = () => advanceJudgeCase(run, 'Synthetic observation for the worked classroom case.', mutate, () => {});
  return {db, run, step, history, interrupt: type => {errorFor = type;}};
}

test('the guided case writes a complete trace across teacher, headteacher and mentor', async () => {
  const {db, run, step, history} = demo();
  assert.equal(db.assessments.filter(a => a.learnerId === 'l001').length, 0);
  await step();
  run.members = ['l001','l003'];
  await step();
  await step();
  const group = db.groups.find(group => group.id === run.records.group);
  const first = db.cycles.find(c => c.id === run.records.cycle1);
  assert.deepEqual(group.learnerIds, ['l001','l003']);
  assert.equal(first.groupId, group.id);
  assert.equal(first.activityId, 'a01');
  assert.equal(first.status, 'completed');
  assert.equal(db.cycles.find(c => c.groupId === group.id && c.learnerId === 'l003').status, 'scheduled');
  await step();
  assert.equal(eligibleForEscalation(db, 'l001', 'READ-WORD'), false);
  await step();
  assert.equal(eligibleForEscalation(db, 'l001', 'READ-WORD'), true);
  await step();
  await step();
  await step();
  const issue = db.requests.find(r => r.id === run.records.issue);
  assert.equal(run.stage, 8);
  assert.equal(issue.learnerId, 'l001');
  assert.equal(issue.owner, 'mentor-c01');
  assert.equal(issue.verifiedBy, 'headteacher-s01');
  assert.deepEqual(issue.history.map(item => item.status), ['requested','assigned','in_progress','completed','verified']);
  assert.deepEqual([...new Set(history.map(item => item.role))], ['teacher','headteacher','mentor']);
  assert.equal(db.assessments.find(a => a.id === run.records.recheck2).flagged, true);
});

test('a partial stage retry reuses receipts and preserves a single classroom cycle', async () => {
  const {db, run, step, history, interrupt} = demo();
  await step();
  interrupt('group');
  await assert.rejects(step, /interrupted/);
  assert.ok(run.records.confirmation);
  assert.equal(run.stage, 1);
  await step();
  assert.equal(history.filter(e => e.type === 'confirm').length, 1);
  interrupt('complete');
  await assert.rejects(step, /interrupted/);
  assert.equal(run.stage, 2);
  const cycleId = run.records.cycle1;
  await step();
  assert.equal(run.records.cycle1, cycleId);
  assert.equal(db.cycles.filter(c => c.learnerId === 'l001').length, 1);
  assert.equal(db.cycles.find(c => c.id === cycleId).status, 'completed');
});

test('a missed connection after local recording saves the receipt for later sync', async () => {
  const run = {stage: 0, members:['l001'],activity:'a01',records:{}};
  let writes = 0;
  const queue = () => { writes++; return {id:'queued-baseline',queued:true}; };
  await assert.rejects(advanceJudgeCase(run, '', queue, () => {}), /sync/);
  assert.equal(run.records.baseline, 'queued-baseline');
  await advanceJudgeCase(run, '', queue, () => {});
  assert.equal(writes, 1);
});
