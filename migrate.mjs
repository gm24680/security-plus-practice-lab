// One-time import of the legacy localStorage export into an empty profile.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {question,score,correct,storageKey} from './dist/engine.mjs';
import {freshExams,examStorageKey} from './dist/exam-attempts.mjs';

export function convert({localStorage:local}){
  const p=JSON.parse(local[storageKey]);
  assert(!('history' in p),'Unexpected history format');
  p.days??={};
  p.bookmarks??={};
  const graded=new Map((p.session?.steps??[]).filter(x=>x.graded).map(x=>[x.id,x]));
  p.history=Object.entries(p.records).map(([id,r])=>{
    assert(Object.hasOwn(question,id),id);
    const entry={id,graded:true,pick:r.lastPick,order:r.order};
    assert.equal(correct(entry),!r.miss,id);
    assert(r.right>=Number(!r.miss)&&r.count-r.right>=Number(r.miss),id);
    if(graded.has(id))assert.deepEqual(graded.get(id),entry);
    return {...entry,at:null,kind:graded.has(id)?p.session.kind:'legacy'};
  });
  for(const id of graded.keys())assert(Object.hasOwn(p.records,id));
  return {practice:p,exams:local[examStorageKey]?JSON.parse(local[examStorageKey]):freshExams()};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const data=convert(JSON.parse(await readFile(process.argv[2],'utf8')));
  console.log(score(data.practice));
  const url='http://127.0.0.1:8765/api/state';
  const response=await fetch(url);
  assert(response.ok);
  const current=await response.json();
  if(current===null){
    const result=await fetch(url,{method:'POST',headers:{'X-Lab':'1','Content-Type':'application/json',
      'If-Match':response.headers.get('X-Revision')},body:JSON.stringify(data)});
    assert(result.ok,'Import rejected '+result.status);
  }else assert.deepEqual(current,data,'Refusing to replace existing progress');
  assert.deepEqual(await (await fetch(url)).json(),data);
  console.log('Verified full profile');
}
