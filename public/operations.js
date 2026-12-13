import { eligibleForEscalation } from './domain/workflow.mjs';

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
const e = escapeHTML;
const pairs = {
  teacher:['Teacher workspace','শিক্ষক কর্মক্ষেত্র'],headteacher:['Headteacher workspace','প্রধান শিক্ষকের কর্মক্ষেত্র'],mentor:['Cluster mentor workspace','চক্র মেন্টরের কর্মক্ষেত্র'],block:['Block office','ব্লক অফিস'],admin:['Administration','প্রশাসন'],
  requested:['Requested','অনুরোধ করা হয়েছে'],assigned:['Assigned','দায়িত্ব দেওয়া হয়েছে'],in_progress:['In progress','চলমান'],completed:['Completed','সম্পন্ন'],verified:['Verified','যাচাই করা হয়েছে'],blocked:['Blocked','স্থগিত'],declined:['Declined','প্রত্যাখ্যাত'],
  mentoring:['Mentor visit','মেন্টর পরিদর্শন'],materials:['Learning materials','শিক্ষা উপকরণ'],attendance:['Attendance support','উপস্থিতি সহায়তা'],training:['Teacher training','শিক্ষক প্রশিক্ষণ'],other:['Other support','অন্যান্য সহায়তা']
};
const statuses=['requested','assigned','in_progress','completed','verified','blocked','declined'];
const categories=['mentoring','materials','attendance','training','other'];
function labels(ctx) {
  const t=ctx.t || ((en,bn)=>ctx.lang==='bn'?bn:en);
  const l=key=>pairs[key]?t(...pairs[key]):String(key||'—');
  const number=value=>typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat(ctx.lang==='bn'?'bn-IN':'en-IN',{maximumFractionDigits:1}).format(value):'—';
  const date=value=>{
    if(!value)return '—';
    const parsed=new Date(String(value).slice(0,10)+'T12:00:00Z');
    return Number.isNaN(parsed.valueOf())?'—':new Intl.DateTimeFormat(ctx.lang==='bn'?'bn-IN':'en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(parsed);
  };
  return {t,l,number,date};
}
const option=(value,label,selected=false)=>`<option value="${e(value)}"${selected?' selected':''}>${e(label)}</option>`;
const goButton=(page,label,primary=false)=>`<button type="button" class="${primary?'op-button':'op-link'}" data-op-go="${e(page)}">${e(label)} <span aria-hidden="true">→</span></button>`;
const actionButton=(action,label,secondary=false)=>`<button type="button" class="op-button${secondary?' secondary':''}" data-op-action="${e(action)}">${e(label)}</button>`;
const header=(kicker,title,sub,button='')=>`<header class="op-head"><div><p class="op-eyebrow">${e(kicker)}</p><h1>${e(title)}</h1><p>${e(sub)}</p></div>${button}</header>`;
const panelHead=(title,sub='',button='')=>`<div class="op-panelhead"><div><h2>${e(title)}</h2>${sub?`<p class="op-sub">${e(sub)}</p>`:''}</div>${button}</div>`;
const kpis=items=>`<section class="op-kpis">${items.map(([key,val,explain])=>`<div class="op-kpi"><div class="op-kpi-name">${e(key)}</div><div class="op-kpi-value">${e(val)}</div><small>${e(explain)}</small></div>`).join('')}</section>`;
const badge=(ctx,status)=>`<span class="op-pill ${statuses.includes(status)?status:''}">${e(labels(ctx).l(status))}</span>`;
const schoolName=(view,id)=>view.schools?.find(x=>x.id===id)?.name||id||'—';
function ownerName(ctx,id) {
  if (!id) return labels(ctx).t('Unassigned','দায়িত্ব বাকি');
  return ctx.view.owners?.find(u=>u.id===id)?.name|| (id==='block'?labels(ctx).t('Block office','ব্লক অফিস'):id);
}
const overdue=(r,today)=>r.deadline&&r.deadline<today&&!['verified','declined'].includes(r.status);
const percent=(number,rate)=>rate?.percent==null?'—':number(rate.percent)+'%';
const pctDetail=(number,rate,t)=>rate?.denominator!=null&&rate?.numerator!=null?`${number(rate.numerator)} / ${number(rate.denominator)}`:t('Small or unavailable group','ক্ষুদ্র বা অনুপলব্ধ গোষ্ঠী');
function shellSection(ctx,contents){ctx.root.innerHTML=`<div class="ops">${contents}</div>`;}
function chart(ctx) {
  const {view,user}=ctx; const a=view.analytics||{}; const {t,number}=labels(ctx);
  const local=['teacher','headteacher'].includes(user.role);
  const rows=local?[
    [t('Assessed','মূল্যায়িত'),a.assessedCount],
    [t('Flagged','চিহ্নিত'),a.supportCoverage?.denominator],
    [t('Supported','সহায়তা পেয়েছে'),a.reassessment?.denominator],
    [t('Reassessed on time','সময়ে পুনর্মূল্যায়িত'),a.reassessment?.numerator]
  ]:[
    [t('Timely support','সময়ে সহায়তা'),a.supportCoverage?.percent],
    [t('Reassessment','পুনর্মূল্যায়ন'),a.reassessment?.percent],
    [t('Level gain','স্তর উন্নতি'),a.progression?.percent],
    [t('On-time verification','সময়ে যাচাই'),a.onTimeVerification?.percent]
  ];
  const max=local?Math.max(1,...rows.map(r=>Number(r[1]||0))):100;
  const colors=['#c9dfc2','#e6c88d','#a8ccd3','#e5e7c7'];
  return `<section class="op-chart"><div><div class="op-eyebrow">${e(t('Learning cycle','শিক্ষণ চক্র'))}</div><h2>${e(local?t('From assessment to follow-up','মূল্যায়ন থেকে পুনর্মূল্যায়ন'):t('Pilot performance','পাইলট প্রকল্পের ফলাফল'))}</h2><p>${e(local?t('Learners at each point in the support cycle.','সহায়তা চক্রের প্রতিটি ধাপে শিক্ষার্থীর সংখ্যা।'):t('Observed rates across your reporting area.','আপনার এলাকার পর্যবেক্ষিত হার।'))}</p></div><div class="op-chart-bars">${rows.map(([name,val],i)=>`<div class="op-chart-row"><span>${e(name)}</span>${val==null?'<span aria-hidden="true">—</span>':`<progress aria-label="${e(name)}" style="--bar:${colors[i]}" max="${max}" value="${Number(val)}"></progress>`}<strong>${e(number(val)+(val!=null&&!local?'%':''))}</strong></div>`).join('')}</div><div class="op-chart-foot"><small>${e(local?t('Grade 3 · Foundational learning','তৃতীয় শ্রেণি · বুনিয়াদি শিক্ষা'):t('Synthetic pilot records','কৃত্রিম পাইলট রেকর্ড'))}</small>${goButton('insights',t('See measures','সূচক দেখুন'))}</div></section>`;
}
function priority(ctx){
  const {view,user}=ctx;const {t,number}=labels(ctx);const a=view.analytics||{};
  const local=['teacher','headteacher'].includes(user.role);
  const warnings=(a.warnings||[]).filter(w=>w.count!==0).map(w=>translatedWarning(ctx,w));
  const actionFor=w=>{
    if(!local)return /resource|material|request|verification|action|admin/i.test(w.type)?'requests':'insights';
    if(/material|request|verification|action|admin|escalat/i.test(w.type))return 'requests';
    if(/attendance|barrier|absence/i.test(w.type))return 'interventions';
    if(/assessment/i.test(w.type))return 'assessments';
    return 'interventions';
  };
  const actions=warnings.slice(0,3).map(w=>({title:w.title,detail:w.detail,count:w.count,page:actionFor(w)}));
  if(!actions.length) actions.push({title:t('Review support requests','সহায়তার অনুরোধ দেখুন'),detail:t('Check ownership, evidence and next steps.','দায়িত্ব, প্রমাণ ও পরবর্তী পদক্ষেপ দেখুন।'),page:'requests'});
  return `<section class="op-panel">${panelHead(t('Priority queue','অগ্রাধিকার তালিকা'),t('Items that need a closer look.','যে বিষয়গুলি নজর দেওয়া প্রয়োজন।'))}<div class="op-list">${actions.map((w,i)=>`<button class="op-alert" type="button" data-op-go="${e(w.page)}"><span class="op-alert-mark ${i===0?'warm':''}" aria-hidden="true">${e(w.count==null?'•':number(w.count))}</span><span><span class="op-alert-title">${e(w.title)}</span><span class="op-detail">${e(w.detail)}</span></span><span class="op-arrow" aria-hidden="true">›</span></button>`).join('')}</div></section>`;
}
function requestsTable(ctx,rows){
  const {t,l,date}=labels(ctx);
  if(!rows.length)return `<p class="op-empty">${e(t('No support requests match this view.','এই তালিকায় কোনো সহায়তার অনুরোধ নেই।'))}</p>`;
  const deadlineNote=r=>{
    if(!r.deadline||['verified','declined'].includes(r.status))return '';
    const days=Math.round((Date.parse(r.deadline)-Date.parse(ctx.view.today))/86400000);
    return days>=0
      ? `<span class="op-detail">${e(days===0?t('Due today','আজ শেষ'):days+' '+t('days left','দিন বাকি'))}</span>`
      : `<span class="op-detail op-overdue">${e(t('Overdue','মেয়াদ পার হয়েছে'))}</span>`;
  };
  return `<div class="op-table-wrap"><table><thead><tr>${[t('Request','অনুরোধ'),t('School','বিদ্যালয়'),t('Status','অবস্থা'),t('Due date','নির্ধারিত তারিখ')].map(x=>`<th scope="col">${e(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><td><button type="button" class="op-rowbtn" data-op-request="${e(r.id)}">${e(r.title)}</button><span class="op-detail">${e(l(r.category))} · ${e(ownerName(ctx,r.owner))}</span></td><td>${e(schoolName(ctx.view,r.schoolId))}</td><td>${badge(ctx,r.status)}</td><td>${e(date(r.deadline))}${deadlineNote(r)}</td></tr>`).join('')}</tbody></table></div>`;
}
function overview(ctx){
  const {view,user}=ctx;const {t,l,number}=labels(ctx);const a=view.analytics||{};
  const isTeacher=user.role==='teacher', isHead=user.role==='headteacher',local=isTeacher||isHead;
  const titles={teacher:t('Classroom overview','শ্রেণিকক্ষের সারসংক্ষেপ'),headteacher:t('School overview','বিদ্যালয়ের সারসংক্ষেপ'),mentor:t('Cluster overview','চক্রের সারসংক্ষেপ'),block:t('Block overview','ব্লকের সারসংক্ষেপ'),admin:t('Pilot overview','পাইলট প্রকল্পের সারসংক্ষেপ')};
  const school=schoolName(view,user.schoolId);
  const intro=local?`${school} · ${t('Grade 3 · West Bengal','তৃতীয় শ্রেণি · পশ্চিমবঙ্গ')}`:t('Grade 3 foundational learning · West Bengal','তৃতীয় শ্রেণির বুনিয়াদি শিক্ষা · পশ্চিমবঙ্গ');
  const cta=isTeacher?goButton('assessments',t('Record assessment','মূল্যায়ন লিখুন'),true):user.role==='admin'?goButton('schools',t('Manage schools','বিদ্যালয় পরিচালনা'),true):goButton('requests',isHead?t('Review requests','অনুরোধ পর্যালোচনা'):t('Open action tracker','কর্মতালিকা খুলুন'),true);
  const cards=local?[
    [t('Class register','শ্রেণির শিক্ষার্থী'),number(a.learnerCount),t('Grade 3 learners','তৃতীয় শ্রেণির শিক্ষার্থী')],
    [t('Assessed learners','মূল্যায়িত শিক্ষার্থী'),number(a.assessedCount),t('Recorded diagnostics','নথিভুক্ত মূল্যায়ন')],
    [t('Active interventions','চলমান হস্তক্ষেপ'),number(a.activeCycles),t('Classroom follow-up','শ্রেণিকক্ষে অনুসরণ')],
    [t('Open requests','খোলা অনুরোধ'),number(a.openRequests),t('Administrative support','প্রশাসনিক সহায়তা')]
  ]:[
    [t('Schools','বিদ্যালয়'),number(a.schoolCount),t('In your reporting area','আপনার রিপোর্টিং এলাকায়')],
    [t('Learners','শিক্ষার্থী'),number(a.learnerCount),t('Grade 3 register','তৃতীয় শ্রেণির তালিকা')],
    [t('Open requests','খোলা অনুরোধ'),number(a.openRequests),t('Awaiting follow-through','পদক্ষেপের অপেক্ষায়')],
    [t('Median response','মধ্যক সাড়া'),a.medianResponseDays==null?'—':`${number(a.medianResponseDays)} ${t('d','দিন')}`,t('Request to action','অনুরোধ থেকে পদক্ষেপ')]
  ];
  const latest=[...(view.requests||[])].sort((x,y)=>(y.createdDate||'').localeCompare(x.createdDate||'')).slice(0,4);
  const pilot=a.pilot||{};
  const pilotPanel=`<section class="op-panel op-pilot"><div class="op-panelhead"><div><h2>${e(t('12-week pilot cockpit','১২-সপ্তাহের পাইলট ককপিট'))}</h2><p class="op-sub">${e(t('Week','সপ্তাহ'))} ${e(number(pilot.week))}/${e(number(pilot.ofWeeks))} · ${e(t(pilot.phase,pilot.phase==='Setup and baseline'?'সেটআপ ও বেসলাইন':pilot.phase==='Support cycles'?'সহায়তা চক্র':'চূড়ান্ত মূল্যায়ন ও পর্যালোচনা'))}</p></div><span class="op-pill">${e(number(pilot.percent))}%</span></div><progress aria-label="${e(t('Pilot progress','পাইলট অগ্রগতি'))}" max="100" value="${Number(pilot.percent||0)}"></progress></section>`;
  shellSection(ctx,header(l(user.role),titles[user.role],intro,cta)+kpis(cards)+pilotPanel+`<div class="op-split">${chart(ctx)}${priority(ctx)}</div><section class="op-panel">${panelHead(t('Recent support requests','সাম্প্রতিক সহায়তার অনুরোধ'),'',goButton('requests',t('View all','সব দেখুন')))}${requestsTable(ctx,latest)}</section>`);
}
function insights(ctx) {
  const {t,number}=labels(ctx);const a=ctx.view.analytics||{};
  const measures=[
    [t('Timely support','সময়ে সহায়তা'),a.supportCoverage,t('Within 7 school days · target ≥80%','৭ বিদ্যালয় দিবসে · লক্ষ্য ≥৮০%')],
    [t('Reassessment','পুনর্মূল্যায়ন'),a.reassessment,t('Within 14 days · target ≥75%','১৪ দিনের মধ্যে · লক্ষ্য ≥৭৫%')],
    [t('Level gain','স্তর উন্নতি'),a.progression,t('At least one competency level','অন্তত এক দক্ষতার স্তর')],
    [t('On-time verification','সময়ে যাচাই'),a.onTimeVerification,t('Due actions · target ≥75%','নির্ধারিত কাজ · লক্ষ্য ≥৭৫%')]
  ];
  const gapTitle=g=>{const comp=ctx.view.competencies?.find(c=>c.id===g.competency);return (ctx.lang==='bn'?comp?.titleBn:comp?.title)||g.title||g.competency;};
  const gaps=(a.gaps||[]).map(g=>[gapTitle(g),number(g.flagged),number(g.assessed),number(g.schoolCount),g.schoolCount>=3?t('Review targeted mentoring','লক্ষ্যভিত্তিক মেন্টরিং বিবেচনা করুন'):'—']);
  const outs=(a.outcomes||[]).map(x=>[x.domain==='Literacy'?t('Literacy','সাক্ষরতা'):t('Numeracy','সংখ্যাজ্ঞান'),number(x.comparable),number(x.improved),number(x.missing),x.lower==null||x.upper==null?'—':`${number(x.lower)}–${number(x.upper)}%`]);
  const table=(heads,rows)=>rows.length?`<div class="op-table-wrap"><table><thead><tr>${heads.map(h=>`<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${e(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:`<p class="op-empty">${e(t('No reportable records yet.','প্রকাশযোগ্য রেকর্ড এখনও নেই।'))}</p>`;
  const small=t('A dash indicates an unavailable or protected value. Cells below 10 and related cells are withheld from cross-school reporting.','ড্যাশ অনুপলব্ধ বা সুরক্ষিত মান দেখায়। বিদ্যালয়ভিত্তিক প্রতিবেদনে ১০-এর নিচে ও সংশ্লিষ্ট ঘর গোপন থাকে।');
  const extras=[
    [t('Materials fulfilled','উপকরণ সরবরাহ'),percent(number,a.materialFulfilment)],
    [t('Training completed','প্রশিক্ষণ সম্পন্ন'),percent(number,a.trainingCompletion)],
    [t('Median response','সাড়ার মধ্যক'),a.medianResponseDays==null?'—':`${number(a.medianResponseDays)} ${t('days','দিন')}`],
    [t('Repeat gaps','পুনরাবৃত্ত ঘাটতি'),number(a.repeatGaps)],
    [t('Median daily logging time · target <10 min','দৈনিক নথিভুক্তির মধ্যক · লক্ষ্য ১০ মিনিটের কম'),a.recordingBurden?.suppressed?t('Withheld for privacy','গোপনীয়তার জন্য গোপন'):a.recordingBurden?.medianMinutes==null?t('No timed entries','সময় নথিভুক্ত হয়নি'):number(a.recordingBurden.medianMinutes)+' '+t('min','মিনিট')]
  ];
  const barriers=(a.barrierSummary||[]).map(row=>[row.barrier,number(row.count)]);
  shellSection(ctx,header(t('Decision support','সিদ্ধান্ত সহায়তা'),t('Learning & impact','শিক্ষণ ও ফলাফল'),t('Coverage, follow-up and administrative response for your reporting area.','আপনার এলাকার সহায়তা, পুনর্মূল্যায়ন ও প্রশাসনিক সাড়া।'),actionButton('export-analytics',t('Export report','প্রতিবেদন রপ্তানি'),true))+kpis(measures.map(([name,rate,note])=>[name,percent(number,rate),`${pctDetail(number,rate,t)} · ${note}`]))+`<section class="op-panel">${panelHead(t('Recurring competency gaps','পুনরাবৃত্ত দক্ষতার ঘাটতি'),t('A shared gap across three reportable schools prompts a mentoring review.','তিনটি প্রকাশযোগ্য বিদ্যালয়ে একই ঘাটতি দেখা দিলে মেন্টরিং পর্যালোচনা করুন।'))}${table([t('Competency','দক্ষতা'),t('Flagged','চিহ্নিত'),t('Assessed','মূল্যায়িত'),t('Schools with gap','ঘাটতিযুক্ত বিদ্যালয়'),t('Recommended action','সুপারিশ')],gaps)}<p class="op-caption">${e(small)}</p></section><section class="op-panel op-space">${panelHead(t('Learning outcomes','শিক্ষার ফলাফল'),t('Comparable baseline and follow-up results by subject.','বিষয় অনুযায়ী তুলনীয় প্রাথমিক ও পরবর্তী ফলাফল।'))}${table([t('Domain','বিষয়'),t('Comparable','তুলনীয়'),t('Improved','উন্নত'),t('Missing endline','চূড়ান্ত মূল্যায়ন বাকি'),t('95% interval','৯৫% ব্যবধান')],outs)}</section><section class="op-panel op-space">${panelHead(t('Observed attendance barriers','উপস্থিতির বাধা'),t('Supportive barriers recorded with attendance, without learner names in cross-school reporting.','বিদ্যালয়ভিত্তিক প্রতিবেদনে শিক্ষার্থীর নাম ছাড়া উপস্থিতির বাধা।'))}${table([t('Barrier','বাধা'),t('Recorded absences','নথিভুক্ত অনুপস্থিতি')],barriers)}</section><section class="op-panel op-space">${panelHead(t('Administrative outcomes','প্রশাসনিক ফলাফল'),t('Service target: first completed action within 14 calendar days.','পরিষেবার লক্ষ্য: ১৪ দিনের মধ্যে প্রথম পদক্ষেপ সম্পন্ন।'))}${table([t('Indicator','সূচক'),t('Observed','পর্যবেক্ষিত')],extras)}</section>`);
}
function requestPage(ctx){
  const {view}=ctx;const {t,l}=labels(ctx);const schools=view.schools||[];
  const filter=(name,title,options)=>`<label class="op-label">${e(title)}<select name="${name}">${options}</select></label>`;
  shellSection(ctx,header(t('Accountability','জবাবদিহি'),t('Support requests','সহায়তার অনুরোধ'),t('Follow each issue from the school’s request to verified action.','বিদ্যালয়ের অনুরোধ থেকে যাচাইকৃত পদক্ষেপ পর্যন্ত অনুসরণ করুন।'),actionButton('new-request',t('New request','নতুন অনুরোধ')))+`<section class="op-panel">${panelHead(t('Action register','পদক্ষেপের তালিকা'))}<div class="op-filters"><label class="op-label op-search">${e(t('Find a request','অনুরোধ খুঁজুন'))}<input type="search" name="query" placeholder="${e(t('Title, issue ID or owner','শিরোনাম, আইডি বা দায়িত্বপ্রাপ্ত ব্যক্তি'))}"></label>${filter('status',t('Status','অবস্থা'),option('',t('All statuses','সব অবস্থা'))+option('overdue',t('Overdue','মেয়াদোত্তীর্ণ'))+statuses.map(s=>option(s,l(s))).join(''))}${schools.length>1?filter('school',t('School','বিদ্যালয়'),option('',t('All schools','সব বিদ্যালয়'))+schools.map(s=>option(s.id,s.name)).join('')):''}</div><div data-register></div></section>`);
  const root=ctx.root;const form=root.querySelector('.op-filters');
  const escalation=escalationPanel(ctx);
  if(escalation)root.querySelector('.op-head').insertAdjacentHTML('afterend',escalation);
  const update=()=>{
    const q=form.querySelector('[name=query]').value.toLowerCase().trim();
    const status=form.querySelector('[name=status]').value;const school=form.querySelector('[name=school]')?.value;
    const rows=(view.requests||[]).filter(r=>(!school||r.schoolId===school)&&(!status||(status==='overdue'?overdue(r,view.today):r.status===status))&&(!q||[r.id,r.title,ownerName(ctx,r.owner),schoolName(view,r.schoolId)].join(' ').toLowerCase().includes(q))).sort((a,b)=>(b.createdDate||'').localeCompare(a.createdDate||''));
    root.querySelector('[data-register]').innerHTML=requestsTable(ctx,rows);
  };
  form.addEventListener('input',update);update();
}
function schoolsPage(ctx){
  const {view,user}=ctx;const {t,number}=labels(ctx);const schools=view.schools||[];const admin=user.role==='admin';
  shellSection(ctx,header(t('Pilot network','পাইলট নেটওয়ার্ক'),t('School directory','বিদ্যালয়ের তালিকা'),t('Grade 3 pilot schools and their cluster assignments.','তৃতীয় শ্রেণির পাইলট বিদ্যালয় ও তাদের চক্র।'),admin?actionButton('new-school',t('Add school','বিদ্যালয় যোগ করুন')):'')+`<section class="op-panel">${panelHead(t('Registered schools','নথিভুক্ত বিদ্যালয়'))}<div class="op-filters"><label class="op-label op-search">${e(t('Find school','বিদ্যালয় খুঁজুন'))}<input type="search" placeholder="${e(t('Name, school code or cluster','নাম, বিদ্যালয়ের কোড বা চক্র'))}"></label></div><div data-school-list></div></section>`);
  const update=()=>{
    const q=ctx.root.querySelector('input').value.trim().toLowerCase();
    const rows=schools.filter(s=>[s.name,s.code,s.clusterId,s.cluster].join(' ').toLowerCase().includes(q));
    ctx.root.querySelector('[data-school-list]').innerHTML=rows.length?`<div class="op-table-wrap"><table><thead><tr>${[t('School','বিদ্যালয়'),t('Cluster','চক্র'),t('Grade 3 enrolment','তৃতীয় শ্রেণির ভর্তি'),t('District','জেলা'),...(admin?[t('Manage','পরিচালনা')]:[])].map(x=>`<th>${e(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(s=>`<tr><td><span class="op-strong">${e(s.name)}</span><span class="op-id">${e(s.code||s.id)}</span></td><td>${e(s.cluster||s.clusterId)}</td><td>${e(number(view.analytics?.metricsBySchool?.find(m=>m.id===s.id)?.learnerCount))}</td><td>${e(s.district||'—')}</td>${admin?`<td><button type="button" class="op-link" data-op-school="${e(s.id)}">${e(t('Edit','সম্পাদনা'))}</button></td>`:''}</tr>`).join('')}</tbody></table></div>`:`<p class="op-empty">${e(t('No schools found.','কোনো বিদ্যালয় পাওয়া যায়নি।'))}</p>`;
  };
  ctx.root.querySelector('input').addEventListener('input',update);update();
}
const field=(label,control)=>`<label class="op-label">${e(label)}${control}</label>`;
const entry=(name,max=140,value='')=>`<input name="${e(name)}" required maxlength="${max}" value="${e(value)}">`;
const note=(name,required=true)=>`<textarea name="${e(name)}" maxlength="600" ${required?'required':''}></textarea>`;
function dialog(ctx,title,content){
  const {t}=labels(ctx);const ops=ctx.root.querySelector('.ops');
  ops.querySelectorAll('dialog').forEach(d=>d.remove());
  const d=document.createElement('dialog');
  d.setAttribute('aria-labelledby','op-dialog-title');
  d.innerHTML=`<div class="op-dialoghead"><h2 id="op-dialog-title">${e(title)}</h2><button type="button" class="op-close" aria-label="${e(t('Close','বন্ধ করুন'))}">×</button></div>${content}`;
  ops.append(d);d.querySelector('.op-close').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());
  d.showModal();return d;
}
function submitForm(ctx,d,type,buildPayload,success){
  const form=d.querySelector('form');
  form.addEventListener('submit',async ev=>{
    ev.preventDefault();const submit=form.querySelector('[type=submit]');submit.disabled=true;
    const error=form.querySelector('[role=alert]');error.textContent='';
    try {
      await ctx.mutate(type,buildPayload(Object.fromEntries(new FormData(form))));
      if(d.isConnected)d.close();
      if(success)ctx.notice(success);
    } catch(err){error.textContent=err?.message||String(err);submit.disabled=false;}
  });
}
const save=(title)=>`<div role="alert" class="op-error" aria-live="polite"></div><div class="op-formactions"><button class="op-button" type="submit">${e(title)}</button></div>`;
function newRequest(ctx){
  const {view,user}=ctx;const {t,l}=labels(ctx);
  const clusters=(view.schools||[]).map(s=>option(s.id,s.name,s.id===user.schoolId)).join('');
  const choices=categories.map(c=>option(c,l(c))).join('');
  const d=dialog(ctx,t('New support request','নতুন সহায়তার অনুরোধ'),`<form class="op-formgrid">${field(t('School','বিদ্যালয়'),`<select name="schoolId" required>${clusters}</select>`)}${field(t('Support needed','প্রয়োজনীয় সহায়তা'),`<select name="category" required>${choices}</select>`)}${field(t('Request title','অনুরোধের শিরোনাম'),entry('title'))}${field(t('Evidence from the school','বিদ্যালয়ের প্রমাণ'),note('evidence'))}${field(t('Recommended action','প্রস্তাবিত পদক্ষেপ'),note('recommendation',false))}<p class="op-info">${e(t('Use school-level evidence. Keep learner names out of shared action records.','বিদ্যালয় স্তরের প্রমাণ দিন। যৌথ নথিতে শিক্ষার্থীর নাম দেবেন না।'))}</p>${save(t('Submit request','অনুরোধ জমা দিন'))}</form>`);
  submitForm(ctx,d,'request',v=>v,t('Support request created.','সহায়তার অনুরোধ তৈরি হয়েছে।'));
}
function manageSchool(ctx,id){
  const {view}=ctx;const {t}=labels(ctx);const school=(view.schools||[]).find(x=>x.id===id);
  const clusters=new Map((view.schools||[]).map(x=>[x.clusterId,x.cluster||x.clusterId]));
  const d=dialog(ctx,school?t('Edit school','বিদ্যালয় সম্পাদনা'):t('Add a synthetic school','কৃত্রিম বিদ্যালয় যোগ করুন'),`<form class="op-formgrid">${field(t('School name','বিদ্যালয়ের নাম'),entry('name',100,school?.name))}${field(t('Assigned cluster','নির্ধারিত চক্র'),`<select name="clusterId" required>${[...clusters].map(([key,name])=>option(key,name,key===school?.clusterId)).join('')}</select>`)}${save(t('Save school','বিদ্যালয় সংরক্ষণ'))}</form>`);
  submitForm(ctx,d,'school',v=>({...v,...(id?{schoolId:id}:{})}),t('School register updated.','বিদ্যালয়ের তালিকা হালনাগাদ হয়েছে।'));
}
function allowedActions(ctx,r){
  const {user}=ctx;
  if(user.role==='headteacher')return r.status==='completed'&&r.schoolId===user.schoolId?['verified']:[];
  if(!['mentor','block','admin'].includes(user.role)) return [];
  const actions={requested:['assigned','blocked','declined'],assigned:['in_progress','blocked','declined'],in_progress:['completed','blocked','declined'],blocked:['assigned','declined']};
  return (actions[r.status]||[]).filter(s=>{
    if(['in_progress','completed'].includes(s))return user.id===r.owner;
    if(['blocked','declined'].includes(s)&&user.role==='mentor'&&r.owner&&r.owner!==user.id)return false;
    return true;
  });
}
function requestDetail(ctx,id){
  const {view}=ctx;const {t,l,date}=labels(ctx);
  const r=(view.requests||[]).find(row=>row.id===id);if(!r)return;
  const facts=[
    [t('Issue ID','অনুরোধের আইডি'),r.id],[t('Reporting period','প্রতিবেদনের সময়কাল'),r.reportingPeriod||r.createdDate?.slice(0,7)],
    [t('School','বিদ্যালয়'),schoolName(view,r.schoolId)],[t('Owner','দায়িত্বপ্রাপ্ত'),ownerName(ctx,r.owner)],
    [t('Deadline','শেষ তারিখ'),date(r.deadline)],[t('Requested on','অনুরোধের তারিখ'),date(r.createdDate)],
    [t('Completed on','সম্পন্ন তারিখ'),date(r.completedDate)],[t('Verified on','যাচাইয়ের তারিখ'),date(r.verifiedDate)]
  ];
  const history=r.history||[];const actions=allowedActions(ctx,r);
  const d=dialog(ctx,r.title,`<div class="op-formgrid"><div>${badge(ctx,r.status)} <span class="op-detail">${e(l(r.category))}</span></div><dl class="op-facts">${facts.map(([k,v])=>`<div><dt>${e(k)}</dt><dd>${e(v||'—')}</dd></div>`).join('')}</dl>${[[t('Reported evidence','নথিভুক্ত প্রমাণ'),r.evidence],[t('Recommendation','সুপারিশ'),r.recommendation],[t('Outcome','ফলাফল'),r.outcome],[t('Verification evidence','যাচাইয়ের প্রমাণ'),r.verificationEvidence],[t('Reason','কারণ'),r.reason]].filter(([,v])=>v).map(([k,v])=>`<div><h3>${e(k)}</h3><p class="op-sub">${e(v)}</p></div>`).join('')}<div><h3>${e(t('Action history','পদক্ষেপের ইতিহাস'))}</h3></div><ol class="op-timeline">${history.map(h=>`<li><strong>${e(l(h.status))}</strong><span class="op-detail">${e(date(h.date))} · ${e(ownerName(ctx,h.actor||h.owner))}</span>${h.evidence||h.reason||h.note?`<span class="op-detail">${e(h.evidence||h.reason||h.note)}</span>`:''}</li>`).join('')}</ol></div>${actions.length?`<form class="op-formgrid">${field(t('Next action','পরবর্তী পদক্ষেপ'),`<select name="status">${actions.map(s=>option(s,l(s))).join('')}</select>`)}<div class="op-subfields"></div>${save(t('Record action','পদক্ষেপ নথিভুক্ত করুন'))}</form>`:''}`);
  if(!actions.length)return;
  const form=d.querySelector('form');const select=form.elements.status;const target=form.querySelector('.op-subfields');
  const fields=()=>{
    const next=select.value;const contents=[];
    if(next==='assigned') {
      const school=view.schools?.find(s=>s.id===r.schoolId);
      const owners=['mentor-'+school?.clusterId,'block'];
      contents.push(field(t('Assigned owner','দায়িত্বপ্রাপ্ত ব্যক্তি'),`<select name="owner">${owners.map(id=>option(id,ownerName(ctx,id),id===r.owner)).join('')}</select>`),field(t('Action deadline','পদক্ষেপের শেষ তারিখ'),`<input type="date" name="deadline" required min="${e(r.createdDate)}" value="${e(r.deadline)}">`));
    }
    if(next==='completed'||next==='verified')contents.push(field(t('Evidence','প্রমাণ'),note('evidence')));
    if(next==='completed')contents.push(field(t('Outcome','ফলাফল'),note('outcome')));
    if(['declined','blocked'].includes(next))contents.push(field(t('Reason','কারণ'),note('reason')));
    target.innerHTML=contents.join('');
    target.hidden=!contents.length;
  };
  select.addEventListener('change',fields);fields();
  submitForm(ctx,d,'advance',v=>({...v,requestId:r.id}),t('Action recorded.','পদক্ষেপ নথিভুক্ত হয়েছে।'));
}
function exportReport(ctx){
  const a=document.createElement('a');const blob=new Blob([JSON.stringify({synthetic:true,reportDate:ctx.view.today,scope:ctx.user.role,analytics:ctx.view.analytics},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);a.href=url;a.download='shiksha-setu-impact-'+ctx.view.today+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function escalationCases(ctx) {
  if(ctx.user.role!=='headteacher')return [];
  const {view}=ctx, seen=new Set(),rows=[];
  for(const cycle of view.cycles||[]) {
    if(!cycle.remainingGap)continue;
    const key=JSON.stringify([cycle.learnerId,cycle.competency]);if(seen.has(key))continue;
    seen.add(key);
    if(!eligibleForEscalation(view,cycle.learnerId,cycle.competency))continue;
    if((view.requests||[]).some(r=>r.learnerId===cycle.learnerId&&r.competency===cycle.competency&&!['verified','declined'].includes(r.status)))continue;
    rows.push({learnerId:cycle.learnerId,competency:cycle.competency,schoolId:cycle.schoolId,learnerName:view.learners.find(l=>l.id===cycle.learnerId)?.name||cycle.learnerId});
  }
  return rows;
}
function escalationPanel(ctx){
  const rows=escalationCases(ctx);if(!rows.length)return '';
  const {t}=labels(ctx);
  const compName=id=>{const c=ctx.view.competencies.find(c=>c.id===id);return (ctx.lang==='bn'?c?.titleBn:c?.title)||id;};
  return `<section class="op-panel op-escalations">${panelHead(t('Ready for mentor review','মেন্টরের পর্যালোচনার জন্য প্রস্তুত'),t('The same competency gap persisted through two completed, reassessed cycles.','দুটি সম্পন্ন ও পুনর্মূল্যায়িত চক্রেও একই দক্ষতার ঘাটতি রয়ে গেছে।'))}<div class="op-list">${rows.map(row=>`<button type="button" class="op-alert" data-op-escalate="${e(row.learnerId)}" data-competency="${e(row.competency)}"><span class="op-alert-mark warm" aria-hidden="true">2</span><span><span class="op-alert-title">${e(row.learnerName)}</span><span class="op-detail">${e(compName(row.competency))}</span></span><span class="op-link">${e(t('Request mentor','মেন্টরের সহায়তা চান'))} →</span></button>`).join('')}</div></section>`;
}
function linkEscalation(ctx,learnerId,competency) {
  const row=escalationCases(ctx).find(x=>x.learnerId===learnerId&&x.competency===competency);if(!row)return;
  const {t}=labels(ctx);const comp=ctx.view.competencies?.find(c=>c.id===competency);
  const title=t('Mentor review','মেন্টর পর্যালোচনা')+' · '+((ctx.lang==='bn'?comp?.titleBn:comp?.title)||competency);
  const d=dialog(ctx,t('Request mentor support','মেন্টরের সহায়তার অনুরোধ'),`<form class="op-formgrid"><div class="op-info">${e(row.learnerName)} · ${e(t('Two completed cycles with persistent difficulty. Only school staff can see the learner link.','দুটি চক্রেও ঘাটতি রয়ে গেছে। কেবল বিদ্যালয়ের কর্মীরা শিক্ষার্থীর পরিচয় দেখতে পাবেন।'))}</div>${field(t('Shared request title','যৌথ অনুরোধের শিরোনাম'),entry('title',140,title))}${field(t('Evidence for the mentor','মেন্টরের জন্য প্রমাণ'),`<textarea name="evidence" required maxlength="600">${e(t('The same competency remains flagged after two completed activities with equivalent reassessments.','দুটি সম্পন্ন কার্যক্রম ও সমমানের পুনর্মূল্যায়নের পরও একই দক্ষতায় ঘাটতি রয়ে গেছে।'))}</textarea>`)}${field(t('Recommended action','সুপারিশ'),`<textarea name="recommendation" required maxlength="600">${e(t('Schedule a mentor visit to observe the next small-group session and agree a follow-up.','পরবর্তী ছোট দলের সেশন পর্যবেক্ষণ ও পরবর্তী পদক্ষেপ ঠিক করতে মেন্টর পরিদর্শনের ব্যবস্থা করুন।'))}</textarea>`)}${save(t('Send mentor request','মেন্টরের অনুরোধ পাঠান'))}</form>`);
  submitForm(ctx,d,'request',v=>({...v,schoolId:row.schoolId,category:'mentoring',learnerId,competency}),t('Mentor request created.','মেন্টরের অনুরোধ তৈরি হয়েছে।'));
}
function translatedWarning(ctx,w) {
  if(ctx.lang!=='bn')return w;
  const names={
    support:['সহায়তার সময়সীমা পেরিয়েছে','সাত বিদ্যালয় দিবস পরেও প্রথম কার্যক্রমের অপেক্ষায় থাকা শিক্ষার্থীদের পর্যালোচনা করুন।'],
    overdue:['শ্রেণিকক্ষ সেশনের সময় পেরিয়েছে','শিক্ষকের সঙ্গে নতুন তারিখ ও উপকরণ নিশ্চিত করুন।'],
    reassessment:['পুনর্মূল্যায়নের সময় পেরিয়েছে','প্রথম কার্যক্রমের ১৪ দিনের মধ্যে সমমানের প্রশ্নে পুনর্মূল্যায়ন করুন।'],
    persistent:['দক্ষতার ঘাটতি রয়ে গেছে','দুটি সম্পন্ন চক্রের পরও একই দক্ষতায় সমস্যা রয়েছে।'],
    attendance:['বাদ পড়া সেশন দেখুন','একাধিক সেশন বাদ পড়েছে। উপস্থিতি ও অংশগ্রহণের বাধা পর্যালোচনা করুন।'],
    training:['একাধিক বিদ্যালয়ে একই দক্ষতার ঘাটতি','অন্তত তিনটি বিদ্যালয় প্রকাশের সীমা পূরণ করেছে। লক্ষ্যভিত্তিক মেন্টরিং বা প্রশিক্ষণের ব্যবস্থা করুন।'],
    materials:['একাধিকবার উপকরণের অনুরোধ','উপকরণ পুনর্বণ্টন বা মুদ্রণের আগে মেন্টরের সঙ্গে মজুত পর্যালোচনা করুন।'],
    action:['সহায়তার অনুরোধের সময় পেরিয়েছে','সাপ্তাহিক পদক্ষেপ পর্যালোচনায় এই বিষয়গুলি আলোচনা করুন।']
  };
  return names[w.type]?{...w,title:names[w.type][0],detail:names[w.type][1]}:w;
}
function decisions(ctx) {
  const {t,number}=labels(ctx);const warnings=ctx.view.analytics?.warnings||[];
  if(!warnings.length)return;
  const node=document.createElement('section');node.className='op-panel op-space';
  node.innerHTML=panelHead(t('Evidence for action','পদক্ষেপের ভিত্তি'),t('Review a signal and prepare a support request for a school.','সংকেত পর্যালোচনা করে বিদ্যালয়ের জন্য সহায়তার অনুরোধ প্রস্তুত করুন।'))+`<div class="op-list">${warnings.map((w,i)=>{const x=translatedWarning(ctx,w);return `<button class="op-alert" type="button" data-op-signal="${i}"><span class="op-alert-mark">${e(number(w.count))}</span><span><span class="op-alert-title">${e(x.title)}</span><span class="op-detail">${e(x.detail)}</span></span><span aria-hidden="true">→</span></button>`;}).join('')}</div>`;
  ctx.root.querySelector('.ops').append(node);
}
function signalRequest(ctx,index) {
  const raw=ctx.view.analytics?.warnings?.[index];if(!raw)return;
  const w=translatedWarning(ctx,raw);newRequest(ctx);
  const form=ctx.root.querySelector('dialog form');if(!form)return;
  form.elements.title.value=w.title;
  form.elements.category.value=({training:'training',attendance:'attendance',materials:'materials',persistent:'mentoring',reassessment:'mentoring'})[w.type]||'other';
  form.elements.evidence.value=labels(ctx).t('Observed reporting-area signal','এলাকার পর্যবেক্ষিত সংকেত')+' · '+w.title+' ('+w.count+').';
  form.elements.recommendation.value=w.detail;
  if(ctx.view.schools?.length>1) {
    const select=form.elements.schoolId;select.insertAdjacentHTML('afterbegin',option('',labels(ctx).t('Select a school','বিদ্যালয় নির্বাচন করুন')));select.value='';
  }
}
function renderOperations(ctx,page) {
  const pages={overview,requests:requestPage,insights,schools:schoolsPage};
  (pages[page]||overview)(ctx);
  if(page==='insights')decisions(ctx);
  const ops=ctx.root.querySelector('.ops');
  ops.addEventListener('click',ev=>{
    const b=ev.target.closest('button');if(!b)return;
    if(b.dataset.opGo)ctx.go(b.dataset.opGo);
    else if(b.dataset.opEscalate)linkEscalation(ctx,b.dataset.opEscalate,b.dataset.competency);
    else if(b.hasAttribute('data-op-signal'))signalRequest(ctx,Number(b.dataset.opSignal));
    else if(b.dataset.opRequest)requestDetail(ctx,b.dataset.opRequest);
    else if(b.dataset.opSchool)manageSchool(ctx,b.dataset.opSchool);
    else if(b.dataset.opAction==='new-request')newRequest(ctx);
    else if(b.dataset.opAction==='new-school')manageSchool(ctx);
    else if(b.dataset.opAction==='export-analytics')exportReport(ctx);
  });
}

export { renderOperations };
