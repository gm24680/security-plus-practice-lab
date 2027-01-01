import {bank,topics,objectives,domains} from './bank.mjs';
import {domainOf,examCounts,question,topic,poolFor,missed,score,fresh,begin,current,select,grade,advance,correct,shuffled,objectiveKeys,objectiveRange,rangeKind} from './engine.mjs';
import {icon} from './icons.mjs';
import {flashcards,cardTypes,flashDomain,flashObjective} from './flashcards.mjs';
import {setupPracticeExams} from './practice-exams.mjs';
const $=sel=>document.querySelector(sel);
const screen=$('#screen'),modal=$('#modal');
import {connect,save as queue,paintStatus} from './sync.mjs';
import {freshExams} from './exam-attempts.mjs';
const loaded=await connect(()=>({practice:s,exams}));
let s=loaded?.practice??fresh();
const exams=loaded?.exams??freshExams();
if(location.hash==='#progress'){
 s.page='progress';
 history.replaceState(null,'',location.pathname+location.search);
}
if(location.hash==='#exams')s.page='exams';
let last=Date.now();
const day=time=>new Date(time).toISOString().slice(0,10);
function save(){
 const now=Date.now(), key=day(now);
 s.days[key]=(s.days[key]||0)+Math.min(60,Math.max(0,Math.round((now-last)/1000)));
 last=now;
 queue();
}
document.addEventListener('visibilitychange',()=>{last=Date.now();});
function activity(){
 const days=Object.keys(s.days).sort().reverse();
 let date=Date.now(), streak=0;
 if(!(day(date) in s.days))date-=86400000;
 while(day(date) in s.days){streak++;date-=86400000;}
 const duration=n=>Math.floor(n/60)+'m '+n%60+'s';
 return `<section class="panel sheet"><h2>Study activity</h2><p>${duration(Object.values(s.days).reduce((a,b)=>a+b,0))} total · ${streak} day streak</p>
 <details><summary>Daily activity (UTC)</summary>${days.map(d=>`<p>${d} · ${duration(s.days[d])}</p>`).join('')}</details>
 <details><summary>Answer history (${s.history.length})</summary>${s.history.slice().reverse().map((x,i)=>`<p>${x.at===null?'Imported · date unknown':new Date(x.at).toLocaleString()} · ${nameOf(x.kind)} · ${correct(x)?'Correct':'Missed'} · ${button('history:'+(s.history.length-i-1),x.id,'link')}</p>`).join('')}</details></section>`;
}
const count=(n,noun='question')=>`${n} ${noun}${n===1?'':'s'}`;
const nameOf=kind=>kind==='legacy'?'Last answer':domains[kind]?'Domain '+kind+'.0':kind==='exam'?'Exam mix':kind?.startsWith('range-')?kind.slice(6).replace('-','–')+' objective test':topic[kind]?.name || objectives[kind] || (kind==='mixed'?'Mixed quiz':'Missed questions');
const active=()=>s.session&&!s.session.done;
const pct=n=>n==null?'—':n+'%';
const objLabel=t=>t.block?`${t.objective} <span>·</span> ${t.block}`:`${t.objective}`;
const topicIcon=t=>`<span class="tile ${t.color}">${icon(t.icon,23)}</span>`;
const bar=value=>`<div class="bar"><span style="width:${value||0}%"></span></div>`;
const button=(action,label,cls='secondary',attrs='')=>`<button class="${cls}" data-act="${action}" ${attrs}>${label}</button>`;
const navButtons=[['practice','Practice','grid'],['exams','Exams','book'],['flashcards','Flashcards','cards'],['progress','Progress','progress'],['missed','Missed','missed']];
function header(){
 const nav=s.page==='quiz'?'practice':s.page;
 const n=missed(s).length;
 $('#header').innerHTML=`<div class="wrap top">
 <button class="brand" data-act="go:practice" aria-label="Security+ practice home"><img src="mark.svg" width="32" height="36" alt="">Security+<span>SY0-701</span></button>
 <nav aria-label="Main">${navButtons.map(([key,title,ic])=>button('go:'+key,icon(ic,18)+title+(key==='missed'?`<span class="counter">${n}</span>`:''),'navitem',nav===key?'aria-current="page"':'')).join('')}</nav>
 <div class="prefs">${button('about',`<span class="drive">${icon('local',18)}</span><span id="saveStatus"></span>`,'saveState','title="Course and storage details"')}
 ${button('theme',icon(s.mode==='dark'?'sun':'moon'), 'square',`aria-label="Switch to ${s.mode==='dark'?'light':'dark'} mode"`)}</div></div>`;
}
const sourceLink=()=>`<a class="sourceLink" href="security-plus-lab.tar.gz" download="security-plus-lab.tar.gz">${icon('code',16)} Download source</a>`;
const foot=()=>`<footer>${button('about',icon('book',16)+' Course &amp; storage details','link muted')}${sourceLink()}</footer>`;
function dropdown(id,label,items,value,extra=''){
 return `<label class="select ${id}">${extra}<select id="${id}" aria-label="${label}">${items.map(([key,text])=>`<option value="${key}" ${key==value?'selected':''}>${text}</option>`).join('')}</select>${icon('down',17)}</label>`;
}
const objectiveOptions=()=>objectiveKeys.map(key=>[key,`${key} · ${objectives[key]}`]);
const selectedRange=()=>objectiveRange(s.rangeFrom,s.rangeTo);
const selectedKind=()=>rangeKind(s.rangeFrom,s.rangeTo);
function rangePicker(context){
 const total=poolFor(s,selectedKind()).length;
 return `<section class="rangePicker" aria-label="Objective range"><div><p class="eyebrow">Targeted study</p><h2>Choose objective blocks</h2><p>Build one study set from consecutive objectives.</p></div><div class="rangeControls">
 ${dropdown('rangeFrom','First objective',objectiveOptions(),s.rangeFrom)}<span class="rangeWord">through</span>${dropdown('rangeTo','Last objective',objectiveOptions(),s.rangeTo)}
 ${context==='quiz'?button('range-start',icon('target',18)+`Start ${total}-question test`,'primary'):button('flash-scope',s.flash.scope==='range'?`Studying ${s.rangeFrom}–${s.rangeTo} · Show all`:`Use ${s.rangeFrom}–${s.rangeTo}`,'primary')}</div></section>`;
}
function hero(){
 const a=active(),session=s.session;
 const steps=session?.steps,position=session?.index+1;
 return `<section class="hero ${a?'resume':''}">
 <div class="art"></div><div class="intro">
 ${a?`<p class="eyebrow">Quiz in progress</p><h1>${nameOf(session.kind)}</h1><p>Question ${position} of ${steps.length} · ${steps.filter(correct).length} correct</p>
 <div class="actions">${button('go:quiz','Resume quiz','primary')}${button('new','New quiz','secondary')}</div>`:
 `<h1>Mixed quiz</h1><p>${bank.length} generated drills across all 5 domains and ${Object.keys(objectives).length} objectives.</p>
 <div class="actions">${dropdown('length','Mixed quiz length',[[10,'10 questions'],[20,'20 questions'],[40,'40 questions'],[60,'60 questions'],[bank.length,bank.length+' questions']],s.length)}
 ${button('start:mixed',icon('shuffle',19)+'Start quiz','primary')}${button('exam-info',icon('target',18)+'Exam mix','secondary examInfo')}</div>`}
 </div></section>`;
}
function card(t){
 const items=poolFor(s,t.id),stat=score(s,items);
 const status=stat.seen?`<span class="accuracy">${pct(stat.accuracy)} correct</span>`:'Not started';
 return `<button data-act="start:${t.id}" class="card" title="${t.description}">
 ${topicIcon(t)}<span class="obj">${objLabel(t)}</span><span class="chev">${icon('chev',19)}</span>
 <strong>${t.name}</strong><span class="meta">${count(items.length)}<b>·</b>${status}</span>
 </button>`;
}
function practice(){
 const shown=topics.filter(t=>t.objective.startsWith(s.filter==='all'?'':s.filter));
 const groups=Object.entries(domains).map(([id,d])=>{
   const selected=shown.filter(t=>t.objective[0]===id);
   if(!selected.length)return '';
   const key=s.filter==='2.3'?'2.3':id;
   const total=poolFor(s,key).length;
   return `<section class="courseGroup" aria-label="${d.title}">
    <div class="groupHead"><h3><span class="objCode">${key==='2.3'?key:id+'.0'}</span>${key==='2.3'?objectives[key]:d.title}</h3>
    <div class="groupTools">${key==='2.3'?'':`<span class="muted">${d.weight}% of exam</span>`}
     ${button('start:'+key,'Practice all ('+total+')','link practiceAll',`aria-label="Practice all ${total} questions in ${key==='2.3'?'2.3':'domain '+id}"`)}</div></div>
    <div class="cards ${s.layout} ${selected.length===4?'four':''}">${selected.map(card).join('')}</div></section>`;
 }).join('');
 return `<div class="wrap home">${hero()}
 <section class="panel exam-entry"><div><span class="tile violet">${icon('book',22)}</span>
 <div><h2>Professor Messer practice exams</h2><p>Optional · Bring your own PDF</p></div></div>
 ${button('go:exams','Open practice exams')}</section>
 <div class="sectionTitle"><h2>Practice by topic</h2>
 <div class="tools">${dropdown('filter','Filter topics',[['all','All topics'],['1','Domain 1'],['2','Domain 2'],['2.3','2.3 only'],['3','Domain 3'],['4','Domain 4'],['5','Domain 5']],s.filter,icon('filter',17))}
 <div class="views" role="group" aria-label="Topic layout">${['grid','list'].map(v=>button('layout:'+v,icon(v,17),'switch',`aria-label="${v==='grid'?'Grid':'List'} view" aria-pressed="${s.layout===v}"`)).join('')}</div>
 </div></div>
 ${rangePicker('quiz')}${groups}
 ${foot()}</div>`;
}
const flashPool=()=>{const range=new Set(selectedRange());return flashcards.filter(c=>(s.flash.type==='all'||c.type===s.flash.type)&&(s.flash.domain==='all'||flashDomain(c)===s.flash.domain)&&(s.flash.scope!=='range'||range.has(flashObjective(c))));};
function ensureFlashOrder(force=false){
 const ids=flashPool().map(c=>c.id);
 if(force||s.flash.order.length!==ids.length||s.flash.order.some(id=>!ids.includes(id))){
   s.flash.order=shuffled(ids);s.flash.index=0;s.flash.flipped=false;
 }
 if(s.flash.index>=s.flash.order.length)s.flash.index=0;
}
const flashStat=(pool=flashPool())=>({known:pool.filter(c=>s.flash.known[c.id]).length,total:pool.length});
function flashcardsPage(){
 ensureFlashOrder();
 const pool=flashPool(),stat=flashStat(pool);
 const card=flashcards.find(c=>c.id===s.flash.order[s.flash.index]);
 const domainOptions=[['all','All domains'],...Object.keys(domains).map(id=>[id,'Domain '+id])];
 return `<div class="wrap flashPage">
 <div class="flashTop"><div><p class="eyebrow">Recall practice</p><h1>Flashcards</h1><p>Acronyms and vocabulary from all 28 SY0-701 objectives.</p></div>
 <div class="flashStats"><strong>${stat.known}</strong><span>Known</span><strong>${stat.total-stat.known}</strong><span>To learn</span></div></div>
 <div class="flashTools">${dropdown('flashType','Card type',Object.entries(cardTypes),s.flash.type)}
 ${dropdown('flashDomain','Card domain',domainOptions,s.flash.domain)}
 ${button('flash-shuffle',icon('shuffle',17)+'Shuffle','secondary')}</div>
 ${rangePicker('flash')}
 ${card?`<section class="studyArea">
  <button class="flashcard ${s.flash.flipped?'is-flipped':''}" data-act="flash-flip" aria-label="${s.flash.flipped?'Showing answer. Flip to term':'Showing term. Flip to answer'}">
   <span class="flashKind">${card.type==='acronym'?'Acronym':'Vocabulary'} · Objective ${flashObjective(card)}</span>
   <span class="flashPrompt">${s.flash.flipped?card.answer:card.term}</span>
   ${s.flash.flipped?`<span class="flashNote">${card.note}</span>`:`<span class="flashHint">${icon('rotate',18)} Tap to reveal</span>`}
  </button>
  <div class="flashProgress"><span>Card ${s.flash.index+1} of ${stat.total}</span>${bar(100*(s.flash.index+1)/stat.total)}<span>${stat.known} known</span></div>
  <div class="flashActions">${button('flash-mark:learn',icon('missed',18)+'Study again','secondary',s.flash.flipped?'':'disabled')}
  ${button('flash-mark:known',icon('check',18)+(s.flash.known[card.id]?'Known':'Mark known'),'primary',s.flash.flipped?'':'disabled')}</div>
 </section>`:`<div class="panel empty"><h2>No cards match</h2><p>Choose a different card type or domain.</p></div>`}
 <section class="deckOverview"><h2>Deck overview</h2><div class="deckRows">
 ${['acronym','vocab'].map(type=>{const cards=flashcards.filter(c=>c.type===type),known=cards.filter(c=>s.flash.known[c.id]).length;return `<button data-act="flash-deck:${type}"><span class="tile ${type==='acronym'?'violet':'blue'}">${icon(type==='acronym'?'key':'book',22)}</span><span><strong>${cardTypes[type]}</strong><small>${cards.length} cards · ${known} known</small></span>${bar(100*known/cards.length)}${icon('chev',18)}</button>`}).join('')}
 </div></section>${foot()}</div>`;
}
function flashNext(){
 if(!s.flash.order.length)return;
 s.flash.index=(s.flash.index+1)%s.flash.order.length;s.flash.flipped=false;render({focus:'.flashcard'});
}
function progress(){
 const total=score(s);
 const stats=[['target','violet',pct(total.accuracy),'Overall accuracy'],['layers','blue',total.seen+'<small> / '+bank.length+'</small>','Questions seen'],['missed','orange',total.miss,'To retry']];
 return `<div class="wrap sub"><h1>Progress</h1>${activity()}
 <div class="stats">${stats.map(([ic,color,num,label])=>`<div class="stat panel"><span class="tile ${color}">${icon(ic,22)}</span><div><div class="num">${num}</div><div>${label}</div></div></div>`).join('')}</div>
 <div class="sectionTitle"><h2>Accuracy by objective</h2>${total.miss?button('go:missed','Review missed ('+total.miss+')','link'):''}</div>
 <div class="panel breakdown">
 ${Object.entries(objectives).map(([obj,label])=>{
   const qs=poolFor(s,obj),stat=score(s,qs);
   const id=obj[0],ds=score(s,poolFor(s,id));
   const labelRow=obj.endsWith('.1')?`<div class="groupScore"><strong>${id}.0 · ${domains[id].title}</strong><span>${pct(ds.accuracy)}</span></div>`:'';
   return `${labelRow}<button class="objRow" data-act="start:${obj}" title="Practice ${label}">
   <span class="objCode">${obj}</span><span class="objData"><strong>${label}</strong><span class="muted">${stat.seen} of ${qs.length} seen</span></span>
   <span class="ratio">${stat.right} / ${stat.attempts} correct</span>${bar(stat.accuracy)}<strong class="percentage">${pct(stat.accuracy)}</strong>${icon('chev',17)}</button>`;
 }).join('')}</div>
 <p class="help">Accuracy counts every checked answer, including retries. Questions seen counts each question once. Select an objective to practice it.</p>${foot()}</div>`;
}
function missedPage(){
 const qs=missed(s), marks=bank.filter(q=>s.bookmarks[q.id]);
 return `<div class="wrap sub"><div class="sectionTitle"><h1>Missed questions</h1>${qs.length?button('start:missed',icon('missed',18)+'Retry all ('+qs.length+')','primary'):''}</div>
 <h2>Bookmarks (${marks.length})</h2>${marks.map(q=>`<article class="panel missItem"><p>${q.prompt}</p>${button('start:'+q.topic,'Practice topic')}${button('mark:'+q.id,'Remove','link')}</article>`).join('')}
 ${!qs.length?`<div class="panel empty"><span class="tile violet">${icon('check',30)}</span><h2>${score(s).seen?'All caught up':'No missed questions yet'}</h2><p>Questions you miss will appear here until you answer them correctly.</p>${button('go:practice','Practice','primary')}</div>`:
 `<p class="introText">A correct retry removes the question from this list. Your earlier answers still count toward accuracy.</p>
 <div class="missList">${qs.map(q=>`<article class="panel missItem"><div class="questionLabel">${objLabel(topic[q.topic])} · ${topic[q.topic].name}</div>
 <p>${q.prompt}</p><div class="actions">${button('retry:'+q.id,'Retry question','secondary')}${button('explain:'+q.id,'View explanations','link')}</div></article>`).join('')}</div>`}
 ${foot()}</div>`;
}
const letter=i=>'ABCD'[i];
function answers(q,step){
 return `<div class="options">${step.order.map((n,i)=>{
  const c=q.choices[n],chosen=n===step.pick,ok=n===q.answer;
  const status=step.graded?(ok?'right':chosen?'wrong':''):chosen?'selected':'';
  return `<label class="answer ${status}">${!step.graded?`<input type="radio" name="choice" value="${n}" ${chosen?'checked':''}>`:''}
  <span class="letter">${letter(i)}</span><span class="ansBody"><span class="optName">${c.text}</span>
  ${step.graded?`${ok||chosen?`<span class="verdict">${ok?'Correct answer':'Incorrect'}${chosen?' · Your choice':''}</span>`:''}<span class="why">${c.why}</span>`:''}</span>
  ${step.graded?(ok||chosen?icon(ok?'check':'x',21):''):'<span class="radio"></span>'}</label>`;
 }).join('')}</div>`;
}
function quiz(){
 const session=s.session;
 if(session.done)return results();
 const step=current(s),q=question[step.id],t=topic[q.topic];
 const index=session.index,n=session.steps.length,graded=step.graded;
 return `<div class="wrap quiz">
 <div class="quizHead"><div><div class="questionLabel">${nameOf(session.kind)}</div><h1>Question ${index+1} <span>of ${n}</span></h1></div>${button('go:practice',icon('pause',16)+'Pause','secondary')}</div>
 ${bar((index+Number(graded))/n*100)}
 <section class="panel sheet">
 ${session.kind==='exam'&&!graded?'':`<div class="qTags"><span class="objCode">${objLabel(t)}</span><span>${t.name}</span></div>`}
 ${button('mark:'+q.id,s.bookmarks[q.id]?'★ Bookmarked':'☆ Bookmark','link')}
 <h2 id="question">${q.prompt}</h2>
 ${graded?`<div tabindex="-1" id="feedback" role="status" class="feedback ${correct(step)?'right':'wrong'}">${icon(correct(step)?'check':'x')} ${correct(step)?'Correct':'Incorrect · Answer '+letter(step.order.indexOf(q.answer))} · ${q.concept}</div>`:''}
 <div role="${graded?'group':'radiogroup'}" aria-labelledby="question">${answers(q,step)}</div>
 </section>
 <div class="quizFoot"><span>${session.steps.filter(correct).length} correct <b>·</b> ${session.steps.filter(st=>st.graded&&!correct(st)).length} missed</span>
 ${graded?button('next',index+1===n?'See results':'Next question','primary'):button('grade','Check answer','primary',step.pick===null?'disabled':'')}</div></div>`;
}
function sessionBreakdown(steps){
 const parts=Object.entries(domains).map(([id,d])=>{
   const set=steps.filter(step=>domainOf(question[step.id])===id);
   const n=set.filter(correct).length;
   return set.length?`<div class="domainResult"><span>${d.title}</span><strong>${n} / ${set.length}</strong>${bar(100*n/set.length)}</div>`:'';
 }).filter(Boolean);
 return parts.length>1?`<section class="scoreParts"><h2>Results by domain</h2>${parts.join('')}</section>`:'';
}
function results(){
 const session=s.session,steps=session.steps,r=steps.filter(correct).length,n=steps.length;
 const errors=steps.filter(st=>!correct(st));
 return `<div class="wrap quiz"><div class="panel summary">
 <div class="ring" style="--p:${100*r/n}%"><strong>${Math.round(r/n*100)}%</strong></div>
 <h1>Quiz complete</h1><p>${nameOf(session.kind)} · ${r} of ${n} correct</p>
 <div class="actions">${errors.length?button('redo',icon('missed',18)+'Retry missed ('+errors.length+')','primary'):button('start:'+session.kind,'Practice again','primary',session.kind==='missed'?'hidden':'')}${button('go:practice','Back to practice','secondary')}</div>
 ${sessionBreakdown(steps)}
 </div><div class="sectionTitle"><h2>Answer review</h2>${button('go:progress','View progress','link')}</div>
 <div class="panel breakdown">${steps.map((st,i)=>`<button class="review" data-act="review:${i}"><span class="statusIcon ${correct(st)?'right':'wrong'}">${icon(correct(st)?'check':'x',18)}</span><span>${i+1}. ${question[st.id].concept}</span><span class="sr">${correct(st)?'Correct':'Incorrect'}</span>${icon('chev',18)}</button>`).join('')}</div></div>`;
}
function showDialog(title,body,wide=false){
 modal.className=wide?'wide':'';
 modal.innerHTML=`<div class="modalHead"><h2 id="dialogTitle">${title}</h2>${button('close',icon('x'),'square','aria-label="Close"')}</div>${body}`;
 modal.showModal();modal.scrollTop=0;
}
function explain(step){
 const q=question[step.id];
 showDialog(q.concept,`<p class="dialogQ">${q.prompt}</p>${answers(q,step)}`,true);
}
function examInfo(){
 showDialog('Exam mix',`<p>Practice 90 multiple-choice drills from all 28 objectives. Topic labels stay hidden until you check an answer.</p>
 <div class="mixTable">${Object.entries(domains).map(([id,d])=>`<div><span>${id}.0 · ${d.title}</span><span>${d.weight}%</span><strong>${examCounts[id]} Q</strong></div>`).join('')}</div>
 <p class="help">The mix rounds the SY0-701 domain weights to whole questions. This untimed practice set gives immediate feedback. It excludes performance-based tasks and does not predict your scaled exam score.</p>
 <div class="actions">${button('close','Cancel')}${button('exam-start','Start exam mix','primary')}</div>`);
}
function about(){
 showDialog('Course & storage',`<h3>CompTIA Security+ · SY0-701</h3>
 <p>${bank.length} generated topic drills cover all ${Object.keys(objectives).length} objectives. The four blocks under 2.3 are study groups within one exam objective. Drills use the same topic descriptions with different distractors. Scores measure topic recognition.</p>
 <p><a href="https://www.professormesser.com/security-plus/sy0-701/sy0-701-video/sy0-701-comptia-security-plus-course/" target="_blank" rel="noopener noreferrer">Professor Messer’s course outline</a></p>
 <h3>Linux lab</h3><p>${sourceLink()} · Includes the site, tests and setup guide.</p>
 <h3>Private server</h3><p>Progress syncs across devices. Export includes answers and settings. The exam PDF stays on the server and is included in database backups.</p>
 ${button('reset','Reset quiz and flashcard data','link danger')}`);
}
function render({keep=false,focus,sync=false}={}){
 
 const hash=s.page==='exams'?'#exams':location.hash==='#exams'?'':location.hash;
 if(hash!==location.hash)history.replaceState(null,'',location.pathname+location.search+hash);
 document.documentElement.dataset.mode=s.mode;
 document.title='Security+ | '+(s.page==='quiz'?nameOf(s.session.kind):navButtons.find(a=>a[0]===s.page)[1]);
 header();paintStatus();
 screen.innerHTML=({practice,exams:practiceExams.page,flashcards:flashcardsPage,progress,missed:missedPage,quiz})[s.page]();
 if(s.page==='exams')practiceExams.mount();
 if(!sync)save();
 if(!keep){window.scrollTo(0,0);screen.focus({preventScroll:true});}
 if(focus)$(focus)?.focus({preventScroll:true});
}
function go(page){s.page=page;render();}
let pending=null;
function launch(kind,ids=null){
 if(active()){
   if(!ids&&s.session.kind===kind){
    if(kind!=='missed'||missed(s).every(q=>s.session.steps.some(st=>st.id===q.id&&!st.graded)))return go('quiz');
   }
   pending={kind,ids};
   showDialog('Start a new quiz?',`<p>This replaces your paused quiz. All checked answers and missed questions stay in your progress.</p>
   <div class="actions">${button('close','Cancel')}${button('replace','Start new quiz','primary')}</div>`);
   return;
 }
 if(begin(s,kind,ids))render();
}
function choose(n){
 if(!select(s,n))return;
 screen.querySelectorAll('.answer').forEach(el=>{
  const radio=el.querySelector('input');
  radio.checked=Number(radio.value)===n;
  el.classList.toggle('selected',radio.checked);
 });
 $('[data-act="grade"]').disabled=false;save();
}
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.name==='choice')choose(Number(el.value));
 if(el.id==='length'){s.length=Number(el.value);save();}
 if(el.id==='filter'){s.filter=el.value;render({keep:true,focus:'#filter'});}
 if(el.id==='rangeFrom'||el.id==='rangeTo'){
   s[el.id]=el.value;
   if(s.page==='flashcards'){s.flash.scope='range';s.flash.domain='all';ensureFlashOrder(true);}
   render({keep:true,focus:'#'+el.id});
 }
 if(el.id==='flashType'){s.flash.type=el.value;ensureFlashOrder(true);render({keep:true,focus:'#flashType'});}
 if(el.id==='flashDomain'){s.flash.domain=el.value;s.flash.scope='all';ensureFlashOrder(true);render({keep:true,focus:'#flashDomain'});}
});
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]');
 if(!el)return;
 const [act,arg]=el.dataset.act.split(':');
 switch(act){
  case 'go':go(arg);break;
  case 'theme':s.mode=s.mode==='dark'?'light':'dark';render({keep:true,focus:'[data-act="theme"]'});break;
  case 'layout':s.layout=arg;render({keep:true,focus:'[data-act="layout:'+arg+'"]'});break;
  case 'start':launch(arg);break;
  case 'range-start':launch(selectedKind());break;
  case 'new':launch(null);break;
  case 'replace':modal.close();s.session=null;if(pending.kind)launch(pending.kind,pending.ids);else go('practice');pending=null;break;
  case 'mark':if(s.bookmarks[arg])delete s.bookmarks[arg];else s.bookmarks[arg]=true;render({keep:true});break;
  case 'history':explain(s.history[Number(arg)]);break;
  case 'grade':if(grade(s)){render({keep:true,focus:'#feedback'});$('#feedback').scrollIntoView({block:'start'});}break;
  case 'next':if(advance(s))render();break;
  case 'redo':launch('missed',s.session.steps.filter(st=>!correct(st)).map(st=>st.id));break;
  case 'retry':launch('missed',[arg]);break;
  case 'review':explain(s.session.steps[Number(arg)]);break;
  case 'explain':explain({id:arg,order:s.records[arg].order||[1,3,0,2],pick:s.records[arg].lastPick??null,graded:true});break;
  case 'exam-info':examInfo();break;
  case 'exam-start':modal.close();launch('exam');break;
  case 'flash-flip':s.flash.flipped=!s.flash.flipped;render({keep:true,focus:'.flashcard'});break;
  case 'flash-shuffle':ensureFlashOrder(true);render({focus:'.flashcard'});break;
  case 'flash-scope':s.flash.scope=s.flash.scope==='range'?'all':'range';s.flash.domain='all';ensureFlashOrder(true);render({focus:'.flashcard'});break;
  case 'flash-mark':{const id=s.flash.order[s.flash.index];if(arg==='known')s.flash.known[id]=true;else delete s.flash.known[id];flashNext();break;}
  case 'flash-deck':s.flash.type=arg;s.flash.domain='all';ensureFlashOrder(true);render({focus:'.flashcard'});break;
  case 'about':about();break;
  case 'close':modal.close();break;
  case 'reset':modal.close();showDialog('Reset practice data?',`<p>This permanently removes your question-bank scores, misses, flashcard progress, settings and current quiz on all devices.</p><div class="actions">${button('close','Cancel')}${button('erase','Reset data','primary erase')}</div>`);break;
  case 'erase':modal.close();s=fresh();go('practice');break;
 }
});
document.addEventListener('keydown',e=>{
 if(screen.inert||e.metaKey||e.ctrlKey||e.altKey||e.repeat||modal.open||s.page!=='quiz'||!active())return;
 if(/^[a-d1-4]$/i.test(e.key)&&!current(s).graded){
  e.preventDefault();
  const n='abcd1234'.indexOf(e.key.toLowerCase())%4;
  choose(current(s).order[n]);
  document.querySelectorAll('input[name="choice"]')[n].focus();
 }else if(e.key==='Enter'&&!e.target.closest('button,a,select')){
  e.preventDefault();$(current(s).graded?'[data-act="next"]':'[data-act="grade"]')?.click();
 }
});
const practiceExams=setupPracticeExams({
 screen,modal,showDialog,render,footer:foot,state:exams,saveState:save,
 isOpen:()=>s.page==='exams',
 drill:launch
});
render({sync:true});
