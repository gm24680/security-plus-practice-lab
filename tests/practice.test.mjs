import test from 'node:test';
import assert from 'node:assert/strict';
import {bank,objectives,topics,domains} from '../dist/bank.mjs';
import {begin,current,correct,question,select,grade,advance,score,fresh,persist,restore,poolFor,missed,storageKey,objectiveRange,rangeKind} from '../dist/engine.mjs';
import {flashcards,cardTypes,flashObjective} from '../dist/flashcards.mjs';

function storage(){
 const memory=new Map();
 return {getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
}
function answer(s,ok){
 const id=current(s).id,q=question[id];
 assert(select(s,ok?q.answer:(q.answer+1)%4));
 assert(grade(s));
 assert.equal(correct(current(s)),ok);
 assert(advance(s));
}
test('180 unique scenarios across all SY0-701 objectives, each with four options and rationales',()=>{
 assert.equal(bank.length,180);
 assert.equal(new Set(bank.map(q=>q.prompt)).size,180);
 assert.equal(new Set(bank.map(q=>q.id)).size,180);
 assert.deepEqual(Object.keys(objectives),[4,5,4,9,6].flatMap((n,i)=>Array.from({length:n},(_,j)=>(i+1)+'.'+(j+1))));
 assert.equal(poolFor(fresh(),'2.3').length,35);
 assert.deepEqual(topics.map(t=>poolFor(fresh(),t.id).length),[4,6,4,7,4,5,10,12,8,5,10,5,6,6,5,6,6,4,5,4,6,6,4,5,5,5,7,6,4,5,5]);
 for(const q of bank){
   assert(q.prompt.length>75,q.id);
   assert.equal(q.choices.length,4);
   assert.equal(new Set(q.choices.map(c=>c.text)).size,4);
   assert.equal(new Set(q.choices.map(c=>c.why)).size,4);
   assert(q.choices.every(c=>c.text.length>2&&c.why.length>30),q.id);
   assert(q.choices[q.answer]);
 }
});
test('all 720 choices grade against their own key independent of shuffled order',()=>{
 const s=fresh();s.length=180;begin(s,'mixed');
 for(const item of s.session.steps){
   assert.deepEqual(item.order.slice().sort(),[0,1,2,3]);
   for(const value of item.order){
     const attempt=fresh();
     attempt.session={index:0,done:false,steps:[structuredClone(item)]};
     assert(!grade(attempt));assert(!advance(attempt));assert(!select(attempt,8));
     assert(select(attempt,value));assert(grade(attempt));
     assert.equal(correct(current(attempt)),value===question[item.id].answer);
     assert(!grade(attempt));assert(!select(attempt,0));
     assert.equal(score(attempt).attempts,1);
     assert(advance(attempt));assert(attempt.session.done);
     assert(!grade(attempt));assert(!advance(attempt));
   }
 }
});
test('topic and objective quizzes contain only and all questions requested',()=>{
 for(const key of [...topics.map(t=>t.id),...Object.keys(objectives)]){
   const s=fresh();
   assert(begin(s,key));
   const steps=s.session.steps;
   assert.deepEqual(new Set(steps.map(st=>st.id)),new Set(bank.filter(q=>q.topic===key||q.objective===key).map(q=>q.id)));
   assert.equal(new Set(steps.map(st=>st.id)).size,steps.length);
 }
});
test('objective ranges power targeted quizzes including 2.1 through 2.3',()=>{
 const s=fresh(),kind=rangeKind('2.1','2.3');
 assert.deepEqual(objectiveRange('2.3','2.1'),['2.1','2.2','2.3']);
 assert.equal(poolFor(s,kind).length,44);
 assert(begin(s,kind));
 assert.equal(s.session.steps.length,44);
 assert(s.session.steps.every(step=>['2.1','2.2','2.3'].includes(question[step.id].objective)));
});
test('mixed lengths have no duplicates and a fresh set covers all 5 domains',()=>{
 for(let k=0;k<50;k++)for(const length of [10,20,40,60,180]){
  const s=fresh();s.length=length;
  begin(s,'mixed');const ids=s.session.steps.map(st=>st.id);
  assert.equal(ids.length,length);assert.equal(new Set(ids).size,length);
  assert.equal(new Set(ids.map(id=>question[id].objective[0])).size,5);
  assert.equal(new Set(ids.map(id=>question[id].objective)).size,Math.min(length,28));
 }
});
test('eighteen fresh 10-question mixed runs cover the whole bank before any repeats',()=>{
 const s=fresh();
 for(let k=0;k<18;k++){
  begin(s,'mixed');while(!s.session.done)answer(s,true);
 }
 assert.deepEqual(score(s),{seen:180,right:180,attempts:180,accuracy:100,miss:0});
});
test('objective accuracy combines blocks, isolates other objectives and distinguishes seen from attempts',()=>{
 const s=fresh();
 begin(s,'web');answer(s,false);answer(s,true);answer(s,true);
 begin(s,'app');answer(s,false);
 begin(s,'infra');answer(s,true);
 begin(s,'crypto');answer(s,true);
 assert.deepEqual(score(s,poolFor(s,'2.3')),{seen:5,right:3,attempts:5,accuracy:60,miss:2});
 assert.equal(score(s,poolFor(s,'1.4')).accuracy,100);
 assert.equal(score(s,poolFor(s,'1.2')).accuracy,null);
 assert.equal(score(s).accuracy,67);
 assert.equal(missed(s).length,2);
 const ids=missed(s).map(q=>q.id);begin(s,'missed',[ids[0]]);answer(s,false);
 assert.equal(missed(s).length,2);
 begin(s,'missed');assert.equal(s.session.steps.length,2);answer(s,true);answer(s,true);
 assert.equal(missed(s).length,0);
 assert.equal(score(s,poolFor(s,'2.3')).attempts,8);
 assert.equal(score(s,poolFor(s,'2.3')).seen,5);
 assert.equal(score(s,poolFor(s,'2.3')).accuracy,63);
 assert(!begin(s,'missed'));
});
test('draft selection, graded feedback, lost and recovered question survive reloads',()=>{
 const mem=storage();
 let s=restore(mem);
 const reload=()=>{const original=structuredClone(s);assert(persist(s,mem));s=restore(mem);assert.deepEqual(s,original)};
 begin(s,'web');select(s,2);reload();
 assert.equal(current(s).pick,2);assert.equal(score(s).attempts,0);
 const id=current(s).id;
 grade(s);reload();assert(!grade(s));assert.equal(s.records[id].lastPick,2);
 assert.deepEqual(s.records[id].order,current(s).order);
 assert.equal(score(s).attempts,1);
 assert(advance(s));reload();assert.equal(s.session.index,1);
 begin(s,'missed');assert.equal(current(s).id,id);answer(s,true);reload();
 assert.deepEqual(score(s),{seen:1,right:1,attempts:2,accuracy:50,miss:0});
 assert(s.session.done);assert.equal(missed(s).length,0);
});
test('storage failures can be surfaced and do not corrupt the in-memory quiz',()=>{
 const s=fresh();begin(s,'mixed');answer(s,true);
 assert.equal(persist(s,{setItem(){throw Error('Unavailable')}}),false);
 assert.equal(score(s).right,1);
 const mem=storage();mem.setItem(storageKey,'not-json');assert.throws(()=>restore(mem));
});

test('each domain is independently available with all of its questions',()=>{
 for(const [id,n] of Object.entries({'1':21,'2':59,'3':23,'4':45,'5':32})){
  const s=fresh();assert(begin(s,id));assert.equal(s.session.steps.length,n);
  assert(s.session.steps.every(st=>question[st.id].objective.startsWith(id+'.')));
  while(!s.session.done)answer(s,true);
  assert.equal(score(s,poolFor(s,id)).accuracy,100);
 }
});
test('exam mix follows 12/22/18/28/20 weights and covers all objectives on fresh and partially completed histories',()=>{
 const s=fresh();
 for(let i=0;i<30;i++){
  assert(begin(s,'exam'));
  const entries=s.session.steps.map(step=>question[step.id]);
  assert.equal(new Set(entries.map(q=>q.id)).size,90);
  assert.equal(new Set(entries.map(q=>q.objective)).size,28);
  assert.deepEqual(Object.keys(domains).map(id=>entries.filter(q=>q.objective[0]===id).length),[11,20,16,25,18]);
  for(let j=0;j<60;j++)answer(s,j%4!==0);
 }
});
test('previously stored quiz keeps its question order, feedback, selections and prior misses',()=>{
 const mem=storage();
 const old={version:1,page:'quiz',mode:'dark',filter:'2.3',layout:'grid',length:60,
  records:{'web-06':{count:1,right:0,miss:true,lastPick:2,order:[3,0,2,1]}},
  session:{kind:'web',index:1,done:false,steps:[
    {id:'web-06',pick:2,order:[3,0,2,1],graded:true},
    {id:'web-03',pick:0,order:[1,3,2,0],graded:false}]}};
 mem.setItem('secplus.701.practice.v1',JSON.stringify(old));
 const s=restore(mem);assert.deepEqual(s,{...fresh(),...old,flash:fresh().flash});
 assert.equal(missed(s)[0].id,'web-06');
 assert.equal(current(s).pick,old.session.steps[old.session.index].pick);
 assert(grade(s));assert(advance(s));assert(s.session.done);
 assert.equal(score(s,poolFor(s,'2.3')).accuracy,50);
});

test('flashcard decks have stable unique content across all domains',()=>{
 assert(flashcards.length>=90);
 assert.equal(new Set(flashcards.map(card=>card.id)).size,flashcards.length);
 assert.deepEqual(new Set(flashcards.map(card=>card.type)),new Set(['acronym','vocab']));
 assert.deepEqual(new Set(flashcards.map(card=>card.domain)),new Set([1,2,3,4,5]));
 assert.deepEqual(Object.keys(cardTypes),['all','acronym','vocab']);
 for(const card of flashcards){
  assert(card.term.length>1,card.id);
  assert(card.answer.length>5,card.id);
  assert(card.note.length>15,card.id);
  assert(objectives[flashObjective(card)],`${card.id}: ${flashObjective(card)}`);
 }
 const selected=new Set(objectiveRange('2.1','2.3'));
 const deck=flashcards.filter(card=>selected.has(flashObjective(card)));
 assert(deck.some(card=>flashObjective(card)==='2.1'));
 assert(deck.some(card=>flashObjective(card)==='2.2'));
 assert(deck.some(card=>flashObjective(card)==='2.3'));
});

test('old progress restores with independent flashcard defaults and new mastery persists',()=>{
 const mem=storage();
 mem.setItem(storageKey,JSON.stringify({version:1,records:{},session:null,page:'practice'}));
 let state=restore(mem);
 assert.deepEqual(state.flash.known,{});
 state.flash.type='acronym';
 state.flash.domain='4';
 state.flash.known.siem=true;
 persist(state,mem);
 state=restore(mem);
 assert.equal(state.flash.type,'acronym');
 assert.equal(state.flash.domain,'4');
 assert.equal(state.flash.known.siem,true);
});
