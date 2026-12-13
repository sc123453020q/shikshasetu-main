import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSeed, staffRoster } from '../core/seed.mjs';
import { makeView, schoolDayDeadline } from '../core/view.mjs';

const stamp = new Date('2026-12-13T09:00:00Z');
const base = makeSeed(stamp);
const account = id => staffRoster().find(u => u.id === id);
const view = (id, db = base) => makeView(db, account(id), stamp);

test('fixture is coherent, scoped and includes the judge classroom', () => {
  assert.equal(base.schools.length, 10);
  assert.equal(base.learners.length, 300);
  assert.equal(base.users.length, 24);
  assert.equal(base.activities.length, 8);
  assert.equal(base.learners.some(l => 'name' in l), false);
  assert.equal(base.assessments.some(a => a.learnerId === 'l001'), false);
  assert.equal(base.assessments.filter(a => ['l002','l003'].includes(a.learnerId) && a.competency === 'READ-WORD' && a.confirmed).length, 2);
  const a = view('teacher-s01');
  assert.equal(a.learners.length, 30);
  assert.ok(a.groups.every(g => g.learnerIds.every(id => a.learners.some(l => l.id === id))));
  for (const cycle of base.cycles) {
    assert.ok(base.assessments.some(a => a.id === cycle.assessmentId && a.learnerId === cycle.learnerId));
    if (cycle.status === 'reassessed') assert.ok(base.assessments.some(a => a.id === cycle.reassessmentId && a.date >= cycle.completedDate));
  }
});

test('cross-school dashboards omit learner records and redact identifiers from ticket history', () => {
  const db = structuredClone(base);
  db.requests[0].history[0].evidence = 'Mili Das and l001 require a follow-up';
  db.requests[0].learnerId = 'l001';
  for (const id of ['mentor-c01','block','admin']) {
    const snapshot = view(id, db);
    for (const field of ['learners','identities','cycles','assessments','attendance','groups']) assert.deepEqual(snapshot[field], []);
    const ticket = snapshot.requests.find(r => r.id === db.requests[0].id);
    assert.equal(ticket.learnerId, undefined);
    assert.doesNotMatch(ticket.history[0].evidence, /l001|Mili Das/);
    assert.equal(snapshot.schools.length, id.startsWith('mentor') ? 5 : 10);
  }
  assert.equal(view('teacher-s01', db).requests[0].learnerId, 'l001');
  assert.equal(view('teacher-s02', db).requests.some(r => r.id === db.requests[0].id), false);
});

test('school total and complementary cells are suppressed together', () => {
  const db = structuredClone(base);
  db.learners = db.learners.filter(l => l.schoolId !== 's01' || l.id === 'l001');
  const output = view('block',db).analytics;
  const rows = output.metricsBySchool;
  assert.equal(rows.filter(r => r.learnerCount === null).length, 2);
  assert.equal(rows.find(r => r.id === 's01').learnerCount, null);
  const regional = view('mentor-c01', db);
  assert.ok(regional.analytics.outcomes.every(row => row.improved === null || row.improved === 0 || row.improved >= 10));
  assert.equal(regional.analytics.gaps.find(g => g.competency === 'NUM-PLACE').flagged, null);
});

test('pilot metrics use school days, matched outcomes and actionable cohort thresholds', () => {
  assert.equal(schoolDayDeadline('2026-12-11', 1), '2026-12-14');
  assert.equal(schoolDayDeadline('2026-12-11', 1, ['2026-12-14']), '2026-12-15');
  const output = view('block').analytics;
  assert.ok(output.warnings.some(w => w.type === 'training' && w.count >= 3));
  assert.ok(output.warnings.some(w => w.type === 'materials'));
  assert.ok(output.supportCoverage.percent >= 0 && output.supportCoverage.percent <= 100);
  assert.ok(output.outcomes.every(o => o.comparable + o.missing === o.supported));
  assert.equal(output.recordingBurden.medianMinutes, null);
  assert.ok(output.medianResponseDays >= 0);
});

test('pilot cockpit and observed attendance barriers are included in the scoped view', () => {
  const output = view('teacher-s01').analytics;
  assert.equal(output.pilot.ofWeeks,12);
  assert.ok(output.pilot.week >= 1 && output.pilot.week <= 12);
  assert.equal(output.pilot.phase,'Endline and review');
  assert.ok(output.barrierSummary.some(row => row.barrier === 'Travel disruption reported'));
});

test('impact metrics show the requested synthetic demo scenario', () => {
  const output = view('block').analytics;
  assert.equal(output.supportCoverage.percent,80);
  assert.equal(output.reassessment.percent,80);
  assert.equal(output.progression.percent,89);
  assert.deepEqual(output.onTimeVerification,{numerator:10,denominator:13,percent:77});
});

test('incomplete probes and teacher overrides use the latest observable gap', () => {
  const db = structuredClone(base);
  const probe = { id:'partial',learnerId:'l001',schoolId:'s01',competency:'READ-WORD',date:'2026-12-11',
    probes:['no','no','absent'],level:null,flagged:true,confirmed:null,language:'bn',rubric:'FLN-PILOT-1' };
  const before = view('teacher-s01',db).analytics.gaps.find(g => g.competency === 'READ-WORD').flagged;
  db.assessments.push(probe);
  assert.equal(view('teacher-s01',db).analytics.gaps.find(g => g.competency === 'READ-WORD').flagged,before + 1);
  probe.confirmed = false;
  assert.equal(view('teacher-s01',db).analytics.gaps.find(g => g.competency === 'READ-WORD').flagged,before);
});

test('daily self-report is teacher-only, upserts, validates dates and contributes one teacher-day', async () => {
  const {applyEvent, localDate, addDays} = await import('../core/workflow.mjs');
  const db = structuredClone(base), today = localDate();
  const record = (user, date, minutes, more = {}) => applyEvent(db,account(user),
    {id:'time-'+Math.random().toString(36).slice(2),type:'logTime',payload:{date,minutes,...more}});
  assert.throws(() => record('headteacher-s01',today,3), e => e.status === 403);
  assert.throws(() => record('teacher-s01',today,3,{teacherId:'teacher-s02'}), e => e.status === 403);
  assert.throws(() => record('teacher-s01',addDays(today,1),3), /future/);
  for (const value of [-1,1441,0.5,NaN,'10',null]) assert.throws(() => record('teacher-s01',today,value), /minutes/);
  record('teacher-s01',today,6);
  record('teacher-s01',today,0);
  record('teacher-s01',addDays(today,-1),10);
  assert.equal(db.logging.length,2);
  assert.equal(view('teacher-s01',db).analytics.recordingBurden.medianMinutes,5);
  assert.equal(view('headteacher-s01',db).logging.length,0);
  assert.equal(view('teacher-s02',db).logging.length,0);
  assert.equal(view('headteacher-s01',db).analytics.recordingBurden.teacherDays,2);
  for (let day=2;day<12;day++) record('teacher-s01',addDays(today,-day),5);
  assert.deepEqual(view('block',db).analytics.recordingBurden,
    {medianMinutes:null,teacherDays:null,teachersReporting:null,suppressed:true});
  for (let s=2;s<=10;s++) record('teacher-s'+String(s).padStart(2,'0'),today,5);
  assert.equal(view('mentor-c01',db).analytics.recordingBurden.suppressed,true);
  assert.deepEqual(view('block',db).analytics.recordingBurden,
    {medianMinutes:5,teacherDays:21,teachersReporting:10,suppressed:false});
  assert.deepEqual(view('admin',db).logging,[]);
});
