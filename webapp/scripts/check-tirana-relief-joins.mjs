import assert from 'node:assert/strict';
import {WORLD as streets} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../src/games/tiranastreets/shared/world.mjs';
import {groundHeight} from '../src/games/tirana-east/terrainCore.mjs';
import {urbanReliefHeight} from '../src/games/tirana-east/urbanReliefCandidate.mjs';
import {isRoadReliefCandidate} from '../src/games/tirana-east/urbanRoadRelief.mjs';

const flag=v=>v!==undefined&&v!==null&&v!==false&&v!==0&&v!=='0'&&v!=='no'&&v!=='';
const protectedKind=r=>{
 for(const kind of ['bridge','tunnel','layer','covered','ford']){
  if(flag(r[kind])||flag(r.tags?.[kind]))return kind;
 }
};
const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const coordinate=p=>p.map(x=>Math.round(x*100)).join(':');

function audit(world){
 const approaches=new Map(),excluded=new Map();
 for(const road of world.roads){
  if(road.walk||road.cycle||!valid(road.a)||!valid(road.b))continue;
  const kind=protectedKind(road);
  if(kind){
   for(const p of [road.a,road.b]){
    const k=coordinate(p),v=excluded.get(k)||{at:p,kinds:new Set(),links:0};
    v.kinds.add(kind);v.links++;excluded.set(k,v);
   }
  }else if(isRoadReliefCandidate(road)){
   for(const p of [road.a,road.b]){
    const k=coordinate(p),names=approaches.get(k)||[];
    names.push(road.name||String(road.id??'unnamed'));approaches.set(k,names);
   }
  }
 }
 const rows=[];
 for(const [key,p] of excluded){
  const names=approaches.get(key);if(!names)continue;
  const old=groundHeight(...p.at),candidate=urbanReliefHeight(...p.at),delta=candidate-old;
  assert.ok(Number.isFinite(delta));
  rows.push({at:p.at,road:names[0],length:names.length,kinds:[...p.kinds].sort(),delta});
 }
 rows.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.at[0]-b.at[0]||a.at[1]-b.at[1]);
 return {joined:rows.length,over20cm:rows.filter(r=>Math.abs(r.delta)>.2).length,
  over1m:rows.filter(r=>Math.abs(r.delta)>1).length,
  bridgeJoins:rows.filter(r=>r.kinds.includes('bridge')).length,
  bridgesOver1m:rows.filter(r=>r.kinds.includes('bridge')&&Math.abs(r.delta)>1).length,
  largest:rows.slice(0,8).map(r=>({...r,delta:+r.delta.toFixed(3)}))};
}
const a=audit(streets),b=audit(racing);
assert.deepEqual(a,b);
assert.ok(a.joined>0,'mapped connections must not silently disappear');
console.log(JSON.stringify({streets:a,racing:b,scope:'Exact mapped carriageway endpoint joins; datum delta is a screening signal, not measured deck height. Does not model protected structures or spatial crossings.'},null,2));
if(process.argv.includes('--require-ready')&&a.over20cm){
 console.error('Protected route joins need a reconciled elevation profile before activation.');
 process.exitCode=1;
}
