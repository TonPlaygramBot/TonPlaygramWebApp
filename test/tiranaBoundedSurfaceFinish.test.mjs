import assert from 'node:assert/strict';
import {test} from 'node:test';
import {deferredSurfaceFinish} from '../webapp/src/games/tirana-environment/deferredSurfaceFinish.mjs';
function fixture(){
 let ms=0,serial=0,completed=0;
 const timers=new Map(), commits=[];
 const finish=deferredSurfaceFinish(3,batch=>commits.push(Object.fromEntries(batch)),()=>completed++,{
  schedule(fn,delay){timers.set(++serial,{fn,t:ms+delay});return serial;},
  unschedule(id){timers.delete(id);}
 });
 const advance=n=>{ms+=n;for(const [id,job] of timers)if(job.t<=ms){timers.delete(id);job.fn();}};
 return {finish,advance,commits,timers,completed:()=>completed};
}
test('rapid normal loads preserve one combined material bind',()=>{
 const f=fixture();
 f.finish.settle('map','paint');
 f.finish.settle('normalMap','surface');
 assert.deepEqual(f.commits,[]);
 f.finish.settle('roughnessMap','matte');
 assert.deepEqual(f.commits,[{map:'paint',normalMap:'surface',roughnessMap:'matte'}]);
 assert.equal(f.timers.size,0);
 assert.equal(f.completed(),1);
});
test('a stalled supplementary texture no longer hides decoded color past 300ms',()=>{
 const f=fixture();
 f.finish.settle('map','albedo');
 f.advance(299);
 assert.deepEqual(f.commits,[]);
 f.advance(1);
 assert.deepEqual(f.commits,[{map:'albedo'}]);
 assert.equal(f.timers.size,0);
 assert.equal(f.completed(),0);
});
test('a late decode still adds detail without clearing already applied texture',()=>{
 const f=fixture();
 f.finish.settle('map','albedo');f.advance(300);
 f.finish.settle('normalMap','bump');
 f.finish.settle('roughnessMap'); // failure settles without a replacement
 assert.deepEqual(f.commits,[{map:'albedo'},{normalMap:'bump'}]);
 f.finish.settle('roughnessMap','duplicate');f.advance(1000);
 assert.equal(f.completed(),1);
 assert.equal(f.commits.length,2);
});
test('complete failures retain tint; stale generations and disposal cancel work',()=>{
 const f=fixture();
 for(const key of ['map','normalMap','roughnessMap'])f.finish.settle(key);
 assert.deepEqual(f.commits,[]);
 assert.equal(f.completed(),1);
 const stale=fixture(); stale.finish.settle('map','old');
 stale.finish.cancel(); stale.advance(1000);
 stale.finish.settle('normalMap','late');
 assert.deepEqual(stale.commits,[]);
 assert.equal(stale.completed(),0);
 assert.equal(stale.timers.size,0);
});
test('serial late maps cannot cause three shader binding updates',()=>{
 const f=fixture();
 f.finish.settle('map','albedo');f.advance(300);
 f.finish.settle('normalMap','bump');f.advance(300);
 f.finish.settle('roughnessMap','matte');f.advance(300);
 assert.deepEqual(f.commits,[{map:'albedo'},{normalMap:'bump'}]);
 assert.equal(f.completed(),1);
 assert.equal(f.timers.size,0);
});
