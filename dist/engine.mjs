import {bank,objectives,topics,domains} from './bank.mjs';
export const question = Object.fromEntries(bank.map(q=>[q.id,q]));
export const topic = Object.fromEntries(topics.map(t=>[t.id,t]));
export const storageKey='secplus.701.practice.v1';
export const objectiveKeys=Object.keys(objectives);
export function objectiveRange(from,to){
  let a=objectiveKeys.indexOf(from),b=objectiveKeys.indexOf(to);
  if(a<0||b<0)return [];
  if(a>b)[a,b]=[b,a];
  return objectiveKeys.slice(a,b+1);
}
export const rangeKind=(from,to)=>`range-${from}-${to}`;
export function fresh(){ return {version:1,history:[],bookmarks:{},days:{},records:{},session:null,mode:'light',length:10,layout:'grid',page:'practice',filter:'all',rangeFrom:'2.1',rangeTo:'2.3',flash:{type:'all',domain:'all',scope:'all',known:{},index:0,order:[],flipped:false}}; }
export function shuffled(items, random=Math.random) {
  const list=[...items];
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
export const missed=(s)=>bank.filter(q=>s.records[q.id]?.miss);
export const domainOf=q=>q.objective[0];
export const examCounts={'1':11,'2':20,'3':16,'4':25,'5':18};
export function poolFor(s,kind){
  if(kind==='missed')return missed(s);
  if(kind==='mixed'||kind==='exam')return bank;
  if(domains[kind])return bank.filter(q=>domainOf(q)===kind);
  if(kind.startsWith('range-')){
    const match=kind.match(/^range-(\d+\.\d+)-(\d+\.\d+)$/);
    if(!match)return [];
    const selected=new Set(objectiveRange(match[1],match[2]));
    return bank.filter(q=>selected.has(q.objective));
  }
  return bank.filter(q=>q.topic===kind||q.objective===kind);
}
export function score(s,items=bank){
  let attempts=0,right=0,seen=0,miss=0;
  for(const q of items){
    const record=s.records[q.id];
    if(!record)continue;
    attempts+=record.count;right+=record.right;seen++;miss+=Number(record.miss);
  }
  return {attempts,right,seen,miss,accuracy:attempts?Math.round(100*right/attempts):null};
}
function choose(s,kind,count){
  const byCount=(a,b)=>(s.records[a.id]?.count||0)-(s.records[b.id]?.count||0);
  if(kind==='exam'){
    // Meet each domain quota. Sample each objective before adding further items.
    const selected=[];
    for(const [domain,quota] of Object.entries(examCounts)){
      const list=shuffled(poolFor(s,domain)).sort(byCount);
      const subset=[];
      const coverage=new Map();
      for(const obj of Object.keys(objectives).filter(o=>o.startsWith(domain+'.'))){
        const first=list.find(q=>q.objective===obj);
        subset.push(first);
        coverage.set(obj,1);
      }
      while(subset.length<quota){
        const next=list.filter(q=>!subset.includes(q)).sort((a,b)=>byCount(a,b)||coverage.get(a.objective)-coverage.get(b.objective))[0];
        subset.push(next);
        coverage.set(next.objective,coverage.get(next.objective)+1);
      }
      selected.push(...subset);
    }
    return shuffled(selected);
  }
  const pool=shuffled(poolFor(s,kind)).sort(byCount);
  if(kind!=='mixed'||count>=pool.length)return shuffled(pool);
  // Prefer unseen questions. Include each eligible objective once per set, then sample by bank weight.
  const picks=[];
  for(const attempts of new Set(pool.map(q=>s.records[q.id]?.count||0))){
    const group=pool.filter(q=>(s.records[q.id]?.count||0)===attempts);
    for(const domain of shuffled(Object.keys(domains))){
      if(picks.length>=count)break;
      const q=group.find(item=>domainOf(item)===domain);
      if(q&&!picks.some(item=>domainOf(item)===domain))picks.push(q);
    }
    for(const obj of shuffled(Object.keys(objectives))){
      if(picks.length>=count)break;
      const q=group.find(q=>q.objective===obj);
      if(q&&!picks.some(item=>item.objective===obj))picks.push(q);
    }
    for(const q of group){
      if(picks.length>=count)break;
      if(!picks.includes(q))picks.push(q);
    }
    if(picks.length===count)break;
  }
  return shuffled(picks);
}
export function begin(s,kind,subset=null){
  const items=subset?shuffled(subset.filter(id=>s.records[id]?.miss).map(id=>question[id])):choose(s,kind,s.length);
  if(!items.length)return false;
  s.session={kind,index:0,done:false,steps:items.map(q=>({id:q.id,order:shuffled([0,1,2,3]),pick:null,graded:false}))};
  s.page='quiz';
  return true;
}
export const current=s=>s.session?.steps[s.session.index];
export function select(s,pick){
  const step=current(s);
  if(!step||s.session.done||step.graded||!step.order.includes(pick))return false;
  step.pick=pick;return true;
}
export const correct=step=>step.graded&&step.pick===question[step.id].answer;
export function grade(s){
  const step=current(s);
  if(!step||s.session.done||step.graded||step.pick===null)return false;
  const record=s.records[step.id]??={count:0,right:0,miss:false};
  step.graded=true;
  s.history.push({...step,kind:s.session.kind,at:Date.now()});
  record.count++;
  record.right+=Number(correct(step));
  record.miss=!correct(step);
  record.lastPick=step.pick;
  record.order=step.order.slice();
  return true;
}
export function advance(s){
  if(!current(s)?.graded||s.session.done)return false;
  if(s.session.index===s.session.steps.length-1)s.session.done=true;
  else s.session.index++;
  return true;
}
export function persist(s,storage){
  try{storage.setItem(storageKey,JSON.stringify(s));return true;}catch{return false;}
}
export function restore(storage){
  const raw=storage.getItem(storageKey);
  if(!raw)return fresh();
  const s=JSON.parse(raw);
  if(!s||s.version!==1||typeof s.records!=='object'||!s.records)throw Error('Unreadable progress');
  if(s.session&&(!s.session.steps.every(a=>question[a.id]&&a.order.length===4)||!current(s)))s.session=null;
  if(s.page==='quiz'&&!s.session)s.page='practice';
  return {...fresh(),...s,flash:{...fresh().flash,...s.flash}};
}
