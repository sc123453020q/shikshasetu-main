// Classroom views use the same authenticated mutations as the offline outbox.
import {eligibleForEscalation} from './domain/workflow.mjs';
const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
const opt = (v, s, selected=false) => `<option value="${e(v)}"${selected?' selected':''}>${e(s)}</option>`;
const b = (a,label,id='',style='') => `<button type="button" class="cl-btn ${style}" data-cl="${a}" data-id="${e(id)}">${e(label)}</button>`;
const field = (label,control) => `<label class="cl-field"><span>${e(label)}</span>${control}</label>`;
const pill = (label,tone='neutral') => `<span class="cl-pill cl-${tone}">${e(label)}</span>`;
const empty = (title,detail='') => `<div class="cl-empty"><strong>${e(title)}</strong><p>${e(detail)}</p></div>`;
const avatar = name => `<span class="cl-avatar" aria-hidden="true">${e(String(name||'').trim().split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]).join(''))}</span>`;
const one = (items,id) => items.find(row=>row.id===id);
const current = xs => xs.at(-1);
const dateInput = (name,value=today(),limits='') => `<input type="date" required name="${name}" value="${e(value)}" ${limits}>`;
const select = (name,options,extra='') => `<select name="${name}" required ${extra}>${options}</select>`;
const textarea = (name,required=true) => `<textarea rows="3" name="${name}" maxlength="400" ${required?'required':''}></textarea>`;
const dates = (str,bn) => {const d=new Date(String(str).slice(0,10)+'T12:00:00Z'); return isNaN(d)?'—':d.toLocaleDateString(bn?'bn-IN':'en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});};
const datePlus = (s,days) => {const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
const classState = new Map();
const storageKey = (ctx,page) => [ctx.user.id,ctx.user.role,ctx.user.schoolId,page].join('/');

export function renderClassroom(ctx,page){
  const key=storageKey(ctx,page);
  const filters=classState.get(key)||{q:'',filter:'all'};
  classState.set(key,filters);
  const v=ctx.view,t=ctx.t||((en,bn)=>ctx.lang==='bn'?bn:en),bn=ctx.lang==='bn';
  const arrays=['schools','learners','activities','competencies','assessments','cycles','groups','attendance','requests'];
  const s=Object.fromEntries(arrays.map(k=>[k,Array.isArray(v[k])?v[k]:[]]));
  const local=(o,k)=>o && ((bn&&o[k+'Bn'])||o[k])||'';
  const comp=id=>one(s.competencies,id)||{id,title:id};
  const cname=id=>local(comp(id),'title');
  const learner=id=>one(s.learners,id)||{id,name:id};
  const activity=id=>one(s.activities,id)||{id,title:id};
  const latest=(lid,cid)=>current(s.assessments.filter(x=>x.learnerId===lid&&x.competency===cid).sort((a,b)=>a.date.localeCompare(b.date)));
  const latestFor=l=>s.competencies.map(c=>latest(l.id,c.id)).filter(Boolean);
  const liveGap=a=>a&&a.confirmed===true;
  const pending=a=>a&&a.flagged&&a.confirmed==null;
  const canSchedule=a=>liveGap(a)&&latest(a.learnerId,a.competency)?.id===a.id&&!s.cycles.some(c=>c.learnerId===a.learnerId&&c.competency===a.competency&&(['scheduled','completed'].includes(c.status)||(c.assessmentId===a.id&&c.status==='reassessed')));
  const issues=l=>latestFor(l).filter(a=>liveGap(a)||pending(a));
  const status=(k)=>({scheduled:t('Scheduled','নির্ধারিত'),completed:t('Awaiting reassessment','পুনর্মূল্যায়ন বাকি'),missed:t('Barrier review','বাধা পর্যালোচনা'),reassessed:t('Reassessed','পুনর্মূল্যায়িত'),requested:t('Requested','অনুরোধ করা হয়েছে'),assigned:t('Assigned','দায়িত্ব দেওয়া হয়েছে'),verified:t('Verified','যাচাই হয়েছে')})[k]||k;
  const inputSearch=(p)=>`<label class="cl-search"><span aria-hidden="true">⌕</span><input type="search" data-search value="${e(filters.q)}" aria-label="${e(p)}" placeholder="${e(p)}"></label>`;
  const filterSelect=(pairs)=>`<select aria-label="${e(t('Filter list','তালিকা ফিল্টার'))}" data-filter>${pairs.map(([id,n])=>opt(id,n,filters.filter===id)).join('')}</select>`;
  const title=(name,desc,actions='')=>`<header class="cl-pagehead"><div><h1>${e(name)}</h1><p>${e(desc)}</p></div><div class="cl-actions">${actions}</div></header>`;
  const panel=(head,inner)=>`<section class="cl-panel"><div class="cl-panelhead">${head}</div>${inner}</section>`;
  const table=(headers,rows)=>`<div class="cl-tablewrap"><table><thead><tr>${headers.map(h=>'<th scope="col">'+e(h)+'</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const details=(a)=>a.probes.filter(p=>p==='no').length;
  const resultLabel=(a)=>a.confirmed===true?t('Confirmed gap','নিশ্চিত ঘাটতি'):a.confirmed===false?t('Reviewed','পর্যালোচিত'):a.flagged?t('Review gap','ঘাটতি যাচাই'):a.level==null?t('Incomplete','অসম্পূর্ণ'):t('Recorded','নথিভুক্ত');
  const who=(l)=>`<span class="cl-person">${avatar(l.name)}<span><strong>${e(l.name)}</strong><small>${e(l.id)}</small></span></span>`;
  const domain=c=>String(c.domain||'').toLowerCase().includes('num')||String(c.id).startsWith('NUM')?t('Numeracy','সংখ্যাজ্ঞান'):t('Literacy','সাক্ষরতা');
  const root=ctx.root;
  if(!['teacher','headteacher'].includes(ctx.user.role)&&page!=='activities'){
    root.innerHTML='<section class="cl">'+empty(t('School staff access','স্কুল কর্মীদের জন্য'),t('Open your dashboard for protected school indicators.','স্কুলের সুরক্ষিত সূচক দেখতে ড্যাশবোর্ড খুলুন।'))+'</section>';return;
  }
  root.innerHTML='<section class="cl"><div data-body></div><div data-overlay></div></section>';
  const host=root.querySelector('.cl'),body=host.querySelector('[data-body]'),overlay=host.querySelector('[data-overlay]');
  const matches=text=>String(text).toLocaleLowerCase().includes(filters.q.trim().toLocaleLowerCase());
  function learnersPage(){
    const active=l=>s.cycles.some(c=>c.learnerId===l.id&&['scheduled','completed'].includes(c.status));
    const rows=s.learners.filter(l=>matches(l.name+' '+l.id)&&(filters.filter==='all'||filters.filter==='gap'&&issues(l).length||filters.filter==='active'&&active(l))).map(l=>{
      const gap=issues(l),last=current(s.assessments.filter(x=>x.learnerId===l.id).sort((a,b)=>a.date.localeCompare(b.date)));
      return `<tr><td>${who(l)}</td><td>${gap.length?pill(cname(gap[0].competency),'amber'):pill(t('No open flag','খোলা ফ্ল্যাগ নেই'))}</td><td>${last?e(dates(last.date,bn)):'—'}</td><td>${b('journey',t('View journey','অগ্রগতি দেখুন'),l.id,'link')}</td></tr>`;
    });
    return title(t('Learner register','শিক্ষার্থী তালিকা'),t('Grade 3 learning records for your assigned classroom.','আপনার তৃতীয় শ্রেণির শিক্ষার্থীদের শেখার নথি।'),b('transfer',t('Import / export','ইমপোর্ট / এক্সপোর্ট'))+b('learner',t('Add learner','শিক্ষার্থী যোগ করুন'),'','primary'))+
      panel(inputSearch(t('Find a learner…','শিক্ষার্থী খুঁজুন…'))+filterSelect([['all',t('All learners','সকল শিক্ষার্থী')],['gap',t('Learning gap','শেখার ঘাটতি')],['active',t('Active support','সহায়তা চলছে')]]),
      rows.length?table([t('Learner','শিক্ষার্থী'),t('Current focus','বর্তমান লক্ষ্য'),t('Last assessed','শেষ মূল্যায়ন'),t('Record','নথি')],rows):empty(t('No matching learners','কোনও শিক্ষার্থী পাওয়া যায়নি')));
  }
  function assessmentsPage(){
    const all=s.assessments.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date));
    const rows=all.filter(a=>matches(learner(a.learnerId).name+' '+cname(a.competency))&&(filters.filter==='all'||filters.filter==='review'&&pending(a)||filters.filter==='confirmed'&&liveGap(a))).map(a=>`<tr><td>${who(learner(a.learnerId))}</td><td><strong>${e(cname(a.competency))}</strong><small>${e(a.rubric||'FLN pilot v1')}</small></td><td>${e(dates(a.date,bn))}</td><td>${pill(resultLabel(a),a.flagged?'amber':'mint')}</td><td>${b('review',pending(a)?t('Review','যাচাই করুন'):t('View','দেখুন'),a.id,'link')}</td></tr>`);
    return title(t('Assessments','মূল্যায়ন'),t('Record three probes and review the evidence for each competency.','প্রতিটি দক্ষতার জন্য তিনটি কাজের ফল লিখুন ও প্রমাণ যাচাই করুন।'),b('transfer',t('Import / export','ইমপোর্ট / এক্সপোর্ট'))+b('assess',t('New assessment','নতুন মূল্যায়ন'),'','primary'))+
      panel(inputSearch(t('Find a learner or competency…','শিক্ষার্থী বা দক্ষতা খুঁজুন…'))+filterSelect([['all',t('All records','সকল নথি')],['review',t('Needs confirmation','নিশ্চিতকরণ বাকি')],['confirmed',t('Confirmed gaps','নিশ্চিত ঘাটতি')]]),rows.length?table([t('Learner','শিক্ষার্থী'),t('Competency','দক্ষতা'),t('Date','তারিখ'),t('Result','ফলাফল'),t('Record','নথি')],rows):empty(t('No matching records','কোনও নথি পাওয়া যায়নি')));
  }
  function groupsPage(){
    const cards=s.competencies.map(c=>{
      const members=s.learners.filter(l=>canSchedule(latest(l.id,c.id)));
      return `<article class="cl-group"><div>${pill(domain(c),'mint')}<h3>${e(local(c,'title'))}</h3><p>${e(t('Learners ready for a shared activity','একসঙ্গে কাজের জন্য প্রস্তুত শিক্ষার্থী'))}</p></div><div class="cl-foot"><span class="cl-members">${members.length} ${e(t('eligible','প্রস্তুত'))}</span>${members.length?b('group',t('Review group','দল যাচাই করুন'),c.id,'link'):''}</div></article>`;
    });
    const saved=s.groups.map(g=>`<tr><td><strong>${e(g.name)}</strong></td><td>${e(cname(g.competency))}</td><td>${e(g.learnerIds.length)}</td><td>${b('editgroup',t('Edit','সম্পাদনা'),g.id,'link')} ${b('groupschedule',t('Schedule','সময় নির্ধারণ'),g.id,'link')}</td></tr>`);
    return title(t('Learning groups','শেখার দল'),t('Review suggested groups by confirmed competency gap. You choose who joins each session.','নিশ্চিত ঘাটতি অনুযায়ী প্রস্তাবিত দল যাচাই করুন। প্রতিটি সেশনের সদস্য আপনি বাছাই করবেন।'))+
      `<h2>${e(t('Suggested groups','প্রস্তাবিত দল'))}</h2><div class="cl-grid">${cards.join('')}</div><h2>${e(t('Saved teaching groups','সংরক্ষিত দল'))}</h2>`+
      (saved.length?panel(`<strong>${e(t('Group register','দলের তালিকা'))}</strong>`,table([t('Group','দল'),t('Competency','দক্ষতা'),t('Members','সদস্য'),t('Actions','কাজ')],saved)):empty(t('No groups saved yet','এখনও দল সংরক্ষিত হয়নি'),t('Review a suggested group to confirm the learners.','শিক্ষার্থী নির্বাচন করতে প্রস্তাবিত দল যাচাই করুন।')));
  }
  function interventionsPage(){
    const vals=s.cycles.slice().reverse().sort((a,b)=>b.scheduledDate.localeCompare(a.scheduledDate));
    const rows=vals.filter(c=>matches(learner(c.learnerId).name+' '+local(activity(c.activityId),'title'))&&(filters.filter==='all'||c.status===filters.filter)).map(c=>{
      const late=c.status==='scheduled'&&c.scheduledDate<today()||c.status==='completed'&&c.completedDate&&datePlus(c.completedDate,14)<today();
      const action=c.status==='scheduled'?b('complete',t('Complete','সম্পন্ন করুন'),c.id,'link')+b('miss',t('Missed','অনুপস্থিত'),c.id,'link'):c.status==='completed'?b('reassess',t('Reassess','পুনর্মূল্যায়ন'),c.id,'link'):b('journey',t('Journey','অগ্রগতি'),c.learnerId,'link');
      return `<tr><td>${who(learner(c.learnerId))}</td><td><strong>${e(local(activity(c.activityId),'title'))}</strong><small>${e(cname(c.competency))}</small></td><td>${e(dates(c.scheduledDate,bn))}${c.status==='completed'&&c.completedDate?'<small>'+e(t('Reassess by','পুনর্মূল্যায়ন')+' '+dates(datePlus(c.completedDate,14),bn))+'</small>':''}</td><td>${pill(status(c.status),late||c.status==='missed'?'amber':c.status==='reassessed'?'mint':'neutral')}${late?'<small>'+e(t('Overdue','সময় পেরিয়েছে'))+'</small>':''}</td><td class="cl-actions-cell">${action}</td></tr>`;
    });
    return title(t('Interventions','শেখার সহায়তা'),t('Track scheduled activities, actual delivery and follow-up assessments.','নির্ধারিত কাজ, সমাপ্তি ও পরবর্তী মূল্যায়ন পর্যবেক্ষণ করুন।'),b('schedulepicker',t('Schedule activity','কাজ নির্ধারণ'),'','primary'))+
    panel(inputSearch(t('Find a learner or activity…','শিক্ষার্থী বা কাজ খুঁজুন…'))+filterSelect([['all',t('All sessions','সকল সেশন')],...['scheduled','completed','missed','reassessed'].map(k=>[k,status(k)])]),rows.length?table([t('Learner','শিক্ষার্থী'),t('Activity','কাজ'),t('Schedule','সময়সূচি'),t('Status','অবস্থা'),t('Action','করণীয়')],rows):empty(t('No sessions in this view','এই তালিকায় সেশন নেই')));
  }
  function activitiesPage(){
    const rows=s.activities.filter(a=>matches(local(a,'title')+' '+cname(a.competency))&&(filters.filter==='all'||a.competency===filters.filter)).map(a=>`<article class="cl-resource"><div class="cl-cardmeta">${pill(domain(comp(a.competency)),a.competency.startsWith('NUM')?'sand':'mint')}<span>${e(a.minutes)} ${e(t('min','মিনিট'))}</span></div><h3>${e(local(a,'title'))}</h3><p>${e(cname(a.competency))}</p><div class="cl-foot"><span class="cl-cardid">${e(a.id.toUpperCase())}</span>${b('card',t('Open activity card','কার্ড খুলুন'),a.id,'link')}</div></article>`);
    return title(t('Activity library','কার্যকলাপ সংগ্রহ'),t('Printable, low-material activities organised by foundational competency.','দক্ষতা অনুযায়ী সাজানো, অল্প উপকরণে ব্যবহারযোগ্য মুদ্রণযোগ্য কাজ।'))+
      `<div class="cl-toolbar">${inputSearch(t('Find an activity…','কাজ খুঁজুন…'))}${filterSelect([['all',t('All competencies','সকল দক্ষতা')],...s.competencies.map(c=>[c.id,local(c,'title')])])}</div><div class="cl-grid">${rows.join('')}</div>`+(rows.length?'':empty(t('No matching activities','কোনও কাজ পাওয়া যায়নি')));
  }
  function paint(){body.innerHTML=({learners:learnersPage,assessments:assessmentsPage,groups:groupsPage,interventions:interventionsPage,activities:activitiesPage}[page]||learnersPage)();}
  paint();
  body.addEventListener('input',ev=>{if(ev.target.matches('[data-search]')){const pos=ev.target.selectionStart;filters.q=ev.target.value;paint();const input=body.querySelector('[data-search]');input.focus();input.setSelectionRange(pos,pos);}});
  body.addEventListener('change',ev=>{if(ev.target.matches('[data-filter]')){filters.filter=ev.target.value;paint();}});
  let formHandler=null;
  function modal(heading,content,submit,submitText){
    const prev=overlay.querySelector('dialog');if(prev)prev.close();
    overlay.innerHTML=`<dialog aria-labelledby="cl-dialog-heading"><div class="cl-dialoghead"><h2 id="cl-dialog-heading">${e(heading)}</h2><button type="button" class="cl-close" data-cl="close" aria-label="${e(t('Close','বন্ধ করুন'))}">×</button></div><form><div class="cl-dialogbody">${content}<p class="cl-error" role="alert" hidden></p></div>${submit?`<footer>${b('close',t('Cancel','বাতিল'))}<button type="submit" class="cl-btn primary">${e(submitText||t('Save','সংরক্ষণ করুন'))}</button></footer>`:''}</form></dialog>`;
    formHandler=submit;overlay.querySelector('dialog').showModal();
  }
  function fail(msg){const x=overlay.querySelector('.cl-error');if(x){x.hidden=false;x.textContent=msg;}else ctx.notice(msg);}
  const info=(label,desc)=>`<div class="cl-note"><strong>${e(label)}</strong><p>${e(desc)}</p></div>`;
  const kv=(label,value)=>`<dt>${e(label)}</dt><dd>${e(value)}</dd>`;
  const learnerOpts=id=>s.learners.map(l=>opt(l.id,l.name,l.id===id)).join('');
  const compOpts=id=>s.competencies.map(c=>opt(c.id,local(c,'title'),c.id===id)).join('');
  const save=async(type,payload)=>{const result=await ctx.mutate(type,payload); if(result===false)throw Error(t('Could not save this entry.','এই নথি সংরক্ষণ করা যায়নি।'));if(overlay.isConnected){overlay.querySelector('dialog')?.close();}return result;};
  const prompts=(cid,recheck,lid)=>{const c=comp(cid),key=recheck?'reassessProbes':'probes';return ['en','English'].includes(learner(lid).language)?(c[key+'English']||c[key]||[]):local(c,key)||[];};
  const probesHTML=(cid,isRecheck,lid)=>{const tasks=prompts(cid,isRecheck,lid);return Array.from({length:3},(_,i)=>field((i+1)+'. '+(tasks[i]||t('Competency probe','দক্ষতার কাজ')),select('probe'+i,opt('',t('Select result','ফল নির্বাচন করুন'))+[['yes',t('Demonstrated','পেরেছে')],['no',t('Not yet demonstrated','এখনও পারেনি')],['absent',t('Absent','অনুপস্থিত')],['unassessed',t('Unassessed','মূল্যায়ন হয়নি')]].map(([k,str])=>opt(k,str)).join('')))).join('');};
  const learnerName=id=>learner(id).name;
  function assessmentForm(id,cycle){
    if(!s.learners.length)return modal(t('No learners assigned','শিক্ষার্থী নেই'),empty(t('Add a learner first','আগে শিক্ষার্থী যোগ করুন')));
    const cid=cycle?.competency||s.competencies[0]?.id;
    modal(cycle?t('Record reassessment','পুনর্মূল্যায়ন লিখুন'):t('New assessment','নতুন মূল্যায়ন'),
      (cycle?info(learnerName(cycle.learnerId),cname(cid)):field(t('Learner','শিক্ষার্থী'),select('learnerId',learnerOpts(id)))+field(t('Competency','দক্ষতা'),select('competency',compOpts(cid),'data-probe-select')))+
      field(t('Assessment date','মূল্যায়নের তারিখ'),dateInput('date',today(),`max="${today()}" ${cycle?.completedDate?'min="'+e(cycle.completedDate)+'"':''}`))+
      `<fieldset class="cl-probes"><legend>${e(t('Teacher-led probes','শিক্ষকের পরিচালিত কাজ'))}</legend><div data-probes>${probesHTML(cid,!!cycle,cycle?.learnerId||id||s.learners[0]?.id)}</div></fieldset>`+
      `<p class="cl-help">${e(t('Two of three probes marked “not yet demonstrated” trigger a review. Absence and unassessed probes are recorded separately.','তিনটির মধ্যে দুটি কাজ না পারলে তা যাচাইয়ের জন্য চিহ্নিত হয়। অনুপস্থিতি ও মূল্যায়ন না হওয়া আলাদা রাখা হয়।'))}</p>`,
      f=>{const probes=[0,1,2].map(i=>f.get('probe'+i));return cycle?save('reassess',{cycleId:cycle.id,date:f.get('date'),probes}):save('assess',{learnerId:f.get('learnerId'),competency:f.get('competency'),date:f.get('date'),probes,source:'teacher'});},t('Save results','ফল সংরক্ষণ'));
  }
  function review(a){
    const tasks=prompts(a.competency,!!a.cycleId,a.learnerId);
    const labels={yes:t('Demonstrated','পেরেছে'),no:t('Not yet demonstrated','এখনও পারেনি'),absent:t('Absent','অনুপস্থিত'),unassessed:t('Unassessed','মূল্যায়ন হয়নি')};
    modal(t('Assessment evidence','মূল্যায়নের প্রমাণ'),info(learnerName(a.learnerId)+' · '+cname(a.competency),details(a)+'/3 '+t('probes not yet demonstrated.','টি কাজ এখনও পারেনি।'))+
      `<dl class="cl-dl">${a.probes.map((p,i)=>kv(tasks[i]||t('Probe','কাজ')+' '+(i+1),labels[p])).join('')}${kv(t('Recorded','নথিভুক্ত'),dates(a.date,bn))}</dl>`+
      (a.confirmed==null?field(t('Teacher decision','শিক্ষকের সিদ্ধান্ত'),select('decision',opt('yes',t('Confirm learning gap','শেখার ঘাটতি নিশ্চিত করুন'),!!a.flagged)+opt('no',t('No intervention required','সহায়তা প্রয়োজন নেই'),!a.flagged)))+field(t('Reason when overriding the rule','নিয়ম পরিবর্তন করলে কারণ'),textarea('reason',false)):
      info(t('Teacher decision','শিক্ষকের সিদ্ধান্ত'),resultLabel(a)+(a.reason?' · '+a.reason:''))+(canSchedule(a)?b('schedule',t('Schedule recommended activity','প্রস্তাবিত কাজ নির্ধারণ'),a.id,'primary'):'')),
      a.confirmed==null?f=>{const confirmed=f.get('decision')==='yes',reason=String(f.get('reason')).trim();if(confirmed!==a.flagged&&!reason)throw Error(t('Give a reason for overriding the probe result.','ফল পরিবর্তনের কারণ লিখুন।'));return save('confirm',{assessmentId:a.id,confirmed,reason});}:null,t('Save decision','সিদ্ধান্ত সংরক্ষণ'));
  }
  function schedule(a,g){
    const cid=g?.competency||a?.competency,eligible=g?g.learnerIds.filter(lid=>canSchedule(latest(lid,cid))):[];
    if(g&&!eligible.length)return modal(t('Schedule group','দলের সময়সূচি'),empty(t('No members eligible for a new session','কোনও সদস্য নতুন সেশনের জন্য প্রস্তুত নয়'),t('Review confirmations and active interventions for this group.','দলের নিশ্চিত ঘাটতি ও সক্রিয় সেশনগুলি দেখুন।')));
    const rec=s.activities.filter(x=>x.competency===cid);
    modal(t('Schedule an activity','একটি কাজ নির্ধারণ করুন'),info(g?g.name:learnerName(a.learnerId),cname(cid)+' · '+t('Matched to the confirmed gap','নিশ্চিত ঘাটতি অনুযায়ী নির্বাচন'))+
      (g?checks(eligible,eligible):'')+field(t('Recommended activity','প্রস্তাবিত কাজ'),select('activityId',rec.map(x=>opt(x.id,local(x,'title')+' · '+x.minutes+' '+t('min','মিনিট'))).join('')))+field(t('Session date','সেশনের তারিখ'),dateInput('scheduledDate')),
      f=>g?save('groupSchedule',{groupId:g.id,activityId:f.get('activityId'),scheduledDate:f.get('scheduledDate'),learnerIds:f.getAll('member')}):save('schedule',{learnerId:a.learnerId,assessmentId:a.id,activityId:f.get('activityId'),scheduledDate:f.get('scheduledDate')}),t('Confirm schedule','সময়সূচি নিশ্চিত করুন'));
  }
  const checks=(ids,selected)=>`<fieldset class="cl-checks"><legend>${e(t('Group members','দলের সদস্য'))}</legend>${ids.map(id=>`<label><input type="checkbox" name="member" value="${e(id)}" ${selected.includes(id)?'checked':''}><span>${e(learnerName(id))}</span></label>`).join('')}</fieldset>`;
  function groupForm(cid,g){
    const eligible=s.learners.filter(l=>liveGap(latest(l.id,cid))).map(l=>l.id);
    const chosen=g?.learnerIds||eligible.filter(id=>canSchedule(latest(id,cid)));
    modal(g?t('Edit teaching group','দল সম্পাদনা'):t('Confirm teaching group','দল নিশ্চিত করুন'),info(cname(cid),t('Select learners with the same confirmed gap.','একই নিশ্চিত ঘাটতি আছে এমন শিক্ষার্থী বাছুন।'))+
      field(t('Group name','দলের নাম'),`<input name="name" maxlength="80" required value="${e(g?.name||cname(cid)+' '+t('group','দল'))}">`)+checks([...new Set([...eligible,...chosen])],chosen),
      f=>{if(!f.getAll('member').length)throw Error(t('Select at least one learner.','অন্তত একজন শিক্ষার্থী বাছুন।'));return save('group',{name:f.get('name'),competency:cid,learnerIds:f.getAll('member'),...(g?{groupId:g.id}:{})});},t('Save group','দল সংরক্ষণ'));
  }
  function journey(id){
    const l=learner(id),records=[];
    const log=(date,label,detail)=>records.push({date,label,detail});
    s.assessments.filter(a=>a.learnerId===id).forEach(a=>log(a.date,t('Assessment','মূল্যায়ন'),cname(a.competency)+' · '+resultLabel(a)+' · '+details(a)+'/3 '+t('not yet demonstrated','এখনও পারেনি')));
    s.cycles.filter(c=>c.learnerId===id).forEach(c=>{
      log(c.scheduledDate,t('Activity scheduled','কাজ নির্ধারিত'),local(activity(c.activityId),'title'));
      if(c.completedDate)log(c.completedDate,t('Activity completed','কাজ সম্পন্ন'),c.evidence||local(activity(c.activityId),'title'));
      if(c.status==='missed')log(c.missedDate||c.scheduledDate,t('Missed session','সেশন হয়নি'),c.reason||c.barrier||t('Barrier review required','বাধা পর্যালোচনা প্রয়োজন'));
      if(c.status==='reassessed'&&c.reassessmentId){const follow=one(s.assessments,c.reassessmentId);if(follow)log(follow.date,t('Reassessment outcome','পুনর্মূল্যায়নের ফল'),c.remainingGap?t('Difficulty persists','ঘাটতি রয়ে গেছে'):t('Follow-up recorded','পরবর্তী ফল লেখা হয়েছে'));}
    });
    s.attendance.filter(a=>a.learnerId===id).forEach(a=>log(a.date,t('Attendance','উপস্থিতি'),(a.status==='absent'?t('Absent','অনুপস্থিত'):t('Present','উপস্থিত'))+(a.barrier?' · '+a.barrier:'')));
    s.requests.filter(r=>r.learnerId===id).forEach(r=>{log(r.createdDate||r.date||r.createdAt,t('Support requested','সহায়তা চাওয়া হয়েছে'),r.title);for(const h of r.history||[])log(h.date||h.at,t('Administrative action','প্রশাসনিক পদক্ষেপ'),status(h.status)+(h.evidence?' · '+h.evidence:''));});
    const timeline=records.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).map(x=>`<li><small>${e(dates(x.date,bn))}</small><strong>${e(x.label)}</strong><span>${e(x.detail)}</span></li>`).join('');
    const escalations=s.competencies.filter(c=>eligibleForEscalation(s,id,c.id));
    const escalate=escalations.length?info(t('Mentor support recommended','পরামর্শদাতার সহায়তা'),escalations.map(c=>cname(c.id)).join(', ')+' - '+t('Difficulty persisted after two completed cycles.','দুটি চক্রের পরেও ঘাটতি রয়েছে।'))+(ctx.user.role==='headteacher'?b('requests',t('Review support requests','সহায়তার আবেদন'),id,'link'):''):'';
    const flags=issues(l).map(a=>`<div class="cl-focus"><div><strong>${e(cname(a.competency))}</strong><small>${e(resultLabel(a))}</small></div>${pending(a)?b('review',t('Review','যাচাই করুন'),a.id,'link'):canSchedule(a)?b('schedule',t('Schedule activity','কাজ নির্ধারণ'),a.id,'link'):''}</div>`).join('');
    modal(t('Learning journey','শেখার যাত্রা'),`<div class="cl-profile">${who(l)}${pill(t('Grade 3','তৃতীয় শ্রেণি'),'mint')}</div><div class="cl-actions">${b('assess',t('Assess learner','মূল্যায়ন করুন'),id,'primary')}${b('attendance',t('Attendance','উপস্থিতি'),id)}${b('learner',t('Edit learner','সম্পাদনা'),id)}</div>${escalate}${flags?'<h3>'+e(t('Current learning focus','বর্তমান শেখার লক্ষ্য'))+'</h3>'+flags:''}<h3>${e(t('Journey timeline','ঘটনাক্রম'))}</h3>${timeline?'<ol class="cl-timeline">'+timeline+'</ol>':empty(t('No events yet','এখনও নথি নেই'))}`);
  }
  function openCard(a){
    const items=v=>Array.isArray(v)?v:[String(v||'')];
    modal(t('Printable activity card','মুদ্রণযোগ্য কাজের কার্ড'),`<article class="cl-print"><div class="cl-cardmeta"><strong>Shiksha Setu</strong><span>${e(a.id.toUpperCase())}</span></div><h2>${e(local(a,'title'))}</h2><p>${e(cname(a.competency))} · ${e(a.minutes)} ${e(t('minutes','মিনিট'))}</p><h3>${e(t('Materials','উপকরণ'))}</h3><p>${e(items(local(a,'materials')).join(', '))}</p><h3>${e(t('Run the activity','কাজের ধাপ'))}</h3><ol>${items(local(a,'steps')).map(step=>'<li>'+e(step)+'</li>').join('')}</ol><h3>${e(t('Record and revisit','নথি ও পরবর্তী মূল্যায়ন'))}</h3><p>${e(t('Record which learners took part and what they demonstrated. Reassess with equivalent tasks within 14 calendar days of the first activity.','কোন শিক্ষার্থী অংশ নিল এবং কী পারল লিখুন। প্রথম কাজের ১৪ দিনের মধ্যে সমতুল্য কাজ দিয়ে পুনর্মূল্যায়ন করুন।'))}</p></article>${b('print',t('Print activity card','কার্ড ছাপান'),a.id,'primary')}`);
  }
  function attendanceForm(id){
    modal(t('Record attendance','উপস্থিতি লিখুন'),info(learnerName(id),t('Record an observed barrier when one is known.','কোনও বাধা জানা থাকলে তা লিখুন।'))+field(t('Date','তারিখ'),dateInput('date',today(),`max="${today()}"`))+field(t('Attendance','উপস্থিতি'),select('status',opt('present',t('Present','উপস্থিত'))+opt('absent',t('Absent','অনুপস্থিত'))))+field(t('Observed barrier (optional)','দেখা দেওয়া বাধা (ঐচ্ছিক)'),textarea('barrier',false)),f=>save('attendance',{learnerId:id,date:f.get('date'),status:f.get('status'),barrier:f.get('barrier')}));
  }
  function learnerForm(id){
    const l=id?learner(id):null,schoolId=l?.schoolId||ctx.user.schoolId;
    modal(l?t('Edit learner','শিক্ষার্থী সম্পাদনা'):t('Add learner','শিক্ষার্থী যোগ করুন'),info(t('Synthetic classroom','নমুনা শ্রেণিকক্ষ'),t('Use a fictional learner name. All learners in this demo are in Grade 3.','একটি কাল্পনিক নাম দিন। এই ডেমোর সকল শিক্ষার্থী তৃতীয় শ্রেণির।'))+field(t('Fictional name','কাল্পনিক নাম'),`<input name="name" required maxlength="70" value="${e(l?.name||'')}">`)+field(t('Teaching language','শিক্ষার ভাষা'),select('language',opt('bn',t('Bengali','বাংলা'),l?.language!=='en')+opt('en',t('English','ইংরেজি'),l?.language==='en'))),f=>save('learner',{schoolId,name:f.get('name'),language:f.get('language'),...(l?{learnerId:id}:{})}));
  }
  function completionForm(c,missed){
    modal(missed?t('Record missed session','না হওয়া সেশন লিখুন'):t('Complete intervention','কাজ সম্পন্ন করুন'),info(learnerName(c.learnerId),local(activity(c.activityId),'title'))+field(t('Session date','সেশনের তারিখ'),dateInput('date',today(),`max="${today()}"`))+field(missed?t('Reason or observed barrier','কারণ বা দেখা দেওয়া বাধা'):t('Evidence of delivery','কাজ সম্পন্ন করার প্রমাণ'),textarea('note')),f=>save(missed?'miss':'complete',{cycleId:c.id,date:f.get('date'),[missed?'reason':'evidence']:f.get('note')}));
  }
  function transfer(){
    modal(t('Classroom data exchange','শ্রেণির তথ্য আদানপ্রদান'),info(t('Synthetic records only','শুধু নমুনা তথ্য'),t('Download this classroom’s records or a sample file. The importer validates the entire batch before saving.','শ্রেণির নথি বা নমুনা ফাইল ডাউনলোড করুন। সঞ্চয়ের আগে পুরো ফাইল যাচাই করা হয়।'))+
    field(t('Dataset','তথ্যের ধরন'),select('dataset',opt('assessments',t('Assessments','মূল্যায়ন'),page==='assessments')+opt('roster',t('Learner register','শিক্ষার্থী তালিকা'),page==='learners')))+
    field(t('Download format','ডাউনলোড ফরম্যাট'),select('format',opt('csv','CSV')+opt('json','JSON')))+
    `<div class="cl-actions">${b('export',t('Export records','নথি রপ্তানি'))}${b('sample',t('Download sample','নমুনা ডাউনলোড'))}</div><hr>`+
    field(t('Import a CSV or JSON file','CSV বা JSON ফাইল নির্বাচন করুন'),'<input required type="file" name="file" accept=".csv,.json,application/json,text/csv">'),
    async f=>{const file=f.get('file');if(!file||file.size>1024*1024)throw Error(t('Select a file under 1 MB.','১ এমবির ছোট ফাইল দিন।'));let rows=await readRows(file);if(!rows.length)throw Error(t('The file contains no records.','ফাইলে কোনও নথি নেই।'));if(f.get('dataset')==='roster'){rows=rows.map(r=>({name:r.name,language:r.language||'bn',schoolId:r.schoolId||ctx.user.schoolId}));return save('rosterImport',{rows});}rows=rows.map(r=>({learnerId:r.learnerId,competency:r.competency,date:r.date,...(r.schoolId?{schoolId:r.schoolId}:{}),...(r.grade?{grade:r.grade}:{}),...(r.language?{language:r.language}:{}),probes:Array.isArray(r.probes)?r.probes:[r.probe1,r.probe2,r.probe3],source:r.source||'register-import',...(r.rubric?{rubric:r.rubric}:{})}));return save('import',{rows});},t('Validate and import','যাচাই ও আমদানি'));
  }
  function download(sample){
    const values=new FormData(overlay.querySelector('form')),roster=values.get('dataset')==='roster',csv=values.get('format')==='csv';
    const header=roster?['schoolId','name','language']:['schoolId','learnerId','grade','language','date','competency','rubric','probe1','probe2','probe3','result','source'];
    let rows;
    if(roster)rows=sample?[{schoolId:ctx.user.schoolId,name:'Demo Learner',language:'bn'}]:s.learners.map(l=>({schoolId:l.schoolId,name:l.name,language:l.language}));
    else rows=(sample?[{learnerId:s.learners[0]?.id||'l001',schoolId:ctx.user.schoolId,competency:s.competencies[0]?.id||'READ-WORD',date:today(),rubric:'FLN-PILOT-1',probes:['no','no','yes'],source:'import',flagged:true}]:s.assessments).map(a=>({schoolId:a.schoolId,learnerId:a.learnerId,grade:3,language:learner(a.learnerId).language||'bn',date:a.date,competency:a.competency,rubric:a.rubric,probe1:a.probes[0],probe2:a.probes[1],probe3:a.probes[2],result:a.flagged?'flagged':a.level==null?'incomplete':'recorded',source:a.source}));
    const encode=v=>{const x=String(v??'');return '"'+(/^[=+@\-\t\r]/.test(x)?"'":'')+x.replace(/"/g,'""')+'"';};
    const content=csv?'\uFEFF'+[header,...rows.map(row=>header.map(h=>row[h]))].map(cols=>cols.map(encode).join(',')).join('\r\n'):JSON.stringify(rows,null,2);
    const url=URL.createObjectURL(new Blob([content],{type:csv?'text/csv;charset=utf-8':'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='shiksha-setu-'+(roster?'roster':'assessments')+(sample?'-sample':'')+(csv?'.csv':'.json');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const actions={
    close:()=>overlay.querySelector('dialog')?.close(),requests:()=>ctx.go('requests'),journey,assess:id=>assessmentForm(id),review:id=>review(one(s.assessments,id)),
    schedule:id=>schedule(one(s.assessments,id)),group:cid=>groupForm(cid),editgroup:id=>{const g=one(s.groups,id);groupForm(g.competency,g);},
    groupschedule:id=>schedule(null,one(s.groups,id)),card:id=>openCard(activity(id)),print:()=>window.print(),attendance:attendanceForm,learner:learnerForm,
    complete:id=>completionForm(one(s.cycles,id),false),miss:id=>completionForm(one(s.cycles,id),true),reassess:id=>assessmentForm(null,one(s.cycles,id)),
    transfer,export:()=>download(false),sample:()=>download(true),
    schedulepicker:()=>{const list=s.learners.flatMap(l=>latestFor(l).filter(canSchedule));modal(t('Choose a confirmed gap','নিশ্চিত ঘাটতি বাছুন'),list.length?list.map(a=>`<div class="cl-focus"><div><strong>${e(learnerName(a.learnerId))}</strong><small>${e(cname(a.competency))}</small></div>${b('schedule',t('Choose','বাছুন'),a.id,'link')}</div>`).join(''):empty(t('No confirmed gaps awaiting scheduling','সময় নির্ধারণের মতো নিশ্চিত ঘাটতি নেই'),t('Review assessment results to confirm a learning gap.','ঘাটতি নিশ্চিত করতে মূল্যায়নের ফল যাচাই করুন।')));}
  };
  host.addEventListener('click',ev=>{const button=ev.target.closest('[data-cl]');if(button&&host.contains(button)){try{actions[button.dataset.cl]?.(button.dataset.id);}catch(err){fail(err.message);}}});
  overlay.addEventListener('change',ev=>{if(ev.target.matches('[data-probe-select],select[name="learnerId"]')&&overlay.querySelector('[data-probes]')){const f=new FormData(ev.target.form);overlay.querySelector('[data-probes]').innerHTML=probesHTML(f.get('competency'),false,f.get('learnerId'));}});
  overlay.addEventListener('submit',async ev=>{ev.preventDefault();const form=ev.target,button=form.querySelector('[type="submit"]');if(!button||button.disabled||!formHandler)return;button.disabled=true;try{await formHandler(new FormData(form));}catch(err){fail(err.message);}finally{button.disabled=false;}});
}

async function readRows(file){
  const raw=(await file.text()).replace(/^\uFEFF/,'').trim();
  if(/\.json$/i.test(file.name)||raw.startsWith('[')){const rows=JSON.parse(raw);if(!Array.isArray(rows)||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('Expected a JSON array of records.');return rows;}
  const table=[];let row=[],cell='',quoted=false;
  for(let i=0;i<raw.length;i++){const ch=raw[i];if(ch==='"'){if(quoted&&raw[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(!quoted&&ch===','){row.push(cell.trim());cell='';}else if(!quoted&&(ch==='\r'||ch==='\n')){if(ch==='\r'&&raw[i+1]==='\n')i++;row.push(cell.trim());if(row.some(Boolean))table.push(row);row=[];cell='';}else cell+=ch;}
  if(quoted)throw Error('Unclosed quoted CSV field.');row.push(cell.trim());if(row.some(Boolean))table.push(row);
  const head=table.shift()||[];if(new Set(head).size!==head.length)throw Error('Each CSV column needs a unique heading.');
  return table.map((cols,i)=>{if(cols.length!==head.length)throw Error('Column count differs on row '+(i+2)+'.');return Object.fromEntries(head.map((h,j)=>[h,cols[j]]));});
}
