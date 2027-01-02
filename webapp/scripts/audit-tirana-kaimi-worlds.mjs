import {WORLD as streets} from '../src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../src/games/kartroyale/racingWorld.mjs';
import {writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const worlds=[['Streets',streets],['Career',november],['Racing',racing]];
const ids=['1317373407','1317373408','1317373409','1317373410','1317373411','1317373413'];
const [mode,path,out]=process.argv.slice(2);
const snapshot=worlds.map(([profile,w])=>{
 const rows=w.buildings.map(b=>[String(b.id),createHash('sha256').update(JSON.stringify(b)).digest('hex'),b.h]);
 assert.equal(rows.length,new Set(rows.map(x=>x[0])).size);
 return {profile,rows};
});
if(mode==='snapshot')writeFileSync(path,JSON.stringify(snapshot));
else if(mode==='compare'){
 const base=JSON.parse(readFileSync(path,'utf8'));
 const summary=snapshot.map(({profile,rows},i)=>{
  assert.equal(base[i].profile,profile);
  assert.equal(rows.length,base[i].rows.length);
  const changes=[];
  rows.forEach(([id,hash,h],j)=>{
   const [oldId,oldHash,oldH]=base[i].rows[j];assert.equal(id,oldId);
   if(hash!==oldHash)changes.push({id,from:oldH,to:h});
  });
  assert.deepEqual(changes.map(c=>c.id).sort(),ids);
  for(const c of changes){assert.equal(c.from,3.2);assert.equal(c.to,22.4);}
  return {profile,count:rows.length,changes};
 });
 console.log(JSON.stringify(summary,null,2));
 if(out)writeFileSync(out,JSON.stringify(summary,null,2));
}else throw Error('Usage: snapshot <file> or compare <snapshot> [summary]');
