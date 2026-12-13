// The same deterministic rules run on the server and on an authorised classroom snapshot.
const DAY = 86400000;
const roles = ['teacher', 'headteacher', 'mentor', 'block', 'admin'];
const results = ['yes', 'no', 'absent', 'unassessed'];
const categories = ['mentoring', 'materials', 'attendance', 'training', 'other'];

function fail(message, status = 400) {
  throw Object.assign(new Error(message), {status});
}
function need(condition, message, status) {
  if (!condition) fail(message, status);
}
function allowed(user, options) {
  need(options.includes(user.role), 'Your role cannot perform this action.', 403);
}
function field(value, label, limit = 600) {
  need(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= limit,
    label + ' is required (maximum ' + limit + ' characters).');
  return value.trim();
}
function lookup(collection, key, label) {
  const row = collection.find(item => item.id === key);
  need(row, label + ' is unavailable.', 404);
  return row;
}
function insert(collection, record) {
  need(!collection.some(existing => existing.id === record.id), 'This record ID is already in use.', 409);
  collection.push(record);
}
export function localDate(now = Date.now()) {
  return new Date(now + 330 * 60000).toISOString().slice(0, 10);
}
function dateValue(value, {pastOnly = false, after} = {}) {
  need(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Enter a date as YYYY-MM-DD.');
  const date = new Date(value + 'T00:00:00Z');
  need(!Number.isNaN(+date) && date.toISOString().startsWith(value), 'Enter a valid calendar date.');
  if (pastOnly) need(value <= localDate(), 'A recorded action cannot be in the future.');
  if (after) need(value >= after, 'This date precedes the linked record (' + after + ').');
  return value;
}
export function addDays(date, days) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
}
// Demo school calendar is Monday–Friday. The README documents the holiday assumption.
export function addSchoolDays(date, count) {
  let result = date;
  for (let elapsed = 0; elapsed < count;) {
    result = addDays(result, 1);
    const weekday = new Date(result + 'T00:00:00Z').getUTCDay();
    if (weekday >= 1 && weekday <= 5) elapsed++;
  }
  return result;
}
function schoolScope(db, user, schoolId) {
  const school = lookup(db.schools, schoolId, 'School');
  if (['teacher', 'headteacher'].includes(user.role)) need(user.schoolId === schoolId, 'School is outside your assignment.', 403);
  if (user.role === 'mentor') need(user.clusterId === school.clusterId, 'School is outside your cluster.', 403);
  return school;
}
function classroom(db, user, id) {
  allowed(user, ['teacher', 'headteacher']);
  const learner = lookup(db.learners, id, 'Learner');
  schoolScope(db, user, learner.schoolId);
  if (user.role === 'teacher') need(learner.teacherId === user.id, 'Learner is outside your class.', 403);
  return learner;
}
function knownCompetency(db, value) {
  need(db.activities.some(activity => activity.competency === value), 'Choose a competency in the activity catalogue.');
  return value;
}
export function evaluateProbes(probes) {
  need(Array.isArray(probes) && probes.length === 3 && probes.every(item => results.includes(item)), 'Record a valid outcome for each of the three probes.');
  const missed = probes.filter(result => result === 'no').length;
  const incomplete = probes.some(result => result === 'absent' || result === 'unassessed');
  return {
    flagged: missed >= 2,
    level: incomplete ? null : probes.filter(result => result === 'yes').length,
    explanation: missed >= 2 ? missed + ' of 3 probes were not yet demonstrated.' :
      incomplete ? 'Incomplete diagnostic. Absence and unassessed probes are recorded separately.' : 'Fewer than two probes were not yet demonstrated.'
  };
}
function recentCycles(db, learnerId, competency) {
  return db.cycles.filter(c => c.learnerId === learnerId && c.competency === competency && c.status === 'reassessed')
    .reverse().sort((a, b) => (b.reassessedDate || b.completedDate).localeCompare(a.reassessedDate || a.completedDate));
}
export function eligibleForEscalation(db, learnerId, competency) {
  const completed = recentCycles(db, learnerId, competency).slice(0, 2);
  if (completed.length !== 2 || completed.some(c => c.remainingGap !== true)) return false;
  const latest = db.assessments.filter(a => a.learnerId === learnerId && a.competency === competency && a.level != null)
    .reverse().sort((a,b) => b.date.localeCompare(a.date))[0];
  return Boolean(latest?.flagged && latest.confirmed !== false);
}
function assess(db, user, id, p, cycle) {
  const learner = classroom(db, user, p.learnerId);
  const competency = knownCompetency(db, p.competency);
  const date = dateValue(p.date ?? localDate(), {pastOnly: true, after: cycle?.completedDate});
  const evaluation = evaluateProbes(p.probes);
  const row = {
    id, schoolId: learner.schoolId, learnerId: learner.id, teacherId: user.id,
    grade: learner.grade, language: learner.language, date, competency,
    probes: [...p.probes], source: field(p.source ?? 'teacher-diagnostic', 'Source', 80),
    rubric: 'FLN-PILOT-1', kind: cycle ? (evaluation.level === null ? 'reassessment-attempt' : 'reassessment') : 'baseline', confirmed: null,
    cycleId: cycle?.id ?? null, ...evaluation, supportDue: addSchoolDays(date, 7)
  };
  if (p.rubric !== undefined) need(p.rubric === row.rubric, 'Import requires a compatible FLN-PILOT-1 rubric.');
  if (p.schoolId !== undefined) need(p.schoolId === learner.schoolId, 'School code does not match this learner.');
  if (p.grade !== undefined) need(Number(p.grade) === 3, 'This pilot is for Grade 3.');
  if (p.language !== undefined) need(p.language === learner.language, 'Assessment language must match the learner record.');
  insert(db.assessments,row);
  return {id, flagged: row.flagged, level: row.level, explanation: row.explanation};
}
function confirm(db, user, id, p) {
  const row = lookup(db.assessments, p.assessmentId, 'Assessment');
  classroom(db, user, row.learnerId);
  need(typeof p.confirmed === 'boolean', 'Choose whether support is needed.');
  need(!db.cycles.some(c => c.assessmentId === row.id && c.status !== 'missed'), 'This assessment already has an intervention.', 409);
  const reason = row.flagged !== p.confirmed ? field(p.reason, 'Override reason') : String(p.reason || '').slice(0,600);
  need(row.level !== null || row.flagged || !p.confirmed, 'Record observable difficulty before assigning learning support.');
  Object.assign(row, {confirmed: p.confirmed, reason, confirmedBy: user.id, confirmedDate: localDate()});
  return {id: row.id};
}
function saveGroup(db, user, id, p) {
  const name = field(p.name, 'Group name', 100);
  const competency = knownCompetency(db, p.competency);
  need(Array.isArray(p.learnerIds) && p.learnerIds.length && p.learnerIds.length <= 100, 'Choose between 1 and 100 learners.');
  const learnerIds = [...new Set(p.learnerIds)];
  const learners = learnerIds.map(key => classroom(db, user, key));
  const row = {id, name, competency, learnerIds, schoolId: learners[0].schoolId, teacherId: user.id};
  if (p.groupId) {
    const existing = lookup(db.groups, p.groupId, 'Group');
    schoolScope(db, user, existing.schoolId);
    need(user.role === 'headteacher' || user.id === existing.teacherId, 'This group belongs to another teacher.', 403);
    Object.assign(existing, row, {id: existing.id, teacherId:existing.teacherId});
    return {id: existing.id};
  }
  insert(db.groups,row);
  return {id};
}
function schedule(db, user, id, p) {
  const learner = classroom(db, user, p.learnerId);
  const assessment = lookup(db.assessments, p.assessmentId, 'Assessment');
  need(assessment.learnerId === learner.id && assessment.confirmed === true, 'Confirm the learner gap before scheduling.');
  const activity = lookup(db.activities, p.activityId, 'Activity');
  need(activity.competency === assessment.competency, 'Choose an activity matched to the confirmed competency.');
  if (p.groupId) {
    const group = lookup(db.groups,p.groupId,'Group');
    need(group.schoolId === learner.schoolId && group.competency === activity.competency && group.learnerIds.includes(learner.id),
      'Choose a matching group that includes this learner.');
  }
  const current = db.assessments.filter(a => a.learnerId === learner.id && a.competency === activity.competency && (a.level !== null || a.flagged))
    .reverse().sort((a,b) => b.date.localeCompare(a.date))[0];
  need(current?.id === assessment.id, 'Review the latest assessment before scheduling support.',409);
  need(!db.cycles.some(c => c.learnerId === learner.id && c.competency === activity.competency &&
    (['scheduled','completed'].includes(c.status) || (c.assessmentId === assessment.id && c.status === 'reassessed'))),
    'This learner already has an intervention for that assessment or an unfinished cycle.', 409);
  const scheduledDate = dateValue(p.scheduledDate, {after: assessment.date});
  insert(db.cycles,{id, learnerId: learner.id, schoolId: learner.schoolId, assessmentId: assessment.id,
    competency: assessment.competency, activityId: activity.id, scheduledDate, owner:user.id, teacherId:learner.teacherId,
    groupId: p.groupId ?? null, status:'scheduled', createdDate:localDate(), completedDate:null, reassessmentId:null, remainingGap:null});
  return {id};
}
function batch(db, items, callback) {
  need(Array.isArray(items) && items.length > 0 && items.length <= 300, 'Supply between 1 and 300 rows.');
  const draft = structuredClone(db);
  const ids = items.map((item,index) => {
    try { return callback(draft, item, index).id; }
    catch (error) { error.message = 'Row ' + (index+1) + ': ' + error.message; throw error; }
  });
  Object.assign(db, draft);
  return {id: ids[0], ids, count:ids.length};
}
function scheduleGroup(db, user, id, p) {
  const group = lookup(db.groups, p.groupId, 'Group');
  allowed(user, ['teacher','headteacher']);
  schoolScope(db,user,group.schoolId);
  need(user.role === 'headteacher' || group.teacherId === user.id, 'This group belongs to another teacher.', 403);
  const members = p.learnerIds ?? group.learnerIds;
  need(Array.isArray(members) && members.every(key => group.learnerIds.includes(key)), 'Choose current group members.');
  return batch(db,[...new Set(members)],(draft, learnerId, index) => {
    const assessment = draft.assessments.filter(a => a.learnerId === learnerId && a.competency === group.competency)
      .reverse().sort((a,b) => b.date.localeCompare(a.date))[0];
    need(assessment?.confirmed, 'Each learner needs a current, confirmed gap.');
    return schedule(draft, user, id + '-' + (index+1), {...p,learnerId,assessmentId:assessment.id});
  });
}
function finish(db, user, id, p, missed) {
  const cycle = lookup(db.cycles,p.cycleId,'Intervention');
  classroom(db,user,cycle.learnerId);
  need(cycle.status === 'scheduled', 'Only a scheduled intervention can be recorded.', 409);
  const assessment = lookup(db.assessments,cycle.assessmentId,'Assessment');
  const date = dateValue(p.date ?? localDate(), {pastOnly:true, after:assessment.date});
  need(date >= cycle.scheduledDate, 'Session date cannot precede the scheduled date.',422);
  if (missed) {
    const reason = field(p.reason,'Missed session reason');
    Object.assign(cycle,{status:'missed',missedDate:date,reason,barrier:reason,barrierReview:true,recordedBy:user.id});
  } else {
    const evidence = field(p.evidence,'Completion evidence');
    Object.assign(cycle,{status:'completed',completedDate:date,reassessDue:addDays(date,14),evidence,recordedBy:user.id});
  }
  return {id:cycle.id};
}
function reassess(db, user, id, p) {
  const cycle = lookup(db.cycles,p.cycleId,'Intervention');
  classroom(db,user,cycle.learnerId);
  need(cycle.status === 'completed', 'Complete the intervention before reassessing.',409);
  const assessment = assess(db,user,id,{...p,learnerId:cycle.learnerId,competency:cycle.competency,source:'equivalent-task'},cycle);
  if (assessment.level === null) {
    (cycle.reassessmentAttempts ??= []).push(id);
    return {...assessment,eligible:false,incomplete:true};
  }
  Object.assign(cycle,{status:'reassessed',reassessmentId:id,reassessedDate:p.date ?? localDate(),remainingGap:assessment.flagged});
  const eligible = eligibleForEscalation(db,cycle.learnerId,cycle.competency);
  cycle.escalationRecommended = eligible;
  return {...assessment,eligible};
}
function recordAttendance(db,user,id,p) {
  const learner = classroom(db,user,p.learnerId);
  const date = dateValue(p.date ?? localDate(),{pastOnly:true});
  need(['present','absent'].includes(p.status),'Choose an attendance status.');
  const existing = db.attendance.find(a => a.learnerId === learner.id && a.date === date);
  const row = {id:existing?.id ?? id,learnerId:learner.id,schoolId:learner.schoolId,date,status:p.status,barrier:String(p.barrier || '').trim().slice(0,600),recordedBy:user.id};
  if (existing) Object.assign(existing,row);
  else insert(db.attendance,row);
  return {id:row.id};
}
function requestSupport(db,user,id,p) {
  allowed(user,['teacher','headteacher','mentor','block','admin']);
  const school = schoolScope(db,user,p.schoolId);
  need(categories.includes(p.category),'Choose a support category.');
  const title = field(p.title,'Request title',140);
  const evidence = field(p.evidence,'Request evidence');
  let learnerId = null, competency = null;
  if (p.learnerId) {
    allowed(user,['headteacher']);
    const learner = classroom(db,user,p.learnerId);
    competency = knownCompetency(db,p.competency);
    need(learner.schoolId === school.id && p.category === 'mentoring' && eligibleForEscalation(db,learner.id,competency),
      'A learner-linked mentor request requires two unsuccessful completed cycles.');
    need(!db.requests.some(r => r.learnerId === learner.id && r.competency === competency &&
      !['verified','declined'].includes(r.status)), 'A mentor request for this gap is already open.',409);
    learnerId = learner.id;
  }
  const today = localDate();
  const deadline = dateValue(p.deadline ?? addDays(today,14), {after:today});
  const recommendation = field(p.recommendation || title,'Recommendation');
  insert(db.requests,{id,schoolId:school.id,category:p.category,title,evidence,learnerId,competency,
    reportingPeriod:today.slice(0,7),owner:null,createdBy:user.id,createdDate:today,deadline,status:'requested',recommendation,
    completedDate:null,verifiedDate:null,outcome:null,history:[{status:'requested',date:today,actor:user.id,evidence}]});
  return {id};
}
function advance(db,user,id,p) {
  const request = lookup(db.requests,p.requestId,'Request');
  const school = schoolScope(db,user,request.schoolId);
  const status = p.status;
  const transitions = {
    requested:['assigned','blocked','declined'],assigned:['in_progress','blocked','declined'],
    in_progress:['completed','blocked','declined'],completed:['verified'],blocked:['assigned','declined'],declined:[],verified:[]
  };
  if (status === 'verified') allowed(user,['headteacher']);
  else allowed(user,['mentor','block','admin']);
  need(transitions[request.status]?.includes(status),'That action is unavailable at the current request stage.',409);
  const today = localDate();
  const evidence = ['completed','verified'].includes(status) ? field(p.evidence,'Action evidence') : String(p.evidence || '').trim().slice(0,600);
  const reason = ['blocked','declined'].includes(status) ? field(p.reason,'Reason') : '';
  if (user.role === 'mentor' && ['in_progress','completed','blocked','declined'].includes(status) && request.owner) {
    need(request.owner === user.id,'This action is assigned to another owner.',403);
  }
  if (['in_progress','completed'].includes(status)) need(request.owner === user.id, 'Switch to the assigned owner to record this action.',403);
  const change = {status};
  if (status === 'assigned') {
    const owner = field(p.owner,'Assigned owner',100);
    need(owner === 'mentor-' + school.clusterId || owner === 'block', 'Choose the assigned cluster mentor or block office.');
    Object.assign(change,{owner,deadline:dateValue(p.deadline ?? request.deadline,{after:request.createdDate})});
  }
  if (status === 'completed') Object.assign(change,{completedDate:today,outcome:field(p.outcome || evidence,'Outcome')});
  if (status === 'verified') Object.assign(change,{verifiedDate:today,verifiedBy:user.id,verificationEvidence:evidence});
  if (reason) change.reason = reason;
  Object.assign(request,change);
  (request.history ??= []).push({status,date:today,actor:user.id,owner:request.owner,evidence,reason});
  return {id:request.id,status};
}
function saveLearner(db,user,id,p) {
  allowed(user,['teacher','headteacher']);
  const school = schoolScope(db,user,p.schoolId);
  const name = field(p.name,'Synthetic learner name',80);
  const language = p.language || 'bn';
  need(['bn','en','Bengali','English'].includes(language),'Choose English or Bengali.');
  if (p.learnerId) {
    const learner = classroom(db,user,p.learnerId);
    need(learner.schoolId === school.id,'Learner belongs to another school.');
    const identity = db.identities.find(x => x.learnerId === learner.id);
    if (identity) identity.name = name;
    else db.identities.push({learnerId:learner.id,name});
    learner.language = language;
    return {id:learner.id};
  }
  insert(db.learners,{id,schoolId:school.id,teacherId:user.role === 'teacher' ? user.id : 'teacher-'+school.id,grade:3,language});
  db.identities.push({learnerId:id,name});
  return {id};
}
function saveSchool(db,user,id,p) {
  allowed(user,['admin']);
  const name = field(p.name,'School name',100);
  const clusterId = field(p.clusterId,'Cluster',40);
  need(db.schools.some(s => s.clusterId === clusterId),'Choose an existing pilot cluster.');
  if (p.schoolId) {
    const school = lookup(db.schools,p.schoolId,'School');
    need(clusterId === school.clusterId || !db.requests.some(r => r.schoolId === school.id && !['declined','verified'].includes(r.status)), 'Resolve open support requests before transferring this school.',409);
    Object.assign(school,{name,clusterId});
    return {id:school.id};
  }
  const sibling = db.schools.find(s => s.clusterId === clusterId);
  insert(db.schools,{id,name,clusterId,code:'DEMO-'+id,cluster:sibling?.cluster || clusterId,
    district:sibling?.district || '',state:'West Bengal',category:'Rural government primary',synthetic:true});
  return {id};
}
function recordLoggingTime(db,user,id,p) {
  allowed(user,['teacher']);
  schoolScope(db,user,user.schoolId);
  need((p.teacherId == null || p.teacherId === user.id) && (p.schoolId == null || p.schoolId === user.schoolId),
    'Record time for your own classroom only.',403);
  const date = dateValue(p.date, {pastOnly:true});
  need(typeof p.minutes === 'number' && Number.isInteger(p.minutes) && p.minutes >= 0 && p.minutes <= 1440,
    'Enter whole minutes between 0 and 1440.');
  const logging = db.logging ??= [];
  const existing = logging.find(r => r.teacherId === user.id && r.date === date);
  const row = {id:existing?.id ?? id, date, teacherId:user.id, schoolId:user.schoolId, seconds:p.minutes*60, source:'teacher-self-report'};
  if (existing) Object.assign(existing,row);
  else insert(logging,row);
  return {id:row.id, date, minutes:p.minutes};
}

export function applyEvent(db,user,event) {
  need(user && roles.includes(user.role),'Sign in to a pilot account.',403);
  const id = field(event?.id,'Event ID',120);
  need(/^[A-Za-z0-9_-]+$/.test(id),'Event ID must contain letters, digits, underscores or hyphens.');
  const p = event.payload;
  need(p && typeof p === 'object' && !Array.isArray(p),'Supply the action fields.');
  switch (event.type) {
    case 'assess': return assess(db,user,id,p);
    case 'confirm': return confirm(db,user,id,p);
    case 'group': return saveGroup(db,user,id,p);
    case 'schedule': return schedule(db,user,id,p);
    case 'groupSchedule': return scheduleGroup(db,user,id,p);
    case 'complete': return finish(db,user,id,p,false);
    case 'miss': return finish(db,user,id,p,true);
    case 'reassess': return reassess(db,user,id,p);
    case 'attendance': return recordAttendance(db,user,id,p);
    case 'logTime': return recordLoggingTime(db,user,id,p);
    case 'request': return requestSupport(db,user,id,p);
    case 'advance': return advance(db,user,id,p);
    case 'learner': return saveLearner(db,user,id,p);
    case 'school': return saveSchool(db,user,id,p);
    case 'import': return batch(db,p.rows,(draft,row,i) => assess(draft,user,id+'-'+(i+1),{...row,source:row.source || 'register-import'}));
    case 'rosterImport': return batch(db,p.rows,(draft,row,i) => saveLearner(draft,user,id+'-'+(i+1),row));
    default: fail('Unknown action.');
  }
}
