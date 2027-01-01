import test from 'node:test';
import assert from 'node:assert/strict';
import {convert} from '../migrate.mjs';
import {fresh,begin,select,grade,question,current,storageKey} from '../dist/engine.mjs';

test('legacy session overlaps the latest picks and cannot inflate totals',()=>{
  const p=fresh();
  begin(p,'exam');
  const id=current(p).id;
  select(p,question[id].answer);
  grade(p);
  delete p.history;
  const imported=()=>convert({localStorage:{[storageKey]:JSON.stringify(p)}}).practice;
  assert.deepEqual(imported().history,[{...current(p),kind:'exam',at:null}]);
  assert.deepEqual(imported().records,p.records);
  p.records[id].miss=true;
  assert.throws(imported);
});
