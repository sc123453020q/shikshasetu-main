import * as client from './client.js';
import {renderClassroom} from './classroom.js';
import {renderOperations} from './operations.js';
import {renderJudge} from './judge.js';
import {renderTimeLog} from './time-log.js';

const app=document.querySelector('#app');
let lang=localStorage.getItem('setu-language') || 'en';
let view=null, page='overview', noticeTimer;
const t=(en,bn)=>lang==='bn'?bn:en;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const glyph={
 menu:'M3 6h18M3 12h18M3 18h18',overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 learners:'M16 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2 M14 7a4 4 0 11-8 0 4 4 0 018 0 M17 5a3 3 0 010 6 M19 15a4 4 0 012 4',
 assessments:'M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 12h8 M8 16h5',groups:'M4 3h6v6H4z M14 15h6v6h-6z M4 15h6v6H4z M7 9v6 M7 12h10v3',
 interventions:'M4 6h16v15H4z M8 3v5 M16 3v5 M4 11h16 M8 15l2 2 4-4',
 activities:'M3 4c4-1 7 0 9 2 2-2 5-3 9-2v14c-4-1-7 0-9 2-2-2-5-3-9-2z M12 6v14',
 requests:'M3 5h18v12h-9l-5 4v-4H3z M7 9h10 M7 13h6',schools:'M3 21h18 M5 21V9l7-5 7 5v12 M10 21v-6h4v6 M8 10h1 M15 10h1',insights:'M3 3v18h18 M7 16v-4 M12 16V7 M17 16v-6',judge:'M5 4h14v16H5z M10 8l5 4-5 4z',
 online:'M3 9a15 15 0 0118 0 M6 13a10 10 0 0112 0 M10 17a4 4 0 014 0 M12 20h.01',offline:'M3 3l18 18 M3 9a14 14 0 014-2 M12 6a14 14 0 019 3 M6 13a10 10 0 015-2 M10 17a4 4 0 014 0',right:'M9 5l7 7-7 7',swap:'M3 8h16l-3-3 M21 16H5l3 3',map:'M4 4l5 2 6-2 5 2v14l-5-2-6 2-5-2z M9 6v14 M15 4v14',lang:'M3 5h12 M9 3v2 M6 7c1 4 4 7 7 8 M13 6c-1 4-4 8-9 10 M13 21l4-11 4 11 M15 17h4',clock:'M21 12a9 9 0 11-18 0 9 9 0 0118 0 M12 7v5l3 2',login:'M4 4h9v4 M13 16v4H4z M10 12h11 M17 8l4 4-4 4'};
const icon=k=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(glyph[k]||glyph.overview)+'"/></svg>';
const brand='<span class="brandmark"><svg viewBox="0 0 40 36" fill="none" aria-hidden="true"><path d="M2 26h36M4 23V12m32 11V12M5 14c8 1 13 5 15 12 2-7 7-11 15-12M5 10c7 0 12 3 15 8 3-5 8-8 15-8" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><circle cx="20" cy="5" r="3.4" fill="#d8a45d"/></svg>Shiksha Setu</span>';
const labels={overview:['Overview','এক নজরে'],learners:['Learners','শিক্ষার্থী'],assessments:['Assessments','মূল্যায়ন'],groups:['Learning groups','শিক্ষণ দল'],interventions:['Interventions','সহায়তা সেশন'],activities:['Activity library','কার্যক্রম ভাণ্ডার'],requests:['Support requests','সহায়তার আবেদন'],insights:['Impact & insights','ফলাফল ও বিশ্লেষণ'],schools:['Schools','বিদ্যালয়'],judge:['Judge walkthrough','বিচারকের ডেমো']};
const roles={teacher:['Teacher','শিক্ষক'],headteacher:['Headteacher','প্রধান শিক্ষক'],mentor:['Cluster mentor','ক্লাস্টার মেন্টর'],block:['Block official','ব্লক আধিকারিক'],admin:['Administrator','প্রশাসক']};
const label=k=>t(...labels[k]);
function notice(message){const el=document.querySelector('#notice');el.textContent=message;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el.textContent='',4500);}
function allowed(){return ['teacher','headteacher'].includes(view?.user.role)?Object.keys(labels):['overview','requests','insights','schools','judge'];}
async function run(fn){try{await fn();}catch(e){notice(e.message);}}
function go(id){const next=allowed().includes(id)?id:'overview';if(location.hash!=='#'+next){location.hash=next;}else{page=next;draw();}}
function navFromLocation(){page=allowed().includes(location.hash.slice(1))?location.hash.slice(1):'overview';draw();window.scrollTo(0,0);}
window.addEventListener('hashchange',()=>{if(view)navFromLocation();});
function setLang(){lang=lang==='en'?'bn':'en';localStorage.setItem('setu-language',lang);document.documentElement.lang=lang;draw();}
async function refresh(){view=await client.getView();draw();return view;}
async function mutate(type,payload){const result=await client.mutate(type,payload);await refresh();return result;}
async function switchRole(role){await client.login(role,'SetuDemo3!');await refresh();if(!allowed().includes(page))go('overview');}
async function resetDemo(){await client.reset();await refresh();notice(t('Fresh judge workspace opened.','নতুন ডেমো চালু হয়েছে।'));}
function dialog(title,content){
  document.querySelector('.shell-dialog')?.remove();
  const d=document.createElement('dialog');d.className='shell-dialog';d.innerHTML='<h2>'+esc(title)+'</h2>'+content;document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d;
}
function accountMenu(){
  const d=dialog(t('Demo accounts','ডেমো অ্যাকাউন্ট'),'<p>'+t('Changes stay in this judge workspace when you switch roles.','ভূমিকা বদলালেও এই ডেমোর তথ্য সংরক্ষিত থাকবে।')+'</p><label>'+t('Role','ভূমিকা')+'<select>'+Object.entries(roles).map(([k,v])=>'<option value="'+k+'" '+(view.user.role===k?'selected':'')+'>'+t(...v)+'</option>').join('')+'</select></label><div class="dialog-actions"><button class="primarybtn" data-choice="switch">'+t('Use role','ভূমিকা বদলান')+'</button><button class="ghostbtn" data-choice="logout">'+t('Sign out','সাইন আউট')+'</button><button class="ghostbtn" data-choice="close">'+t('Close','বন্ধ')+'</button></div>');
  d.onclick=e=>run(async()=>{const choice=e.target.closest('button')?.dataset.choice;if(!choice)return;if(choice==='switch')await switchRole(d.querySelector('select').value);if(choice==='logout'){await client.logout();view=null;history.replaceState(null,'',location.pathname);draw();}d.close();});
}
function syncMenu(){
  const s=client.getSyncStatus();
  const d=dialog(t('Classroom sync','শ্রেণিকক্ষ সিঙ্ক'),'<p>'+esc(s.pending)+' '+t('entries waiting to sync.','টি এন্ট্রি সিঙ্কের অপেক্ষায়।')+'</p>'+s.conflicts.map(c=>'<section class="sync-item"><strong>'+esc(c.type)+'</strong><p>'+esc(c.message)+'</p><button data-retry="'+esc(c.id)+'" class="ghostbtn">'+t('Retry after review','পর্যালোচনার পর চেষ্টা করুন')+'</button> <button data-discard="'+esc(c.id)+'" class="ghostbtn">'+t('Discard entry','এন্ট্রি বাদ দিন')+'</button></section>').join('')+'<div class="dialog-actions"><button class="primarybtn" data-sync>'+t('Sync now','এখন সিঙ্ক করুন')+'</button><button class="ghostbtn" data-close>'+t('Close','বন্ধ')+'</button></div>');
  d.onclick=e=>run(async()=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-close'))return d.close();if(b.dataset.retry)await client.retryConflict(b.dataset.retry);else if(b.dataset.discard){if(!confirm(t('Discard this unsynced change?','এই পরিবর্তনটি বাদ দেবেন?')))return;await client.discardConflict(b.dataset.discard);}else await client.sync();d.close();await refresh();});
}
function syncBadge(){const b=document.querySelector('#sync-status');if(!b)return;const s=client.getSyncStatus();const msg=s.conflicts.length?t('Review conflict','দ্বন্দ্ব দেখুন'):s.pending?s.pending+' '+t('pending','অপেক্ষমাণ'):s.online?t('Online','অনলাইন'):t('Offline','অফলাইন');b.innerHTML=icon(s.online?'online':'offline')+'<span>'+esc(msg)+'</span>';b.setAttribute('aria-label',msg+' · '+t('Sync settings','সিঙ্ক সেটিংস'));}
window.addEventListener('setu-sync',syncBadge);
function link(k){return '<button class="rail-link" data-go="'+k+'" '+(page===k?'aria-current="page"':'')+'>'+icon(k)+esc(label(k))+'</button>';}
function draw(){
  document.documentElement.lang=lang;
  if(!view){entry();return;}
  const user=view.user;const school=(view.schools||[]).find(x=>x.id===user.schoolId);
  if(!allowed().includes(page))page='overview';
  const groups=[[t('Workspace','কর্মক্ষেত্র'),['overview','learners','assessments','groups','interventions','activities']],[t('Coordination','সমন্বয়'),['requests','insights','schools']]];
  app.innerHTML='<div class="app-frame"><button class="mobile-shade" aria-label="Close navigation" data-shell="menu"></button><aside class="rail">'+brand+'<div class="scope"><span class="scope-icon">'+icon('map')+'</span><span>'+t('West Bengal pilot','পশ্চিমবঙ্গ পাইলট')+'<small>'+t('Grade 3 · Foundational learning','তৃতীয় শ্রেণি · বুনিয়াদি শিক্ষা')+'</small></span></div><nav>'+groups.map(([g,keys])=>'<div class="nav-label">'+esc(g)+'</div>'+keys.filter(k=>allowed().includes(k)).map(link).join('')).join('')+'</nav><div class="rail-foot"><div class="rail-profile"><span class="role-avatar">'+esc(user.name.split(" ").map(v=>v[0]).slice(0,2).join(""))+'</span><span>'+esc(user.name)+'<small>'+t(...roles[user.role])+'</small></span><button data-shell="account" aria-label="'+t('Switch demo role','ভূমিকা বদলান')+'" title="'+t('Switch demo role','ভূমিকা বদলান')+'">'+icon('swap')+'</button></div></div></aside><div class="canvas"><header class="topbar"><button class="utility mobile-menu" data-shell="menu" aria-label="Navigation">'+icon('menu')+'</button><div class="crumb"><span>'+esc(school?.name||t('Pilot workspace','পাইলট কর্মক্ষেত্র'))+'</span>'+icon('right')+'<strong>'+esc(label(page))+'</strong></div><div class="utilities"><button id="sync-status" class="utility status" data-shell="sync"></button><button class="utility lang" data-shell="lang">'+icon('lang')+(lang==='en'?'বাংলা':'English')+'</button><button class="utility demo" data-go="judge" aria-label="Judge walkthrough">'+icon('judge')+'<span>'+t('Judge demo','বিচারকের ডেমো')+'</span></button></div></header><main tabindex="-1" class="main-pane" id="main"></main><footer class="workspace-foot"><span class="synth">'+t('Synthetic demonstration data','কাল্পনিক ডেমো তথ্য')+'</span><span>Team Anvaya · India @ 71/100</span></footer></div></div>';
  app.onclick=e=>{const b=e.target.closest('[data-shell],[data-go]');if(!b)return;if(b.dataset.go)return go(b.dataset.go);const k=b.dataset.shell;if(k==='menu')app.firstElementChild.classList.toggle('menu-open');if(k==='lang')setLang();if(k==='account')accountMenu();if(k==='sync')syncMenu();};
  syncBadge();
  const root=document.querySelector('#main');const ctx={root,view,user,lang,t,go,mutate,refresh,notice,switchRole,resetDemo};
  if(page==='judge')renderJudge(ctx);else if(['learners','assessments','groups','activities','interventions'].includes(page))renderClassroom(ctx,page);else renderOperations(ctx,page);
  if(page==='overview' && user.role==='teacher')renderTimeLog(ctx,root);
  document.title=label(page)+' · Shiksha Setu';
}
function entry(){
  app.innerHTML='<div class="entry"><header class="entry-head">'+brand+'<button class="utility lang" id="lang-entry">'+icon('lang')+(lang==='en'?'বাংলা':'English')+'</button></header><main id="main" class="entry-body"><section><div class="entry-context">'+t('West Bengal · Grade 3 pilot','পশ্চিমবঙ্গ · তৃতীয় শ্রেণির পাইলট')+'</div><h1 class="entry-title">'+t('From a learning gap<br>to <em>classroom action.</em>','শেখার ঘাটতি থেকে<br><em>শ্রেণিকক্ষের সহায়তায়।</em>')+'</h1><p class="entry-lead">'+t('Find the skill a learner needs, plan the next small-group session and follow school support through to verification.','শিক্ষার্থীর প্রয়োজনীয় দক্ষতা চিহ্নিত করুন, ছোট দলের সেশন পরিকল্পনা করুন এবং বিদ্যালয়ের সহায়তা যাচাই করুন।')+'</p><svg class="entry-diagram" viewBox="0 0 550 95" aria-hidden="true" fill="none"><g stroke="currentColor" stroke-width="2"><path d="M0 77h550M0 85h550M22 76V55m51 21V43m51 33V19m51 57V43m51 33V53m51 23V42m51 34V19m51 57V43m51 33V54m51 22V43m51 33V19"/><path d="M0 57q63 1 124-38 103 73 204 0 103 73 204 0l18 9"/></g><g fill="#bf904d"><circle cx="124" cy="12" r="4"/><circle cx="328" cy="12" r="4"/><circle cx="532" cy="12" r="4"/></g></svg></section><section class="entry-panel"><div class="entry-context">'+t('Judge demo mode','বিচারকের ডেমো')+'</div><h2>'+t('Enter the pilot','পাইলটে প্রবেশ করুন')+'</h2><p>'+t('Explore 10 schools and 300 synthetic learners in your own demonstration workspace.','নিজস্ব ডেমো কর্মক্ষেত্রে ১০টি বিদ্যালয় ও ৩০০ কাল্পনিক শিক্ষার্থী দেখুন।')+'</p><button class="primarybtn" id="start-judge">'+icon('judge')+t('Start guided walkthrough','নির্দেশিত ডেমো শুরু করুন')+'</button><button class="ghostbtn" id="open-dashboard">'+icon('overview')+t('Open teacher dashboard','শিক্ষকের ড্যাশবোর্ড খুলুন')+'</button><hr><details><summary>'+t('Sign in with a demo account','ডেমো অ্যাকাউন্টে সাইন ইন')+'</summary><form class="entry-form"><label>'+t('Username','ব্যবহারকারীর নাম')+'<input name="username" value="teacher" required autocomplete="username"></label><label>'+t('Demo password','ডেমো পাসওয়ার্ড')+'<input name="password" value="SetuDemo3!" type="password" required autocomplete="current-password"></label><p>teacher · headteacher · mentor · block · admin<br>'+t('Password','পাসওয়ার্ড')+' <code>SetuDemo3!</code></p><button class="primarybtn">'+t('Sign in','সাইন ইন')+'</button></form></details></section></main><footer class="entry-bottom"><span>India @ 71/100 Challenge · Techfest, IIT Bombay</span><span class="synth">'+t('Synthetic pilot · Team Anvaya','কাল্পনিক পাইলট · টিম অন্বয়া')+'</span></footer></div>';
  app.onclick=null;
  document.querySelector('#lang-entry').onclick=setLang;
  async function enter(username,password,target){const buttons=app.querySelectorAll('button');buttons.forEach(x=>x.disabled=true);try{await client.login(username,password);view=await client.getView();page=target;history.replaceState(null,'','#'+target);draw();}catch(error){buttons.forEach(x=>x.disabled=false);notice(error.message);}}
  document.querySelector('#start-judge').onclick=()=>enter('teacher','SetuDemo3!','judge');
  document.querySelector('#open-dashboard').onclick=()=>enter('teacher','SetuDemo3!','overview');
  app.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);enter(f.get('username'),f.get('password'),'overview');};
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelector('.app-frame')?.classList.remove('menu-open');});
try{view=await client.getView();navFromLocation();}catch{entry();}

