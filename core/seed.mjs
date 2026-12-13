import { activities, competencies } from './catalog.mjs';
import { addSchoolDays, localDate } from './workflow.mjs';

export function isoDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function shiftDay(date, days) {
  const stamp = new Date(date + 'T12:00:00Z');
  stamp.setUTCDate(stamp.getUTCDate() + days);
  return isoDay(stamp);
}

const villages = ['Shantipur', 'Belpukur', 'Haripur', 'Kashipur', 'Gopalpur', 'Chandipur', 'Palashpur', 'Narayanpur', 'Banshberia', 'Gouripur'];
const firstNames = ['Mili', 'Arko', 'Tuli', 'Riya', 'Pritam', 'Diya', 'Sayan', 'Ira', 'Moumita', 'Rohan', 'Mahi', 'Tanmay', 'Maya', 'Bihan', 'Ishani', 'Anik', 'Rini', 'Soham', 'Tisha', 'Aritra', 'Neha', 'Kunal', 'Puja', 'Kabir', 'Jiya', 'Sourav', 'Rupa', 'Nayan', 'Tara', 'Ritwik'];
const surnames = ['Das', 'Mondal', 'Pal', 'Bera', 'Roy', 'Ghosh', 'Saha', 'Dey', 'Mitra', 'Sen'];
const teacherNames = ['Ananya Pal', 'Tamal Sen', 'Rita Dey', 'Shreya Roy', 'Bikash Bera', 'Soma Das', 'Nirmal Saha', 'Kakoli Ghosh', 'Dipak Mitra', 'Mitali Mondal'];
const headNames = ['Pritha Sen', 'Manas Pal', 'Aloka Roy', 'Suman Dey', 'Mira Bera', 'Prabir Das', 'Keya Saha', 'Piyali Ghosh', 'Animesh Mitra', 'Bimal Mondal'];
const pad = (number, n = 2) => String(number).padStart(n, '0');
const yes = ['yes', 'yes', 'yes'], partial = ['yes', 'no', 'no'], emerging = ['no', 'no', 'no'];


export function staffRoster() {
  const users = villages.flatMap((_, i) => {
    const schoolId = 's' + pad(i + 1), clusterId = i < 5 ? 'c01' : 'c02';
    return [
      { id: 'teacher-' + schoolId, role: 'teacher', name: teacherNames[i], schoolId, clusterId },
      { id: 'headteacher-' + schoolId, role: 'headteacher', name: headNames[i], schoolId, clusterId }
    ];
  });
  users.push({ id: 'mentor-c01', role: 'mentor', name: 'Ipsita Dhar', schoolId: null, clusterId: 'c01' },
    { id: 'mentor-c02', role: 'mentor', name: 'Partho De', schoolId: null, clusterId: 'c02' },
    { id: 'block', role: 'block', name: 'Debolina Sen', schoolId: null, clusterId: null },
    { id: 'admin', role: 'admin', name: 'Pilot administrator', schoolId: null, clusterId: null });

  return users;
}

export function makeSeed(now = new Date()) {
  const today = localDate(+now);
  const pilotStartedDate = shiftDay(today, -77);
  const attendanceDates = [];
  for (let date = shiftDay(today, -1); attendanceDates.length < 5; date = shiftDay(date, -1)) {
    const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
    if (weekday >= 1 && weekday <= 5) attendanceDates.push(date);
  }
  const db = {
    synthetic: true, today, pilotStartedDate, schools: [], learners: [], identities: [], assessments: [], cycles: [],
    requests: [], attendance: [], groups: [], users: staffRoster(), activities: structuredClone(activities),
    competencies: structuredClone(competencies), audit: []
  };

  function assessment(learner, competency, date, probes, confirmed, extra = {}) {
    const absent = probes.includes('absent') || probes.includes('unassessed');
    const level = absent ? null : probes.filter(result => result === 'yes').length;
    const row = { id: 'AS-' + pad(db.assessments.length + 1, 5), learnerId: learner.id,
      schoolId: learner.schoolId, grade: 3, competency, language: 'bn', date, probes: [...probes],
      flagged: !absent && level < 2, confirmed, source: 'synthetic-register', rubric: 'FLN-PILOT-1', level,
      kind: extra.cycleId ? 'reassessment' : 'baseline', teacherId: learner.teacherId,
      explanation: absent ? 'Incomplete diagnostic; no full three-probe score.' : (3 - level) + ' of 3 probes were not yet demonstrated.',
      supportDue: addSchoolDays(date, 7), ...extra };
    db.assessments.push(row);
    return row;
  }

  function addCycle(learner, base, start, stage, index) {
    const activity = activities.find(card => card.competency === base.competency);
    const date = shiftDay(base.date, start);
    const completed = stage === 'reassessed' || stage === 'completed';
    const row = {
      id: 'CY-' + pad(db.cycles.length + 1, 5), schoolId: learner.schoolId,
      learnerId: learner.id, teacherId: learner.teacherId, competency: base.competency,
      assessmentId: base.id, activityId: activity.id, scheduledDate: date, status: stage,
      owner: learner.teacherId, reassessDue: completed ? shiftDay(date, 14) : null, missedDate: stage === 'missed' ? date : null,
      createdDate: base.date, barrierReview: stage === 'missed',
      completedDate: completed ? date : null, reassessmentId: null, remainingGap: null,
      evidence: completed ? 'Small-group practice observed and recorded in the synthetic class register.' : '',
      barrier: stage === 'missed' ? 'Absent from the scheduled session' : ''
    };
    db.cycles.push(row);
    if (stage === 'reassessed') {
      const improved = index % 5 !== 0;
      const next = assessment(learner, base.competency, shiftDay(date, index % 7 === 0 ? 16 : 7), improved ? yes : partial, !improved, { cycleId: row.id });
      row.reassessmentId = next.id;
      row.reassessedDate = next.date;
      row.escalationRecommended = !improved && Boolean(base.cycleId);
      row.remainingGap = next.flagged;
      return next;
    }
    return null;
  }

  for (let s = 0; s < villages.length; s++) {
    const schoolId = 's' + pad(s + 1);
    const clusterId = s < 5 ? 'c01' : 'c02';
    const teacherId = 'teacher-' + schoolId;
    db.schools.push({ id: schoolId, code: 'DEMO-WB-' + pad(s + 1, 3),
      name: villages[s] + ' Primary School', clusterId, cluster: s < 5 ? 'River cluster' : 'Field cluster',
      district: 'Nadia', state: 'West Bengal', category: 'Rural government primary', synthetic: true });
    for (let j = 0; j < 30; j++) {
      const learner = { id: 'l' + pad(s * 30 + j + 1, 3), schoolId, teacherId, grade: 3, language: 'bn' };
      db.learners.push(learner);
      db.identities.push({ learnerId: learner.id, name: firstNames[(j + s * 3) % 30] + ' ' + surnames[(j + s) % 10] });
      for (let d = 1; d <= 5; d++) {
        const absent = (s + j + d) % 17 === 0 || (j % 12 === 4 && d < 4);
        db.attendance.push({ id: 'AT-' + learner.id + '-' + d, learnerId: learner.id, schoolId,
          date: attendanceDates[d - 1], status: absent ? 'absent' : 'present', barrier: absent && j % 12 === 4 ? 'Travel disruption reported' : '' });
      }
      if (j === 0 || j === 29) continue;
      for (const [k, competency] of ['READ-TEXT', 'NUM-SUB'].entries()) {
        const index = (j + s * 7 + k * 9) % 28;
        const date = shiftDay(today, -47 + index % 7);
        const missing = index >= 26;
        const flagged = index <= (k === 0 ? [19, 16, 20, 18, 15, 20, 17, 19, 14, 18][s] : 12);
        const probes = missing ? Array(3).fill(index === 26 ? 'absent' : 'unassessed')
          : flagged ? (index % 6 === 0 ? emerging : partial) : yes;
        const base = assessment(learner, competency, date, probes, flagged ? index !== 12 ? true : null : false);
        if (!flagged || index === 12 || (k === 0 && index >= 14)) continue;
        if (index === 10) {
          addCycle(learner, base, 4, 'missed', index);
          addCycle(learner, base, 11, 'missed', index);
          continue;
        }
        if (index === 11) {
          addCycle(learner, base, k === 0 ? 38 : 45, 'scheduled', index);
          continue;
        }
        const next = addCycle(learner, base, index === 9 ? 14 : 3 + index % 4, index === 8 ? 'completed' : 'reassessed', index);
        if (next && next.flagged && index === 0) addCycle(learner, next, 4, 'reassessed', index);
      }
      if (j % 3 === 0) assessment(learner, j % 2 ? 'READ-WORD' : 'NUM-PLACE', shiftDay(today, -3), j % 9 === 0 ? partial : yes, j % 9 === 0 ? null : false);
    }
  }

  // Two existing classmates make the judge's first saved group immediately useful.
  for (const learner of db.learners.filter(l => ['l002', 'l003'].includes(l.id))) {
    assessment(learner, 'READ-WORD', shiftDay(today, learner.id === 'l002' ? -19 : -17), partial, true);
  }
  for (const school of db.schools) {
    const candidates = db.assessments.filter(a => a.schoolId === school.id && a.competency === 'READ-TEXT' &&
      a.confirmed === true && !db.cycles.some(c => c.schoolId === school.id && c.assessmentId === a.id) && a.kind === 'baseline');
    db.groups.push({ id: 'G-' + school.id, name: 'Story circle', competency: 'READ-TEXT', schoolId: school.id,
      teacherId: 'teacher-' + school.id, learnerIds: candidates.slice(0, 4).map(a => a.learnerId) });
  }

  const statuses = ['requested', 'assigned', 'in_progress', 'completed', 'verified', 'verified', 'blocked', 'declined'];
  const cases = [
    ['materials', 'Reprint Bengali story strips', 'Classroom stock register records fewer story strips than group sets.'],
    ['mentoring', 'Schedule a guided reading visit', 'The headteacher reviewed the synthetic cycle register and requested a demonstration.'],
    ['training', 'Plan a subtraction teaching circle', 'Teachers requested a demonstration of regrouping with locally available counters.'],
    ['materials', 'Replace missing number cards', 'The school inventory notes incomplete sets for scheduled numeracy sessions.'],
    ['attendance', 'Review travel barriers', 'Several sessions were missed during local transport disruptions.']
  ];
  for (let i = 0; i < 30; i++) {
    const school = db.schools[i % 10];
    const status = statuses[(i + Math.floor(i / 10)) % statuses.length];
    const [category, title, evidence] = cases[(i + Math.floor(i / 10)) % cases.length];
    const opened = shiftDay(today, -(i % 8 === 0 ? 18 : 4 + i % 23));
    const deadline = shiftDay(opened, 14);
    const owner = 'mentor-' + school.clusterId;
    const route = ['requested', 'assigned', 'in_progress', 'completed', 'verified'];
    const steps = route.includes(status) ? route.slice(0, route.indexOf(status) + 1) : ['requested', 'assigned', status];
    const completionDays = i % 3 === 0 ? 16 : 7;
    const days = [0, 1, 2, completionDays, completionDays + 1];
    const dated = distance => shiftDay(opened, Math.min(distance, Math.floor((Date.parse(today) - Date.parse(opened)) / 86400000)));
    const history = steps.map((step, ix) => ({
      status: step, date: dated(days[ix]), actor: step === 'requested' || step === 'verified' ? 'headteacher-' + school.id : owner,
      note: step === 'requested' ? evidence : step === 'verified' ? 'Headteacher checked the dated register entry.' : step === 'completed' ? 'Completion entry recorded in the school support register.' : step === 'blocked' ? 'Awaiting delivery confirmation.' : step === 'declined' ? 'Existing stock allocated for the next session.' : 'Responsibility confirmed.'
    }));
    for (const h of history) h.evidence = h.note;
    db.requests.push({ id: 'SS-' + pad(i + 1, 4), schoolId: school.id, category, title,
      reportingPeriod: opened.slice(0, 7), evidence, recommendation: title, owner: status === 'requested' ? null : owner,
      createdDate: opened, deadline, status, completedDate: history.find(e => e.status === 'completed')?.date || null,
      verifiedDate: history.find(e => e.status === 'verified')?.date || null,
      outcome: history.find(e => e.status === 'completed')?.note || '', history });
  }
  return db;
}
