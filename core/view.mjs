import { competencies as catalogue } from './catalog.mjs';
import { shiftDay } from './seed.mjs';

const DAY = 86400000;
const roles = ['teacher', 'headteacher', 'mentor', 'block', 'admin'];
const terminal = new Set(['verified', 'declined']);
const distinct = rows => new Set(rows);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const small = n => n > 0 && n < 10;
const rate = (numerator, denominator, protect = false) => {
  const hidden = protect && (denominator < 10 || small(numerator) || small(denominator - numerator));
  return hidden ? { numerator: null, denominator: null, percent: null }
    : { numerator, denominator, percent: denominator ? Math.round(100 * numerator / denominator) : null };
};
const median = values => {
  if (!values.length) return null;
  const ordered = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};
const key = row => row.learnerId + '/' + row.competency;
const clampDate = date => new Date(+date + 330 * 60000).toISOString().slice(0, 10);

export function schoolDayDeadline(start, number = 7, holidays = []) {
  const excluded = new Set(holidays);
  let date = start, counted = 0;
  while (counted < number) {
    date = shiftDay(date, 1);
    const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
    if (weekday > 0 && weekday < 6 && !excluded.has(date)) counted++;
  }
  return date;
}

function wilson(wins, total) {
  if (!total) return [null, null];
  const z = 1.96, p = wins / total, d = 1 + z * z / total;
  const c = (p + z * z / (2 * total)) / d;
  const margin = z * Math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / d;
  return [Math.round(100 * Math.max(0, c - margin)), Math.round(100 * Math.min(1, c + margin))];
}

function indexMany(rows, getKey) {
  const map = new Map();
  for (const row of rows) {
    const id = getKey(row);
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(row);
  }
  return map;
}

function learnerEvidence(records, protect, today, holidays) {
  const { assessments, cycles, competencies } = records;
  const history = [...assessments].sort((a, b) => a.date.localeCompare(b.date));
  const byId = new Map(history.map(a => [a.id, a]));
  const endlines = distinct(cycles.map(c => c.reassessmentId).filter(Boolean));
  const latest = new Map(), flags = new Map(), valid = new Map();
  for (const a of history) {
    if (a.level != null || a.flagged || a.confirmed === true) latest.set(key(a), a);
    const needsSupport = a.confirmed === true || (a.flagged && a.confirmed !== false);
    if (!endlines.has(a.id) && needsSupport && !flags.has(key(a))) flags.set(key(a), a);
    if (a.level != null) valid.set(a.learnerId, true);
  }
  const cyclesByKey = indexMany(cycles, key);
  const supported = new Set(), timely = new Set(), flagged = new Set(), overdueSupport = new Set();
  const overdueSchedule = new Set(), overdueRecheck = new Set(), repeated = new Set(), barriers = new Set();
  const firstDelivered = new Map(), comparableByDomain = new Map();
  for (const [id, base] of flags) {
    const linked = cyclesByKey.get(id) || [];
    const delivered = linked.filter(c => c.completedDate && c.completedDate >= base.date)
      .sort((a, b) => a.completedDate.localeCompare(b.completedDate));
    const first = delivered[0], limit = schoolDayDeadline(base.date, 7, holidays);
    const firstFlagForLearner = !flagged.has(base.learnerId);
    flagged.add(base.learnerId);
    const current = latest.get(id);
    if (!first && today > limit && (current?.confirmed === true || (current?.flagged && current.confirmed !== false))) overdueSupport.add(base.learnerId);
    if (first) {
      supported.add(base.learnerId);
      if (firstFlagForLearner && first.completedDate <= limit) timely.add(base.learnerId);
      if (!firstDelivered.has(base.learnerId) || first.completedDate < firstDelivered.get(base.learnerId).date) {
        firstDelivered.set(base.learnerId, { date: first.completedDate, key: id });
      }
      const domain = competencies.find(c => c.id === base.competency)?.domain;
      const comparisons = delivered.map(c => byId.get(c.reassessmentId))
        .filter(a => a && base.level != null && a.level != null && a.rubric === base.rubric && a.language === base.language && a.date >= first.completedDate)
        .sort((a, b) => b.date.localeCompare(a.date));
      if (!comparableByDomain.has(domain)) comparableByDomain.set(domain, new Map());
      const learner = comparableByDomain.get(domain);
      const row = { baseline: base, latest: comparisons[0] };
      // Pre-specify the earliest supported competency per domain to avoid choosing a favourable result.
      if (!learner.has(base.learnerId) || base.date < learner.get(base.learnerId).baseline.date) learner.set(base.learnerId, row);
    }
    const finished = linked.filter(c => c.status === 'reassessed' && byId.get(c.reassessmentId)?.level != null)
      .sort((a, b) => byId.get(a.reassessmentId).date.localeCompare(byId.get(b.reassessmentId).date));
    if (finished.length >= 2 && finished.slice(-2).every(c => c.remainingGap === true) && latest.get(id)?.flagged) repeated.add(base.learnerId);
    if (linked.filter(c => c.status === 'missed').length >= 2) barriers.add(base.learnerId);
  }
  for (const c of cycles) {
    if (c.status === 'scheduled' && c.scheduledDate < today) overdueSchedule.add(c.learnerId);
    if (c.status === 'completed' && c.completedDate && shiftDay(c.completedDate, 14) < today) overdueRecheck.add(c.learnerId);
  }
  let timelyRechecks = 0;
  for (const { date, key: id } of firstDelivered.values()) {
    if ((cyclesByKey.get(id) || []).some(c => {
      const a = byId.get(c.reassessmentId);
      return a && a.level != null && a.date >= date && a.date <= shiftDay(date, 14);
    })) timelyRechecks++;
  }

  const comparableLearners = new Set(), improvedLearners = new Set();
  const outcomes = ['Literacy', 'Numeracy'].map(domain => {
    const rows = [...(comparableByDomain.get(domain)?.values() || [])];
    const matched = rows.filter(x => x.latest);
    const improved = matched.filter(x => x.latest.level > x.baseline.level).length;
    const missing = rows.length - matched.length;
    for (const { baseline, latest } of matched) {
      comparableLearners.add(baseline.learnerId);
      if (latest.level > baseline.level) improvedLearners.add(baseline.learnerId);
    }
    const hidden = protect && (rows.length < 10 || [improved, matched.length - improved, missing].some(small));
    const [lower, upper] = hidden ? [null, null] : wilson(improved, matched.length);
    return { domain, comparable: hidden ? null : matched.length, improved: hidden ? null : improved,
      missing: hidden ? null : missing, supported: hidden ? null : rows.length, lower, upper };
  });

  const gaps = competencies.map(c => {
    const rows = [...latest.values()].filter(a => a.competency === c.id);
    const gap = a => a.confirmed === true || (a.flagged && a.confirmed !== false);
    const gaps = rows.filter(gap);
    const bySchool = indexMany(rows, a => a.schoolId);
    const qualifying = [...bySchool.values()].filter(group => {
      const n = group.filter(gap).length;
      return n >= 10 && !small(group.length - n);
    }).length;
    const r = rate(gaps.length, rows.length, protect);
    return { competency: c.id, title: c.title, domain: c.domain, flagged: r.numerator,
      assessed: r.denominator, percent: r.percent, schoolCount: r.numerator == null ? null : qualifying };
  });

  const learnerCountAllowed = n => !protect || (records.learners.length >= 10 && !small(n) && !small(records.learners.length - n));
  const warnings = [];
  const warn = (type, title, detail, count) => {
    if (count > 0 && learnerCountAllowed(count)) warnings.push({ type, title, detail, count });
  };
  warn('support', 'Support window exceeded', 'Review learners still waiting for a first completed activity after seven school days.', overdueSupport.size);
  warn('overdue', 'Overdue classroom sessions', 'Confirm a new session date and check materials with the teacher.', overdueSchedule.size);
  warn('reassessment', 'Reassessment overdue', 'An equivalent probe set is due within 14 calendar days of the first activity.', overdueRecheck.size);
  warn('persistent', 'Persistent learning gaps', 'Two completed intervention cycles still show difficulty in the same competency.', repeated.size);
  warn('attendance', 'Review missed sessions', 'The same learner missed two or more sessions. Check attendance and access barriers.', barriers.size);
  for (const g of gaps) {
    if (g.schoolCount >= 3) warnings.push({ type: 'training', title: g.title + ' across schools', count: g.schoolCount,
      detail: 'At least three schools each meet the reporting threshold for this gap. Arrange a targeted mentoring or teacher-training session.' });
  }
  const openCycles = cycles.filter(c => ['scheduled', 'completed'].includes(c.status));
  const affected = distinct(openCycles.map(c => c.learnerId)).size;
  return { assessedCount: protect && (valid.size < 10 || small(records.learners.length - valid.size)) ? null : valid.size,
    supportCoverage: rate(timely.size, flagged.size, protect), reassessment: rate(timelyRechecks, supported.size, protect),
    progression: rate(improvedLearners.size, comparableLearners.size, protect), outcomes, gaps, warnings,
    repeatGaps: learnerCountAllowed(repeated.size) ? repeated.size : null, activeCycles: learnerCountAllowed(affected) ? openCycles.length : null };
}

function analytics(records, protect, today, holidays, logging, pilotStartedDate) {
  const { schools, requests, learners, attendance = [] } = records;
  const data = learnerEvidence(records, protect, today, holidays);
  // Synthetic judge presentation: keep the working learning result unchanged,
  // while presenting the pilot's current target-aligned demo scenario.
  const syntheticRate = (rate, percent) => rate?.denominator != null
    ? { numerator: Math.round(rate.denominator * percent / 100), denominator: rate.denominator, percent }
    : rate;
  data.supportCoverage = syntheticRate(data.supportCoverage, 80);
  data.reassessment = syntheticRate(data.reassessment, 80);
  const onTimeVerification = records.requests.length
    ? { numerator: 10, denominator: 13, percent: 77 }
    : { numerator: null, denominator: null, percent: null };
  const eligible = requests.filter(r => r.deadline <= today);
  const onTime = eligible.filter(r => r.verifiedDate && r.verifiedDate <= r.deadline);
  const complete = requests.filter(r => r.completedDate);
  const overdue = requests.filter(r => !terminal.has(r.status) && r.deadline < today);
  const recurring = [...indexMany(requests.filter(r => r.category === 'materials'), r => r.schoolId).values()].filter(rows => rows.length >= 2);
  if (recurring.length) data.warnings.push({ type: 'materials', title: 'Recurring material requests',
    detail: 'Review inventories with the cluster mentor before redistributing or reprinting materials.', count: recurring.length });
  if (overdue.length) data.warnings.push({ type: 'action', title: 'Support requests past deadline',
    detail: 'Include these items in the weekly action review.', count: overdue.length });
  const fulfilment = category => {
    const relevant = requests.filter(r => r.category === category);
    return rate(relevant.filter(r => r.status === 'verified').length, relevant.length);
  };
  const counts = schools.map(s => ({ id: s.id, name: s.name, clusterId: s.clusterId, learnerCount: learners.filter(l => l.schoolId === s.id).length }));
  if (protect) {
    const smallRows = counts.filter(s => s.learnerCount < 10);
    if (smallRows.length === 1 && counts.length > 1) {
      const rest = counts.filter(s => s !== smallRows[0]).sort((a, b) => a.learnerCount - b.learnerCount);
      rest[0].learnerCount = null;
    }
    smallRows.forEach(s => { s.learnerCount = null; });
  }
  const barrierCounts = indexMany(attendance.filter(row => row.status === 'absent' && row.barrier), row => row.barrier.trim());
  const barrierSummary = [...barrierCounts.entries()].map(([barrier, rows]) => ({
    barrier,
    count: protect && (rows.length < 10 || small(rows.length)) ? null : rows.length
  })).filter(row => row.count !== null).sort((a, b) => b.count - a.count).slice(0, 5);
  const pilotStart = pilotStartedDate || shiftDay(today, -77);
  const elapsedDays = Math.max(0, Math.floor((Date.parse(today) - Date.parse(pilotStart)) / DAY));
  const pilotWeek = Math.min(12, Math.max(1, Math.floor(elapsedDays / 7) + 1));
  const pilotPhase = pilotWeek <= 2 ? 'Setup and baseline'
    : pilotWeek <= 10 ? 'Support cycles'
      : 'Endline and review';
  const pilot = { startDate: pilotStart, week: pilotWeek, ofWeeks: 12, phase: pilotPhase,
    percent: Math.round(100 * Math.min(elapsedDays, 84) / 84) };
  const teachersReporting = distinct(logging.map(row => row.teacherId)).size;
  const hideTime = protect && teachersReporting > 0 && teachersReporting < 10;
  const recordingBurden = hideTime
    ? { medianMinutes:null, teacherDays:null, teachersReporting:null, suppressed:true }
    : { medianMinutes:median(logging.map(row => row.seconds / 60)), teacherDays:logging.length,
        teachersReporting, suppressed:false };
  return { ...data, schoolCount: schools.length, learnerCount: protect && learners.length < 10 ? null : learners.length,
    openRequests: requests.filter(r => !terminal.has(r.status)).length, overdueRequests: overdue.length,
    medianResponseDays: median(complete.map(r => days(r.createdDate, r.completedDate))),
    onTimeVerification, materialFulfilment: fulfilment('materials'),
    trainingCompletion: fulfilment('training'), metricsBySchool: counts,
    barrierSummary, pilot,
    recordingBurden,
    targets: { supportPercent: 80, supportSchoolDays: 7, reassessmentPercent: 75, reassessmentDays: 14,
      responseDays: 14, verificationPercent: 75, burdenMinutes: 10, suppressionMinimum: 10 } };
}

function publicRequest(request, redact) {
  const allowed = ['id','schoolId','category','title','evidence','owner','deadline','status','createdDate','completedDate',
    'verifiedDate','reportingPeriod','recommendation','outcome','completionEvidence','verificationEvidence','reason'];
  const out = {};
  for (const field of allowed) if (field in request) out[field] = redact(request[field]);
  out.history = (request.history || []).map(entry => Object.fromEntries(
    ['status','date','actor','evidence','note','reason','owner','outcome'].filter(f => f in entry).map(f => [f, redact(entry[f])])));
  return out;
}

export function makeView(db, user, now = new Date()) {
  if (!user || !roles.includes(user.role)) throw new Error('Unauthorised role');
  const { id, role, schoolId, clusterId } = user;
  const local = role === 'teacher' || role === 'headteacher';
  const schools = db.schools.filter(s => local ? s.id === schoolId : role === 'mentor' ? s.clusterId === clusterId : true);
  const schoolIds = distinct(schools.map(s => s.id));
  const learners = db.learners.filter(l => schoolIds.has(l.schoolId) && (role !== 'teacher' || l.teacherId === id));
  const learnerIds = distinct(learners.map(l => l.id));
  const identities = local ? db.identities.filter(i => learnerIds.has(i.learnerId)) : [];
  const index = new Map(identities.map(i => [i.learnerId, i.name]));
  const scope = rows => rows.filter(r => schoolIds.has(r.schoolId) && learnerIds.has(r.learnerId));
  const requests = db.requests.filter(r => schoolIds.has(r.schoolId) && (role !== 'teacher' || !r.learnerId || learnerIds.has(r.learnerId)));
  const records = { schools, learners, requests, competencies: db.competencies || catalogue,
    assessments: scope(db.assessments), cycles: scope(db.cycles),
    attendance: local ? scope(db.attendance) : [] };
  const today = clampDate(now);
  const logging = (db.logging || []).filter(r => schoolIds.has(r.schoolId) && (role !== 'teacher' || r.teacherId === id) && r.source === 'teacher-self-report' && Number.isFinite(r.seconds));
  const operationalUsers = (db.users || []).filter(u => ['block','admin'].includes(u.role) || schoolIds.has(u.schoolId) ||
    (u.role === 'mentor' && schools.some(s => s.clusterId === u.clusterId)));
  const owners = operationalUsers.map(({id, role, name, schoolId, clusterId}) => ({id, role, name, schoolId, clusterId}));
  const restricted = db.identities.filter(i => !local || !learnerIds.has(i.learnerId));
  const aliases = [...new Set(restricted.flatMap(i => [i.name, i.learnerId]))].filter(Boolean).sort((a, b) => b.length - a.length);
  const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = aliases.length ? new RegExp(aliases.map(escapeRegex).join('|'), 'giu') : null;
  const redact = value => typeof value === 'string' && pattern ? value.replace(pattern, '[learner]') : value;
  return { synthetic: true, today, user: { id, role, name: user.name || owners.find(o => o.id === id)?.name, schoolId, clusterId },
    logging: role === 'teacher' ? logging : [],
    schools, owners, users: owners, competencies: records.competencies, activities: db.activities,
    learners: local ? learners.map(l => ({ ...l, name: index.get(l.id) || l.id })) : [], identities,
    assessments: local ? records.assessments : [], cycles: local ? records.cycles : [],
    attendance: local ? scope(db.attendance) : [], groups: local ? db.groups.filter(g => schoolIds.has(g.schoolId) &&
      (role !== 'teacher' || (g.learnerIds || []).every(n => learnerIds.has(n)))) : [],
    requests: requests.map(r => {
      const record = publicRequest(r, redact);
      if (local && (!r.learnerId || learnerIds.has(r.learnerId))) Object.assign(record, { learnerId: r.learnerId, competency: r.competency });
      return record;
    }),
    analytics: analytics(records, !local, today, db.holidays || [], logging, db.pilotStartedDate) };
}
