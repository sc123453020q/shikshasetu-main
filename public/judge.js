const runs = new Map();
const busy = new Set();
const memory = new Map();
const schoolId = 's01';
const learnerId = 'l001';
const competency = 'READ-WORD';
const probes = ['yes', 'no', 'no'];

const steps = [
  {
    role: 'teacher', phase: ['Classroom', 'শ্রেণিকক্ষ'],
    title: ['Record a word-reading check', 'শব্দ পড়ার মূল্যায়ন লিখুন'],
    detail: ['A Grade 3 learner reads one of three words independently. Record the three observations in the teaching language.', 'তৃতীয় শ্রেণির এক শিক্ষার্থী তিনটি শব্দের মধ্যে একটি নিজে পড়তে পেরেছে। তিনটি পর্যবেক্ষণ নথিভুক্ত করুন।'],
    cta: ['Submit three observations', 'তিনটি পর্যবেক্ষণ জমা দিন']
  },
  {
    role: 'teacher', phase: ['Classroom', 'শ্রেণিকক্ষ'],
    title: ['Confirm the teaching group', 'শেখানোর দল নিশ্চিত করুন'],
    detail: ['Two probes still need support. Confirm the gap and choose who will practise word reading together.', 'দুটি শব্দে সাহায্য প্রয়োজন। শেখার ঘাটতি নিশ্চিত করে একসঙ্গে অনুশীলনের জন্য দল গড়ুন।'],
    cta: ['Confirm gap and save group', 'ঘাটতি নিশ্চিত করে দল সংরক্ষণ করুন']
  },
  {
    role: 'teacher', phase: ['Classroom', 'শ্রেণিকক্ষ'],
    title: ['Teach a matched activity', 'উপযুক্ত কার্যক্রম করান'],
    detail: ['Schedule the group’s word-reading activity. The case learner attended. Record that learner’s observation; classmates retain their individual attendance and completion records.', 'দলের শব্দ পড়ার কার্যক্রম নির্ধারণ করুন। এই কেসের শিক্ষার্থী উপস্থিত ছিল। তার পর্যবেক্ষণ লিখুন। সহপাঠীদের উপস্থিতি ও সমাপ্তি আলাদা থাকবে।'],
    cta: ['Schedule group and log session', 'দলের সেশন নির্ধারণ করে নথিভুক্ত করুন']
  },
  {
    role: 'teacher', phase: ['Classroom', 'শ্রেণিকক্ষ'],
    title: ['Recheck with equivalent words', 'সমমানের শব্দ দিয়ে আবার যাচাই করুন'],
    detail: ['The learner reads one of three new words. Record the reassessment and confirm the need for one more cycle.', 'শিক্ষার্থী তিনটি নতুন শব্দের একটি পড়েছে। পুনর্মূল্যায়ন লিখে আরেকটি চক্রের প্রয়োজন নিশ্চিত করুন।'],
    cta: ['Record first reassessment', 'প্রথম পুনর্মূল্যায়ন লিখুন']
  },
  {
    role: 'teacher', phase: ['Classroom', 'শ্রেণিকক্ষ'],
    title: ['Record the second cycle', 'দ্বিতীয় চক্র নথিভুক্ত করুন'],
    detail: ['Advance the example through a second completed session and equivalent check. The learner still needs help on two probes.', 'নমুনায় দ্বিতীয় সেশন ও সমমানের মূল্যায়ন হয়েছে। শিক্ষার্থীর এখনও দুটি শব্দে সাহায্য প্রয়োজন।'],
    cta: ['Complete cycle and reassess', 'চক্র শেষ করে পুনর্মূল্যায়ন করুন']
  },
  {
    role: 'headteacher', phase: ['School support', 'বিদ্যালয়ের সহায়তা'],
    title: ['Request a mentor visit', 'পরামর্শদাতার পরিদর্শনের অনুরোধ করুন'],
    detail: ['Two completed cycles show persistent difficulty. Review the evidence, then send the school’s request for mentoring.', 'দুটি সম্পূর্ণ চক্রের পরও অসুবিধা রয়েছে। প্রমাণ দেখে বিদ্যালয় থেকে পরামর্শদাতার সহায়তা চান।'],
    cta: ['Send support request', 'সহায়তার অনুরোধ পাঠান']
  },
  {
    role: 'mentor', phase: ['Cluster action', 'চক্রের পদক্ষেপ'],
    title: ['Deliver the mentoring visit', 'পরামর্শদাতার পরিদর্শন সম্পন্ন করুন'],
    detail: ['Take ownership of the request, start the visit and record what the mentor delivered. Each change is saved to the issue history.', 'অনুরোধের দায়িত্ব নিন, পরিদর্শন শুরু করুন এবং কী সহায়তা দেওয়া হয়েছে তা লিখুন। প্রতিটি পদক্ষেপের ইতিহাস সংরক্ষিত হবে।'],
    cta: ['Assign, start and complete visit', 'দায়িত্ব নিয়ে পরিদর্শন সম্পন্ন করুন']
  },
  {
    role: 'headteacher', phase: ['School verification', 'বিদ্যালয়ের যাচাই'],
    title: ['Verify the administrative action', 'প্রশাসনিক পদক্ষেপ যাচাই করুন'],
    detail: ['Check the mentor’s visit note against the school’s observation. Verification closes the support request. The next classroom check will measure learning.', 'পরামর্শদাতার নোট বিদ্যালয়ের পর্যবেক্ষণের সঙ্গে মিলিয়ে দেখুন। যাচাইয়ে অনুরোধটি বন্ধ হবে। পরবর্তী শ্রেণিকক্ষের মূল্যায়নে শেখার অগ্রগতি মাপা হবে।'],
    cta: ['Verify the visit', 'পরিদর্শন যাচাই করুন']
  }
];

const roleNames = {
  teacher: ['Teacher', 'শিক্ষক'], headteacher: ['Headteacher', 'প্রধান শিক্ষক'],
  mentor: ['Cluster mentor', 'চক্র পরামর্শদাতা']
};

function element(tag, cls, label) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (label != null) node.textContent = label;
  return node;
}

function action(text, fn, cls = 'judge-button') {
  const button = element('button', cls, text);
  button.type = 'button';
  button.onclick = fn;
  return button;
}

function read(key) {
  if (memory.has(key)) return memory.get(key);
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(key)); } catch {}
  const run = saved && saved.version === 1 && Number.isInteger(saved.stage) && saved.stage >= 0 && saved.stage <= steps.length
    ? saved : {version: 1, stage: 0, records: {}, members: [learnerId], activity: 'a01'};
  memory.set(key, run);
  return run;
}

function save(key, run) {
  memory.set(key, run);
  try { sessionStorage.setItem(key, JSON.stringify(run)); } catch {}
}

function localDate(offset = 0) {
  return new Date(Date.now() + 330 * 60000 + offset * 86400000).toISOString().slice(0, 10);
}

export async function advanceJudgeCase(run, note, mutate, persist) {
  // Persist every mutation receipt, so a failed later operation can be retried.
  async function record(label, type, payload) {
    if (run.records[label]) return run.records[label];
    const receipt = await mutate(type, payload);
    const result = receipt?.result || receipt;
    if (!result?.id) throw new Error('A server receipt is required. Reconnect and try again.');
    run.records[label] = result.id;
    persist();
    if (result.queued) throw new Error('Saved on this device. Reconnect and sync before continuing the case.');
    return result.id;
  }
  const ids = run.records;
  const date = localDate();
  switch (run.stage) {
    case 0:
      await record('baseline', 'assess', {learnerId, competency, probes, date: localDate(-12)});
      break;
    case 1:
      await record('confirmation', 'confirm', {assessmentId: ids.baseline, confirmed: true});
      await record('group', 'group', {name: 'Word reading studio', competency, learnerIds: run.members});
      break;
    case 2:
      await record('cycle1', 'groupSchedule', {groupId: ids.group, learnerIds: run.members, activityId: run.activity, scheduledDate: localDate(-10)});
      await record('taught1', 'complete', {cycleId: ids.cycle1, evidence: note, date: localDate(-10)});
      break;
    case 3:
      await record('recheck1', 'reassess', {cycleId: ids.cycle1, probes, date: localDate(-7)});
      await record('confirmed2', 'confirm', {assessmentId: ids.recheck1, confirmed: true});
      break;
    case 4:
      await record('cycle2', 'schedule', {learnerId, groupId: ids.group, assessmentId: ids.recheck1, activityId: run.activity, scheduledDate: localDate(-3)});
      await record('taught2', 'complete', {cycleId: ids.cycle2, evidence: note, date: localDate(-3)});
      await record('recheck2', 'reassess', {cycleId: ids.cycle2, probes, date});
      break;
    case 5:
      await record('issue', 'request', {schoolId, learnerId, competency, category: 'mentoring', title: 'Word-reading mentoring visit', evidence: note});
      break;
    case 6:
      await record('assignment', 'advance', {requestId: ids.issue, status: 'assigned', owner: 'mentor-c01'});
      await record('visit', 'advance', {requestId: ids.issue, status: 'in_progress'});
      await record('completion', 'advance', {requestId: ids.issue, status: 'completed', evidence: note});
      break;
    case 7:
      await record('verification', 'advance', {requestId: ids.issue, status: 'verified', evidence: note});
      break;
  }
  run.stage++;
  persist();
}

const evidence = {
  2: ['Session observation', 'সেশনের পর্যবেক্ষণ', 'Used letter tiles in a small group. The learner blended one word independently.', 'ছোট দলে বর্ণের টালি দিয়ে অনুশীলন হয়েছে। শিক্ষার্থী নিজে একটি শব্দ পড়েছে।'],
  4: ['Second session observation', 'দ্বিতীয় সেশনের পর্যবেক্ষণ', 'Practised blending with a fresh word set. Equivalent word cards still required prompting.', 'নতুন শব্দ দিয়ে অনুশীলন হয়েছে। সমমানের শব্দ পড়তে এখনও সাহায্য লেগেছে।'],
  5: ['Evidence for the mentor', 'পরামর্শদাতার জন্য প্রমাণ', 'Two completed word-reading cycles and two equivalent reassessments show difficulty blending unfamiliar words.', 'দুটি সম্পূর্ণ চক্র এবং দুটি সমমানের পুনর্মূল্যায়নে নতুন শব্দ পড়তে অসুবিধা ধরা পড়েছে।'],
  6: ['Visit evidence', 'পরিদর্শনের প্রমাণ', 'Completed a classroom visit and modelled guided blending. Left a reusable word-card set with the teacher.', 'শ্রেণিকক্ষ পরিদর্শন করে শব্দ জুড়ে পড়ার পদ্ধতি দেখানো হয়েছে। শিক্ষকের কাছে শব্দ-কার্ড রাখা হয়েছে।'],
  7: ['Verification note', 'যাচাইয়ের নোট', 'Reviewed the visit log with the teacher and verified the word-card set in the classroom.', 'শিক্ষকের সঙ্গে পরিদর্শনের নথি মিলিয়ে শ্রেণিকক্ষে শব্দ-কার্ড পাওয়া গেছে।']
};

function addProbes(body, stage, t) {
  const tasks = stage === 0 ? ['জল', 'কলা', 'মাটি'] : stage === 3 ? ['ফল', 'মালা', 'পাখি'] : ['আম', 'নরম', 'কাগজ'];
  const grid = element('div', 'judge-probes');
  tasks.forEach((word, i) => {
    const cell = element('div', 'judge-probe');
    cell.append(element('small', '', t('Word', 'শব্দ') + ' ' + (i + 1)), element('strong', '', word), element('span', i ? 'judge-needs' : 'judge-met', i ? t('Needs support', 'সহায়তা প্রয়োজন') : t('Independent', 'স্বনির্ভর')));
    grid.append(cell);
  });
  body.append(grid);
}

function classroomControls(body, ctx, run, key) {
  const {t, view} = ctx;
  if ([0, 3, 4].includes(run.stage)) addProbes(body, run.stage, t);
  if (run.stage === 1) {
    const panel = element('fieldset', 'judge-members');
    panel.append(element('legend', '', t('Group membership', 'দলের সদস্য')));
    const latest = new Map();
    for (const a of view.assessments.filter(a => a.competency === competency).sort((a,b) => a.date.localeCompare(b.date))) latest.set(a.learnerId,a);
    const eligible = new Set([...latest.values()].filter(a => a.confirmed && a.date <= localDate(-10) && !view.cycles.some(c => c.learnerId === a.learnerId && c.competency === competency && (['scheduled','completed'].includes(c.status) || (c.assessmentId === a.id && c.status === 'reassessed')))).map(a => a.learnerId));
    const list = view.learners.filter(l => l.id === learnerId || eligible.has(l.id)).sort((a,b) => Number(b.id === learnerId) - Number(a.id === learnerId));
    if (!run.suggested) {
      run.members = list.slice(0, 3).map(l => l.id);
      run.suggested = true;
      save(key, run);
    }
    for (const learner of list.slice(0, 5)) {
      const label = element('label', 'judge-member');
      const input = element('input');
      input.type = 'checkbox'; input.checked = run.members.includes(learner.id); input.disabled = learner.id === learnerId;
      input.onchange = () => {
        run.members = input.checked ? [...new Set([...run.members, learner.id])] : run.members.filter(id => id !== learner.id);
        save(key, run);
      };
      label.append(input, document.createTextNode(learner.name || learner.id));
      panel.append(label);
    }
    body.append(panel);
  }
  if (run.stage === 2) {
    const label = element('label', 'judge-input', t('Matched activity', 'উপযুক্ত কার্যক্রম'));
    const select = element('select');
    const activities = view.activities.filter(a => a.competency === competency);
    for (const a of activities) {
      const option = element('option', '', ctx.lang === 'bn' ? (a.titleBn || a.title) : a.title);
      option.value = a.id;
      select.append(option);
    }
    if (activities.some(a => a.id === run.activity)) select.value = run.activity;
    run.activity = select.value;
    select.onchange = () => {run.activity = select.value; save(key, run);};
    label.append(select); body.append(label);
  }
}

export function renderJudge(ctx) {
  const {root, user, t} = ctx;
  const key = 'setu/judge/v1/' + user.workspaceId;
  runs.set(key, ctx);
  const run = read(key);
  const done = run.stage === steps.length;
  const frame = element('section', 'judge-layout');
  frame.dataset.workspaceKey = key;
  const banner = element('header', 'judge-heading');
  const text = element('div');
  text.append(element('div', 'judge-kicker', t('Judge demo', 'বিচারক ডেমো')), element('h1', '', t('Follow one learning journey', 'একটি শিক্ষাযাত্রা অনুসরণ করুন')), element('p', '', t('An interactive case across three roles. Every step updates your demo workspace.', 'তিনটি ভূমিকায় একটি কেস। প্রতি ধাপে আপনার ডেমোর তথ্য পরিবর্তিত হবে।')));
  banner.append(text);
  const layout = element('div', 'judge-columns');
  const left = element('article', 'judge-case');
  const rail = element('aside', 'judge-rail');
  rail.append(element('h3', '', t('Case progress', 'কেসের অগ্রগতি')));
  const list = element('ol', 'judge-route');
  steps.forEach((step, i) => {
    const li = element('li', i < run.stage ? 'passed' : i === run.stage ? 'current' : '');
    if (i === run.stage) li.setAttribute('aria-current', 'step');
    li.append(element('span', 'judge-marker', i < run.stage ? '✓' : String(i + 1)), element('span', '', t(...step.title)));
    list.append(li);
  });
  rail.append(list);

  const redraw = () => {
    if (runs.get(key)?.root?.querySelector('.judge-layout')?.dataset.workspaceKey === key) renderJudge(runs.get(key));
  };
  const execute = async fn => {
    if (busy.has(key)) return;
    busy.add(key);
    redraw();
    try {
      if (!navigator.onLine) throw new Error(t('Reconnect to continue this guided case.', 'এই ডেমো চালাতে ইন্টারনেটে সংযোগ করুন।'));
      await fn();
      run.error = '';
    } catch (err) { run.error = err.message; }
    finally { busy.delete(key); save(key, run); redraw(); }
  };

  if (!done) {
    const s = steps[run.stage];
    const owns = user.role === s.role;
    const body = element('div', 'judge-case-body');
    const meta = element('div', 'judge-case-meta');
    const actorLabel = ['teacher','headteacher'].includes(user.role) ? ctx.view.learners.find(l => l.id === learnerId)?.name : '';
    meta.append(element('span', '', [t(...s.phase), actorLabel].filter(Boolean).join(' · ')), element('span', '', t('Step', 'ধাপ') + ' ' + (run.stage + 1) + ' / 8'));
    body.append(meta, element('h2', '', t(...s.title)), element('p', 'judge-description', t(...s.detail)));
    let note;
    if (owns) {
      if (s.role === 'teacher') classroomControls(body, ctx, run, key);
      if (evidence[run.stage]) {
        const [enLabel,bnLabel,enValue,bnValue] = evidence[run.stage];
        const label = element('label', 'judge-input', t(enLabel,bnLabel));
        note = element('textarea');
        note.rows = 3; note.maxLength = 600; note.required = true;
        note.value = run['note' + run.stage] ?? t(enValue,bnValue);
        note.oninput = () => {run['note' + run.stage] = note.value; save(key, run);};
        label.append(note); body.append(label);
      }
    }
    const foot = element('div', 'judge-case-foot');
    const caption = element('span', 'judge-role', t(...roleNames[s.role]));
    const label = owns ? t(...s.cta) : t('Continue as ', 'এই ভূমিকায় যান · ') + t(...roleNames[s.role]);
    const submit = action(busy.has(key) ? t('Saving…', 'সংরক্ষণ হচ্ছে…') : label, () => {
      if (note && !note.value.trim()) { note.reportValidity(); return; }
      const value = note?.value.trim();
      execute(() => owns ? advanceJudgeCase(run, value, (type, p) => runs.get(key).mutate(type, p), () => save(key, run)) : ctx.switchRole(s.role));
    });
    submit.disabled = busy.has(key);
    foot.append(caption, submit);
    left.append(body, foot);
  } else {
    const body = element('div', 'judge-case-body judge-finished');
    body.append(element('span', 'judge-finish-check', '✓'), element('div', 'judge-kicker', t('Verified school support', 'বিদ্যালয়ের সহায়তা যাচাইকৃত')), element('h2', '', t('The visit is on record.', 'পরিদর্শনটি নথিভুক্ত হয়েছে।')), element('p', '', t('The school verified the mentor’s visit. The learner’s word-reading gap remains open for the next classroom assessment.', 'বিদ্যালয় পরামর্শদাতার পরিদর্শন যাচাই করেছে। শব্দ পড়ার ঘাটতি পরবর্তী মূল্যায়নের জন্য খোলা রয়েছে।')));
    body.append(action(t('Open the support tracker', 'সহায়তার নথি খুলুন'), () => ctx.go('requests')));
    left.append(body);
  }
  if (run.error) {
    const error = element('p', 'judge-error', run.error);
    error.setAttribute('role','alert'); left.append(error);
  }
  const restart = action(t('Reset demo workspace', 'ডেমো নতুন করে শুরু করুন'), async () => {
    if (!confirm(t('Reset all changes in this demo workspace and restore the synthetic records?', 'এই ডেমোর সব পরিবর্তন মুছে নমুনা তথ্য ফিরিয়ে আনবেন?'))) return;
    await execute(async () => {
      await ctx.resetDemo();
      memory.delete(key);
      try {sessionStorage.removeItem(key);} catch {}
    });
  }, 'judge-link');
  restart.disabled = busy.has(key); rail.append(restart);
  layout.append(left,rail); frame.append(banner,layout); root.replaceChildren(frame);
}
